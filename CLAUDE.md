# Binnacle – regole di lavoro sui dati

## Principio
- **Regole generali, mai correzioni per singola azienda.** Un errore trovato su un'azienda è un tipo di errore: prima si misura su tutte, poi si scrive una regola valida per tutte, poi si ricalcolano tutte.
- Solo dati ufficiali dei 10-K e 10-Q. Nessuna stima. Se il documento non dà il numero, il campo resta vuoto o compare un avviso.
- Ordine: misura → regola → prova sui casi noti → prova su tutte → invio solo con l'ok dell'utente. `estrattore_sec.py`, `impronte/` e `rapporti/` non si modificano.
- `binnacle/letture_10k.json` non contiene correzioni: contiene importi scritti nelle note dei 10-K, con frase e link, dove una riga ufficiale unisce cose diverse. La regola che li usa è una sola.

## Azienda nuova, o numero che non convince
1. `python3 binnacle/diagnosi.py TK` (senza TK: tutte) elenca i problemi di tipo già noto.
2. Trovare il tipo nella tabella e applicare la regola che esiste già.
3. Se il tipo è nuovo: regola generale, controllo in `diagnosi.py`, riga nella tabella.

## Problemi già risolti
| Segnale | Causa | Regola |
|---|---|---|
| Capex troppo alto | investimenti finanziari o partecipazioni contati come impianti | esclusioni in `fg2CapexInv_` (`binnacle/js/FG2Dati_v13.txt`) |
| ROIC troppo basso, partecipazioni assenti | righe di bilancio con nomi diversi | `regole/partecipazioni.json`, `binnacle/partecipazioni.py` |
| Acquisizioni miste a partecipazioni | un'unica riga nel rendiconto | controllo = acquisizione, quota senza controllo = partecipazione; importo dalle note, altrimenti avviso |
| Acquisizioni mancanti | più righe di acquisto, letta solo la prima | si sommano tutte |
| Residuo anomalo con titoli rivalutati | rivalutazione contata due volte | si toglie dall'OCI quella dei titoli già esclusi dal capitale |
| Utile ante imposte vuoto | nome della voce insolito | riga che, meno le imposte, dà l'utile netto (`binnacle/voci_annuali.py`) |
| Ammortamenti vuoti o troppo alti | nome insolito, o beni dati in leasing inclusi | stessi beni del capex: la quota leasing si toglie |
| Trimestri che non fanno l'anno, vuoti o vecchi | l'archivio SEC non ha le voci proprie dell'azienda | 10-Q originali (`binnacle/trimestri_10q.py`); 4° trimestre = anno meno nove mesi |
| Rendiconto che non si ricompone, circolante col segno sbagliato | segno indovinato dal nome della riga | segni dichiarati dall'azienda nel file di calcolo del 10-K (`binnacle/segni_ufficiali.py`), validi solo se il flusso operativo torna; se il file di un anno è incompleto, quelli degli altri 10-K della stessa azienda |
| Reinvestimento gonfio in chi produce film o programmi | spesa per contenuti nel circolante, ammortamento in un'altra riga | si conta il netto (`binnacle/segni_ufficiali.py`) |
| Titoli o cassa vincolata nel circolante | la riga si chiama "variazione di…" ma è finanziaria | esclusi dal circolante operativo |
| Debito troppo basso, ROIC e valore troppo alti | nome della riga di debito non riconosciuto | la riga si riconosce dal tipo, totali e parti contati una volta (`binnacle/debito.py`); confronto col debito dichiarato alla SEC in `diagnosi.py` |
| Gruppi con una società finanziaria propria (auto, macchine) | debito industriale e finanziario divisi nel bilancio | conta solo il debito industriale: gli interessi della finanziaria sono già nei costi operativi. Importi in `letture_10k.json`, chiave `debito_industriale` |
| Bilancio quasi vuoto | letta la pagina sbagliata del 10-K | senza totale attivo non è un bilancio: si usa quello stampato (`completa_storico`) |
| Patrimonio senza quote di terzi | riga separata nel 10-K | si sommano solo se attivo meno passivo conferma (`minoranze_nel_patrimonio`) |
| Utile netto contato due volte, o segno opposto allo stampato | errore nel file di calcolo dell'azienda | si corregge solo se poi il flusso operativo torna (`segni_ufficiali.py`) |
| Leasing finanziario contato due volte | sta già dentro la riga del debito e il convertitore lo aggiunge | la riga la dichiara il 10-K (etichetta «FinanceLeaseLiability…StatementOfFinancialPosition», letta da `segni_ufficiali.py`); se sta nel debito non si aggiunge (`debito.py`); se la dichiarazione manca o è divisa, avviso in `diagnosi.py` |

## Errori da non ripetere
- Non chiamare "segnale vero" un'anomalia prima di aver riaperto il 10-K.
- Il segno o il significato di una riga non si indovina dal nome se esiste una fonte ufficiale che lo dichiara.
- Un totale che torna non basta: confrontare anche con una seconda fonte.
- Banche e assicurazioni: ricavi, capex e investimenti hanno un altro significato, le regole industriali non si applicano.
- Verso la SEC una richiesta alla volta: troppe insieme vengono rifiutate (errore 429) e la lettura resta incompleta.
- Un ROIC molto alto o un capitale negativo non è un pregio dell'azienda finché non si è controllato che debito e patrimonio siano stati letti.
