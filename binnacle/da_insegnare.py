"""Voci di circolante (attivo/passivo corrente) che le regole generali NON riconoscono ('NON RICONOSCIUTA: contata come operativa'): da classificare UNA volta, valgono per tutte le aziende.
Peso = valore / totale attivo, ultimo anno. uso: python3 da_insegnare.py > /tmp/outputs/da_insegnare.md"""
import json, glob, os, collections, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import circolante as circ
D = '/tmp/bsec_new/data'
agg = collections.defaultdict(lambda: {'sez': '', 'az': [], 'pct': [], 'val': []}); n = 0; ESTERE = {'BABA', 'TSM'}
for f in sorted(glob.glob(f'{D}/sec_*.json')):
    S = json.load(open(f)); tk = S['ticker']
    if tk in ESTERE or S.get('ambito') != 'ok': continue
    ys = sorted((y for y, v in S['storico'].items() if v.get('b')), reverse=True)
    if not ys: continue
    b = S['storico'][ys[0]]['b']; ta = b.get('assets')
    if not isinstance(ta, (int, float)) or ta <= 0: continue
    n += 1; att, pas = circ.voci_correnti(b)
    for sez, lst in (('A', att), ('P', pas)):
        for t in lst:
            v = b.get(t)
            if not isinstance(v, (int, float)): continue
            cl = circ.classifica(t, sez)
            if cl[2] and abs(v) / ta >= .01:
                a = agg[(sez, t)]; a['az'].append(tk); a['pct'].append(abs(v) / ta); a['val'].append(v / 1e6)
print(f'# Voci di circolante da insegnare\n\nAziende analizzate: {n} · ultimo anno · soglia 1% del totale attivo\n')
print('Sono voci che nessuna regola riconosce: oggi vengono contate come circolante operativo. Per ognuna decidere una volta: operativa (ok così), esclusa come debito/finanziaria/non operativa, oppure da trattare a parte. La decisione vale per tutte le aziende.\n')
print('| Voce | Lato | Aziende | Peso medio | Esempi |\n|---|---|---|---|---|')
tot = 0
for (sez, t), a in sorted(agg.items(), key=lambda kv: (-len(kv[1]['az']), -sum(kv[1]['pct']))):
    tot += 1
    if True:
        print(f"| {t} | {'attivo' if sez == 'A' else 'passivo'} | {len(a['az'])} | {sum(a['pct'])/len(a['pct']):.1%} | {', '.join(a['az'][:5])} |")
print(f"\nVoci diverse in totale: {tot}")
