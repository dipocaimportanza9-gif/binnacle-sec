"""Binnacle - Rendimento atteso · Autopilota (Franchise 5 anni, crescita fondamentale): traduzione del foglio 'Rendimento atteso · Autopilota' del Master Console.
Blocco 'Total Expected Return (FG ADJ)'. Il blocco con le stime degli analisti non c'e': Binnacle non usa stime.
Passi (nomi del foglio):
  Stable Margin      = margine operativo con R&S capitalizzata, ultimo anno
  NOPAT Before Maint = Ricavi x Stable Margin x (1 - 25%)
  Organic Growth     = crescita fondamentale (10 anni) scalata verso il 4% di lungo periodo, CAGR a 30 anni (5 anni piatti, poi sfuma fino all'anno 11)
  Sales to Capital   = mediana 5 anni di Ricavi / (capitale + asset R&S)
  Maintenance $      = Ricavi x Organic Growth / Sales to Capital ;  Owner's Earnings = NOPAT x (1 - Maintenance %)
  Cash Yield         = Owner's Earnings / EV
  Total Expected Return = Cash Yield + Organic Growth
  Franchise Fade     = 72 / (anni dalla quotazione / 2) / 100
  Margin of Safety (COC) = Expected Return - costo del capitale ; (COC and Fade) = ... - Fade"""
import statistics, datetime
LT = 0.04
def scalata_cagr(g, lt=LT, piatti=5, anni=30):
    step = (g - lt) / (piatti + 1); p = 1.0
    for t in range(1, anni + 1):
        gt = g if t <= piatti else (g - (t - piatti) * step if t <= 2 * piatti else lt)
        p *= 1 + gt
    return p ** (1 / anni) - 1

def franchise(o, dati, years, ev, wacc, ipo_anno=None, aliq=0.25, oggi=None):
    N = lambda x: x if isinstance(x, (int, float)) else 0.0
    n = len(o[29]); rev = [N(dati[years[i]].get(4)) for i in range(n)]
    if not rev[0] or rev[0] <= 0: return {'irr': None, 'motivo': 'ricavi non disponibili'}
    # crescita fondamentale 10 anni = tasso di reinvestimento (R&S e acquisizioni incluse) x mediana del ROIC annuo (R&S capitalizzata)
    # reinvestimento come nel foglio 'Reinvestment 2.0' (Accountant + Aqs + Rnd): capex netto + circolante + acquisizioni in cassa + variazione asset R&S (+ contenuti); senza leasing
    nop = sum(o[97]); rein = sum(o[41][i] + o[42][i] + o[49][i] + o[58][i] + o[54][i] for i in range(n))
    roics = [x for x in o[100] if isinstance(x, (int, float)) and x > 0]
    if nop <= 0 or rein <= 0 or not roics: return {'irr': None, 'motivo': 'crescita fondamentale non calcolabile (ROIC o reinvestimento non positivi)'}
    g = (rein / nop) * statistics.median(roics)
    crescita = scalata_cagr(g)
    marg = (o[29][0] / (1 - o[13][0])) / rev[0]
    nopat = rev[0] * marg * (1 - aliq)
    stc = [rev[i] / (o[34][i] + o[21][i]) for i in range(min(5, n)) if rev[i] > 0 and (o[34][i] + o[21][i]) > 0]
    if not stc: return {'irr': None, 'motivo': 'rapporto ricavi/capitale non calcolabile'}
    s2c = statistics.median(stc)
    manut = rev[0] * crescita / s2c; manut_pct = manut / nopat if nopat > 0 else None
    if manut_pct is None or nopat <= 0: return {'irr': None, 'motivo': 'utile operativo normalizzato non positivo'}
    owner = nopat * (1 - manut_pct)
    if ev <= 0: return {'irr': None, 'motivo': 'valore dell\'azienda non positivo'}
    rend = owner / ev + crescita
    oggi = oggi or datetime.date.today()
    anni_q = (oggi.year - ipo_anno) if ipo_anno else None
    fade = 72 / (anni_q / 2) / 100 if anni_q else None
    return {'irr': rend, 'rendimento': rend, 'wacc': wacc, 'spread': rend - wacc, 'crescita_fondamentale': g, 'crescita_organica': crescita,
            'margine': marg, 'aliquota': aliq, 'nopat': nopat, 'ricavi': rev[0], 'sales_to_capital': s2c, 'manutenzione': manut, 'manutenzione_pct': manut_pct,
            'owner_earnings': owner, 'rendimento_cassa': owner / ev, 'ev_mercato': ev, 'anni_quotazione': anni_q, 'fade': fade,
            'spread_fade': (rend - wacc - fade) if fade is not None else None}
