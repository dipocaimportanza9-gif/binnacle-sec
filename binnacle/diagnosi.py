"""Binnacle - diagnosi: cerca in ogni azienda, anche nuova, i problemi di dati di tipo gia' noto (tabella in CLAUDE.md). Legge soltanto, non corregge.
uso: python3 binnacle/diagnosi.py [TK ...]"""
import glob, json, os, sys
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import partecipazioni, periodi, run_ticker as rt
VOCI = {4: 'ricavi', 5: 'utile operativo', 8: 'utile ante imposte', 9: 'imposte', 13: 'flusso operativo', 14: 'capex', 16: 'ammortamenti', 26: 'patrimonio netto'}

def diagnosi(tk):
    S = json.load(open(f'{rt.DATA}/sec_{tk}.json'))
    if partecipazioni.finanziaria(S.get('sic')): return ['finanziaria: le regole industriali non si applicano']
    inp, av = rt.carica(tk, f'{rt.DATA}/dgs10.csv'); ys = inp['years'][:10]; d = inp['dati']; r = []
    if len(ys) < 10: r.append('solo %d anni di bilanci' % len(ys))
    for k, n in VOCI.items():
        m = [y for y in ys if d[y].get(k) is None]
        if m: r.append('%s: manca in %s' % (n, ', '.join(map(str, m))))
    m = [y for y in ys if d[y].get(36) != 1]
    if m: r.append('rendiconto che non torna coi segni ufficiali o coi nomi (circolante preso dal bilancio): ' + ', '.join(map(str, m)))
    r += [a for a in av if 'unica riga' in a or 'ammortamenti' in a or 'non usata' in a]
    P = periodi.periodi(S, tk)
    if P: r += ['trimestri, %s: %s contro anno %s (%s)' % q for q in periodi.quadratura(P['trimestri'], P['anni'])]
    else: r.append('nessun trimestre')
    return r

if __name__ == '__main__':
    for tk in sys.argv[1:] or [os.path.basename(f)[4:-5] for f in sorted(glob.glob(f'{rt.DATA}/sec_*.json'))]:
        if tk in ('BABA', 'TSM'): continue   # 20-F: niente 10-K
        try: r = diagnosi(tk)
        except Exception as e: r = ['non letta: %r' % e]
        print(tk, '- nessun problema noto' if not r else ''); [print('   ', x) for x in r]
