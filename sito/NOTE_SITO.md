# Sito Binnacle — punto di ripartenza (20/12/2026)

Lavoro sul branch `claude/youthful-edison-diifcg` (non ancora unito a main: il sito su main è quello vecchio).

## Come è fatto
- `sito/home.html` → la home d'ingresso. `sito/build.py` la mette in `web/index.html` (con i dati di 5 aziende e Ginzu).
- `sito/app.js` + `sito/app.css` → la piattaforma. `build.py` la mette in `web/app.html` (mappa, schede azienda, metodo, diario).
- `web/index.html` e `web/app.html` sono generati: si rifanno con `python sito/build.py` (lo fa anche il calcolo giornaliero).

## Home: sezioni fatte
1. **0 m** · mare notturno in WebGL visto dal binocolo (la nebbia si apre nelle lenti, appare la rotta verso il faro). Versione calma: apertura lenta, nebbia uniforme, mirino pulito.
2. **−10 m** · guida alla fauna finanziaria (squalo, pesce pagliaccio, medusa) + riquadro "La bussola" (rosa dei venti in ottone, tre principi).
3. **−50 m** · regata: conto alla rovescia, barche che corrono (scala logaritmica delle distanze), podio, interruttore commissioni del fondo (1,8%, ipotesi), grafico in euro/log con aree, valori anno per anno e barche da nascondere.
4. **−200 m** · Quanto vale?: 5 aziende, scenari Prudente / Dai bilanci / Ottimista, 3 domande, bilancia prezzo-valore, tabella "E se sbagli un po'?".
5. **−500 m** · velo sui dati (3 schede con valori sfocati).
6. **−1000 m** · diario (3 articoli "prossimamente") e fondale.
- Stacchi a onda animati tra le sezioni, sfondo diverso per ogni profondità, numero di profondità in filigrana.

## Marchio
- Logo scelto: **B2** (B in serif Cormorant Garamond + stella polare in oro), nome "Binnacle" in Instrument Serif. Anche come icona della scheda del browser.
- Prove di logo: artifact privato "Binnacle · Prove di logo".
- Prototipo completo: artifact privato "Binnacle" (index.html = home, app.html = piattaforma).

## Prossimi passi possibili
- Rifare allo stesso livello la piattaforma: mappa, scheda azienda, metodo.
- Sezioni −500 m (velo) e −1000 m (diario) ancora da rifinire.
- Blog e foglio spese.
- Unire il branch a main quando la home è approvata.
- Repo privato: prima serve FG2Dati_v14 con token (oggi legge le impronte da raw.githubusercontent senza autenticazione).

## Aggiornamento 20/12/2026
- Mercato = pagina indice a riquadri (#mercato); pagine #occasioni ed #elenco. #mappa resta valido.
- Nuove pagine: #notizie (aziende, macro, geopolitica) e #diario (metodo, modelli, tesi). Articoli in `ARTICOLI` (app.js): `stato` 'pubblicato' o 'in preparazione' (anteprime). Collegamenti: `az` (ticker) e `c` (concetti).
- Metodo: sezioni "I concetti" (`CONCETTI`, link #metodo/<id>) e "Le fonti" (`FONTI`, link #metodo/f-<id>), prese dall'archivio binnacle-sapere.
- Collegamenti: scheda (riquadro "Da leggere" e link "→" ai concetti), Mercato e Elenco (pulsanti "Nota"), Occasioni, home (diario).
- Per pubblicare un articolo: in ARTICOLI metti stato 'pubblicato', data e `testo`.

## Aggiornamento 20/12/2026 (sera): pagine riassuntive
- Mercato, Metodo, Notizie e Diario sono pagine **riassuntive**: riquadri brevi con pulsanti verso le pagine complete.
  - Metodo: `#metodo` riassunto (`metodoHub`), `#metodo/tutto` pagina completa; `#metodo/<concetto>`, `#metodo/fonti`, `#metodo/concetti`, `#metodo/domande` aprono la pagina completa al punto giusto.
  - Notizie: `#notizie` riassunto (`notizieHub`), `#notizie/tutte` archivio; `#notizie/tutte-<categoria>` archivio già filtrato; `#notizie/<id>` apre l'archivio sull'articolo.
  - Diario: `#diario` è il portolano (scaffale dei tomi + riquadri dei pilastri, `diarioHub`), `#diario/tutto` il portolano completo; `#diario/p-<pilastro>` e `#diario/<id>` aprono il punto giusto.
- Diario = pagine che non scadono (metodo, modelli, tesi): stile "portolano", non stile rapporto. Le notizie restano in stile rapporto.

## Aggiornamento 20/12/2026: Finanze (#spese)
- La scheda "Spese · presto" diventa **Finanze**: foglio di finanza personale. Sorgenti `sito/spese.js` (markup `SPESE_HTML` + `speseInit()`) e `sito/spese.css` (tutto sotto `.fp`); `build.py` li accoda ad app.js e app.css.
- Si scrive che spesa è, importo e data (modificabile, il mese si sceglie dalla data). La categoria la propone `indovina()`: prima una descrizione già usata, poi le parole chiave `KW` (ordine = priorità), poi le parole delle spese passate. Toccare una categoria la impone.
- I dati restano nel browser (`localStorage`, chiave `binnacle-foglio-v1`); all'inizio ci sono dati di esempio inventati, dichiarati in pagina.

## Aggiornamento 20/12/2026: Mercato diventa Ponte
- La prima pagina della piattaforma si chiama **Ponte** (menu e briciole). Route invariate: `#mercato` (e il nuovo alias `#ponte`) portano a `mappa()`.
- In testa: data del giorno e quattro numeri (aziende, valutate, sotto il valore, bilanci affidabili).
- `inEvidenza()`: l'occasione in evidenza, scelta in automatico come la più scontata tra le aziende con punteggio 7 o più. Mostra prezzo contro valore Autopilota e Ancora con la zona sotto 2/3 del valore, affidabilità, rendimento atteso, costo del capitale e il ROIC anno per anno dalla `serie`.
