"""Ricavi per linea di prodotto (o per segmento) dall'ultimo 10-K, letti dal file XBRL ufficiale del deposito.

Uso:  SEC_UA="Nome contatto@email" python3 binnacle/segmenti.py [TICKER ...]
Scrive data/segmenti.json. Non tocca estrattore_sec.py ne' i file sec_*.json (li legge soltanto per CIK e data di chiusura).

Regole (uguali per tutte le aziende, nessuna correzione caso per caso):
- si usano solo fatti XBRL dell'anno fiscale chiuso nel 10-K, durata di circa un anno;
- si prende un solo asse tra ProductOrServiceAxis (linee di prodotto) e StatementBusinessSegmentsAxis (segmenti):
  vince quello con piu' voci proprie dell'azienda (non le voci generiche del piano dei conti), poi con piu' voci;
- una voce che e' la somma di altre voci dello stesso asse si toglie;
- un asse in cui una voce sola vale oltre il 97% del totale non si usa;
- se le linee di prodotto hanno almeno 3 voci proprie dell'azienda hanno la precedenza sui segmenti;
- le aree geografiche (StatementGeographicalAxis) si usano solo se prodotti e segmenti non danno nulla;
- l'asse vale solo se le sue voci positive sommano al totale dei ricavi entro il 3%: altrimenti niente grafico per linea.
"""
import json, os, re, sys, gzip, time, urllib.request
import xml.etree.ElementTree as ET
from datetime import date

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = os.environ.get("SEC_UA", "").strip() or "Binnacle research binnacle@example.com"
RICAVI = ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax",
          "SalesRevenueNet", "RegulatedAndUnregulatedOperatingRevenue"]
ASSI = ["ProductOrServiceAxis", "StatementBusinessSegmentsAxis", "StatementGeographicalAxis"]
NO_MEMBRI = re.compile(r"Elimination|Intersegment|Corporate|Reconcil|Consolidat|Adjust|Hedg|OtherNonSegment", re.I)


def get(url, testo=False):
    time.sleep(0.15)  # la SEC chiede al massimo 10 richieste al secondo
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=60) as r:
        b = r.read()
        if r.headers.get("Content-Encoding") == "gzip": b = gzip.decompress(b)
    return b.decode("utf-8", "replace") if testo else json.loads(b)


def loc(t): return t.split("}")[-1]


PAESI = {"US": "Stati Uniti", "CN": "Cina", "TW": "Taiwan", "SG": "Singapore", "JP": "Giappone", "GB": "Regno Unito", "DE": "Germania",
         "FR": "Francia", "CA": "Canada", "MX": "Messico", "IN": "India", "KR": "Corea del Sud", "IE": "Irlanda", "NL": "Paesi Bassi",
         "CH": "Svizzera", "BR": "Brasile", "AU": "Australia", "HK": "Hong Kong", "IT": "Italia", "ES": "Spagna"}


def pulisci(t):
    t = t.replace("\xa0", " ")
    t = re.sub(r"\s*\[Member\]|\s*\(Segment\)|\s+Operating Segment$|\s+Segment$|\s+Business Segment$", "", t)
    return re.sub(r"\s+", " ", t).strip()


def umano(m):
    if m.startswith("country:"): return PAESI.get(m[8:], m[8:])
    m = m.split(":")[-1].split("_")[-1]
    m = re.sub(r"Member$", "", m)
    return re.sub(r"(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", " ", m).strip()


def etichette(base, files):
    lab = next((f for f in files if f.endswith("_lab.xml")), None)
    if not lab: return {}
    try: x = ET.fromstring(get(base + lab, True))
    except Exception: return {}
    href, testi = {}, {}
    for e in x.iter():
        n = loc(e.tag)
        if n == "loc": href[e.get("{http://www.w3.org/1999/xlink}label")] = e.get("{http://www.w3.org/1999/xlink}href", "").split("#")[-1]
        elif n == "label":
            ruolo = e.get("{http://www.w3.org/1999/xlink}role", "")
            if ruolo.endswith("/terseLabel") or ruolo.endswith("/label"):
                testi.setdefault(e.get("{http://www.w3.org/1999/xlink}label"), {})["t" if ruolo.endswith("terseLabel") else "l"] = (e.text or "").strip()
    arc = {}
    for e in x.iter():
        if loc(e.tag) == "labelArc":
            a, b = e.get("{http://www.w3.org/1999/xlink}from"), e.get("{http://www.w3.org/1999/xlink}to")
            if a in href and b in testi: arc[href[a]] = testi[b].get("t") or testi[b].get("l")
    return arc


def segmenti(tk):
    f = os.path.join(R, "data", "sec_%s.json" % tk)
    if not os.path.exists(f): return None, "nessun file sec"
    d = json.load(open(f)); st = d.get("storico") or {}
    if not st: return None, "storico vuoto"
    y = max(st); fine = st[y].get("date")
    cik = int(str(d.get("cik") or "0"))
    sub = get("https://data.sec.gov/submissions/CIK%010d.json" % cik)["filings"]["recent"]
    ks = [(sub["filingDate"][i], sub["accessionNumber"][i], sub["primaryDocument"][i]) for i, fm in enumerate(sub["form"]) if fm == "10-K"]
    if not ks: return None, "nessun 10-K recente"
    _, acc, doc = sorted(ks, reverse=True)[0]
    base = "https://www.sec.gov/Archives/edgar/data/%d/%s/" % (cik, acc.replace("-", ""))
    files = [x["name"] for x in get(base + "index.json")["directory"]["item"]]
    ist = next((x for x in files if x.endswith("_htm.xml")), None)
    if not ist: return None, "istanza XBRL non trovata"
    x = ET.fromstring(get(base + ist, True))
    ctx = {}
    for c in x.iter():
        if loc(c.tag) != "context": continue
        per = {loc(p.tag): (p.text or "").strip() for p in c.iter() if loc(p.tag) in ("startDate", "endDate")}
        if "startDate" not in per: continue
        dims = [(e.get("dimension", "").split(":")[-1], (e.text or "").strip()) for e in c.iter() if loc(e.tag) == "explicitMember"]
        # dal 2024 i segmenti si dichiarano anche come "segmenti operativi" sull'asse delle riconciliazioni: quella dimensione non conta
        dims = [x for x in dims if not (x[0] == "ConsolidationItemsAxis" and x[1].endswith("OperatingSegmentsMember"))]
        if any(loc(e.tag) == "typedMember" for e in c.iter()): continue
        ctx[c.get("id")] = (per["startDate"], per["endDate"], dims)
    if fine is None:
        fine = max((v[1] for v in ctx.values()), default=None)
    best = {}
    for conc in RICAVI:
        tot, assi = None, {}
        for e in x:
            if loc(e.tag) != conc or e.get("contextRef") not in ctx or not (e.text or "").strip(): continue
            a, b, dims = ctx[e.get("contextRef")]
            if b != fine or not 330 <= (date.fromisoformat(b) - date.fromisoformat(a)).days <= 380: continue
            try: v = float(e.text) / 1e6
            except ValueError: continue
            if not dims: tot = v
            elif len(dims) == 1: assi.setdefault(dims[0][0], {})[dims[0][1]] = v
        if tot or assi: best[conc] = (tot, assi)
    if not best: return None, "ricavi totali non trovati"
    # il totale e' quello della prima voce dei ricavi presente; il dettaglio puo' stare in un'altra voce dei ricavi
    T = best[next(c for c in RICAVI if c in best and best[c][0])][0]
    best = {c: (T, v[1]) for c, v in best.items()}
    cand = []
    for i, asse in enumerate(ASSI):
        for conc, (tot, assi) in best.items():
            m = {k: v for k, v in assi.get(asse, {}).items() if v > 0 and not NO_MEMBRI.search(k)}
            if abs(sum(m.values()) - tot) > .03 * tot:
                # una voce che e' la somma di altre (es. "Products" accanto a iPhone, Mac, iPad): la si toglie
                via = [k for k in m if abs(sum(m.values()) - m[k] - tot) <= .03 * tot]
                if not via: continue
                m.pop(via[0])
            if len(m) < 2 or max(m.values()) > .97 * tot: continue  # una voce sola che e' quasi tutto: niente dettaglio
            proprie = sum(1 for k in m if not re.match(r"(us-gaap|srt|dei):", k))
            cand.append((i < 2, proprie, len(m), -i, asse, tot, m))
            break
    if not cand: return None, "nessun asse che somma al totale"
    prod = [c for c in cand if c[4] == ASSI[0] and c[1] >= 3]   # linee di prodotto vere (almeno 3 voci proprie): hanno la precedenza
    _, proprie, n, _, asse, tot, m = prod[0] if prod else max(cand, key=lambda c: c[:4])
    lab = etichette(base, files)
    voci = sorted(([pulisci(lab.get(k.replace(":", "_")) or umano(k)), round(v)] for k, v in m.items()), key=lambda z: -z[1])
    return {"a": int(y), "fine": fine, "asse": {"ProductOrServiceAxis": "prodotti", "StatementBusinessSegmentsAxis": "segmenti"}.get(asse, "aree"), "totale": round(tot),
            "voci": voci, "fonte": base + doc}, None
    return None, "nessun asse che somma al totale"


if __name__ == "__main__":
    tks = sys.argv[1:] or [l.split()[0] for l in open(os.path.join(R, "tickers.txt")) if l.strip() and not l.startswith("#")]
    out_f = os.path.join(R, "data", "segmenti.json")
    out = json.load(open(out_f)) if os.path.exists(out_f) else {}
    for tk in tks:
        try: s, perche = segmenti(tk)
        except Exception as e: s, perche = None, "errore: %s" % e
        if s: out[tk] = s; print(tk, s["asse"], len(s["voci"]), "voci")
        else: out.pop(tk, None); print(tk, "-", perche)
    json.dump(out, open(out_f, "w"), ensure_ascii=False, indent=1, sort_keys=True)
