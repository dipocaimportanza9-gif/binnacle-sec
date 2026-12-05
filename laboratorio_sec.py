#!/usr/bin/env python3
"""Laboratorio Binnacle: legge i 10-K di molte aziende (pagine R del rendiconto/bilancio/conto economico
direttamente dalla SEC, per ogni anno dal 2009), impara dove sta ogni voce e segnala le anomalie.
- regole/*.json  : regole GENERALI (decidono)
- impronte/*.json: impronta per azienda (sola lettura: serve a vedere cambi di schema negli anni)
- rapporti/      : rapporto.md (anomalie) e catalogo.json (voce -> sezione, frequenza)
Uso: SEC_UA="Nome email" python3 laboratorio_sec.py [TICKER ...]   (senza argomenti: lab_tickers.txt)
Variabili: LAB_N = quanti 10-K per azienda (default 10)."""
import os, re, sys, json, time, gzip, html, datetime, urllib.request, urllib.error
from collections import defaultdict, Counter

UA = os.environ.get("SEC_UA", "").strip()
if not UA: sys.exit('Imposta SEC_UA="Nome email"')
N = int(os.environ.get("LAB_N", "12"))   # 12 10-K: servono 11 anni di prospetti per avere 10 anni di motore (+ 1 anno iniziale)
HERE = os.path.dirname(os.path.abspath(__file__))
def P(*a): return os.path.join(HERE, *a)
REG_CAPEX = json.load(open(P("regole", "capex.json")))
REG_SEZ = json.load(open(P("regole", "sezioni.json")))
RE_ESCL = re.compile(REG_CAPEX["escludi_tag"])
RE_CAPEX_OK = re.compile(r"construction|nuclear|projects|rights|themepark|propertyplant|capitalexpend|productiveassets|software|intangible|plantandequipment|propertyandequipment|capitalizedcomputer|developmentofrealestate|realestate|constructioninprogress|utilityplant|oilandgas|explorationanddevelopment|vessels|aircraft|rentalequipment|equipment|capitalimprovements|additionstoproperty|property")
_last = [0.0]
import threading
_lock = threading.Lock()

def get(url, testo=True):
    for k in range(5):
        with _lock:
            dt = time.time() - _last[0]
            if dt < 0.13: time.sleep(0.13 - dt)
            _last[0] = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=60) as r:
                b = r.read()
                if r.headers.get("Content-Encoding") == "gzip": b = gzip.decompress(b)
            return b.decode("utf-8", "replace") if testo else b
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            time.sleep(2 * (k + 1))
        except Exception:
            time.sleep(2 * (k + 1))
    return None

def num(s):
    s = html.unescape(re.sub(r"<[^>]+>", "", s)).strip()
    m = re.search(r"\(?-?\$?\s*\(?([\d,]+(?:\.\d+)?)\)?", s)
    if not m or not re.search(r"\d", s): return None
    v = float(m.group(1).replace(",", ""))
    if "(" in s or s.lstrip("$ ").startswith("-"): v = -v
    return v

def parse_r(h):
    """-> (moltiplicatore, righe[(etichetta, tag|None, valore|None)])"""
    mult = 1.0
    head = h[:3000].lower()
    # unita' dei DOLLARI (non delle azioni): "$ in Thousands, shares in Millions" non deve leggersi come milioni
    mu = re.search(r"\$\s*in\s*(millions|thousands|billions)", head) or re.search(r"(?:usd|dollars?)[^<]{0,20}in\s*(millions|thousands|billions)", head)
    if mu: mult = {"millions": 1e6, "thousands": 1e3, "billions": 1e9}[mu.group(1)]
    elif "in millions" in head: mult = 1e6
    elif "in thousands" in head: mult = 1e3
    elif "in billions" in head: mult = 1e9
    brut = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S | re.I):
        tds = re.findall(r"<t[dh]([^>]*)>(.*?)</t[dh]>", tr, re.S | re.I)
        if not tds: continue
        lab = html.unescape(re.sub(r"<[^>]+>", "", tds[0][1])).strip()
        if not lab: continue
        m = re.search(r"defref_([A-Za-z0-9\-_.]+)", tds[0][1])
        cel = tds[1:]
        lead = next((i for i, (a_, c_) in enumerate(cel) if re.search(r'class="nu', a_)), None)
        brut.append((lab, m.group(1) if m else None, cel, lead))
    # quante celle non numeriche (colonna note/vuota) precedono i valori: la scelta piu' frequente fra le righe
    cont = {}
    for _, _, _, ld in brut:
        if ld is not None: cont[ld] = cont.get(ld, 0) + 1
    skip = max(cont, key=lambda k: (cont[k], -k)) if cont else 0
    righe = []
    for lab, tag, cel, ld in brut:
        val = None
        if len(cel) > skip and re.search(r'class="nu', cel[skip][0]): val = num(cel[skip][1])
        righe.append((lab, tag, None if val is None else val * mult))
    return mult, righe

def tagp(tag):
    """tag senza prefisso, minuscolo; custom=True se non us-gaap"""
    if not tag: return "", True
    p, _, r = tag.partition("_")
    return r.lower(), p.lower() not in ("us-gaap", "ifrs-full")

def sezione_rendiconto(righe):
    out, cur, chiuse, in_membro = [], None, set(), False
    rx = {k: re.compile(v) for k, v in REG_SEZ["rendiconto"].items()}
    tot = {k: re.compile(v) for k, v in REG_SEZ["totali_rendiconto"].items()}
    for lab, tag, v in righe:
        t, _ = tagp(tag)
        if v is None and re.search(r"\[member\]\s*$", lab.lower()):
            in_membro = True; cur = "membro"; out.append([cur, lab, tag, v]); continue
        if in_membro and v is None:
            l = lab.lower()
            if re.search(r"investing", l): cur = "investimenti_membri"
            elif re.search(r"financing|operating", l): cur = "altro_membri"
            out.append([cur, lab, tag, v]); continue
        if in_membro:
            out.append([cur, lab, tag, v]); continue
        if v is None:
            l = lab.lower()
            if re.search(r"supplemental|non-?cash (investing|financing)|disclosure", l): cur = "riepilogo"
            else:
                for k in ("investimenti", "finanziamento", "operativa"):
                    if k in chiuse: continue
                    if rx[k].search(l) and ("activit" in l or "cash flow" in l or len(l) < 60): cur = k; break
        out.append([cur, lab, tag, v])
        if v is not None:
            for k, r in tot.items():
                if r.match(t): chiuse.add(k); cur = "riepilogo"
    # righe-totali: assegna sezione dal totale, e riempi all'indietro le righe senza sezione
    for i, (s, lab, tag, v) in enumerate(out):
        t, _ = tagp(tag)
        for k, r in tot.items():
            if r.match(t):
                out[i][0] = k
                j = i - 1
                while j >= 0 and out[j][0] in (None, 'riepilogo') and out[j][3] is not None and not any(r.match(tagp(out[j][2])[0]) for r in tot.values()):
                    out[j][0] = k; j -= 1
    return out

def sezione_bilancio(righe):
    out, cur = [], None
    for lab, tag, v in righe:
        l = lab.lower()
        if v is None:
            if re.search(r"current assets", l): cur = "attivo_corrente"
            elif re.search(r"^assets|total assets", l): cur = cur if "corrente" in (cur or "") else "attivo"
            elif re.search(r"current liabilities", l): cur = "passivo_corrente"
            elif re.search(r"^liabilities", l) and "equity" not in l: cur = "passivo"
            elif re.search(r"equity|stockholders|shareholders|capital", l): cur = "patrimonio"
        t, _ = tagp(tag)
        if t == "assetscurrent": cur_next = "attivo"
        elif t == "assets": cur_next = "passivo"
        elif t == "liabilitiescurrent": cur_next = "passivo"
        elif t == "liabilities": cur_next = "patrimonio"
        else: cur_next = None
        out.append([cur, lab, tag, v])
        if cur_next and v is not None: cur = cur_next
    # rilettura all'indietro: le righe prima del totale 'corrente' stanno nella parte corrente
    for fine, da, a in (("assetscurrent", "attivo", "attivo_corrente"), ("liabilitiescurrent", "passivo", "passivo_corrente")):
        for i, r in enumerate(out):
            if tagp(r[2])[0] == fine and r[3] is not None:
                j = i
                while j >= 0 and out[j][0] in (da, None, a):
                    out[j][0] = a; j -= 1
    return out

RE_EQ_RIGA = re.compile(r"^(incomelossfromequitymethodinvestments|equitymethodinvestmentincome)")
RE_EQ_NOTA = re.compile(r"equity method|investments? in (and advances to )?affiliat|unconsolidated|joint venture|investee", re.I)
RE_FRASE = re.compile(r"[^.]*\b(recorded|included|reported|presented|classified|recognized|within)\b[^.]*\b(equity|investee|affiliate)[^.]*\b(income|earnings)[^.]*\.|[^.]*\b(equity|investee|affiliate)[^.]*\b(income|earnings)[^.]*\b(recorded|included|reported|presented|classified|recognized|within)\b[^.]*\.", re.I)

def posizione_partecipazioni(righe_is):
    """righe_is: [(etichetta, tag, valore)] in ordine di prospetto. Dove sta il reddito da partecipazioni
    rispetto all'utile operativo (solo se e' una riga propria del conto economico)."""
    tags = [tagp(t)[0] for _, t, _ in righe_is]
    eq = [i for i, t in enumerate(tags) if RE_EQ_RIGA.match(t)]
    op = [i for i, t in enumerate(tags) if t == "operatingincomeloss"]
    if not eq: return {"riga": None, "posizione": "non_in_faccia"}
    i = eq[0]
    return {"riga": righe_is[i][0], "tag": righe_is[i][1], "valore": righe_is[i][2],
            "posizione": ("utile_operativo_non_trovato" if not op else ("sotto_utile_operativo" if i > op[0] else "sopra_utile_operativo"))}

def acquisti_partecipazioni(rows_cf):
    """somma (positiva) dei pagamenti per acquisto di partecipazioni a patrimonio netto, dal rendiconto"""
    tot = 0.0; voci = []
    for sez, lab, tag, v in rows_cf:
        t = tagp(tag)[0]
        if sez == "investimenti" and v is not None and "equitymethod" in t and t.startswith("payments") and "proceeds" not in t:
            tot += abs(v); voci.append(tag)
    return {"acquisti": tot, "voci": voci}

RE_GAIN_AZ = re.compile(r"^gain(loss)?on(saleof|dispositionof|divestitureof|deconsolidationof)?.*(business|subsidiar|disposalgroup|divestiture|deconsolidation)")
RE_GAIN_IM = re.compile(r"^gain(loss)?on(saleof|dispositionof)(property|properties|assets|productiveassets|otherassets|propertyplant|realestate|plantandequipment)")

def plusvalenze(e):
    """Plusvalenze/minusvalenze da cessione: importo, e posizione rispetto all'utile operativo se la riga e' in faccia al conto economico
    (sopra = dentro il NOPAT, sotto = fuori). Se e' solo nel rendiconto: 'non_in_faccia' (si cerca nelle note)."""
    is_ = e.get("is") or []; cf = e.get("cf") or []
    tags = [tagp(r[1])[0] for r in is_]
    op = [i for i, t in enumerate(tags) if t == "operatingincomeloss"]
    ebit = is_[op[0]][2] if op else None
    voci, visti = [], set()
    def cl(t): return "aziende" if RE_GAIN_AZ.match(t) else ("immobilizzazioni" if RE_GAIN_IM.match(t) else None)
    for i, r in enumerate(is_):
        c = cl(tags[i])
        if c and r[2]:
            voci.append({"classe": c, "sede": "conto_economico", "tag": r[1], "valore": abs(r[2]),
                         "pos": "utile_operativo_non_trovato" if not op else ("sotto" if i > op[0] else "sopra")}); visti.add(tags[i])
    for r in cf:
        if r[0] != "operativa": continue
        t = tagp(r[1])[0]; c = cl(t)
        if c and t not in visti and r[2]:
            voci.append({"classe": c, "sede": "rendiconto", "tag": r[1], "valore": abs(r[2]), "pos": "non_in_faccia"}); visti.add(t)
    for v in voci: v["pct_ebit"] = None if not ebit else round(100 * v["valore"] / abs(ebit), 1)
    return {"ebit": ebit, "voci": voci}

def pos_da_frase_plus(l):
    """'sopra' = la plusvalenza e' dentro l'utile operativo; 'sotto' = fuori; None = non deciso."""
    if not re.search(r"gain|loss", l) or not re.search(r"sale|dispos|divest", l) or not re.search(r"business|subsidiar|divestiture|disposal group", l): return None
    if re.search(r"non-?operating|below operating|interest and other|other,? net|other[ ,]*\(?(income|expense)", l) and not re.search(r"other operating", l): return "sotto"
    if re.search(r"other operating|operating (income|expense|costs)|selling, general|general and administrative|cost of (sales|goods|revenue|services)|within (net )?(sales|revenue)", l): return "sopra"
    return None

def frasi_plus(h):
    t = html.unescape(re.sub(r"<[^>]+>", " ", h)); t = re.sub(r"\s+", " ", t)
    out = []
    for fr in re.split(r"(?<=[.!?])\s+(?=[A-Z])", t):
        if RE_RUMORE.search(fr) or len(fr) > 600: continue
        l = fr.lower(); p = pos_da_frase_plus(l)
        if p and re.search(r"(gain|loss)[^.]{0,90}(sale|dispositi|divestiture)[^.]{0,80}(business|subsidiar|disposal group)", l) \
           and re.search(r"(recorded|included|reported|presented|classified|recognized|reflected|reclassified)[^.]{0,30}\b(in|within|to|from)\b", l): out.append({"frase": fr.strip()[:380], "pos": p})
    return out[:3]

RE_NOTA_AMPIA = re.compile(r"accounting polic|significant accounting|basis of presentation|nature of operations|investments?|other (income|expense)|supplemental|segment", re.I)

def trova_note(fs, massimo=4, ampia=False):
    out = []
    for rep in re.findall(r"<Report[^>]*>(.*?)</Report>", fs, re.S):
        n = re.search(r"<ShortName>(.*?)</ShortName>", rep, re.S); f = re.search(r"<HtmlFileName>(.*?)</HtmlFileName>", rep, re.S)
        if not n or not f: continue
        nm = html.unescape(n.group(1))
        if (RE_EQ_NOTA.search(nm) or (ampia and RE_NOTA_AMPIA.search(nm))) and not re.search(r"details|tables|narrative|parenthetical", nm, re.I): out.append((nm, f.group(1)))
    return out[:massimo]

def note_tutte(fs, base, massimo=150, finder=None):
    """Fallback: se le note mirate non danno frasi, si leggono TUTTE le pagine di testo del 10-K (come un 'cerca' su tutto il documento)."""
    out = []; n = 0
    for rep in re.findall(r"<Report[^>]*>(.*?)</Report>", fs, re.S):
        nm_ = re.search(r"<ShortName>(.*?)</ShortName>", rep, re.S); f = re.search(r"<HtmlFileName>(.*?)</HtmlFileName>", rep, re.S)
        if not nm_ or not f: continue
        nm = html.unescape(nm_.group(1))
        if re.search(r"details|tables|parenthetical|cover|balance sheet|statements? of|cash flows", nm, re.I): continue
        n += 1
        if n > massimo: break
        hh = get(base + f.group(1))
        fr = (finder or frasi_note)(hh) if hh else []
        if fr: out.append({"nota": nm, "frasi": fr})
    return out

RE_RUMORE = re.compile(r"toggleNextSibling|\+ References|no definition available|these concepts are used|X - Definition|XML \d+ R\d+|Do Not Remove This Comment", re.I)

def frasi_note(h):
    t = html.unescape(re.sub(r"<[^>]+>", " ", h)); t = re.sub(r"\s+", " ", t)
    out = []
    for fr in re.split(r"(?<=[.!?])\s+(?=[A-Z])", t):
        l = fr.lower()
        if RE_RUMORE.search(fr) or len(fr) > 700: continue
        if re.search(r"equity|investee|affiliate|(proportionate )?share of (the )?(net )?(income|loss|earnings)", l) and re.search(r"income|earnings", l) \
           and re.search(r"recorded|included|reported|presented|classified|recognized|within", l) \
           and re.search(r"operating|other[ ,]*\(?(income|expense)|non-?operating|equity in|below|above", l):
            out.append(fr.strip()[:380])
    return out[:3]

def segno(tag, v):
    """Il segno mostrato nelle pagine R non e' affidabile per le righe 'Payments*' / 'Proceeds*' (dipende dalla
    presentazione del singolo emittente). Per tag chiaramente di pagamento o di incasso si forza il segno di cassa."""
    t = tagp(tag)[0]
    if t.startswith("payments") and "proceeds" not in t and "repayment" not in t: return -abs(v)
    if t.startswith("proceeds") and "payments" not in t and "repayment" not in t: return abs(v)
    return v

def capex(rows):
    rows = [[a, b, c, (segno(c, d) if d is not None and not re.match(r"netcash", tagp(c)[0]) else d)] for a, b, c, d in rows]
    inv = []
    for r in rows:
        if r[0] == "investimenti" and r[3] is not None:
            if re.match(r"increasedecreasein(receivables|accountsreceivable|inventor|accountspayable|accruedliabilit|accruedincometax|otheroperating|deferredrevenue|otherdeferredrevenue|prepaid|employeerelated|contractwithcustomer|otheraccrued)", tagp(r[2])[0]): continue   # variazioni di circolante: sono del rendiconto operativo (sezione assegnata male), mai capex
            inv.append(r)
            t_ = tagp(r[2])[0]
            if re.match(r"netcashprovidedbyusedininvestingactivities", t_) and "continuingoperations" not in t_ and "discontinued" not in t_:
                break   # un solo blocco: i bilanci con piu' registranti (capogruppo + controllate) ripetono la sezione
    totrow = [r for r in inv if re.match(r"netcashprovidedbyusedininvestingactivities", tagp(r[2])[0])]
    tot = totrow[-1][3] if totrow else None
    linee = [r for r in inv if r not in totrow]
    sel, esc = [], []
    for s, lab, tag, v in linee:
        t, custom = tagp(tag)
        chk = t if not custom else t + re.sub(r"[^a-z]", "", lab.lower())
        if v >= 0 or RE_ESCL.search(chk): esc.append((tag or lab, v)); continue  # esc: valori con segno di cassa
        sel.append([tag or lab, -v, chk])
    # sottotali: una riga uguale alla somma delle 1-4 precedenti sostituisce le precedenti
    ris = []
    for tg, v, chk in sel:
        done = False
        for m in range(1, 5):
            if len(ris) >= m and v > 0 and abs(sum(x[1] for x in ris[-m:]) - v) <= 0.0015 * v + 1:
                ris[-m:] = [[tg, v, chk]]; done = True; break
        if not done: ris.append([tg, v, chk])
    cap = sum(x[1] for x in ris) if ris else None
    somma = -(cap or 0) + sum(v for _, v in esc)
    # righe capex dentro blocchi 'Member' (es. VLO: 'excluding VIEs', 'DGD', 'Other VIEs'): si aggiungono SOLO se fanno quadrare col totale
    membri = []
    for r in rows:   # righe dei blocchi [Member] senza copie (la stessa riga compare piu' volte nella pagina R)
        if r[0] == "investimenti_membri" and r[3] is not None and not any(r[2] == x[2] and r[3] == x[3] for x in membri): membri.append(r)
    cap_m = 0.0; membri_usati = []
    tol0 = max(REG_CAPEX["tolleranza_assoluta_mln"] * 1e6, REG_CAPEX["tolleranza_relativa"] * abs(tot or 0))
    if membri and tot is not None and abs(somma - tot) > tol0:
        neg = [r for r in membri if r[3] < 0 and not RE_ESCL.search(tagp(r[2])[0] + re.sub(r"[^a-z]", "", r[1].lower()) if tagp(r[2])[1] else tagp(r[2])[0])]
        resto = sum(r[3] for r in membri) - sum(r[3] for r in neg)
        if abs((somma + sum(r[3] for r in membri)) - tot) <= tol0:
            cap_m = -sum(r[3] for r in neg); membri_usati = [r[2] or r[1] for r in neg]
            cap = (cap or 0) + cap_m; somma = somma + sum(r[3] for r in membri)
    tol = max(REG_CAPEX["tolleranza_assoluta_mln"] * 1e6, REG_CAPEX["tolleranza_relativa"] * abs(tot or 0))
    tol = max(tol, REG_CAPEX.get('soglia_scarto_su_capex', 0.0) * (cap or 0))   # scarto accettato anche se < 5% del capex
    quadra = None if tot is None else abs(somma - tot) <= tol
    if quadra is False:   # righe duplicate (stesso importo con due tag diversi, es. costi di rimozione = spese non-utility): si prova togliendo una copia
        vals = [r[3] for r in linee]
        for v_ in set(round(abs(x), -3) for x in vals if x):
            if sum(1 for x in vals if round(abs(x), -3) == v_) >= 2 and (abs(somma - tot - v_) <= tol or abs(somma - tot + v_) <= tol):
                quadra = True; break
    recupero = None
    if quadra is False and tot is not None:   # righe di capex finite fuori dal blocco investimenti (riepilogo / blocchi [Member]): si recuperano solo se fanno quadrare in modo stretto
        tol2 = max(5e6, 0.005 * abs(tot)); cand = []; visti = set()
        for r in rows:
            t_ = tagp(r[2])[0]
            if r[0] in ("riepilogo", "investimenti_membri") and r[3] and r[3] < 0 and re.match(r"paymentstoacquire", t_) and not RE_ESCL.search(t_) and (r[2], r[3]) not in visti:
                visti.add((r[2], r[3])); cand.append(r)
        import itertools
        for sub in ([cand] if cand else []) + [[c] for c in cand] + [list(p) for p in itertools.combinations(cand, 2)]:
            if abs(somma + sum(x[3] for x in sub) - tot) <= tol2:
                cap = (cap or 0) - sum(x[3] for x in sub); somma += sum(x[3] for x in sub); quadra = True
                membri_usati = membri_usati + [x[2] for x in sub]; recupero = "capex da riepilogo/membri"; break
    if quadra is False and tot is not None:   # una riga non-capex spuria (non esiste nel rendiconto): se togliendola la somma quadra in modo stretto
        tol2 = max(5e6, 0.005 * abs(tot))
        for tg_, v_ in esc:
            if v_ and abs(somma - v_ - tot) <= tol2:
                quadra = True; recupero = "riga spuria: " + tg_; break
    inversione = None
    if quadra is False:   # segno sbagliato di UNA riga non-capex (e/o del totale): si accetta solo se con l'inversione la somma quadra in modo stretto
        tol2 = max(5e6, 0.005 * abs(tot))
        for st in (1, -1):
            for tg_, v_ in [(None, 0.0)] + [(a, b) for a, b in esc if b]:
                if abs((somma - 2 * v_) - st * tot) <= tol2 and (st == -1 or tg_ is not None):
                    quadra = True; inversione = ("totale" if st == -1 else "") + ("+" if st == -1 and tg_ else "") + (tg_ or ""); break
            if inversione: break
    if quadra is False:   # totali parziali (es. 'continuing operations'): la somma deve quadrare con uno dei totali
        corr = 0.0; ok = False
        for r in inv:
            if r in totrow:
                if abs(corr - r[3]) <= tol: ok = True
                corr = r[3]
            elif not any(r is x for x in totrow):
                corr += r[3]
        quadra = ok
    dubbie = [x[0] for x in ris if not RE_CAPEX_OK.search(x[2])]
    scarto_pct = None if (tot is None or not cap) else round(100 * abs(somma - tot) / cap, 1)
    return {"scarto_pct_capex": scarto_pct, "capex": cap, "tot_inv": tot, "somma_righe": somma, "quadra": quadra,
            "voci": [x[0] for x in ris] + membri_usati, "escluse": [e[0] for e in esc], "dubbie": dubbie, "inversione_segno": inversione, "recupero": recupero,
            "righe_importi": ([[(r[2] or r[1])[:70], round(r[3] / 1e6, 1)] for r in inv if r[3] is not None] if quadra is False else None)}

def trova_report(fs):
    out = {}
    for rep in re.findall(r"<Report[^>]*>(.*?)</Report>", fs, re.S):
        n = re.search(r"<ShortName>(.*?)</ShortName>", rep, re.S); f = re.search(r"<HtmlFileName>(.*?)</HtmlFileName>", rep, re.S)
        if not n or not f: continue
        nm, fn = html.unescape(n.group(1)).lower(), f.group(1)
        if "parenthetical" in nm: continue
        if "cash flow" in nm and "cf" not in out: out["cf"] = fn
        elif re.search(r"balance sheet|financial position|financial condition|assets and liabilities", nm) and "bs" not in out: out["bs"] = fn
        elif re.search(r"operations|income|earnings|profit", nm) and "comprehensive" not in nm and "is" not in out: out["is"] = fn
    return out

lista_cache = {}
ALIAS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "cik_alias.json"))) if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), "cik_alias.json")) else {}
def lista_10k(cik):
    s = get(f"https://data.sec.gov/submissions/CIK{cik:010d}.json")
    if not s: return []
    j = json.loads(s)
    blocchi = [j["filings"]["recent"]]
    res = []
    def add(b):
        for i, f in enumerate(b["form"]):
            if f == "10-K": res.append((b["reportDate"][i], b["accessionNumber"][i], cik))
    add(blocchi[0])
    for fl in j["filings"].get("files", []):
        if len(res) >= N: break
        t = get("https://data.sec.gov/submissions/" + fl["name"])
        if t: add(json.loads(t))
    res = sorted(set(res), reverse=True)[:N]
    lista_cache[cik] = res
    return res

def lavora(tk, cik):
    fn = P("impronte", tk + ".json")
    imp = json.load(open(fn)) if os.path.exists(fn) else {"ticker": tk, "cik": cik, "anni": {}}
    nuovi = 0
    lst = lista_10k(cik)
    # CIK precedenti (cambio di capogruppo, es. Disney 2019): si leggono anche i loro 10-K, in coda ai piu' recenti
    for alt in ALIAS.get(tk.upper(), []):
        try: lst += lista_10k(int(alt))
        except Exception as ex: print("alias non letto", tk, alt, ex, flush=True)
    lst = sorted(set(lst), reverse=True)[:N]; ultimo = lst[0][1] if lst else None
    for rd, acc, cik in lst:
        if acc in imp["anni"] and imp["anni"][acc].get("v") == 17: continue
        base = f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/"
        fs = get(base + "FilingSummary.xml")
        if not fs: continue
        rp = trova_report(fs)
        e = {"v": 17, "fine_esercizio": rd, "report": rp, "cik": cik}
        if "cf" in rp:
            h = get(base + rp["cf"])
            if h:
                _, r = parse_r(h); rows = sezione_rendiconto(r)
                e["cf"] = [[a, c, d] for a, b, c, d in rows if d is not None]
                e["capex"] = capex(rows)
                e["cf_righe"] = [[a, b, c, d] for a, b, c, d in rows]
                e["cf_sezioni"] = sorted({a for a, *_ in rows if a})
        for k, f in (("bs", sezione_bilancio), ("is", None)):
            if k in rp:
                h = get(base + rp[k])
                if h:
                    _, r = parse_r(h)
                    rows = f(r) if f else [[None, a, b, c] for a, b, c in r]
                    e[k] = [[a, c, d] for a, b, c, d in rows if d is not None and c]
                    if k == "is": e["is_righe"] = [(a, c, d) for a, b, c, d in rows if c]
        try: e["plusvalenze"] = plusvalenze(e)
        except Exception as ex: e["plusvalenze_errore"] = str(ex)[:100]
        # --- partecipazioni (equity method): posizione del reddito, acquisti, frasi dalle note (solo ultimo 10-K)
        try:
            if "is_righe" in e: e["partecipazioni"] = posizione_partecipazioni(e.pop("is_righe"))
            if "cf_righe" in e: e.setdefault("partecipazioni", {}).update(acquisti_partecipazioni(e.pop("cf_righe")))
            if acc == ultimo:
                note = []
                for nm, fn_ in trova_note(fs):
                    hh = get(base + fn_)
                    if hh: note.append({"nota": nm, "frasi": frasi_note(hh)})
                if not any(n["frasi"] for n in note): note = note_tutte(fs, base) or note
                e["note_partecipazioni"] = note
        except Exception as ex:
            e["partecipazioni_errore"] = str(ex)[:120]
        imp["anni"][acc] = e; nuovi += 1
    json.dump(imp, open(fn, "w"), separators=(",", ":"))
    return imp, nuovi

def rapporto(tutti):
    cat = defaultdict(Counter)       # (stmt,tag) -> Counter(sezione)
    anomalie = defaultdict(list)
    for tk, imp in tutti.items():
        schemi = {}
        for acc, e in sorted(imp["anni"].items(), key=lambda x: x[1]["fine_esercizio"]):
            y = e["fine_esercizio"][:4]
            for stmt in ("cf", "bs", "is"):
                for sez, tag, v in e.get(stmt, []):
                    cat[(stmt, tag)][sez] += 1
            c = e.get("capex")
            if "cf" not in e: anomalie["Rendiconto non trovato"].append(f"{tk} {y}")
            elif not c or c["tot_inv"] is None: anomalie["Totale investimenti non trovato"].append(f"{tk} {y}")
            else:
                if c["quadra"] is False: anomalie["Sezione investimenti NON quadra col totale"].append(f"{tk} {y}: somma righe {c['somma_righe']/1e6:.0f}M vs totale {c['tot_inv']/1e6:.0f}M")
                if c["capex"] is None or c["capex"] == 0: anomalie["Capex = 0 / nessuna riga"].append(f"{tk} {y}")
                if c["dubbie"]: anomalie["Righe contate come capex ma dal nome dubbie"].append(f"{tk} {y}: {', '.join(c['dubbie'])}")
            if "bs" not in e: anomalie["Bilancio non trovato"].append(f"{tk} {y}")
            if "is" not in e: anomalie["Conto economico non trovato"].append(f"{tk} {y}")
            schemi[y] = {s: {(a, b) for a, b, _ in e.get(s, [])} for s in ("cf", "bs", "is")}
        ys = sorted(schemi)
        for a, b in zip(ys, ys[1:]):
            for s in ("cf",):
                cambi = [t for t in schemi[b][s] - schemi[a][s] if not tagp(t[1])[1]]
                spost = [t for t in cambi if any(t[1] == u[1] and t[0] != u[0] for u in schemi[a][s])]
                if spost: anomalie["Voce spostata di sezione fra due anni (cambio schema)"].append(f"{tk} {a}->{b}: " + ", ".join(sorted({t[1] for t in spost})))
    # peso degli scarti: quanto pesa lo scarto di quadratura rispetto al capex
    pesi = []
    for tk, imp in tutti.items():
        for e in imp["anni"].values():
            c = e.get("capex") or {}
            if c.get("quadra") is False and c.get("scarto_pct_capex") is not None: pesi.append((c["scarto_pct_capex"], tk, e["fine_esercizio"][:4]))
    if pesi:
        pesi.sort(reverse=True)
        anomalie["PESO degli scarti di quadratura (scarto / capex): " + ", ".join(f"<{t}%: {sum(1 for p in pesi if p[0] < t)}" for t in (5, 10, 25, 50, 100)) + f", totale {len(pesi)}"] = [f"{tk} {y}: {p}%" for p, tk, y in pesi[:40]]
    # partecipazioni (equity method): ultimo 10-K di ogni azienda
    righe_p = []
    for tk, imp in sorted(tutti.items()):
        ann = sorted(imp["anni"].values(), key=lambda e: e["fine_esercizio"])
        if not ann: continue
        ult = ann[-1]; p = ult.get("partecipazioni") or {}
        acq = sum((a.get("partecipazioni") or {}).get("acquisti", 0) for a in ann)
        frasi = [f for n in ult.get("note_partecipazioni", []) for f in n["frasi"]][:1]
        if p.get("posizione") != "non_in_faccia" or acq or frasi:
            righe_p.append(f"- {tk} {ult['fine_esercizio'][:4]}: {p.get('posizione','?')}; acquisti partecipazioni (10 anni) {acq/1e6:.0f}M" + (f"; nota: «{frasi[0][:200]}»" if frasi else ""))
        if p.get("posizione") == "non_in_faccia" and acq: anomalie["Compra partecipazioni ma il reddito NON e' in faccia al conto economico (serve la nota)"].append(f"{tk}: acquisti {acq/1e6:.0f}M")
        if p.get("posizione") == "utile_operativo_non_trovato": anomalie["Reddito da partecipazioni in faccia ma utile operativo non trovato"].append(tk)
    # plusvalenze da cessione: tasso di successo nel decidere dove stanno
    pr = {"aziende": [], "immobilizzazioni": []}
    for tk, imp in sorted(tutti.items()):
        for e in imp["anni"].values():
            pv = e.get("plusvalenze") or {}
            for v in pv.get("voci", []):
                if v["pct_ebit"] is None or v["pct_ebit"] >= 5:
                    pos = v["pos"] if v["pos"] != "non_in_faccia" else (pv.get("pos_nota") or "non_deciso")
                    pr[v["classe"]].append((tk, e["fine_esercizio"][:4], v["pct_ebit"], pos))
    for cl_, lst in pr.items():
        if not lst: continue
        dec = [x for x in lst if x[3] in ("sopra", "sotto")]
        cnt = Counter(x[3] for x in lst)
        anomalie[f"PLUSVALENZE da cessione ({cl_}) >= 5% dell'utile operativo: {len(lst)} casi, posizione decisa {len(dec)} ({100*len(dec)//len(lst)}%): " + ", ".join(f"{k}={v}" for k, v in cnt.most_common())] = \
            [f"{tk} {y}: {p}% dell'EBIT -> {pos}" for tk, y, p, pos in lst if pos not in ("sotto",)][:50]
    # voci in sezione insolita
    for (stmt, tag), cn in cat.items():
        tot = sum(cn.values())
        if tot >= 8 and len(cn) > 1:
            dom, n = cn.most_common(1)[0]
            minor = {k: v for k, v in cn.items() if k != dom}
            anomalie["Voce con sezioni diverse nel catalogo"].append(f"{stmt} {tag}: " + ", ".join(f"{k}={v}" for k, v in cn.most_common()))
    json.dump({f"{s}|{t}": dict(c) for (s, t), c in sorted(cat.items())}, open(P("rapporti", "catalogo.json"), "w"), indent=0)
    n10k = sum(len(i["anni"]) for i in tutti.values())
    L = [f"# Rapporto laboratorio — {datetime.date.today()}", f"Aziende: {len(tutti)} · 10-K letti: {n10k}", ""]
    for k, v in sorted(anomalie.items(), key=lambda x: -len(x[1])):
        L += [f"## {k} ({len(v)})"] + [f"- {x}" for x in v[:60]] + ([f"- … altre {len(v)-60}"] if len(v) > 60 else []) + [""]
    L += ["## Partecipazioni equity method — dove sta il reddito e quanto si compra"] + righe_p + [""]
    open(P("rapporti", "rapporto.md"), "w").write("\n".join(L))

def note_solo(tks):
    """LAB_NOTE_SOLO=1: rilegge SOLO le note sulle partecipazioni dell'ultimo 10-K di ogni azienda (piu' pagine, anche politiche contabili)."""
    mp = json.loads(get("https://www.sec.gov/files/company_tickers.json"))
    for tk in tks:
        fn = P("impronte", tk + ".json")
        if not os.path.exists(fn): continue
        imp = json.load(open(fn)); cik = imp.get("cik")
        if not imp["anni"]: continue
        acc = max(imp["anni"], key=lambda a: imp["anni"][a]["fine_esercizio"])
        fs = get(f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/FilingSummary.xml")
        if not fs: continue
        note = []
        for nm, fn_ in trova_note(fs, massimo=8, ampia=True):
            hh = get(f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/{fn_}")
            fr = frasi_note(hh) if hh else []
            if fr: note.append({"nota": nm, "frasi": fr})
        if not note: note = note_tutte(fs, f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/")
        imp["anni"][acc]["note_partecipazioni"] = note
        # plusvalenze da cessione di aziende: per ogni anno con importo >= 5% dell'utile operativo e solo nel rendiconto, si cercano le frasi in TUTTE le pagine di quel 10-K
        for acc2, e2 in imp["anni"].items():
            try:
                pv = plusvalenze(e2); e2["plusvalenze"] = pv
                need = [v for v in pv["voci"] if v["classe"] == "aziende" and v["pos"] == "non_in_faccia" and (v["pct_ebit"] is None or v["pct_ebit"] >= 5)]
                if need and not pv.get("frasi_cercate"):
                    fs2 = get(f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc2.replace('-', '')}/FilingSummary.xml")
                    pv["frasi"] = note_tutte(fs2, f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc2.replace('-', '')}/", finder=frasi_plus) if fs2 else []
                    pv["frasi_cercate"] = True
                    ps = [f["pos"] for n in pv["frasi"] for f in n["frasi"]]
                    pv["pos_nota"] = (ps[0] if len(set(ps)) == 1 else ("in_contrasto" if ps else None))
            except Exception as ex:
                e2["plusvalenze_errore"] = str(ex)[:100]
        json.dump(imp, open(fn, "w"), separators=(",", ":"))
        print(tk, "note con frasi:", len(note), flush=True)

# ---------------- LEASING dalle note (LAB_LEASING=1) ----------------
RE_IMP_TAG = re.compile(r"(operatingleasesfutureminimumpaymentsdue|lesseeoperatingleaseliabilitypaymentsdue|operatingleasesfutureminimumpaymentsreceivable|lesseeoperatingleaseliabilitypaymentsremainderoffiscalyear|operatingleaserentalpayments|operatingleasesrentexpense|leasesfuturemininimum)", re.I)
RE_IMP_RIGA = re.compile(r"^(20\d\d|19\d\d|thereafter|later years|after \d{4}|there ?after|total( minimum| future)?( lease)?( payments| commitments| rentals)?|year \w+|\d+ year|within one year|one year|two years|three years|four years|five years|beyond|over five years)\b", re.I)
RE_TRANS = re.compile(r"(?=[^.]*\b(adopt|adoption|transition|january 1|beginning of))(?=[^.]*\b(operating lease (liabilit|obligation)|lease liabilit))[^.]*\$\s?[\d.,]+\s?(million|billion|thousand)?[^.]*\.", re.I)

def leasing_pagina(h):
    """-> (tag_rows, righe_etichetta, frasi_transizione) da una pagina R"""
    if not h or RE_RUMORE.search(h[:0]): return None
    try: _, rows = parse_r(h)
    except Exception: return None
    testo = html.unescape(re.sub(r"<[^>]+>", " ", h)); testo = re.sub(r"\s+", " ", testo)
    if not re.search(r"lease|rent", testo, re.I): return None
    tagr = [[l, t, v] for l, t, v in rows if t and v is not None and RE_IMP_TAG.search(t)]
    labr = []
    if re.search(r"operating lease|minimum (lease|rental|future)|future minimum|rental commitments|lease commitments", testo, re.I):
        labr = [[l, t, v] for l, t, v in rows if v is not None and RE_IMP_RIGA.search(l.strip())]
    fr = []
    for f in re.split(r"(?<=[.!?])\s+(?=[A-Z])", testo):
        if RE_RUMORE.search(f) or len(f) > 700: continue
        if RE_TRANS.search(f): fr.append(f.strip()[:400])
    aff = [[l, t, v] for l, t, v in rows if v is not None and re.search(r"(rent|rental|lease) (expense|cost)|rent expense|rentals?$", l.strip(), re.I)]
    fa = []
    for f in re.split(r"(?<=[.!?])\s+(?=[A-Z])", testo):
        if len(f) <= 500 and re.search(r"\b(rent|rental|lease) (expense|cost)s?\b", f, re.I) and re.search(r"\$\s?[\d.,]+", f): fa.append(f.strip()[:400])
    if not (tagr or labr or fr or aff or fa): return None
    return {"tag": tagr[:20], "etichette": labr[:20], "frasi": fr[:3], "aff_righe": aff[:10], "aff_frasi": fa[:3]}

RE_NOME_L = re.compile(r"lease|commitment|contingenc|rent|obligation|supplement|debt|financing|property|other|accounting polic|summary of|significant", re.I)

def leasing_10k(fs, base):
    pagine = []
    for rep in re.findall(r"<Report[^>]*>(.*?)</Report>", fs, re.S):
        nm_ = re.search(r"<ShortName>(.*?)</ShortName>", rep, re.S); f = re.search(r"<HtmlFileName>(.*?)</HtmlFileName>", rep, re.S)
        if not nm_ or not f: continue
        nm = html.unescape(nm_.group(1))
        if re.search(r"parenthetical|cover|document and entity|balance sheet|statements? of (operations|income|earnings|cash|comprehensive|shareholders|stockholders|equity)|income statement|stockholders|shareholders", nm, re.I): continue
        pagine.append((nm, f.group(1)))
    def passata(lista):
        from concurrent.futures import ThreadPoolExecutor
        def uno(p):
            r = leasing_pagina(get(base + p[1]))
            if r: r["nota"] = p[0]
            return r
        with ThreadPoolExecutor(6) as ex:
            return [r for r in ex.map(uno, lista) if r]
    prima = [p for p in pagine if RE_NOME_L.search(p[0])][:60]
    out = passata(prima)
    if not any(r["tag"] or r["etichette"] for r in out):
        resto = [p for p in pagine if p not in prima][:70]
        out += passata(resto)
    return out

def leasing_solo(tks):
    for tk in tks:
        fn = P("impronte", tk + ".json")
        if not os.path.exists(fn): continue
        imp = json.load(open(fn)); cik = imp.get("cik"); fatti = 0
        for acc, e in imp["anni"].items():
            if e.get("leasing_v") == 3: continue
            if not ("2014" <= str(e.get("fine_esercizio", ""))[:4] <= "2019"): continue
            base = f"https://www.sec.gov/Archives/edgar/data/{e.get('cik') or cik}/{acc.replace('-', '')}/"
            fs = get(base + "FilingSummary.xml")
            if not fs: continue
            try:
                e["leasing"] = leasing_10k(fs, base); e["leasing_v"] = 3; fatti += 1
            except Exception as ex:
                e["leasing_errore"] = str(ex)[:120]
        json.dump(imp, open(fn, "w"), separators=(",", ":"))
        print(tk, "10-K letti per i leasing:", fatti, flush=True)


# ---------------- VOCI NON RICORRENTI NEL TESTO DEL 10-K (LAB_NR=1) ----------------
# Il testo principale del 10-K (commento della direzione, note) e' scansionato per frasi che dicono di una voce eccezionale CON un importo.
# Regola dell'utente: contano solo le voci PRIMA dell'utile operativo (lo influenzano); quelle sotto non interessano. Qui NON si rettifica niente: si segnala frase e importo.
NR_KW = re.compile(r"(non-?recurring|one-?time|one time|unusual|infrequent|not expected to recur|do not expect .{0,30}recur|restructuring|severance|termination benefits|workforce reduction|impairment|settlement|litigation|legal (charge|accrual|matter)|recovery of|refund|reimbursement|gain on (the )?(sale|disposal|divestiture)|loss on (the )?(sale|disposal|divestiture)|write-?(off|down)|acquisition-related|integration (costs|expenses)|transition (tax|costs)|tariff|pension (settlement|curtailment)|product recall|fine|penalt)", re.I)
NR_SOPRA = re.compile(r"(cost of (sales|goods sold|revenues?|products)|gross (profit|margin)|selling|general and administrative|administrative expense|SG&A|operating (income|expenses?|costs?|loss|profit|margin)|research and development|demand creation|opex)", re.I)
NR_SOTTO = re.compile(r"(other\s*\(?\s*(income|expense)|non-?operating|below operating|interest (income|expense)|income tax|provision for income|tax (expense|benefit)|equity (method|in earnings)|discontinued operations|other, net)", re.I)
NR_MODALE = re.compile(r"\b(may|might|could|would|should|can result|if we|no assurance|risk)\b", re.I)
NR_IMPORTO = re.compile(r"\$\s?([\d]{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s?(million|billion|thousand)", re.I)

def importi_mln(f):
    out = []
    for m in NR_IMPORTO.finditer(f):
        v = float(m.group(1).replace(",", "")); u = m.group(2).lower()
        out.append(v * (1000 if u == "billion" else 0.001 if u == "thousand" else 1))
    return out

def frasi_non_ricorrenti(testo, soglia_mln=50.0):
    """-> lista di {frase, importo_mln, posizione} dalle frasi del testo; posizione: 'sopra' (dentro l'utile operativo), 'incerta'. Le frasi 'sotto' si scartano."""
    res, viste = [], set()
    for f in re.split(r"(?<=[.!?])\s+(?=[A-Z])", testo):
        if len(f) > 600 or len(f) < 40: continue
        if not NR_KW.search(f) or NR_MODALE.search(f): continue
        imp = [x for x in importi_mln(f) if x >= soglia_mln]
        if not imp: continue
        sopra, sotto = bool(NR_SOPRA.search(f)), bool(NR_SOTTO.search(f))
        if sotto and not sopra: continue
        chiave = f[:80]
        if chiave in viste: continue
        viste.add(chiave)
        res.append({"frase": f.strip()[:420], "importo_mln": round(max(imp), 1), "posizione": "sopra" if sopra else "incerta"})
    return res[:25]

def documento_principale(cik, acc):
    j = get(f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/index.json")
    if not j: return None
    try: voci = json.loads(j)["directory"]["item"]
    except Exception: return None
    cand = []
    for v in voci:
        n = v.get("name", "")
        if not n.lower().endswith((".htm", ".html")) or re.match(r"(R\d+|ex[-_]?\d|.*exhibit)", n, re.I): continue
        try: cand.append((int(v.get("size") or 0), n))
        except ValueError: continue
    return max(cand)[1] if cand else None

def nr_solo(tks):
    for tk in tks:
        fn = P("impronte", tk + ".json")
        if not os.path.exists(fn): continue
        imp = json.load(open(fn)); cik = imp.get("cik"); fatti = 0
        for acc, e in imp["anni"].items():
            if e.get("nr_v") == 1 or str(e.get("fine_esercizio", ""))[:4] < "2014": continue
            try:
                doc = documento_principale(e.get("cik") or cik, acc)
                if not doc: e["nr_errore"] = "documento principale non trovato"; continue
                h = get(f"https://www.sec.gov/Archives/edgar/data/{e.get('cik') or cik}/{acc.replace('-', '')}/{doc}")
                if not h: e["nr_errore"] = "documento non scaricato"; continue
                t = html.unescape(re.sub(r"<[^>]+>", " ", h)); t = re.sub(r"\s+", " ", t)
                e["non_ric"] = frasi_non_ricorrenti(t); e["nr_v"] = 1; fatti += 1
            except Exception as ex:
                e["nr_errore"] = str(ex)[:120]
        json.dump(imp, open(fn, "w"), separators=(",", ":"))
        print(tk, "10-K letti per le voci non ricorrenti:", fatti, flush=True)

def main():
    if os.environ.get("LAB_NR") == "1":
        os.makedirs(P("impronte"), exist_ok=True)
        nr_solo(sys.argv[1:] or [l.strip() for l in open(P("lab_tickers.txt")) if l.strip()]); return
    if os.environ.get("LAB_LEASING") == "1":
        os.makedirs(P("impronte"), exist_ok=True)
        fl = P("leasing_tickers.txt") if os.path.exists(P("leasing_tickers.txt")) else P("lab_tickers.txt")
        leasing_solo(sys.argv[1:] or [l.strip() for l in open(fl) if l.strip()]); return
    if os.environ.get("LAB_NOTE_SOLO") == "1":
        os.makedirs(P("impronte"), exist_ok=True); os.makedirs(P("rapporti"), exist_ok=True)
        note_solo(sys.argv[1:] or [l.strip() for l in open(P("lab_tickers.txt")) if l.strip()])
        tutti = {f[:-5]: json.load(open(P("impronte", f))) for f in os.listdir(P("impronte")) if f.endswith(".json")}
        rapporto(tutti); return
    tks = sys.argv[1:] or [l.strip() for l in open(P("lab_tickers.txt")) if l.strip()]
    mp = json.loads(get("https://www.sec.gov/files/company_tickers.json"))
    cik_di = {v["ticker"].upper(): v["cik_str"] for v in mp.values()}
    os.makedirs(P("impronte"), exist_ok=True); os.makedirs(P("rapporti"), exist_ok=True)
    t0 = time.time(); tutti = {}
    for tk in tks:
        cik = cik_di.get(tk.upper()) or cik_di.get(tk.upper().replace("-", "."))
        if not cik: print("ticker sconosciuto", tk); continue
        if time.time() - t0 > 5.2 * 3600: print("tempo finito, riprendo domani:", tk); break
        try:
            imp, n = lavora(tk, int(cik)); tutti[tk] = imp; print(tk, "nuovi 10-K:", n, flush=True)
        except Exception as ex:
            print("ERRORE", tk, ex, flush=True)
    for f in os.listdir(P("impronte")):
        t = f[:-5]
        if t not in tutti: tutti[t] = json.load(open(P("impronte", f)))
    rapporto(tutti)

if __name__ == "__main__": main()
