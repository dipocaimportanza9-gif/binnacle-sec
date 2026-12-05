"""Binnacle - DCF a 10 anni stile Ginzu (Damodaran), porting dei fogli 'Valore intrinseco · Decidi la rotta (completo)' (Ipotesi + Risultati).
Funzione pura: tutte le ipotesi sono input esplicito. I numeri sono in unita' coerenti (milioni)."""

def valuta(a):
    """a: dict con: ricavi, ebit, patrimonio, debito, cassa, partecipazioni, minoranze, azioni, prezzo, aliq_eff, aliq_marg,
    g1, margine1, g2_5, margine_target, anno_conv, s2c_1_5, s2c_6_10, riskfree, wacc,
    [wacc_term, roic_term, p_fallimento, fallimento_su ('V'|'B'), ricavo_fallimento, ritardo (None|0..3), aliq_marg_da_eff (bool),
     nol, rf_term (None), g_perp (None), cassa_bloccata (None), aliq_cassa, erp_maturo, opzioni (valore)]"""
    g = lambda k, d=None: a.get(k, d) if a.get(k) is not None else d
    R0, E0 = a['ricavi'], a['ebit']
    rf = a['riskfree']
    rf_term = g('rf_term'); gp = g('g_perp')
    g_term = gp if gp is not None else (rf_term if rf_term is not None else rf)
    erp = g('erp_maturo', 0.045)
    wacc_term = g('wacc_term') if g('wacc_term') is not None else (rf_term if rf_term is not None else rf) + erp
    # ricavi
    gr = [a['g1']] + [a['g2_5']] * 4 + [a['g2_5'] - (a['g2_5'] - g_term) * k / 5 for k in range(1, 6)]   # anni 1..10
    rev = [R0]
    for x in gr: rev.append(rev[-1] * (1 + x))
    revM = rev[-1] * (1 + g_term)
    # margine
    conv = a['anno_conv']; tgt = a['margine_target']; m1 = a['margine1']
    mar = [m1] + [tgt if y > conv else tgt - ((tgt - m1) / conv) * (conv - y) for y in range(2, 11)]
    ebit = [mar[i] * rev[i + 1] for i in range(10)]
    ebitM = mar[-1] * revM
    # aliquote
    te = a['aliq_eff']; tm = te if g('aliq_marg_da_eff') else a['aliq_marg']
    tax = [te] * 5 + [te + (tm - te) * k / 5 for k in range(1, 6)]
    # NOL e NOPAT
    nol = [g('nol', 0.0)]; nopat = []
    for i in range(10):
        e = ebit[i]; n = nol[-1]
        nopat.append((e if e < n else e - (e - n) * tax[i]) if e > 0 else e)
        nol.append(-e + n if e < 0 else (n - e if n > e else 0.0))
    nopatM = ebitM * (1 - tm)
    # reinvestimento
    s2c = [a['s2c_1_5']] * 5 + [a['s2c_6_10']] * 5
    lag = g('ritardo')
    revx = rev + [revM, revM * (1 + g_term), revM * (1 + g_term) ** 2, revM * (1 + g_term) ** 3]
    rein = []
    for i in range(10):           # i=0 -> anno 1; rev[i+1] e' il ricavo dell'anno
        if lag is None: d = revx[i + 2] - revx[i + 1]
        elif lag == 0: d = revx[i + 1] - revx[i]
        elif lag == 2: d = revx[i + 3] - revx[i + 2]
        elif lag == 3: d = revx[i + 4] - revx[i + 3]
        else: d = revx[i + 2] - revx[i + 1]
        rein.append(d / s2c[i])
    roic_term = g('roic_term') if g('roic_term') is not None else wacc_term
    reinM = (g_term / roic_term) * nopatM if g_term > 0 else 0.0
    fcff = [nopat[i] - rein[i] for i in range(10)]; fcffM = nopatM - reinM
    # sconto
    w0 = a['wacc']; wacc = [w0] * 5 + [w0 - (w0 - wacc_term) * k / 5 for k in range(1, 6)]
    f = 1.0; pv = []; df = []
    for i in range(10):
        f *= 1 / (1 + wacc[i]); df.append(f); pv.append(fcff[i] * f)
    tv = fcffM / (wacc_term - g_term); pvtv = tv * df[-1]
    tot = pvtv + sum(pv)
    pf = g('p_fallimento', 0.0)
    ricavo = ((a['patrimonio'] + a['debito']) * g('ricavo_fallimento', 0.5)) if g('fallimento_su', 'V') == 'B' else tot * g('ricavo_fallimento', 0.5)
    op = tot * (1 - pf) + ricavo * pf
    cassa = a['cassa'] if g('cassa_bloccata') is None else a['cassa'] - g('cassa_bloccata') * (a['aliq_marg'] - g('aliq_cassa', 0.15))
    eq = op - a['debito'] - a['minoranze'] + cassa + a['partecipazioni']
    eq_comuni = eq - g('opzioni', 0.0)
    vps = eq_comuni / a['azioni']
    cap = [a['patrimonio'] + a['debito'] - a['cassa']]
    for r in rein: cap.append(cap[-1] + r)
    roic = [nopat[i] / cap[i] for i in range(10)]
    return {'valore_per_azione': vps, 'valore_azioni': eq_comuni, 'valore_operativo': op, 'pv_flussi': sum(pv), 'pv_terminale': pvtv,
            'tv': tv, 'prezzo_su_valore': (a['prezzo'] / vps if vps else None), 'ricavi': rev, 'ebit': ebit, 'nopat': nopat, 'reinvestimento': rein,
            'fcff': fcff, 'wacc': wacc, 'roic': roic, 'capitale': cap, 'wacc_term': wacc_term, 'g_term': g_term}
