/* ---------- FOGLIO DI FINANZA PERSONALE (#spese) ---------- */
const SPESE_HTML = `<div class="fp"><div class="top"><div class="wrap">
  <h1><small>Binnacle · strumenti</small>Foglio di finanza personale</h1>
  <div class="mesi" aria-label="Mese mostrato"><button id="mPrev" aria-label="Mese precedente">‹</button><b id="mLab" aria-live="polite"></b><button id="mNext" aria-label="Mese successivo">›</button></div>
  <span class="bozza">Prima versione</span>
</div></div>

<div class="wrap">
  <p class="intro">Scrivi che spesa è, quanto e quando: la categoria la sceglie il foglio. <b>All’inizio dentro ci sono dati di esempio inventati</b> per vedere come lavora il foglio. Puoi aggiungere spese, cambiare stipendio e budget, oppure svuotare tutto e partire dai tuoi numeri. I dati restano solo su questo dispositivo.</p>

  <section class="grid g-in">
    <div class="pn">
      <h2><span class="n">01</span>Inserisci una spesa</h2>
      <form class="add" id="fAdd" autocomplete="off">
        <label class="f full">Che spesa è<input type="text" id="iDesc" maxlength="60" placeholder="es. spesa al mercato, viaggio New York, pizza con amici" required></label>
        <label class="f">Importo €<input type="number" id="iImp" min="0.01" step="0.01" inputmode="decimal" placeholder="0,00" required></label>
        <label class="f">Data<input type="date" id="iData" required></label>
        <p class="hint" id="iHint" aria-live="polite">Scrivi che spesa è: la categoria la sceglie il foglio, e puoi sempre cambiarla.</p>
        <div class="full"><span class="f" style="font:600 11px var(--f);letter-spacing:.1em;text-transform:uppercase;color:var(--soft)">Categoria</span><div class="cats" id="iCats" role="group" aria-label="Categoria" style="margin-top:6px"></div></div>
        <div class="full" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><button class="btn" type="submit">Aggiungi spesa</button><span class="msg" id="msg" role="status"></span><span class="leg" style="margin-left:auto"><span><i style="background:var(--ess)"></i>essenziale</span><span><i style="background:var(--dis)"></i>discrezionale</span></span></div>
      </form>
      <h2 style="margin-top:18px">Movimenti del mese <small id="movN"></small></h2>
      <div class="mov" id="movT"></div>
    </div>

    <div class="pn">
      <h2><span class="n">02</span>Entrate, fondo e budget</h2>
      <div class="imp">
        <label class="f">Stipendio netto al mese<input type="number" id="sStip" min="0" step="10"></label>
        <label class="f">Altre entrate al mese<input type="number" id="sAltre" min="0" step="10"></label>
        <label class="f">Fondo di sicurezza oggi<input type="number" id="sFondo" min="0" step="50"></label>
        <label class="f">Fondo: quanti mesi di spese essenziali<input type="number" id="sMesi" min="1" max="24" step="1"></label>
        <label class="f">Mesi per completare il fondo<input type="number" id="sComp" min="1" max="60" step="1"></label>
      </div>
      <details class="bud" open><summary>Budget mensile per categoria</summary><div class="budg" id="sBud"></div></details>
      <div class="tools"><button class="btn sec" id="bEs" type="button">Ricarica l'esempio</button><button class="btn sec" id="bVuota" type="button">Svuota e parti dai tuoi dati</button></div>
    </div>
  </section>

  <section class="kpi" id="kpi" aria-label="Il mese in sintesi"></section>

  <section class="pn" style="margin-top:16px">
    <h2><span class="n">03</span>Da dove arrivano i soldi e dove vanno <small>stesso schema delle schede azienda</small></h2>
    <div class="sk-wrap" id="sankey"></div>
    <p class="nota" id="skNota"></p>
  </section>

  <section class="grid g-2">
    <div class="pn">
      <h2><span class="n">04</span>Categorie: speso, budget e ultimi 6 mesi</h2>
      <div id="cat"></div>
    </div>
    <div class="pn">
      <h2><span class="n">05</span>Dove potresti ridurre</h2>
      <ul class="con" id="con"></ul>
      <h2 style="margin-top:18px">Essenziali, discrezionali, risparmio <small>confronto con la regola 50/30/20</small></h2>
      <div id="reg"></div>
    </div>
  </section>

  <section class="pn" style="margin-top:16px">
    <h2><span class="n">06</span>Lo storico: entrate, spese e risparmio <small>ultimi 7 mesi</small></h2>
    <div id="storico"></div>
  </section>

  <section class="grid g-2">
    <div class="pn">
      <h2><span class="n">07</span>Andamento nel mese <small>speso cumulato e ritmo del budget</small></h2>
      <div id="andam"></div>
      <div id="cal"></div>
    </div>
    <div class="pn">
      <h2><span class="n">08</span>In quali giorni spendi <small>spese variabili, media 6 mesi</small></h2>
      <div id="sett"></div>
      <h2 style="margin-top:18px">Spesa variabile per fascia di importo</h2>
      <div id="fasce"></div>
    </div>
  </section>

  <p class="foot">Foglio di Binnacle. I numeri iniziali sono inventati per mostrare il foglio, non sono dati veri. Il foglio fa solo somme e medie dei dati che inserisci: non è una consulenza finanziaria.</p>
</div></div>`;
function speseInit() {
const CATS = [
  ['casa', 'Casa e affitto', 'e', 1], ['bollette', 'Bollette', 'e', 1], ['spesa', 'Spesa alimentare', 'e', 0], ['trasporti', 'Trasporti', 'e', 0], ['salute', 'Salute', 'e', 0],
  ['ristoranti', 'Ristoranti e bar', 'd', 0], ['svago', 'Svago e viaggi', 'd', 0], ['abbigliamento', 'Abbigliamento', 'd', 0], ['abbonamenti', 'Abbonamenti', 'd', 1], ['altro', 'Regali e altro', 'd', 0]];
const CAT = Object.fromEntries(CATS.map(c => [c[0], { id: c[0], n: c[1], g: c[2], fissa: !!c[3] }]));
const BUD0 = { casa: 750, bollette: 160, spesa: 380, trasporti: 150, salute: 60, ristoranti: 200, svago: 180, abbigliamento: 80, abbonamenti: 65, altro: 80 };
const KEY = 'binnacle-foglio-v1', MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n, d = 0) => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }) + ' €';
const sum = a => a.reduce((s, x) => s + x, 0);
const pad = n => String(n).padStart(2, '0');
const oggi = new Date(), OGGI = `${oggi.getFullYear()}-${pad(oggi.getMonth() + 1)}-${pad(oggi.getDate())}`;
const mk = (y, m) => `${y}-${pad(m + 1)}`;
const addM = (k, d) => { const [y, m] = k.split('-').map(Number); const t = new Date(y, m - 1 + d, 1); return mk(t.getFullYear(), t.getMonth()); };
const giorniM = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const labM = k => { const [y, m] = k.split('-').map(Number); return MESI[m - 1] + ' ' + y; };
const corto = k => MESI[+k.slice(5) - 1].slice(0, 3);

// ---------- dati di esempio (inventati) ----------
function esempio() {
  let s = 20261220; const r = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const rr = (a, b) => Math.round((a + r() * (b - a)) * 100) / 100, mov = []; let id = 1;
  const add = (k, g, imp, cat, desc) => { const d = `${k}-${pad(g)}`; if (d <= OGGI) mov.push({ id: id++, d, imp, cat, desc }); };
  for (let i = 6; i >= 0; i--) {
    const k = addM(mk(oggi.getFullYear(), oggi.getMonth()), -i), n = giorniM(k), mese = +k.slice(5);
    add(k, 1, 750, 'casa', 'Affitto'); add(k, 8, rr(70, 130), 'bollette', 'Luce e gas'); add(k, 18, 29.9, 'bollette', 'Internet');
    if (mese % 2) add(k, 22, rr(30, 45), 'bollette', 'Acqua');
    for (let g = 2; g <= n; g += 3 + Math.floor(r() * 3)) add(k, g, rr(32, 96), 'spesa', r() < .5 ? 'Supermercato' : 'Mercato e forno');
    add(k, 3, 35, 'trasporti', 'Abbonamento bus'); for (let j = 0; j < 3; j++) add(k, 1 + Math.floor(r() * n), rr(38, 62), 'trasporti', 'Benzina');
    if (r() < .7) add(k, 1 + Math.floor(r() * n), rr(15, 70), 'salute', 'Farmacia');
    for (let g = 1; g <= n; g++) { const wd = new Date(+k.slice(0, 4), mese - 1, g).getDay(); if (r() < (wd === 5 || wd === 6 ? .55 : .12)) add(k, g, rr(9, 48), 'ristoranti', wd === 5 || wd === 6 ? 'Cena fuori' : 'Pranzo al bar'); }
    for (let j = 0; j < 2 + Math.floor(r() * 2); j++) add(k, 1 + Math.floor(r() * n), rr(18, 85), 'svago', r() < .5 ? 'Cinema e concerti' : 'Libri e uscite');
    if (mese === 8) add(k, 10, 640, 'svago', 'Vacanza al mare');
    if (r() < .55 || mese >= 11) add(k, 1 + Math.floor(r() * n), rr(35, 110), 'abbigliamento', 'Vestiti');
    add(k, 5, 12.99, 'abbonamenti', 'Streaming'); add(k, 12, 10.99, 'abbonamenti', 'Musica'); add(k, 15, 39, 'abbonamenti', 'Palestra');
    if (mese === 12) for (let j = 0; j < 4; j++) add(k, 5 + Math.floor(r() * 15), rr(30, 95), 'altro', 'Regali di Natale');
    else if (r() < .5) add(k, 1 + Math.floor(r() * n), rr(15, 60), 'altro', 'Varie');
  }
  return { imp: { stip: 2450, altre: 150, fondo: 6500, mesi: 6, comp: 12, bud: { ...BUD0 } }, mov: mov.sort((a, b) => a.d < b.d ? -1 : 1), next: id };
}
let S; try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
if (!S || !S.imp || !Array.isArray(S.mov)) S = esempio();
const salva = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
let MESE = mk(oggi.getFullYear(), oggi.getMonth()), catSel = 'spesa';

// ---------- conti ----------
function conti(k) {
  const mv = S.mov.filter(m => m.d.startsWith(k)), per = {};
  CATS.forEach(c => per[c[0]] = 0); mv.forEach(m => per[m.cat] = (per[m.cat] || 0) + m.imp);
  const ess = sum(CATS.filter(c => c[2] === 'e').map(c => per[c[0]])), dis = sum(CATS.filter(c => c[2] === 'd').map(c => per[c[0]]));
  const ent = (+S.imp.stip || 0) + (+S.imp.altre || 0), tot = ess + dis;
  return { k, mv, per, ess, dis, tot, ent, ris: ent - tot };
}
const precedenti = (k, n) => Array.from({ length: n }, (_, i) => addM(k, -(n - i))).filter(x => S.mov.some(m => m.d.startsWith(x)));
function fondoConti(c) {
  const prev = precedenti(c.k, 6), essMed = prev.length ? sum(prev.map(x => conti(x).ess)) / prev.length : c.ess;
  const obiettivo = essMed * (+S.imp.mesi || 0), manca = Math.max(0, obiettivo - (+S.imp.fondo || 0));
  const quota = manca > 0 ? Math.min(Math.max(c.ris, 0), manca / Math.max(1, +S.imp.comp || 12)) : 0;
  return { essMed, obiettivo, manca, quota, invest: Math.max(0, c.ris - quota) };
}

// ---------- input ----------
$('iData').value = OGGI;
$('iCats').innerHTML = CATS.map(c => `<button type="button" class="${c[2]}" data-c="${c[0]}" aria-pressed="${c[0] === catSel}"><i></i>${c[1]}</button>`).join('');

// ---------- categoria automatica dalla descrizione ----------
const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9&]+/g, ' ').trim();
// parola* = inizio di parola (ristorant* prende ristorante e ristoranti); senza * = parola intera. L'ordine conta: vince la prima categoria che trova.
const KW = [
  ['trasporti', 'benzin* diesel carburant* gasolio rifornimento treno treni trenitalia italo frecciarossa bus autobus pullman flixbus metro metropolitana tram taxi uber parcheggi* autostrad* pedaggi* telepass meccanico tagliando bollo gomme pneumatic* monopattino car sharing carsharing revisione assicurazione auto'],
  ['bollette', 'bollett* luce gas enel eni hera a2a iren acqua internet fibra wifi telefon* cellulare ricarica tim vodafone wind iliad fastweb tari rifiuti energia elettricit* riscaldamento'],
  ['salute', 'farmaci* medic* dentist* visita visite analisi ottic* occhiali lenti ospedal* ticket fisioterapi* psicolog* terapia esami ambulatorio pediatra'],
  ['casa', 'affitto mutuo condominio arredament* ikea mobil* pulizie ferrament* leroy riparazion* idraulico elettricista casa traslocco trasloco elettrodomestic* lavatrice'],
  ['spesa', 'spesa supermercat* mercato esselunga coop conad carrefour lidl eurospin pam despar aldi penny bennet iper* forno panetteri* panific* macelleri* pescheri* frutta verdura fruttivendol* alimentar* salumeri* latte pane uova'],
  ['ristoranti', 'ristorant* pizzeri* pizza bar caffe cappuccino cena cene pranzo pranzi aperitiv* spritz sushi trattori* osteri* kebab gelat* colazion* birr* pub mcdonald* burger* deliveroo glovo justeat just eat piadin* panin* poke enoteca cocktail'],
  ['abbigliamento', 'vestit* scarpe scarpa maglia maglione pantalon* giacca giubbotto cappotto zara h&m abbigliament* borsa camici* jeans intimo calze felpa vestito gonna sneakers stivali'],
  ['svago', 'viagg* vacanz* hotel albergo airbnb booking volo voli aereo ryanair easyjet ita cinema teatro concert* museo musei libr* gioc* videogioc* biglietto biglietti mostra weekend escursion* sci skipass spiaggia stadio partita discoteca festival parco gita'],
  ['abbonamenti', 'abbonament* netflix spotify disney prime dazn sky palestra icloud youtube now chatgpt apple google one audible kindle'],
  ['altro', 'regal* compleann* matrimoni* donazion* beneficenz* veterinari* animal* cane gatto tasse multa commission* lotteria']
].map(([c, w]) => [c, w.split(' ').map(k => k.endsWith('*') ? new RegExp('(^| )' + k.slice(0, -1).replace(/&/g, '\\&')) : new RegExp('(^| )' + k.replace(/&/g, '\\&') + '( |$)'))]);
const STOP = new Set(['della', 'delle', 'dello', 'degli', 'con', 'per', 'tra', 'fra', 'una', 'uno', 'alla', 'alle', 'allo', 'dal', 'dalla', 'nel', 'nella', 'sul', 'sulla']);
function indovina(desc) {
  const d = norm(desc); if (d.length < 2) return null;
  const mem = S.mov.slice().reverse().find(m => norm(m.desc) === d); if (mem) return [mem.cat, 'come l’ultima volta'];
  for (const [c, rs] of KW) if (rs.some(r => r.test(d))) return [c, 'riconosciuta'];
  const voti = {}; d.split(' ').filter(w => w.length >= 4 && !STOP.has(w)).forEach(w => S.mov.forEach(m => { if (norm(m.desc).split(' ').includes(w)) voti[m.cat] = (voti[m.cat] || 0) + 1; }));
  const best = Object.entries(voti).sort((a, b) => b[1] - a[1])[0]; return best ? [best[0], 'dalle tue spese simili'] : null;
}
let manuale = false;
const scegli = c => { catSel = c; $('iCats').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === c)); };
$('iDesc').addEventListener('input', () => {
  if (manuale) return; const g = indovina($('iDesc').value), h = $('iHint');
  if (g) { scegli(g[0]); h.className = 'hint'; h.innerHTML = `Categoria: <b>${CAT[g[0]].n}</b> (${g[1]}). Se non va bene, tocca quella giusta.`; }
  else if ($('iDesc').value.trim().length > 2) { h.className = 'hint no'; h.innerHTML = '<b>Non la riconosco:</b> tocca tu la categoria qui sotto. La prossima volta me la ricordo.'; }
});
$('iCats').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; manuale = true; scegli(b.dataset.c); $('iHint').className = 'hint'; $('iHint').innerHTML = `Categoria: <b>${CAT[b.dataset.c].n}</b> (scelta da te).`; });
$('fAdd').addEventListener('submit', e => {
  e.preventDefault(); const imp = Math.round(parseFloat($('iImp').value) * 100) / 100, d = $('iData').value;
  if (!(imp > 0) || !d) return;
  S.mov.push({ id: S.next++, d, imp, cat: catSel, desc: $('iDesc').value.trim() || CAT[catSel].n }); S.mov.sort((a, b) => a.d < b.d ? -1 : 1); salva();
  $('msg').textContent = `Aggiunta: ${eur(imp, 2)} in ${CAT[catSel].n}`; $('iImp').value = ''; $('iDesc').value = ''; manuale = false; $('iHint').className = 'hint'; $('iHint').textContent = 'Scrivi che spesa è: la categoria la sceglie il foglio, e puoi sempre cambiarla.'; $('iDesc').focus();
  MESE = d.slice(0, 7); render();
});
$('movT').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; S.mov = S.mov.filter(m => m.id !== +b.dataset.del); salva(); render(); $('msg').textContent = 'Spesa eliminata'; });
const imp = [['sStip', 'stip'], ['sAltre', 'altre'], ['sFondo', 'fondo'], ['sMesi', 'mesi'], ['sComp', 'comp']];
function riempiImp() {
  imp.forEach(([i, k]) => $(i).value = S.imp[k]);
  $('sBud').innerHTML = CATS.map(c => `<label for="b-${c[0]}"><span class="dot ${c[2]}"></span>${c[1]}</label><input type="number" id="b-${c[0]}" data-b="${c[0]}" min="0" step="5" value="${S.imp.bud[c[0]] || 0}">`).join('');
}
imp.forEach(([i, k]) => $(i).addEventListener('change', () => { S.imp[k] = Math.max(0, +$(i).value || 0); salva(); render(); }));
$('sBud').addEventListener('change', e => { const b = e.target.dataset.b; if (!b) return; S.imp.bud[b] = Math.max(0, +e.target.value || 0); salva(); render(); });
$('bEs').addEventListener('click', () => { S = esempio(); salva(); riempiImp(); MESE = mk(oggi.getFullYear(), oggi.getMonth()); render(); $('msg').textContent = 'Esempio ricaricato'; });
$('bVuota').addEventListener('click', () => { if (!confirm('Cancellare tutte le spese inserite? Stipendio e budget restano.')) return; S.mov = []; salva(); render(); $('msg').textContent = 'Foglio svuotato: inserisci la tua prima spesa'; });
$('mPrev').addEventListener('click', () => { MESE = addM(MESE, -1); render(); });
$('mNext').addEventListener('click', () => { MESE = addM(MESE, 1); render(); });

// ---------- grafici ----------
const COL = { e: 'var(--ess)', d: 'var(--dis)', ris: 'var(--ris)', inv: 'var(--inv)', fon: 'var(--fon)', ent: 'var(--soft)', def: 'var(--bad)' };
function sankey(c, f) {
  if (!c.mv.length) return '<p class="vuoto">Nessuna spesa in questo mese.</p>';
  const N = [], L = [], nd = (id, lab, col, val, cl) => { N.push({ id, lab, col, val, cl }); return id; };
  nd('stip', 'Stipendio', 0, +S.imp.stip || 0, 'ent'); if (+S.imp.altre) nd('altre', 'Altre entrate', 0, +S.imp.altre, 'ent');
  const def = Math.max(0, -c.ris); if (def) nd('prel', 'Presi dai risparmi', 0, def, 'def');
  nd('tot', 'Disponibile nel mese', 1, c.ent + def, 'ent');
  N.filter(n => n.col === 0).forEach(n => L.push(['' + n.id, 'tot', n.val]));
  if (c.ess) { nd('ess', 'Essenziali', 2, c.ess, 'e'); L.push(['tot', 'ess', c.ess]); }
  if (c.dis) { nd('dis', 'Discrezionali', 2, c.dis, 'd'); L.push(['tot', 'dis', c.dis]); }
  if (c.ris > 0) { nd('ris', 'Risparmio', 2, c.ris, 'ris'); L.push(['tot', 'ris', c.ris]); }
  const soglia = (c.tot + Math.max(c.ris, 0)) * .025;
  ['e', 'd'].forEach(g => {
    const cs = CATS.filter(x => x[2] === g && c.per[x[0]] > 0).sort((a, b) => c.per[b[0]] - c.per[a[0]]);
    let pic = 0; cs.forEach(x => { if (c.per[x[0]] < soglia) pic += c.per[x[0]]; else { nd('c-' + x[0], x[1], 3, c.per[x[0]], g); L.push([g === 'e' ? 'ess' : 'dis', 'c-' + x[0], c.per[x[0]]]); } });
    if (pic) { nd('p-' + g, 'Altre minori', 3, pic, g); L.push([g === 'e' ? 'ess' : 'dis', 'p-' + g, pic]); }
  });
  if (c.ris > 0) { if (f.quota > 0) { nd('fon', 'Fondo di sicurezza', 3, f.quota, 'fon'); L.push(['ris', 'fon', f.quota]); } if (f.invest > 0) { nd('inv', 'Da investire', 3, f.invest, 'inv'); L.push(['ris', 'inv', f.invest]); } }
  const W = 900, X = [118, 330, 545, 708], nw = 12, gap = 10, base = 380, top = 8;
  const tot = Math.max(...[0, 1, 2, 3].map(k => sum(N.filter(n => n.col === k).map(n => n.val))));
  const maxN = Math.max(...[0, 1, 2, 3].map(k => N.filter(n => n.col === k).length)), sc = (base - gap * (maxN - 1)) / tot;
  let H = base;
  [0, 1, 2, 3].forEach(k => { const ns = N.filter(n => n.col === k); ns.forEach(n => { n.h = Math.max(n.val * sc, 2); n.step = Math.max(n.h + gap, k === 3 || k === 0 ? 30 : n.h + gap); }); H = Math.max(H, sum(ns.map(n => n.step)) - gap); });
  [0, 1, 2, 3].forEach(k => { const ns = N.filter(n => n.col === k); let y = top + (H - (sum(ns.map(n => n.step)) - gap)) / 2; ns.forEach(n => { n.x = X[k]; n.y = y; n.o = 0; n.i = 0; y += n.step; }); });
  const by = Object.fromEntries(N.map(n => [n.id, n]));
  const paths = L.map(([a, b, v]) => {
    const s = by[a], t = by[b], h = v * sc, y0 = s.y + s.o, y1 = t.y + t.i; s.o += h; t.i += h;
    const x0 = s.x + nw, x1 = t.x, mx = (x0 + x1) / 2, cl = t.col === 1 ? s.cl : t.cl;
    return `<path d="M${x0},${y0}C${mx},${y0} ${mx},${y1} ${x1},${y1}L${x1},${y1 + h}C${mx},${y1 + h} ${mx},${y0 + h} ${x0},${y0 + h}Z" fill="${COL[cl]}" opacity=".24"><title>${esc(s.lab)} → ${esc(t.lab)}: ${eur(v)}</title></path>`;
  }).join('');
  [0, 3].forEach(k => { let last = -1e9; N.filter(n => n.col === k).forEach(n => { n.ly = Math.max(n.y + n.h / 2 - 3, last + 29); last = n.ly; }); });
  const nodi = N.map(n => {
    const right = n.col === 3, left = n.col !== 3, tx = n.col === 1 ? n.x + nw / 2 : left ? n.x - 8 : n.x + nw + 8, an = left ? 'end' : 'start';
    const ty = n.col === 0 || right ? n.ly : n.col === 1 ? n.y - 20 : n.y + n.h / 2 - 3;
    const lab = `<text x="${tx}" y="${ty}" text-anchor="${n.col === 1 ? 'middle' : an}" class="lab">${esc(n.lab)}</text><text x="${tx}" y="${ty + 14}" text-anchor="${n.col === 1 ? 'middle' : an}" class="val">${eur(n.val)}${n.col >= 2 && c.ent ? ' · ' + Math.round(n.val / c.ent * 100) + '%' : ''}</text>`;
    return `<rect x="${n.x}" y="${n.y}" width="${nw}" height="${n.h}" fill="${COL[n.cl]}" rx="1"><title>${esc(n.lab)}: ${eur(n.val)}</title></rect>${lab}`;
  }).join('');
  return `<svg class="sk" viewBox="0 ${-30} ${W} ${H + top * 2 + 36}" role="img" aria-label="Entrate di ${labM(c.k)} divise tra spese essenziali, discrezionali e risparmio">${paths}${nodi}</svg>`;
}
function spark(vals, cl) {
  const w = 90, h = 24, mx = Math.max(...vals, 1), st = w / Math.max(vals.length - 1, 1);
  const pts = vals.map((v, i) => `${(i * st).toFixed(1)},${(h - 2 - v / mx * (h - 4)).toFixed(1)}`);
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="${COL[cl]}" stroke-width="1.6"/><circle cx="${pts[pts.length - 1].split(',')[0]}" cy="${pts[pts.length - 1].split(',')[1]}" r="2.5" fill="${COL[cl]}"/></svg>`;
}
function categorie(c) {
  const mesi = [...precedenti(c.k, 6), c.k], prev = precedenti(c.k, 6), cs = CATS.map(x => x[0]).sort((a, b) => c.per[b] - c.per[a]);
  const righe = cs.map(id => {
    const x = CAT[id], b = +S.imp.bud[id] || 0, v = c.per[id], mx = Math.max(b, v, 1) * 1.08, over = b && v > b;
    const med = prev.length ? sum(prev.map(k => conti(k).per[id])) / prev.length : 0;
    return `<tr><td><span class="dot ${x.g}"></span>${x.n}</td><td class="num">${eur(v)}</td><td><div class="bb" title="Speso ${eur(v)} su budget ${eur(b)}"><i class="${x.g}${over ? ' over' : ''}" style="width:${(v / mx * 100).toFixed(1)}%"></i>${b ? `<u style="left:${(b / mx * 100).toFixed(1)}%"></u>` : ''}</div></td><td class="num hide" style="color:${over ? 'var(--bad)' : 'var(--soft)'}">${b ? (over ? '+' + eur(v - b) : eur(b - v)) : '—'}</td><td class="sp hide" title="Media 6 mesi: ${eur(med)}">${spark(mesi.map(k => conti(k).per[id]), x.g)}</td></tr>`;
  }).join('');
  return `<table class="ct"><thead><tr><th>Categoria</th><th class="num">Speso</th><th>Rispetto al budget <span style="font-weight:400;text-transform:none;letter-spacing:0">(| = budget)</span></th><th class="num hide">Resta / sfora</th><th class="hide">7 mesi</th></tr></thead><tbody>${righe}</tbody></table>`;
}
function consigli(c, f) {
  const out = [], prev = precedenti(c.k, 6);
  if (!c.mv.length) return '<li class="in">Nessuna spesa in questo mese: inserisci la prima per vedere i consigli.</li>';
  const top = CATS.map(x => x[0]).sort((a, b) => c.per[b] - c.per[a])[0];
  out.push(`<li class="in">La categoria dove spendi di più è <b>${CAT[top].n}</b>: ${eur(c.per[top])}, il ${Math.round(c.per[top] / Math.max(c.tot, 1) * 100)}% delle spese del mese.</li>`);
  CATS.filter(x => (+S.imp.bud[x[0]] || 0) && c.per[x[0]] > S.imp.bud[x[0]]).sort((a, b) => (c.per[b[0]] - S.imp.bud[b[0]]) - (c.per[a[0]] - S.imp.bud[a[0]])).slice(0, 3)
    .forEach(x => out.push(`<li class="al"><b>${x[1]}</b> ha sforato il budget di ${eur(c.per[x[0]] - S.imp.bud[x[0]])} (${eur(c.per[x[0]])} su ${eur(S.imp.bud[x[0]])}).</li>`));
  if (prev.length) {
    const sal = CATS.filter(x => x[2] === 'd' && !x[3]).map(x => { const m = sum(prev.map(k => conti(k).per[x[0]])) / prev.length; return [x, c.per[x[0]] - m, m]; }).filter(z => z[2] > 0 && z[1] > z[2] * .2).sort((a, b) => b[1] - a[1])[0];
    if (sal && !(c.per[sal[0][0]] > (+S.imp.bud[sal[0][0]] || 1e12))) out.push(`<li class="al"><b>${sal[0][1]}</b> è sopra la tua media degli ultimi mesi di ${eur(sal[1])} (media ${eur(sal[2])}).</li>`);
  }
  const ab = c.per.abbonamenti; if (ab) out.push(`<li class="in">Gli <b>abbonamenti</b> costano ${eur(ab, 2)} al mese, cioè ${eur(ab * 12)} l'anno: vale la pena controllare se li usi tutti.</li>`);
  const taglio = c.dis * .2; if (taglio > 0) out.push(`<li class="ok">Se tagli del 20% le spese discrezionali metti da parte <b>${eur(taglio)} al mese</b>, ${eur(taglio * 12)} in un anno.</li>`);
  if (c.ris < 0) out.push(`<li class="al">Questo mese hai speso <b>${eur(-c.ris)} più di quanto entra</b>: la differenza esce dai risparmi.</li>`);
  else if (f.manca > 0) out.push(`<li class="ok">Per il fondo di sicurezza mancano <b>${eur(f.manca)}</b>: con ${eur(f.quota)} al mese lo completi in circa ${Math.ceil(f.manca / Math.max(f.quota, 1))} mesi.</li>`);
  else out.push(`<li class="ok">Il fondo di sicurezza è completo: tutto il risparmio del mese (${eur(c.ris)}) può andare a investimento.</li>`);
  return out.join('');
}
function regola(c) {
  const den = Math.max(c.ent, c.tot, 1), parti = [['Essenziali', c.ess, 'e', 50], ['Discrezionali', c.dis, 'd', 30], ['Risparmio', Math.max(c.ris, 0), 'ris', 20]];
  let x = 0, x2 = 0; const W = 520;
  const tu = parti.map(p => { const w = p[1] / den * W, s = `<rect x="${x}" y="20" width="${w}" height="26" fill="${COL[p[2]]}"><title>${p[0]}: ${eur(p[1])}</title></rect>${w > 60 ? `<text x="${x + 7}" y="38" style="fill:#fff;font-size:12px;font-weight:600">${Math.round(p[1] / den * 100)}%</text>` : ''}`; x += w; return s; }).join('');
  const ri = parti.map(p => { const w = p[3] / 100 * W, s = `<rect x="${x2}" y="76" width="${w}" height="14" fill="${COL[p[2]]}" opacity=".45"/><text x="${x2 + 5}" y="87" style="font-size:10.5px;font-weight:600">${p[3]}</text>`; x2 += w; return s; }).join('');
  return `<svg viewBox="0 0 ${W} 112" role="img" aria-label="Ripartizione delle entrate confrontata con 50/30/20"><text x="0" y="13" class="ax">Il tuo mese</text>${tu}<text x="0" y="70" class="ax">Regola 50/30/20</text>${ri}<g transform="translate(0,106)">${parti.map((p, i) => `<rect x="${i * 130}" y="-8" width="9" height="9" fill="${COL[p[2]]}"/><text x="${i * 130 + 14}" y="0" class="ax">${p[0]} ${eur(p[1])}</text>`).join('')}</g></svg>`;
}
function storico(k) {
  const ms = Array.from({ length: 7 }, (_, i) => addM(k, i - 6)), cs = ms.map(conti);
  const W = 900, H = 230, l = 54, b = 196, mx = Math.max(...cs.map(c => Math.max(c.tot, c.ent)), 1) * 1.12, y = v => b - v / mx * (b - 16), bw = 64, st = (W - l - 20) / ms.length;
  const tick = Math.pow(10, Math.floor(Math.log10(mx))) * (mx / Math.pow(10, Math.floor(Math.log10(mx))) > 5 ? 1 : .5);
  let ax = ''; for (let v = 0; v <= mx; v += tick) ax += `<line x1="${l}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" class="axl" stroke-dasharray="${v ? '2 3' : ''}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${(v / 1000).toLocaleString('it-IT')}k</text>`;
  const col = cs.map((c, i) => {
    const x = l + i * st + (st - bw) / 2, cur = c.k === k, part = c.k === OGGI.slice(0, 7);
    return `<g opacity="${cur ? 1 : .78}"><rect x="${x}" y="${y(c.ess)}" width="${bw}" height="${b - y(c.ess)}" fill="var(--ess)"><title>Essenziali ${eur(c.ess)}</title></rect><rect x="${x}" y="${y(c.tot)}" width="${bw}" height="${y(c.ess) - y(c.tot)}" fill="var(--dis)"><title>Discrezionali ${eur(c.dis)}</title></rect>
      <line x1="${x - 6}" x2="${x + bw + 6}" y1="${y(c.ent)}" y2="${y(c.ent)}" stroke="var(--ink)" stroke-width="2"><title>Entrate ${eur(c.ent)}</title></line>
      <text x="${x + bw / 2}" y="${Math.min(y(c.ent), y(c.tot)) - 7}" text-anchor="middle" style="font:600 12px var(--mono);fill:${c.ris >= 0 ? 'var(--ok)' : 'var(--bad)'}">${c.mv.length ? (c.ris >= 0 ? '+' : '') + eur(c.ris) : ''}</text>
      <text x="${x + bw / 2}" y="${b + 16}" text-anchor="middle" class="ax" style="${cur ? 'font-weight:700;fill:var(--ink)' : ''}">${corto(c.k)}${part ? ' (in corso)' : ''}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Entrate e spese degli ultimi 7 mesi">${ax}${col}</svg><div class="leg" style="margin-top:6px"><span><i style="background:var(--ess)"></i>essenziali</span><span><i style="background:var(--dis)"></i>discrezionali</span><span><i style="background:var(--ink);height:2px"></i>entrate</span><span style="color:var(--ok);font-family:var(--mono)">+ risparmio del mese</span></div>`;
}
function andamento(c) {
  const n = giorniM(c.k), budTot = sum(Object.values(S.imp.bud).map(Number)), corr = c.k === OGGI.slice(0, 7), fino = corr ? +OGGI.slice(8) : (c.k < OGGI ? n : 0);
  const gg = Array.from({ length: n }, (_, i) => sum(c.mv.filter(m => +m.d.slice(8) === i + 1).map(m => m.imp)));
  let cum = 0; const cu = gg.map(v => cum += v);
  const W = 520, H = 210, l = 46, b = 180, mx = Math.max(budTot, cum, 1) * 1.08, x = d => l + (d - 1) / (n - 1) * (W - l - 12), y = v => b - v / mx * (b - 12);
  const linea = cu.slice(0, Math.max(fino, 0)).map((v, i) => `${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const barre = gg.slice(0, fino).map((v, i) => v ? `<rect x="${x(i + 1) - 3}" y="${y(v)}" width="6" height="${b - y(v)}" fill="var(--soft)" opacity=".35"><title>${i + 1} ${MESI[+c.k.slice(5) - 1]}: ${eur(v)}</title></rect>` : '').join('');
  const rit = fino ? cu[fino - 1] / fino * n : 0;
  let ax = ''; [0, .5, 1].forEach(p => { const v = mx / 1.08 * p; ax += `<line x1="${l}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" class="axl" stroke-dasharray="${p ? '2 3' : ''}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${eur(v)}</text>`; });
  [1, 10, 20, n].forEach(d => ax += `<text x="${x(d)}" y="${b + 16}" text-anchor="middle" class="ax">${d}</text>`);
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Spesa cumulata nel mese contro il budget">${ax}${barre}
    <line x1="${x(1)}" y1="${y(0)}" x2="${x(n)}" y2="${y(budTot)}" stroke="var(--gold)" stroke-width="2" stroke-dasharray="6 4"><title>Ritmo del budget: ${eur(budTot)} a fine mese</title></line>
    <polyline points="${linea}" fill="none" stroke="var(--ink)" stroke-width="2.4"/>${fino ? `<circle cx="${x(fino)}" cy="${y(cu[fino - 1])}" r="4" fill="var(--ink)"/><text x="${x(fino) + (fino > n * .7 ? -8 : 8)}" y="${y(cu[fino - 1]) - 8}" text-anchor="${fino > n * .7 ? 'end' : 'start'}" style="font:600 12px var(--mono)">${eur(cu[fino - 1])}</text>` : ''}</svg>`;
  const testo = !fino ? 'Mese non ancora iniziato.' : corr ? `Al giorno ${fino} hai speso ${eur(cu[fino - 1])} contro un budget del mese di ${eur(budTot)}. Al ritmo attuale finiresti il mese a circa <b>${eur(rit)}</b>${rit > budTot ? ', sopra il budget' : ', dentro il budget'}.` : `Mese chiuso a ${eur(cu[n - 1])} contro un budget di ${eur(budTot)} (${cu[n - 1] > budTot ? 'sopra' : 'sotto'} di ${eur(Math.abs(cu[n - 1] - budTot))}).`;
  return `${svg}<div class="leg"><span><i style="background:var(--ink);height:3px"></i>speso cumulato</span><span><i style="background:var(--gold);height:3px"></i>ritmo del budget</span><span><i style="background:var(--soft);opacity:.4"></i>speso nel giorno</span></div><p class="nota">${testo}</p>`;
}
function calendario(c) {
  const [yy, mm] = c.k.split('-').map(Number), n = giorniM(c.k), start = (new Date(yy, mm - 1, 1).getDay() + 6) % 7;
  const gg = Array.from({ length: n }, (_, i) => sum(c.mv.filter(m => +m.d.slice(8) === i + 1 && !CAT[m.cat].fissa).map(m => m.imp))), mx = Math.max(...gg, 1);
  const cell = Array.from({ length: start }, () => '<div class="no"></div>').concat(gg.map((v, i) => { const d = `${c.k}-${pad(i + 1)}`, fut = d > OGGI; return `<div class="${fut ? 'fut' : ''}" style="${v ? `background:color-mix(in srgb,var(--dis) ${Math.round(12 + v / mx * 70)}%,#fff)` : ''}" title="${i + 1}: ${eur(v)} di spese variabili">${i + 1}</div>`; }));
  return `<h2 style="margin-top:16px">Calendario delle spese variabili <small>più scuro = più speso</small></h2><div class="cal">${['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'].map(d => `<div class="h">${d}</div>`).join('')}${cell.join('')}</div>`;
}
function settimana(k) {
  const ms = [...precedenti(k, 6), k], mv = S.mov.filter(m => ms.some(x => m.d.startsWith(x)) && !CAT[m.cat].fissa && m.d <= OGGI);
  const sett = new Set(mv.map(m => { const d = new Date(m.d); const t = new Date(d); t.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return t.toISOString().slice(0, 10); })).size || 1;
  const g = [0, 0, 0, 0, 0, 0, 0]; mv.forEach(m => g[(new Date(m.d).getDay() + 6) % 7] += m.imp);
  const avg = g.map(v => v / sett), mx = Math.max(...avg, 1), W = 520, H = 170, b = 140, bw = 46, st = (W - 20) / 7, top = avg.indexOf(Math.max(...avg));
  const nomi = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Spesa variabile media per giorno della settimana"><line x1="10" x2="${W - 10}" y1="${b}" y2="${b}" class="axl"/>${avg.map((v, i) => { const x = 10 + i * st + (st - bw) / 2, h = v / mx * (b - 24); return `<rect x="${x}" y="${b - h}" width="${bw}" height="${h}" fill="${i === top ? 'var(--dis)' : 'var(--soft)'}" opacity="${i === top ? 1 : .45}" rx="1"><title>${nomi[i]}: ${eur(v)} in media</title></rect><text x="${x + bw / 2}" y="${b - h - 6}" text-anchor="middle" style="font:500 11px var(--mono)">${eur(v)}</text><text x="${x + bw / 2}" y="${b + 16}" text-anchor="middle" class="ax">${nomi[i].slice(0, 3)}</text>`; }).join('')}</svg>`;
  const fasce = [[0, 20, 'sotto 20 €'], [20, 50, '20–50 €'], [50, 100, '50–100 €'], [100, 1e9, 'oltre 100 €']].map(([a, z, lab]) => { const s = mv.filter(m => m.imp >= a && m.imp < z); return [lab, s.length, sum(s.map(m => m.imp))]; });
  const tf = Math.max(sum(fasce.map(f => f[2])), 1);
  const ft = `<table><thead><tr><th>Importo</th><th class="num">Quante</th><th class="num">Totale</th><th>Peso</th></tr></thead><tbody>${fasce.map(f => `<tr><td>${f[0]}</td><td class="num">${f[1]}</td><td class="num">${eur(f[2])}</td><td><div class="bar" style="margin:0"><i style="width:${(f[2] / tf * 100).toFixed(1)}%;background:var(--dis);opacity:.8"></i></div></td></tr>`).join('')}</tbody></table><p class="nota">Le spese piccole sono tante: ${fasce[0][1] + fasce[1][1]} sotto i 50 € valgono ${eur(fasce[0][2] + fasce[1][2])} in 7 mesi.</p>`;
  return [`${svg}<p class="nota">Il giorno in cui spendi di più è il <b>${nomi[top].toLowerCase()}</b>. Escluse affitto, bollette e abbonamenti, che non dipendono dal giorno.</p>`, ft];
}

// ---------- render ----------
function render() {
  const c = conti(MESE), f = fondoConti(c), prevK = addM(MESE, -1), cp = conti(prevK);
  $('mLab').textContent = labM(MESE); $('mNext').disabled = MESE >= OGGI.slice(0, 7);
  $('movN').textContent = c.mv.length ? `${c.mv.length} spese · ${eur(c.tot, 2)}` : '';
  $('movT').innerHTML = c.mv.length ? `<table><thead><tr><th>Giorno</th><th>Descrizione</th><th>Categoria</th><th class="num">Importo</th><th><span class="sr">Elimina</span></th></tr></thead><tbody>${c.mv.slice().reverse().map(m => `<tr><td class="num" style="text-align:left">${m.d.slice(8)}/${m.d.slice(5, 7)}</td><td>${esc(m.desc)}</td><td><span class="dot ${CAT[m.cat].g}"></span>${CAT[m.cat].n}</td><td class="num">${eur(m.imp, 2)}</td><td><button class="x" data-del="${m.id}" aria-label="Elimina ${esc(m.desc)} di ${eur(m.imp, 2)}">×</button></td></tr>`).join('')}</tbody></table>` : '<p class="vuoto">Nessuna spesa inserita in questo mese.</p>';
  const top = CATS.map(x => x[0]).sort((a, b) => c.per[b] - c.per[a])[0], dt = cp.mv.length ? c.tot - cp.tot : null;
  const pf = f.obiettivo ? Math.min(100, (+S.imp.fondo || 0) / f.obiettivo * 100) : 100;
  $('kpi').innerHTML = `
    <div class="k"><span>Entrate</span><b>${eur(c.ent)}</b><em>stipendio ${eur(+S.imp.stip || 0)}</em></div>
    <div class="k"><span>Spese del mese</span><b>${eur(c.tot)}</b><em>${dt === null ? '&nbsp;' : `<span class="${dt > 0 ? 'neg' : 'pos'}">${dt > 0 ? '+' : ''}${eur(dt)}</span> su ${corto(prevK)}`}</em></div>
    <div class="k"><span>Rimane</span><b class="${c.ris >= 0 ? 'pos' : 'neg'}">${eur(c.ris)}</b><em>risparmi il ${c.ent ? Math.round(c.ris / c.ent * 100) : 0}% delle entrate</em></div>
    <div class="k"><span>Fondo di sicurezza</span><b>${eur(+S.imp.fondo || 0)}</b><div class="bar" role="img" aria-label="${Math.round(pf)}% dell'obiettivo"><i style="width:${pf}%"></i></div><em>obiettivo ${eur(f.obiettivo)} · ${S.imp.mesi} mesi</em></div>
    <div class="k dark"><span>Da investire</span><b>${eur(f.invest)}</b><em>${f.quota > 0 ? `dopo ${eur(f.quota)} al fondo` : 'fondo completo'}</em></div>
    <div class="k"><span>Spendi di più in</span><b style="font-size:21px;white-space:normal">${c.tot ? CAT[top].n : '—'}</b><em>${c.tot ? eur(c.per[top]) + ' · ' + Math.round(c.per[top] / c.tot * 100) + '% delle spese' : ''}</em></div>`;
  $('sankey').innerHTML = sankey(c, f);
  $('skNota').textContent = c.mv.length ? `Le entrate di ${labM(MESE)} a sinistra; al centro divise tra spese essenziali, discrezionali e risparmio; a destra le categorie e, per il risparmio, la quota al fondo di sicurezza e quella che resta da investire.` + (MESE === OGGI.slice(0, 7) ? ' Il mese è in corso: le spese sono quelle inserite finora.' : '') : '';
  $('cat').innerHTML = categorie(c); $('con').innerHTML = consigli(c, f); $('reg').innerHTML = regola(c);
  $('storico').innerHTML = storico(MESE); $('andam').innerHTML = andamento(c); $('cal').innerHTML = calendario(c);
  const [s1, s2] = settimana(MESE); $('sett').innerHTML = s1; $('fasce').innerHTML = s2;
}
riempiImp(); render();
}
