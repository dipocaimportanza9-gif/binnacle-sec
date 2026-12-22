"""Binnacle - trimestri letti dai 10-Q ORIGINALI, dove l'archivio trimestrale della SEC non basta (voci proprie dell'azienda, nomi di voci
diversi tra 10-Q e 10-K, archivio in ritardo). Una sola regola per tutte: si leggono i 10-Q di un'azienda se una voce manca, se quattro trimestri
non fanno l'anno del 10-K, o se la SEC ha gia' un 10-Q piu' recente. Usa lo stesso lettore dei prospetti dei 10-K (estrattore_sec.py, non modificato).
Salva in data/trim10q/TK.json i valori da inizio esercizio di ogni 10-Q; periodi.py fa le differenze. Nessuna stima.
uso: python3 binnacle/trimestri_10q.py [TK ...]   (--tutte = anche dove i conti tornano gia')"""
import datetime, glob, json, os, re, sys, time
H = os.path.dirname(os.path.abspath(__file__)); R0 = os.path.dirname(H); sys.path[:0] = [H, R0]
import estrattore_sec as E, periodi
D = datetime.date.fromisoformat
_tipo_ce = E.tipo_ce   # nei 10-Q l'utile netto del conto economico puo' essere legato alla riga degli utili portati a nuovo (es. MCD, primo trimestre): bastano utile per azione e imposte
E.tipo_ce = lambda n: _tipo_ce(n) or ('i' if 'incometaxexpensebenefit' in n and any(t.startswith('earningspershare') for t in n) else None)
DATA = periodi.DATA; DIR = os.path.join(DATA, 'trim10q'); N = 9

def da_inizio_esercizio(html):
    """prospetti del 10-Q col periodo da inizio esercizio. Il lettore dei 10-K accetta solo periodi di un anno: gli si presenta il periodo
    da inizio esercizio (e lo stesso dell'anno prima) come annuale, e si scartano gli altri. I valori non si toccano."""
    m = re.search(r'<ix:nonNumeric[^>]*name="dei:DocumentPeriodEndDate"[^>]*>', html); c = m and re.search(r'contextRef="([^"]+)"', m.group(0))
    x = c and re.search(r'<xbrli:context id="' + re.escape(c.group(1)) + r'">(.*?)</xbrli:context>', html, re.S)
    p = x and re.search(r'<xbrli:startDate>\s*([\d-]+)\s*</xbrli:startDate>\s*<xbrli:endDate>\s*([\d-]+)', x.group(1))
    if not p: return None
    a, z = D(p.group(1)), D(p.group(2)); n = (z - a).days
    def cambia(m):
        s, e = D(m.group(1)), D(m.group(2)); d = (e - s).days
        ok = abs(d - n) <= 8 and (e == z or abs((z - e).days - 364) <= 10)
        return '<xbrli:startDate>%s</xbrli:startDate><xbrli:endDate>%s</xbrli:endDate>' % (e - datetime.timedelta(days=364 if ok else 1), e)
    h = re.sub(r'<xbrli:startDate>\s*([\d-]+)\s*</xbrli:startDate>\s*<xbrli:endDate>\s*([\d-]+)\s*</xbrli:endDate>', cambia, html)
    pr = E.prospetti_da_ixbrl(h); y = next((v for v in pr.values() if abs((D(v['date']) - z).days) <= 3), None)
    if not y or not y.get('c') or not y.get('i'): return None
    return dict(inizio=str(a), fine=str(z), i=y['i'], c=y['c'], b=y.get('b') or {})

def depositi(cik):
    s = E.get('https://data.sec.gov/submissions/CIK%s.json' % cik); r = s['filings']['recent']
    return [dict(acc=r['accessionNumber'][i], fine=r['reportDate'][i], dep=r['filingDate'][i],
                 url='https://www.sec.gov/Archives/edgar/data/%d/%s/%s' % (int(cik), r['accessionNumber'][i].replace('-', ''), r['primaryDocument'][i]))
            for i in range(len(r['form'])) if r['form'][i] == '10-Q'][:N]

def main(tks, tutte=False):
    os.makedirs(DIR, exist_ok=True)
    for tk in tks:
        try:
            S = json.load(open(f'{DATA}/sec_{tk}.json')); f = f'{DIR}/{tk}.json'
            if not S.get('trimestri') or not S.get('cik') or periodi.finanziaria(S): continue
            dep = depositi(S['cik']); vecchi = json.load(open(f)) if os.path.exists(f) else {}
            motivi = periodi.motivi(S, periodi.dall_archivio(S, tk), dep[0]['fine'] if dep else None)
            if not dep or not (motivi or vecchi or tutte): continue
            out = {'_nota': 'Valori da inizio esercizio letti dai 10-Q originali (dollari).', 'motivi': motivi, 'letti': {}}
            for d in dep:
                v = (vecchi.get('letti') or {}).get(d['acc'])
                if not v:
                    v = da_inizio_esercizio(E.get(d['url'], testo=True))
                    if not v: print(f'  {tk}: 10-Q {d["fine"]} non leggibile'); continue
                    v = {'depositato': d['dep'], 'fonte': d['url'], **v}
                out['letti'][d['acc']] = v
            json.dump(out, open(f, 'w'), separators=(',', ':')); print(tk, len(out['letti']), '10-Q |', '; '.join(motivi) or 'gia\' a posto')
        except Exception as e: print(f'  {tk}: trimestri dai 10-Q non aggiornati ({type(e).__name__}: {e})')

if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    main(a or [os.path.basename(f)[4:-5] for f in sorted(glob.glob(f'{DATA}/sec_*.json'))], '--tutte' in sys.argv)
