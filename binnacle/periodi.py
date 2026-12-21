"""Binnacle - trimestri e ultimi 12 mesi per la scheda azienda (sezione "Gli ultimi trimestri").
Legge i trimestri che l'estrattore salva in data/sec_TK.json ("trimestri": voci dei 10-Q come depositati la prima volta)
e li legge con le STESSE regole degli anni (dati_da_storico.js, FG2Dati): i trimestri entrano nello storico come anni
fittizi (9001, 9002...) e se ne prendono le stesse voci. Ultimi 12 mesi = somma degli ultimi 4 trimestri consecutivi;
cassa, debito e patrimonio all'ultimo trimestre. Nessuna stima: un trimestre o una voce che manca resta vuota.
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

def periodi(S, tk):
    qs = S.get('trimestri') or []
    if not qs or not S.get('storico'): return None
    S2 = copy.deepcopy(S); fitt = []
    for k, q in enumerate(qs):
        y = str(9001 + k); S2['storico'][y] = {'date': q['fine'], 'i': q.get('i') or {}, 'c': q.get('c') or {}, 'b': q.get('b') or {}}; fitt.append((y, q['fine']))
    os.makedirs(WORK, exist_ok=True); f = f'{WORK}/sec_{tk}_periodi.json'; json.dump(S2, open(f, 'w'))
    subprocess.run(['node', os.path.join(H, 'dati_da_storico.js'), tk + '_periodi'], check=True, capture_output=True,
                   env={**os.environ, 'BSEC_SEC': f, 'BINNACLE_WORK': WORK})
    M = json.load(open(f'{WORK}/dati_{tk}_periodi.json'))['out']
    tri = [dict({k: _r(M.get(y, {}).get(k)) for k in VOCI}, fine=fine) for y, fine in fitt]
    anni = [dict({k: _r(M[y].get(k)) for k in VOCI}, anno=int(y), fine=S['storico'][y].get('date')) for y in sorted(S['storico'], reverse=True)[:8] if y in M][::-1]
    ttm = None; q4 = tri[-4:]
    if len(q4) == 4 and all(75 <= (D(q4[i]['fine']) - D(q4[i - 1]['fine'])).days <= 125 for i in range(1, 4)):
        ttm = {k: (_r(sum(x[k] for x in q4)) if all(x[k] is not None for x in q4) else None) for k in FLUSSI}
        ttm.update({k: q4[-1][k] for k in VOCI if k not in FLUSSI}); ttm['fine'] = q4[-1]['fine']
    return {'trimestri': tri, 'ttm': ttm, 'anni': anni}

if __name__ == '__main__':
    tk = sys.argv[1]
    print(json.dumps(periodi(json.load(open(f'{DATA}/sec_{tk}.json')), tk), indent=1))
