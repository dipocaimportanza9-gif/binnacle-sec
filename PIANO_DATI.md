# Piano dati Binnacle — dati ufficiali, indicatori, controlli

Versione 1 — 20/12/2026. Programma di lavoro per la parte dati e calcoli: deve valere per **tutte** le aziende.

## Principi (non si toccano)
- Solo dati ufficiali: la SEC viene prima. Nessuna stima per riempire i buchi: un dato che manca resta vuoto e si segnala.
- Nessuna correzione per singola azienda. Ogni regola vale per tutte e sta in `regole/*.json`, scritta come dato.
- Prima si misura, poi si scrive la regola, poi la si prova sui casi noti, infine la si estende a tutte.
- Ogni numero porta con sé la provenienza: fonte, tag, filing, data.

## Decisioni prese
1. **Bilanci ripresentati: vale il 10-K originale.** Ogni anno prende i numeri dal 10-K depositato per quell'anno. Se un 10-K successivo riporta lo stesso dato molto diverso, il numero non cambia ma compare un avviso, e l'avviso pesa sul voto di affidabilità.
2. **FMP (piano da circa 500 $ l'anno)** serve per il controllo incrociato, i prezzi e l'anagrafica, e per i buchi dove la regola lo ammette (come già per il leasing). Non sovrascrive mai la SEC. Quali dati sono compresi nel piano va verificato con la chiave.
3. **Storico fino a 30 anni.** La SEC resta la fonte principale dove esiste (dati XBRL dal 2009 circa). Gli anni più vecchi si prendono da FMP, segnati come "fonte FMP" e con un peso diverso sul voto di affidabilità. **Per ora solo storico da guardare: non entrano nei calcoli del motore** (decisione del 20/12/2026, vedi Decisioni aperte).
4. **TTM** (ultimi 12 mesi) accanto agli anni.
5. **Ultimi 4 trimestri**: una sezione a parte nella scheda dell'azienda, che si sceglie da un menu a tendina sopra lo storico (Annuale / TTM / Ultimi 4 trimestri). Il quarto trimestre si ricava come anno intero meno i primi nove mesi, perché non ha un 10-Q proprio.

## Decisioni aperte (da prendere prima o poi)
- **Anni FMP nei calcoli?** Oggi gli anni prima dei dati SEC sono solo storico. Prima o poi va deciso se il motore li usa: ad esempio per medie di ROIC su cicli più lunghi, o per l'affidabilità. Da riproporre quando lo storico a 30 anni sarà pronto e si potrà misurare quanto cambiano i risultati.

## Fasi
**Fase 0. Fotografia (sola lettura)** — primo giro fatto, vedi `piano/FASE0_COPERTURA.md`
- Mappa: estrattore → `data/sec_*.json`; laboratorio → `impronte/`; motore (`binnacle/`) → `web/*.json` → sito.
- Copertura per azienda e anno, TTM, riesposizioni, avvisi.
- Da completare: per ogni indicatore, quali campi usa; prova del piano FMP (con un workflow che usa `FMP_KEY`).

**Fase 1. Un solo vocabolario dei dati**
- `regole/concetti.json`. Per ogni voce: i tag us-gaap in ordine di priorità, il segno, se è un dato di periodo o di fine anno, le quadrature che deve rispettare.

**Fase 2. Gerarchia delle fonti e profondità**
- Lettura dal 10-K originale anno per anno, per le decisioni 1 e 3.
- Trimestri dai 10-Q. TTM e ultimi 4 trimestri si calcolano con le stesse regole degli anni.
  - Fatto il 20/12/2026. L'estrattore salva gli ultimi 8 trimestri, con i numeri come depositati la prima volta. `binnacle/periodi.py` li legge con le stesse regole degli anni. Ultimi 12 mesi = somma degli ultimi 4 trimestri. Nella scheda c'è la sezione "Gli ultimi trimestri", con un menu per scegliere tra 4 trimestri, 8 trimestri e 5 esercizi. La valutazione resta sugli esercizi dei 10-K.
  - Prova su tutte le aziende: la somma degli ultimi 4 trimestri dà esattamente gli ultimi 12 mesi; i valori del motore non cambiano. DUK, NEE e PLD si fermano a marzo 2026, perché la SEC non ha ancora caricato nei dati strutturati i loro 10-Q di giugno e settembre.

**Fase 3. Controlli automatici**
- Identità contabili: attivo = passivo + patrimonio netto; utile netto uguale in conto economico e rendiconto; la variazione di cassa quadra; la somma dei segmenti è uguale al totale.
- Coerenza nel tempo: salti anomali, unità, esercizi di 52/53 settimane, cambi di esercizio, frazionamenti azionari.
- Ogni controllo fallito genera un avviso e pesa sul voto di affidabilità.

**Fase 4. Errori di classificazione**
- Tag personalizzati dell'azienda, tag che cambiano negli anni, ammortamenti nel costo del venduto, partite non ricorrenti, attività cessate, leasing dopo il 2019 (ASC 842), partecipazioni.
- Per ognuno: misura, poi regola generale, poi test sui campioni, poi laboratorio.

**Fase 5. Indicatori**
- Una scheda per ogni indicatore (NOPAT, capitale investito, ROIC, reinvestimento, FCFF, owner earnings, margini, crescita, costo del capitale): formula, dati usati, casi limite, fonte.

**Fase 6. Rete di sicurezza**
- Le aziende campione, verificate a mano, non devono cambiare per sbaglio.
- Dopo ogni modifica, un confronto prima/dopo su tutte le aziende.

**Fase 7. Estensione e notte**
- Una sola catena notturna, in ordine: SEC → laboratorio → controlli → motore → sito. Dentro anche `segmenti.py`.
- Ogni giorno un rapporto con le anomalie nuove. Il campione si allarga solo quando le aziende campione tengono.

## Monte Carlo (20/12/2026)
- Nella scheda c'è la sezione "Diecimila rotte". Il browser rifà 10.000 volte il modello a 10 anni con ipotesi estratte a caso. Parametri in `binnacle/montecarlo.py`, calcolati di notte da `batch.py`.
- Usa la stessa logica di `mcAuto` del foglio Master Console, ma senza le stime degli analisti. Il centro di ogni ipotesi è il modello della scheda; l'incertezza viene dalla storia dei 10-K, con misure robuste.
- Errore nei dati trovato strada facendo: per COST il 2015 ha i ricavi di un trimestre (26 miliardi invece di circa 116). Va aggiunto ai controlli automatici (Fase 3: salti anomali da un anno all'altro).

## Aziende campione (approvate il 20/12/2026)
AAPL (esercizio a settembre), MSFT (esercizio a giugno), KO (partecipazioni), COST (52/53 settimane, leasing), HD (leasing), NKE (esercizio a maggio), MCD (affiliati, leasing), ADBE (esercizio a novembre, acquisizioni), GOOGL (R&S), META (R&S), ORCL (debito, acquisizioni, voto basso), PEP (partecipazioni), JNJ (scissione di Kenvue), LOW e SBUX (patrimonio netto negativo), AMD (acquisizione di Xilinx).

## Dicembre 2026: controlli e rendiconto
- Controlli automatici (binnacle/controlli.py): stato patrimoniale in pareggio, utile netto uguale tra conto economico e rendiconto, ricavi con salti isolati (meno della metà o più del doppio di entrambi gli anni vicini). Ogni anno con un controllo fallito toglie un punto (al massimo 2). Oggi: 0 falliti su tutte le aziende.
- Pagine R scartate se i valori sono meno della metà o più del doppio degli anni vicini (altro periodo): toglie il 2015 di COST letto da un trimestre.
- Rendiconto finanziario spezzato in due tabelle nel 10-K (PEP, JNJ, META, AMD): l'estrattore unisce la tabella successiva solo se contiene voci di rendiconto. Prova su 16 aziende × 3 10-K: stesse voci del lettore XBRL, 0 differenze di valore.
- PEP e PFE 2016: la segnalazione NON era un segnale vero. PFE: gli investimenti a breve finivano nel capex (corretto con la regola generale). PEP: alcune uscite del circolante hanno il segno sbagliato (ancora aperto).
- Acquisizioni e partecipazioni: azienda controllata = acquisizione; quota senza controllo = partecipazione, fuori da capex, acquisizioni e capitale operativo. Regola in `regole/partecipazioni.json`; dove il 10-K unisce le due cose in una riga, la divisione sta in `binnacle/letture_10k.json` con frase e link. Se il 10-K non dà l'importo non si divide: resta un avviso. Ogni nuovo 10-K con riga mista va letto e aggiunto lì.
