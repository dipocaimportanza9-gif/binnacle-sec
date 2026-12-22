"""Binnacle - diagnosi: cerca in ogni azienda, anche nuova, i problemi di dati di tipo gia' noto (tabella in CLAUDE.md). Legge soltanto, non corregge.
uso: python3 binnacle/diagnosi.py [TK ...]"""
import glob, json, os, sys
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import debito, partecipazioni, periodi, run_ticker as rt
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
    U = json.load(open(f'{rt.WORK}/sec_{tk}_unito.json')); B = {y: (U['storico'].get(str(y)) or {}).get('b') or {} for y in ys}; C = U['concetti']
    m = [y for y in ys if 'assets' not in B[y]]
    if m: r.append('bilancio senza totale attivo: ' + ', '.join(map(str, m)))
    m = ['%d (%d)' % (y, q) for y in ys for q in [rt.quadra_patrimonio(B[y])] if q]
    if m: r.append('patrimonio diverso da attivo meno passivo, scarto in milioni: ' + ', '.join(m))
    for y in ys:
        x = debito.debito(tk, y, B[y]) or (0, 0); g = lambda k: (C.get(k) or {}).get(str(y)) or 0
        u = [z for z in (g('dTot'), g('dCur') + g('dNon'), g('dNon')) if z]
        if u and not debito._industriale(tk, y) and sum(x) < 0.8 * min(u) - 50: r.append('%d: debito letto %d, dichiarato alla SEC almeno %d' % (y, sum(x), min(u)))
    dove = debito.leasing_nel_debito(tk, {y: (U['storico'].get(str(y)) or {}).get('date') for y in ys})
    m = [y for y in ys if dove[y] is None and ((C.get('finLiab') or {}).get(str(y)) or 0) > 0 and any('leaseobligation' in k for k, _, _ in debito.righe(B[y]))]
    if m: r.append('leasing finanziario forse contato due volte, il 10-K non dichiara chiaramente in quale riga sta: ' + ', '.join(map(str, m)))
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
