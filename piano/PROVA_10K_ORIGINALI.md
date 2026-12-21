# Prova: ogni anno dal suo 10-K originale (20/12/2026)

Prova fatta solo nella cartella di lavoro, sulle 16 aziende campione. Nel repo non è cambiato niente: `estrattore_sec.py` è intatto.

## Il problema
- L'estrattore legge i prospetti solo dai 10-K in formato **iXBRL**, che le aziende usano dal 2019 circa.
- I 10-K più vecchi non hanno l'iXBRL, quindi non li legge. Per questo quegli anni arrivano dal 10-K successivo, dove sono già riesposti (56 aziende su 59).

## La soluzione provata
- Un nuovo lettore, `prospetti_da_xbrl`. Per i 10-K senza iXBRL legge i tre prospetti dai **file XBRL ufficiali allegati allo stesso 10-K**: il file dei dati, il file di presentazione `_pre.xml` e il riepilogo `FilingSummary.xml`.
- Il risultato ha lo stesso formato del lettore iXBRL: anno → conto economico, stato patrimoniale e rendiconto, voci nell'ordine del prospetto, solo totali consolidati.
- Quali voci stanno in quale prospetto lo dice il filing stesso: nessuna regola per singola azienda.
- Si leggono tutti i 10-K dal 2009 in poi, non più solo gli ultimi 10.

## Risultati
| | Oggi | Con la soluzione |
|---|---|---|
| Anni dal proprio 10-K (azienda tipica) | 7 (2019–2025) | **16–17 (2010–2026)** |
| Anni presi da un 10-K successivo | 2 per azienda | solo gli anni prima del primo 10-K con XBRL |

- **Coerenza**: su 48 10-K recenti (3 per azienda) che hanno sia l'iXBRL sia i file XBRL, i due lettori danno **gli stessi valori: 0 differenze**. Le sole differenze sono voci in più nel lettore XBRL:
  - voci tra parentesi dello stato patrimoniale (azioni autorizzate o emesse, valore nominale);
  - per PEP e JNJ, la parte finale del rendiconto, compreso il totale dei flussi di finanziamento. Il lettore iXBRL di oggi la perde, perché lì il rendiconto è spezzato su due tabelle.
- **Quadrature**: in tutti gli anni letti dal proprio 10-K, attivo = passivo + patrimonio netto e l'utile netto coincide tra conto economico e rendiconto. **Nessun errore.**
- **Prospetti completi**: tutti e tre presenti in ogni anno dal proprio 10-K, dopo due correzioni generali al riconoscimento del conto economico:
  1. il tipo di prospetto si riconosce dalle voci presentate, anche quando l'utile per azione ha valori solo per classe di azioni (GOOGL);
  2. valgono anche l'utile "disponibile agli azionisti" (ORCL) e l'utile per azione "da attività in continuità" (NKE).
- GOOGL parte dal 2015 perché qui non ho seguito il vecchio CIK di Google Inc. L'estrattore vero lo fa già (`predecessori`).
- META parte dal 2012, l'anno della quotazione.

## Effetto sul motore
- Il motore calcola sui 10 anni più recenti (`N_ANNI = 10` in `binnacle/motore.py`). Gli anni in più restano come storia: i calcoli non cambiano per la lunghezza dello storico.
- Cambiano invece i valori degli anni oggi presi dal 10-K successivo (circa 2017–2018), che diventano quelli originali. Lo misuro con il confronto prima/dopo sul giro completo.

## Proposta di modifica (serve l'ok)
1. In `estrattore_sec.py` aggiungere la funzione `prospetti_da_xbrl`, da usare solo quando un 10-K non ha l'iXBRL. Il file non viene sostituito: la funzione si aggiunge.
2. Leggere tutti i 10-K dal 2009 (oggi `NK10 = 10`) e allargare `ANNI` dal 2009.
3. Usare la stessa regola generale del conto economico anche nel lettore iXBRL, così i due lettori restano uguali.
4. Gli anni che esistono solo come confronto in un 10-K successivo (prima del primo XBRL) restano segnalati come oggi.
5. Un giro completo sulle 59 aziende, con il confronto prima/dopo dei risultati del motore.
