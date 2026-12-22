"""Binnacle - trimestri e ultimi 12 mesi per la scheda azienda (sezione "Gli ultimi trimestri").
Legge i trimestri che l'estrattore salva in data/sec_TK.json ("trimestri": voci dei 10-Q come depositati la prima volta)
e li legge con le STESSE regole degli anni (dati_da_storico.js, FG2Dati): i trimestri entrano nello storico come anni
fittizi (9001, 9002...) e se ne prendono le stesse voci. Ultimi 12 mesi = somma degli ultimi 4 trimestri consecutivi;
cassa, debito e patrimonio all'ultimo trimestre. Dove l'archivio non basta valgono i 10-Q originali (trimestri_10q.py). Nessuna stima: un trimestre o una voce che manca resta vuota.
La valutazione resta sugli esercizi dei 10-K: questi numeri servono solo alla lettura.
uso: python3 periodi.py TK"""
import copy, datetime, json, os, subprocess, sys
H = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get('BINNACLE_DATA', os.path.join(os.path.dirname(H), 'data'))
WORK = os.environ.get('BINNACLE_WORK', '/tmp/work')
FLUSSI = ['rev', 'oi', 'pti', 'taxe', 'ocf', 'capex', 'da']
VOCI = FLUSSI + ['cash', 'sti', 'dcur', 'dlt', 'eq']
D = datetime.date.fromisoformat

def _r(x): return None if x is None else round(float(x), 1)

def finanziaria(S):
    """banche e assicurazioni: ricavi, utile operativo e capex non hanno la stessa forma, i trimestri non si completano."""
    import partecipazioni
    return partecipazioni.finanziaria(S.get('sic'))

def _giorni(a, b): return (D(b) - D(a)).days

def _completa(S, tk):
    """stesso storico annuale della valutazione (anni mancanti presi dalle pagine del 10-K), cosi' trimestri e anno partono dagli stessi numeri."""
    import run_ticker as rt
    S = copy.deepcopy(S); f = os.path.join(DATA, '..', 'impronte', tk + '.json'); imp = json.load(open(f)) if os.path.exists(f) else None
    rt.normalizza_anni(S, imp); rt.completa_storico(S, imp); rt.completa_da(S); rt.completa_ricavi(S, imp)
    return S

def _leggi(S, tk, agg):
    """voci (milioni) dello storico piu' i periodi in agg {chiave: prospetti}, lette tutte con le stesse regole."""
    import run_ticker as rt
    S2 = copy.deepcopy(S); S2['storico'].update(agg); da = rt.completa_da(S2)
    os.makedirs(WORK, exist_ok=True); f = f'{WORK}/sec_{tk}_periodi.json'; json.dump(S2, open(f, 'w'))
    subprocess.run(['node', os.path.join(H, 'dati_da_storico.js'), tk + '_periodi'], check=True, capture_output=True,
                   env={**os.environ, 'BSEC_SEC': f, 'BINNACLE_WORK': WORK})
    M = json.load(open(f'{WORK}/dati_{tk}_periodi.json'))['out']
    for y, v in da.items():
        if M.get(str(y), {}).get('da') is None and str(y) in M: M[str(y)]['da'] = v / 1e6   # stesso ripiego degli anni
    import voci_annuali
    for y, st in S2['storico'].items():
        if str(y) in M and M[str(y)].get('pti') is None:
            v = voci_annuali.ante_imposte(st.get('i'))
            if v is not None: M[str(y)]['pti'] = v / 1e6
    return M

def _anni(S, M):
    return [dict({k: _r(M[y].get(k)) for k in VOCI}, anno=int(y), fine=S['storico'][y].get('date')) for y in sorted(S['storico'], reverse=True)[:8] if y in M][::-1]

def _archivio(S, tk):
    qs = S.get('trimestri') or []
    M = _leggi(S, tk, {str(9001 + k): {'date': q['fine'], 'i': q.get('i') or {}, 'c': q.get('c') or {}, 'b': q.get('b') or {}} for k, q in enumerate(qs)})
    return [dict({k: _r(M.get(str(9001 + n), {}).get(k)) for k in VOCI}, fine=q['fine']) for n, q in enumerate(qs)], _anni(S, M)

def dall_archivio(S, tk):
    """(trimestri, anni) dal solo archivio trimestrale della SEC."""
    return _archivio(_completa(S, tk), tk)

def dai_10q(S, tk, letti):
    """trimestri dai 10-Q originali: differenza tra due periodi da inizio esercizio; il quarto trimestre e' l'anno del 10-K meno i nove mesi."""
    L = sorted(letti, key=lambda x: x['fine'])
    M = _leggi(S, tk, {str(9001 + n): {'date': q['fine'], 'i': q['i'], 'c': q['c'], 'b': q['b']} for n, q in enumerate(L)})
    out = {}
    def metti(fine, v, p):
        out[fine] = dict({k: (None if v.get(k) is None or (p is not None and p.get(k) is None) else _r(v[k] - (p[k] if p is not None else 0))) for k in FLUSSI}, fine=fine)
        for k in VOCI:
            if k not in FLUSSI: out[fine][k] = _r(v.get(k))
    for n, q in enumerate(L):
        v = M.get(str(9001 + n), {})
        if _giorni(q['inizio'], q['fine']) <= 125: metti(q['fine'], v, None); continue
        m = next((m for m, p in enumerate(L) if p['inizio'] == q['inizio'] and 75 <= _giorni(p['fine'], q['fine']) <= 125), None)
        if m is not None: metti(q['fine'], v, M.get(str(9001 + m), {}))
    for y, a in S['storico'].items():
        m = next((m for m, p in enumerate(L) if a.get('date') and 340 <= _giorni(p['inizio'], a['date']) <= 380 and 75 <= _giorni(p['fine'], a['date']) <= 125), None)
        if m is not None and y in M: metti(a['date'], M[y], M.get(str(9001 + m), {}))
    return out

def quadratura(tri, anni):
    """per ogni esercizio coperto da quattro trimestri: voci mancanti, o che non fanno l'anno del 10-K (flussi) o il saldo di fine anno (bilancio).
    [(voce, valore dai trimestri o None, valore dell'anno, fine esercizio)]"""
    r = []; coperti = 0
    for a in anni:
        i = next((n for n, x in enumerate(tri) if abs(_giorni(a['fine'], x['fine'])) < 8), None)
        if i is None: continue
        for k in VOCI:
            if a[k] is None or (k in FLUSSI and i < 3): continue
            q = [x[k] for x in tri[i - 3:i + 1]] if k in FLUSSI else [tri[i][k]]
            if None in q: r.append((k, None, a[k], a['fine']))
            elif abs(sum(q) - a[k]) > max(1.5, 0.002 * abs(a[k])): r.append((k, round(sum(q), 1), a[k], a['fine']))
        coperti += 1
    return r if coperti else [('trimestri', None, None, anni[-1]['fine'] if anni else None)]

def motivi(S, TA, ultimo=None):
    """perche' servono i 10-Q originali (lista vuota = l'archivio basta)."""
    tri, anni = TA; r = ['%s: trimestri %s, anno %s (%s)' % (k, 'mancanti' if s is None else s, a, f) for k, s, a, f in quadratura(tri, anni)]
    if anni and tri:
        r += ['%s: manca in un trimestre recente' % k for k in FLUSSI if anni[-1][k] is not None and any(q[k] is None for q in tri[-4:]) and not any(x.startswith(k + ':') for x in r)]
        if ultimo and _giorni(tri[-1]['fine'], ultimo) > 20: r.append('archivio fermo al %s, 10-Q depositato fino al %s' % (tri[-1]['fine'], ultimo))
    return r

def periodi(S, tk):
    if not S.get('trimestri') or not S.get('storico'): return None
    S = _completa(S, tk); tri, anni = _archivio(S, tk); f = os.path.join(DATA, 'trim10q', tk + '.json')
    if os.path.exists(f):
        o = dai_10q(S, tk, list(json.load(open(f))['letti'].values()))
        T = {q['fine']: q for q in tri}
        for d, q in o.items(): T[d] = {k: (q[k] if q.get(k) is not None else T.get(d, {}).get(k)) for k in VOCI} | {'fine': d}
        tri = [T[d] for d in sorted(T)][-8:]
    ttm = None; q4 = tri[-4:]
    if len(q4) == 4 and all(75 <= _giorni(q4[i - 1]['fine'], q4[i]['fine']) <= 125 for i in range(1, 4)):
        ttm = {k: (_r(sum(x[k] for x in q4)) if all(x[k] is not None for x in q4) else None) for k in FLUSSI}
        ttm.update({k: q4[-1][k] for k in VOCI if k not in FLUSSI}); ttm['fine'] = q4[-1]['fine']
    return {'trimestri': tri, 'ttm': ttm, 'anni': anni}

if __name__ == '__main__':
    tk = sys.argv[1]
    print(json.dumps(periodi(json.load(open(f'{DATA}/sec_{tk}.json')), tk), indent=1))
