"""Binnacle - Rendimento atteso: il tasso di rendimento annuo che si ottiene comprando oggi al prezzo di mercato se l'azienda realizza i flussi dell'Autopilota
(crescita fondamentale per 10 anni, poi crescita terminale = tasso privo di rischio). E' il tasso che rende il valore dell'azienda uguale al suo prezzo (IRR implicito).
Per le societa' dove l'Autopilota non e' calcolabile non si da' un numero."""
def irr_implicito(flussi, fT, g, ev, lo=None, hi=0.60):
    """flussi: FCFF anni 1..n; fT: FCFF del primo anno dopo l'orizzonte; g: crescita terminale. Risolve per bisezione r > g."""
    n = len(flussi)
    def val(r): return sum(f / (1 + r) ** (i + 1) for i, f in enumerate(flussi)) + fT / (r - g) / (1 + r) ** n
    lo = (g + 0.0005) if lo is None else lo
    if ev <= 0 or val(hi) > ev or val(lo) < ev: return None
    for _ in range(80):
        m = (lo + hi) / 2
        if val(m) > ev: lo = m
        else: hi = m
    return (lo + hi) / 2

def rendimento_atteso(v, prezzo):
    """v: risultato di autopilota.autopilota. Ritorna dict o None."""
    if not v or v.get('valore_per_azione') is None or not prezzo or not v.get('azioni'): return None
    ter = v['terminale']; fl = [r['fcff'] for r in v['tabella']]
    ev = prezzo * v['azioni'] + (v.get('debito') or 0) + (v.get('minoranze') or 0) - (v.get('cassa') or 0) - (v.get('non_operativi') or 0)
    g = ter['g']; fT = ter['fcff']
    r = irr_implicito(fl, fT, g, ev)
    if r is None: return {'irr': None, 'motivo': 'il prezzo e i flussi previsti non danno un tasso calcolabile (flussi negativi o prezzo fuori scala)'}
    w = v['wacc']['wacc'] if isinstance(v['wacc'], dict) else v['wacc']
    return {'irr': r, 'wacc': w, 'spread': r - w, 'ev_mercato': ev, 'g_terminale': g,
            'quota_terminale': (fT / (r - g) / (1 + r) ** len(fl)) / ev if ev else None}
