"""Costo del capitale (porting del foglio 'Cost of Capital 2026'): beta di settore Damodaran, spread da copertura interessi, ERP 4,5%."""
import json, os
T = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tabelle_damodaran.json')))

def spread_da_copertura(cop):
    for a, b, rating, sp in T['spread']:
        if a - 1e-6 <= cop <= b + 1e-6 + 0.000001: return sp, rating
    return T['spread'][-1][3], T['spread'][-1][2]

def costo_capitale(ticker, prezzo, azioni, debito, interessi, copertura, riskfree, erp=0.045, aliq=0.25, scadenza=10.0):
    """Importi in milioni. Ritorna dict con costo del capitale (WACC) e componenti. Settore: tabella Damodaran per ticker."""
    ind = T['industria'].get(ticker)
    if not ind: return None
    beta_u = T['beta_settore'][ind[0]]
    sp, rating = spread_da_copertura(copertura if copertura is not None else 100000.0)
    kd = riskfree + sp
    mv_debito = (interessi * (1 - (1 + kd) ** -scadenza) / kd + debito / (1 + kd) ** scadenza) if debito else 0.0
    mv_eq = prezzo * azioni
    beta_l = beta_u * (1 + (1 - aliq) * (mv_debito / mv_eq))
    ke = riskfree + erp * beta_l
    cap = mv_eq + mv_debito
    w = mv_eq / cap * ke + mv_debito / cap * kd * (1 - aliq)
    return {'wacc': w, 'ke': ke, 'kd': kd, 'beta_u': beta_u, 'beta_l': beta_l, 'rating': rating, 'settore': ind[0], 'mv_debito': mv_debito}
