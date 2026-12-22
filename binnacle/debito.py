"""Binnacle - debito finanziario dal bilancio (una sola regola per tutte).
Ogni riga del passivo che e' debito si riconosce dal tipo (titoli, prestiti, commercial paper, linee di credito), non da un elenco di nomi
aziendali; una riga che e' la somma di altre si conta una volta sola. I leasing restano letti a parte.
Gruppi con una societa' finanziaria propria: gli interessi della finanziaria sono gia' tra i costi operativi, quindi conta solo il debito
industriale, dagli importi separati nel 10-K (letture_10k.json, chiave 'debito_industriale'). Banche e assicurazioni escluse."""
import json, os, re
H = os.path.dirname(os.path.abspath(__file__))
SI = re.compile(r'debt|borrowing|commercialpaper|notespayable|loanspayable|loansandnotes|^longtermnotesandloans|notesandloanspayable|convertible\w*notes|^longtermloans|lineofcredit|creditfacilit')
NO = re.compile(r'receivable|securit|issuance|issuecost|discount|premium|capitalization|assumed|esop|otherthan|equitycomponent|shares|stock|interest|deposit|deferred|fairvalue|accountsand')
NO_OK = re.compile(r'notespayablenetofunamortizeddiscount|securitizationentities')
CORR = re.compile(r'(?<!non)current(?!maturit|andnoncurrent)|shortterm|commercialpaper|withinoneyear|^notesandloanspayable$|^loansandnotespayable$')
LC = [['leaseliabilitycurrent', 'operatingleaseliabilitycurrent'], ['financeleaseliabilitycurrent']]
LN = [['leaseliabilitynoncurrent', 'operatingleaseliabilitynoncurrent'], ['financeleaseliabilitynoncurrent']]
num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
_L = None

def righe(b):
    """[(riga, milioni, corrente?)] delle voci di debito, senza subtotali ne' ripetizioni."""
    o = []
    for k, v in (b or {}).items():
        if not num(v) or v <= 0 or not SI.search(k) or (NO.search(k) and not NO_OK.search(k)): continue
        o.append((k, v / 1e6, bool(CORR.search(k)) and 'includingcurrentmaturit' not in k and 'creditfacilityandcommercialpaper' not in k and 'lineofcreditandcommercialpaper' not in k))
    if any(k == 'debtcurrent' for k, _, _ in o):          # DebtCurrent e' per definizione il totale del debito corrente: le altre righe correnti ne sono parti
        t = next(v for k, v, _ in o if k == 'debtcurrent'); o = [x for x in o if not x[2] or x[0] == 'debtcurrent' or x[1] > t]
    via = set()
    for i, (k, v, c) in enumerate(o):                     # una riga uguale alla somma di altre (o a un'altra) e' un totale o una ripetizione
        alt = [x for j, x in enumerate(o) if j != i and j not in via]
        n = len(alt)
        for m in range(1, min(1 << n, 1 << 10)):
            s = [alt[j] for j in range(n) if m >> j & 1]
            if abs(sum(x[1] for x in s) - v) <= 1 and v > 5: via.add(i); break
    return [x for i, x in enumerate(o) if i not in via]

def leasing(b, gruppi):
    return sum(max((abs(b[k]) / 1e6 for k in g if num(b.get(k))), default=0) for g in gruppi)

def _industriale(tk, y):
    global _L
    if _L is None: _L = {(x['ticker'], x['anno']): x for x in json.load(open(os.path.join(H, 'letture_10k.json'))).get('debito_industriale', [])}
    return _L.get((tk, int(y)))

def debito(tk, y, b):
    """(corrente, non corrente) senza leasing, in milioni; None se il bilancio non ha righe di debito."""
    x = _industriale(tk, y)
    if x: return x['corrente'], x['non_corrente']
    r = righe(b)
    return (sum(v for _, v, c in r if c), sum(v for _, v, c in r if not c)) if r else None

def leasing_nel_debito(tk, anni):
    """{anno: True/False/None}: il 10-K dichiara che il leasing finanziario sta in una riga di debito? anni = {anno: data di chiusura}.
    Dichiarazione in parte nel debito e in parte altrove = None. Anno senza dichiarazione: vale quella degli altri 10-K dell'azienda, se sono tutti d'accordo."""
    import datetime
    D = datetime.date.fromisoformat; f = os.path.join(os.environ.get('BINNACLE_DATA', os.path.join(os.path.dirname(H), 'data')), 'segni10k', tk + '.json')
    L = {d: [r for v in x.values() for r in v] for d, x in (json.load(open(f)).get('leasing') or {}).items()} if os.path.exists(f) else {}
    L = {d: [r for r in v if r not in ('liabilities', 'liabilitiescurrent', 'liabilitiesnoncurrent')] for d, v in L.items()}   # i totali contengono tutto: non dicono nulla
    V = {d: (True if all(SI.search(r) for r in v) else None if any(SI.search(r) for r in v) else False) for d, v in L.items() if v}
    tutti = set(V.values()); comune = tutti.pop() if len(tutti) == 1 else None
    return {y: next((x for d, x in V.items() if dt and abs((D(d) - D(dt)).days) < 8), comune) for y, dt in anni.items()}

def _leasing_doppio(tk, S, dati, cv, years):
    """Il convertitore aggiunge al debito tutto il leasing: quello finanziario che il 10-K dichiara gia' in una riga di debito si toglie."""
    C = S['concetti']; dove = leasing_nel_debito(tk, {y: (S['storico'].get(str(y)) or {}).get('date') for y in years})
    for y in years:
        ct = (cv.get(y) or {}).get('capTot'); g = lambda k: (C.get(k) or {}).get(str(y))
        if not dove.get(y) or not num(ct): continue
        fin = g('finLiab') if g('finLiab') is not None else ((g('capCur') or 0) + (g('capNon') or 0)) or g('capTot') or 0
        b = (S['storico'].get(str(y)) or {}).get('b') or {}
        q = min(max(0, ct - (dati[y].get(41) or 0)), max(0, fin - leasing(b, LC[1:]) - leasing(b, LN[1:])))
        if q > 0: cv[y]['capTot'] = ct - q

def applica(tk, S, dati, cv, years):
    """riscrive debito corrente (24), non corrente (25) e corrente senza leasing (38) dove il bilancio ha righe di debito."""
    import partecipazioni
    if partecipazioni.finanziaria(S.get('sic')): return
    for y in years:
        b = (S['storico'].get(str(y)) or {}).get('b') or {}; r = debito(tk, y, b)
        if not r: continue
        nomi = ' '.join(k for k, _, _ in righe(b)); ln = LN[:1] if re.search('leaseobligation|financeleases', nomi) else LN   # leasing finanziario gia' nella riga del debito
        lc = LC[:1] if ln is not LN else LC
        dati[y][24], dati[y][25], dati[y][38] = r[0] + leasing(b, lc), r[1] + leasing(b, ln), r[0]
        if _industriale(tk, y) or 'liabilitiescurrent' not in b: cv.setdefault(y, {})['dcn'] = None   # quota corrente gia' compresa
    _leasing_doppio(tk, S, dati, cv, years)
