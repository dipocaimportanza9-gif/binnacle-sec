"""Convertitore leasing (porting di ConvertitoreLeasingSEC_v2): da concetti SEC a
capTot (debito leasing), ebit (rettifica EBIT), rein (reinvestimento in leasing), dcn, inv.
Nessuna stima: se gli impegni non ci sono l'anno resta vuoto (None)."""
import json, os

SPREAD = 0.01

def _g(c, k, y):
    return (c.get(k) or {}).get(str(y))

def npv(r, flows):
    return sum(f / (1 + r) ** (i + 1) for i, f in enumerate(flows))

def pv_impegni(r, im, it, ninc):
    p = npv(r, im)
    if ninc > 0 and it > 0:
        p += it / ninc * (1 - (1 + r) ** -ninc) / r / (1 + r) ** 5
    return p

def converti(concetti, tb, spread=SPREAD, rettifica_dopo=False, affitti=None):
    """concetti: dict serie per anno; tb: {anno: Treasury10Y alla chiusura (0.0227)}.
    Ritorna {anno: dict(reg, pv, tot, capTot, ebit, rein, vita, amm, ninc, met, avvisi)}"""
    c = concetti
    anni = sorted({int(y) for k in ('opCost', 'opLiab', 'imp1', 'imp1y', 'dCur') for y in (c.get(k) or {})})
    # anno di adozione: primo anno >=2019 con leasing operativi in bilancio
    ad = 0
    for y in anni:
        if y >= 2019 and (_g(c, 'opLiab', y) or 0) > 0:
            ad = y; break
    if not ad: ad = 2019
    D = {}
    for y in anni:
        d = {'anno': y, 'avvisi': []}
        d['reg'] = 'ASC 842' if y >= ad else 'ASC 840'
        d['aff'] = _g(c, 'opCost', y)
        if d['aff'] is None and affitti: d['aff'] = affitti.get(y)
        if d['reg'] == 'ASC 840' and d['aff'] is None: d['avvisi'].append('%d: spesa per affitti non letta, rettifica EBIT non calcolata' % y)
        capc, capn, capt = _g(c, 'capCur', y), _g(c, 'capNon', y), _g(c, 'capTot', y)
        if d['reg'] == 'ASC 842':
            opT = _g(c, 'opLiab', y)
            if opT is None and _g(c, 'opCur', y) is not None and _g(c, 'opNon', y) is not None:
                opT = _g(c, 'opCur', y) + _g(c, 'opNon', y)
            if opT is None: d['avvisi'].append('%d: leasing operativi in bilancio non letti' % y)
            fin = _g(c, 'finLiab', y)
            if fin is None: fin = capt
            d['met'] = 'in bilancio'
            d['pv'] = opT
            d['tot'] = (opT + (fin or 0)) if opT is not None else None
            d['cap'] = 0
        else:
            i = [_g(c, 'imp%dy' % k, y) for k in range(1, 6)]
            tot = _g(c, 'imp1', y)
            oltre = _g(c, 'impOltre', y)
            ok = all(x is not None for x in i)
            if ok and oltre is None and tot is not None:
                oltre = tot - sum(i)
            if ok and oltre is not None and oltre >= 0 and tb.get(y) is not None:
                r = tb[y] + spread
                avg = sum(i) / 5
                ninc = max(1, round(oltre / avg)) if (oltre > 0 and avg > 0) else 0
                d.update(met='impegni', r=r, ninc=ninc, pv=pv_impegni(r, i, oltre, ninc), it=oltre, im=i)
                scf = (capc or 0) + (capn or 0) if (capc is not None or capn is not None) else (capt or 0)
                d['tot'] = d['pv'] + scf
                d['cap'] = d['pv']
                d['vita'] = 5 + ninc
            else:
                d.update(met='', pv=None, tot=None, cap=0)
                d['avvisi'].append('%d: impegni leasing non letti, nessuna stima' % y)
        D[y] = d
    ys = sorted(D)
    for k, y in enumerate(ys):
        d, p = D[y], D[ys[k - 1]] if k else None
        d['amm'] = d['ebit'] = d['rein'] = None
        if p is None: continue
        if d['reg'] == 'ASC 840':
            if p.get('pv') is not None and p.get('vita') and d['aff'] is not None:
                d['amm'] = p['pv'] / p['vita']
                d['ebit'] = d['aff'] - d['amm']
        else:
            if rettifica_dopo and p.get('pv') is not None and p.get('r') is not None:
                d['ebit'] = p['pv'] * p['r']
            else:
                d['ebit'] = 0
        if d.get('tot') is not None and p.get('tot') is not None:
            d['rein'] = d['tot'] - p['tot']
    for y in ys:
        D[y]['capTot'] = D[y].get('tot')
    return D

if __name__ == '__main__':
    import sys
    tk = sys.argv[1]
    d = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'sec_%s.json' % tk)))
    tbv = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {}
    R = converti(d['concetti'], {int(k): v for k, v in tbv.items()})
    for y, x in R.items():
        print(y, x['reg'], x.get('met'), *(None if x.get(k) is None else round(x[k], 3) for k in ('pv', 'tot', 'amm', 'ebit', 'rein')))


def carica_dgs10(path):
    """CSV FRED DGS10 (observation_date,DGS10) -> lista ordinata [(data, tasso decimale)]"""
    out = []
    for riga in open(path):
        p = riga.strip().split(',')
        if len(p) == 2 and p[1] not in ('', '.', 'DGS10'):
            try: out.append((p[0], float(p[1]) / 100))
            except ValueError: pass
    return sorted(out)

def tb_da_fine_anno(dgs10, fine_anno):
    """ultimo Treasury 10Y disponibile alla data (o prima) di chiusura di ogni esercizio"""
    tb = {}
    for y, dt in fine_anno.items():
        v = [t for d, t in dgs10 if d <= dt]
        if v: tb[int(y)] = v[-1]
    return tb
