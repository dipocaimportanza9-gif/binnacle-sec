"""Binnacle - acquisizioni e partecipazioni (una sola regola per tutte le aziende).
Azienda controllata e consolidata = acquisizione. Quota senza controllo = partecipazione: fuori da capex, acquisizioni e capitale operativo.
- bilancio: le righe non correnti di partecipazioni e investimenti si leggono dallo stato patrimoniale del 10-K; i valori delle note restano come minimo.
- rendiconto: si sommano tutte le righe di acquisto di aziende; dove una riga unisce acquisizioni e partecipazioni si toglie la quota che il 10-K
  dichiara in cifre (letture_10k.json, con frase e link). Se il 10-K non da' l'importo non si divide: resta un avviso. Nessuna stima.
Regole in regole/partecipazioni.json."""
import json, os, re
H = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(os.path.dirname(H), 'regole', 'partecipazioni.json')))
L = json.load(open(os.path.join(H, 'letture_10k.json')))
BIL, TOT, PIU, CASSA, MISTE = (re.compile(R[k]) for k in ('bilancio_non_correnti', 'bilancio_totale', 'acquisizioni_in_piu', 'acquisizioni_cassa_ricevuta', 'voci_miste'))
num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)

def dal_bilancio(b):
    """{riga: milioni} delle partecipazioni e investimenti NON correnti nella faccia dello stato patrimoniale."""
    ks = list(b or {}); iC = ks.index('assetscurrent') if 'assetscurrent' in ks else -1; iA = ks.index('assets') if 'assets' in ks else len(ks)
    return {k: b[k] / 1e6 for k in ks[iC + 1:iA] if BIL.search(k) and num(b[k]) and b[k]}

def finanziaria(sic):
    """per banche, assicurazioni e holding gli investimenti SONO l'attivita': la regola di bilancio non si applica (gli immobiliari 6500-6599 e 6798 restano dentro)."""
    try: s = int(sic)
    except (TypeError, ValueError): return False
    return 6000 <= s <= 6499 or 6700 <= s <= 6769 or 6771 <= s <= 6789

def investimenti(tk, y, b, note, sic=None):
    """valore da togliere dal capitale operativo. note: valore gia' letto dalle note (o None)."""
    if finanziaria(sic): return note
    f = dal_bilancio(b); tot = sum(f.values())
    v = tot if any(TOT.search(k) for k in f) else max(tot, note or 0)   # la riga totale contiene gia' le quote elencate nelle note
    for r in L['bilancio']:
        if r['ticker'] == tk and r['anno'] == int(y): v = v + r['importo'] if r['modo'] == 'in_piu' else max(v, r['importo'])
    return v or note

def acquisizioni(tk, y, c, letto):
    """(acquisizioni in milioni, avviso: None, testo, oppure (anno, milioni) se la riga e' mista e non divisa). letto: riga principale gia' scelta da FG2Dati."""
    ks = list(c or {}); fine = next((i for i, k in enumerate(ks) if k.startswith('netcashprovidedbyusedininvestingactivities')), len(ks))
    v = letto
    for k in ks[:fine]:
        if num(c[k]) and c[k]:
            if PIU.search(k): v = (v or 0) + c[k] / 1e6
            elif CASSA.search(k): v = (v or 0) - c[k] / 1e6
    mista = next((c[k] / 1e6 for k in ks[:fine] if MISTE.search(k) and num(c[k]) and c[k] and letto and abs(c[k] / 1e6 - letto) < 0.6), None)
    r = next((r for r in L['rendiconto'] if r['ticker'] == tk and r['anno'] == int(y)), None)
    if r:
        if letto is None or abs(letto - r['totale']) > 0.6: return v, '%s: lettura delle partecipazioni non usata, il totale della riga e\' cambiato (%s contro %s)' % (y, letto, r['totale'])
        return v - r['quota'], None
    if mista: return v, (int(y), round(mista))
    return v, None

def oci_senza_titoli(tk, dati, years, riga=40):
    """toglie dall'OCI accumulato la rivalutazione dei titoli gia' esclusi dal capitale: altrimenti il controllo del residuo la conta due volte."""
    v = {r['anno']: r['variazione'] for r in L['utili_non_realizzati'] if r['ticker'] == tk}; cum = 0.0
    for y in sorted(years):
        cum += v.get(int(y), 0)
        if cum and num(dati[y].get(riga)): dati[y][riga] -= cum

def avviso_miste(m):
    return ['acquisizioni e partecipazioni in un\'unica riga, non divise (contate come acquisizione): ' + ', '.join('%d (%d milioni)' % x for x in sorted(m, reverse=True))] if m else []
