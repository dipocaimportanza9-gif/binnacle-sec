"""Binnacle - Vedetta: portafogli dei grandi investitori (13F), risultati trimestrali e notizie ufficiali (8-K) dalla SEC.
Solo documenti depositati alla SEC: nessuna stima, nessuna notizia di agenzia. Scrive data/vedetta.json.
uso: SEC_UA="..." python3 binnacle/vedetta.py"""
import datetime, gzip, html, json, os, re, sys, time, urllib.request
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get('BINNACLE_DATA', os.path.join(R, 'data'))
OUT = os.environ.get('VEDETTA_OUT', os.path.join(DATA, 'vedetta.json'))
UA = os.environ.get('SEC_UA') or 'Binnacle research binnacle@example.com'

# Investitori seguiti: gestori orientati al valore che depositano il 13F (CIK SEC del gestore).
INVESTITORI = [
    ('1067983', 'Warren Buffett', 'Berkshire Hathaway'),
    ('1096343', 'Tom Gayner', 'Markel Group'),
    ('1709323', 'Li Lu', 'Himalaya Capital'),
    ('1061768', 'Seth Klarman', 'Baupost Group'),
    ('1336528', 'Bill Ackman', 'Pershing Square'),
    ('1569205', 'Terry Smith', 'Fundsmith'),
    ('1112520', 'Chuck Akre', 'Akre Capital'),
    ('1549575', 'Mohnish Pabrai', 'Dalal Street'),
    ('860643', 'Tom Russo', 'Gardner Russo & Quinn'),
    ('1649339', 'Michael Burry', 'Scion Asset Management'),
]
# Voci 8-K: che cosa annuncia il comunicato (item del modulo 8-K).
ITEM = {'1.01': 'Accordo rilevante', '1.02': 'Fine di un accordo', '1.03': 'Fallimento', '1.05': 'Incidente informatico', '2.01': 'Acquisizione o cessione',
        '2.02': 'Risultati', '2.03': 'Nuovo debito', '2.05': 'Ristrutturazione', '2.06': 'Svalutazione', '3.01': 'Quotazione in borsa', '3.02': 'Vendita di azioni',
        '3.03': 'Diritti degli azionisti', '4.01': 'Cambio di revisore', '4.02': 'Bilanci da correggere', '5.01': 'Cambio di controllo', '5.02': 'Dirigenti e consiglio',
        '5.03': 'Statuto', '5.07': 'Voto degli azionisti', '7.01': 'Comunicazione al mercato', '8.01': 'Altri eventi', '9.01': 'Allegati'}

_ult = [0.0]
def get(url, js=True):
    for t in range(4):
        dt = time.time() - _ult[0]
        if dt < 0.15: time.sleep(0.15 - dt)       # sotto i 10 accessi al secondo chiesti dalla SEC
        _ult[0] = time.time()
        try:
            rq = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Encoding': 'gzip'})
            b = urllib.request.urlopen(rq, timeout=60).read()
            try: b = gzip.decompress(b)
            except OSError: pass
            return json.loads(b) if js else b.decode('utf-8', 'replace')
        except Exception as e:
            if t == 3: raise
            time.sleep(2 * (t + 1))

def recenti(cik):
    d = get('https://data.sec.gov/submissions/CIK%010d.json' % int(cik)); r = d['filings']['recent']
    return d, [{k: r[k][i] for k in ('form', 'filingDate', 'reportDate', 'accessionNumber', 'primaryDocument', 'items')} for i in range(len(r['form']))]

def tabella_13f(cik, acc):
    """Righe della tabella delle posizioni (information table) di un 13F-HR: [(emittente, cusip, valore $, azioni, put/call)]."""
    base = 'https://www.sec.gov/Archives/edgar/data/%d/%s/' % (int(cik), acc.replace('-', ''))
    nomi = [x['name'] for x in get(base + 'index.json')['directory']['item']]
    xs = [n for n in nomi if n.lower().endswith('.xml') and n != 'primary_doc.xml']
    out = []
    for n in xs:
        t = get(base + n, js=False)
        if 'infoTable' not in t: continue
        for m in re.finditer(r'<(?:\w+:)?infoTable>(.*?)</(?:\w+:)?infoTable>', t, re.S):
            b = m.group(1); g = lambda k: (re.search(r'<(?:\w+:)?%s>([^<]*)<' % k, b) or [None, ''])[1].strip()
            try: out.append((html.unescape(g('nameOfIssuer')), g('cusip'), float(g('value') or 0), float(g('sshPrnamt') or 0), g('putCall')))
            except ValueError: continue
        if out: break
    return out

SUFF = {'inc', 'corp', 'corporation', 'co', 'company', 'ltd', 'plc', 'the', 'holdings', 'holding', 'group', 'cl', 'class', 'a', 'b', 'c', 'new', 'com', 'del', 'l', 'p', 'lp', 'sa', 'nv', 'ag', 'incorporated', 'international', 'intl', 'of', 'and', 'sys', 'technologies', 'tech'}
def chiave(nome):
    """nome dell'emittente senza forma societaria e classe (es. 'Alphabet Inc Cl C' -> 'alphabet')."""
    t = [w for w in re.sub(r"[^a-z0-9 ]", " ", (nome or '').lower().replace('&', ' ')).split() if w not in SUFF]
    return ' '.join(t[:2])

def collega(k, nostre):
    """ticker del sito con lo stesso nome: stesse parole, anche abbreviate (es. 'bank amer' = 'bank america'), almeno 3 lettere."""
    a = k.split()
    for kn, tk in nostre.items():
        b = kn.split()
        if len(a) == len(b) and all(len(x) >= 3 and len(y) >= 3 and (x.startswith(y) or y.startswith(x)) for x, y in zip(a, b)): return tk
    return None

def bello(nome):
    return nome.title().replace("'S", "'s") if nome and nome.upper() == nome else nome

def posizioni(righe, data_rep):
    """Somma per emittente (le righe si ripetono per gestore e per classe di azioni); le opzioni put/call si tengono a parte.
    Valori in dollari: dal 2023 la SEC li chiede in dollari, prima in migliaia. Se il prezzo implicito (valore / azioni)
    ha la mediana sotto 1 dollaro, il gestore li ha scritti in migliaia e si moltiplicano per 1000."""
    agg = {}
    for nome, cusip, val, az, pc in righe:
        k = (chiave(nome) or cusip, pc); a = agg.setdefault(k, {'nome': bello(nome), 'cusip': cusip, 'opz': pc or None, 'valore': 0.0, 'azioni': 0.0})
        a['valore'] += val; a['azioni'] += az
    px = sorted(a['valore'] / a['azioni'] for a in agg.values() if a['azioni'] > 0 and not a['opz'])
    if (data_rep and data_rep < '2022-12-31') or (px and px[len(px) // 2] < 1.0):
        for a in agg.values(): a['valore'] *= 1000
    return agg

def portafogli(nostre):
    """nostre: {chiave del nome: ticker} delle aziende del sito, per collegare le posizioni alle schede."""
    out = []
    for cik, chi, fondo in INVESTITORI:
        try:
            d, fl = recenti(cik)
            f13 = [f for f in fl if f['form'] in ('13F-HR', '13F-HR/A')]
            hr = [f for f in f13 if f['form'] == '13F-HR'][:2]
            if not hr: print(' ', fondo, 'nessun 13F'); continue
            if hr[0]['reportDate'] < (datetime.date.today() - datetime.timedelta(days=400)).isoformat():
                print(' ', fondo, 'ultimo 13F troppo vecchio:', hr[0]['reportDate']); continue
            ora = posizioni(tabella_13f(cik, hr[0]['accessionNumber']), hr[0]['reportDate'])
            pri = posizioni(tabella_13f(cik, hr[1]['accessionNumber']), hr[1]['reportDate']) if len(hr) > 1 else {}
            tot = sum(a['valore'] for a in ora.values() if not a['opz']) or 1.0
            pos = []
            for k, a in sorted(ora.items(), key=lambda kv: -kv[1]['valore']):
                p = pri.get(k); cam = 'nuova' if not p else ('aumentata' if a['azioni'] > p['azioni'] * 1.02 else 'ridotta' if a['azioni'] < p['azioni'] * 0.98 else 'invariata')
                pos.append({'tk': collega(k[0], nostre) if not a['opz'] else None, 'nome': a['nome'], 'cusip': a['cusip'], 'opz': a['opz'], 'valore': round(a['valore'] / 1e6, 1), 'peso': round(a['valore'] / tot, 4),
                            'azioni': a['azioni'], 'cambio': cam, 'var_azioni': (round(a['azioni'] / p['azioni'] - 1, 4) if p and p['azioni'] else None)})
            uscite = [{'nome': p['nome'], 'cusip': p['cusip'], 'valore_prima': round(p['valore'] / 1e6, 1)} for k, p in sorted(pri.items(), key=lambda kv: -kv[1]['valore']) if k not in ora and not p['opz']][:8]
            out.append({'cik': cik, 'investitore': chi, 'fondo': fondo, 'nome_sec': d.get('name'), 'trimestre': hr[0]['reportDate'], 'depositato': hr[0]['filingDate'],
                        'acc': hr[0]['accessionNumber'], 'totale': round(tot / 1e6, 1), 'n_posizioni': len([a for a in ora.values() if not a['opz']]),
                        'posizioni': pos[:25], 'uscite': uscite})
            print(' ', fondo, hr[0]['reportDate'], len(ora), 'posizioni', round(tot / 1e9, 1), 'mld')
        except Exception as e: print(' ', fondo, 'non letto:', repr(e)[:100])
    return out

def notizie_e_risultati(tickers):
    """Per le aziende del sito: comunicati 8-K degli ultimi 45 giorni e ultimi 10-Q/10-K depositati."""
    oggi = datetime.date.today(); da = (oggi - datetime.timedelta(days=45)).isoformat()
    news, dep = [], {}
    for tk in tickers:
        try:
            S = json.load(open(os.path.join(DATA, 'sec_%s.json' % tk))); cik = S.get('cik')
            if not cik: continue
            _, fl = recenti(cik)
        except Exception as e: print(' ', tk, 'non letto:', repr(e)[:80]); continue
        for f in fl:
            if f['form'] in ('8-K', '8-K/A') and f['filingDate'] >= da:
                its = [i for i in (f.get('items') or '').split(',') if i and i != '9.01']
                news.append({'tk': tk, 'nome': S.get('nome'), 'data': f['filingDate'], 'voci': its, 'titoli': [ITEM.get(i, 'Voce ' + i) for i in its],
                             'url': 'https://www.sec.gov/Archives/edgar/data/%d/%s/%s' % (int(cik), f['accessionNumber'].replace('-', ''), f['primaryDocument'])})
        q = [f for f in fl if f['form'] in ('10-Q', '10-K')][:1]
        if q: dep[tk] = {'form': q[0]['form'], 'data': q[0]['filingDate'], 'periodo': q[0]['reportDate'],
                          'url': 'https://www.sec.gov/Archives/edgar/data/%d/%s/%s' % (int(cik), q[0]['accessionNumber'].replace('-', ''), q[0]['primaryDocument'])}
    news.sort(key=lambda x: (x['data'], x['tk']), reverse=True)
    return news, dep

def main():
    tks = sorted(f[4:-5] for f in os.listdir(DATA) if f.startswith('sec_') and f.endswith('.json'))
    nostre = {}
    for tk in tks:
        try: nostre[chiave(json.load(open(os.path.join(DATA, 'sec_%s.json' % tk))).get('nome'))] = tk
        except Exception: pass
    nostre.pop('', None)
    print('Vedetta: portafogli'); pf = portafogli(nostre)
    print('Vedetta: comunicati e depositi di', len(tks), 'aziende'); news, dep = notizie_e_risultati(tks)
    json.dump({'aggiornato': datetime.date.today().isoformat(), 'portafogli': pf, 'notizie': news[:150], 'depositi': dep}, open(OUT, 'w'), ensure_ascii=False)
    print('scritto', OUT, len(pf), 'portafogli,', len(news), 'comunicati')

if __name__ == '__main__':
    main()
