"""Binnacle - motore del reinvestimento: traduzione fedele di FG2Motore_v11 (importi in milioni).
Input: tabella 'dati' per anno (stesse righe del foglio 'Crescita 10-K - Dati'), convertitore leasing, registro, circolante.
Anni in ordine DECRESCENTE: Y[0] e' l'anno piu' recente; si calcolano i primi N_ANNI (10), gli altri servono come storia."""
import statistics
N_ANNI = 10

def N(x): return float(x) if isinstance(x, (int, float)) and not isinstance(x, bool) else 0.0
def num(x): return isinstance(x, (int, float)) and not isinstance(x, bool)
def median(v):
    v = [x for x in v if num(x)]
    return statistics.median(v) if v else None

def calcola(inp, vita_rs=5, vita_mkt=3):
    Y = inp['years']; D = inp['dati']; CV = inp.get('conv', {}); REG = inp.get('reg', {})
    d = lambda y, r: D.get(y, {}).get(r)
    cv = lambda k, y: CV.get(y, {}).get(k)
    reg = lambda y, t: REG.get((y, t), 0.0)
    nreg = lambda y, t: 1 if (y, t) in REG else 0
    n = min(N_ANNI, max(1, len(Y) - 1)) if len(Y) < N_ANNI + 1 else N_ANNI; out = {}
    def put(r, i, v): out.setdefault(r, [None] * n)[i] = v
    prev = lambda i: Y[i + 1] if i + 1 < len(Y) else None
    sp = lambda i, rg, k: N(d(Y[i + k], rg)) if i + k < len(Y) else 0.0

    def cap(y):
        if y is None: return 0.0
        capTot, dcn, inv = cv('capTot', y), cv('dcn', y), cv('inv', y)
        base = N(d(y, 26)) + N(d(y, 24)) + N(d(y, 25)) - N(d(y, 20)) - N(d(y, 21)) - N(d(y, 29))
        l = max(0, capTot - N(d(y, 41))) if num(capTot) else 0
        dc = max(0, dcn - N(d(y, 38))) if num(dcn) else 0
        iv = max(reg(y, 'INV_LT'), max(0, inv - N(d(y, 29))) if num(inv) else 0)
        return base + l + dc - iv + N(inp.get('contenuti', {}).get(y))
    def lt(y):     # leasing nel capitale (riga 36)
        c = cv('capTot', y)
        return max(c, N(d(y, 41))) if num(c) else None
    def inv_nonop(y):
        if y is None: return 0.0
        inv = cv('inv', y)
        return max(reg(y, 'INV_LT'), max(0, inv - N(d(y, 29))) if num(inv) else 0)

    for i in range(n):
        y = Y[i]; yp = prev(i)
        put(7, i, y); put(8, i, N(cv('ebit', y))); put(9, i, N(d(y, 34)))
        put(10, i, N(d(y, 5)) + out[8][i])
        imp, ante = N(d(y, 9)), N(d(y, 8))
        put(11, i, imp / ante if ante > 0 else None)
        t = out[11][i]; put(12, i, t if (num(t) and 0.05 <= t <= 0.4) else None)
    med12 = median(out[12])
    for i in range(n):
        y = Y[i]; yp = prev(i)
        put(13, i, out[12][i] if num(out[12][i]) else (med12 if med12 is not None else 0.21))
        put(14, i, N(inp.get('nonric', {}).get(y))); put(15, i, max(reg(y, 'ADDBACK_OPEX'), out[14][i]))
        put(16, i, N(d(y, 10))); put(17, i, N(d(y, 12))); put(18, i, N(d(y, 13)))
        amm_rs = sum((1 / vita_rs if k <= vita_rs else 0) * sp(i, 10, k) for k in range(1, 11))
        a_fin = sum(((vita_rs - k) / vita_rs if k < vita_rs else 0) * sp(i, 10, k) for k in range(0, 11))
        a_ini = sum(((vita_rs - k) / vita_rs if k < vita_rs else 0) * sp(i, 10, k + 1) for k in range(0, 11))
        amm_mk = sum((1 / vita_mkt if k <= vita_mkt else 0) * sp(i, 12, k) for k in range(1, 11))
        m_ini = sum(((vita_mkt - k) / vita_mkt if k < vita_mkt else 0) * sp(i, 12, k + 1) for k in range(0, 11))
        put(20, i, amm_rs); put(21, i, a_fin); put(22, i, a_ini); put(23, i, amm_mk); put(24, i, m_ini)
        put(25, i, 1 if (out[16][i] > 0 and (len(Y) - i) < vita_rs + 1) else 0)
        tx, oi, ab, pg, rs, mk = out[13][i], out[10][i], out[15][i], out[9][i], out[16][i], out[17][i]
        te = out[11][i] if num(out[11][i]) else tx
        put(27, i, (oi + ab - pg) * (1 - tx)); put(28, i, (oi + ab + rs - amm_rs) * (1 - tx))
        put(29, i, (oi + ab + rs - amm_rs + mk - amm_mk) * (1 - tx))
        put(30, i, oi * (1 - te)); put(31, i, (oi + rs - amm_rs) * (1 - te)); put(32, i, (oi + rs - amm_rs + mk - amm_mk) * (1 - te))
        put(34, i, cap(y)); put(35, i, cap(yp))
        put(36, i, lt(y))
        put(37, i, max(0, cv('dcn', y) - N(d(y, 38))) if num(cv('dcn', y)) else 0)
        put(38, i, inv_nonop(y)); put(39, i, N(d(yp, 27)) if yp else 0)
        put(41, i, N(d(y, 14)) - N(d(y, 16)))
        put(42, i, N(inp.get('wc', {}).get(y)))
        put(43, i, reg(y, 'RICLASSIFICA_ACQ')); put(44, i, reg(y, 'ESCLUDI_WC'))
        put(45, i, out[42][i] - out[43][i] - out[44][i])
        put(46, i, N(d(y, 32)) if N(d(y, 36)) == 1 else 0.0)
        put(47, i, N(d(y, 15)))
        a, b = lt(y), (lt(yp) if yp else None)
        put(48, i, (a - b) if (num(a) and num(b)) else 0.0)
        put(49, i, N(d(y, 18))); put(50, i, N(d(y, 19))); put(51, i, reg(y, 'ACQ_NONCASH'))
        put(52, i, N(inp.get('azioni', {}).get(y))); put(53, i, 0.0)
        put(54, i, N(inp.get('contenuti', {}).get(y)))
        put(55, i, 0.0 if N(d(y, 36)) == 1 else N(inp.get('contenuti_wc', {}).get(y)) - N(inp.get('contenuti_wc', {}).get(yp)))
        put(56, i, out[42][i] + out[55][i])
        put(57, i, out[49][i] + out[43][i] + max(out[51][i], out[52][i]) - out[50][i])
        put(58, i, rs - amm_rs); put(59, i, mk - amm_mk); put(60, i, out[34][i] - out[35][i])
        put(61, i, N(d(y, 39)) - N(d(yp, 39)) if yp else N(d(y, 39)))
        dinv = inv_nonop(y) - inv_nonop(yp)
        put(62, i, 1 if (out[61][i] > 0.03 * out[35][i] and dinv < out[61][i] and (nreg(y, 'INV_LT') + nreg(y, 'VERIFICATO')) == 0) else 0)
    R = out
    def somma(rows, i): return sum(R[r][i] for r in rows)
    SC = [  # (nopat, capitale, componenti reinvestimento) per le 12 righe-scenario
        (81, 30, [35], [41, 42, 46, 47, 48, 49, 53, 55]), (85, 27, [35], [41, 45, 46, 47, 48, 57, 53, 55]),
        (89, 30, [35, '-39'], [41, 42, 46, 47, 48, 53, 55]), (93, 27, [35, '-39'], [41, 45, 46, 47, 48, 53, 55]),
        (97, 31, [35, 22], [41, 42, 46, 47, 48, 49, 53, 55, 58]), (101, 28, [35, 22], [41, 45, 46, 47, 48, 57, 53, 55, 58]),
        (105, 32, [35, 22, 24], [41, 42, 46, 47, 48, 49, 53, 55, 58, 59]), (109, 29, [35, 22, 24], [41, 45, 46, 47, 48, 57, 53, 55, 58, 59]),
        (113, 32, [35, 22, 24, '-39'], [41, 42, 46, 47, 48, 53, 55, 58, 59]), (117, 29, [35, 22, 24, '-39'], [41, 45, 46, 47, 48, 53, 55, 58, 59])]
    for (r0, rn, capr, rein) in SC:
        for i in range(n):
            put(r0, i, R[rn][i])
            put(r0 + 1, i, sum((-R[abs(int(c))][i] if isinstance(c, str) else R[c][i]) for c in capr))
            put(r0 + 2, i, somma(rein, i))
            c = R[r0 + 1][i]; put(r0 + 3, i, R[r0][i] / c if c > 0 else None)
    for i in range(n):
        put(63, i, R[60][i] - R[83][i]); put(64, i, N(d(Y[i], 40)) - N(d(prev(i), 40)) if prev(i) else N(d(Y[i], 40)))
        put(65, i, R[63][i] - R[64][i] - max(R[51][i], R[52][i]))
    # --- segnalazioni (righe 67-79) ---
    anyreg = lambda y: 1 if any(k[0] == y for k in REG) else 0
    med67 = None
    for i in range(n):
        rev = N(d(Y[i], 4)); put(67, i, abs(R[56][i]) / rev if rev else None)
    med67 = median(R[67])
    for i in range(n):
        y = Y[i]
        p67 = R[67][i]
        if num(p67): put(68, i, 1 if (p67 > 2.5 * med67 and abs(R[56][i]) > 0.1 * abs(R[18][i])) else 0)
        else: put(68, i, 1 if abs(R[56][i]) > 0.25 * abs(R[18][i]) else 0)
        put(69, i, 1 if (N(d(y, 36)) == 1 and abs(R[56][i] - N(d(y, 31))) <= max(0.1 * abs(R[56][i]), 0.01 * abs(R[18][i]))) else 0)
        put(70, i, 1 if (R[68][i] == 1 and R[69][i] == 0) else 0)
        put(71, i, 1 if (R[68][i] == 1 and R[69][i] == 1) else 0)
        put(72, i, 1 if (abs(R[49][i] + R[52][i]) > 0.15 * R[35][i] and abs(R[49][i] + R[52][i]) > 0.1 * abs(R[18][i]) and abs(R[65][i]) > 0.05 * R[35][i]) else 0)
        put(73, i, 0 if num(R[12][i]) else (0 if sum(1 for v in R[12] if num(v)) >= 3 else 1))
        put(74, i, 0 if num(R[12][i]) else (1 if sum(1 for v in R[12] if num(v)) >= 3 else 0))
        put(75, i, 1 if R[18][i] - N(d(y, 14)) < 0 else 0)
        m35 = median(R[35]); put(76, i, 1 if (m35 is not None and R[35][i] < 0.1 * m35) else 0)
        put(77, i, 1 if (abs(R[65][i]) > 0.05 * R[35][i] and N(d(y, 26)) > 0 and N(d(prev(i), 26) if prev(i) else 0) > 0) else 0)
        ver = nreg(y, 'VERIFICATO')
        a = R[70][i] == 1 and (nreg(y, 'RICLASSIFICA_ACQ') + nreg(y, 'ESCLUDI_WC') + ver) == 0
        b = R[72][i] == 1 and (nreg(y, 'RICLASSIFICA_ACQ') + nreg(y, 'ACQ_NONCASH') + ver) == 0
        c_ = R[73][i] == 1 and anyreg(y) == 0
        e = R[62][i] == 1 and (nreg(y, 'INV_LT') + ver) == 0
        put(78, i, 1 if (a or b or c_ or (R[76][i] == 1 and anyreg(y) == 0) or (R[77][i] == 1 and ver == 0) or e) else 0)
        put(79, i, 1 if (a or b or c_ or e) else 0)
    return out


def aggregati(out):
    """colonne B (10 anni) e C (5 anni piu' recenti) del foglio: somme per riga (le righe 7/11-13 e i rapporti non si sommano)"""
    ag = {}
    for r, v in out.items():
        if r in (7, 11, 12, 13) or r in (84, 88, 92, 96, 100, 104, 108, 112, 116, 120): continue
        vals = [x for x in v if isinstance(x, (int, float))]
        ag[r] = (sum(vals), sum(x for x in v[:5] if isinstance(x, (int, float))))
    for r0 in (81, 85, 89, 93, 97, 101, 105, 109, 113, 117):   # ROIC aggregato = somma NOPAT / somma capitale iniziale
        a, c = ag[r0], ag[r0 + 1]
        ag[r0 + 3] = (a[0] / c[0] if c[0] > 0 else None, a[1] / c[1] if c[1] > 0 else None)
    return ag
