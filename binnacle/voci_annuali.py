"""Binnacle - ammortamenti e utile ante imposte quando la riga del 10-K ha un nome insolito (una sola regola per tutte le aziende).
- Utile ante imposte: la riga del conto economico sopra le imposte che, meno le imposte, da' esattamente l'utile netto. Se nessuna riga supera
  la prova resta vuoto: non si calcola nulla al posto dell'azienda.
- Ammortamenti: devono riguardare gli stessi beni del capex. I veicoli dati in leasing sono fuori dal capex, quindi anche i loro ammortamenti
  restano fuori; dove il rendiconto li unisce in una riga si usa l'importo scritto nella nota (letture_10k.json, 'ammortamenti', con frase e link)."""
import json, os, re
H = os.path.dirname(os.path.abspath(__file__))
L = {(r['ticker'], r['anno']): r for r in json.load(open(os.path.join(H, 'letture_10k.json')))['ammortamenti']}
num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
NETTI = ('profitloss', 'incomelossfromcontinuingoperationsincludingportionattributabletononcontrollinginterest', 'incomelossfromcontinuingoperations', 'netincomeloss')

def ante_imposte(i):
    """dollari, o None se nessuna riga ufficiale supera la prova."""
    i = i or {}; tx = i.get('incometaxexpensebenefit'); ks = list(i)
    if not num(tx) or not tx: return None
    netti = [i[k] for k in NETTI if num(i.get(k)) and i[k]]
    for k in reversed(ks[:ks.index('incometaxexpensebenefit')]):
        if num(i[k]) and re.match(r'(income|profit|earnings)', k) and any(abs(i[k] - tx - n) <= 1.01e6 for n in netti): return i[k]
    return None

def ammortamenti(tk, y, c, letto, banca=False):
    """(milioni, avviso o None). letto: riga scelta da FG2Dati."""
    r = L.get((tk, int(y))); c = c or {}
    if r:
        if letto is None or abs(letto - r['totale']) > 0.6: return letto, '%s: lettura degli ammortamenti non usata, la riga del rendiconto e\' cambiata (%s contro %s)' % (y, letto, r['totale'])
        return r['totale'] - r['leasing'], None
    dati_in_leasing = any('leasesheldforinvestment' in k and num(v) and v for k, v in c.items())
    separati = any(re.match(r'depreciation', k) and 'operatinglease' in k and 'including' not in k for k in c)
    if letto and dati_in_leasing and not separati and not banca: return letto, '%s: gli ammortamenti possono comprendere beni dati in leasing, che il capex non conta: leggere la nota del 10-K' % y
    return letto, None
