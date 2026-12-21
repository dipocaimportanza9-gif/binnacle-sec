"""Binnacle - parametri del Monte Carlo (stessa logica del Monte Carlo del foglio Master Console, mcAuto, senza stime degli analisti).
Il centro di ogni ipotesi e' quello del modello a 10 anni della scheda (rec['ginzu']); l'incertezza (deviazione standard) viene
dalla storia dei 10-K dell'azienda. Il sito fa le 10.000 prove nel browser con lo stesso modello (sito/ginzu.js).
- (dev. std. robuste: 1,4826 x deviazione assoluta mediana, cosi' un anno letto male non le sballa)
- crescita: dev. std. dei tassi composti a 5 anni mobili dei ricavi (fino a 15 anni), almeno 2 punti;
- margine operativo (R&S e marketing come investimento): dev. std. delle medie a 5 anni mobili, almeno 1,5 punti;
- ricavi per dollaro investito: dev. std. della storia annuale (ricavi / capitale investito, tra 0,3 e 6 come nel modello), tra 0,1 e meta' del valore;
- costo del capitale: dev. std. da errore del beta (0,07 x premio) e del premio (0,8 punti x beta 1) di Damodaran;
- tasso privo di rischio: dev. std. delle variazioni a 5 anni del Treasury a 10 anni (fine anno, fino a 30 anni), tra 0,4 e 2,5 punti;
  sposta nello stesso modo il costo del capitale dei primi anni e quello dopo l'anno 10;
- costo del capitale dopo l'anno 10: dev. std. 0,8 punti;
- ROIC dopo l'anno 10 = costo del capitale dopo l'anno 10 + vantaggio da 0 a 4 punti, = 4 punti x qualita' storica del ROIC
  (livello rispetto al costo del capitale 40%, anni sopra il costo 30%, stabilita' 30%, ridotta sotto i 10 anni);
- legame crescita-margine: correlazione di Spearman tra crescita e margine a 5 anni mobili, ridotta verso zero (finestre sovrapposte)."""
import math

def _stat(a):
    a = [x for x in a if x is not None]; n = len(a)
    if not n: return None, None, 0
    m = sum(a) / n; v = sum((x - m) ** 2 for x in a) / max(1, n - 1)
    return m, math.sqrt(v), n

def _robusta(a):
    """dev. std. robusta: 1,4826 x deviazione assoluta mediana (un anno sbagliato non la sposta)."""
    a = sorted(x for x in a if x is not None); n = len(a)
    if n < 2: return None, n
    med = lambda v: v[(len(v) - 1) // 2] if len(v) % 2 else (v[len(v) // 2 - 1] + v[len(v) // 2]) / 2
    m = med(a); return 1.4826 * med(sorted(abs(x - m) for x in a)), n

def _ranghi(a):
    idx = sorted(range(len(a)), key=lambda i: a[i]); r = [0.0] * len(a); i = 0
    while i < len(a):
        j = i
        while j + 1 < len(a) and a[idx[j + 1]] == a[idx[i]]: j += 1
        for k in range(i, j + 1): r[idx[k]] = (i + j) / 2
        i = j + 1
    return r

def _spearman(a, b):
    ra, rb = _ranghi(a), _ranghi(b); n = len(a); ma = sum(ra) / n; mb = sum(rb) / n
    sa = sum((x - ma) ** 2 for x in ra); sb = sum((x - mb) ** 2 for x in rb); c = sum((ra[i] - ma) * (rb[i] - mb) for i in range(n))
    return c / math.sqrt(sa * sb) if sa and sb else 0.0

def sd_riskfree(dgs10):
    """dgs10: lista [(data, tasso)] -> dev. std. delle variazioni a 5 anni del tasso di fine anno (ultimi 30 anni)."""
    fine = {}
    for d, x in dgs10: fine[d[:4]] = x          # ultimo valore dell'anno
    ser = [fine[y] for y in sorted(fine)][-31:-1] if len(fine) > 1 else []
    dif = [ser[i] - ser[i - 5] for i in range(5, len(ser))]
    m, s, n = _stat(dif)
    return max(0.004, min(0.025, s)) if n >= 8 else 0.012

def parametri(gz, o, dati, years, sd_rf, FIN=15):
    """gz: rec['ginzu']; o: uscita del motore; dati/years come nel motore (years decrescenti)."""
    if not gz: return None
    N = lambda x: float(x) if isinstance(x, (int, float)) and not isinstance(x, bool) else None
    ys = sorted(years)                                         # crescenti
    rev = [N(dati[y].get(4)) for y in ys]
    cagr = []; idx = []
    for i in range(max(5, len(ys) - FIN), len(ys)):
        if rev[i - 5] and rev[i] and rev[i - 5] > 0 and rev[i] > 0: cagr.append((rev[i] / rev[i - 5]) ** 0.2 - 1); idx.append(i)
    # margini (R&S e marketing come investimento, come nel modello) e capitale: solo gli anni calcolati dal motore (i piu' recenti)
    nm = len(o[29]); marY = {}; stc = []; roic = []
    for i in range(nm):
        y = years[i]; r = N(dati[y].get(4)); t = o[13][i] if o[13][i] is not None else 0.25
        if r and r > 0 and o[29][i] is not None and t < 1: marY[y] = o[29][i] / (1 - t) / r
        if r and r > 0 and o[110][i] and o[110][i] > 0: stc.append(max(0.3, min(6.0, r / o[110][i])))   # stessi limiti del modello
        if o[112][i] is not None: roic.append(o[112][i])
    mar5 = []; gm = []
    for k, i in enumerate(idx):
        w = [marY.get(ys[j]) for j in range(i - 4, i + 1)]; w = [x for x in w if x is not None]
        if len(w) >= 3: mar5.append(sum(w) / len(w)); gm.append((cagr[k], mar5[-1]))
    gS = _robusta(cagr); mS = _robusta(mar5); sS = _robusta(stc[:FIN])
    rho_h = _spearman([a for a, _ in gm], [b for _, b in gm]) if len(gm) > 5 else 0.0
    n_eff = max(3, len(gm) / 5); rho = max(-0.5, min(0.7, rho_h * n_eff / (n_eff + 4)))
    # ROIC dopo l'anno 10: vantaggio sul costo del capitale di lungo periodo pesato dalla qualita' storica
    cl = gz.get('wacc_term') or 0.085
    rv = sorted(roic); nR = len(rv)
    med = (rv[(nR - 1) // 2] if nR % 2 else (rv[nR // 2 - 1] + rv[nR // 2]) / 2) if nR else 0.0
    rm, rs, _ = _stat(roic)
    cv = rs / rm if rm and rm > 0 and rs is not None else 1.0
    livello = max(0.0, min(1.0, (med - cl) / 0.15)); persist = (sum(1 for x in roic if x > cl) / nR) if nR else 0.0
    stab = max(0.0, min(1.0, 1 - cv / 0.8)); conf = min(1.0, nR / 10)
    score = conf * (0.4 * livello + 0.3 * persist + 0.3 * stab)
    erp = gz.get('erp_maturo') or 0.045
    r4 = lambda x: None if x is None else round(x, 5)
    return {
        'g': {'s': r4(max(0.02, min(0.12, gS[0] if gS[1] >= 3 else 0.04))), 'n': gS[1]},
        'm': {'s': r4(max(0.015, min(0.1, mS[0] if mS[1] >= 3 else 0.03))), 'n': mS[1]},
        'stc': {'s': r4(max(0.1, min(0.5 * (gz.get('s2c_1_5') or 1.5), sS[0] if sS[1] >= 3 else 0.3))), 'n': sS[1]},
        'c': {'s': r4(math.sqrt((0.07 * erp) ** 2 + 0.008 ** 2))},
        'rf': {'s': r4(sd_rf)},
        'cl': {'s': 0.008},
        'rt': {'m': r4(0.04 * score), 's': r4(0.004 + 0.008 * (1 - score)), 'qualita': round(score, 3), 'livello': round(livello, 3), 'persist': round(persist, 3),
               'stab': round(stab, 3), 'anni': nR, 'mediana': r4(med)},
        'rho': round(rho, 3), 'rho_storico': round(rho_h, 3),
    }
