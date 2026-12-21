# Fase 0 — fotografia dei dati (sola lettura)

Generata il 20/12/2026 dai file `data/sec_*.json` (estrattore notturno) e `web/*.json` (motore). Nessun file del motore è stato toccato.

## In sintesi
- Aziende con dati SEC: **59**. Con almeno 10 anni: **9**. Lo storico parte dal 2015 (`ANNI` in `estrattore_sec.py`).
- TTM già calcolato dall'estrattore (`ttm_da_fatti`, dai 10-Q): **53** aziende. **Non è ancora usato** da motore e sito.
- Aziende con almeno un anno preso da un 10-K **successivo** (dato riesposto, il proprio non letto): **56**. Con la decisione "10-K originale" vanno riletti dal 10-K proprio.
- Fuori perimetro per il motore: **22**.
- Trimestri singoli (ultimi 4 quarter): **non presenti**.
- Storico oltre il 2015: **non presente**. FMP non ancora provato da qui: la chiave `FMP_KEY` è un segreto di GitHub, non è in questa sessione.

## Per azienda

| Ticker | SIC | Dal | Al | Anni | Anni da 10-K successivo | Riesposizioni | TTM | Avvisi | Affidabilità | Perimetro |
|---|---|---|---|---|---|---|---|---|---|---|
| AAPL | 3571 | 2017 | 2026 | 10 | 2 | 4 | no | 8 | 7 |  |
| ABT | 2834 | 2017 | 2025 | 9 | 2 | 0 | sì | 7 | 10 |  |
| ADBE | 7372 | 2017 | 2025 | 9 | 2 | 2 | sì | 8 | 10 |  |
| AIG | 6331 | 2017 | 2025 | 9 | 2 | 51 | sì | 10 | 3 | fuori |
| AMD | 3674 | 2017 | 2025 | 9 | 2 | 11 | sì | 13 | 9 |  |
| AMT | 6798 | 2017 | 2025 | 9 | 2 | 14 | sì | 13 | 6 | fuori |
| AMZN | 5961 | 2017 | 2025 | 9 | 2 | 11 | sì | 8 | 10 |  |
| BA | 3721 | 2016 | 2025 | 10 | 2 | 0 | sì | 7 | 4 | fuori |
| BABA | 7389 | - | - | 0 | 0 | 0 | no | 2 | - |  |
| BAC | 6021 | 2016 | 2025 | 10 | 2 | 0 | sì | 7 | 0 | fuori |
| BRK-B | 6331 | 2017 | 2025 | 9 | 2 | 14 | sì | 5 | 1 | fuori |
| CAT | 3531 | 2017 | 2025 | 9 | 2 | 2 | sì | 8 | 9 |  |
| COP | 2911 | 2020 | 2025 | 6 | 2 | 0 | sì | 9 | 6 | fuori |
| COST | 5331 | 2018 | 2026 | 9 | 2 | 0 | sì | 8 | 9 |  |
| CRM | 7372 | 2018 | 2025 | 8 | 2 | 54 | sì | 10 | 10 |  |
| CVX | 2911 | 2017 | 2025 | 9 | 2 | 4 | sì | 8 | 6 | fuori |
| DAL | 4512 | 2015 | 2025 | 11 | 2 | 31 | sì | 8 | 4 | fuori |
| DIS | 7990 | 2017 | 2026 | 10 | 2 | 0 | no | 10 | 9 |  |
| DUK | 4931 | 2017 | 2025 | 9 | 2 | 9 | sì | 8 | 9 |  |
| ETSY | 7389 | 2017 | 2025 | 9 | 2 | 0 | sì | 7 | 3 |  |
| F | 3711 | 2017 | 2025 | 9 | 2 | 0 | sì | 7 | 0 | fuori |
| GE | 3600 | 2017 | 2025 | 9 | 2 | 60 | sì | 8 | 5 |  |
| GM | 3711 | 2017 | 2025 | 9 | 2 | 0 | sì | 7 | 4 | fuori |
| GOOGL | 7370 | 2017 | 2025 | 9 | 2 | 6 | sì | 9 | 10 |  |
| HD | 5211 | 2017 | 2025 | 9 | 2 | 1 | sì | 10 | 10 |  |
| INTC | 3674 | 2017 | 2025 | 9 | 2 | 11 | sì | 9 | 6 | fuori |
| JNJ | 2834 | 2017 | 2025 | 9 | 2 | 19 | sì | 9 | 10 |  |
| JPM | 6021 | 2016 | 2025 | 10 | 2 | 6 | sì | 9 | 3 | fuori |
| KO | 2080 | 2017 | 2025 | 9 | 2 | 1 | sì | 10 | 9 |  |
| LLY | 2834 | 2017 | 2025 | 9 | 2 | 12 | sì | 11 | 8 |  |
| LOW | 5211 | 2017 | 2025 | 9 | 2 | 2 | sì | 10 | 9 |  |
| MCD | 5812 | 2015 | 2025 | 11 | 2 | 5 | sì | 12 | 9 |  |
| META | 7370 | 2017 | 2025 | 9 | 2 | 1 | sì | 7 | 10 |  |
| MSFT | 7372 | 2018 | 2026 | 9 | 2 | 2 | sì | 7 | 9 |  |
| NEE | 4911 | 2017 | 2025 | 9 | 2 | 2 | sì | 7 | 8 |  |
| NFLX | 7841 | 2017 | 2025 | 9 | 2 | 5 | sì | 8 | 7 |  |
| NKE | 3021 | 2018 | 2026 | 9 | 2 | 0 | sì | 7 | 10 |  |
| NVDA | 3674 | 2018 | 2026 | 9 | 2 | 13 | sì | 8 | 8 |  |
| O | 6798 | 2017 | 2025 | 9 | 2 | 2 | sì | 9 | 5 | fuori |
| ORCL | 7372 | 2018 | 2026 | 9 | 2 | 3 | sì | 8 | 5 |  |
| PEP | 2080 | 2017 | 2025 | 9 | 2 | 3 | sì | 8 | 10 |  |
| PFE | 2834 | 2018 | 2025 | 8 | 2 | 6 | sì | 8 | 10 |  |
| PG | 2840 | 2016 | 2026 | 11 | 2 | 0 | sì | 7 | 10 |  |
| PLD | 6798 | 2017 | 2025 | 9 | 2 | 2 | sì | 9 | 6 | fuori |
| PLTR | 7372 | 2020 | 2025 | 6 | 2 | 3 | sì | 7 | 4 | fuori |
| RIVN | 3711 | 2019 | 2025 | 7 | 2 | 0 | sì | 7 | 0 | fuori |
| SBUX | 5810 | 2017 | 2026 | 10 | 2 | 9 | no | 9 | 9 |  |
| SNOW | 7372 | 2019 | 2026 | 8 | 3 | 0 | sì | 7 | 3 | fuori |
| T | 4813 | 2017 | 2025 | 9 | 2 | 32 | sì | 10 | 8 |  |
| TGT | 5331 | 2017 | 2025 | 9 | 4 | 0 | sì | 7 | 10 |  |
| TSLA | 3711 | 2017 | 2025 | 9 | 2 | 23 | sì | 10 | 3 | fuori |
| TSM | 3674 | - | - | 0 | 0 | 0 | no | 3 | - |  |
| UBER | 7389 | 2017 | 2025 | 9 | 2 | 5 | sì | 10 | 2 | fuori |
| UNH | 6324 | 2017 | 2025 | 9 | 2 | 1 | sì | 8 | 4 | fuori |
| UPS | 4210 | 2017 | 2025 | 9 | 2 | 4 | sì | 9 | 10 |  |
| VZ | 4813 | 2018 | 2025 | 8 | 2 | 3 | sì | 8 | 10 |  |
| WFC | 6021 | - | - | 0 | 0 | 0 | no | 4 | 1 | fuori |
| WMT | 5331 | 2018 | 2026 | 9 | 2 | 4 | sì | 7 | 10 |  |
| XOM | 2911 | 2017 | 2025 | 9 | 2 | 4 | sì | 10 | 6 | fuori |
