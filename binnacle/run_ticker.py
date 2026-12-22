"""Binnacle - una azienda dai soli file SEC al motore. uso: python3 run_ticker.py TK [dgs10.csv]"""
import collections, json, math, os, re, subprocess, sys
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import motore, conv, debito, partecipazioni, segni_ufficiali, voci_annuali, circolante as circ
H0 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get('BINNACLE_DATA', os.path.join(H0, 'data'))
WORK = os.environ.get('BINNACLE_WORK', '/tmp/work')


import re
def pos_da_frase(fr):
    l = (fr or '').lower()
    if not re.search(r"equity method|equity in (the )?(earnings|loss)|equity income|equity earnings|income from equity|share of (the )?(net )?(income|earnings|loss)|proportionate share|equity investments? (are|is|were)|earnings impacts? from", l): return None
    if re.search(r"securities|fair value|marketable|publicly traded|cost of (natural )?gas|purchased", l): return None
    if re.search(r"non-?operating", l): return 0
    if re.search(r"other operating|operating (income|expenses?|\(income\))|within (total |net )?(revenues?|sales)|(included|recorded|reported|presented) (in|within) (total |net )?(revenues?|sales)", l): return 1
    if re.search(r"other,? ?\(?(income|expenses?)\)?|other \(expense\) income|\(income\) expenses?|other, net|interest and other|below operating|after operating", l): return 0
    return None

def extra_dati(S, imp, dati, years):
    """plusvalenze da cessione di aziende (riga 34 pgain, 35 pgnd) e reddito da partecipazioni dalla nota (riga 33, solo ultimo anno)"""
    avv = []
    if not imp: return avv
    per_data = {}
    for acc, e in imp.get('anni', {}).items():
        pv = e.get('plusvalenze')
        if not pv or not pv.get('voci'): continue
        L = [v for v in pv['voci'] if v.get('classe') == 'aziende' and not (v.get('pct_ebit') is not None and v['pct_ebit'] < 5)]
        per_data[str(e.get('fine_esercizio'))[:4]] = [(v['tag'], v['pos'] if v.get('pos') != 'non_in_faccia' else pv.get('pos_nota', 'nd'), v.get('sede')) for v in L]
    for y in years:
        L = per_data.get(str(y))
        if not L: continue
        st = S['storico'].get(str(y), {}); g = nd = 0.0
        for tag, pos, sede in L:
            k1 = '_'.join(tag.split('_')[1:]).lower(); k2 = tag.replace('_', '').lower(); val = None
            for sec in ('i', 'c'):
                dd = st.get(sec) or {}
                q = dd.get(k1, dd.get(k2))
                if isinstance(q, (int, float)): val = q / 1e6; break
            if val is None: nd += 1; continue
            if pos == 'sopra': g += val
            elif pos != 'sotto': nd += abs(val)
        if g: dati[y][34] = g
        if nd: dati[y][35] = nd; avv.append(f'{y}: plusvalenze da cessione con posizione non decisa o importo non letto ({nd:.0f})')
    # partecipazioni: nota 10-K piu' recente
    if years and dati[years[0]].get(33) is None:
        best = None
        for e in imp.get('anni', {}).values():
            if e.get('note_partecipazioni') and (best is None or e['fine_esercizio'] > best['fine_esercizio']): best = e
        if best:
            voti = [p for n in best['note_partecipazioni'] for f in (n.get('frasi') or []) for p in [pos_da_frase(f)] if p is not None]
            if voti and (all(v == 1 for v in voti) or all(v == 0 for v in voti)): dati[years[0]][33] = voti[0]
    return avv

def affitti_da_impronte(imp):
    """Spesa per affitti per anno fiscale, solo da tag XBRL letti (nessuna stima)."""
    out = {}
    if not imp: return out
    for e in imp['anni'].values():
        fe = e.get('fine_esercizio')
        if not fe or not e.get('leasing'): continue
        v = {}
        for n in e['leasing']:
            for l, t, x in n['tag']:
                m = re.search(r'OperatingLeasesRentExpense(Net|MinimumRentals|ContingentRentals|SubleaseRentals)$', t)
                if m and t.startswith('us-gaap_'): v.setdefault(m.group(1), x)
        if not v:
            for n in e['leasing']:
                for l, t, x in n.get('aff_righe', []):
                    if re.search(r'\b(rent|rental) expense', l, re.I) and not re.search(r'sublease|contingent|variable', l, re.I) and x > 0:
                        v['Net'] = x; break
                if 'Net' in v: break
        if 'Net' in v: out[int(fe[:4])] = v['Net']
        elif 'MinimumRentals' in v: out[int(fe[:4])] = v['MinimumRentals'] + v.get('ContingentRentals', 0) - v.get('SubleaseRentals', 0)
    return {y: x / 1e6 for y, x in out.items()}  # concetti sono in milioni

RE_IMPEGNO = re.compile(r'^us-gaap_(OperatingLeasesFutureMinimumPaymentsDue|LesseeOperatingLeaseLiabilityPaymentsDue)(Current|NextTwelveMonths|NextRollingTwelveMonths|InTwoYears|YearTwo|InRollingYearTwo|InThreeYears|YearThree|InRollingYearThree|InFourYears|YearFour|InRollingYearFour|InFiveYears|YearFive|InRollingYearFive|Thereafter|AfterYearFive|AfterRollingYearFive)?$')
_POS = {'Current': 'imp1y', 'NextTwelveMonths': 'imp1y', 'NextRollingTwelveMonths': 'imp1y', 'InTwoYears': 'imp2y', 'YearTwo': 'imp2y', 'InRollingYearTwo': 'imp2y',
        'InThreeYears': 'imp3y', 'YearThree': 'imp3y', 'InRollingYearThree': 'imp3y', 'InFourYears': 'imp4y', 'YearFour': 'imp4y', 'InRollingYearFour': 'imp4y',
        'InFiveYears': 'imp5y', 'YearFive': 'imp5y', 'InRollingYearFive': 'imp5y', 'Thereafter': 'impOltre', 'AfterYearFive': 'impOltre', 'AfterRollingYearFive': 'impOltre', None: 'imp1'}

def completa_impegni(c, imp):
    """Riempie imp1/imp1y..imp5y/impOltre dai tag letti dal laboratorio, solo per anni che mancano in concetti (milioni)."""
    if not imp: return []
    note = []
    for e in imp['anni'].values():
        fe = e.get('fine_esercizio'); 
        if not fe or not e.get('leasing'): continue
        y = str(int(fe[:4]))
        if (c.get('imp1') or {}).get(y) is not None: continue
        v = {}
        for n in e['leasing']:
            for l, t, x in n['tag']:
                m = RE_IMPEGNO.match(t)
                if m and x is not None: v.setdefault(_POS[m.group(2)], x / 1e6)
        if 'imp1' not in v or not all(k in v for k in ('imp1y', 'imp2y', 'imp3y', 'imp4y', 'imp5y')): continue
        if 'impOltre' not in v: v['impOltre'] = v['imp1'] - sum(v[k] for k in ('imp1y', 'imp2y', 'imp3y', 'imp4y', 'imp5y'))
        for k, x in v.items(): c.setdefault(k, {})[y] = x
        note.append(y)
    return note

PREFERISCI_LAB = os.environ.get('BINNACLE_PREF_LAB', '0') == '1'  # as-reported: ogni anno dal SUO 10-K (colonna piu' recente delle pagine R)

SEGNI = json.load(open(os.path.join(H, 'segni_pagine_r.json'))) if os.path.exists(os.path.join(H, 'segni_pagine_r.json')) else {}

def _segni_ticker(S, imp):
    """Le pagine R mostrano i valori col segno di presentazione (es. uscite di cassa negative), l'iXBRL col segno del tag.
    Per ogni tag il fattore (+1/-1) si impara dagli anni in cui i due lettori hanno lo stesso 10-K; se il ticker ha almeno 2 confronti vale il suo, altrimenti la tabella generale."""
    ev = {}
    for e in imp['anni'].values():
        y = str(int(e['fine_esercizio'][:4])); st = S['storico'].get(y)
        if not st: continue
        for k, campo in (('i', 'is'), ('c', 'cf'), ('b', 'bs')):
            if not st.get(k) or not e.get(campo): continue
            lab = {}
            for r in e[campo]:
                if r[1] and '_' in r[1] and r[2] is not None: lab.setdefault(r[1].split('_', 1)[1].lower(), r[2])
            for t, v in st[k].items():
                if t in lab and abs(v) > 1e6:
                    l = lab[t]; c = ev.setdefault((k, t), [0, 0])
                    if abs(l - v) < 0.02 * abs(v): c[0] += 1
                    elif abs(l + v) < 0.01 * abs(v): c[1] += 1
    return {kt: (-1 if c[1] > c[0] else 1) for kt, c in ev.items() if c[0] + c[1] >= 2}


RE_WC_ATT = re.compile(r'(receivable|inventor|prepaid)')
RE_WC_PAS = re.compile(r'(payable|deferredrevenue|revenueshare|accrued)')
RE_WC_NO = re.compile(r'(property|equipment|deposit|derivative|equitysecur|restricted|lease|construction|investing|financing|noncurrent|tax|pension|hedg)')
def corregge_segni_cf(S, imp, sg):
    """Righe del circolante nel rendiconto: la pagina R mostra il segno di presentazione (cassa), l'XBRL il segno del tag. Per le attivita' il tag ('aumento') ha segno OPPOSTO alla presentazione, per le passivita' lo stesso.
    Se in un 10-K il tag ha il segno invertito rispetto a questa convenzione (errore del dichiarante, es. GOOGL 2016 'prepaid revenue share'), vale il segno stampato. Segnalato in fonti_storico."""
    if not imp or not _r_affidabili(S, imp, sg): return []
    out = []
    for e in imp['anni'].values():
        fe = e.get('fine_esercizio')
        if not fe or not e.get('cf'): continue
        y = str(int(fe[:4])); c = (S['storico'].get(y) or {}).get('c')
        if not c: continue
        visti = set()
        for r in e['cf']:
            t, l = r[1], r[2]
            if not t or l is None or '_' not in t: continue
            tt = t.split('_', 1)[1].lower()
            if tt in visti or not tt.startswith('increasedecreasein') or tt not in c: continue
            visti.add(tt); v = c[tt]
            if not isinstance(v, (int, float)) or abs(v) < 5e7 or abs(l) < 5e7: continue
            f = SEGNI.get('c:' + tt)
            if f is None and not RE_WC_NO.search(tt):   # solo righe di circolante a segno NON noto: quelle della tabella sono gia' verificate su molti 10-K
                a, p_ = bool(RE_WC_ATT.search(tt)), bool(RE_WC_PAS.search(tt))
                if a and p_ and 'prepaid' in tt: p_ = False   # 'prepaid revenue share ... assets' e' un'attivita'
                if a == p_: continue
                f = -1 if a else 1
            if f is None or 'c:' + tt in SEGNI: continue
            oss = 1 if abs(l - v) < 0.02 * abs(v) else (-1 if abs(l + v) < 0.02 * abs(v) else 0)
            if oss and oss != f:   # tag = presentazione * f ; l'osservato e' l'opposto
                c[tt] = l * f
                S.setdefault('fonti_storico', {})[y + 'segno_' + tt] = 'segno del tag invertito rispetto alla presentazione: valore corretto da %s a %s' % (round(v / 1e6), round(l * f / 1e6))
                out.append((y, tt, round(v / 1e6), round(l * f / 1e6)))
    return out

RE_DA_OK = re.compile(r'^depreciation(depletion)?(and)?amortization')
RE_DA_RIPIEGO = re.compile(r'(depreciation|amortization)')
RE_DA_NO = re.compile(r'(financingcost|rightofuse|operatinglease|accumulated|deferred|discount|premium|debt|contractcost|capitalizedcontract|intangibleassetsacquired|stockbased|sharebased|accretionof|incometax|royalt|prepaid)')
def completa_da(S):
    """D&A di ripiego: se il rendiconto di un anno non ha la voce D&A riconoscibile, si sommano le righe operative di ammortamento (esclusi diritti d'uso, costi di finanziamento, ecc.). Segnalato in fonti_storico."""
    n = {}
    for y, st in S.get('storico', {}).items():
        c = st.get('c') or {}
        if not c or any(RE_DA_OK.match(k) and 'lease' not in k and 'intangible' not in k and 'accumulated' not in k for k in c): continue
        ks = list(c); iO = next((i for i, k in enumerate(ks) if k.startswith('netcashprovidedbyusedinoperatingactivities')), len(ks))
        righe = [k for k in ks[:iO] if RE_DA_RIPIEGO.search(k) and not RE_DA_NO.search(k) and isinstance(c[k], (int, float))]
        tot = sum(c[k] for k in righe)
        if righe and tot > 0:
            n[int(y)] = tot   # NON si inserisce nel rendiconto: la quadratura col flusso operativo conterebbe due volte le stesse righe
            S.setdefault('fonti_storico', {})[y + 'da'] = 'D&A: somma di ' + ', '.join(righe)
    return n

REV_TAGS = ('revenues', 'revenuefromcontractwithcustomerexcludingassessedtax', 'revenuefromcontractwithcustomerincludingassessedtax', 'salesrevenuenet', 'salesrevenuegoodsnet',
            'revenuesnetofinterestexpense', 'totalrevenuesandotherincome', 'netsales', 'sales', 'regulatedandunregulatedoperatingrevenue', 'realestaterevenuenet')
def completa_ricavi(S, imp):
    """Se nel conto economico di un anno manca la riga dei ricavi (es. GOOGL 2022), la si prende dalla pagina R dello STESSO 10-K, purche' le pagine R siano affidabili."""
    if not imp: return 0   # senza pagine R del laboratorio non c'e' nulla da completare
    st = S['storico']; sg = _segni_ticker(S, imp)
    if not _r_affidabili(S, imp, sg): return 0
    n = 0
    for e in imp['anni'].values():
        fe = e.get('fine_esercizio')
        if not fe: continue
        y = str(int(fe[:4])); i_ = (st.get(y) or {}).get('i')
        if not i_ or any(k in i_ for k in REV_TAGS): continue
        for r in e.get('is') or []:
            t, v = r[1], r[2]
            if not t or v is None or '_' not in t: continue
            tt = t.split('_', 1)[1].lower()
            if tt in REV_TAGS:
                st[y]['i'] = {tt: v * sg.get(('i', tt), SEGNI.get(f'i:{tt}', 1)), **i_}
                S.setdefault('fonti_storico', {})[y + 'ricavi'] = '10-K proprio (pagina R): ' + tt; n += 1; break
    return n

def normalizza_anni(S, imp=None):
    """Un solo modo di numerare gli anni: quello del prospetto (storico), cioe' l'anno fiscale dell'azienda (HD, LOW, TGT: l'esercizio chiuso a feb-2026 e' il 2025; JNJ: 52/53 settimane).
    L'estrattore numera i concetti (debito, leasing...) e fine_anno con l'anno di chiusura e le pagine R pure: qui si riportano tutti allo stesso anno, partendo dalla DATA di chiusura."""
    dates = {v['date']: y for y, v in S['storico'].items() if v.get('date')}
    offs = collections.Counter(int(y) - int(d[:4]) for d, y in dates.items())
    off = offs.most_common(1)[0][0] if offs else 0
    canon = lambda d: dates.get(d) or str(int(d[:4]) + off)
    fa = S.get('fine_anno') or {}
    mapp = {old: canon(d) for old, d in fa.items()}
    cambia = any(old != new for old, new in mapp.items())
    if imp:
        for e in imp.get('anni', {}).values():
            fe = e.get('fine_esercizio')
            if fe and canon(fe) != fe[:4]: e['fine_esercizio'] = canon(fe) + fe[4:]; cambia = True
    if not any(old != new for old, new in mapp.items()): return False
    for chiave in ('concetti', 'custom', 'tag_usato', 'derivati'):
        blocco = S.get(chiave)
        if not isinstance(blocco, dict): continue
        for k, v in blocco.items():
            if isinstance(v, dict) and v and all(re.fullmatch(r'\d{4}', str(a)) for a in v):
                blocco[k] = {mapp.get(a, a): x for a, x in v.items()}
    for lista in (S.get('candidati') or {}).values():
        for c_ in lista:
            if isinstance(c_.get('valori'), dict): c_['valori'] = {mapp.get(a, a): x for a, x in c_['valori'].items()}
    S['fine_anno'] = {mapp[old]: d for old, d in fa.items()}
    return True

def r_affidabili(S, imp, sg, tol=0.05, minimo=5):
    """Controllo generale (nessun elenco di ticker): confronta le pagine R di ogni 10-K con l'iXBRL negli anni in cui l'iXBRL c'e' gia'.
    Se la mediana dello scarto supera il 5% (dopo l'eventuale correzione di scala di 1000x) le pagine R non sono dell'emittente giusto
    (es. 10-K combinati di piu' societa': le pagine sono della controllata) e non si usano per riempire nulla."""
    st = S['storico']; ok = 0; male = 0
    for e in imp['anni'].values():
        fe = e.get('fine_esercizio')
        if not fe: continue
        y = str(int(fe[:4]))
        for k, campo in (('b', 'bs'), ('i', 'is')):
            ix = (st.get(y) or {}).get(k); righe = e.get(campo)
            if not ix or not righe or str((S.get('fonti_storico') or {}).get(f'{y}{k}', '')).startswith('10-K proprio'): continue
            rat = []
            for r in righe:
                t, v = r[1], r[2]
                if t and v is not None and '_' in t:
                    tt = t.split('_', 1)[1].lower(); f = sg.get((k, tt), SEGNI.get(f'{k}:{tt}', 1))
                    a = ix.get(tt)
                    if isinstance(a, (int, float)) and abs(a) > 5e7 and abs(v) > 5e7: rat.append(abs(v * f) / abs(a))
            if len(rat) < minimo: continue
            rat.sort(); m = rat[len(rat) // 2]
            if m > 300: m /= 10 ** (3 * round(math.log10(m) / 3))
            if abs(m - 1) > tol: male += 1
            else: ok += 1
    return male == 0 or ok > male * 3

def _r_affidabili(S, imp, sg):
    """Guardia automatica: le pagine R del laboratorio devono coincidere con l'iXBRL negli anni dove esistono entrambi.
    Se non coincidono (es. 10-K con piu' registranti: pagine della controllata) NON si usano per quel ticker."""
    st = S['storico']; dev = []
    for e in imp['anni'].values():
        fe = e.get('fine_esercizio')
        if not fe: continue
        y = str(int(fe[:4]))
        for k, campo in (('i', 'is'), ('b', 'bs'), ('c', 'cf')):
            ix = (st.get(y) or {}).get(k); righe = e.get(campo)
            if not ix or not righe: continue
            visti = set()
            for r in righe:
                t, v = r[1], r[2]
                if not t or v is None or '_' not in t: continue
                tt = t.split('_', 1)[1].lower()
                if tt in visti: continue   # come nel riempimento: vale la prima occorrenza
                visti.add(tt)
                a = ix.get(tt)
                if not isinstance(a, (int, float)) or abs(a) < 5e7: continue
                b = v * sg.get((k, tt), SEGNI.get(f'{k}:{tt}', 1))
                if abs(b) < 5e7: continue
                r_ = abs(b) / abs(a)
                if r_ > 300 or r_ < 1 / 300: continue   # errore di sola scala: gestito altrove
                dev.append(abs(b - a) / abs(a))
    if len(dev) < 8: return True
    dev.sort()
    return dev[len(dev) // 2] <= 0.05

def completa_storico(S, imp):
    """Aggiunge a S['storico'] gli anni (o prospetti) mancanti dalle pagine R dei 10-K letti dal laboratorio, col segno riportato a quello dell'iXBRL.
    Ogni anno/prospetto viene dal SUO 10-K. Solo dati letti, mai stimati; si usa solo dove l'estrattore iXBRL non ha l'anno/prospetto."""
    if not imp: return []
    agg = []; st = S['storico']; sg = _segni_ticker(S, imp)
    S.setdefault('fonti_storico', {})
    if not _r_affidabili(S, imp, sg): return []
    if not r_affidabili(S, imp, sg):
        S['fonti_storico']['_pagine_R'] = 'scartate: non coincidono con l\'iXBRL (probabile filing multi-societa\')'
        return []
    for e in imp['anni'].values():
        fe = e.get('fine_esercizio')
        if not fe: continue
        y = str(int(fe[:4]))
        for k, campo in (('i', 'is'), ('b', 'bs'), ('c', 'cf')):
            righe = e.get(campo)
            da_successivo = str((S.get('fonti_storico') or {}).get(f'{y}{k}', '')).startswith('10-K SUCCESSIVO')   # dato riesposto: meglio le pagine R del 10-K proprio
            vuoto = k == 'b' and 'assets' not in ((st.get(y) or {}).get('b') or {})   # un bilancio senza totale attivo non e' un bilancio (letta la pagina sbagliata)
            if not righe or ((st.get(y) or {}).get(k) and not vuoto and not PREFERISCI_LAB and not da_successivo): continue
            d = {}
            for r in righe:
                t, v = r[1], r[2]
                if t and v is not None and '_' in t:
                    tt = t.split('_', 1)[1].lower()
                    f = sg.get((k, tt), SEGNI.get(f'{k}:{tt}', 1))
                    d.setdefault(tt, round(v * f, 0))
            if len(d) < 8: continue
            # guardia di scala: se le pagine R sono in un'unita' diversa (migliaia/unita' invece di milioni) i valori sono 1000 o 1.000.000 volte troppo grandi rispetto agli anni vicini
            rat = []
            for dy in (-1, 1):
                nb = (st.get(str(int(y) + dy)) or {}).get(k) or {}
                rat += [abs(v) / abs(nb[t]) for t, v in d.items() if isinstance(nb.get(t), (int, float)) and abs(nb[t]) > 5e7 and abs(v) > 5e7]
            if len(rat) >= 5:
                rat.sort(); m = rat[len(rat) // 2]
                if m > 300:
                    q = 10 ** (3 * round(math.log10(m) / 3)); d = {t: round(v / q, 0) for t, v in d.items()}; m /= q
                # guardia di periodo: dopo la scala, le stesse voci devono stare tra la meta' e il doppio degli anni vicini.
                # Fuori (es. COST 2015: ricavi di un trimestre di 12 settimane) le pagine R sono di un altro periodo: non si usano.
                if not 0.5 <= m <= 2.0:
                    S['fonti_storico'][f'{y}{k}_scartato'] = 'pagine R scartate: valori a %.2f volte gli anni vicini (altro periodo?)' % m
                    continue
            st.setdefault(y, {'date': fe})[k] = d
            S['fonti_storico'][f'{y}{k}'] = '10-K proprio (pagine R)'
            agg.append(y + k)
    return agg

NOMI_NR = {'nrGw': 'Svalutazione di avviamento', 'nrAs': 'Svalutazione di immobilizzazioni', 'nrRs': 'Costi di ristrutturazione'}
def segnali_catalogo(S, dati, years, soglia_pct=0.03, soglia_mln=50.0):
    """Voci non ricorrenti LETTE a catalogo (svalutazioni, ristrutturazioni), segnalate se pesano >= 3% dell'utile operativo (e >= 50 mln).
    posizione 'sopra' = la voce e' una riga del conto economico PRIMA dell'utile operativo; altrimenti 'incerta'. Solo segnalazione, nessuna rettifica."""
    out = []
    for k, nome in NOMI_NR.items():
        for ys, v in (S.get('concetti', {}).get(k) or {}).items():
            try: y = int(ys)
            except Exception: continue
            oi = (dati.get(y) or {}).get(5)
            if y not in dati or not isinstance(oi, (int, float)) or oi == 0 or not isinstance(v, (int, float)): continue
            v = abs(v)
            if v < max(soglia_mln, soglia_pct * abs(oi)): continue
            tag = str((S.get('tag_usato', {}).get(k) or {}).get(ys, '')).split(' ')[0].lower()
            isk = list((S['storico'].get(ys, {}) or {}).get('i') or {})
            io = next((i for i, t in enumerate(isk) if t in ('operatingincomeloss',)), None)
            pos = 'sopra' if (tag in isk and (io is None or isk.index(tag) < io)) else 'incerta'
            out.append({'anno': y, 'importo': v, 'quota_utile_operativo': round(v / abs(oi), 3), 'posizione': pos,
                        'frase': '%s (voce a catalogo %s, %s)' % (nome, tag or k, 'riga del conto economico sopra l\'utile operativo' if pos == 'sopra' else 'posizione da verificare')})
    return out

RE_ANNO = re.compile(r'(?<!\d)(20\d\d)(?!\d)')
RE_RUMORE = re.compile(r'understated|overstated|restate|revision|immaterial|correction|cash payments|paid in cash|prior period|effective tax|we expect|expected to|non-GAAP', re.I)
def segnali_testo(imp, dati, years, soglia_pct=0.03, soglia_mln=50.0, max_per_anno=3):
    """Voci eccezionali dette nel testo del 10-K, DENTRO o forse dentro l'utile operativo (posizione 'sopra'/'incerta'), da verificare. NON si rettifica nulla.
    L'anno e' quello citato nella frase (altrimenti quello del 10-K); stessa voce ripetuta in piu' 10-K o piu' frasi = una sola segnalazione. Si tengono quelle >= 3% dell'utile operativo (e >= 50 mln)."""
    if not imp: return []
    best = {}
    for e in imp['anni'].values():
        fe = e.get('fine_esercizio'); nr = e.get('non_ric')
        if not fe or not nr: continue
        yf = int(fe[:4])
        for x in nr:
            f = x['frase']
            if RE_RUMORE.search(f): continue
            ys = [int(m) for m in RE_ANNO.findall(f) if yf - 3 <= int(m) <= yf]
            y = max(ys) if ys else yf
            oi = (dati.get(y) or {}).get(5)
            if y not in dati or not isinstance(oi, (int, float)) or oi == 0: continue
            if x['importo_mln'] < max(soglia_mln, soglia_pct * abs(oi)): continue
            k = (y, round(x['importo_mln']))
            cand = (x['posizione'] != 'sopra', len(f))
            if k not in best or cand < best[k][0]:
                best[k] = (cand, {'anno': y, 'importo': x['importo_mln'], 'quota_utile_operativo': round(x['importo_mln'] / abs(oi), 3), 'posizione': x['posizione'], 'frase': f})
    per = {}
    for (y, _), (_, r) in best.items(): per.setdefault(y, []).append(r)
    out = []
    for y, l in per.items():
        l.sort(key=lambda r: (r['posizione'] != 'sopra', -r['importo']))
        out += l[:max_per_anno]
    out.sort(key=lambda r: (-r['anno'], -r['importo']))
    return out

def quadra_patrimonio(b):
    """attivo - passivo - quote riscattabili = patrimonio con minoranze? (scarto in milioni, None se mancano i totali)"""
    n = lambda k: b.get(k) if isinstance(b.get(k), (int, float)) else None
    A, L, E = n('liabilitiesandstockholdersequity') or n('assets'), n('liabilities'), n('stockholdersequityincludingportionattributabletononcontrollinginterest') or n('stockholdersequity')
    if A is None or L is None or E is None: return None
    mz = sum(v for k, v in b.items() if k.startswith(('redeemablenoncontrolling', 'temporaryequitycarryingamount', 'temporaryequityvalue', 'debtinstrumentconvertiblecarryingamountoftheequitycomponent', 'convertibledebtconversionobligation')) and isinstance(v, (int, float)))
    return min((A - L - E - x) / 1e6 for x in (0, mz)) if min(abs(A - L - E - x) for x in (0, mz)) > 5e6 else 0.0

def minoranze_nel_patrimonio(S):
    """Il patrimonio comprende le quote di terzi. Se il 10-K le scrive solo in una riga a parte si sommano, ma solo se attivo - passivo conferma il totale."""
    T = 'stockholdersequityincludingportionattributabletononcontrollinginterest'
    for y, s in S['storico'].items():
        b = s.get('b') or {}; e, m = b.get('stockholdersequity'), b.get('minorityinterest')
        if T in b or not e or not m or not b.get('assets') or not b.get('liabilities'): continue
        if quadra_patrimonio({**b, T: e + m}) == 0.0: b[T] = e + m; S.setdefault('fonti_storico', {})[y + 'minoranze'] = 'patrimonio + quote di terzi, confermato da attivo - passivo'

def carica(tk, dgs10=None, registro=None, tb_override=None):
    S = json.load(open(f'{DATA}/sec_{tk}.json'))
    imp = json.load(open(f'{DATA}/../impronte/{tk}.json')) if os.path.exists(f'{DATA}/../impronte/{tk}.json') else None
    normalizza_anni(S, imp)
    agg_st = completa_storico(S, imp)
    if imp: segni_corr = corregge_segni_cf(S, imp, _segni_ticker(S, imp))
    minoranze_nel_patrimonio(S)
    da_rip = completa_da(S)
    completa_ricavi(S, imp)
    os.makedirs(WORK, exist_ok=True); json.dump(S, open(f'{WORK}/sec_{tk}_unito.json', 'w'))
    subprocess.run(['node', os.path.join(H, 'dati_da_storico.js'), tk], check=True, capture_output=True, env={**os.environ, 'BSEC_SEC': f'{WORK}/sec_{tk}_unito.json', 'BINNACLE_WORK': WORK})
    M = json.load(open(f'{WORK}/dati_{tk}.json')); voci, out = M['voci'], M['out']
    years = sorted((int(y) for y in out if (S['storico'].get(y) or {}).get('b')), reverse=True)
    dati = {y: {4 + j: out[str(y)].get(k) for j, k in enumerate(voci)} for y in years}
    jda = 4 + voci.index('da')
    for y, tot in da_rip.items():
        if y in dati and dati[y].get(jda) is None: dati[y][jda] = tot / 1e6
    av_x = extra_dati(S, imp, dati, years)
    c = S['concetti']; completa_impegni(c, imp); g = lambda k, y: (c.get(k) or {}).get(str(y))
    tb = tb_override
    if tb is None and dgs10: tb = conv.tb_da_fine_anno(conv.carica_dgs10(dgs10), S['fine_anno'])
    R = conv.converti(c, tb or {}, affitti=affitti_da_impronte(imp))
    cv = {}
    for y, x in R.items():
        invv = [g(k, y) for k in ('eqPriv', 'eqMeth', 'mktNon')]
        # se 'mktNon' e' la riga di bilancio aggregata (OtherLongTermInvestments / LongTermInvestments), contiene gia' le partecipazioni non quotate e a patrimonio netto: sommarle di nuovo le conterebbe due volte
        if (S.get('tag_usato', {}).get('mktNon') or {}).get(str(y)) in ('OtherLongTermInvestments', 'LongTermInvestments') and invv[2] is not None: invv = [None, None, invv[2]]
        cv[y] = {'ebit': x['ebit'], 'capTot': x['capTot'], 'dcn': g('dCur', y),
                 'inv': sum(v for v in invv if v is not None) if any(v is not None for v in invv) else None}
    debito.applica(tk, S, dati, cv, years)   # debito riconosciuto dal tipo di riga, non dal nome
    # acquisizioni (aziende controllate) e partecipazioni (quote senza controllo): regola unica in partecipazioni.py
    av_p = []
    for y in years:
        st_ = S['storico'].get(str(y)) or {}
        cv.setdefault(y, {'ebit': None, 'capTot': None, 'dcn': None, 'inv': None})
        cv[y]['inv'] = partecipazioni.investimenti(tk, y, st_.get('b'), cv[y].get('inv'), S.get('sic'))
        dati[y][18], a_ = partecipazioni.acquisizioni(tk, y, st_.get('c'), dati[y].get(18))
        if a_: av_p.append(a_)
        if dati[y].get(8) is None:
            pti_ = voci_annuali.ante_imposte(st_.get('i'))
            if pti_ is not None: dati[y][8] = pti_ / 1e6
        dati[y][16], a_ = voci_annuali.ammortamenti(tk, y, st_.get('c'), dati[y].get(16), partecipazioni.finanziaria(S.get('sic')))
        if a_: av_p.append(a_)
    av_p = [a for a in av_p if isinstance(a, str)] + partecipazioni.avviso_miste([a for a in av_p if not isinstance(a, str)])
    partecipazioni.oci_senza_titoli(tk, dati, years)
    # Valutazione automatica: NESSUNA rettifica scritta a mano per singola azienda. Il registro del foglio si passa solo esplicitamente (confronti col foglio).
    registro = registro or []
    reg = {}
    for r in registro:
        if r['ticker'] == tk: reg[(int(r['anno']), r['tipo'])] = reg.get((int(r['anno']), r['tipo']), 0) + (r.get('importo') or 0)
    # circolante ACQUISITO (nota acquisizioni, se il catalogo lo ha letto): non e' variazione organica del circolante
    for y in years:
        if (y, 'WC_ACQUISITO') in reg: continue
        a = sum(g(k, y) or 0.0 for k in ('wcaAR', 'wcaInv', 'wcaOA')) - (g('wcaCL', y) or 0.0)
        if a: reg[(y, 'WC_ACQUISITO')] = a
    segni_ufficiali.applica(S, tk, dati, years, imp)   # segno delle righe del rendiconto dichiarato nei 10-K
    cc = circ.circolante(S['storico'] and {y: v.get('b') for y, v in S['storico'].items()}, years, dati, reg)
    wc = {y: o['usata'] for y, o in cc.items() if o.get('usata') is not None}
    azioni = {y: g('acqStock', y) or 0.0 for y in years}
    inp = dict(years=years, dati=dati, conv=cv, reg=reg, wc=wc, contenuti={}, azioni=azioni, nonric={})
    avvisi = av_x + [a for x in R.values() for a in x['avvisi']] + av_p
    st = segnali_testo(imp, dati, years)
    for c_ in segnali_catalogo(S, dati, years):
        if not any(x['anno'] == c_['anno'] and abs(x['importo'] - c_['importo']) <= 0.1 * c_['importo'] for x in st): st.append(c_)
    st.sort(key=lambda r: (-r['anno'], r['posizione'] != 'sopra', -r['importo']))
    inp['segnali_testo'] = st
    if st: avvisi = avvisi + ['%d possibili voci non ricorrenti nel testo dei 10-K (dentro l\'utile operativo), da verificare: nessuna rettifica applicata' % len(st)]
    return inp, avvisi

if __name__ == '__main__':
    tk = sys.argv[1]
    inp, av = carica(tk, sys.argv[2] if len(sys.argv) > 2 else None)
    o = motore.calcola(inp)
    for i, y in enumerate(inp['years'][:len(o[27])]):
        print(y, 'NOPAT', round(o[27][i]), 'cap', round(o[34][i]), 'rein', round(o[83][i]), 'ROIC', None if o[84][i] is None else round(o[84][i], 3), 'anomalia', o[78][i])
    print('\n'.join(av))

def valuta(tk, dgs10=None):
    import punteggio
    dgs10 = dgs10 or f'{DATA}/dgs10.csv'
    inp, av = carica(tk, dgs10)
    o = motore.calcola(inp)
    S = json.load(open(f'{DATA}/sec_{tk}.json'))
    ys = inp['years']; dd = inp['dati']
    rev = [dd[y].get(4) for y in ys]; oi = [dd[y].get(5) for y in ys]
    eq = dd[ys[0]].get(26)
    p = punteggio.punteggio(S, rev, oi, eq, o)
    return o, p, av
