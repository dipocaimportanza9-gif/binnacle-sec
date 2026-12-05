"""Binnacle - perimetro e punteggio di affidabilita' 0-10 (porting di FG2Motore_v11, parte punteggio). Regole generali, nessun aggiustamento per azienda."""
import motore

def _in(sic, *r): return sic is not None and any(a <= sic <= b for a, b in r)

def perimetro(S, rev, oi):
    """-> (rosso:list[str], arancio:list[str], mod:dict). rev/oi: serie dal piu' recente"""
    sic = int(S['sic']) if S.get('sic') not in (None, '') else None
    rosso, mod = [], {}
    if str(S.get('ambito') or '').startswith('senza dati us-gaap'): rosso.append('emittente estero (20-F) o senza bilancio 10-K us-gaap')
    if _in(sic, (6770, 6770)): rosso.append(f'societa\' veicolo / SPAC (SIC {sic})')
    elif _in(sic, (6790, 6799), (6500, 6599)): rosso.append(f'immobiliare, REIT o trust (SIC {sic})'); mod['imm'] = 1
    elif _in(sic, (6000, 6499)): rosso.append(f'banca, assicurazione o societa\' finanziaria (SIC {sic})'); mod['fin'] = 1
    elif _in(sic, (6700, 6769), (6771, 6789)): rosso.append(f'holding o veicolo di investimento (SIC {sic})'); mod['fin'] = 1
    if _in(sic, (1000, 1499), (2900, 2999)): rosso.append(f'petrolio, gas, miniere o materie prime (SIC {sic})'); mod['mat'] = 1
    elif _in(sic, (1500, 1799), (2400, 2499), (2810, 2829), (2860, 2899), (3300, 3399), (3710, 3719), (4512, 4512), (4522, 4522)):
        rosso.append(f'azienda ciclica: edilizia, legno, chimica, acciaio, auto o compagnie aeree (SIC {sic})'); mod['cic'] = 1
    o = [x for x in oi if isinstance(x, (int, float))]
    neg5 = sum(1 for x in oi[:5] if isinstance(x, (int, float)) and x < 0)
    uOi = o[0] if o else None
    if (uOi is not None and uOi <= 0) or neg5 >= 2:
        rosso.append('in perdita: utile operativo ' + ('negativo nell\'ultimo anno' if uOi is not None and uOi <= 0 else f'negativo in {neg5} degli ultimi 5 anni'))
    nAnni = max(sum(1 for x in rev if isinstance(x, (int, float)) and x > 0), len(o))
    if nAnni < 5: rosso.append(f'poca storia: solo {nAnni} bilanci 10-K (servono almeno 5)')
    return rosso, mod, sic, nAnni, neg5, uOi

def punteggio(S, rev, oi, eq_ultimo, out):
    """out = risultato di motore.calcola; rev/oi = serie annuali (piu' recente prima) su tutti gli anni disponibili"""
    rosso, mod, sic, nAnni, neg5, uOi = perimetro(S, rev, oi)
    pen = []; pS = 0.0
    def add(pt, tx):
        nonlocal pS
        if pt > 0: pen.append(f'-{pt:g} {tx}'); pS += pt
    pSet, tSet = 0, ''
    if str(S.get('ambito') or '').startswith('senza dati us-gaap'): pSet, tSet = 6, 'emittente estero o senza bilancio 10-K'
    if _in(sic, (6770, 6770)) or mod.get('fin'):
        if pSet < 6: pSet, tSet = 6, 'finanziaria, assicurativa o SPAC'
    if mod.get('mat') and pSet < 4: pSet, tSet = 4, 'petrolifera, mineraria o materie prime'
    if mod.get('cic') and pSet < 4: pSet, tSet = 4, 'settore ciclico (edilizia, chimica, acciaio, auto, compagnie aeree)'
    if mod.get('imm') and pSet < 3: pSet, tSet = 3, 'immobiliare o REIT'
    add(pSet, tSet)
    add(min(3, max(0, 10 - nAnni) * 0.5), f'storia: {nAnni} anni di bilanci su 10')
    oi5 = oi[:5]
    uneg = (uOi is not None and uOi <= 0 and all(x != uOi for x in oi5 if isinstance(x, (int, float))))
    add(min(3, neg5 + (1 if uneg else 0)), f'utile operativo negativo in {neg5} degli ultimi 5 anni')
    if eq_ultimo is not None and eq_ultimo < 0: add(1, 'patrimonio netto negativo')
    ag = motore.aggregati(out)
    cAn = sum(x for x in out[79] if isinstance(x, (int, float)))
    n = len(out[79])
    pA = 3 if cAn / 10 > 0.5 else 2 if cAn / 10 > 0.3 else 1 if cAn / 10 > 0.1 else 0
    nopatG = ag[30][0]
    cQ = abs(ag[65][0]) / nopatG if nopatG else 0
    pC = 2 if cQ > 0.5 else 1 if cQ > 0.25 else 0
    ro = ag[112][0]
    pR = 4 if ro is None else 0 if ro <= 0 else 4 if ro > 2 else 2 if ro > 1 else 0
    for p, t in ((pA, f'anomalie non spiegate in {cAn} anni su 10'), (pC, f'quota di utile operativo non spiegata dal reinvestimento ({cQ:.0%} del NOPAT)'),
                 (pR, 'capitale investito quasi nullo o negativo: ROIC ' + ('non calcolabile' if ro is None else f'{ro:.0%}'))):
        if p: pen.append(f'-{p} {t}')
    sc = round(max(0, 10 - pS - pA - pC - pR))
    return {'score': sc, 'penalita': pen, 'fuori_perimetro': rosso, 'ruoic10': ro}
