#!/usr/bin/env python3
"""Estrattore SEC (sola lettura sulla SEC; scrive solo un file JSON e un riepilogo nella cartella corrente).
Uso:  SEC_UA="Nome Cognome tua@email.it" python3 estrattore_sec.py AMZN
Per il ticker produce sec_<TICKER>.json con, per ogni 'concetto' del catalogo, il valore per anno (milioni di dollari) e il tag usato.
1) tag standard us-gaap da 'companyfacts' (con alternative in ordine di priorita');
2) tag PROPRI dell'azienda (estensioni, es. financing obligations) letti dagli ultimi 10-K in formato iXBRL.
Stampa una tabella concetto x anno da confrontare col Convertitore Leasing."""
NK10 = 20   # massimo 10-K letti per ticker
DAL_10K = "2009-06-01"   # si leggono tutti i 10-K depositati da qui (i primi con file XBRL): ogni anno dal SUO 10-K
import os, re, sys, json, gzip, time, datetime, urllib.request, urllib.parse

UA = os.environ.get("SEC_UA", "").strip()
if "@" not in UA:
    sys.exit('Imposta SEC_UA, ad esempio: SEC_UA="Nome Cognome tua@email.it" python3 estrattore_sec.py AMZN')
TICKERS = [t.upper() for t in sys.argv[1:]] or ["AMZN"]
OUT = os.environ.get("OUT_DIR", ".")
os.makedirs(OUT, exist_ok=True)
ANNI = list(range(2009, datetime.date.today().year + 1))

# concetto -> (descrizione, [tag us-gaap in ordine di priorita'])
CAT = [
 ("leasing", "LEASING OPERATIVI (dal 2019)"),
 ("opLiab",   "Leasing operativi: debito totale",               ["OperatingLeaseLiability"]),
 ("opCur",    "Leasing operativi: quota corrente",              ["OperatingLeaseLiabilityCurrent"]),
 ("opNon",    "Leasing operativi: quota non corrente",          ["OperatingLeaseLiabilityNoncurrent"]),
 ("opCost",   "Leasing operativi: costo (affitti) dell'anno",   ["OperatingLeaseCost", "OperatingLeasesRentExpenseNet"]),
 ("leasing", "LEASING FINANZIARI / CAPITAL LEASE"),
 ("finLiab",  "Leasing finanziari: debito totale",              ["FinanceLeaseLiability"]),
 ("finCur",   "Leasing finanziari: quota corrente",             ["FinanceLeaseLiabilityCurrent"]),
 ("finNon",   "Leasing finanziari: quota non corrente",         ["FinanceLeaseLiabilityNoncurrent"]),
 ("capCur",   "Capital lease (prima del 2019): quota corrente", ["CapitalLeaseObligationsCurrent"]),
 ("capNon",   "Capital lease (prima del 2019): non corrente",   ["CapitalLeaseObligationsNoncurrent"]),
 ("capTot",   "Capital lease (prima del 2019): totale",         ["CapitalLeaseObligations"]),
 ("finRep",   "Rimborsi capitale leasing finanziari",           ["FinanceLeasePrincipalPayments", "RepaymentsOfLongTermCapitalLeaseObligations"]),
 ("capNew",   "Beni acquisiti con capital lease (non cash)",    ["CapitalLeaseObligationsIncurred", "NoncashOrPartNoncashAcquisitionFixedAssetsAcquired1"]),
 ("leasing", "IMPEGNI LEASING OPERATIVI (prima del 2019, ASC 840)"),
 ("imp1",     "Impegni: totale",                                ["OperatingLeasesFutureMinimumPaymentsDue"]),
 ("imp1y",    "Impegni: entro 1 anno",                          ["OperatingLeasesFutureMinimumPaymentsDueCurrent"]),
 ("imp2y",    "Impegni: anno 2",                                ["OperatingLeasesFutureMinimumPaymentsDueInTwoYears"]),
 ("imp3y",    "Impegni: anno 3",                                ["OperatingLeasesFutureMinimumPaymentsDueInThreeYears"]),
 ("imp4y",    "Impegni: anno 4",                                ["OperatingLeasesFutureMinimumPaymentsDueInFourYears"]),
 ("imp5y",    "Impegni: anno 5",                                ["OperatingLeasesFutureMinimumPaymentsDueInFiveYears"]),
 ("impOltre", "Impegni: oltre il quinto anno",                  ["OperatingLeasesFutureMinimumPaymentsDueThereafter"]),
 ("debito", "DEBITO FINANZIARIO"),
 ("dCur",     "Debito a lungo termine: quota corrente",         ["LongTermDebtCurrent", "DebtCurrent", "LongTermDebtAndCapitalLeaseObligationsCurrent", "LongTermDebtAndFinanceLeaseObligationsCurrent", "ConvertibleNotesPayableCurrent", "ConvertibleDebtCurrent", "NotesPayableCurrent", "LongTermNotesPayableCurrent"]),
 ("dNon",     "Debito a lungo termine: non corrente",           ["LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations", "LongTermDebtAndFinanceLeaseObligationsNoncurrent", "LongTermNotesPayable", "ConvertibleNotesPayableNoncurrent", "ConvertibleDebtNoncurrent", "ConvertibleLongTermNotesPayable", "SeniorNotes", "NotesPayableNoncurrent", "NotesPayableRelatedPartiesNoncurrent", "SecuredLongTermDebt", "UnsecuredLongTermDebt", "LongTermLineOfCredit", "DebtNoncurrent"]),
 ("dTot",     "Debito a lungo termine: totale",                 ["LongTermDebt", "DebtLongtermAndShorttermCombinedAmount", "LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities", "ConvertibleNotesPayable", "ConvertibleDebt", "NotesPayable", "DebtInstrumentCarryingAmount"]),
 ("dCurTot",  "Debito corrente totale (con debiti a breve)",    ["DebtCurrent"]),
 ("dBrev",    "Debiti finanziari a breve",                      ["ShortTermBorrowings", "CommercialPaper", "LoansPayableCurrent", "OtherShortTermBorrowings", "LinesOfCreditCurrent", "ShortTermBankLoansAndNotesPayable", "ShortTermNonBankLoansAndNotesPayable"]),
 ("inv", "INVESTIMENTI NON OPERATIVI e OCI"),
 ("eqPriv",   "Equity in societa' non quotate (valore contabile)", ["EquitySecuritiesWithoutReadilyDeterminableFairValueAmount", "EquitySecuritiesFvNiNoncurrent", "MarketableSecuritiesEquitySecuritiesNoncurrent", "EquitySecuritiesFvNi", "CostMethodInvestments", "InvestmentsInPrivateCompanies"]),
 ("eqMeth",   "Partecipazioni a patrimonio netto (equity method)", ["EquityMethodInvestments", "EquityMethodInvestmentsAndAdvances", "InvestmentsInAffiliatesSubsidiariesAssociatesAndJointVentures", "EquityMethodInvestmentsAndJointVentures"]),
 ("afsDeb",   "Titoli di debito disponibili per la vendita (valore equo)", ["AvailableForSaleSecuritiesDebtSecuritiesNoncurrent", "AvailableForSaleSecuritiesDebtSecurities", "HeldToMaturitySecuritiesNoncurrent", "DebtSecuritiesAvailableForSaleNoncurrent"]),
 ("mktNon",   "Titoli di mercato non correnti",                 ["MarketableSecuritiesNoncurrent", "AvailableForSaleSecuritiesNoncurrent", "LongTermMarketableSecurities", "OtherLongTermInvestments", "RestrictedInvestmentsNoncurrent", "NoncurrentInvestments"]),
 ("ltInv",    "Investimenti a lungo termine (voce di bilancio)", ["LongTermInvestments", "LongTermInvestmentsAndReceivablesNet", "DecommissioningFundInvestments", "Investments"]),
 ("aoci",     "OCI accumulato (utili/perdite non realizzati)",  ["AccumulatedOtherComprehensiveIncomeLossNetOfTax"]),
 ("aocs",     "OCI accumulato dei soli titoli disponibili per la vendita (cambi e coperture esclusi)", ["AccumulatedOtherComprehensiveIncomeLossAvailableForSaleSecuritiesAdjustmentNetOfTax", "AccumulatedOtherComprehensiveIncomeUnrealizedHoldingGainLossOnSecuritiesNetOfTax"]),
 ("acq", "ACQUISIZIONI NON IN CONTANTI"),
 ("acqStock", "Azioni emesse per acquisizioni (non in contanti)", ["StockIssuedDuringPeriodValueAcquisitions"]),
 ("stkNC",    "Azioni emesse non in contanti (rendiconto, voce supplementare; riserva per acquisizioni)", ["StockIssued1"]),
 ("acqTot",   "Corrispettivo totale delle acquisizioni (informativo)", ["BusinessCombinationConsiderationTransferred1", "BusinessCombinationConsiderationTransferred"]),
 ("wa", "CIRCOLANTE ACQUISITO (nota acquisizioni, alla data di acquisto)"),
 ("wcaAR",   "Crediti commerciali acquisiti",                  ["BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedReceivables", "BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedAccountsReceivable"]),
 ("wcaInv",  "Magazzino acquisito",                            ["BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedInventory"]),
 ("wcaOA",   "Altre attivita' correnti acquisite",             ["BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedCurrentAssets", "BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedOtherCurrentAssets", "BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedPrepaidExpenseAndOtherAssets"]),
 ("wcaCL",   "Passivita' correnti rilevate (acquisite)",       ["BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedCurrentLiabilities", "BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedAccountsPayable", "BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedAccruedLiabilities", "BusinessCombinationRecognizedIdentifiableAssetsAcquiredAndLiabilitiesAssumedLiabilitiesCurrent"]),
 ("nr", "ONERI NON RICORRENTI (da riaggiungere all'utile operativo se isolati)"),
 ("nrGw",     "Svalutazione di avviamento",                     ["GoodwillImpairmentLoss", "GoodwillAndIntangibleAssetImpairment"]),
 ("nrAs",     "Svalutazione di immobilizzazioni",               ["AssetImpairmentCharges", "ImpairmentOfLongLivedAssetsHeldForUse", "ImpairmentOfLongLivedAssetsToBeDisposedOf", "ImpairmentOfIntangibleAssetsExcludingGoodwill", "ImpairmentOfIntangibleAssetsIndefinitelivedExcludingGoodwill", "TangibleAssetImpairmentCharges"]),
 ("nrRs",     "Costi di ristrutturazione",                      ["RestructuringCharges", "RestructuringSettlementAndImpairmentProvisions", "BusinessExitCosts1"]),
]
ALLTAGS = {t for c in CAT if len(c) == 3 for t in c[2]}
RE_CUSTOM = re.compile(r"Financing|BuildToSuit|Construction|Lease|Debt|Investment|Warrant|Convertible", re.I)

def get(url, testo=False):
    time.sleep(0.2)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=180) as r:
        b = r.read()
        if r.headers.get("Content-Encoding") == "gzip": b = gzip.decompress(b)
    return b.decode("utf-8", "replace") if testo else json.loads(b)

ENDS = {}
def annuali(o):
    """anno -> valore in USD (ultimo deposito 10-K; per i flussi solo periodi di circa 12 mesi)"""
    best = {}
    for x in o["units"].get("USD", []):
        if x.get("form") != "10-K" or x.get("fp") != "FY": continue
        if "start" in x:
            d = (datetime.date.fromisoformat(x["end"]) - datetime.date.fromisoformat(x["start"])).days
            if not 350 <= d <= 380: continue
        y = x["end"][:4]
        if y not in best or x["filed"] > best[y]["filed"]: best[y] = x
    for y, v in best.items(): ENDS.setdefault(int(y), {}).setdefault(v["end"], 0); ENDS[int(y)][v["end"]] += 1
    return {int(y): v["val"] for y, v in best.items()}


def deriva(res):
    """regole generali: totale = quota corrente + non corrente; debiti a breve = debito corrente totale - quota corrente a lungo; leasing dentro il tag del debito"""
    c, tu = res["concetti"], res["tag_usato"]
    tot, brev, lsd = {}, {}, {}
    for y in sorted(set(c.get("dCur", {})) | set(c.get("dNon", {}))):
        if c.get("dTot", {}).get(y) is None and y in c.get("dCur", {}) and y in c.get("dNon", {}):
            tot[y] = round(c["dCur"][y] + c["dNon"][y], 1)
    for y, v in c.get("dCurTot", {}).items():
        if c.get("dBrev", {}).get(y) is None and y in c.get("dCur", {}) and tu.get("dCur", {}).get(y) != "DebtCurrent":
            d = round(v - c["dCur"][y], 1)
            if d > 0: brev[y] = d
    for k in ("dCur", "dNon", "dTot"):
        for y, tg in tu.get(k, {}).items():
            if re.search(r"CapitalLease|FinanceLease", tg): lsd[y] = lsd.get(y, "") + (k + " ")
    res["derivati"] = {"dTotCalc": tot, "dBrevDer": brev, "leasing_nel_tag_debito": {y: v.strip() for y, v in lsd.items()}}
    if lsd:
        res["avvisi"].append("Il tag del debito include i leasing finanziari negli anni %s-%s: non sommarli di nuovo" % (min(lsd), max(lsd)))
    inv_derivati(res)
    return res

SCARTA = re.compile(r"Income|Payment|Proceeds|Repayment|Maturit|FairValue|Gain|Loss|Expense|Cost|Interest|Amortiz|Unrealized|Purchase|Acquire|Issuance|Fee|Rate|Tax|Sale|Deprec|Adjust|Percentage|Maximum|Capacity", re.I)
def inv_derivati(res):
    """investimenti non operativi: due stime, mai sommate tra loro (si sovrappongono) + controllo OCI"""
    c = res["concetti"]
    anni = sorted(set(y for k in ("eqPriv", "eqMeth", "mktNon", "ltInv", "afsDeb") for y in c.get(k, {})))
    base, ampia = {}, {}
    for y in anni:
        g = lambda k: c.get(k, {}).get(y, 0) or 0
        componenti = g("eqPriv") + g("eqMeth") + g("mktNon")
        base[y] = round(max(componenti, g("ltInv")), 1)
        ampia[y] = round(max(componenti + g("afsDeb"), g("ltInv")), 1)
    av = []
    ao = c.get("aocs", {})  # solo titoli: cambi e coperture non sono investimenti
    for y in sorted(ao):
        if y - 1 in ao and y in ampia and y - 1 in ampia:
            d_oci = ao[y] - ao[y - 1]
            d_inv = ampia[y] - ampia[y - 1]
            if d_oci > 1000 and d_inv < 0.75 * d_oci:
                av.append("%d: l'OCI dei titoli sale di %d ma gli investimenti letti salgono di %d: controllare il filing (investimenti non letti?)" % (y, d_oci, d_inv))
    res["derivati"]["invNonOpBase"] = base
    res["derivati"]["invNonOpAmpia"] = ampia
    res["avvisi"] += av[-2:]

FAM = {"d": re.compile(r"Debt|Borrowing|NotesPayable|LoansPayable|CommercialPaper", re.I),
       "l": re.compile(r"Lease", re.I),
       "i": re.compile(r"Investment|Securities|EquityMethod", re.I)}
def famiglia(k):
    return FAM["d"] if k[0] == "d" else FAM["l"] if k[:2] in ("op", "fi", "ca", "im") else FAM["i"]

def carica_alias():
    try: return json.load(open("cik_alias.json"))
    except Exception: return {}

def unisci(cfs):
    """unisce i companyfacts di piu' CIK (azienda che ha cambiato CIK): gli elenchi di fatti si sommano"""
    out = {}
    for cf in cfs:
        for tg, o in cf["facts"].get("us-gaap", {}).items():
            t = out.setdefault(tg, {"units": {"USD": []}})
            t["units"]["USD"] += o["units"].get("USD", [])
    return out

RE_CORR = re.compile(r"(?<!on)current|shortterm|cash|marketablesecuritiescurrent", re.I)
def candidati(gaap, k, noti):
    """tag che non sono nel catalogo ma hanno valori annuali recenti: aiutano a completare il catalogo"""
    out = []
    for tg, o in gaap.items():
        if tg.lower() in {n.lower() for n in noti} or SCARTA.search(tg) or not famiglia(k).search(tg): continue
        if k[0] != "d" and RE_CORR.search(tg): continue
        v = annuali(o)
        rec = {y: round(x / 1e6) for y, x in v.items() if y >= 2023}
        if rec: out.append((max(abs(x) for x in rec.values()), tg, rec))
    return [{"tag": t, "valori": r} for _, t, r in sorted(out, reverse=True)[:6]]

def custom_da_ixbrl(html):
    """fatti con tag PROPRI dell'azienda (prefisso diverso da us-gaap/dei), senza dimensioni: {tag: {anno: valore_in_USD}}"""
    ctx = {}
    for m in re.finditer(r'<xbrli:context id="([^"]+)">(.*?)</xbrli:context>', html, re.S):
        body = m.group(2)
        if "explicitMember" in body or "typedMember" in body: continue
        d = re.search(r"<xbrli:instant>([^<]+)</xbrli:instant>", body)
        if d: ctx[m.group(1)] = d.group(1).strip()
    out = {}
    for m in re.finditer(r"<ix:nonFraction([^>]*)>(.*?)</ix:nonFraction>", html, re.S):
        a, txt = m.group(1), re.sub(r"<[^>]+>", "", m.group(2))
        nm = re.search(r'name="([^"]+)"', a); cr = re.search(r'contextRef="([^"]+)"', a)
        if not nm or not cr or cr.group(1) not in ctx: continue
        pref, _, tag = nm.group(1).partition(":")
        if pref in ("us-gaap", "dei", "srt", "ecd", "ffd") or not RE_CUSTOM.search(tag): continue
        try: v = float(txt.replace(",", "").strip())
        except ValueError: continue
        sc = re.search(r'scale="(-?\d+)"', a); v *= 10 ** int(sc.group(1)) if sc else 1
        if 'sign="-"' in a: v = -v
        out.setdefault(pref + ":" + tag, {})[int(ctx[cr.group(1)][:4])] = v
    return out


VOCI_RENDICONTO = ("netcashprovidedbyusedin", "proceedsfrom", "paymentsfor", "paymentsof", "paymentstoacquire", "repaymentsof", "incometaxespaid",
                   "interestpaid", "cashcashequivalentsrestrictedcash", "cashandcashequivalentsperiodincrease", "effectofexchangerate")
def prospetti_da_ixbrl(html):
    """I tre prospetti (conto economico i, stato patrimoniale b, rendiconto c) del 10-K, NELL'ORDINE delle righe del documento (come "as reported").
    Ritorna {anno_fiscale: {"date": fine_esercizio, "i": {tag: dollari}, "b": {...}, "c": {...}}}. Tag in minuscolo senza prefisso (come FMP).
    Solo contesti senza dimensioni (totali consolidati). Anno fiscale = DocumentFiscalYearFocus del 10-K per l'esercizio piu' recente, poi -1, -2..."""
    ctx = {}
    for m in re.finditer(r'<xbrli:context id="([^"]+)">(.*?)</xbrli:context>', html, re.S):
        body = m.group(2)
        if "explicitMember" in body or "typedMember" in body: continue
        a = re.search(r"<xbrli:startDate>([^<]+)</xbrli:startDate>", body); b = re.search(r"<xbrli:endDate>([^<]+)</xbrli:endDate>", body); ist = re.search(r"<xbrli:instant>([^<]+)</xbrli:instant>", body)
        try:
            if ist: ctx[m.group(1)] = ("b", datetime.date.fromisoformat(ist.group(1).strip()), None)
            elif a and b:
                d0 = datetime.date.fromisoformat(a.group(1).strip()); d1 = datetime.date.fromisoformat(b.group(1).strip())
                if 340 <= (d1 - d0).days <= 380: ctx[m.group(1)] = ("d", d1, d0)
        except ValueError: continue
    fy = re.search(r'name="dei:DocumentFiscalYearFocus"[^>]*>(.*?)</ix:nonNumeric>', html, re.S)   # il valore puo' stare dentro <span> annidati
    try: fy0 = int(re.sub(r"<[^>]+>", "", fy.group(1)).strip()) if fy else None
    except ValueError: fy0 = None
    if fy0 is None:   # ripiego: anno della data di chiusura piu' recente del documento
        ee = [v[1] for v in ctx.values() if v[0] == "b"]
        fy0 = max(ee).year if ee else None
    tabs = []; tutte = []   # tutte: (inizio, fine, voci) di ogni tabella con fatti, anche piccola: servono per le continuazioni
    for tm in re.finditer(r"<table\b.*?</table>", html, re.S | re.I):
        blk = tm.group(0)
        if "ix:nonFraction" not in blk: continue
        els = []
        for m in re.finditer(r"<ix:nonFraction([^>]*)>(.*?)</ix:nonFraction>", blk, re.S):
            a, txt = m.group(1), re.sub(r"<[^>]+>", "", m.group(2)).strip()
            nm = re.search(r'name="([^"]+)"', a); cr = re.search(r'contextRef="([^"]+)"', a)
            if not nm or not cr or cr.group(1) not in ctx: continue
            if txt in ("", "-", "—", "–") or re.search(r'format="[^"]*(zerodash|fixed-zero|numdotdecimal0)', a): v = 0.0
            else:
                try: v = float(txt.replace(",", "").replace("$", "").replace("(", "").replace(")", "").strip())
                except ValueError: continue
            sc = re.search(r'scale="(-?\d+)"', a); v *= 10 ** int(sc.group(1)) if sc else 1
            if 'sign="-"' in a: v = -v
            els.append((nm.group(1).split(":")[-1].lower(), cr.group(1), v))
        if els: tutte.append((tm.start(), tm.end(), els))
        if len(els) >= 8: tabs.append(els)
    def tipo(els):
        n = set(t for t, _, _ in els)
        if "assets" in n and any(t.startswith("liabilitiesand") for t in n): return "b"
        if any(t.startswith("netcashprovidedbyusedinoperatingactivities") for t in n): return "c"
        return tipo_ce(n)
    sel = {}
    for els in tabs:
        k = tipo(els)
        # tra piu' tabelle dello stesso tipo (es. riepiloghi nel commento della direzione) vale quella con piu' voci diverse: il prospetto vero
        if k and (k not in sel or len(set(t for t, _, _ in els)) > len(set(t for t, _, _ in sel[k]))): sel[k] = els
    # rendiconto spezzato su piu' tabelle (salto pagina: es. PEP, JNJ con la parte dei finanziamenti nella tabella dopo; META, AMD
    # con le informazioni supplementari): si uniscono le tabelle che seguono subito (entro 20.000 caratteri), senza un tipo proprio
    # e con almeno due periodi in comune. Provato sulle 16 aziende campione: stesse voci del lettore XBRL, nessun valore diverso.
    if "c" in sel:
        j = next((i for i, t in enumerate(tutte) if t[2] is sel["c"]), None)
        while j is not None and j + 1 < len(tutte) and len(sel["c"]) < 400:
            nx = tutte[j + 1]
            if nx[0] - tutte[j][1] > 20000 or tipo(nx[2]) is not None: break
            comuni = set(c for _, c, _ in nx[2]) & set(c for _, c, _ in sel["c"])
            if len({ctx[c][1] for c in comuni if ctx[c][0] == "d"}) < 2: break
            if sum(1 for t in {t for t, _, _ in nx[2]} if t.startswith(VOCI_RENDICONTO)) < 2: break   # non e' rendiconto (es. prospetto del patrimonio netto)
            sel["c"] = sel["c"] + nx[2]; j += 1
    per = {}
    for k, els in sel.items():
        kind = "b" if k == "b" else "d"
        ends = sorted(set(ctx[c][1] for _, c, _ in els if ctx[c][0] == kind), reverse=True)
        if k == "b": ends = ends[:2]
        else: ends = ends[:3]
        for t, c, v in els:
            e = ctx[c][1]
            if ctx[c][0] != kind or e not in ends: continue
            per.setdefault((k, e), {}).setdefault(t, v)
    if not per or fy0 is None: return {}
    ends_all = sorted(set(e for (_, e) in per), reverse=True)
    if not ends_all: return {}
    e0 = ends_all[0]
    out = {}
    for (k, e), d in per.items():
        y = fy0 - round((e0 - e).days / 365.25)
        if abs((e0 - e).days - round((e0 - e).days / 365.25) * 365.25) > 20: continue
        o = out.setdefault(y, {"date": str(e) if k == "b" or "date" not in out.get(y, {}) else out[y]["date"]})
        o[k] = {t: round(v, 0) for t, v in d.items()}
        if k == "c" or "date" not in o: o["date"] = str(e)
    return out

def acq_azioni_da_ixbrl(html, dbg=None):
    """Azioni emesse per acquisizioni dal PROSPETTO DEL PATRIMONIO NETTO del 10-K (valori per colonna, che companyfacts non ha).
    Tag us-gaap:StockIssuedDuringPeriodValueAcquisitions; colonna del patrimonio degli azionisti (no minoranze). {anno_fine: milioni}
    dbg: lista a cui si aggiungono TUTTI i fatti trovati con quel tag (anno, colonne, valore) per capire come l'azienda li etichetta."""
    ctx = {}
    for m in re.finditer(r'<xbrli:context id="([^"]+)">(.*?)</xbrli:context>', html, re.S):
        body = m.group(2)
        a = re.search(r"<xbrli:startDate>([^<]+)</xbrli:startDate>", body); b = re.search(r"<xbrli:endDate>([^<]+)</xbrli:endDate>", body)
        if not a or not b: continue
        try:
            d0 = datetime.date.fromisoformat(a.group(1).strip()); d1 = datetime.date.fromisoformat(b.group(1).strip())
        except ValueError: continue
        if not 340 <= (d1 - d0).days <= 380: continue
        if "typedMember" in body: continue
        mem = re.findall(r'<xbrldi:explicitMember dimension="([^"]+)">([^<]+)</xbrldi:explicitMember>', body)
        ctx[m.group(1)] = (d1.year, [(x.split(":")[-1], y.split(":")[-1]) for x, y in mem])
    per = {}
    for m in re.finditer(r"<ix:nonFraction([^>]*)>(.*?)</ix:nonFraction>", html, re.S):
        a, txt = m.group(1), re.sub(r"<[^>]+>", "", m.group(2))
        nm = re.search(r'name="([^"]+)"', a); cr = re.search(r'contextRef="([^"]+)"', a)
        if not nm or not cr or nm.group(1) != "us-gaap:StockIssuedDuringPeriodValueAcquisitions" or cr.group(1) not in ctx: continue
        try: v = float(txt.replace(",", "").strip())
        except ValueError: continue
        sc = re.search(r'scale="(-?\d+)"', a); v *= 10 ** int(sc.group(1)) if sc else 1
        if 'sign="-"' in a: v = -v
        anno, mem = ctx[cr.group(1)]
        if dbg is not None and len(dbg) < 40: dbg.append({"anno": anno, "colonne": ["%s=%s" % x for x in mem], "mln": round(v / 1e6, 1)})
        eq = [y for x, y in mem if x == "StatementEquityComponentsAxis"]
        altri = [y for x, y in mem if x != "StatementEquityComponentsAxis"]
        if any("Noncontrolling" in y or "Minority" in y for _, y in mem): continue
        if not mem: col = "totale"
        elif len(eq) == 1 and len(altri) <= 1: col = eq[0]
        else: continue
        per.setdefault(anno, {}).setdefault(col, v / 1e6)
    out = {}
    for y, c in per.items():
        if "ParentMember" in c: v = c["ParentMember"]
        elif "CommonStockMember" in c or "AdditionalPaidInCapitalMember" in c: v = c.get("CommonStockMember", 0) + c.get("AdditionalPaidInCapitalMember", 0)
        elif "totale" in c: v = c["totale"]
        else: continue
        if v > 0: out[y] = round(v, 1)
    return out

RE_CT = re.compile(r"(Content|Film|Programming|Television|Streaming)", re.I)
RE_CT_FLUSSO = re.compile(r"Addition|Payment|Production|Amortiz|Change|IncreaseDecrease|Cost", re.I)
def contenuti_da_ixbrl(html):
    """Contenuti capitalizzati (film, serie, programmi): fatti SENZA dimensioni, di qualsiasi prefisso, con nome che parla di contenuti.
    Flussi (periodo di circa 12 mesi) e saldi (data) insieme. {prefisso:tag: {anno: valore_in_USD}}; i segni sono quelli del tag."""
    ctx = {}
    for m in re.finditer(r'<xbrli:context id="([^"]+)">(.*?)</xbrli:context>', html, re.S):
        body = m.group(2)
        if "explicitMember" in body or "typedMember" in body: continue
        a = re.search(r"<xbrli:startDate>([^<]+)</xbrli:startDate>", body); b = re.search(r"<xbrli:endDate>([^<]+)</xbrli:endDate>", body)
        i = re.search(r"<xbrli:instant>([^<]+)</xbrli:instant>", body)
        try:
            if a and b:
                d0 = datetime.date.fromisoformat(a.group(1).strip()); d1 = datetime.date.fromisoformat(b.group(1).strip())
                if 340 <= (d1 - d0).days <= 380: ctx[m.group(1)] = ("f", d1.year)
            elif i: ctx[m.group(1)] = ("s", int(i.group(1).strip()[:4]))
        except ValueError: continue
    out = {}
    for m in re.finditer(r"<ix:nonFraction([^>]*)>(.*?)</ix:nonFraction>", html, re.S):
        a, txt = m.group(1), re.sub(r"<[^>]+>", "", m.group(2))
        nm = re.search(r'name="([^"]+)"', a); cr = re.search(r'contextRef="([^"]+)"', a)
        if not nm or not cr or cr.group(1) not in ctx: continue
        pref, _, tag = nm.group(1).partition(":")
        if pref in ("dei", "srt", "ecd", "ffd") or not RE_CT.search(tag): continue
        tipo, anno = ctx[cr.group(1)]
        if tipo == "f" and not RE_CT_FLUSSO.search(tag): continue
        if re.search(r"Impairment|Tax|Percent|Ratio|Useful|Weighted|Number|Shares|Revenue|Expense", tag, re.I) and not re.search(r"Amortiz", tag, re.I): continue
        try: v = float(txt.replace(",", "").strip())
        except ValueError: continue
        sc = re.search(r'scale="(-?\d+)"', a); v *= 10 ** int(sc.group(1)) if sc else 1
        if 'sign="-"' in a: v = -v
        out.setdefault(pref + ":" + tag, {}).setdefault(anno, v)
    return out

def contenuti_mappa(raw):
    """sceglie dai fatti letti: aggiunte ai contenuti, ammortamento dei contenuti, variazione passivita', passivita' sui contenuti (saldo).
    Per ogni concetto elenca i tag candidati in ordine di priorita' e riempie gli anni mancanti con i successivi (alternative, mai somme).
    Restituisce {concetto: {anno: mln}} e {concetto: tag}. Nessuna stima: solo cio' che il bilancio dichiara."""
    def trova(pred, preferiti=()):
        lista = [t for t in preferiti if t in raw]
        lista += sorted([t for t in raw if t not in lista and pred(t.split(":", 1)[1])], key=len)
        return lista
    ct = {
        "ctAdd":  trova(lambda t: re.search(r"Addition", t, re.I) and RE_CT.search(t) and not re.search(r"Liabilit|Amortiz", t, re.I), ("nflx:AdditionstoStreamingContentAssets", "nflx:AdditionsToContentAssets")),
        "ctAmm":  trova(lambda t: re.search(r"Amortiz", t, re.I) and RE_CT.search(t) and not re.search(r"Liabilit", t, re.I), ("nflx:CostofServicesAmortizationofStreamingContentAssets", "nflx:AmortizationOfContentAssets")),
        "ctNetCF": trova(lambda t: re.search(r"IncreaseDecrease", t) and re.search(r"Film|Content|Programming", t) and not re.search(r"Liabilit|Payable|Revenue", t), ("us-gaap:IncreaseDecreaseInFilmCosts1", "us-gaap:IncreaseDecreaseInFilmCosts")),
        "ctChg":  trova(lambda t: re.search(r"Liabilit", t, re.I) and re.search(r"Change|IncreaseDecrease", t, re.I) and RE_CT.search(t), ("nflx:ChangeInStreamingContentLiabilities",)),
        "ctLiabC": trova(lambda t: re.search(r"ContentLiabilit", t, re.I) and re.search(r"Current", t, re.I) and not re.search(r"Noncurrent|NonCurrent|Change", t, re.I)),
        "ctLiabN": trova(lambda t: re.search(r"ContentLiabilit", t, re.I) and re.search(r"Noncurrent|NonCurrent", t, re.I) and not re.search(r"Change", t, re.I)),
    }
    val, usato = {}, {}
    for k, lista in ct.items():
        for t in lista:
            for y, v in raw[t].items():
                if y in val.setdefault(k, {}): continue
                val[k][y] = round((abs(v) if k in ("ctAdd", "ctAmm") else v) / 1e6, 1)
                usato.setdefault(k, {})[y] = t
        if not val.get(k): val.pop(k, None)
    # aggiunte e ammortamento servono solo in coppia (altrimenti l'ammortamento letto e' parziale)
    if not (val.get("ctAdd") and val.get("ctAmm")):
        for k in ("ctAdd", "ctAmm"): val.pop(k, None); usato.pop(k, None)
    # reinvestimento netto in contenuti (ctNet): aggiunte - ammortamento, oppure la riga netta del rendiconto (positivo = investimento)
    net, nu = {}, {}
    for y in sorted(val.get("ctAdd", {})):
        if y in val.get("ctAmm", {}): net[y] = round(val["ctAdd"][y] - val["ctAmm"][y], 1); nu[y] = "aggiunte - ammortamento"
    for y, v in val.get("ctNetCF", {}).items():
        if y not in net: net[y] = v; nu[y] = "riga netta del rendiconto (%s)" % usato["ctNetCF"][y]
    if net: val["ctNet"] = net; usato["ctNet"] = nu
    return val, usato

def contenuti_da_companyfacts(cfs):
    """Stessa lettura dei contenuti, ma dai companyfacts di TUTTE le tassonomie (anche quelle dell'azienda, es. nflx, dis): storia completa.
    {prefisso:tag: {anno: USD}}; flussi di circa 12 mesi e saldi, ultimo deposito 10-K di ogni anno."""
    out = {}
    for cf in cfs:
        for pref, tags in cf.get("facts", {}).items():
            if pref in ("dei", "srt", "ecd", "ffd"): continue
            for tg, o in tags.items():
                if not RE_CT.search(tg): continue
                flusso = False
                if re.search(r"Impairment|Tax|Percent|Ratio|Useful|Weighted|Number|Shares|Revenue|Expense", tg, re.I) and not re.search(r"Amortiz", tg, re.I): continue
                best = {}
                for x in o.get("units", {}).get("USD", []):
                    if x.get("form") != "10-K" or x.get("fp") != "FY": continue
                    if "start" in x:
                        d = (datetime.date.fromisoformat(x["end"]) - datetime.date.fromisoformat(x["start"])).days
                        if not 340 <= d <= 380: continue
                        flusso = True
                    y = x["end"][:4]
                    if y not in best or x["filed"] > best[y]["filed"]: best[y] = x
                if flusso and not RE_CT_FLUSSO.search(tg): continue
                if best: out.setdefault(pref + ":" + tg, {}).update({int(y): v["val"] for y, v in best.items()})
    return out


_STOP = {"inc", "corp", "corporation", "co", "company", "ltd", "plc", "the", "de", "llc", "holdings", "group", "and", "of", "new", "lp", "sa", "nv", "ag"}
def _tokens(n):
    return [t for t in re.sub(r"[^a-z0-9 ]", " ", (n or "").lower()).split() if t not in _STOP]

def _anni_10k(sub):
    """anni (di deposito) dei 10-K di un CIK, dai depositi recenti e dai file storici"""
    ys = []
    def agg(f): ys.extend(int(d[:4]) for d, fm in zip(f.get("filingDate", []), f.get("form", [])) if fm in ("10-K", "10-K405", "10-KT"))
    agg(sub["filings"]["recent"])
    for fl in sub["filings"].get("files", []):
        try: agg(get("https://data.sec.gov/submissions/" + fl["name"]))
        except Exception: pass
    return sorted(set(ys))

def predecessori(cik, TK, ciks_noti, avvisi, anni_min=10):
    """CAMBIO DI CIK AUTOMATICO (societa' ricostituite, es. Disney 2019): se i 10-K del CIK attuale coprono meno di 'anni_min' anni cerca
    i CIK della stessa societa' prima del cambio, per nome (attuale e precedenti), con la ricerca di EDGAR, e li ACCETTA solo se:
    nome simile (almeno meta' delle parole in comune e stessa prima parola) E (stesso SIC oppure nome quasi uguale), hanno almeno 2 10-K,
    e la loro ultima uscita 10-K cade vicino all'inizio dei 10-K del CIK attuale (da 3 anni prima a 1 dopo).
    Se qualcosa non va non aggiunge nulla. Il file cik_alias.json resta valido e si somma."""
    try:
        sub = get("https://data.sec.gov/submissions/CIK%s.json" % cik)
        ys = _anni_10k(sub)
        if not ys or (max(ys) - min(ys) + 1) >= anni_min: return []
        primo = min(ys)
        nomi = [sub.get("name", "")] + [f.get("name", "") for f in sub.get("formerNames", [])]
        quer = [" ".join(_tokens(n)[:2]) for n in nomi if _tokens(n)]
        cand = {}
        for q in dict.fromkeys(quer):
            try: j = get("https://efts.sec.gov/LATEST/search-index?keysTyped=" + urllib.parse.quote(q))
            except Exception as e: print("  predecessori: ricerca '%s' non riuscita (%s)" % (q, e)); continue
            for h in (j.get("hits", {}) or {}).get("hits", []):
                src = h.get("_source", {}) or {}
                for c in [h.get("_id")] + list(src.get("ciks", []) or []) + [src.get("cik")]:
                    c = re.sub(r"\D", "", str(c or ""))
                    if c and len(c) <= 10 and int(c) > 0: cand["%010d" % int(c)] = 1
        tms = [set(_tokens(n)) for n in nomi if _tokens(n)]
        trovati = []
        for c in cand:
            if c == cik or c in ciks_noti: continue
            try:
                sc = get("https://data.sec.gov/submissions/CIK%s.json" % c)
                tns = [set(_tokens(n)) for n in [sc.get("name", "")] + [f.get("name", "") for f in sc.get("formerNames", [])] if _tokens(n)]
                if not tns or not tms: continue
                simil = max(len(a & b) / float(len(b)) for a in tns for b in tms)   # parole in comune tra tutti i nomi (attuali e precedenti)
                sic_ok = bool(sc.get("sic")) and str(sc.get("sic")) == str(sub.get("sic"))
                ysc = _anni_10k(sc)
                if len(ysc) < 2: continue
                vicino = (primo - 3) <= max(ysc) <= (primo + 1)
                if simil >= 0.5 and (sic_ok or simil >= 0.8) and vicino:
                    trovati.append(c); avvisi.append("CAMBIO CIK: trovato in automatico il predecessore %s (%s), 10-K %d-%d: da verificare" % (c, sc.get("name"), min(ysc), max(ysc)))
            except Exception as e: print("  predecessori: %s non letto (%s)" % (c, e))
        return trovati
    except Exception as e:
        print("  predecessori: ricerca non riuscita (%s)" % e); return []

MP = None
def ttm_da_fatti(gaap, storico, fy_end):
    """TTM dai 10-Q (stessi companyfacts, nessun download in piu'): per le voci di conto economico e rendiconto dell'ultimo 10-K
    TTM = ultimo esercizio + periodo dell'anno in corso (da inizio anno) - stesso periodo dell'anno prima; il bilancio e' quello dell'ultimo trimestre.
    Ritorna None se non c'e' un 10-Q piu' recente del 10-K. Valori in dollari, stessi nomi-tag di storico."""
    if not storico: return None
    ly = max(storico); last = storico[ly]
    D = datetime.date.fromisoformat
    GLo = {k.lower(): k for k in gaap}
    # trimestre piu' recente: la data di fine piu' recente tra i fatti da 10-Q successivi all'esercizio
    fine = None
    for blk in ("i", "c", "b"):
        for tg in last.get(blk, {}):
            o = gaap.get(GLo.get(tg))
            if not o: continue
            for x in o["units"].get("USD", []):
                if x.get("form") == "10-Q" and x["end"] > fy_end and (fine is None or x["end"] > fine): fine = x["end"]
    if not fine: return None
    mesi = round((D(fine) - D(fy_end)).days / 30.4)
    if not 1 <= mesi <= 11: return None
    def fatti(tg):
        o = gaap.get(GLo.get(tg))
        return o["units"].get("USD", []) if o else []
    out = {"i": {}, "c": {}, "b": {}}
    for blk in ("i", "c"):
        for tg in last.get(blk, {}):
            fl = fatti(tg)
            if not fl: continue
            def per(end_lo, end_hi, d_lo, d_hi, forms):
                best = None
                for x in fl:
                    if "start" not in x or x.get("form") not in forms: continue
                    if not end_lo <= x["end"] <= end_hi: continue
                    d = (D(x["end"]) - D(x["start"])).days
                    if d_lo <= d <= d_hi and (best is None or x["filed"] > best["filed"]): best = x
                return best
            cur = per(fine, fine, 60, 290, ("10-Q", "10-K"))
            if not cur: continue
            d = (D(cur["end"]) - D(cur["start"])).days
            e0 = D(fine); e1 = D("%04d-%02d-%02d" % (e0.year - 1, e0.month, min(e0.day, 28)))
            pri = per((e1 - datetime.timedelta(days=12)).isoformat(), (e1 + datetime.timedelta(days=12)).isoformat(), d - 12, d + 12, ("10-Q", "10-K"))
            fy = per(fy_end, fy_end, 350, 380, ("10-K",))
            if not pri or not fy: continue
            out[blk][tg] = fy["val"] + cur["val"] - pri["val"]
    for tg in last.get("b", {}):
        best = None
        for x in fatti(tg):
            if "start" in x or x["end"] != fine: continue
            if best is None or x["filed"] > best["filed"]: best = x
        if best: out["b"][tg] = best["val"]
    if not out["i"] and not out["c"]: return None
    out["fine"] = fine; out["mesi_da_fine_esercizio"] = mesi; out["fine_esercizio"] = fy_end; out["anno_base"] = ly
    out["voci_lette"] = {k: len(v) for k, v in out.items() if isinstance(v, dict)}
    out["voci_nel_10k"] = {k: len(last.get(k, {})) for k in ("i", "c", "b")}
    return out


def trimestri_da_fatti(gaap, storico, n=8):
    """Ultimi n trimestri dai 10-Q (stessi companyfacts, nessun download in piu'), con le voci (tag) degli ultimi due 10-K.
    Valori come depositati la prima volta (10-Q/10-K originali). Conto economico e rendiconto: fatto di 3 mesi se c'e',
    altrimenti progressivo da inizio esercizio meno il progressivo precedente (il 4o trimestre = esercizio meno 9 mesi).
    Bilancio: valore a fine trimestre. Un trimestre con un buco prima (75-125 giorni tra due fine trimestre) non si stima.
    Le date di fine trimestre vengono solo dai periodi di conto economico e rendiconto (le date del bilancio possono essere
    altre, es. un test di impairment al 1 luglio). Valori in dollari, stessi nomi-tag di storico."""
    if not storico: return []
    D = datetime.date.fromisoformat
    GLo = {k.lower(): k for k in gaap}
    last = {"i": {}, "c": {}, "b": {}}
    for y in sorted(storico)[-2:]:
        for blk in last: last[blk].update(storico[y].get(blk) or {})
    def fatti(tg):
        o = gaap.get(GLo.get(tg)); return o["units"].get("USD", []) if o else []
    fini = set()
    for blk in ("i", "c"):
        for tg in last[blk]:
            for x in fatti(tg):
                if x.get("form") not in ("10-Q", "10-K") or "start" not in x: continue
                d = (D(x["end"]) - D(x["start"])).days
                if 75 <= d <= 125 or 340 <= d <= 380: fini.add(x["end"])
    ord_ = sorted(fini, reverse=True); catena = ord_[:1]
    while ord_ and len(catena) < n + 1:
        cand = [d for d in ord_ if 75 <= (D(catena[-1]) - D(d)).days <= 125]
        if not cand: break
        catena.append(min(cand, key=lambda d: abs((D(catena[-1]) - D(d)).days - 91)))
    fini = sorted(catena)
    def orig(c): return min(c, key=lambda x: x["filed"]) if c else None
    out = []
    for k in range(1, len(fini)):
        e, e0 = fini[k], fini[k - 1]
        if not 75 <= (D(e) - D(e0)).days <= 125: continue
        q = {"fine": e, "i": {}, "c": {}, "b": {}}
        for blk in ("i", "c"):
            for tg in last[blk]:
                fl = [x for x in fatti(tg) if "start" in x and x.get("form") in ("10-Q", "10-K")]
                v3 = orig([x for x in fl if x["end"] == e and 75 <= (D(e) - D(x["start"])).days <= 125])
                if v3: q[blk][tg] = v3["val"]; continue
                for x in sorted([x for x in fl if x["end"] == e and (D(e) - D(x["start"])).days > 125], key=lambda x: x["filed"]):
                    p = orig([y for y in fl if y["start"] == x["start"] and y["end"] == e0])
                    if p: q[blk][tg] = x["val"] - p["val"]; break
        for tg in last["b"]:
            v = orig([x for x in fatti(tg) if "start" not in x and x["end"] == e and x.get("form") in ("10-Q", "10-K")])
            if v: q["b"][tg] = v["val"]
        if q["i"] or q["c"]: out.append(q)
    return out[-n:]


# ---------- PROSPETTI DAI FILE XBRL (10-K senza iXBRL, depositati prima del 2019 circa) ----------
# Stesso risultato di prospetti_da_ixbrl. Quali voci stanno in quale prospetto lo dice il file di presentazione (_pre.xml) dello stesso 10-K:
# nessuna regola per azienda. Provato sulle 16 aziende campione: sui 10-K che hanno anche l'iXBRL i valori coincidono (piano/PROVA_10K_ORIGINALI.md).
def tipo_ce(n):
    """Conto economico (stessa regola per i due lettori): un utile netto (anche "disponibile agli azionisti") e un utile per azione
    (anche "da attivita' in continuita'", es. NKE 2012-2015; ORCL fino al 2011)."""
    if any(t.startswith("netincomeloss") or t == "profitloss" for t in n) and any(t.startswith("earningspershare") or re.search(r"income.*per(basic|diluted)?share", t) for t in n): return "i"
    return None

def _contesti(inst):
    ctx = {}
    for m in re.finditer(r'<(?:\w+:)?context\b[^>]*\bid="([^"]+)"[^>]*>(.*?)</(?:\w+:)?context>', inst, re.S):
        body = m.group(2)
        if "explicitMember" in body or "typedMember" in body: continue
        a = re.search(r"<(?:\w+:)?startDate>([^<]+)<", body); b = re.search(r"<(?:\w+:)?endDate>([^<]+)<", body); ist = re.search(r"<(?:\w+:)?instant>([^<]+)<", body)
        try:
            if ist: ctx[m.group(1)] = ("b", datetime.date.fromisoformat(ist.group(1).strip()[:10]), None)
            elif a and b:
                d0 = datetime.date.fromisoformat(a.group(1).strip()[:10]); d1 = datetime.date.fromisoformat(b.group(1).strip()[:10])
                if 340 <= (d1 - d0).days <= 380: ctx[m.group(1)] = ("d", d1, d0)
        except ValueError: continue
    return ctx

def _fatti(inst, ctx):
    """{tag: [(contesto, valore)]} per i fatti numerici con contesto senza dimensioni."""
    out = {}
    for m in re.finditer(r'<([\w-]+):(\w+)\b([^>]*?\bcontextRef="([^"]+)"[^>]*)>([^<]*)</\1:\2>', inst):
        pref, tag, attrs, cr, txt = m.groups()
        if cr not in ctx or "unitRef" not in attrs or 'xsi:nil="true"' in attrs: continue
        try: v = float(txt.strip())
        except ValueError: continue
        out.setdefault(tag.lower(), []).append((cr, v))
    return out

def _ruoli_prospetti(summary):
    """Ruoli (URI) dei report della categoria 'Statements' nel FilingSummary.xml, nell'ordine del filing."""
    reps = [r.group(1) for r in re.finditer(r"<Report\b[^>]*>(.*?)</Report>", summary, re.S)]
    nuovo = any("<MenuCategory>" in b for b in reps)   # i FilingSummary piu' vecchi (fino al 2014 circa) non hanno le categorie: i prospetti sono i primi report
    ruoli = []
    for i, b in enumerate(reps):
        cat = re.search(r"<MenuCategory>([^<]*)<", b); role = re.search(r"<Role>([^<]*)<", b); nome = re.search(r"<ShortName>([^<]*)<", b) or re.search(r"<LongName>([^<]*)<", b)
        if not role: continue
        if (cat and cat.group(1).strip().lower() == "statements") if nuovo else i < 12: ruoli.append((role.group(1).strip(), nome.group(1).strip() if nome else ""))
    return ruoli

def _tipo_nome(nome):
    """Tipo di un report 'Parenthetical' dal suo nome (le voci tra parentesi del prospetto, es. fondo ammortamento, azioni emesse)."""
    n = nome.lower()
    if "parenthetical" not in n: return None
    if "balance" in n or "financial position" in n or "financial condition" in n: return "b"
    if "cash flow" in n: return "c"
    if "comprehensive" in n: return None
    if "income" in n or "operations" in n or "earnings" in n: return "i"
    return None

def _voci_ruolo(pre, role):
    """Tag del ruolo nell'ordine di presentazione (visita in profondita', figli ordinati per 'order')."""
    m = re.search(r'<(?:\w+:)?presentationLink\b[^>]*xlink:role="%s"[^>]*>(.*?)</(?:\w+:)?presentationLink>' % re.escape(role), pre, re.S)
    if not m: return []
    body = m.group(1)
    loc = {}
    for l in re.finditer(r'<(?:\w+:)?loc\b([^>]*)/?>', body):
        a = l.group(1); lab = re.search(r'xlink:label="([^"]+)"', a); href = re.search(r'xlink:href="[^"#]*#([^"]+)"', a)
        if lab and href: loc[lab.group(1)] = re.sub(r"^[A-Za-z0-9-]+_", "", href.group(1)).lower()
    figli, padri = {}, set()
    for a in re.finditer(r'<(?:\w+:)?presentationArc\b([^>]*)/?>', body):
        s = a.group(1); fr = re.search(r'xlink:from="([^"]+)"', s); to = re.search(r'xlink:to="([^"]+)"', s); od = re.search(r'\border="([^"]+)"', s)
        if not fr or not to: continue
        figli.setdefault(fr.group(1), []).append((float(od.group(1)) if od else 0.0, to.group(1))); padri.add(to.group(1))
    radici = [k for k in loc if k not in padri]
    seq, visti = [], set()
    def visita(k):
        if k in visti: return
        visti.add(k)
        if k in loc and loc[k] not in seq: seq.append(loc[k])
        for _, f in sorted(figli.get(k, [])): visita(f)
    for r in radici: visita(r)
    return seq

def _tipo_xbrl(n):
    if "assets" in n and any(t.startswith("liabilitiesand") for t in n): return "b"
    if any(t.startswith("netcashprovidedbyusedinoperatingactivities") for t in n): return "c"
    return tipo_ce(n)

def prospetti_da_xbrl(inst, pre, summary):
    ctx = _contesti(inst); fatti = _fatti(inst, ctx)
    fy = re.search(r"<dei:DocumentFiscalYearFocus\b[^>]*>\s*(\d{4})\s*<", inst)
    fy0 = int(fy.group(1)) if fy else None
    sel, par = {}, {}
    for role, nome in _ruoli_prospetti(summary):
        tutte = _voci_ruolo(pre, role); voci = [t for t in tutte if t in fatti]
        kp = _tipo_nome(nome)
        if kp: par.setdefault(kp, []).extend(voci); continue
        # il tipo si riconosce dalle voci del prospetto anche senza valore consolidato (es. utile per azione solo per classe di azioni)
        k = _tipo_xbrl(set(tutte))
        # come per l'iXBRL: tra piu' report dello stesso tipo vale quello con piu' voci (il prospetto vero, non il riepilogo)
        if k and len(voci) >= 8 and (k not in sel or len(voci) > len(sel[k])): sel[k] = voci
    # nell'iXBRL le voci tra parentesi stanno nella tabella del prospetto; qui sono in un report a parte: si aggiungono in coda
    for k, voci in par.items():
        if k in sel: sel[k] = sel[k] + [t for t in voci if t not in sel[k]]
    if fy0 is None:
        ee = [v[1] for v in ctx.values() if v[0] == "b"]; fy0 = max(ee).year if ee else None
    per = {}
    for k, voci in sel.items():
        kind = "b" if k == "b" else "d"
        ends = sorted(set(ctx[c][1] for t in voci for c, _ in fatti[t] if ctx[c][0] == kind), reverse=True)
        ends = ends[:2] if k == "b" else ends[:3]
        for t in voci:
            for c, v in fatti[t]:
                e = ctx[c][1]
                if ctx[c][0] != kind or e not in ends: continue
                per.setdefault((k, e), {}).setdefault(t, v)
    if not per or fy0 is None: return {}
    e0 = max(e for (_, e) in per)
    out = {}
    for (k, e), d in per.items():
        y = fy0 - round((e0 - e).days / 365.25)
        if abs((e0 - e).days - round((e0 - e).days / 365.25) * 365.25) > 20: continue
        o = out.setdefault(y, {"date": str(e)})
        o[k] = {t: round(v, 0) for t, v in d.items()}
        if k == "c" or "date" not in o: o["date"] = str(e)
    return out

def xbrl_del_10k(cik, acc):
    """I tre file XBRL del 10-K (dati, presentazione, riepilogo) o None se il deposito non li ha (prima del 2009)."""
    base = "https://www.sec.gov/Archives/edgar/data/%d/%s/" % (int(cik), acc.replace("-", ""))
    nomi = [x["name"] for x in get(base + "index.json")["directory"]["item"]]
    pre = [n for n in nomi if n.endswith("_pre.xml")]
    inst = [n for n in nomi if n.endswith(".xml") and not n.startswith("R") and not any(n.endswith(s) for s in ("_pre.xml", "_cal.xml", "_def.xml", "_lab.xml")) and n not in ("FilingSummary.xml", "defnref.xml")]
    if not pre or not inst or "FilingSummary.xml" not in nomi: return None
    inst = sorted(inst, key=lambda n: (not n.endswith("_htm.xml"), len(n)))[0]
    return get(base + inst, True), get(base + pre[0], True), get(base + "FilingSummary.xml", True)


def main(TK):
    global MP
    t0 = time.time()
    ENDS.clear()
    if MP is None: MP = get("https://www.sec.gov/files/company_tickers.json")
    mp = MP
    cik = next(("%010d" % v["cik_str"] for v in mp.values() if v["ticker"].upper() == TK), None)
    if not cik: raise RuntimeError("Ticker non trovato: " + TK)
    ciks = [cik] + [c for c in carica_alias().get(TK, []) if c != cik]
    avv0 = []
    if os.environ.get("PREDECESSORI", "1") != "0":
        ciks += [c for c in predecessori(cik, TK, ciks, avv0) if c not in ciks]
    cfs = []
    for c in ciks:
        try: cfs.append(get("https://data.sec.gov/api/xbrl/companyfacts/CIK%s.json" % c))
        except Exception as e: print("  %s: companyfacts non disponibile (%s)" % (c, e))
    gaap = unisci(cfs)
    GL = {k.lower(): k for k in gaap}
    res = {"ticker": TK, "cik": cik, "cik_usati": ciks, "concetti": {}, "tag_usato": {}, "custom": {}, "avvisi": list(avv0), "candidati": {}}
    righe, sez = [], ""
    for c in CAT:
        if len(c) == 2: righe.append(("§", c[1])); continue
        k, desc, tags = c
        val, usato = {}, {}
        for tg in tags:
            real = GL.get(tg.lower())
            if real:
                for y, v in annuali(gaap[real]).items():
                    if y not in val: val[y] = round(v / 1e6, 1); usato[y] = tg
        res["concetti"][k] = val; res["tag_usato"][k] = usato
        righe.append((desc, val))
        if val and max(val) >= 2022 and max(val) < 2025 and min(val) <= 2022:
            res["avvisi"].append("%s: ultimo anno %d (mancano anni recenti)" % (desc, max(val)))
        if k in ("dCur", "dNon", "dTot", "dBrev", "opLiab", "finLiab", "eqMeth", "ltInv", "afsDeb", "eqPriv") and (not val or max(val) < 2025):
            c = candidati(gaap, k, ALLTAGS)
            if c: res["candidati"][k] = c
    res["fine_anno"] = {y: max(e, key=e.get) for y, e in ENDS.items()}
    # riserva: molte aziende (es. AMD per Xilinx) riportano le azioni date per un'acquisizione solo nella voce non monetaria del rendiconto.
    # Si usa solo dove manca il dato specifico e solo per importi grandi (>= 250 mln), per non contare piccole emissioni di azioni.
    ac, sn = res["concetti"].setdefault("acqStock", {}), res["concetti"].get("stkNC", {})
    for y, v in sn.items():
        if y not in ac and v >= 250:
            ac[y] = v; res["tag_usato"].setdefault("acqStock", {})[y] = "StockIssued1 (riserva, >=250 mln)"
            res["avvisi"].append("%d: acquisizione pagata in azioni letta dalla voce non monetaria del rendiconto (StockIssued1): %d mln, da verificare nella nota Acquisizioni" % (y, v))
    deriva(res)
    righe.append(("§", "DERIVATI (regole generali)"))
    righe.append(("Debito totale = quota corrente + non corrente (se manca il totale)", res["derivati"]["dTotCalc"]))
    righe.append(("Debiti a breve = debito corrente totale - quota corrente LT", res["derivati"]["dBrevDer"]))
    # tag propri: ultimi 10-K in iXBRL
    ks = []
    for c in ciks:
        try:
            full = get("https://data.sec.gov/submissions/CIK%s.json" % c)
            if "sic" not in res and full.get("sic"):
                res["sic"] = full.get("sic"); res["sic_descrizione"] = full.get("sicDescription"); res["chiusura_esercizio"] = full.get("fiscalYearEnd"); res["nome"] = full.get("name")
            sub = full["filings"]["recent"]
            ks += [(sub["filingDate"][i], sub["accessionNumber"][i], sub["primaryDocument"][i], c) for i, f in enumerate(sub["form"]) if f == "10-K"]
            # 'recent' contiene solo gli ultimi depositi (per chi ne fa molti, es. moduli 4 di Netflix, copre 2-3 anni): se i 10-K sono meno di 10 si leggono i file storici
            for fl in full["filings"].get("files", []):
                if sum(1 for k in ks if k[3] == c) >= NK10: break
                try:
                    h = get("https://data.sec.gov/submissions/" + fl["name"])
                    ks += [(h["filingDate"][i], h["accessionNumber"][i], h["primaryDocument"][i], c) for i, f in enumerate(h["form"]) if f == "10-K"]
                except Exception as e: print("  %s: file storico dei depositi non letto (%s)" % (fl.get("name"), e))
        except Exception as e: print("  %s: elenco depositi non disponibile (%s)" % (c, e))
    ks = [k for k in sorted(ks, reverse=True) if k[0] >= DAL_10K][:NK10]
    acqx, dbgx = {}, []
    storico, stor_src = {}, {}
    fonti = {}
    versioni = {}   # per ogni anno: i prospetti letti in ogni 10-K che lo contiene (serve a segnalare le riesposizioni)
    ctraw = {}
    try:
        for tag, byy in contenuti_da_companyfacts(cfs).items(): ctraw.setdefault(tag, {}).update(byy)
    except Exception as e: print("  contenuti da companyfacts: non letti (%s)" % e)
    for d, acc, doc, cc in ks:
        try: html = get("https://www.sec.gov/Archives/edgar/data/%d/%s/%s" % (int(cc), acc.replace("-", ""), doc), True)
        except Exception as e: print("10-K %s non scaricato: %s" % (d, e)); continue
        try:
            pr = prospetti_da_ixbrl(html)
            if not pr and "ix:nonfraction" not in html.lower():   # 10-K senza iXBRL: i prospetti dai file XBRL dello stesso deposito
                try:
                    fx = xbrl_del_10k(cc, acc)
                    pr = prospetti_da_xbrl(*fx) if fx else {}
                except Exception as e: print("  prospetti XBRL del 10-K %s: non letti (%s)" % (d, e)); pr = {}
            for y, o in pr.items():
                versioni.setdefault(y, []).append((d, y == max(pr), o))
                # ogni anno si prende dal SUO 10-K (come "as reported"). I 10-K arrivano dal piu' recente: un anno preso da un 10-K successivo e' un dato RIESPOSTO (es. MSFT 2025: D&A 29.433 nel 10-K 2026 contro 34.153 nel suo 10-K),
                # quindi il 10-K proprio (anno piu' recente del documento) SOSTITUISCE il dato gia' preso; i 10-K successivi riempiono solo cio' che manca.
                propio = (y == max(pr))
                # fonti[(anno, prospetto)] = (data del 10-K, True se e' il 10-K proprio). Un prospetto non si mescola mai tra 10-K diversi: arriva TUTTO da un solo 10-K.
                if propio:
                    nuovo = {"date": o.get("date")}
                    for k in ("i", "b", "c"):
                        if k in o: nuovo[k] = o[k]; fonti[(y, k)] = (d, True)
                        elif k in storico.get(y, {}): nuovo[k] = storico[y][k]   # resta quello preso da un 10-K successivo (segnalato come riesposto in fonti_storico)
                    storico[y] = nuovo; stor_src[y] = d
                elif y not in storico:
                    storico[y] = o; stor_src[y] = d
                    for k in ("i", "b", "c"):
                        if k in o: fonti[(y, k)] = (d, False)
                else:
                    for k in ("i", "b", "c"):
                        if k in o and k not in storico[y]: storico[y][k] = o[k]; fonti[(y, k)] = (d, False)
        except Exception as e: print("  prospetti dal 10-K: non letti (%s)" % e)
        try:
            for y, v in acq_azioni_da_ixbrl(html, dbgx).items(): acqx.setdefault(y, v)
        except Exception as e: print("  acquisizioni in azioni dal 10-K: non lette (%s)" % e)
        try:
            for tag, byy in contenuti_da_ixbrl(html).items():
                t = ctraw.setdefault(tag, {})
                for y, v in byy.items(): t.setdefault(y, v)
        except Exception as e: print("  contenuti dal 10-K: non letti (%s)" % e)
        for tag, byy in custom_da_ixbrl(html).items():
            t = res["custom"].setdefault(tag, {})
            for y, v in byy.items():
                if y not in t: t[y] = round(v / 1e6, 1)
    # riserva 2: azioni date per acquisizioni lette dal prospetto del patrimonio netto del 10-K (dove la SEC non ha il valore senza colonna)
    res["debug_acq_ixbrl"] = dbgx
    res["fonti_storico"] = {"%s%s" % (y, k): ("10-K proprio del %s" % dd_ if p_ else "10-K SUCCESSIVO del %s (dato riesposto, il proprio non letto)" % dd_) for (y, k), (dd_, p_) in sorted(fonti.items())}
    for (y, k), (dd_, p_) in fonti.items():
        if not p_ and str(y) in {str(x) for x in storico}: res["avvisi"].append("%s %s: prospetto preso dal 10-K successivo (riesposto) perche' il 10-K proprio non e' stato letto" % (y, {"i": "conto economico", "b": "stato patrimoniale", "c": "rendiconto"}[k]))
    # riesposizioni: stesso dato di un anno riportato diversamente in un 10-K successivo. Il calcolo usa sempre il dato del 10-K proprio; qui si segnalano solo i salti oltre soglia.
    rie = []
    for y, vs in versioni.items():
        own = [o for dd_, p_, o in vs if p_]
        if not own: continue
        own = own[0]; tot_att = (own.get("b") or {}).get("assets") or (own.get("i") or {}).get("revenues") or 0
        soglia = max(5e7, 0.005 * abs(tot_att))
        gia = set()
        for dd_, p_, o in sorted(vs, key=lambda v: v[0]):
            if p_: continue
            for k in ("i", "b", "c"):
                for t, v0 in (own.get(k) or {}).items():
                    v1 = (o.get(k) or {}).get(t)
                    if v1 is None or (k, t) in gia: continue
                    if abs(v1 - v0) >= soglia and abs(v1 - v0) >= 0.02 * abs(v0):
                        gia.add((k, t)); rie.append({"anno": y, "prospetto": k, "voce": t, "originale": round(v0 / 1e6, 1), "riesposto": round(v1 / 1e6, 1), "nel_10k_del": dd_})
    rie.sort(key=lambda r: -abs(r["riesposto"] - r["originale"]))
    res["riesposizioni"] = rie[:60]
    if rie: res["avvisi"].append("Riesposizioni oltre soglia (>=2%% e >=0,5%% del totale attivo): %d voci in %d anni; il calcolo usa il dato del 10-K proprio (vedi riesposizioni)" % (len(rie), len({r["anno"] for r in rie})))
    # prospetti as-reported dal 10-K (conto economico, stato patrimoniale, rendiconto) dal 2016: servono a completare gli anni che FMP non ha
    ann_min = max(storico) - 11 if storico else 0
    res["storico"] = {str(y): o for y, o in sorted(storico.items(), reverse=True) if y > ann_min}
    try:
        _fy = max(res["fine_anno"].values()) if storico and res.get("fine_anno") else None   # ultimo esercizio chiuso (vale anche per esercizi a gennaio, etichettati con l'anno prima)
        _t = ttm_da_fatti(gaap, storico, _fy) if _fy else None
        if _t: res["ttm"] = _t
        else: res["avvisi"].append("TTM: nessun 10-Q piu' recente del 10-K")
    except Exception as e: print("  TTM dai 10-Q: non calcolato (%s)" % e)
    try:
        _q = trimestri_da_fatti(gaap, storico)
        if _q: res["trimestri"] = _q
    except Exception as e: print("  trimestri dai 10-Q: non calcolati (%s)" % e)
    res["avvisi"].append("Prospetti 10-K letti per gli anni: %s" % ", ".join(str(y) for y in sorted(storico))) if storico else None
    # contenuti capitalizzati (film, serie): aggiunte, ammortamento, passivita'. Il motore usa aggiunte - ammortamento come reinvestimento.
    try:
        cv, cu = contenuti_mappa(ctraw)
        for k, v in cv.items(): res["concetti"][k] = v; res["tag_usato"][k] = cu[k]
        res["contenuti_letti"] = {t: {str(y): round(x / 1e6, 1) for y, x in b.items()} for t, b in sorted(ctraw.items())}
        if cv.get("ctNet"):
            res["avvisi"].append("Contenuti capitalizzati letti: reinvestimento netto in contenuti (ctNet) dal %d al %d; se non e' una grande media/tv controllare che sia davvero un investimento" % (min(cv["ctNet"]), max(cv["ctNet"])))
        elif ctraw:
            res["avvisi"].append("Righe sui contenuti trovate ma non riconosciute (vedi contenuti_letti): controllare i nomi")
    except Exception as e: print("  contenuti: non mappati (%s)" % e)
    ac = res["concetti"].setdefault("acqStock", {})
    for y, v in sorted(acqx.items()):
        if y not in ac and v >= 250:
            ac[y] = v; res["tag_usato"].setdefault("acqStock", {})[y] = "StockIssuedDuringPeriodValueAcquisitions (prospetto patrimonio netto 10-K, >=250 mln)"
            res["avvisi"].append("%d: acquisizione pagata in azioni letta dal prospetto del patrimonio netto del 10-K: %d mln, da verificare nella nota Acquisizioni" % (y, v))
    try: sic = int(res.get("sic") or 0)
    except ValueError: sic = 0
    res["ambito"] = "ok"
    if 6000 <= sic <= 6799:
        res["ambito"] = "finanziario/immobiliare: le regole su debito e capitale non valgono"
        res["avvisi"].append("FUORI PORTATA (SIC %s %s)" % (sic, res.get("sic_descrizione")))
    if not gaap:
        res["ambito"] = "senza dati us-gaap: probabile emittente estero (20-F)"
        res["avvisi"].append("FUORI PORTATA: nessun dato us-gaap (probabile 20-F)")
    if not any(res["concetti"].values()): res["avvisi"].append("NESSUN DATO: possibile cambio di CIK (aggiungere l'alias in cik_alias.json)")
    json.dump(res, open(os.path.join(OUT, "sec_%s.json" % TK), "w"), indent=1, ensure_ascii=False)
    out = ["%s (CIK %s) - valori in milioni di dollari" % (TK, cik), "%-62s" % "concetto" + " ".join("%8d" % y for y in ANNI)]
    for desc, val in righe:
        if desc == "§": out.append("\n--- " + val + " ---"); continue
        out.append("%-62s" % desc[:62] + " ".join(("%8s" % format(round(val[y]), ",")) if y in val else "%8s" % "." for y in ANNI))
    out.append("\n--- TAG PROPRI DELL'AZIENDA (estensioni, dai 10-K in iXBRL) ---")
    for tag, byy in sorted(res["custom"].items()):
        out.append("%-62s" % tag[:62] + " ".join(("%8s" % format(round(byy[y]), ",")) if y in byy else "%8s" % "." for y in ANNI))
    if res["avvisi"]:
        out.append("\n--- AVVISI ---"); out += res["avvisi"]
    if res["candidati"]:
        out.append("\n--- TAG CANDIDATI (non in catalogo, con valori 2023+) ---")
        for k, lst in res["candidati"].items():
            for c in lst: out.append("%s: %s %s" % (k, c["tag"], c["valori"]))
    out.append("\nTempo: %d s. File scritto: sec_%s.json" % (time.time() - t0, TK))
    txt = "\n".join(out); print(txt); main.ultimo = res; open(os.path.join(OUT, "sec_%s_tabella.txt" % TK), "w", encoding="utf-8").write(txt)

if __name__ == "__main__":
    ko, cop = [], []
    for t in TICKERS:
        try:
            main(t); r = main.ultimo; print("OK", t)
            c = r["concetti"]; Y = datetime.date.today().year - 1
            ha = lambda *ks: "si" if any(any(y >= Y for y in c.get(k, {})) for k in ks) else "NO"
            cop.append("%-7s %-10s debito:%-3s leasing:%-3s invest:%-3s avvisi:%d  %s" % (t, "SIC " + str(r.get("sic", "?")), ha("dTot", "dNon", "dCur"), ha("opLiab", "opNon", "finLiab", "finNon"), ha("eqPriv", "eqMeth", "afsDeb", "mktNon", "ltInv"), len(r["avvisi"]), "" if r["ambito"] == "ok" else "[" + r["ambito"][:40] + "]"))
        except Exception as e:
            ko.append(t); print("ERRORE", t, e); cop.append("%-8s ERRORE: %s" % (t, str(e)[:80]))
    open(os.path.join(OUT, "_copertura.txt"), "w", encoding="utf-8").write("\n".join(cop) + "\n")
    print("Falliti:", ko or "nessuno")
    if len(ko) == len(TICKERS): sys.exit(1)
