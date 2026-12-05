"""Binnacle - circolante non cash operativo (traduzione di FG2Circolante_v3). Regole di classificazione in regole_circolante.json."""
import json, os, re
H = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(H, 'regole_circolante.json')))
ATT_ESCL = [(re.compile(s), m) for s, m in R['att_escl']]; PAS_ESCL = [(re.compile(s), m) for s, m in R['pas_escl']]
ATT_OP = re.compile(R['att_op']); PAS_OP = re.compile(R['pas_op'])
SUBTOT = re.compile(r'^(cashcashequivalentsandshortterminvestments|cashandshortterminvestments|cashandcashequivalentsandshortterminvestments)$')

def voci_correnti(data):
    keys = list(data.keys())
    iAC = keys.index('assetscurrent') if 'assetscurrent' in keys else -1
    iA = keys.index('assets') if 'assets' in keys else -1
    iLC = keys.index('liabilitiescurrent') if 'liabilitiescurrent' in keys else -1
    att = [k for k in keys[:iAC] if not SUBTOT.match(k)] if iAC > 0 else []
    # dettaglio lordo / fondo svalutazione di una voce che compare anche al netto: si conta solo il netto (evita il doppio conteggio)
    for fam in ('receivable', 'inventor'):
        if any(fam in k and 'net' in k and 'gross' not in k for k in att):
            att = [k for k in att if not (fam in k and (('gross' in k) or k.startswith(('allowance', 'lessallowance', 'inventoryvaluationreserves', 'inventoryreserve'))))]
    iniz = iA + 1 if iA >= 0 else (iAC + 1 if iAC >= 0 else 0)
    pas = [k for k in keys[iniz:iLC] if 'noncurrent' not in k] if iLC > iniz else []
    return att, pas

def classifica(tag, sez):
    for rx, m in (ATT_ESCL if sez == 'A' else PAS_ESCL):
        if rx.search(tag): return 'ESCLUSA', m, 0
    noto = bool((ATT_OP if sez == 'A' else PAS_OP).search(tag))
    return 'OPERATIVA', ('voce operativa' if noto else 'NON RICONOSCIUTA: contata come operativa, da verificare'), (0 if noto else 1)

def circolante(bil, years, dati, reg=None):
    """bil: {anno: dict ordinato tag->valore in dollari}; years: anni decrescenti; dati: {anno:{riga:valore}} (righe del foglio Dati).
    ritorna {anno: {'att','pas','wc','var','fx','usata',...}}"""
    reg = reg or {}
    out = {}
    for y in years:
        d = bil.get(str(y)) or bil.get(y)
        if not d: continue
        att, pas = voci_correnti(d)
        a = sum(float(d[t]) / 1e6 for t in att if t in d and isinstance(d[t], (int, float)) and classifica(t, 'A')[0] == 'OPERATIVA')
        p = sum(float(d[t]) / 1e6 for t in pas if t in d and isinstance(d[t], (int, float)) and classifica(t, 'P')[0] == 'OPERATIVA')
        out[y] = {'att': a, 'pas': p, 'wc': a - p}
    for i, y in enumerate(years):
        if y not in out: continue
        yp = years[i + 1] if i + 1 < len(years) else None
        o = out[y]; dy = dati.get(y, {}); N = lambda x: x if isinstance(x, (int, float)) else 0.0
        if yp is None or yp not in out: o['var'] = None; o['fx'] = None; o['usata'] = None; continue
        o['var'] = o['wc'] - out[yp]['wc']
        cashp = N(dati.get(yp, {}).get(20))   # riga 20 del foglio Dati = cassa (fg2RowDati cash)
        o['fx'] = (N(dy.get(30)) / cashp * out[yp]['wc']) if cashp else 0.0
        cambi = reg.get((y, 'CAMBI_WC')); acqwc = reg.get((y, 'WC_ACQUISITO'), 0.0)
        wcf = dy.get(31)
        if N(dy.get(36)) == 1 and isinstance(wcf, (int, float)): o['usata'] = wcf
        else: o['usata'] = o['var'] - (cambi if cambi is not None else o['fx']) - N(acqwc)
    return out
