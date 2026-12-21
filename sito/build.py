import json,glob,os
# Costruisce web/index.html: pagina unica con dati, stile e codice dentro (sito Binnacle, versione 2).
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));H=os.path.dirname(os.path.abspath(__file__));W=os.path.join(R,'web')
recs={os.path.basename(f)[:-5]:json.load(open(f)) for f in glob.glob(W+'/*.json') if not f.endswith('dati.json')}
idx=json.load(open(W+'/dati.json'))
# Conto economico dell'ultimo 10-K (per il grafico dei flussi): letto da data/sec_TK.json, senza scriverci.
import re
def g(i,*ks):
    for k in ks:
        v=i.get(k)
        if isinstance(v,(int,float)) and v: return v/1e6
    return None
def ce(tk,rec):
    f=R+'/data/sec_'+tk+'.json'
    if not os.path.exists(f): return None
    d=json.load(open(f)); st=d.get('storico') or {}
    if not st: return None
    y=max(st); i=st[y].get('i') or {}
    if re.search(r'bank|insur|savings|credit',(d.get('sic_descrizione') or ''),re.I): return None
    rev=g(i,'revenues','revenuefromcontractwithcustomerexcludingassessedtax','regulatedandunregulatedoperatingrevenue')
    if not rev: return None
    op=g(i,'operatingincomeloss')
    if op is None:
        m=[x for x in rec.get('motore',[]) if x['riga']==10]
        op=m[0]['v'][0] if m and m[0]['v'] and m[0]['v'][0] is not None else None
    if op is None: return None
    cogs=g(i,'costofrevenue','costofgoodsandservicessold','costofgoodsandserviceexcludingdepreciationdepletionandamortization')
    rd=g(i,'researchanddevelopmentexpense','researchanddevelopmentexpensesoftwareexcludingacquiredinprocesscost','researchanddevelopmentexpenseexcludingacquiredinprocesscost')
    sm=g(i,'sellingandmarketingexpense','marketingandadvertisingexpense')
    ga=g(i,'generalandadministrativeexpense')
    sga=g(i,'sellinggeneralandadministrativeexpense')
    voci=[]
    if sm or ga:
        if sm: voci.append(['Vendite e marketing',sm])
        if ga: voci.append(['Spese generali',ga])
    elif sga: voci.append(['Vendite e spese generali',sga])
    if rd: voci.insert(0,['Ricerca e sviluppo',rd])
    tot=rev-op
    if cogs and cogs<tot: base=cogs
    else: base=None
    resto=tot-(base or 0)-sum(v for _,v in voci)
    if resto<-0.02*rev:  # voci incoerenti: si tengono solo costo del venduto + resto
        voci=[]; resto=tot-(base or 0)
    if resto>0.005*rev: voci.append(['Altri costi operativi',resto])
    tax=g(i,'incometaxexpensebenefit'); ni=g(i,'netincomeloss','profitloss')
    return {'a':int(y),'ric':round(rev),'cv':base and round(base),'voci':[[n,round(v)] for n,v in voci],'op':round(op),'tax':tax and round(tax),'un':ni and round(ni)}
for _t,_r in recs.items():
    try:
        _c=ce(_t,_r)
    except Exception:
        _c=None
    if _c: _r['ce']=_c
# Ricavi per linea di prodotto / segmento (binnacle/segmenti.py): si usano solo se tornano con i ricavi dello stesso anno
_sf=os.path.join(R,'data','segmenti.json'); _sg=json.load(open(_sf)) if os.path.exists(_sf) else {}
for _t,_r in recs.items():
    _s,_c=_sg.get(_t),_r.get('ce')
    if _s and _c and _s.get('a')==_c['a'] and abs(_s['totale']-_c['ric'])<=.03*_c['ric']: _c['seg']={'asse':_s['asse'],'voci':_s['voci'],'fonte':_s['fonte']}
_bf=os.path.join(R,'data','blog.json'); _bl=json.load(open(_bf)) if os.path.exists(_bf) else None   # Blog (binnacle/blog.py)
_vf=os.path.join(R,'data','vedetta.json'); _ve=json.load(open(_vf)) if os.path.exists(_vf) else None   # Vedetta (binnacle/vedetta.py)
data=json.dumps({'aggiornato':idx['aggiornato'],'prezzi_del':idx.get('prezzi_del'),'r':recs,'ve':_ve,'bl':_bl},ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
css=open(H+'/app.css').read()+open(H+'/spese.css').read()+open(H+'/vedetta.css').read()+open(H+'/blog.css').read(); js=open(H+'/app.js').read()+'\n'+open(H+'/spese.js').read(); gz=open(H+'/ginzu.js').read().split("if(typeof module")[0]
TESTA='<!DOCTYPE html>\n<html lang="it">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Binnacle</title>\n<link rel="icon" href="data:image/svg+xml,%3Csvg%20viewBox%3D%220%200%2064%2064%22%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%3E%3Ctext%20x%3D%2228%22%20y%3D%2254%22%20text-anchor%3D%22middle%22%20font-family%3D%22Cormorant%20Garamond%2CGeorgia%2Cserif%22%20font-weight%3D%22600%22%20font-size%3D%2258%22%20fill%3D%22%2312302A%22%3EB%3C/text%3E%3Cpath%20d%3D%22M50%204L51.8%2011.2L59%2013L51.8%2014.8L50%2022L48.2%2014.8L41%2013L48.2%2011.2Z%22%20fill%3D%22%23C9A24E%22/%3E%3C/svg%3E">\n<meta name="claude:search" content="Binnacle è un prototipo di piattaforma finanziaria che valuta aziende americane con i dati ufficiali dei bilanci 10-K. Si parte da una pagina con una grande sfera-bussola e una mappa che confronta il ROIC a dieci anni con il rapporto prezzo/valore, si filtra la lista delle aziende e si apre la scheda di ciascuna, con un grafico scuro di NOPAT e capitale, le valutazioni automatiche e un modello da regolare. Stile chiaro grigio caldo con inchiostro verde scuro.">\n<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Albert+Sans:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&family=Barlow+Condensed:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=UnifrakturMaguntia&family=Playfair+Display:ital,wght@0,700;0,900;1,400&display=swap" rel="stylesheet">\n'
CORPO='\n<script>new MutationObserver(()=>{for(const c of document.querySelectorAll(\'.stack td:not([data-l])\')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest(\'table\').rows[0].cells[i]?.textContent||\'\'}}).observe(document,{childList:true,subtree:true})</script>\n</head>\n<body>\n<header>\n  <a class="logo" href="index.html" aria-label="Binnacle, torna alla home"><svg viewBox="0 0 64 64" aria-hidden="true"><text x="28" y="54" text-anchor="middle" font-family="Cormorant Garamond,Georgia,serif" font-weight="600" font-size="58" fill="#F4ECD6">B</text><path d="M50 4L51.8 11.2L59 13L51.8 14.8L50 22L48.2 14.8L41 13L48.2 11.2Z" fill="#F2D28B"/></svg><span class="wm">Binnacle</span></a>\n  <nav id="nav" aria-label="Sezioni">\n    <a href="#mercato" data-p="mappa">Ponte</a>\n    <a href="#vedetta" data-p="vedetta">Vedetta</a>\n    <a href="#metodo" data-p="metodo">Metodo</a>\n    <a href="#notizie" data-p="notizie">Notizie</a>\n    <a href="#blog" data-p="blog">Blog</a>\n    <a href="#diario" data-p="diario">Diario</a>\n    <a href="#spese" data-p="spese">Finanze</a>\n  </nav>\n  <div class="find"><input id="q" type="search" placeholder="Cerca un\'azienda" aria-label="Cerca un\'azienda per nome o ticker" autocomplete="off"><div id="sug" role="listbox"></div></div>\n</header>\n<main id="main"><p id="load">Carico i dati delle aziende…</p></main>\n<footer class="band deep"><div class="in"><p><b>Binnacle</b> · prototipo privato. Dati dai bilanci 10-K depositati alla SEC; prezzi di mercato giornalieri. Non è consulenza finanziaria.</p><p class="soft" id="agg"></p></div></footer>\n'
html=TESTA+'<style>\n'+css+'</style>'+CORPO+'<script>const BINNACLE_DATI='+data+';\n'+gz+'\n</script>\n<script>\n'+js+'</script>\n</body>\n</html>\n'
open(W+'/index.html','w').write(html); print(len(html))

# Home d'ingresso (web/index.html) e piattaforma (web/app.html)
import re
os.replace(W+'/index.html',W+'/app.html')
def nm(s): return re.sub(r"(^|[\s\-&(.])(\w)",lambda m:m.group(1)+m.group(2).upper(),re.sub(r'\s*/\w+/?\s*$','',s).lower())
C={}
for t in ['ADBE','KO','MSFT','NKE','COST']:
    r=recs.get(t)
    if not r or not r.get('ginzu'): continue
    C[t]={'nome':nm(r['nome']),'prezzo':r['prezzo'],'g':r['ginzu'],'p':r['punteggio'],'roic10':r['roic10'],
          'roic':[s['roic'] or 0 for s in reversed(r['serie'])],'val':r['valutazione'].get('valore_per_azione'),
          'an':sum(s['anomalia'] for s in r['serie']),'irr':(r.get('rendimento') or {}).get('irr') or 0}
home=open(H+'/home.html').read().replace('/*GINZU*/',gz).replace('/*DATI*/',json.dumps(C,ensure_ascii=False).replace('</','<\\/'))
open(W+'/index.html','w').write(home); print('home',len(home))
