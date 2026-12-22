"""Binnacle - segno delle righe del rendiconto dichiarato dall'azienda (una sola regola per tutte).
Con ogni 10-K e' depositato un file di calcolo (XBRL calculation) che dice come le righe formano il flusso di cassa operativo: peso +1 o -1.
Se le righe del rendiconto, coi pesi ufficiali, danno il flusso operativo (scarto massimo 0,1%, minimo 2 milioni) quei segni valgono per il
circolante; altrimenti resta la lettura per nome. Banche e assicurazioni escluse.
uso: python3 binnacle/segni_ufficiali.py [TK ...]   aggiorna data/segni10k/TK.json (solo i 10-K nuovi)"""
import datetime, glob, json, os, re, sys, time
H = os.path.dirname(os.path.abspath(__file__)); R0 = os.path.dirname(H)
DATA = os.environ.get('BINNACLE_DATA', os.path.join(R0, 'data')); DIR = os.path.join(DATA, 'segni10k'); DAL = '2015-06-01'
D = datetime.date.fromisoformat
LEAS_DAL = '2019-06-01'   # dai bilanci con le nuove regole sul leasing
TOT = 'netcashprovidedbyusedinoperatingactivities'
ESC = re.compile(r'pension|postretirement|postemployment|incometax|taxespayable|taxesreceivable|deferredtax|lease|derivative|hedg|interest|dividend|restructuring|securities|restrictedcash')
CONT = r'(film|television|programming|content)'; CONT_AMM = re.compile(r'^amortizationof.*' + CONT); CONT_SPESA = re.compile(r'^(additionsto|paymentsfor|paymentsto).*' + CONT)
WC = re.compile(r'^increasedecreasein|^recognitionof.*(deferredrevenue|unearnedrevenue)')
num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)

def albero(x):
    """{'totale': tag, 'figli': {padre: [[figlio, peso]]}} del flusso operativo, dal file di calcolo; None se non c'e'."""
    best = None
    for m in re.finditer(r'<(?:\w+:)?calculationLink\b[^>]*(?<!/)>(.*?)</(?:\w+:)?calculationLink>', x, re.S):
        loc, d = {}, {}
        for l in re.finditer(r'<(?:\w+:)?loc\b([^>]*)>', m[1]):
            h = re.search(r'xlink:href="[^"#]*#([^"]+)"', l[1]); b = re.search(r'xlink:label="([^"]+)"', l[1])
            if h and b: loc[b[1]] = h[1].split('_', 1)[-1].lower()
        for a in re.finditer(r'<(?:\w+:)?calculationArc\b([^>]*)>', m[1]):
            f, t, w = ((re.search(r'(?<![\w:])' + k + r'="([^"]+)"', a[1]) or [0, None])[1] for k in ('xlink:from', 'xlink:to', 'weight'))
            if f in loc and t in loc and w: d.setdefault(loc[f], []).append([loc[t], float(w)])
        for p in d:
            v = len(d[p]) + (1000 if p == TOT else 0)
            if p.startswith(TOT) and (best is None or v > best[0]): best = (v, p, d)
    if not best: return None
    _, p, d = best; tieni, coda = {}, [p]
    while coda:
        q = coda.pop()
        if q in d and q not in tieni: tieni[q] = d[q]; coda += [f for f, _ in d[q]]
    return {'totale': p, 'figli': tieni}

def _tol(v): return max(2, 0.001 * abs(v))

def leasing_dove(h):
    """righe di bilancio in cui il 10-K dichiara che sta il leasing finanziario: {'corrente': [...], 'non_corrente': [...], 'totale': [...]}"""
    o = {}
    for m in re.finditer(r'<ix:nonNumeric\b([^>]*)>(.*?)</ix:nonNumeric>', h, re.S):
        n = re.search(r'name="us-gaap:FinanceLeaseLiability(\w*?)StatementOfFinancialPositionExtensible\w*"', m[1])
        if not n: continue
        k = {'Current': 'corrente', 'Noncurrent': 'non_corrente'}.get(n[1], 'totale')
        for u in re.sub(r'<[^>]+>', ' ', m[2]).split():
            r = re.split(r'[#/:]', u)[-1].lower()
            if len(r) > 5 and r not in o.setdefault(k, []): o[k].append(r)
    return o

def _righe(A, p, c, w=1, vis=()):
    """[(riga, importo col segno di cassa)] in milioni. Un subtotale si apre solo se le sue righe ne danno l'importo;
    se non lo danno e contiene circolante la riga e' (None, 0): l'anno non e' leggibile."""
    o = []
    for f, k in A['figli'].get(p, []):
        if f in vis: continue
        v = w * k * c[f] / 1e6 if num(c.get(f)) else None
        sub = _righe(A, f, c, w * k, vis + (p,)) if f in A['figli'] else []
        if v is None: o += sub
        elif sub and abs(v - sum(x for _, x in sub)) <= _tol(v): o += sub
        else:
            o.append((f, v))
            if not WC.search(f) and any(x is None or WC.search(x) for x, _ in sub): o.append((None, 0))
    return o

def pesi(anni):
    """segno di ogni riga foglia dichiarato in tutti i 10-K dell'azienda; solo le righe con un segno unico."""
    P, sub = {}, set()
    def giu(A, p, w, vis=()):
        for f, k in A['figli'].get(p, []):
            if f in vis: continue
            P.setdefault(f, set()).add(w * k); giu(A, f, w * k, vis + (p,))
    for A in anni.values():
        if A: sub |= set(A['figli']); giu(A, A['totale'], 1)
    return {f: next(iter(w)) for f, w in P.items() if len(w) == 1 and f not in sub}

def _da_altri_anni(P, c):
    """righe del rendiconto coi segni dichiarati negli altri 10-K della stessa azienda; (righe, totale) o None."""
    ks = list(c); T = next((k for k in ks if k.startswith(TOT)), None)
    if not T or not num(c[T]): return None
    return [(k, P[k] * c[k] / 1e6) for k in ks[:ks.index(T)] if k in P and num(c[k])], c[T] / 1e6

def _somma(R, T):
    if any(f is None for f, _ in R) or abs(T - sum(v for _, v in R)) > _tol(T): return None
    L = [(f, -v) for f, v in R if WC.search(f)]
    if not L: return None
    # film e programmi: se la spesa sta nel circolante e l'ammortamento in una riga a parte, conta il netto
    if not any(CONT_SPESA.search(f) for f, _ in R): L += [('contenuti', -v) for f, v in R if CONT_AMM.search(f)]
    return sum(v for f, v in L if 'noncurrent' not in f and not ESC.search(f)), sum(v for f, v in L if 'noncurrent' in f and not ESC.search(f))

def _corretta(R, T, stampa):
    """due errori frequenti dei file di calcolo, corretti solo se poi il totale torna: utile netto elencato due volte (del gruppo e dei soci);
    segno opposto a quello stampato nel 10-K."""
    k = {f for f, _ in R}
    if 'netincomeloss' in k and 'profitloss' in k:
        r = _somma([x for x in R if x[0] != 'netincomeloss'], T)
        if r: return r
    if stampa:
        gira = {f for f, v in R if f and abs(v) > 1 and f in stampa and abs(stampa[f] + v) <= 0.6}
        if gira: return _somma([(f, -v if f in gira else v) for f, v in R], T)
    return None

def circolante(A, c, P=None, stampa=None):
    """(corrente, non corrente) in milioni, positivo = assorbe cassa; None se coi segni ufficiali il flusso operativo non torna.
    Prima il file dell'anno; se e' incompleto, i segni che la stessa azienda dichiara negli altri 10-K."""
    r = None
    if A and num(c.get(A['totale'])): R, T = _righe(A, A['totale'], c), c[A['totale']] / 1e6; r = _somma(R, T) or _corretta(R, T, stampa)
    if r is None and P:
        x = _da_altri_anni(P, c); r = x and _somma(*x)
    return r or None

def applica(S, tk, dati, years, imp=None):
    """mette nel circolante i segni ufficiali dove il conto torna. Restituisce gli anni letti cosi'."""
    import partecipazioni
    f = f'{DIR}/{tk}.json'; ok = []
    if not os.path.exists(f) or partecipazioni.finanziaria(S.get('sic')): return ok
    J = json.load(open(f))['anni']; P = pesi(J)
    for y in years:
        st = S['storico'].get(str(y)) or {}
        if not st.get('date') or not st.get('c'): continue
        A = next((a for d, a in J.items() if abs((D(d) - D(st['date'])).days) < 8), None)
        e = next((e for e in ((imp or {}).get('anni') or {}).values() if e.get('fine_esercizio') and e.get('cf') and abs((D(e['fine_esercizio'][:10]) - D(st['date'])).days) < 8), None)
        stampa = {}
        for x in (e or {}).get('cf') or []:
            if x[1] and '_' in x[1] and x[2] is not None: stampa.setdefault(x[1].split('_', 1)[1].lower(), x[2] / 1e6)
        r = circolante(A, st['c'], P, stampa)
        if r: dati[y][31], dati[y][32], dati[y][36] = r[0], r[1], 1; ok.append(y)
    return ok

def main(tks):
    sys.path[:0] = [H, R0]
    import estrattore_sec as E, partecipazioni
    os.makedirs(DIR, exist_ok=True); get0 = E.get
    def piano(u, **k):                       # la SEC limita la velocita': pausa tra le richieste, attesa piu' lunga dopo un rifiuto
        for t in range(4):
            time.sleep(0.15)
            try: return get0(u, **k)
            except Exception as e:
                if '429' not in str(e) or t == 3: raise
                time.sleep(15 * (t + 1))
    for tk in tks:
        try:
            S = json.load(open(f'{DATA}/sec_{tk}.json')); f = f'{DIR}/{tk}.json'
            if not S.get('storico') or partecipazioni.finanziaria(S.get('sic')): continue
            J = json.load(open(f)) if os.path.exists(f) else {'_nota': 'Segno delle righe del flusso operativo dichiarato nei file di calcolo dei 10-K.', 'anni': {}}
            nuovi = 0
            for cik in dict.fromkeys([S['cik']] + list(S.get('cik_usati') or [])):
                s = piano('https://data.sec.gov/submissions/CIK%s.json' % str(cik).zfill(10)); R = [s['filings']['recent']]
                if cik not in J.setdefault('cik_letti', []): J['cik_letti'].append(cik); nuovi += 1; R += [piano('https://data.sec.gov/submissions/' + x['name']) for x in s['filings']['files'] if x['filingTo'] >= DAL]
                for r in R:
                    for i, form in enumerate(r['form']):
                        d = r['reportDate'][i]
                        if form != '10-K' or d < DAL: continue
                        b = 'https://www.sec.gov/Archives/edgar/data/%d/%s/' % (int(cik), r['accessionNumber'][i].replace('-', ''))
                        if d >= LEAS_DAL and d not in J.setdefault('leasing', {}): J['leasing'][d] = leasing_dove(piano(b + r['primaryDocument'][i], testo=True)); nuovi += 1
                        if d in J['anni']: continue
                        n = [z['name'] for z in piano(b + 'index.json')['directory']['item']]
                        k = next((z for z in n if z.endswith('_cal.xml')), None) or next((z for z in n if z.endswith('.xsd')), None)
                        J['anni'][d] = (albero(piano(b + k, testo=True)) if k else None); nuovi += 1
            if nuovi: json.dump(J, open(f, 'w'), separators=(',', ':')); print(tk, 'aggiornata,', len(J['anni']), '10-K')
        except Exception as e: print(f'  {tk}: segni ufficiali non aggiornati ({type(e).__name__}: {e})')

if __name__ == '__main__': main(sys.argv[1:] or [os.path.basename(f)[4:-5] for f in sorted(glob.glob(f'{DATA}/sec_*.json'))])
