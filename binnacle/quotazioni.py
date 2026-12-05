"""Aggiorna binnacle/quotes_AAAA-MM-GG.json (prezzo, capitalizzazione in mln) per i ticker in data/, via FMP. Serve la variabile FMP_KEY; senza, non fa nulla (si usano le ultime quotazioni salvate)."""
import os, sys, glob, json, datetime, urllib.request
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(H)
key = os.environ.get('FMP_KEY')
if not key: print('FMP_KEY assente: quotazioni invariate'); sys.exit(0)
tks = sorted(os.path.basename(f)[4:-5] for f in glob.glob(f'{R}/data/sec_*.json'))
out = {}
for tk in tks:
    try:
        u = f'https://financialmodelingprep.com/stable/quote?symbol={tk}&apikey={key}'
        d = json.load(urllib.request.urlopen(u, timeout=30))[0]
        out[tk] = [d['price'], d['marketCap'] / 1e6]
    except Exception as e: print('manca', tk, e)
if len(out) >= 0.8 * len(tks):
    json.dump(out, open(f'{H}/quotes_{datetime.date.today().isoformat()}.json', 'w')); print('quotazioni', len(out))
else: print('troppe mancanti: quotazioni invariate')
