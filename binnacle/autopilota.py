"""Binnacle - valutazione 'Autopilota' (v0): DCF a 10 anni in cui crescita e reinvestimento vengono dalla storia (motore) e il costo del capitale dalle tabelle Damodaran.
Regole generali, nessun aggiustamento per azienda. Crescita anni 1-5 = reinvestimento/capitale (10 anni, scenario R&S+marketing normalizzato), tetto 10% (come la colonna ADJ del foglio);
reinvestimento = crescita / ROIC; anni 6-10 sfumano verso il terminale (g = tasso privo di rischio, ROIC = media pesata col ROIC storico, costo del capitale 8,5%)."""
import statistics, motore, costo_capitale as cc

def autopilota(o, dati, years, ticker, prezzo, azioni, riskfree, minoranze=0.0, conv=None, interessi=None,
               tetto_g=0.10, wacc_term=0.085, w_roic=0.25, aliq_marg=0.25):
    N = motore.N
    ag = motore.aggregati(o)
    nopat, cap, rein, roic = ag[109][0], ag[110][0], ag[111][0], ag[112][0]
    avv = []
    if roic is None or roic <= 0 or rein <= 0 or cap <= 0 or nopat <= 0:
        return {'valore_per_azione': None, 'motivo': 'ROIC o reinvestimento storico non positivi: la crescita fondamentale non e\' calcolabile', 'avvisi': avv}
    g_f = rein / cap
    g_term = riskfree
    g = min(g_f, tetto_g)
    if g < g_term: g = g_term; avv.append('crescita fondamentale sotto il tasso privo di rischio: usato il tasso privo di rischio')
    if g_f > tetto_g: avv.append(f'crescita fondamentale {g_f:.1%} limitata al {tetto_g:.0%}')
    er = g / roic
    r5 = [x for x in o[112][:5] if isinstance(x, (int, float))]
    med5 = statistics.median(r5) if r5 else None
    roic_term = min(0.2, max(wacc_term, wacc_term + w_roic * (med5 - wacc_term))) if med5 is not None else wacc_term
    # base: EBIT rettificato (R&S e marketing) dell'ultimo anno, aliquota normalizzata
    tx = o[13][0]; ebit0 = o[29][0] / (1 - tx)
    # costo del capitale
    y0 = years[0]; d = lambda r: N(dati[y0].get(r))
    cv = conv or {}
    capTot = cv.get(y0, {}).get('capTot')
    debito = d(24) + d(25) + (max(0, capTot - d(41)) if isinstance(capTot, (int, float)) else 0.0)
    cassa = d(20) + d(21)
    inv = cv.get(y0, {}).get('inv')
    nonop = d(29) + (max(0, inv - d(29)) if isinstance(inv, (int, float)) else 0.0)
    intx = d(42)
    cop = (d(5) / intx) if intx else None
    w = cc.costo_capitale(ticker, prezzo, azioni, debito, interessi or intx, cop, riskfree)
    if not w: return {'valore_per_azione': None, 'motivo': 'settore Damodaran non trovato per il ticker', 'avvisi': avv}
    # proiezione
    gs = [g] * 5 + [g - (g - g_term) * k / 5 for k in range(1, 6)]
    ers = [er] * 5 + [er - (er - g_term / roic_term) * k / 5 for k in range(1, 6)]
    ws = [w['wacc']] * 5 + [w['wacc'] - (w['wacc'] - wacc_term) * k / 5 for k in range(1, 6)]
    ts = [tx] * 5 + [tx + (aliq_marg - tx) * k / 5 for k in range(1, 6)]
    e = ebit0; f = 1.0; pv = 0.0; flussi = []; tab = []
    for i in range(10):
        e *= 1 + gs[i]; n_ = e * (1 - ts[i]); fc = n_ * (1 - ers[i]); f /= 1 + ws[i]; pv += fc * f; flussi.append(fc)
        tab.append({'anno': i + 1, 'crescita': gs[i], 'ebit': e, 'aliquota': ts[i], 'nopat': n_, 'reinvestimento_pct': ers[i], 'reinvestimento': n_ * ers[i], 'fcff': fc, 'costo_capitale': ws[i], 'fattore': f, 'pv': fc * f})
    eT = e * (1 + g_term); nT = eT * (1 - aliq_marg); fT = nT * (1 - g_term / roic_term)
    tv = fT / (wacc_term - g_term); pvtv = tv * f
    op = pv + pvtv
    eq = op - debito - minoranze + cassa + nonop
    vps = eq / azioni
    return {'valore_per_azione': vps, 'prezzo': prezzo, 'prezzo_su_valore': prezzo / vps if vps > 0 else None, 'wacc': w, 'g': g, 'g_fondamentale': g_f,
            'reinvestimento': er, 'roic_storico': roic, 'roic_terminale': roic_term, 'valore_operativo': op, 'pv_flussi': pv, 'pv_terminale': pvtv,
            'quota_terminale': pvtv / op, 'debito': debito, 'cassa': cassa, 'non_operativi': nonop, 'ebit_base': ebit0, 'flussi': flussi, 'tabella': tab, 'terminale': {'fcff': fT, 'g': g_term, 'costo_capitale': wacc_term, 'tv': tv, 'roic': roic_term}, 'minoranze': minoranze, 'azioni': azioni, 'avvisi': avv}
