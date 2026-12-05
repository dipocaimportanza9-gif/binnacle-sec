"""Estrattore iXBRL vs pagine R dello STESSO 10-K: stesso anno, stesso prospetto, stessa voce. Le differenze non sono riesposizioni: sono errori di lettura (da una delle due parti).
uso: python3 confronta_r.py > /tmp/outputs/confronto_estrattore_R.md"""
import json, glob, os, collections, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run_ticker as rt
D = '/tmp/bsec_new'; ESTERE = {'BABA', 'TSM'}; MULTI = {'DUK', 'NEE'}   # gruppi con piu' registranti nello stesso 10-K: la pagina R puo' essere di una controllata
scala = collections.Counter(); scala_az = collections.defaultdict(set)
righe = []; vuoti = collections.Counter(); tot_conf = 0; tot_diff = 0; per_az = collections.Counter(); per_tag = collections.defaultdict(list)
for f in sorted(glob.glob(f'{D}/data/sec_*.json')):
    S = json.load(open(f)); tk = S['ticker']
    ip = f'{D}/impronte/{tk}.json'
    if tk in ESTERE or tk in MULTI or not os.path.exists(ip): continue
    I = json.load(open(ip)); rt.normalizza_anni(S, I); fonti = S.get('fonti_storico') or {}
    for e in I['anni'].values():
        fe = e.get('fine_esercizio')
        if not fe: continue
        y = str(int(fe[:4]))
        for k, campo in (('i', 'is'), ('b', 'bs'), ('c', 'cf')):
            if str(fonti.get(f'{y}{k}', '')).startswith('10-K SUCCESSIVO'): continue   # quell'anno non viene dal suo 10-K
            st = (S['storico'].get(y) or {}).get(k)
            if not st or not e.get(campo): continue
            cnt = collections.Counter(r[1] for r in e[campo])
            for r in e[campo]:
                t, v = r[1], r[2]
                if cnt[t] > 1: continue          # stessa voce piu' volte nella pagina R = membri/segmenti, non confrontabile
                if not t or v is None or '_' not in t: continue
                tt = t.split('_', 1)[1].lower()
                if tt not in st or not isinstance(st[tt], (int, float)): continue
                a, b = abs(st[tt]), abs(v)
                if max(a, b) < 5e7: continue
                tot_conf += 1
                rr = a / b if b else 0
                if rr and any(abs(rr / q - 1) < .01 for q in (1e3, 1e-3, 1e6, 1e-6)): scala[tk] += 1; continue   # errore di scala: e' della pagina R / del laboratorio, non dell'estrattore
                if abs(a - b) > max(1e6, .005 * max(a, b)):
                    tot_diff += 1; per_az[tk] += 1; per_tag[(k, tt)].append((tk, y, a / 1e6, b / 1e6))
print('# Estrattore iXBRL contro pagine R dello stesso 10-K\n')
print(f'Confronti (voci >= 50 mln): {tot_conf} · differenze > 0,5%: {tot_diff} ({tot_diff/max(tot_conf,1):.1%})\n')
print('Esclusi: DUK e NEE (più registranti nello stesso 10-K), voci ripetute nella pagina R (segmenti/membri), errori di sola scala.\n'); print('Errori di scala nelle pagine R (da correggere nel laboratorio): ' + ', '.join(f'{a} {n}' for a, n in scala.most_common(12)) + '\n')
print('## Aziende con più differenze\n'); print(', '.join(f'{a} {n}' for a, n in per_az.most_common(15)))
print('\n## Voci con differenze ripetute (>= 3 casi)\n\n| Prospetto | Voce | Casi | Aziende | Esempio (estrattore → pagina R, mln) |\n|---|---|---|---|---|')
for (k, tt), l in sorted(per_tag.items(), key=lambda kv: -len(kv[1])):
    if len(l) >= 3: print(f"| {k} | {tt} | {len(l)} | {len({x[0] for x in l})} | {l[0][0]} {l[0][1]}: {l[0][2]:,.0f} → {l[0][3]:,.0f} |")
