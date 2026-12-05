import json,glob,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));H=os.path.dirname(os.path.abspath(__file__));W=os.path.join(R,'web')
recs={os.path.basename(f)[:-5]:json.load(open(f)) for f in glob.glob(W+'/*.json') if not f.endswith('dati.json')}
idx=json.load(open(W+'/dati.json'))
data=json.dumps({'aggiornato':idx['aggiornato'],'prezzi_del':idx.get('prezzi_del'),'r':recs},ensure_ascii=False,separators=(',',':'))
css=open(H+'/app.css').read(); js=open(H+'/app.js').read(); gz=open(H+'/ginzu.js').read().split("if(typeof module")[0]
html='''<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Binnacle</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Newsreader:opsz,wght@6..72,500;6..72,600&display=swap" rel="stylesheet">
<style>'''+css+'''</style></head><body>
<header><h1 onclick="location.hash='home'" title="Torna alla bussola">Bin<span>nacle</span></h1><p id="agg"></p><div class="tsel" id="tsel"><label for="tk">Titolo</label><select id="tk"></select></div></header>
<div class="wrap"><nav id="nav" aria-label="Pagine"></nav><main id="main"></main></div>
<script>const D='''+data+''';
'''+gz+'''
'''+js+'''</script></body></html>'''
open(W+'/index.html','w').write(html); print(len(html))
