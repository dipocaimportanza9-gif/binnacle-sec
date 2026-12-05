const R = D.r, T = Object.keys(R).sort();
const $ = id => document.getElementById(id);
const nf = (x, d = 0) => x == null || isNaN(x) ? 'n.d.' : Number(x).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
const pc = (x, d = 1) => x == null || isNaN(x) ? 'n.d.' : (x * 100).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
const cls = s => s == null ? 's-nd' : s >= 7 ? 's-ok' : s >= 4 ? 's-warn' : 's-bad';
const liv = s => s == null ? 'dati non letti' : s >= 7 ? 'affidabile' : s >= 4 ? 'da verificare nel 10-K' : 'non considerabile';
const pill = s => '<span class="pill ' + cls(s) + '">' + (s == null ? '–' : s + '/10') + '</span>';
const fuori = r => r.fuori_perimetro && r.fuori_perimetro.length > 0;
const usabile = r => r.punteggio != null && r.punteggio >= 4 && !fuori(r);

const PAGES = [
  ['INIZIO', [['home', 'Bussola'], ['rotta', 'La rotta (scorrimento)']]],
  ['DATI STORICI', [['aziende', 'Aziende'], ['scheda', 'Scheda titolo'], ['fgs', 'Crescita fondamentale · Sintesi'], ['fgm', 'Crescita fondamentale · Motore'], ['fga', 'Crescita fondamentale · Anomalie']]],
  ['VALUTAZIONI', [['watchlist', 'Watchlist'], ['auto', 'Valore intrinseco · Autopilota'], ['ancora', 'Ancora · Autopilota'], ['rend', 'Rendimento atteso · Autopilota'], ['manuale', 'Valore intrinseco · Decidi la rotta']]],
  ['GUIDA', [['guida', 'Guida ai modelli']]],
  ['GIORNALE DI BORDO', [['bordo', 'Le nostre mappe']]]
];
const NOMI = {}; PAGES.forEach(g => g[1].forEach(p => NOMI[p[0]] = p[1]));
const NEEDT = { scheda: 1, auto: 1, ancora: 1, rend: 1, manuale: 1, fgs: 1, fgm: 1, fga: 1 };

let page = 'home', tk = 'KO';
function route() {
  const h = (location.hash || '').slice(1);
  const m = h.match(/^([a-z]+)(?:-(.+))?$/i);
  if (m && NOMI[m[1]]) { page = m[1]; if (m[2] && R[m[2].toUpperCase()]) tk = m[2].toUpperCase(); }
  else if (R[h.toUpperCase()]) { page = 'scheda'; tk = h.toUpperCase(); }
}
function go(p, t) { location.hash = p + (NEEDT[p] ? '-' + (t || tk) : ''); }

function chrome() {
  document.body.classList.toggle('home', page === 'home' || page === 'rotta'); document.body.classList.toggle('viaggiando', page === 'rotta');
  $('agg').textContent = 'Dati SEC aggiornati al ' + D.aggiornato.split('-').reverse().join('/') + (D.prezzi_del ? ' · prezzi del ' + D.prezzi_del.split('-').reverse().join('/') : '') + ' · ' + T.length + ' aziende · prototipo, non è consulenza finanziaria';
  $('nav').innerHTML = PAGES.map(g => '<h4>' + g[0] + '</h4>' + g[1].map(p => '<a href="#' + p[0] + (NEEDT[p[0]] ? '-' + tk : '') + '" data-p="' + p[0] + '"' + (p[0] === page ? ' aria-current="page"' : '') + '>' + p[1] + '</a>').join('')).join('');
  const s = $('tk'); if (!s.options.length) { T.forEach(t => { const o = document.createElement('option'); o.value = t; o.textContent = t + ' · ' + (R[t].nome || ''); s.appendChild(o); }); s.onchange = () => go(NEEDT[page] ? page : 'scheda', s.value); }
  s.value = tk; $('tsel').style.display = NEEDT[page] ? 'flex' : 'none';
}

function intest(titolo) {
  const r = R[tk];
  return '<div class="top"><div><h2>' + titolo + '</h2><p class="sub">' + tk + ' · ' + (r.nome || '') + (r.settore ? ' · ' + r.settore : '') + '</p></div><div>' + pill(r.punteggio) + ' <span class="sub">affidabilità: ' + liv(r.punteggio) + '</span></div></div>' + avvisoPerimetro(r);
}
function avvisoPerimetro(r) {
  let h = '';
  if (r.errore) h += '<div class="box bad">I dati di bilancio di questa azienda non sono leggibili dai file SEC (emittente estero o prospetti mancanti). Nessuna valutazione.</div>';
  if (fuori(r)) h += '<div class="box warn"><b>Fuori dal perimetro del modello generale.</b><ul class="pen">' + r.fuori_perimetro.map(x => '<li>' + x + '</li>').join('') + '</ul>Serve un modello dedicato (banche, immobiliari, materie prime, ciclici, aziende in perdita). Un valore qui sotto, se c\'è, non è da usare.</div>';
  else if (r.punteggio != null && r.punteggio < 4) h += '<div class="box bad">Punteggio sotto 4: valutazione non considerabile.</div>';
  return h;
}
const mos = (v, p) => (v == null || v <= 0) ? null : 1 - p / v;           // margine di sicurezza = 1 - prezzo / valore
const gius = m => m == null ? '–' : m >= .25 ? 'Ottimo margine' : m >= .10 ? 'Margine interessante' : m >= 0 ? 'Margine ridotto' : 'Non c\'è margine';
const tx = m => m == null ? '' : m >= .10 ? 'tx-ok' : m >= 0 ? 'tx-warn' : 'tx-bad';

/* ---------- AZIENDE ---------- */
let filtro = 'tutte', ord = 'punteggio', q = '';
function pAziende() {
  const rows = T.filter(t => { const r = R[t], s = r.punteggio; if (q && !(t.toLowerCase().includes(q) || (r.nome || '').toLowerCase().includes(q))) return false; return filtro === 'aff' ? s != null && s >= 7 : filtro === 'ver' ? s != null && s >= 4 && s < 7 : filtro === 'no' ? (s == null || s < 4) : true; });
  rows.sort((a, b) => ord === 'ticker' ? a.localeCompare(b) : (R[b].punteggio ?? -1) - (R[a].punteggio ?? -1) || a.localeCompare(b));
  const chip = (k, l) => '<button class="btn' + (filtro === k ? ' p' : '') + '" data-f="' + k + '">' + l + '</button>';
  return '<h2>Aziende</h2><p class="sub">Punteggio di affidabilità da 0 a 10: sotto 4 non considerabile, da 4 a 6 da verificare nel 10-K, da 7 in su affidabile.</p><div class="tools"><input id="q" type="search" placeholder="Cerca ticker o nome" aria-label="Cerca" value="' + q + '">' + chip('tutte', 'Tutte') + chip('aff', 'Affidabili (7+)') + chip('ver', 'Da verificare') + chip('no', 'Non considerabili') + '<select id="ord" aria-label="Ordina"><option value="punteggio"' + (ord === 'punteggio' ? ' selected' : '') + '>Per punteggio</option><option value="ticker"' + (ord === 'ticker' ? ' selected' : '') + '>Per ticker</option></select></div>' +
    '<div class="tw"><table><thead><tr><th>Ticker</th><th class="l" style="text-align:left">Nome</th><th>Punteggio</th><th>ROIC 10 anni</th><th>Prezzo</th><th>Valore Autopilota</th><th>Margine</th></tr></thead><tbody>' +
    rows.map(t => { const r = R[t], v = (r.valutazione || {}).valore_per_azione, u = usabile(r) && v != null, m = u ? mos(v, r.prezzo) : null; return '<tr class="click" data-t="' + t + '"><td>' + t + '</td><td class="l">' + (r.nome || '') + '</td><td>' + pill(r.punteggio) + '</td><td>' + (r.roic10 == null ? 'n.d.' : pc(r.roic10, 0)) + '</td><td>' + (r.prezzo == null ? '' : nf(r.prezzo, 2)) + '</td><td>' + (u ? nf(v, 1) : '–') + '</td><td class="' + tx(m) + '">' + (m == null ? '–' : pc(m, 0)) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="nota">Il margine è 1 − prezzo / valore: positivo se il prezzo è sotto il valore. Il valore compare solo per aziende dentro il perimetro con punteggio 4 o più.</p>';
}

/* ---------- SCHEDA ---------- */
function pScheda() {
  const r = R[tk], v = r.valutazione || {};
  let h = intest('Scheda titolo');
  if (v.valore_per_azione != null && usabile(r)) {
    const m = mos(v.valore_per_azione, r.prezzo), e = r.ancora || {};
    h += '<div class="cards"><div class="card big"><small>Valore Autopilota</small><b>' + nf(v.valore_per_azione, 1) + '</b></div><div class="card big"><small>Prezzo oggi</small><b>' + nf(r.prezzo, 2) + '</b></div><div class="card big"><small>Margine di sicurezza</small><b class="' + tx(m) + '">' + pc(m, 0) + '</b></div><div class="card"><small>Crescita anni 1-5</small><b>' + pc(v.g) + '</b></div><div class="card"><small>Costo del capitale</small><b>' + pc(v.wacc) + '</b></div><div class="card"><small>Ancora (crescita stabile)</small><b>' + (e.valore_per_azione == null ? 'n.d.' : nf(e.valore_per_azione, 1)) + '</b></div></div>';
    if (v.avvisi && v.avvisi.length) h += '<div class="box warn">' + v.avvisi.join('<br>') + '</div>';
    h += '<p class="sub">Crescita fondamentale storica ' + pc(v.g_fondamentale) + ' · ROIC storico ' + pc(v.roic_storico) + ' · ROIC dopo l\'anno 10 ' + pc(v.roic_terminale) + '. Dettagli nelle pagine di valutazione.</p>';
  } else if (v.motivo) h += '<div class="box warn">' + v.motivo + '</div>';
  if (r.penalita && r.penalita.length) h += '<h3>Perché il punteggio non è 10</h3><ul class="pen">' + r.penalita.map(x => '<li>' + x + '</li>').join('') + '</ul>';
  if (r.serie && r.serie.length) {
    const mx = Math.max(...r.serie.map(x => Math.abs(x.roic || 0)), .01);
    h += '<h3>Rendimenti e reinvestimento per anno (milioni, con R&amp;S e marketing capitalizzati)</h3><div class="tw"><table><thead><tr><th>Anno</th><th>NOPAT</th><th>Capitale iniziale</th><th>Reinvestimento</th><th>ROIC</th><th></th><th>Anomalia</th></tr></thead><tbody>' + r.serie.map(x => '<tr><td>' + x.anno + '</td><td>' + nf(x.nopat) + '</td><td>' + nf(x.capitale) + '</td><td>' + nf(x.reinvestimento) + '</td><td>' + (x.roic == null ? 'n.d.' : pc(x.roic, 0)) + '</td><td><div class="bar"><i style="width:' + Math.min(100, Math.abs(x.roic || 0) / mx * 100) + '%"></i></div></td><td class="an">' + (x.anomalia ? 'sì' : '') + '</td></tr>').join('') + '</tbody></table></div>';
  }
  if (r.riesposizioni && r.riesposizioni.totale) h += '<h3>Dati riesposti dopo la pubblicazione</h3><div class="box"><p class="sub" style="margin:0 0 6px">Per ogni anno usiamo il 10-K di quell\'anno, come pubblicato. Nei 10-K successivi l\'azienda ha cambiato ' + r.riesposizioni.totale + ' valori sopra soglia: qui le ' + r.riesposizioni.principali.length + ' differenze maggiori. Nulla è stato sostituito.</p><table class="t"><tr><th>Anno</th><th>Prospetto</th><th>Voce</th><th class="n">Pubblicato</th><th class="n">Riesposto</th><th>Nel 10-K del</th></tr>' + r.riesposizioni.principali.map(x => '<tr><td>' + x.anno + '</td><td>' + ({ i: 'conto economico', b: 'stato patrimoniale', c: 'rendiconto' }[x.prospetto] || x.prospetto) + '</td><td>' + x.voce + '</td><td class="n">' + nf(x.originale) + '</td><td class="n">' + nf(x.riesposto) + '</td><td>' + x.nel_10k_del + '</td></tr>').join('') + '</table></div>';
  if (r.segnali_testo && r.segnali_testo.length) h += '<h3>Possibili voci non ricorrenti, da verificare</h3><div class="box warn"><p class="sub" style="margin:0 0 6px">Voci eccezionali che il 10-K cita nel testo e che possono toccare l\'utile operativo. Non sono state rettificate: i valori qui sopra le contengono.</p>' + r.segnali_testo.map(x => '<p style="margin:6px 0"><b>' + x.anno + ' · ' + nf(x.importo) + ' mln · ' + pc(x.quota_utile_operativo, 0) + ' dell\'utile operativo</b>' + (x.posizione === 'incerta' ? ' <small>(posizione nel conto economico non chiara)</small>' : '') + '<br><span class="sub">«' + x.frase.replace(/</g, '&lt;') + '»</span></p>').join('') + '</div>';
  if (r.avvisi && r.avvisi.length) h += '<h3>Avvisi di lettura dei dati</h3><div class="box">' + r.avvisi.slice(0, 8).join('<br>') + '</div>';
  return h + '<p class="nota">Dati dai 10-K della SEC, tassi del Tesoro USA da FRED, prezzi e azioni da FMP. Nessuna stima: dove un dato manca il modello lo dice.</p>';
}

/* ---------- WATCHLIST ---------- */
const WL0 = ['KO', 'AAPL', 'GOOGL', 'META', 'ADBE', 'UNH', 'PEP', 'DIS', 'NKE', 'NFLX'];
function wlGet() { try { const x = JSON.parse(localStorage.getItem('binnacle_wl')); if (Array.isArray(x)) return x.filter(t => R[t]); } catch (e) { } return WL0.filter(t => R[t]); }
function wlSet(l) { try { localStorage.setItem('binnacle_wl', JSON.stringify(l)); } catch (e) { } WL = l; }
let WL = null;
function pWatch() {
  if (!WL) WL = wlGet();
  const rows = WL.map(t => { const r = R[t], v = (r.valutazione || {}).valore_per_azione, e = (r.ancora || {}).valore_per_azione, u = usabile(r) && v != null, m = u ? mos(v, r.prezzo) : null;
    return '<tr class="click" data-t="' + t + '"><td>' + t + '</td><td class="l">' + (r.nome || '') + '</td><td>' + pill(r.punteggio) + '</td><td>' + nf(r.prezzo, 2) + '</td><td>' + (u ? nf(v, 1) : '–') + '</td><td>' + (u && e != null ? nf(e, 1) : '–') + '</td><td class="' + tx(m) + '">' + (m == null ? '–' : pc(m, 0)) + '</td><td class="l ' + tx(m) + '">' + (m == null ? 'Non valutabile' : m >= 0 ? 'Sottovalutato' : 'Sopravvalutato') + '</td><td class="l">' + (m == null ? '–' : gius(m)) + '</td><td><button class="btn" data-del="' + t + '" aria-label="Togli ' + t + '">Togli</button></td></tr>'; }).join('');
  const opt = T.filter(t => !WL.includes(t)).map(t => '<option value="' + t + '">' + t + ' · ' + (R[t].nome || '') + '</option>').join('');
  return '<h2>Watchlist</h2><p class="sub">I titoli che segui, con il valore Autopilota. La lista resta nel tuo browser.</p><div class="tools"><select id="wladd" aria-label="Aggiungi titolo"><option value="">Aggiungi un titolo</option>' + opt + '</select><button class="btn p" id="wlbtn">Aggiungi</button><button class="btn" id="wlreset">Ripristina lista iniziale</button></div>' +
    '<div class="tw"><table><thead><tr><th>Ticker</th><th class="l" style="text-align:left">Nome</th><th>Punteggio</th><th>Prezzo</th><th>Valore Autopilota</th><th>Ancora</th><th>Margine di sicurezza</th><th style="text-align:left">Valutazione</th><th style="text-align:left">Giudizio</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="10">Nessun titolo in lista.</td></tr>') + '</tbody></table></div><p class="nota">Giudizio sul margine: 25% o più ottimo, dal 10% al 25% interessante, da 0 al 10% ridotto, sotto 0 nessun margine. Se un titolo è fuori perimetro o ha punteggio sotto 4, il valore non viene mostrato.</p>';
}

/* ---------- AUTOPILOTA ---------- */
function pAuto() {
  const r = R[tk]; let h = intest('Valore intrinseco · Autopilota'); const a = r.autopilota, v = r.valutazione || {};
  if (!a) return h + '<div class="box warn">' + (v.motivo || 'Valutazione non disponibile per questa azienda.') + '</div>';
  const T_ = a.tabella, t = a.terminale, i = a.ingressi, c = a.costo_capitale, m = mos(v.valore_per_azione, r.prezzo);
  h += '<div class="cards"><div class="card big"><small>Valore per azione</small><b>' + nf(v.valore_per_azione, 1) + '</b></div><div class="card big"><small>Prezzo</small><b>' + nf(r.prezzo, 2) + '</b></div><div class="card big"><small>Margine di sicurezza</small><b class="' + tx(m) + '">' + pc(m, 0) + '</b></div></div>';
  h += '<h3>Da dove vengono le ipotesi</h3><div class="grid2"><div class="box">Crescita anni 1-5: <b>' + pc(v.g) + '</b>, dalla storia (reinvestimento ÷ capitale, 10 anni: ' + pc(v.g_fondamentale) + ', tetto 10%).</div><div class="box">Reinvestimento: crescita ÷ ROIC storico (' + pc(v.roic_storico) + ') = <b>' + pc(v.reinvestimento) + '</b> del NOPAT.</div><div class="box">Dopo l\'anno 10: crescita ' + pc(t.g, 2) + ' (tasso privo di rischio), costo del capitale ' + pc(t.costo_capitale) + ', ROIC ' + pc(t.roic) + '.</div><div class="box">Costo del capitale iniziale <b>' + pc(c.wacc, 2) + '</b>: settore ' + c.settore + ', beta senza debito ' + nf(c.beta_u, 2) + ' → ' + nf(c.beta_l, 2) + ', rating sintetico ' + c.rating + '.</div></div>';
  if (v.avvisi && v.avvisi.length) h += '<div class="box warn">' + v.avvisi.join('<br>') + '</div>';
  h += '<h3>Proiezione a 10 anni (milioni)</h3><div class="tw"><table><thead><tr><th>Anno</th><th>Crescita</th><th>EBIT</th><th>Aliquota</th><th>NOPAT</th><th>Reinvestim. %</th><th>FCFF</th><th>Costo cap.</th><th>PV(FCFF)</th></tr></thead><tbody>' + T_.map(x => '<tr><td>' + x.anno + '</td><td>' + pc(x.crescita) + '</td><td>' + nf(x.ebit) + '</td><td>' + pc(x.aliquota) + '</td><td>' + nf(x.nopat) + '</td><td>' + pc(x.reinvestimento_pct) + '</td><td>' + nf(x.fcff) + '</td><td>' + pc(x.costo_capitale, 2) + '</td><td>' + nf(x.pv) + '</td></tr>').join('') + '<tr><td>Terminale</td><td>' + pc(t.g, 2) + '</td><td></td><td></td><td></td><td></td><td>' + nf(t.fcff) + '</td><td>' + pc(t.costo_capitale, 2) + '</td><td>' + nf(i.pv_terminale) + '</td></tr></tbody></table></div>';
  h += '<h3>Dal valore operativo al valore per azione (milioni)</h3><div class="tw"><table><tbody><tr><td>PV dei flussi 10 anni</td><td>' + nf(i.pv_flussi) + '</td></tr><tr><td>PV del valore terminale</td><td>' + nf(i.pv_terminale) + '</td></tr><tr><td><b>Valore operativo</b></td><td><b>' + nf(i.valore_operativo) + '</b></td></tr><tr><td>− Debito (finanziario + leasing)</td><td>' + nf(i.debito) + '</td></tr><tr><td>− Minoranze</td><td>' + nf(i.minoranze) + '</td></tr><tr><td>+ Cassa e titoli</td><td>' + nf(i.cassa) + '</td></tr><tr><td>+ Investimenti non operativi</td><td>' + nf(i.non_operativi) + '</td></tr><tr><td>Azioni (milioni)</td><td>' + nf(i.azioni, 1) + '</td></tr><tr><td><b>Valore per azione</b></td><td><b>' + nf(v.valore_per_azione, 2) + '</b></td></tr></tbody></table></div><p class="nota">Le minoranze non sono ancora lette dai file SEC: sono a zero. Il valore dopo l\'anno 10 pesa il ' + pc(v.quota_terminale, 0) + ' del valore operativo.</p>';
  return h;
}

/* ---------- ANCORA ---------- */
function pAncora() {
  const r = R[tk]; let h = intest('Ancora · Autopilota'); const e = r.ancora;
  if (!e) return h + '<div class="box warn">Non disponibile per questa azienda.</div>';
  if (e.valore_per_azione == null) return h + '<div class="box warn">' + (e.motivo || 'Non calcolabile.') + '</div>';
  const m = e.margine_sicurezza;
  h += '<p class="sub">Valore a crescita stabile (Earning Power Value): quanto valgono gli utili sostenibili di oggi con la sola crescita del tasso privo di rischio.</p><div class="cards"><div class="card big"><small>Valore per azione</small><b>' + nf(e.valore_per_azione, 1) + '</b></div><div class="card big"><small>Prezzo</small><b>' + nf(r.prezzo, 2) + '</b></div><div class="card big"><small>Margine di sicurezza</small><b class="' + tx(m) + '">' + pc(m, 0) + '</b></div></div>';
  const rw = [['Ricavi ultimo anno', nf(e.ricavi)], ['Margine operativo (media 5 anni, R&S e marketing capitalizzati)', pc(e.margine)], ['Aliquota', pc(e.aliquota)], ['Utili sostenibili', nf(e.utili_sostenibili)], ['Manutenzione: storico dell\'azienda (10 anni)', pc(e.manutenzione_storica)], ['Manutenzione: Damodaran (crescita ÷ ROIC atteso ' + pc(e.roic_atteso) + ')', pc(e.manutenzione_damodaran)], ['Manutenzione usata (la più bassa)', pc(e.manutenzione)], ['FCFF normalizzato', nf(e.fcff)], ['Costo del capitale', pc(e.costo_capitale, 2)], ['Crescita perpetua', pc(e.crescita, 2)], ['Valore operativo', nf(e.valore_operativo)], ['+ Cassa e titoli', nf(e.cassa)], ['+ Investimenti non operativi', nf(e.non_operativi)], ['− Debito', nf(e.debito)]];
  return h + '<div class="tw"><table><tbody>' + rw.map(x => '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td></tr>').join('') + '</tbody></table></div><p class="nota">Margine di sicurezza = 1 − prezzo ÷ valore. Importi in milioni.</p>';
}

function pRend() {
  const r = R[tk]; let h = intest('Rendimento atteso · Autopilota'); const e = r.rendimento;
  if (!e) return h + '<div class="box warn">Non disponibile per questa azienda.</div>';
  if (e.rendimento == null) return h + '<div class="box warn">' + (e.motivo || 'Non calcolabile.') + '</div>';
  h += '<p class="sub">Franchise a 5 anni con la crescita fondamentale. Rendimento atteso = rendimento di cassa di oggi (flusso del proprietario ÷ valore dell\'azienda) + crescita organica. Il modello con le stime degli analisti non c\'è: Binnacle non usa stime.</p>' +
    '<div class="cards"><div class="card big"><small>Rendimento atteso</small><b class="' + tx(e.spread) + '">' + pc(e.rendimento, 1) + '</b></div><div class="card big"><small>Costo del capitale</small><b>' + pc(e.wacc, 1) + '</b></div><div class="card big"><small>Margine di sicurezza (costo del capitale)</small><b class="' + tx(e.spread) + '">' + (e.spread >= 0 ? '+' : '') + pc(e.spread, 1) + '</b></div>' +
    (e.spread_fade != null ? '<div class="card big"><small>Margine di sicurezza (anche col fade)</small><b class="' + tx(e.spread_fade) + '">' + (e.spread_fade >= 0 ? '+' : '') + pc(e.spread_fade, 1) + '</b></div>' : '') + '</div>';
  const rw = [['Ricavi ultimo anno', nf(e.ricavi)], ['Margine operativo con R&S capitalizzata (Stable Margin)', pc(e.margine)], ['Aliquota stabile', pc(e.aliquota, 0)], ['NOPAT prima della manutenzione', nf(e.nopat)],
    ['Crescita fondamentale a 10 anni (reinvestimento × ROIC mediano)', pc(e.crescita_fondamentale)], ['Crescita organica (scalata verso il 4%, CAGR a 30 anni)', pc(e.crescita_organica, 2)],
    ['Sales to capital (mediana 5 anni, con R&S)', nf(e.sales_to_capital, 2)], ['Manutenzione: ricavi × crescita ÷ sales to capital', nf(e.manutenzione)], ['Manutenzione sul NOPAT', pc(e.manutenzione_pct)],
    ['Flusso del proprietario (owner\'s earnings)', nf(e.owner_earnings)], ['Valore dell\'azienda al prezzo di mercato (EV)', nf(e.ev_mercato)], ['Rendimento di cassa (owner\'s earnings ÷ EV)', pc(e.rendimento_cassa, 2)]];
  if (e.fade != null) rw.push(['Anni dalla quotazione', nf(e.anni_quotazione)], ['Franchise Fade (Greenwald)', pc(e.fade, 2)]);
  return h + '<div class="tw"><table><tbody>' + rw.map(x => '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td></tr>').join('') + '</tbody></table></div><p class="nota">Rendimento atteso = rendimento di cassa + crescita organica. Margine di sicurezza = rendimento atteso − costo del capitale' + (e.fade != null ? ' (− fade)' : '; il fade si aggiunge appena è nota la data di quotazione') + '. Importi in milioni.</p>';
}

/* ---------- MANUALE (Ginzu) ---------- */
const CAMPI = [
  ['Punto di partenza', [['ricavi', 'Ricavi ultimo anno', 0], ['ebit', 'Utile operativo (EBIT) rettificato', 0], ['patrimonio', 'Patrimonio netto', 0], ['debito', 'Debito (finanziario + leasing)', 0], ['cassa', 'Cassa e titoli', 0], ['partecipazioni', 'Investimenti non operativi', 0], ['minoranze', 'Minoranze', 0], ['azioni', 'Azioni (milioni)', 1], ['prezzo', 'Prezzo', 2], ['aliq_eff', 'Aliquota effettiva', 'p'], ['aliq_marg', 'Aliquota marginale', 'p']]],
  ['I motori del valore', [['g1', 'Crescita ricavi, anno 1', 'p'], ['margine1', 'Margine operativo, anno 1', 'p'], ['g2_5', 'Crescita ricavi, anni 2-5', 'p'], ['margine_target', 'Margine operativo obiettivo', 'p'], ['anno_conv', 'Anno di convergenza del margine', 0], ['s2c_1_5', 'Ricavi su capitale, anni 1-5', 2], ['s2c_6_10', 'Ricavi su capitale, anni 6-10', 2]]],
  ['Mercato e dopo l\'anno 10', [['riskfree', 'Tasso privo di rischio (crescita perpetua)', 'p'], ['wacc', 'Costo del capitale iniziale', 'p'], ['wacc_term', 'Costo del capitale dopo l\'anno 10', 'p'], ['roic_term', 'ROIC dopo l\'anno 10', 'p']]]
];
let GZ = null, GZt = null;
function pManuale() {
  const r = R[tk]; let h = intest('Valore intrinseco · Decidi la rotta');
  if (!r.ginzu) return h + '<div class="box warn">Per questa azienda non c\'è un punto di partenza dalla storia.</div>';
  if (GZt !== tk) { GZ = Object.assign({}, r.ginzu); GZt = tk; }
  h += '<p class="sub">Modello Ginzu di Damodaran, a 10 anni. Le ipotesi partono dalla storia dell\'azienda: cambiale e il risultato si aggiorna.</p><div id="gzout"></div><div class="tools"><button class="btn" id="gzreset">Torna alle ipotesi dalla storia</button></div>';
  h += CAMPI.map(g => '<h3>' + g[0] + '</h3><div class="grid2">' + g[1].map(c => { const v = GZ[c[0]], pp = c[2] === 'p'; return '<label class="f"><span>' + c[1] + '</span><input type="number" step="any" data-k="' + c[0] + '" data-p="' + (pp ? 1 : 0) + '" value="' + (pp ? +(v * 100).toFixed(2) : +(+v).toFixed(c[2] || 0)) + '"></label>'; }).join('') + '</div>').join('');
  return h + '<p class="nota">Le percentuali si scrivono in punti (7 = 7%). Importi in milioni. Dopo l\'anno 10 la crescita è il tasso privo di rischio.</p>';
}
function gzCalc() {
  const el = $('gzout'); if (!el) return; const r = R[tk];
  const x = ginzu(GZ), m = x.vps > 0 ? 1 - GZ.prezzo / x.vps : null;
  el.innerHTML = '<div class="cards"><div class="card big"><small>Valore per azione</small><b>' + nf(x.vps, 1) + '</b></div><div class="card big"><small>Prezzo</small><b>' + nf(GZ.prezzo, 2) + '</b></div><div class="card big"><small>Margine di sicurezza</small><b class="' + tx(m) + '">' + (m == null ? 'n.d.' : pc(m, 0)) + '</b></div><div class="card"><small>Valore terminale sul totale</small><b>' + pc(x.pvtv / x.op, 0) + '</b></div></div>' +
    '<div class="tw"><table><thead><tr><th>Anno</th>' + x.rev.slice(1).map((_, i) => '<th>' + (i + 1) + '</th>').join('') + '</tr></thead><tbody>' +
    [['Ricavi', x.rev.slice(1), 0], ['Margine operativo', x.mar, 'p'], ['EBIT', x.ebit, 0], ['NOPAT', x.nopat, 0], ['Reinvestimento', x.rein, 0], ['FCFF', x.fcff, 0], ['Costo del capitale', x.wacc, 'p2'], ['ROIC', x.roic, 'p']].map(rw => '<tr><td>' + rw[0] + '</td>' + rw[1].map(v => '<td>' + (rw[2] === 'p' ? pc(v, 0) : rw[2] === 'p2' ? pc(v, 2) : nf(v)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' +
    '<div class="tw" style="margin-top:12px"><table><tbody><tr><td>PV dei flussi 10 anni</td><td>' + nf(x.pv) + '</td></tr><tr><td>PV del valore terminale</td><td>' + nf(x.pvtv) + '</td></tr><tr><td><b>Valore operativo</b></td><td><b>' + nf(x.op) + '</b></td></tr><tr><td>Valore del patrimonio (dopo debito, minoranze, cassa, non operativi)</td><td>' + nf(x.eq) + '</td></tr></tbody></table></div>' + (x.wT <= x.gT ? '<div class="box bad">Il costo del capitale dopo l\'anno 10 deve restare sopra la crescita perpetua.</div>' : '');
}

/* ---------- CRESCITA FONDAMENTALE ---------- */
function pFgs() {
  const r = R[tk]; let h = intest('Crescita fondamentale · Sintesi');
  if (!r.scenari) return h;
  h += '<p class="sub">Crescita fondamentale = reinvestimento ÷ capitale investito, su 10 e 5 anni, per cinque modi di contare il capitale (valori normalizzati).</p><div class="tw"><table><thead><tr><th style="text-align:left">Scenario</th><th>NOPAT 10 anni</th><th>Capitale iniziale (somma)</th><th>Reinvestimento (somma)</th><th>ROIC 10 anni</th><th>ROIC 5 anni</th><th>Crescita 10 anni</th></tr></thead><tbody>' + r.scenari.map(s => '<tr><td>' + s.nome + '</td><td>' + nf(s.nopat10) + '</td><td>' + nf(s.capitale10) + '</td><td>' + nf(s.rein10) + '</td><td>' + (s.roic10 == null ? 'n.d.' : pc(s.roic10, 0)) + '</td><td>' + (s.roic5 == null ? 'n.d.' : pc(s.roic5, 0)) + '</td><td>' + (s.g10 == null ? 'n.d.' : pc(s.g10)) + '</td></tr>').join('') + '</tbody></table></div>';
  const an = (r.segnali.find(s => s.riga === 78) || { v: [] }).v.reduce((a, b) => a + (b || 0), 0);
  return h + '<p class="nota">Anni con anomalia non spiegata: ' + an + ' su ' + r.anni + '. Il dettaglio è nella pagina Anomalie. Importi in milioni.</p>';
}
function pFgm() {
  const r = R[tk]; let h = intest('Crescita fondamentale · Motore');
  if (!r.motore) return h;
  return h + '<p class="sub">Calcolo anno per anno (milioni). Il primo anno è il più recente.</p><div class="tw"><table><thead><tr><th>Voce</th>' + r.anni_lista.map(y => '<th>' + y + '</th>').join('') + '</tr></thead><tbody>' + r.motore.map(rw => '<tr><td>' + rw.nome + '</td>' + rw.v.map(v => '<td>' + (v == null ? '' : rw.riga === 13 ? pc(v) : nf(v)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
function pFga() {
  const r = R[tk]; let h = intest('Crescita fondamentale · Anomalie');
  if (!r.segnali) return h;
  return h + '<p class="sub">Un 1 segna l\'anno in cui il controllo scatta. Gli allarmi tolgono punti al punteggio; i segnali sul business descrivono fatti reali dell\'azienda e non tolgono punti.</p><div class="tw"><table><thead><tr><th>Controllo</th>' + r.anni_lista.map(y => '<th>' + y + '</th>').join('') + '</tr></thead><tbody>' + r.segnali.map(s => '<tr><td>' + s.nome + '</td>' + s.v.map(v => '<td class="' + (v ? 'an' : '') + '">' + (v ? '1' : '·') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}

/* ---------- render ---------- */
const PG = { home: pHome, rotta: pRotta, guida: pGuida, bordo: pBordo, aziende: pAziende, scheda: pScheda, watchlist: pWatch, auto: pAuto, ancora: pAncora, rend: pRend, manuale: pManuale, fgs: pFgs, fgm: pFgm, fga: pFga };
function render() {
  if (ROT && ROT.stop) { ROT.stop(); ROT = null; } route(); chrome(); $('main').innerHTML = PG[page](); if (page === 'manuale') gzCalc(); wire(); if (page === 'home') bussola(); if (page === 'rotta') rotta();
}
function wire() {
  const m = $('main');
  m.querySelectorAll('tr.click').forEach(tr => { tr.onclick = () => go('scheda', tr.dataset.t); });
  m.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filtro = b.dataset.f; render(); });
  const qq = $('q'); if (qq) qq.oninput = () => { q = qq.value.trim().toLowerCase(); const pos = qq.selectionStart; render(); const n = $('q'); n.focus(); n.setSelectionRange(pos, pos); };
  const oo = $('ord'); if (oo) oo.onchange = () => { ord = oo.value; render(); };
  m.querySelectorAll('[data-del]').forEach(b => b.onclick = e => { e.stopPropagation(); wlSet(WL.filter(t => t !== b.dataset.del)); render(); });
  const wb = $('wlbtn'); if (wb) wb.onclick = () => { const v = $('wladd').value; if (v) { wlSet(WL.concat([v])); render(); } };
  const wr = $('wlreset'); if (wr) wr.onclick = () => { wlSet(WL0.filter(t => R[t])); render(); };
  m.querySelectorAll('input[data-k]').forEach(i => i.oninput = () => { const v = parseFloat(i.value); if (!isNaN(v)) { GZ[i.dataset.k] = i.dataset.p === '1' ? v / 100 : v; gzCalc(); } });
  const gr = $('gzreset'); if (gr) gr.onclick = () => { GZt = null; render(); };
}


/* ---------- bussola (home), guida, giornale di bordo ---------- */
const PUNTI = {
  n: { ang: 0, lett: 'N', nome: 'Dati storici', sotto: 'Dieci anni di bilanci ufficiali', testo: 'I bilanci dei 10-K della SEC, anno per anno, come sono stati pubblicati. Qui si vede da dove viene ogni numero e quanto ci si può fidare.',
    link: [['aziende', 'Aziende'], ['scheda', 'Scheda titolo'], ['fgs', 'Crescita fondamentale · Sintesi'], ['fgm', 'Motore'], ['fga', 'Anomalie']] },
  e: { ang: 90, lett: 'E', nome: 'Valutazioni', sotto: 'Quanto vale e a che prezzo', testo: 'Dal valore automatico a quello che imposti tu: tre modi di rispondere alla stessa domanda, con il margine di sicurezza rispetto al prezzo.',
    link: [['watchlist', 'Watchlist'], ['auto', 'Autopilota'], ['ancora', 'Ancora'], ['manuale', 'Decidi la rotta']] },
  s: { ang: 180, lett: 'S', nome: 'Guida ai modelli', sotto: 'Come si usano, limiti e avvertenze', testo: 'Il libretto di istruzioni: cosa fa ogni modello, quando serve, come leggere il punteggio e dove i numeri non vanno presi alla lettera.',
    link: [['guida', 'Apri la guida']] },
  o: { ang: 270, lett: 'O', nome: 'Giornale di bordo', sotto: 'Le nostre mappe e il parere del team', testo: 'Lo spazio dove scriviamo: tesi, note di metodo e cosa pensiamo delle aziende che guardiamo.',
    link: [['bordo', 'Apri il giornale']] }
};
function carta() {
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const W = 1000, H = 800;
  // costa frattale: poligono base irregolare + spostamento del punto medio
  const costa = (cx, cy, r, k) => {
    const n = 9, ph = [rnd() * 6, rnd() * 6, rnd() * 6]; let pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832, rr = r * (1 + .35 * Math.sin(2 * a + ph[0]) + .22 * Math.sin(3 * a + ph[1]) + .12 * Math.sin(5 * a + ph[2])); pts.push([cx + rr * Math.cos(a) * k, cy + rr * Math.sin(a)]); }
    let amp = r * .22;
    for (let it = 0; it < 5; it++) { const nx = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
        const off = (rnd() - .5) * 2 * amp * Math.min(1, L / (r * .6)); nx.push(p, [(p[0] + q[0]) / 2 - dy / L * off, (p[1] + q[1]) / 2 + dx / L * off]); } pts = nx; amp *= .55; }
    return pts; };
  const path = (pts, sc, cx, cy) => 'M' + pts.map(p => (cx + (p[0] - cx) * sc).toFixed(1) + ',' + (cy + (p[1] - cy) * sc).toFixed(1)).join('L') + 'Z';
  let grid = ''; for (let x = 0; x <= W; x += 100) grid += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '"/>'; for (let y = 0; y <= H; y += 100) grid += '<line x1="0" y1="' + y + '" x2="' + W + '" y2="' + y + '"/>';
  let rombi = ''; [[230, 230], [780, 560], [820, 150]].forEach(c => { for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; rombi += '<line x1="' + c[0] + '" y1="' + c[1] + '" x2="' + (c[0] + 1400 * Math.cos(a)).toFixed(1) + '" y2="' + (c[1] + 1400 * Math.sin(a)).toFixed(1) + '"/>'; } });
  const terre = [[110, 620, 120, 1.5], [330, 710, 60, 1.3], [900, 700, 105, 1.2], [610, 80, 90, 1.7], [140, 120, 62, 1.1], [470, 420, 42, 1], [935, 330, 70, 1.4], [705, 385, 36, 1.2], [60, 385, 52, 1.3]];
  let acqua = '', riva = '', mont = '', tratt = '';
  terre.forEach(t => { const pts = costa(t[0], t[1], t[2], t[3]);
    acqua += '<path d="' + path(pts, 1.07, t[0], t[1]) + '" class="w1"/><path d="' + path(pts, 1.15, t[0], t[1]) + '" class="w2"/><path d="' + path(pts, 1.26, t[0], t[1]) + '" class="w3"/>';
    riva += '<path d="' + path(pts, 1, t[0], t[1]) + '"/>';
    const nm = Math.round(t[2] / 9); for (let i = 0; i < nm; i++) { const a = rnd() * 6.28, d = rnd() * t[2] * .55, x = t[0] + Math.cos(a) * d * t[3], y = t[1] + Math.sin(a) * d, h = 6 + rnd() * 8;
      mont += '<path d="M' + (x - h * .9).toFixed(1) + ',' + y.toFixed(1) + ' L' + x.toFixed(1) + ',' + (y - h).toFixed(1) + ' L' + (x + h * .9).toFixed(1) + ',' + y.toFixed(1) + ' M' + x.toFixed(1) + ',' + (y - h).toFixed(1) + ' L' + (x + h * .35).toFixed(1) + ',' + y.toFixed(1) + '"/>'; }
    for (let i = 0; i < 40; i++) { const a = rnd() * 6.28, d = (1.15 + rnd() * .5); tratt += '<circle cx="' + (t[0] + Math.cos(a) * t[2] * t[3] * d).toFixed(0) + '" cy="' + (t[1] + Math.sin(a) * t[2] * d).toFixed(0) + '" r=".9"/>'; } });
  const nave = (x, y, sc) => '<g transform="translate(' + x + ' ' + y + ') scale(' + sc + ')"><path d="M-22,0 L22,0 L16,9 L-16,9 Z"/><line x1="0" y1="0" x2="0" y2="-34"/><path d="M0,-32 L16,-24 L0,-12 Z"/><path d="M0,-12 L-15,-6 L0,0"/><path d="M0,-34 L9,-32 L0,-30" /></g>';
  const naviglio = nave(330, 430, 1) + nave(780, 460, 1.2) + nave(190, 300, .9);
  const lab = [[70, 485, 'Mare dei Bilanci'], [520, 590, 'Oceano Operativo'], [610, 235, 'Golfo del Capitale']].map(l => '<text x="' + l[0] + '" y="' + l[1] + '" class="cl">' + l[2] + '</text>').join('');
  const piega = '<line x1="500" y1="0" x2="500" y2="' + H + '" stroke="#5a3a10" stroke-opacity=".22" stroke-width="2"/><line x1="502" y1="0" x2="502" y2="' + H + '" stroke="#fff" stroke-opacity=".25" stroke-width="2"/><line x1="0" y1="400" x2="' + W + '" y2="400" stroke="#5a3a10" stroke-opacity=".2" stroke-width="2"/><line x1="0" y1="402" x2="' + W + '" y2="402" stroke="#fff" stroke-opacity=".22" stroke-width="2"/>';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
    '<filter id="perg" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".008 .012" numOctaves="5" seed="5" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .55  0 0 0 0 .36  0 0 0 0 .12  0 0 0 1.1 -.25" result="m"/><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="2" result="f"/><feColorMatrix in="f" type="matrix" values="0 0 0 0 .35  0 0 0 0 .22  0 0 0 0 .08  0 0 0 .4 -.12" result="g"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="m"/><feMergeNode in="g"/></feMerge></filter>' +
    '<filter id="inchiostro" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="9" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="2" seed="4" result="s"/><feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.7" result="sa"/><feComposite in="d" in2="sa" operator="in"/></filter>' +
    '<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#5a3a10" stop-opacity=".6"/></radialGradient>' +
    '<radialGradient id="mac1" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#8a5a1c" stop-opacity=".28"/><stop offset="1" stop-color="#8a5a1c" stop-opacity="0"/></radialGradient></defs>' +
    '<rect width="' + W + '" height="' + H + '" fill="#ecdcb4" filter="url(#perg)"/>' +
    '<ellipse cx="820" cy="150" rx="150" ry="110" fill="url(#mac1)"/><ellipse cx="180" cy="560" rx="170" ry="120" fill="url(#mac1)"/><ellipse cx="560" cy="700" rx="140" ry="80" fill="url(#mac1)"/>' + piega +
    '<rect width="' + W + '" height="' + H + '" fill="url(#vig)"/>' +
    '<g filter="url(#inchiostro)"><g class="cg">' + grid + '</g><g class="cr">' + rombi + '</g><g class="cw">' + acqua + '</g><g class="ct">' + riva + '</g><g class="cm">' + mont + '</g><g class="cp">' + tratt + '</g>' +
    '<path d="M 120 560 C 260 470 330 520 450 430 S 640 330 700 380 S 860 300 930 330" class="cd"/><g class="cn">' + naviglio + '</g>' + lab + '<rect x="14" y="14" width="' + (W - 28) + '" height="' + (H - 28) + '" class="cb"/><rect x="24" y="24" width="' + (W - 48) + '" height="' + (H - 48) + '" class="cb2"/></g></svg>';
}
function pHome() {
  const P = (cx, cy, r, deg) => [(cx + r * Math.sin(deg * Math.PI / 180)).toFixed(1), (cy - r * Math.cos(deg * Math.PI / 180)).toFixed(1)].join(',');
  const tick = []; for (let i = 0; i < 72; i++) { const big = i % 18 === 0, mid = i % 6 === 0, r2 = big ? 160 : mid ? 167 : 171; const [x1, y1] = P(200, 200, 176, i * 5).split(','), [x2, y2] = P(200, 200, r2, i * 5).split(',');
    tick.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke-width="' + (big ? 1.8 : mid ? 1.2 : .8) + '"/>'); }
  // rosa dei venti sullo sfondo: a bassa opacita' cosi' l'ago resta in primo piano
  const rosa = []; const punta = (deg, r, w) => { const t = P(200, 200, r, deg), l = P(200, 200, w, deg - 45), rr = P(200, 200, w, deg + 45);
    rosa.push('<polygon points="' + t + ' ' + l + ' 200,200" class="rs"/><polygon points="' + t + ' ' + rr + ' 200,200" class="rc"/>'); };
  for (let i = 0; i < 8; i++) punta(i * 45 + 22.5, 78, 20);
  for (let i = 0; i < 4; i++) punta(i * 90 + 45, 108, 26);
  for (let i = 0; i < 4; i++) punta(i * 90, 140, 30);
  const gradi = [30, 60, 120, 150, 210, 240, 300, 330].map(g => { const [x, y] = P(200, 200, 148, g).split(','); return '<text x="' + x + '" y="' + (+y + 3.5) + '" text-anchor="middle" class="dg">' + g + '</text>'; }).join('');
  const viti = [22, 67, 112, 157, 202, 247, 292, 337].map(g => { const [x, y] = P(200, 200, 194, g).split(','); return '<g transform="rotate(' + (g * 2) % 180 + ' ' + x + ' ' + y + ')"><circle cx="' + x + '" cy="' + y + '" r="2.8" fill="url(#perno)"/><line x1="' + (x - 2) + '" y1="' + y + '" x2="' + (+x + 2) + '" y2="' + y + '" stroke="#2b1a05" stroke-width=".9"/></g>'; }).join('');
  const lett = ['n', 'e', 's', 'o'].map((k, i) => { const x = (200 + 148 * Math.sin(i * Math.PI / 2)).toFixed(1), y = (200 - 148 * Math.cos(i * Math.PI / 2)).toFixed(1);
    return '<g class="lt" data-lt="' + k + '"><circle cx="' + x + '" cy="' + y + '" r="28" fill="transparent"/><circle cx="' + x + '" cy="' + y + '" r="16" class="lt-b"/><text x="' + x + '" y="' + (+y + 9) + '" text-anchor="middle" class="bl">' + 'NESO'[i] + '</text></g>'; }).join('');
  const pt = k => { const p = PUNTI[k]; return '<div class="pw ' + k + '"><button class="pt" data-pt="' + k + '"><small>' + p.lett + '</small><b>' + p.nome + '</b></button></div>'; };
  const rs = Object.values(R), nAff = rs.filter(usabile).length, nVal = rs.filter(r => r.valutazione && r.valutazione.valore_per_azione != null).length, n10 = rs.filter(r => r.storia_10_anni).length;
  const stat = (n, t) => '<div class="st-i"><b>' + n + '</b><span>' + t + '</span></div>';
  const defs = '<defs>' +
    '<linearGradient id="lg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4dba0"/><stop offset=".35" stop-color="#c8963a"/><stop offset=".7" stop-color="#8a5c16"/><stop offset="1" stop-color="#4f3309"/></linearGradient>' +
    '<linearGradient id="lg2" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f1d595"/><stop offset=".4" stop-color="#b9852f"/><stop offset="1" stop-color="#5a3a0c"/></linearGradient>' +
    '<radialGradient id="faccia" cx=".5" cy=".5" r=".5"><stop offset="0" style="stop-color:var(--panel)"/><stop offset=".78" style="stop-color:color-mix(in srgb,var(--panel) 92%,var(--brass))"/><stop offset="1" style="stop-color:color-mix(in srgb,var(--panel) 62%,#3a2408)"/></radialGradient>' +
    '<radialGradient id="incavo" cx=".5" cy=".5" r=".5"><stop offset=".86" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>' +
    '<linearGradient id="vetro" x1=".15" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<linearGradient id="agoL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9c274"/><stop offset="1" stop-color="#c38a2b"/></linearGradient><linearGradient id="agoD" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8e5f16"/><stop offset="1" stop-color="#5d3c0a"/></linearGradient>' +
    '<linearGradient id="sL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d4d7dc"/><stop offset="1" stop-color="#a9aeb6"/></linearGradient><linearGradient id="sD" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d838d"/><stop offset="1" stop-color="#555b66"/></linearGradient>' +
    '<radialGradient id="perno" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#d9b562"/><stop offset="1" stop-color="#5a3a0c"/></radialGradient>' +
    '<filter id="legno" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.4" numOctaves="3" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .20  0 0 0 0 .10  0 0 0 0 .02  2.2 0 0 0 -.75" result="g"/><feComposite in="g" in2="SourceAlpha" operator="in" result="gg"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="gg"/></feMerge></filter><filter id="legnoA" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.5 0.015" numOctaves="3" seed="3" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .20  0 0 0 0 .10  0 0 0 0 .02  2.2 0 0 0 -.75" result="g"/><feComposite in="g" in2="SourceAlpha" operator="in" result="gg"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="gg"/></feMerge></filter>' +
    '<filter id="ombra" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="4" dy="7" stdDeviation="3.2" flood-color="#1a1005" flood-opacity=".42"/></filter>' +
    '<filter id="ombra2" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2" flood-color="#1a1005" flood-opacity=".35"/></filter></defs>';
  return '<section class="home-in"><div class="carta">' + carta() + '</div><div class="hero"><h2>Bin<span>nacle</span></h2><p>Il binnacolo è la custodia della bussola di bordo. Questa è la nostra: valutare le aziende con i dati ufficiali, senza scorciatoie e senza stime.</p></div>' +
    '<div class="rosa">' + pt('n') + pt('o') +
    '<div class="dial"><svg viewBox="-10 -10 420 440" role="img" aria-label="Bussola con quattro sezioni: Dati storici a nord, Valutazioni a est, Guida a sud, Giornale di bordo a ovest">' + defs +
    '<ellipse cx="200" cy="404" rx="150" ry="14" fill="#1a1005" opacity=".18"/>' +
    '<g filter="url(#legno)"><circle cx="200" cy="200" r="207" fill="none" stroke="url(#lg2)" stroke-width="6"/></g><circle cx="200" cy="200" r="204" fill="none" stroke="#2b1a05" stroke-opacity=".35" stroke-width=".8"/>' +
    '<g filter="url(#ombra2)"><circle cx="-6" cy="200" r="7" fill="url(#perno)"/><circle cx="406" cy="200" r="7" fill="url(#perno)"/></g>' +
    '<g filter="url(#legno)"><circle cx="200" cy="200" r="198" fill="url(#lg1)"/><circle cx="200" cy="200" r="190" fill="url(#lg2)"/></g><circle cx="200" cy="200" r="184" class="gola"/>' +
    '<circle cx="200" cy="200" r="182" fill="url(#faccia)"/><circle cx="200" cy="200" r="182" fill="url(#incavo)"/>' +
    '<circle cx="200" cy="200" r="156" class="b3"/><circle cx="200" cy="200" r="120" class="b3 tr"/>' +
    '<g class="vt">' + viti + '</g><g class="tk">' + tick.join('') + '</g><g class="rosa-v">' + rosa.join('') + '</g>' + gradi + lett +
    '<polygon points="193,17 207,17 200,34" class="ind"/><text x="152" y="258" text-anchor="middle" class="ins">BINNACLE</text><text x="250" y="258" text-anchor="middle" class="ins2">SEC · 10-K</text>' +
    '<g filter="url(#ombra)"><g id="ago-t"><g class="ago-s">' +
    '<polygon points="200,38 214,200 200,200" fill="url(#agoL)"/><polygon points="200,38 200,200 186,200" fill="url(#agoD)"/>' +
    '<polygon points="200,362 214,200 200,200" fill="url(#sD)"/><polygon points="200,362 200,200 186,200" fill="url(#sL)"/>' +
    '</g></g></g>' +
    '<g filter="url(#ombra2)"><circle cx="200" cy="200" r="14" fill="url(#perno)"/></g><circle cx="200" cy="200" r="14" fill="none" stroke="#3a2408" stroke-opacity=".5" stroke-width="1"/><circle cx="200" cy="200" r="3.2" fill="#2b1a05"/>' +
    '<clipPath id="cv"><circle cx="200" cy="200" r="182"/></clipPath><ellipse cx="150" cy="105" rx="120" ry="70" transform="rotate(-28 150 105)" fill="url(#vetro)" clip-path="url(#cv)" pointer-events="none"/>' +
    '</svg></div>' +
    pt('e') + pt('s') + '</div>' +
    '<div class="info" id="info" aria-live="polite">' + infoHtml(null) + '</div>' +
    '<p class="altra"><a href="#rotta">Preferisci un viaggio? Prova la rotta a scorrimento →</a></p><div class="stat">' + stat(rs.length, 'aziende') + stat(nAff, 'affidabili (7 e oltre)') + stat(nVal, 'con una valutazione') + stat(n10, 'con 10 anni di storia') + '</div></section>';
}
let AGO = 0, ATTIVO = null; const ST = { ang: 0 };
function infoHtml(k) {
  if (!k) return '<p class="hint">Passa il cursore su una lettera della bussola o su un titolo: qui compare cosa trovi in quella sezione.</p>';
  const p = PUNTI[k];
  return '<b>' + p.nome + '</b><p>' + p.testo + '</p><div class="chips">' + p.link.map(l => '<a href="#' + l[0] + (NEEDT[l[0]] ? '-' + tk : '') + '">' + l[1] + '</a>').join('') + '</div>';
}
function bussola() {
  const ago = $('ago-t'); if (!ago) return;
  // fisica a molla smorzata: la lancetta accelera, supera di poco il bersaglio e si assesta come un ago magnetico
  let ang = ST.ang, vel = 0, tgt = AGO, raf = 0, t0 = 0;
  const passo = t => { const dt = Math.min(.034, (t - t0) / 1000 || .016); t0 = t; const k = 38, c = 8.2;
    vel += (-k * (ang - tgt) - c * vel) * dt; ang += vel * dt; ago.style.transform = 'rotate(' + ang + 'deg)'; ST.ang = ang;
    if (Math.abs(vel) < .05 && Math.abs(ang - tgt) < .05) { ang = tgt; ST.ang = ang; ago.style.transform = 'rotate(' + ang + 'deg)'; raf = 0; } else raf = requestAnimationFrame(passo); };
  const ruota = deg => { const d = ((deg - tgt) % 360 + 540) % 360 - 180; tgt += d; AGO = tgt; if (!raf) { t0 = performance.now(); raf = requestAnimationFrame(passo); } };
  const tocco = () => matchMedia('(hover: none)').matches;
  const mostra = k => {
    ATTIVO = k; ruota(PUNTI[k].ang); $('info').innerHTML = infoHtml(k);
    document.querySelectorAll('.pt').forEach(b => b.classList.toggle('on', b.dataset.pt === k));
    document.querySelectorAll('.lt').forEach(g => g.classList.toggle('on', g.dataset.lt === k));
  };
  ago.style.transform = 'rotate(' + ST.ang + 'deg)';
  if (ATTIVO) mostra(ATTIVO);
  const vai = k => { if (tocco()) mostra(k); else go(PUNTI[k].link[0][0]); };
  document.querySelectorAll('.pt').forEach(b => { const k = b.dataset.pt; b.onmouseenter = () => { if (!tocco()) mostra(k); }; b.onfocus = () => mostra(k); b.onclick = () => vai(k); });
  document.querySelectorAll('.lt').forEach(g => { const k = g.dataset.lt; g.onmouseenter = () => { if (!tocco()) mostra(k); }; g.onclick = () => vai(k); });
  const dial = document.querySelector('.dial');
  if (dial && !tocco()) {
    dial.onmousemove = e => { if (e.target.closest && e.target.closest('.lt')) return; const r = dial.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.4773);
      if (Math.hypot(dx, dy) < 12) return; ruota(Math.atan2(dx, -dy) * 180 / Math.PI); };
    dial.onmouseleave = () => ruota(ATTIVO ? PUNTI[ATTIVO].ang : 0);
  }
}
function pGuida() {
  return '<div class="top"><div><h2>Guida ai modelli</h2><p class="sub">Cosa fa ogni pagina, quando serve e dove i numeri vanno presi con cautela.</p></div></div>' +
  '<div class="box warn">Binnacle è un prototipo di studio. Non è consulenza finanziaria: i valori sono stime del modello e dipendono da ipotesi che qui sono esplicite.</div>' +
  '<h3>1 · Da dove vengono i dati</h3><p>Dai bilanci 10-K depositati alla SEC: conto economico, stato patrimoniale e rendiconto finanziario. Per ogni anno si usa il dato del 10-K di quell’anno, come è stato pubblicato. Se un 10-K successivo riespone lo stesso dato in modo molto diverso, lo segnaliamo ma non lo sostituiamo. Se un dato non c’è, resta vuoto e lo diciamo: non si stima. Lo storico di riferimento è di dieci anni.</p>' +
  '<h3>2 · Il punteggio di affidabilità (0–10)</h3><div class="grid2"><div class="box bad"><b>Sotto 4 · non considerabile.</b> I dati o il tipo di azienda non permettono una valutazione affidabile.</div><div class="box warn"><b>Da 4 a 6 · da verificare nel 10-K.</b> Il modello funziona ma c’è qualcosa da controllare a mano.</div><div class="box ok"><b>7 e oltre · affidabile.</b> Dati completi e senza anomalie rilevanti.</div></div>' +
  '<p>Il punteggio scende per la storia breve (mezzo punto per ogni anno mancante), per perdite operative o patrimonio negativo, per anomalie non spiegate nel bilancio e per ROIC fuori dall’ordinario. Le società finanziarie, i REIT, le SPAC, le materie prime e le cicliche sono fuori perimetro: il modello non è costruito per loro.</p>' +
  '<h3>3 · Crescita fondamentale</h3><p>Una azienda cresce se reinveste e se quel reinvestimento rende. Il motore ricostruisce, anno per anno, il capitale investito (con i leasing convertiti in debito e R&S e marketing capitalizzati), il reinvestimento e il ROIC, in cinque varianti contabili. Le pagine <i>Sintesi</i>, <i>Motore</i> e <i>Anomalie</i> mostrano i numeri e dove il bilancio non torna.</p>' +
  '<h3>4 · I modelli di valutazione</h3><div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))"><div class="card"><small>Automatico</small><b style="font:600 17px var(--f-disp)">Autopilota</b><p class="sub">Un DCF che si imposta da solo: la crescita viene dal reinvestimento storico per il ROIC (con un tetto), il costo del capitale dai beta di settore. Serve per un primo colpo d’occhio. È una versione in taratura.</p></div><div class="card"><small>Automatico</small><b style="font:600 17px var(--f-disp)">Ancora</b><p class="sub">Il valore di un’azienda che non cresce: utile normalizzato su cinque anni di margini, diviso per il costo del capitale. È il pavimento: se il prezzo sta sotto, il margine di sicurezza è alto.</p></div><div class="card"><small>Manuale</small><b style="font:600 17px var(--f-disp)">Decidi la rotta</b><p class="sub">Il DCF in cui scegli tu crescita, margini, reinvestimento e costo del capitale, partendo dalla storia dell’azienda. Serve quando hai una tesi diversa da quella dei numeri.</p></div></div>' +
  '<h3>5 · Avvertenze e limiti</h3><ul class="pen"><li>Se il modello dà un valore negativo non lo mostriamo: vuol dire che per quella azienda il modello non è affidabile.</li><li>Le aziende che riacquistano molte azioni o reinvestono poco hanno una crescita calcolata bassa: il valore può risultare molto sotto il prezzo anche per aziende solide (ad esempio KO e PG).</li><li>Utility e aziende molto indebitate hanno strutture di capitale che il modello tratta male.</li><li>Gli emittenti esteri (che non depositano il 10-K) sono esclusi.</li><li>Un dato aggiornato non è un dato in tempo reale: guarda la data in alto.</li></ul>';
}
const BORDO = [
  { data: '04/12/2026', titolo: 'Come lavoriamo: tre regole', testo: 'Primo: i dati sono quelli ufficiali del 10-K di ogni anno, non quelli dei data provider. Secondo: servono dieci anni di storia, e dove ne mancano lo diciamo e lo scontiamo nel punteggio. Terzo: nessuna stima per riempire i buchi. Se un numero non esiste resta vuoto, e il modello lo dichiara.' }
];
function pBordo() {
  return '<div class="top"><div><h2>Giornale di bordo</h2><p class="sub">Le nostre mappe: note di metodo, tesi e cosa ne pensa il team.</p></div></div>' +
    BORDO.map(e => '<article class="nota-b"><small>' + e.data + '</small><h3>' + e.titolo + '</h3><p>' + e.testo + '</p></article>').join('') +
    '<article class="nota-b vuota"><small>In arrivo</small><h3>Le tesi sulle aziende</h3><p>Qui pubblicheremo cosa pensiamo dei titoli che studiamo, con i numeri della piattaforma accanto. Per ora è vuoto: scriveremo solo quello che abbiamo davvero analizzato.</p></article>';
}

/* ---------- home 2: la rotta (scorrimento) ---------- */
const ISOLE = [
  { k: 'n', x: 170, y: 560, glifo: 'castello', ordine: 0 },
  { k: 'e', x: 830, y: 1420, glifo: 'faro', ordine: 1 },
  { k: 's', x: 170, y: 2290, glifo: 'mulino', ordine: 2 },
  { k: 'o', x: 830, y: 3130, glifo: 'bandiera', ordine: 3 }
];
const ROTTA_PTS = [[500, 190], [480, 380], [445, 600], [560, 850], [640, 1120], [600, 1450], [500, 1730], [390, 2000], [430, 2330], [560, 2610], [640, 2880], [600, 3170], [520, 3420]];
const MONDO = { w: 1000, h: 3800 };
function rottaPath() {
  const p = ROTTA_PTS; let d = 'M' + p[0].join(',');
  for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
    d += ' C' + (b[0] + (c[0] - a[0]) / 6).toFixed(1) + ',' + (b[1] + (c[1] - a[1]) / 6).toFixed(1) + ' ' + (c[0] - (e[0] - b[0]) / 6).toFixed(1) + ',' + (c[1] - (e[1] - b[1]) / 6).toFixed(1) + ' ' + c[0] + ',' + c[1]; }
  return d;
}
function glifoIsola(g) {
  const st = 'fill="#e8d6a8" stroke="#3a2410" stroke-width="1.6" stroke-linejoin="round"';
  if (g === 'castello') return '<g ' + st + '><path d="M-26,16 L-26,-12 L-18,-12 L-18,-18 L-10,-18 L-10,-12 L10,-12 L10,-18 L18,-18 L18,-12 L26,-12 L26,16 Z"/><path d="M-6,16 L-6,2 A6,6 0 0 1 6,2 L6,16"/><path d="M0,-18 L0,-40 L16,-34 L0,-28" fill="#8c2f1c"/></g>';
  if (g === 'faro') return '<g ' + st + '><path d="M-14,18 L-8,-26 L8,-26 L14,18 Z"/><rect x="-10" y="-38" width="20" height="12"/><path d="M-12,-38 L0,-50 L12,-38 Z" fill="#8c2f1c"/><path d="M-8,-4 L8,-4 M-10,8 L10,8" fill="none"/></g><path d="M12,-32 L62,-48 M12,-32 L62,-16" stroke="#c8963a" stroke-width="1.6" class="raggio"/>';
  if (g === 'mulino') return '<g ' + st + '><path d="M-14,18 L-9,-14 L9,-14 L14,18 Z"/><path d="M-11,-14 L0,-26 L11,-14 Z" fill="#b99a62"/></g><g stroke="#3a2410" stroke-width="2" class="pale"><line x1="0" y1="-14" x2="-26" y2="-36"/><line x1="0" y1="-14" x2="26" y2="-36"/><line x1="0" y1="-14" x2="-26" y2="8"/><line x1="0" y1="-14" x2="26" y2="8"/></g>';
  return '<g ' + st + '><path d="M-18,18 L-18,-2 L0,-14 L18,-2 L18,18 Z"/><rect x="-4" y="4" width="8" height="14"/></g><line x1="26" y1="18" x2="26" y2="-44" stroke="#3a2410" stroke-width="2"/><path d="M26,-44 L52,-38 L26,-30 Z" fill="#8c2f1c" stroke="#3a2410" stroke-width="1.2" class="vessillo"/>';
}
function caravella() {
  return '<g class="nave-s"><g class="nave-b">' +
    '<path d="M-52,8 C-46,30 -30,36 0,36 C30,36 46,30 58,2 L58,-6 L40,-6 L40,-14 L24,-14 L24,-6 L-34,-6 L-34,-18 L-52,-18 Z" fill="#6b4220" stroke="#2b1708" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M-52,6 C-44,16 -30,20 0,20 C30,20 46,16 58,-2" fill="none" stroke="#e3c27a" stroke-width="2.4"/><path d="M-50,-2 L56,-2" stroke="#3a2410" stroke-width="1" opacity=".6"/>' +
    '<circle cx="-14" cy="9" r="2" fill="#1a0f06"/><circle cx="4" cy="9" r="2" fill="#1a0f06"/><circle cx="22" cy="9" r="2" fill="#1a0f06"/>' +
    '<line x1="-18" y1="-6" x2="-18" y2="-96" stroke="#2b1708" stroke-width="3"/><line x1="12" y1="-6" x2="12" y2="-112" stroke="#2b1708" stroke-width="3"/><line x1="40" y1="-14" x2="40" y2="-72" stroke="#2b1708" stroke-width="2.4"/>' +
    '<line x1="58" y1="-6" x2="82" y2="-22" stroke="#2b1708" stroke-width="3"/>' +
    '<g class="vela"><path d="M-36,-88 L0,-88 L-2,-38 C-14,-30 -26,-30 -38,-38 Z" fill="#f1e4c0" stroke="#4a3012" stroke-width="1.6"/><path d="M-18,-84 L-18,-42 M-36,-62 L0,-62" stroke="#4a3012" stroke-width=".8" opacity=".5"/></g>' +
    '<g class="vela v2"><path d="M-8,-106 L34,-106 L32,-40 C20,-30 4,-30 -10,-40 Z" fill="#f1e4c0" stroke="#4a3012" stroke-width="1.6"/><circle cx="12" cy="-72" r="11" fill="none" stroke="#8c2f1c" stroke-width="2"/><path d="M12,-82 L14.5,-72 L12,-62 L9.5,-72 Z M2,-72 L12,-74.5 L22,-72 L12,-69.5 Z" fill="#8c2f1c"/></g>' +
    '<g class="vela v3"><path d="M40,-70 L66,-24 L38,-24 Z" fill="#ead9aa" stroke="#4a3012" stroke-width="1.6"/></g>' +
    '<path d="M12,-112 L34,-106 L12,-100 Z" fill="#8c2f1c" class="vessillo"/><path d="M-18,-96 L-2,-92 L-18,-88 Z" fill="#c8963a" class="vessillo"/>' +
    '</g></g>';
}
function mondoRotta() {
  let sd = 3; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const costa = (cx, cy, r, k) => { const n = 9, ph = [rnd() * 6, rnd() * 6, rnd() * 6]; let pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832, rr = r * (1 + .3 * Math.sin(2 * a + ph[0]) + .2 * Math.sin(3 * a + ph[1]) + .1 * Math.sin(5 * a + ph[2])); pts.push([cx + rr * Math.cos(a) * k, cy + rr * Math.sin(a)]); }
    let amp = r * .2; for (let it = 0; it < 5; it++) { const nx = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, off = (rnd() - .5) * 2 * amp * Math.min(1, L / (r * .6)); nx.push(p, [(p[0] + q[0]) / 2 - dy / L * off, (p[1] + q[1]) / 2 + dx / L * off]); } pts = nx; amp *= .55; } return pts; };
  const path = (pts, sc, cx, cy) => 'M' + pts.map(p => (cx + (p[0] - cx) * sc).toFixed(1) + ',' + (cy + (p[1] - cy) * sc).toFixed(1)).join('L') + 'Z';
  let acqua = '', riva = '', mont = '', tratt = '', gl = '', et = '';
  const isola = (x, y, r, k, mn) => { const pts = costa(x, y, r, k);
    acqua += '<path d="' + path(pts, 1.07, x, y) + '" class="w1"/><path d="' + path(pts, 1.15, x, y) + '" class="w2"/><path d="' + path(pts, 1.27, x, y) + '" class="w3"/>';
    riva += '<g filter="url(#ombrat)"><path d="' + path(pts, 1, x, y) + '"/></g>';
    for (let i = 0; i < mn; i++) { const a = rnd() * 6.28, d = (.35 + rnd() * .5) * r, xx = x + Math.cos(a) * d * k, yy = y + Math.sin(a) * d * .85, h = 6 + rnd() * 9;
      mont += '<path d="M' + (xx - h * .9).toFixed(1) + ',' + yy.toFixed(1) + ' L' + xx.toFixed(1) + ',' + (yy - h).toFixed(1) + ' L' + (xx + h * .9).toFixed(1) + ',' + yy.toFixed(1) + ' M' + xx.toFixed(1) + ',' + (yy - h).toFixed(1) + ' L' + (xx + h * .35).toFixed(1) + ',' + yy.toFixed(1) + '"/>'; }
    for (let i = 0; i < 46; i++) { const a = rnd() * 6.28, d = 1.2 + rnd() * .6; tratt += '<circle cx="' + (x + Math.cos(a) * r * k * d).toFixed(0) + '" cy="' + (y + Math.sin(a) * r * d).toFixed(0) + '" r="1"/>'; } };
  ISOLE.forEach(o => { isola(o.x, o.y, 118, 1.45, 14); gl += '<g transform="translate(' + o.x + ' ' + o.y + ')"><g class="gl" data-i="' + o.ordine + '" filter="url(#ombra3)">' + glifoIsola(o.glifo) + '</g></g>';
    const p = PUNTI[o.k]; et += '<circle cx="' + o.x + '" cy="' + o.y + '" r="190" class="alone" data-i="' + o.ordine + '"/><text x="' + o.x + '" y="' + (o.y + 128) + '" text-anchor="middle" class="eti" data-i="' + o.ordine + '">' + p.nome + '</text>'; });
  [[90, 250, 36, 1.2], [900, 330, 46, 1.3], [880, 900, 40, 1.2], [90, 1080, 42, 1.4], [100, 1750, 34, 1.1], [900, 1880, 44, 1.3], [110, 2800, 40, 1.2], [900, 2540, 34, 1.2], [160, 3400, 44, 1.3], [880, 3420, 38, 1.2]].forEach(a => isola(a[0], a[1], a[2], a[3], 4));
  let grid = ''; for (let x = 0; x <= MONDO.w; x += 100) grid += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + MONDO.h + '"/>'; for (let y = 0; y <= MONDO.h; y += 100) grid += '<line x1="0" y1="' + y + '" x2="' + MONDO.w + '" y2="' + y + '"/>';
  let rombi = ''; [[500, 780], [500, 1850], [500, 2900]].forEach(c => { for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; rombi += '<line x1="' + c[0] + '" y1="' + c[1] + '" x2="' + (c[0] + 900 * Math.cos(a)).toFixed(1) + '" y2="' + (c[1] + 900 * Math.sin(a)).toFixed(1) + '"/>'; } });
  let onde = ''; for (let i = 0; i < 150; i++) { const x = 40 + rnd() * 920, y = 60 + rnd() * (MONDO.h - 120); if (ISOLE.some(o => Math.hypot((x - o.x) / 1.75, y - o.y) < 175)) continue;
    onde += '<path d="M' + x.toFixed(0) + ',' + y.toFixed(0) + ' q5,-5 10,0 t10,0 t10,0" class="on" style="animation-delay:-' + (rnd() * 6).toFixed(1) + 's;animation-duration:' + (4 + rnd() * 3).toFixed(1) + 's"/>'; }
  let tiles = ''; for (let y = 0, i = 0; y < MONDO.h; y += 800, i++) tiles += '<rect x="0" y="' + y + '" width="1000" height="801" fill="#ecdcb4" filter="url(#perg)"/>';
  let mac = ''; for (let i = 0; i < 9; i++) mac += '<ellipse cx="' + (rnd() * 1000).toFixed(0) + '" cy="' + (rnd() * MONDO.h).toFixed(0) + '" rx="' + (90 + rnd() * 120).toFixed(0) + '" ry="' + (70 + rnd() * 90).toFixed(0) + '" fill="url(#mac1)"/>';
  const MARI = [[330, 300, 'Hic sunt numeri'], [90, 430, 'Mare dei Bilanci'], [720, 790, 'Capo dei Ricavi'], [300, 1100, 'Golfo del Capitale'], [700, 1690, 'Mare dei Margini'], [190, 1890, 'Oceano Operativo'], [740, 2570, 'Stretto del Rischio'], [310, 2810, 'Baia del Debito'], [720, 3400, 'Porto sicuro']];
  const lab = MARI.map(l => '<text x="' + l[0] + '" y="' + l[1] + '" text-anchor="middle" class="cl mare">' + l[2] + '</text>').join('');
  const nave = (x, y, sc) => '<g transform="translate(' + x + ' ' + y + ') scale(' + sc + ')"><path d="M-22,0 L22,0 L16,9 L-16,9 Z"/><line x1="0" y1="0" x2="0" y2="-34"/><path d="M0,-32 L16,-24 L0,-12 Z"/><path d="M0,-12 L-15,-6 L0,0"/></g>';
  const navi = nave(150, 700, .9) + nave(870, 1150, 1) + nave(110, 1500, .8) + nave(880, 2260, .9) + nave(130, 2560, 1) + nave(900, 2980, .8) + nave(120, 3200, .9);
  const rosa = (x, y) => { let r = ''; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, L = i % 2 ? 26 : 44; r += '<path d="M' + x + ',' + y + ' L' + (x + 7 * Math.cos(a - .5)).toFixed(1) + ',' + (y + 7 * Math.sin(a - .5)).toFixed(1) + ' L' + (x + L * Math.cos(a)).toFixed(1) + ',' + (y + L * Math.sin(a)).toFixed(1) + ' L' + (x + 7 * Math.cos(a + .5)).toFixed(1) + ',' + (y + 7 * Math.sin(a + .5)).toFixed(1) + ' Z" fill="#c9ab72" fill-opacity=".7"/>'; } return r + '<circle cx="' + x + '" cy="' + y + '" r="52" fill="none"/><text x="' + x + '" y="' + (y - 58) + '" text-anchor="middle" class="cl" style="font-size:20px">N</text>'; };
  const rp = rottaPath();
  return '<svg id="mondo" viewBox="0 0 ' + MONDO.w + ' ' + MONDO.h + '" width="' + MONDO.w + '" height="' + MONDO.h + '" aria-hidden="true"><defs>' +
    '<filter id="perg" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".008 .012" numOctaves="5" seed="5" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .55  0 0 0 0 .36  0 0 0 0 .12  0 0 0 1.1 -.25" result="m"/><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="2" result="f"/><feColorMatrix in="f" type="matrix" values="0 0 0 0 .35  0 0 0 0 .22  0 0 0 0 .08  0 0 0 .4 -.12" result="g"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="m"/><feMergeNode in="g"/></feMerge></filter>' +
    '<filter id="inchiostro" x="-2%" y="-1%" width="104%" height="102%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="9" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="3" xChannelSelector="R" yChannelSelector="G"/></filter>' +
    '<radialGradient id="mac1" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#8a5a1c" stop-opacity=".26"/><stop offset="1" stop-color="#8a5a1c" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="bordi" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a3a10" stop-opacity=".5"/><stop offset=".12" stop-color="#5a3a10" stop-opacity="0"/><stop offset=".88" stop-color="#5a3a10" stop-opacity="0"/><stop offset="1" stop-color="#5a3a10" stop-opacity=".5"/></linearGradient>' +
    '<filter id="ombrat" x="-15%" y="-15%" width="140%" height="145%"><feDropShadow dx="7" dy="13" stdDeviation="6" flood-color="#2a1505" flood-opacity=".38"/></filter><filter id="ombra3" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="3" dy="6" stdDeviation="2.4" flood-color="#2a1505" flood-opacity=".45"/></filter><filter id="ombranave" x="-30%" y="-30%" width="170%" height="190%"><feDropShadow dx="12" dy="26" stdDeviation="7" flood-color="#1f1004" flood-opacity=".36"/></filter><mask id="scia"><path id="rm" d="' + rp + '" fill="none" stroke="#fff" stroke-width="12" stroke-dasharray="0 99999"/></mask></defs>' +
    tiles + mac + '<g class="onde">' + onde + '</g><rect width="1000" height="' + MONDO.h + '" fill="url(#bordi)"/>' +
    '<g filter="url(#inchiostro)"><g class="cg">' + grid + '</g><g class="cr">' + rombi + '</g><g class="cw">' + acqua + '</g><g class="ct">' + riva + '</g><g class="cm">' + mont + '</g><g class="cp">' + tratt + '</g><g class="cn">' + navi + '</g>' + lab +
    '<g class="cn">' + rosa(880, 560) + '</g>' +
    '<path d="' + rp + '" class="cd" style="stroke-opacity:.35"/><g mask="url(#scia)"><path d="' + rp + '" class="cd" style="stroke-width:3.2;stroke-opacity:.95"/></g>' + gl + et +
    '<rect x="14" y="14" width="' + (MONDO.w - 28) + '" height="' + (MONDO.h - 28) + '" class="cb"/></g>' +
    '<g id="scie"></g><g id="barca" filter="url(#ombranave)">' + caravella() + '</g></svg>';
}
function nuvole() {
  let sd = 21; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; let c = '', o = '', g = '';
  for (let i = 0; i < 16; i++) { const x = -300 + rnd() * 1900, y = -100 + rnd() * 5200, w = 160 + rnd() * 220, pezzi = 4 + Math.floor(rnd() * 3); let e = '', ob = '';
    for (let j = 0; j < pezzi; j++) { const dx = (j - pezzi / 2) * w * .28 + (rnd() - .5) * 30, dy = (rnd() - .5) * 26, rx = w * (.22 + rnd() * .16), ry = rx * (.38 + rnd() * .15); e += '<ellipse cx="' + (x + dx).toFixed(0) + '" cy="' + (y + dy).toFixed(0) + '" rx="' + rx.toFixed(0) + '" ry="' + ry.toFixed(0) + '"/>'; ob += '<ellipse cx="' + (x + dx + 70).toFixed(0) + '" cy="' + (y + dy + 120).toFixed(0) + '" rx="' + rx.toFixed(0) + '" ry="' + ry.toFixed(0) + '"/>'; }
    c += '<g class="nb" style="animation-duration:' + (60 + rnd() * 50).toFixed(0) + 's;animation-delay:-' + (rnd() * 60).toFixed(0) + 's">' + e + '</g>'; o += '<g class="nb" style="animation-duration:' + (60 + rnd() * 50).toFixed(0) + 's;animation-delay:-' + (rnd() * 60).toFixed(0) + 's">' + ob + '</g>'; }
  for (let i = 0; i < 5; i++) g += '<g class="gab" style="animation-duration:' + (36 + rnd() * 20).toFixed(0) + 's;animation-delay:-' + (rnd() * 40).toFixed(0) + 's" transform="translate(0 ' + (300 + rnd() * 4400).toFixed(0) + ')"><g class="gb" style="animation-delay:-' + (rnd() * 2).toFixed(1) + 's"><path d="M-12,0 Q-6,-9 0,0 Q6,-9 12,0" /></g></g>';
  return '<svg viewBox="0 0 1000 3800" width="1000" height="3800" aria-hidden="true" style="overflow:visible"><defs><filter id="sf1" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="16"/></filter><filter id="sf2" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="30"/></filter></defs><g class="nom" filter="url(#sf2)">' + o + '</g><g class="nbi" filter="url(#sf1)">' + c + '</g><g class="gul">' + g + '</g></svg>';
}
function insegnaSVG() {
  const P = 'M22,64 Q22,44 44,44 L138,44 Q156,44 166,26 Q176,8 190,8 Q204,8 214,26 Q224,44 242,44 L336,44 Q358,44 358,64 L358,382 Q358,404 336,404 L44,404 Q22,404 22,382 Z';
  const riv = [[36, 58], [344, 58], [36, 390], [344, 390]].map(r => '<circle cx="' + r[0] + '" cy="' + r[1] + '" r="3.4" fill="url(#ferro)" stroke="#1a0f06" stroke-width=".8"/>').join('');
  const stg = 'fill="url(#oro)" stroke="#3a2108" stroke-width="2" stroke-linejoin="round"';
  const stella = (x, y) => '<path d="M' + x + ',' + (y - 7) + ' L' + (x + 2) + ',' + (y - 2) + ' L' + (x + 7) + ',' + y + ' L' + (x + 2) + ',' + (y + 2) + ' L' + x + ',' + (y + 7) + ' L' + (x - 2) + ',' + (y + 2) + ' L' + (x - 7) + ',' + y + ' L' + (x - 2) + ',' + (y - 2) + ' Z" fill="url(#oro)" stroke="#3a2108" stroke-width=".8"/>';
  const ric = [[50, 112, 1, 1], [330, 112, -1, 1], [50, 352, 1, -1], [330, 352, -1, -1]].map(c => '<path d="M' + c[0] + ',' + (c[1] + 12 * c[3]) + ' Q' + c[0] + ',' + c[1] + ' ' + (c[0] + 14 * c[2]) + ',' + c[1] + '" fill="none" stroke="url(#oro)" stroke-width="1.6"/><circle cx="' + (c[0] + 6 * c[2]) + '" cy="' + (c[1] + 6 * c[3]) + '" r="2" fill="#d9b25a"/>').join('');
  return '<svg viewBox="0 0 380 420" class="ins-svg" aria-hidden="true">' +
    '<path d="' + P + '" fill="url(#lgLegno)" filter="url(#legnoI)" stroke="#241405" stroke-width="3.5" stroke-linejoin="round"/>' +
    '<path d="' + P + '" fill="none" stroke="#ffe0a0" stroke-opacity=".28" stroke-width="2" transform="translate(190 226) scale(.985) translate(-190 -226)"/>' +
    '<path d="' + P + '" fill="none" stroke="#d6b87c" stroke-width="7" transform="translate(190 226) scale(.945) translate(-190 -226)"/>' +
    '<path d="' + P + '" fill="none" stroke="#6a4c20" stroke-width="7" stroke-dasharray="2.6 5" transform="translate(190 226) scale(.945) translate(-190 -226)" opacity=".7"/>' +
    '<path d="' + P + '" fill="none" stroke="#f4e2b0" stroke-width="2" stroke-dasharray="2 8" stroke-dashoffset="3" transform="translate(190 226) scale(.945) translate(-190 -226)" opacity=".55"/>' +
    '<rect x="44" y="92" width="292" height="280" rx="12" fill="url(#lgPannello)" filter="url(#legnoI)" stroke="#1c1004" stroke-width="3"/>' +
    '<rect x="44" y="92" width="292" height="280" rx="12" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="6" style="mix-blend-mode:multiply" transform="translate(0 2)" clip-path="inset(0 0 0 0)"/>' +
    '<rect x="51" y="99" width="278" height="266" rx="8" fill="none" stroke="url(#oro)" stroke-width="1.6"/>' + ric +
    '<path d="M22,64 Q22,44 44,44 L78,44 L22,100 Z M358,64 Q358,44 336,44 L302,44 L358,100 Z M22,382 Q22,404 44,404 L78,404 L22,348 Z M358,382 Q358,404 336,404 L302,404 L358,348 Z" ' + stg + '/>' + riv +
    '<g transform="translate(190 44)"><circle r="29" fill="#241405"/><circle r="26" ' + stg + '/><circle r="21" fill="none" stroke="#3a2108" stroke-width="1" stroke-dasharray="1.5 3"/>' +
    '<g fill="none" stroke="#2a1708" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cy="-13" r="3.6"/><path d="M0,-9.5 L0,13 M-8,-5 L8,-5 M-14,4 Q-12,15 0,14 Q12,15 14,4"/><path d="M-14,4 L-18,1 M14,4 L18,1" /></g></g>' +
    stella(96, 34) + stella(284, 34) + '</svg>';
}
function pRotta() {
  const cards = ISOLE.map((o, i) => { const p = PUNTI[o.k]; return '<div class="rc-card" data-i="' + i + '"><div class="trave"></div><div class="lanterna"><i class="cat"></i><div class="lan"><div class="fiamma"></div></div></div><div class="app"><i class="fune f1"></i><i class="fune f2"></i>' + insegnaSVG() + '<div class="luce"></div><div class="rc-in"><small>' + (i + 1) + ' di 4 · ' + p.lett + '</small><h3>' + p.nome + '</h3><p>' + p.testo + '</p><div class="rc-az"><a class="rc-btn" href="#' + p.link[0][0] + (NEEDT[p.link[0][0]] ? '-' + tk : '') + '">' + (i === 0 ? 'Sbarca sull’isola →' : 'Approda →') + '</a>' + p.link.slice(1).map(l => '<a href="#' + l[0] + (NEEDT[l[0]] ? '-' + tk : '') + '">' + l[1] + '</a>').join('') + '</div></div></div></div>'; }).join('');
  return '<div class="viaggio" id="rotta"><svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="lgLegno" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a6a36"/><stop offset=".5" stop-color="#6f4723"/><stop offset="1" stop-color="#52321a"/></linearGradient><linearGradient id="lgPannello" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3e2712"/><stop offset="1" stop-color="#2c1a0b"/></linearGradient><linearGradient id="oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7a4"/><stop offset=".45" stop-color="#d7a548"/><stop offset="1" stop-color="#8b5f1b"/></linearGradient><radialGradient id="ferro" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d9dde0"/><stop offset=".5" stop-color="#6a7076"/><stop offset="1" stop-color="#25282b"/></radialGradient><filter id="legnoI" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".008 .28" numOctaves="4" seed="6" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 .1  0 0 0 0 .05  0 0 0 0 .01  1.6 0 0 0 -.55" result="v"/><feComposite in="v" in2="SourceAlpha" operator="in" result="v2"/><feTurbulence type="fractalNoise" baseFrequency=".02 .5" numOctaves="2" seed="2" result="t2"/><feColorMatrix in="t2" type="matrix" values="0 0 0 0 .9  0 0 0 0 .65  0 0 0 0 .35  .8 0 0 0 -.4" result="l"/><feComposite in="l" in2="SourceAlpha" operator="in" result="l2"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="v2"/><feMergeNode in="l2"/></feMerge></filter></defs></svg><div class="rt-stage" id="rt-stage"><div class="rt-mondo" id="rt-mondo">' + mondoRotta() + '</div>' +
    '<div class="rt-nuv" id="rt-nuv">' + nuvole() + '</div><div class="rt-vig"></div><div class="rt-top"><a href="#home" class="rt-back">← Bussola</a><b>Binnacle</b><span>La rotta</span></div>' +
    '<div class="rt-intro" id="rt-intro"><h2>Salpiamo.</h2><p>Quattro isole, una rotta. Scorri verso il basso e la caravella ti porta da una all’altra.</p><div class="rt-sc">Scorri ↓</div></div>' + cards +
    '<div class="rt-fine" id="rt-fine"><h3>Rotta completata</h3><div class="rc-az"><a class="rc-btn" href="#aziende">Vai alle aziende</a><a href="#home">Torna alla bussola</a></div></div>' +
    '<nav class="rt-dots" id="rt-dots">' + ISOLE.map((o, i) => '<button data-i="' + i + '" aria-label="' + PUNTI[o.k].nome + '"><span>' + PUNTI[o.k].nome + '</span></button>').join('') + '</nav></div></div>';
}
let ROT = null;
function rotta() {
  const root = $('rotta'); if (!root) return;
  const stage = $('rt-stage'), mondo = $('rt-mondo'), svg = $('mondo'), barca = $('barca'), rm = $('rm'), scie = $('scie'), nuv = $('rt-nuv');
  const L = rm.getTotalLength(), N = ISOLE.length, NS = 'http://www.w3.org/2000/svg';
  const pts = []; for (let i = 0; i <= 600; i++) { const q = rm.getPointAtLength(L * i / 600); pts.push([L * i / 600, q.x, q.y]); }
  const vicino = (x, y) => { let best = 1e9, bl = 0; pts.forEach(q => { const d = Math.hypot(q[1] - x, q[2] - y); if (d < best) { best = d; bl = q[0]; } }); return bl; };
  const sosta = ISOLE.map(o => vicino(o.x + (o.x < 500 ? 280 : -280), o.y));
  const eti = [...root.querySelectorAll('.eti')], alo = [...root.querySelectorAll('.alone')], gli = [...root.querySelectorAll('.gl')], mari = [...root.querySelectorAll('.mare')];
  const mariL = mari.map(m => vicino(+m.getAttribute('x'), +m.getAttribute('y')));
  const stops = [0].concat(sosta, [L]);
  const SEG = N + 1, MOVE = .6;
  const cards = [...root.querySelectorAll('.rc-card')], intro = $('rt-intro'), fine = $('rt-fine'), dots = [...root.querySelectorAll('#rt-dots button')];
  const fase = u => { const i = Math.min(SEG - 1, Math.floor(u)), f = u - i; const t = Math.min(1, f / MOVE), e = t * t * (3 - 2 * t); return { i, f, s: stops[i] + (stops[i + 1] - stops[i]) * e, dw: f > MOVE ? 1 : 0 }; };
  // scia: pool di ellissi di schiuma
  const POOL = 46, sc_ = []; for (let i = 0; i < POOL; i++) { const e = document.createElementNS(NS, 'ellipse'); e.setAttribute('class', 'schiuma'); e.setAttribute('opacity', 0); scie.appendChild(e); sc_.push({ e, age: 9, x: 0, y: 0, r: 0 }); }
  let pi = 0, ultimo = 0, W = 0, H = 0, base = 1;
  const misura = () => { W = stage.clientWidth; H = stage.clientHeight; base = Math.max(W / MONDO.w, .8); svg.style.width = MONDO.w * base + 'px'; svg.style.height = MONDO.h * base + 'px'; nuv.firstChild.style.width = MONDO.w * base + 'px'; nuv.firstChild.style.height = MONDO.h * base + 'px'; root.style.height = innerHeight * (SEG + 1.2) + 'px'; };
  misura();
  let us = 0, ut = 0, prevS = 0, dirS = 1, cx = ROTTA_PTS[0][0], cy = ROTTA_PTS[0][1], zoom = 1, heel = 0, tPrev = performance.now(), visto = true;
  const frame = t => {
    ROT.raf = requestAnimationFrame(frame); const dt = Math.min(.05, (t - tPrev) / 1000); tPrev = t;
    const r = root.getBoundingClientRect(); if (r.bottom < -50 || r.top > innerHeight + 50) return;
    const range = root.offsetHeight - innerHeight, p = Math.max(0, Math.min(1, -r.top / range)); ut = p * SEG;
    us += (ut - us) * Math.min(1, dt * 5.5);                         // inerzia: la nave insegue lo scorrimento
    const F = fase(Math.min(us, SEG - 1e-6)), s = F.s, q = rm.getPointAtLength(s), q2 = rm.getPointAtLength(Math.min(L, s + 8)), q0 = rm.getPointAtLength(Math.max(0, s - 8));
    const v = (s - prevS) / Math.max(dt, .001); prevS = s;               // velocita' (unita' di rotta al secondo)
    const dir = q2.x - q0.x >= 0 ? 1 : -1; dirS += (dir - dirS) * Math.min(1, dt * 3.2);   // virata morbida
    heel += ((q2.x - q0.x) * .07 * -1 + Math.max(-6, Math.min(6, v * .02)) - heel) * Math.min(1, dt * 4);
    const bob = Math.sin(t / 650) * 1.8 + Math.sin(t / 310) * .6, ob = Math.sin(t / 820) * 2.4;
    barca.setAttribute('transform', 'translate(' + q.x.toFixed(1) + ' ' + (q.y - 8 + ob).toFixed(1) + ') scale(' + (dirS * 1.05).toFixed(3) + ' 1.05) rotate(' + (bob + heel * dirS).toFixed(2) + ' 0 30)');
    rm.setAttribute('stroke-dasharray', s.toFixed(1) + ' 99999');
    // schiuma: nasce a poppa quando la nave si muove
    const vel = Math.min(1, Math.abs(v) / 120);
    if (vel > .05 && t - ultimo > 55 - 30 * vel) { ultimo = t; const o = sc_[pi++ % POOL]; o.age = 0; o.x = q.x - dir * (46 + Math.random() * 10) + (Math.random() - .5) * 12; o.y = q.y + 30 + Math.random() * 8; o.r = 3 + Math.random() * 3; }
    sc_.forEach(o => { if (o.age > 3) return; o.age += dt; const k = o.age / 3; o.e.setAttribute('cx', o.x.toFixed(1)); o.e.setAttribute('cy', (o.y + k * 6).toFixed(1)); o.e.setAttribute('rx', (o.r + k * 26).toFixed(1)); o.e.setAttribute('ry', ((o.r + k * 26) * .3).toFixed(1)); o.e.setAttribute('opacity', (.7 * (1 - k) * (1 - k)).toFixed(2)); });
    // vicinanza alle isole
    const att = F.dw && us < SEG - 1e-3 ? F.i : -1;
    const vic = ISOLE.map((o, i) => Math.abs(s - sosta[i]) < L * .055 && us < SEG - .02);
    const nv = vic.some(x => x) ? 1 : 0; zoom += ((1 + .22 * nv) - zoom) * Math.min(1, dt * 2.2);   // avvicinamento della camera
    // camera con ritardo morbido
    const tx0 = q.x, ty0 = q.y + 150 * nv; cx += (tx0 - cx) * Math.min(1, dt * 4); cy += (ty0 - cy) * Math.min(1, dt * 4);
    const z = zoom, sc = base * z; let tx = W / 2 - cx * sc, ty = H * .42 - cy * sc; tx = Math.max(W - MONDO.w * sc, Math.min(0, tx)); ty = Math.max(H - MONDO.h * sc, Math.min(0, ty));
    mondo.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + z.toFixed(4) + ')'; mondo.style.transformOrigin = '0 0';
    // strato nuvole in parallasse (si muove piu' veloce della carta)
    const px = tx * 1.32, py = ty * 1.32; nuv.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) scale(' + (z * 1.32).toFixed(4) + ')'; nuv.style.transformOrigin = '0 0';
    eti.forEach(e => e.classList.toggle('on', vic[+e.dataset.i])); alo.forEach(e => e.classList.toggle('on', vic[+e.dataset.i])); gli.forEach(e => e.classList.toggle('on', vic[+e.dataset.i]));
    mari.forEach((m, j) => m.classList.toggle('near', Math.abs(s - mariL[j]) < L * .05));
    cards.forEach((c, i) => { const on = vic[i]; c.classList.toggle('on', on); if (on) { const o = ISOLE[i], cw = c.offsetWidth || 320, x = Math.max(cw / 2 + 10, Math.min(W - cw / 2 - 10, tx + o.x * sc)); c.style.left = x + 'px'; c.style.top = Math.max(60, Math.min(H - c.offsetHeight - 10, ty + (o.y + 192) * sc)) + 'px'; } });
    intro.classList.toggle('off', us > .12); fine.classList.toggle('on', us >= SEG - .5); dots.forEach((d, i) => d.classList.toggle('on', att === i));
  };
  const onResize = () => { misura(); };
  ROT = { raf: requestAnimationFrame(frame) };
  dots.forEach(d => d.onclick = () => { const i = +d.dataset.i, range = root.offsetHeight - innerHeight, u = i + MOVE + .2; scrollTo({ top: root.offsetTop + range * u / SEG, behavior: 'smooth' }); });
  addEventListener('resize', onResize);
  ROT.stop = () => { cancelAnimationFrame(ROT.raf); removeEventListener('resize', onResize); };
}
addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
if (!location.hash) location.hash = 'home'; else render();
