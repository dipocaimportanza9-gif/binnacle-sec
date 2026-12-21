"""Binnacle - controlli automatici sui dati (Fase 3 del piano). Stesse regole per tutte le aziende, nessuna correzione:
ogni controllo fallito diventa un avviso nella scheda.
1. Quadratura del bilancio: totale attivo = totale passivo e patrimonio netto (scarto oltre lo 0,5%).
2. Utile netto: lo stesso nel conto economico e nel rendiconto finanziario (scarto oltre l'1% e 5 milioni).
3. Ricavi di un anno staccati dai due anni vicini (sotto la meta' o oltre il doppio di entrambi): tipico di un anno letto male
   (un trimestre, un'altra societa', un'unita' diversa). I salti veri (Covid, crescita, acquisizioni) non tornano indietro e non si segnalano.
   Il primo anno della serie si protegge gia' nel riempimento dalle pagine R (run_ticker.completa_storico, guardia di periodo)."""

def _v(d, *tags):
    for t in tags:
        x = (d or {}).get(t)
        if isinstance(x, (int, float)) and not isinstance(x, bool): return float(x)
    return None

def controlli(storico, dati, years, anni_calcolati=10):
    """storico: S['storico'] (dopo il completamento dalle pagine R); dati/years: come nel motore (years decrescenti, ricavi = voce 4, milioni)."""
    out = []
    ys = [str(y) for y in years[:anni_calcolati]]
    for y in ys:
        o = storico.get(y) or {}
        a = _v(o.get('b'), 'assets'); pl = _v(o.get('b'), 'liabilitiesandstockholdersequity')
        if a and pl and abs(a - pl) > 0.005 * abs(a):
            out.append({'anno': int(y), 'tipo': 'bilancio', 'testo': 'Il bilancio non quadra: attivo %s, passivo e patrimonio %s milioni' % (f'{a / 1e6:,.0f}', f'{pl / 1e6:,.0f}')})
        # utile netto: basta che una delle due voci (di competenza del gruppo o totale con le minoranze) coincida
        vi = [x for x in (_v(o.get('i'), 'netincomeloss'), _v(o.get('i'), 'profitloss')) if x is not None]
        vc = [x for x in (_v(o.get('c'), 'netincomeloss'), _v(o.get('c'), 'profitloss')) if x is not None]
        if vi and vc and not any(abs(p - q) <= max(5e6, 0.01 * abs(p)) for p in vi for q in vc):
            out.append({'anno': int(y), 'tipo': 'utile', 'testo': 'Utile netto diverso tra conto economico (%s) e rendiconto (%s) milioni' % (f'{vi[0] / 1e6:,.0f}', f'{vc[0] / 1e6:,.0f}')})
    # salto isolato: l'anno si stacca dai due vicini nella stessa direzione (picco o buco di un anno solo). Un salto vero
    # (crescita, crisi, acquisizione) non torna indietro l'anno dopo e non viene segnalato.
    rv = lambda y: (dati.get(y) or {}).get(4)
    for i in range(1, min(len(years), anni_calcolati + 1) - 1):
        y, prima, dopo = years[i], years[i + 1], years[i - 1]
        r, r0, r1 = rv(y), rv(prima), rv(dopo)
        if not all(isinstance(x, (int, float)) and x > 0 for x in (r, r0, r1)): continue
        a, b = r / r0, r / r1
        if (a < 0.5 and b < 0.5) or (a > 2 and b > 2):
            out.append({'anno': int(y), 'tipo': 'salto', 'testo': 'Ricavi del %d (%s milioni) staccati dagli anni vicini (%s nel %d, %s nel %d): anno da verificare' % (y, f'{r:,.0f}', f'{r0:,.0f}', prima, f'{r1:,.0f}', dopo)})
    return sorted(out, key=lambda c: (-c['anno'], c['tipo']))
