"""Ancora (EPV / crescita stabile) e punto di partenza del DCF manuale, dalla storia. Regole generali."""
import statistics, motore

def ancora(o, dati, years, wacc, rf, prezzo, azioni, debito, cassa, nonop, minoranze, aliq=0.25):
    N = motore.N; ag = motore.aggregati(o)
    rev = N(dati[years[0]].get(4))
    m = []
    for i in range(min(5, len(o[29]))):
        r = N(dati[years[i]].get(4))
        if r: m.append((o[29][i] / (1 - o[13][i])) / r)
    r5 = [x for x in o[112][:5] if isinstance(x, (int, float))]
    if not m or not r5 or not rev: return None
    margine = sum(m) / len(m); roic = statistics.median(r5)
    if roic <= 0: return {'valore_per_azione': None, 'motivo': 'ROIC mediano 5 anni non positivo'}
    guad = rev * margine * (1 - aliq)
    stor = ag[111][0] / ag[109][0] if ag[109][0] > 0 else None
    manut = min(stor, rf / roic) if stor is not None and stor > 0 else rf / roic
    fcff = guad * (1 - manut)
    if wacc <= rf: return {'valore_per_azione': None, 'motivo': 'costo del capitale non sopra la crescita perpetua'}
    op = fcff / (wacc - rf); eq = op + cassa + nonop - debito - minoranze
    v = eq / azioni
    return {'ricavi': rev, 'margine': margine, 'aliquota': aliq, 'utili_sostenibili': guad, 'manutenzione': manut, 'manutenzione_storica': stor, 'manutenzione_damodaran': rf / roic,
            'fcff': fcff, 'costo_capitale': wacc, 'crescita': rf, 'roic_atteso': roic, 'valore_operativo': op, 'cassa': cassa, 'non_operativi': nonop, 'debito': debito,
            'valore_per_azione': v, 'margine_sicurezza': (1 - prezzo / v) if v > 0 else None}

def ginzu_default(o, dati, years, prezzo, azioni, wacc, rf, debito, cassa, nonop, minoranze):
    N = motore.N; d = lambda y, r: N(dati[y].get(r))
    y0 = years[0]; rev0 = d(y0, 4)
    n = min(5, len(years) - 1)
    g = ((rev0 / d(years[n], 4)) ** (1 / n) - 1) if n > 0 and d(years[n], 4) > 0 and rev0 > 0 else 0.05
    g = max(-0.1, min(0.25, g))
    mar = [(o[29][i] / (1 - o[13][i])) / d(years[i], 4) for i in range(min(5, len(o[29]))) if d(years[i], 4)]
    mt = sum(mar) / len(mar) if mar else 0.1
    ebit = o[29][0] / (1 - o[13][0])
    dr = sum(d(years[i], 4) - d(years[i + 1], 4) for i in range(n)); rn = sum(o[111][i] for i in range(n))
    s2c = dr / rn if rn > 0 and dr > 0 else (rev0 / max(1.0, o[110][0]))
    s2c = max(0.3, min(6.0, s2c))
    return dict(ricavi=rev0, ebit=ebit, patrimonio=d(y0, 26), debito=debito, cassa=cassa, partecipazioni=nonop, minoranze=minoranze, azioni=azioni, prezzo=prezzo,
                aliq_eff=o[13][0], aliq_marg=0.25, g1=g, margine1=ebit / rev0 if rev0 else mt, g2_5=g, margine_target=mt, anno_conv=5, s2c_1_5=s2c, s2c_6_10=s2c,
                riskfree=rf, wacc=wacc, wacc_term=0.085, roic_term=0.12, erp_maturo=0.045)
