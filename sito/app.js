{
const $ = id => document.getElementById(id);
const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ok = x => x != null && isFinite(x);
const nf = (x, d = 0) => ok(x) ? Number(x).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }) : 'n.d.';
const pc = (x, d = 1) => ok(x) ? (x * 100).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%' : 'n.d.';
const usd = x => ok(x) ? '$' + nf(x, 2) : 'n.d.';
const cls = s => s == null ? 's-nd' : s >= 7 ? 's-ok' : s >= 4 ? 's-warn' : 's-bad';
const liv = s => s == null ? 'dati non letti' : s >= 7 ? 'affidabile' : s >= 4 ? 'da verificare sul 10-K' : 'non considerabile';
const pill = s => `<span class="pill ${cls(s)}">${s == null ? '–' : s + '/10'}</span>`;
const nome = s => String(s || '').replace(/\s*\/[A-Z]{2}\/?\s*$/, '').toLowerCase().replace(/(^|[\s\-&(.])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } } };

let D, R, T, ROWS;
let WL = store.get('binnacle-wl', []);
const st = store.get('binnacle-lista', { f: 'valutabili', s: 'pv', d: 1, q: '' });
const GZ = {};

function row(r) {
  const v = r.valutazione || {}, val = v.valore_per_azione;
  const fuori = (r.fuori_perimetro || []).length > 0;
  return {
    tk: r.ticker, nm: nome(r.nome), set: r.settore, p: r.punteggio, roic: r.roic10, prezzo: r.prezzo, val,
    pv: ok(val) && val > 0 ? r.prezzo / val : null, anc: r.ancora?.valore_per_azione, irr: r.rendimento?.irr, wacc: r.rendimento?.wacc,
    fuori, usab: r.punteggio >= 4 && !fuori
  };
}

function boot() {
  (typeof BINNACLE_DATI !== 'undefined' ? Promise.resolve(BINNACLE_DATI) : fetch('dati.json').then(x => x.json())).then(d => {
    D = d; R = d.r; T = Object.keys(R).sort(); ROWS = T.map(t => row(R[t]));
    const it = s => s ? s.split('-').reverse().join('/') : '';
    $('agg').textContent = `Bilanci aggiornati al ${it(D.aggiornato)}${D.prezzi_del ? ' · prezzi del ' + it(D.prezzi_del) : ''} · ${T.length} aziende nel campione.`;
    window.claude?.hot?.ready ? window.claude.hot.ready(h => { Object.assign(GZ, h?.gz || {}); render() }) : render();
  }).catch(() => { $('main').innerHTML = '<p id="load">I dati non si sono caricati. Ricarica la pagina.</p>' });
}

function route() {
  const h = decodeURIComponent((location.hash || '').slice(1)).toLowerCase();
  if (!h || h === 'mappa') return ['mappa'];
  if (['metodo', 'diario', 'spese'].includes(h)) return [h];
  const t = h.toUpperCase();
  if (R[t]) return ['scheda', t];
  return ['mappa'];
}

function render() {
  const [p, t] = route();
  document.querySelectorAll('#nav a').forEach(a => a.toggleAttribute('aria-current', a.dataset.p === p));
  const m = $('main');
  if (p === 'scheda') { m.innerHTML = scheda(R[t]); after(R[t]); document.title = t + ' · Binnacle'; }
  else if (p === 'metodo') { m.innerHTML = metodo(); document.title = 'Metodo · Binnacle'; }
  else if (p === 'diario' || p === 'spese') { m.innerHTML = presto(p); document.title = 'Binnacle'; }
  else { m.innerHTML = mappa(); drawMap(); lista(); document.title = 'Binnacle'; }
  window.scrollTo(0, 0);
}

/* ---------- MAPPA ---------- */
function lista() {
  const q = st.q.trim().toLowerCase();
  let rs = ROWS.filter(r =>
    st.f === 'tutte' ? true : st.f === 'fuori' ? r.fuori : st.f === 'wl' ? WL.includes(r.tk) :
      st.f === 'sotto' ? r.usab && ok(r.pv) && r.pv < 1 : r.usab);
  if (q) rs = rs.filter(r => (r.tk + ' ' + r.nm + ' ' + r.set).toLowerCase().includes(q));
  const k = st.s, d = st.d;
  rs.sort((a, b) => {
    const x = k === 'wl' ? +WL.includes(a.tk) : a[k], y = k === 'wl' ? +WL.includes(b.tk) : b[k];
    if (!ok(x) && typeof x !== 'string') return 1; if (!ok(y) && typeof y !== 'string') return -1;
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * d;
  });
  $('tb').innerHTML = rs.map(r => `<tr data-t="${E(r.tk)}">
    <td><button class="star" data-w="${E(r.tk)}" aria-pressed="${WL.includes(r.tk)}" aria-label="Metti ${E(r.tk)} nella mia lista">★</button></td>
    <td><b>${E(r.tk)}</b></td><td class="nm">${E(r.nm)}${r.fuori ? ' <span class="sm soft">· fuori perimetro</span>' : ''}</td>
    <td>${pill(r.p)}</td><td>${pc(r.roic)}</td><td>${usd(r.prezzo)}</td><td>${usd(r.val)}</td>
    <td class="${ok(r.pv) && r.pv < 1 ? 'under' : ''}">${ok(r.pv) ? nf(r.pv, 2) : 'n.d.'}</td>
    <td>${ok(r.irr) ? `<span class="${r.irr >= r.wacc ? 'dark-ok' : 'dark-bad'}">${pc(r.irr)}</span>` : 'n.d.'}</td></tr>`).join('') ||
    `<tr><td colspan="9" class="l soft">${st.f === 'wl' ? 'La tua lista è vuota: tocca la stella accanto a un\'azienda per aggiungerla.' : 'Nessuna azienda con questi filtri.'}</td></tr>`;
  $('cnt').textContent = `${rs.length} aziende mostrate. Valore = Autopilota (flussi di cassa a 10 anni). Rendimento atteso = rendimento annuo implicito comprando al prezzo di oggi, in verde se supera il costo del capitale.`;
  document.querySelectorAll('#tab th').forEach(th => th.dataset.s === k ? th.setAttribute('aria-sort', d > 0 ? 'ascending' : 'descending') : th.removeAttribute('aria-sort'));
  store.set('binnacle-lista', st);
}

/* ---------- HOME: la nebbia e la lente ---------- */
const NB = { x0: Math.log(0.25), x1: Math.log(6), ym: 0.8 };
const nbPts = () => ROWS.filter(r => r.usab && ok(r.pv) && ok(r.roic) && r.val > 0);
const nbX = pv => (Math.log(Math.min(Math.max(pv, 0.25), 6)) - NB.x0) / (NB.x1 - NB.x0) * 100;
const nbY = ro => (1 - Math.min(Math.max(ro, 0), NB.ym) / NB.ym) * 100;
function mappa() {
  const pts = nbPts(), sotto = pts.filter(r => r.pv < 1);
  const aff = ROWS.filter(r => r.p >= 7 && !r.fuori).length;
  const dot = (r, lab) => `<i class="d${r.pv < 1 ? ' u' : ''}" style="--px:${nbX(r.pv).toFixed(2)};--py:${nbY(r.roic).toFixed(2)};--s:${12 + Math.min(r.p, 10) * 1.6}px">${lab ? `<b>${E(r.tk)}</b>` : ''}</i>`;
  const grid = [0.2, 0.4, 0.6].map(v => `<span class="gy" style="--py:${nbY(v)}">${v * 100}%</span>`).join('') +
    `<span class="gx" style="--px:${nbX(1)}"></span><span class="gl l">← costa meno del suo valore</span><span class="gl r">costa più del suo valore →</span><span class="gl t">↑ rende di più sul capitale</span>`;
  return `<section id="nebbia"><div class="nb-in">
  <div class="nb-txt">
    <p class="kick">${pts.length} aziende valutate dai loro 10-K</p>
    <h1>Nella nebbia del mercato, <em>${sotto.length} aziende</em> valgono più del loro prezzo</h1>
    <p class="lead">Ogni luce è un’azienda. Muovi la lente per vedere chi è: più in alto rende di più sul capitale investito, più a sinistra costa meno di quanto vale.</p>
    <p class="nb-st" id="nbst" aria-live="polite">La bussola cerca la prima luce…</p>
    <div class="cta"><button class="btn dark" data-go="lista">Tutte le aziende</button><a class="btn" href="#metodo">Come leggiamo i bilanci</a></div>
  </div>
  <div class="nb-plot" id="plot" role="img" aria-label="Mappa nascosta nella nebbia: ROIC a 10 anni contro prezzo diviso valore. Muovi la lente per scoprire le aziende.">
    <div class="nb-l nb-blur">${pts.map(r => dot(r, false)).join('')}</div>
    <div class="nb-fog"></div>
    <div class="nb-l nb-sharp" id="sharp">${grid}${pts.map(r => dot(r, true)).join('')}</div>
    <div class="nb-lens" id="lens"><svg viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="97" fill="none" stroke="#12302a" stroke-width="2.5"/>
      <circle cx="100" cy="100" r="88" fill="none" stroke="#12302a" stroke-opacity=".25"/>
      ${Array.from({ length: 72 }, (_, i) => { const a = i * 5 * Math.PI / 180, l = i % 18 === 0 ? 12 : i % 2 ? 4 : 7; return `<line x1="${100 + 97 * Math.sin(a)}" y1="${100 - 97 * Math.cos(a)}" x2="${100 + (97 - l) * Math.sin(a)}" y2="${100 - (97 - l) * Math.cos(a)}" stroke="#12302a" stroke-width="${i % 18 === 0 ? 2 : 1}"/>`; }).join('')}
      <text x="100" y="28" text-anchor="middle" style="font:600 13px var(--h);fill:#12302a">N</text>
      <g id="ndl"><path d="M100 30 107 100 100 170 93 100Z" fill="#12302a" fill-opacity=".14"/><path d="M100 30 107 100H93Z" fill="#1f7a47" fill-opacity=".85"/><circle cx="100" cy="100" r="5" fill="#12302a"/></g>
    </svg></div>
    <a class="nb-card" id="nbc" href="#mappa"></a>
  </div>
</div>
<div class="nb-figs">
  <div class="fig"><b>${ROWS.length}</b><span>aziende lette dai bilanci SEC</span></div>
  <div class="fig"><b>${aff}</b><span>con affidabilità 7 o più</span></div>
  <div class="fig"><b>${pts.length}</b><span>valutate in automatico</span></div>
  <div class="fig hot"><b>${sotto.length}</b><span>con il prezzo sotto il valore</span></div>
</div></section>
<section class="band" id="s-lista"><div class="in">
  <h2>Le aziende</h2>
  <div class="tools">
    <input id="lq" type="search" placeholder="Filtra per nome, ticker o settore" aria-label="Filtra la lista" value="${E(st.q)}">
    <select id="lf" aria-label="Quali aziende">
      ${[['valutabili', 'Valutabili (affidabilità 4+)'], ['sotto', 'Prezzo sotto il valore'], ['wl', 'La mia lista'], ['tutte', 'Tutte'], ['fuori', 'Fuori perimetro']].map(o => `<option value="${o[0]}"${st.f === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}
    </select>
  </div>
  <table class="stack" id="tab"><thead><tr>
    <th class="l" data-s="wl" aria-label="Nella mia lista"></th><th class="l" data-s="tk">Ticker</th><th class="l" data-s="nm">Azienda</th><th data-s="p">Affidabilità</th><th data-s="roic">ROIC 10 anni</th><th data-s="prezzo">Prezzo</th><th data-s="val">Valore</th><th data-s="pv">Prezzo/valore</th><th data-s="irr">Rendimento atteso</th>
  </tr></thead><tbody id="tb"></tbody></table>
  <p class="sm soft" id="cnt" style="margin-top:10px"></p>
</div></section>`;
}

let nbRaf = 0;
function drawMap() {
  const plot = $('plot'); if (!plot) return;
  cancelAnimationFrame(nbRaf);
  const lens = $('lens'), card = $('nbc'), ndl = $('ndl'), stx = $('nbst');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pts = nbPts(), tour = pts.filter(r => r.pv < 1).sort((a, b) => a.pv - b.pv);
  const seen = new Set();
  let W = 0, H = 0, R = 100, cur = null, tgt = null, rr = still ? 1 : 0, last = -1e9, ti = 0, tt = 0, shown = '', vis = true;
  const at = r => [44 + nbX(r.pv) / 100 * (W - 68), 18 + nbY(r.roic) / 100 * (H - 48)];
  const size = () => { W = plot.clientWidth; H = plot.clientHeight; R = Math.max(64, Math.min(150, Math.min(W, H) * 0.2)); if (!cur && tour[0]) { cur = at(tour[0]); tgt = cur.slice(); } };
  const ro3 = new ResizeObserver(size); ro3.observe(plot); size();
  const io = new IntersectionObserver(e => { vis = e[0].isIntersecting; if (vis) nbRaf = requestAnimationFrame(step); }); io.observe(plot);
  const aim = (x, y) => { const b = plot.getBoundingClientRect(); tgt = [Math.min(Math.max(x - b.left, 0), W), Math.min(Math.max(y - b.top, 0), H)]; last = performance.now(); };
  plot.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) aim(e.clientX, e.clientY); });
  plot.addEventListener('pointerdown', e => aim(e.clientX, e.clientY));
  plot.addEventListener('pointerleave', () => { last = performance.now() - 2500; });
  function step(t) {
    if (!document.body.contains(plot)) { io.disconnect(); ro3.disconnect(); return; }
    if (!vis) return;
    // pilota automatico: quando nessuno muove la lente, visita le aziende sotto il valore
    if (t - last > 3500 && tour.length) {
      if (t - tt > 3400) { tgt = at(tour[ti % tour.length]); ti++; tt = t; }
    }
    if (tgt) { const k = still ? 1 : 0.09; cur = [cur[0] + (tgt[0] - cur[0]) * k, cur[1] + (tgt[1] - cur[1]) * k]; }
    rr = Math.min(1, rr + (still ? 1 : 0.03));
    const r = R * (1 - (1 - rr) ** 3);
    plot.style.setProperty('--x', cur[0].toFixed(1) + 'px'); plot.style.setProperty('--y', cur[1].toFixed(1) + 'px'); plot.style.setProperty('--r', r.toFixed(1) + 'px');
    lens.style.transform = `translate(${(cur[0] - r).toFixed(1)}px,${(cur[1] - r).toFixed(1)}px)`; lens.style.width = lens.style.height = (2 * r).toFixed(1) + 'px';
    // l'azienda sotto la lente e l'ago verso la prossima luce
    let best = null, bd = 1e9, nx = null, nd = 1e9;
    pts.forEach(p => { const [px, py] = at(p), d = Math.hypot(px - cur[0], py - cur[1]); if (d < bd) { bd = d; best = p; } if (p.pv < 1 && d > r * 0.7 && d < nd) { nd = d; nx = [px, py]; } });
    if (nx) ndl.style.transform = `rotate(${Math.atan2(nx[0] - cur[0], cur[1] - nx[1]) * 180 / Math.PI}deg)`;
    const hit = best && bd < r * 0.45 && rr > 0.9 ? best : null;
    if ((hit?.tk || '') !== shown) {
      shown = hit?.tk || '';
      if (hit) {
        seen.add(hit.tk);
        card.href = '#' + hit.tk.toLowerCase();
        card.innerHTML = `<small>${E(hit.tk)} · affidabilità ${hit.p}/10</small><b>${E(hit.nm)}</b><span>ROIC 10 anni <strong>${pc(hit.roic, 0)}</strong></span><span>Prezzo ${usd(hit.prezzo)} · valore ${usd(hit.val)}</span><em class="${hit.pv < 1 ? 'su' : ''}">${hit.pv < 1 ? `Costa il ${pc(1 - hit.pv, 0)} meno del suo valore` : `Costa il ${pc(hit.pv - 1, 0)} più del suo valore`}</em><u>Apri la scheda →</u>`;
        const n = [...seen].filter(t => pts.find(p => p.tk === t)?.pv < 1).length;
        stx.textContent = `Hai scoperto ${seen.size === 1 ? '1 azienda' : seen.size + ' aziende'} su ${pts.length}: ${n} di ${tour.length} sotto il valore. L’ago indica la prossima.`;
      }
      card.classList.toggle('on', !!hit);
    }
    if (hit) { const cw = card.offsetWidth, ch = card.offsetHeight, rx = cur[0] + r + 14 + cw < W ? cur[0] + r + 14 : cur[0] - r - 14 - cw; card.style.transform = `translate(${Math.max(0, rx).toFixed(0)}px,${Math.min(Math.max(cur[1] - ch / 2, 0), Math.max(0, H - ch)).toFixed(0)}px)`; }
    nbRaf = requestAnimationFrame(step);
  }
  nbRaf = requestAnimationFrame(step);
}

/* ---------- SCHEDA ---------- */
function scheda(r) {
  const o = row(r), v = r.valutazione || {}, fuori = o.fuori;
  let verdict;
  if (fuori) verdict = `Fuori perimetro: ${E(r.fuori_perimetro.join('; '))}. Il metodo non la valuta in automatico.`;
  else if (!ok(o.val)) verdict = `Nessuna valutazione automatica: ${E(v.motivo || 'dati insufficienti')}.`;
  else verdict = `Al prezzo di ${usd(o.prezzo)} quota ${o.pv < 1 ? `il ${pc(1 - o.pv, 0)} sotto` : `il ${pc(o.pv - 1, 0)} sopra`} il valore Autopilota di ${usd(o.val)}.`;
  const has = !!r.autopilota;
  const secs = [['rend', 'Rendimenti'], ['scen', 'Scenari'], has && ['val', 'Valutazione'], has && ['mod', 'Modello regolabile'], ['segn', 'Segnali'], ['mot', 'Motore'], ['note', 'Note dai 10-K']].filter(Boolean);
  return `<section class="band"><div class="in">
  <div class="crumbs"><a href="#mappa">Mappa</a> › ${E(r.ticker)}</div>
  <div class="top"><div>
    <h1>${E(o.nm)}</h1>
    <p class="soft" style="margin:8px 0 0">${E(r.ticker)} · ${E(r.settore)} · ${r.anni} anni di bilanci${r.storia_10_anni ? '' : ' (storia sotto i 10 anni)'}</p>
  </div><button class="star" data-w="${E(r.ticker)}" aria-pressed="${WL.includes(r.ticker)}" style="font-size:30px" aria-label="Metti nella mia lista">★</button></div>
  <p class="verdict">${verdict}</p>
  <div class="figs">
    <div class="fig"><b>${r.punteggio}/10</b><span>affidabilità: ${liv(r.punteggio)}</span></div>
    <div class="fig"><b>${pc(r.roic10, 0)}</b><span>ROIC medio 10 anni</span></div>
    <div class="fig"><b>${usd(o.prezzo)}</b><span>prezzo</span></div>
    <div class="fig hot"><b>${usd(o.val)}</b><span>valore Autopilota</span></div>
    ${has ? `<div class="fig"><b>${usd(o.anc)}</b><span>valore Ancora (senza crescita)</span></div>
    <div class="fig"><b>${pc(o.irr)}</b><span>rendimento atteso, costo del capitale ${pc(o.wacc)}</span></div>` : ''}
  </div>
</div></section>
<nav class="band" style="padding-block:14px;border-bottom:1px solid var(--line)" aria-label="Sezioni della scheda"><div class="in scroll"><div class="sec">${secs.map(s => `<a href="#${E(r.ticker.toLowerCase())}" data-go="${s[0]}">${s[1]}</a>`).join('')}</div></div></nav>
<section class="band" id="s-rend"><div class="in grid2">
  <div><h2>Quanto rende il capitale investito</h2><p class="soft">Milioni di dollari, con R&amp;S e marketing trattati come investimento. Il ROIC di ogni anno è nella tabella sotto.</p>
  <div class="lw"><div class="lwh"><div class="leg"><span><i class="l1"></i>NOPAT</span><span><i class="l2"></i>Capitale investito</span></div>
  <div class="calls"><div class="c1"><small>ROIC medio 10 anni</small><b>${pc(r.roic10, 0)}</b></div><div class="c2"><small>NOPAT ${r.serie[0]?.anno ?? ''}</small><b>${nf(r.serie[0]?.nopat)}</b></div></div></div>
  <svg class="chart" id="roicc" role="img" aria-label="NOPAT e capitale investito per anno"></svg></div></div>
  <div><h3>Perché il punteggio non è 10</h3>${r.penalita.length ? `<ul class="pen">${r.penalita.map(x => `<li>${E(x)}</li>`).join('')}</ul>` : '<p>Nessuna penalità.</p>'}
  ${r.avvisi.length ? `<h3 style="margin-top:20px">Avvisi di lettura</h3><ul class="pen">${r.avvisi.map(x => `<li>${E(x)}</li>`).join('')}</ul>` : ''}</div>
</div>
<div class="in" style="margin-top:28px"><h3>Anno per anno (milioni di dollari)</h3><div class="scroll"><table>
<thead><tr><th>Anno</th><th>NOPAT</th><th>Capitale investito</th><th>Reinvestimento</th><th>ROIC</th><th>Anomalia</th></tr></thead>
<tbody>${r.serie.map(s => `<tr style="cursor:default"><td>${s.anno}</td><td>${nf(s.nopat)}</td><td>${nf(s.capitale)}</td><td>${nf(s.reinvestimento)}</td><td>${pc(s.roic)}</td><td>${s.anomalia ? '<span class="under">sì</span>' : ''}</td></tr>`).join('')}</tbody></table></div></div></section>
<section class="band sea" id="s-scen"><div class="in">
  <h2>Cinque modi di leggere lo stesso bilancio</h2><p class="soft">ROIC medio a 10 anni secondo la variante contabile. Evidenziata quella usata nella scheda.</p>
  ${scenari(r)}
</div></section>
${has ? valut(r) + modello(r) : ''}
<section class="band" id="s-segn"><div class="in"><h2>Segnali del motore</h2><p class="soft">Gli anni in cui il motore ha acceso un segnale.</p>${heat(r)}</div></section>
<section class="band sea" id="s-mot"><div class="in"><h2>Il motore, riga per riga</h2><p class="soft">Valori in milioni di dollari; aliquote in percentuale.</p>${motore(r)}</div></section>
<section class="band" id="s-note"><div class="in">${note(r)}</div></section>`;
}

function scenari(r) {
  const sc = r.scenari || [];
  const mx = Math.max(...sc.map(s => ok(s.roic10) ? Math.min(s.roic10, 3) : 0), 0.01);
  let hl = sc.findIndex(s => ok(s.roic10) && Math.abs(s.roic10 - r.roic10) < 1e-6);
  return `<div class="bars">${sc.map((s, i) => `<div class="r${i === hl ? ' hl' : ''}"><span>${E(s.nome)}<br><small class="soft">5 anni ${pc(s.roic5, 0)} · crescita ${pc(s.g10, 0)}</small></span><div class="t"><i style="width:${ok(s.roic10) ? Math.max(0, Math.min(s.roic10, 3)) / mx * 100 : 0}%"></i></div><span class="v">${pc(s.roic10, 0)}</span></div>`).join('')}</div>`;
}

function valut(r) {
  const a = r.autopilota, v = r.valutazione, an = r.ancora, re = r.rendimento, i = a.ingressi, c = a.costo_capitale, t = a.terminale;
  const eq = i.valore_operativo - i.debito + i.cassa + i.non_operativi - i.minoranze;
  const br = [['Flussi di cassa dei prossimi 10 anni, ad oggi', i.pv_flussi], ['Valore dopo l\'anno 10, ad oggi', i.pv_terminale], ['Valore operativo', i.valore_operativo, 1], ['− Debito (con leasing)', -i.debito], ['+ Cassa', i.cassa], ['+ Attività non operative', i.non_operativi], ['− Minoranze', -i.minoranze], ['Valore del patrimonio', eq, 1]];
  return `<section class="band" id="s-val"><div class="in">
  <h2>Tre valutazioni automatiche</h2>
  <div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))">
    <div class="box"><h3>Autopilota · ${usd(v.valore_per_azione)}</h3><p>Flussi di cassa a 10 anni. Crescita ${pc(v.g)} (dalla storia: ${pc(v.g_fondamentale)}), reinvestimento ${pc(v.reinvestimento)} del NOPAT, ROIC dopo l'anno 10 ${pc(v.roic_terminale)}, costo del capitale ${pc(v.wacc)}. Il valore dopo l'anno 10 pesa il ${pc(v.quota_terminale, 0)}.</p>${(v.avvisi || []).map(x => `<p class="sm soft">${E(x)}</p>`).join('')}</div>
    <div class="box"><h3>Ancora · ${usd(an.valore_per_azione)}</h3><p>Utili sostenibili di oggi (${nf(an.utili_sostenibili)} mln, margine ${pc(an.margine)}) che crescono solo al tasso privo di rischio (${pc(an.crescita)}). Margine di sicurezza ${pc(an.margine_sicurezza, 0)}.</p></div>
    <div class="box"><h3>Rendimento atteso · ${pc(re.irr)}</h3><p>Comprando al prezzo di oggi, contro un costo del capitale di ${pc(re.wacc)}: differenza ${pc(re.spread)}. Utili per l'azionista ${nf(re.owner_earnings)} mln, rendimento di cassa ${pc(re.rendimento_cassa)}.</p></div>
  </div>
  <div class="grid2" style="margin-top:36px">
    <div><h3>Dal valore operativo al valore per azione (milioni)</h3><div class="alloc"><span class="a1" style="flex:${Math.max(i.pv_flussi, 1)}">Prossimi 10 anni ${pc(i.pv_flussi / i.valore_operativo, 0)}</span><span class="a2" style="flex:${Math.max(i.pv_terminale, 1)}">Dopo l’anno 10 ${pc(i.pv_terminale / i.valore_operativo, 0)}</span></div><div class="bridge">${br.map(b => `<div class="r${b[2] ? ' tot' : ''}"><span>${b[0]}</span><span>${nf(b[1])}</span></div>`).join('')}<div class="r tot"><span>÷ ${nf(i.azioni, 1)} mln di azioni</span><span class="under">${usd(v.valore_per_azione)}</span></div></div></div>
    <div><h3>Costo del capitale ${pc(c.wacc, 2)}</h3><p>Settore ${E(c.settore)}, beta senza debito ${nf(c.beta_u, 2)} → con debito ${nf(c.beta_l, 2)}, rating sintetico ${E(c.rating)}. Costo dell'equity ${pc(c.ke, 2)}, del debito ${pc(c.kd, 2)}. Dopo l'anno 10: crescita ${pc(t.g, 2)}, costo del capitale ${pc(t.costo_capitale, 2)}.</p></div>
  </div>
  <h3 style="margin-top:32px">Proiezione a 10 anni (milioni)</h3>
  <div class="scroll"><table><thead><tr><th>Anno</th><th>Crescita</th><th>EBIT</th><th>NOPAT</th><th>Reinvestimento</th><th>Flusso di cassa</th><th>Valore ad oggi</th></tr></thead>
  <tbody>${a.tabella.map(x => `<tr style="cursor:default"><td>${x.anno}</td><td>${pc(x.crescita)}</td><td>${nf(x.ebit)}</td><td>${nf(x.nopat)}</td><td>${nf(x.reinvestimento)}</td><td>${nf(x.fcff)}</td><td>${nf(x.pv)}</td></tr>`).join('')}</tbody></table></div>
</div></section>`;
}

const GZF = [['g1', 'Crescita ricavi anno 1', 1], ['g2_5', 'Crescita anni 2-5', 1], ['margine1', 'Margine operativo anno 1', 1], ['margine_target', 'Margine obiettivo', 1], ['anno_conv', 'Anno in cui lo raggiunge', 0], ['s2c_1_5', 'Ricavi per $ investito, anni 1-5', 0], ['s2c_6_10', 'Ricavi per $ investito, anni 6-10', 0], ['wacc', 'Costo del capitale', 1], ['roic_term', 'ROIC dopo l\'anno 10', 1]];
function modello(r) {
  return `<section class="band sea" id="s-mod"><div class="in grid2">
  <div><h2>Decidi tu la rotta</h2><p>Il modello a 10 anni di Damodaran (Ginzu), con le ipotesi che partono dalla storia di ${E(r.ticker)}. Cambia un numero e il valore si aggiorna.</p>
    <div class="res" id="gzv"></div><p class="soft" id="gzs"></p><button id="gzr">Torna alle ipotesi dalla storia</button></div>
  <div class="gz">${GZF.map(f => `<div><label for="gz-${f[0]}">${f[1]}${f[2] ? ' (%)' : ''}</label><input id="gz-${f[0]}" type="number" step="${f[2] ? 0.1 : 0.05}" inputmode="decimal"></div>`).join('')}</div>
</div></section>`;
}
function gzFill(r) {
  const g = r.ginzu, o = GZ[r.ticker] || {};
  GZF.forEach(f => { const v = o[f[0]] ?? g[f[0]]; $('gz-' + f[0]).value = ok(v) ? +(f[2] ? v * 100 : v).toFixed(f[2] ? 2 : 2) : ''; });
  gzCalc(r);
}
function gzCalc(r) {
  const a = Object.assign({}, r.ginzu, GZ[r.ticker] || {});
  let out; try { out = ginzu(a) } catch (e) { out = null }
  if (!out || !ok(out.vps)) { $('gzv').textContent = 'n.d.'; $('gzs').textContent = 'Con queste ipotesi il modello non dà un valore (controlla che il costo del capitale finale superi la crescita).'; return; }
  $('gzv').textContent = usd(out.vps);
  const pv = r.prezzo / out.vps;
  $('gzs').textContent = `valore per azione · il prezzo di ${usd(r.prezzo)} è ${out.vps > 0 ? (pv < 1 ? pc(1 - pv, 0) + ' sotto' : pc(pv - 1, 0) + ' sopra') : 'sopra'} questo valore. Valore operativo ${nf(out.op)} mln, di cui ${pc(out.pvtv / out.op, 0)} dopo l'anno 10.`;
}

function heat(r) {
  const yrs = [...r.anni_lista].reverse(), n = yrs.length;
  const rows = (r.segnali || []).map(s => [s.nome, [...s.v].reverse()]);
  return `<div class="scroll"><div class="heat" style="grid-template-columns:minmax(180px,280px) repeat(${n},minmax(34px,1fr));min-width:${200 + n * 38}px">
  <div></div>${yrs.map(y => `<div class="yr">${String(y).slice(2)}</div>`).join('')}
  ${rows.map(x => `<div class="lab" title="${E(x[0])}">${E(x[0])}</div>${x[1].map((v, i) => `<div class="c${v ? ' on' : ''}" title="${E(x[0])} · ${yrs[i]}${v ? ': sì' : ''}"></div>`).join('')}`).join('')}
  </div></div>`;
}
function motore(r) {
  const yrs = r.anni_lista;
  return `<div class="scroll"><table><thead><tr><th class="l">Voce</th>${yrs.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>
  ${(r.motore || []).map(m => `<tr style="cursor:default"><td class="l">${E(m.nome)}</td>${m.v.map(x => `<td>${/aliquota/i.test(m.nome) ? pc(x) : nf(x)}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>`;
}
function note(r) {
  const P = { i: 'Conto economico', b: 'Stato patrimoniale', c: 'Rendiconto finanziario' };
  let h = '<h2>Cosa dicono i 10-K</h2>';
  if (r.segnali_testo?.length) h += `<h3>Possibili voci non ricorrenti, da verificare</h3>${r.segnali_testo.map(s => `<blockquote><b>${s.anno}</b> · ${nf(s.importo)} mln (${pc(s.quota_utile_operativo, 0)} dell'utile operativo) · posizione ${E(s.posizione)}<br>“${E(s.frase)}”</blockquote>`).join('')}`;
  else h += '<p>Nessuna voce non ricorrente trovata nel testo.</p>';
  const rz = r.riesposizioni;
  if (rz?.principali?.length) h += `<h3 style="margin-top:24px">Dati riesposti dopo la pubblicazione (${rz.totale})</h3><table class="stack"><thead><tr><th class="l">Anno</th><th class="l">Prospetto</th><th class="l">Voce</th><th>Originale</th><th>Riesposto</th><th>Nel 10-K del</th></tr></thead><tbody>${rz.principali.map(x => `<tr style="cursor:default"><td class="l">${x.anno}</td><td class="l">${P[x.prospetto] || E(x.prospetto)}</td><td class="l" style="white-space:normal;overflow-wrap:anywhere">${E(x.voce)}</td><td>${nf(x.originale, 1)}</td><td>${nf(x.riesposto, 1)}</td><td>${E(x.nel_10k_del)}</td></tr>`).join('')}</tbody></table>`;
  return h;
}

function drawRoic(r) {
  const svg = $('roicc'); if (!svg) return;
  const s = [...r.serie].reverse();
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight; if (!W || !s.length) return;
    const all = s.flatMap(x => [x.nopat, x.capitale]).filter(ok);
    const mx = Math.max(...all, 1), mn = Math.min(0, ...all);
    const L = 8, Rm = 8, Tm = 16, B = 26, n = s.length;
    const X = i => L + (n > 1 ? i / (n - 1) : .5) * (W - L - Rm);
    const Y = v => Tm + (mx - v) / (mx - mn) * (H - Tm - B);
    const path = k => s.map((x, i) => ok(x[k]) ? `${i && ok(s[i - 1][k]) ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x[k]).toFixed(1)}` : '').join('');
    let o = `<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3cc48f" stop-opacity=".28"/><stop offset="1" stop-color="#3cc48f" stop-opacity="0"/></linearGradient></defs>`;
    if (mn < 0) o += `<line x1="${L}" x2="${W - Rm}" y1="${Y(0)}" y2="${Y(0)}" stroke="#ffffff40"/>`;
    s.forEach((x, i) => {
      o += `<line x1="${X(i)}" x2="${X(i)}" y1="${Tm}" y2="${H - B}" stroke="#ffffff10"/>`;
      if (W > 520 || i % 2 === (n - 1) % 2) o += `<text x="${X(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" style="fill:#9aa7a2">${x.anno}</text>`;
    });
    const pn = path('nopat'), base = Y(Math.max(mn, 0));
    if (pn) o += `<path d="${pn}L${X(n - 1)} ${base}L${X(0)} ${base}Z" fill="url(#ga)"/>`;
    o += `<path d="${path('capitale')}" fill="none" stroke="#c9a45c" stroke-width="2" stroke-dasharray="7 5"/>`;
    o += `<path d="${pn}" fill="none" stroke="#3cc48f" stroke-width="3" stroke-linejoin="round"/>`;
    s.forEach((x, i) => { if (x.anomalia && ok(x.nopat)) o += `<circle cx="${X(i)}" cy="${Y(x.nopat)}" r="5" fill="#3cc48f" stroke="#1d2220" stroke-width="2"><title>${x.anno}: anomalia non spiegata</title></circle>`; });
    svg.innerHTML = o;
  };
  const ro2 = new ResizeObserver(draw); ro2.observe(svg);
}

function after(r) {
  drawRoic(r);
  if (r.autopilota) {
    gzFill(r);
    GZF.forEach(f => $('gz-' + f[0]).addEventListener('input', e => {
      const v = parseFloat(String(e.target.value).replace(',', '.'));
      if (!ok(v)) return;
      (GZ[r.ticker] ||= {})[f[0]] = f[2] ? v / 100 : v;
      gzCalc(r);
    }));
    $('gzr').addEventListener('click', () => { delete GZ[r.ticker]; gzFill(r); });
  }
}

/* ---------- METODO / PRESTO ---------- */
function metodo() {
  const C = [['Leggere', 'I bilanci 10-K', 'I prospetti vengono letti dalle pagine ufficiali dei bilanci SEC, per circa 12 anni. Le regole (che cosa è capex, quali sezioni contano) valgono per tutte le aziende, mai corrette a mano per una sola.', 100],
    ['Ricostruire', 'Il capitale investito', 'Il motore calcola il capitale investito, con i leasing trattati come debito e R&amp;S e marketing come investimento, poi il reinvestimento di ogni anno e il ROIC, in cinque varianti contabili.', 70],
    ['Valutare', 'Il valore per azione', '<b>Autopilota</b>: flussi di cassa a 10 anni, crescita dalla storia con tetto al 10%. <b>Ancora</b>: utili di oggi senza crescita reale. <b>Rendimento atteso</b>: quanto rende comprare oggi. <b>Modello regolabile</b>: decidi tu le ipotesi.', 40]];
  const Q = [['Da dove vengono i dati?', 'Solo dai bilanci annuali 10-K depositati alla SEC, letti in automatico. I prezzi di mercato sono giornalieri. Non ci sono stime di analisti.'],
    ['Che cosa vuol dire affidabilità?', 'Un voto da 0 a 10 su quanto i numeri ricostruiti tornano. Sotto 4 l’azienda non è considerabile, da 4 a 6 va verificata sul 10-K, da 7 in su è affidabile. Ogni scheda spiega i punti tolti.'],
    ['Perché alcune aziende non hanno un valore?', 'Perché sono fuori perimetro (banche, assicurazioni, REIT, materie prime, cicliche, in perdita, emittenti esteri, meno di 5 bilanci) o perché la crescita storica non è calcolabile. In quel caso il campo resta vuoto.'],
    ['Posso cambiare le ipotesi?', 'Sì: nella scheda di ogni azienda valutata c’è il modello regolabile, che parte dalla storia dell’azienda e si aggiorna mentre cambi i numeri.'],
    ['È un consiglio d’investimento?', 'No. Binnacle è un prototipo di analisi su dati pubblici e non è consulenza finanziaria.']];
  return `<section class="band"><div class="in hero">
  <div><p class="kick">Il metodo</p><h1>Solo dati ufficiali, <em>nessuna stima</em></h1><p class="lead">Binnacle ricostruisce quanto capitale usa un’azienda e quanto rende, anno per anno. Dove un dato non si può decidere, il campo resta vuoto e viene segnalato.</p></div>
  <div><h3>Affidabilità da 0 a 10</h3><div class="scale"><div class="s-bad" style="flex:4">0–3 non considerabile</div><div class="s-warn" style="flex:3">4–6 da verificare</div><div class="s-ok" style="flex:4">7–10 affidabile</div></div><p class="sm soft">Ogni azienda parte da 10 e perde punti per ciò che non torna: anomalie non spiegate, capitale quasi nullo, storia sotto i 10 anni, settori fuori perimetro.</p></div>
</div></section>
<section class="band deep"><div class="in"><h2>Tre passaggi</h2><div class="cards">${C.map((c, i) => `<div class="card"><div class="ch"><span class="ic">${i + 1}</span><div><b>${c[0]}</b><small>${c[1]}</small></div></div><p>${c[2]}</p><div class="prog"><i style="width:${c[3]}%"></i></div></div>`).join('')}</div>
<h3 style="margin-top:36px">Fuori perimetro</h3><div class="chips">${['Banche, assicurazioni e finanziarie', 'REIT e SPAC', 'Materie prime, petrolio e miniere', 'Aziende cicliche', 'Aziende in perdita', 'Meno di 5 bilanci', 'Emittenti esteri'].map(x => `<span>${x}</span>`).join('')}</div></div></section>
<section class="band"><div class="in faq"><div><h2 class="big">Domande</h2><p class="soft">Come leggere i numeri di Binnacle.</p></div>
<div>${Q.map((q, i) => `<details${i ? '' : ' open'}><summary>${q[0]}</summary><p>${q[1]}</p></details>`).join('')}</div></div></section>`;
}

const BORDO = [
  { data: '04/12/2026', titolo: 'Come lavoriamo: tre regole', testo: 'Primo: i dati sono quelli ufficiali del 10-K di ogni anno, non quelli dei data provider. Secondo: servono dieci anni di storia, e dove ne mancano lo diciamo e lo scontiamo nel punteggio. Terzo: nessuna stima per riempire i buchi. Se un numero non esiste resta vuoto, e il modello lo dichiara.' }
];
function presto(p) {
  if (p === 'diario') return `<section class="band"><div class="in"><p class="kick">Diario di bordo</p><h1>Note di metodo e <em>tesi</em></h1><p class="lead">Cosa pensiamo delle aziende che studiamo, con i numeri della piattaforma accanto. Scriviamo solo ciò che abbiamo davvero analizzato.</p></div></section>
<section class="band sea"><div class="in">${BORDO.map(e => `<details open><summary>${E(e.titolo)} <small class="soft">${E(e.data)}</small></summary><p>${E(e.testo)}</p></details>`).join('')}<p class="soft" style="margin-top:16px">Le tesi sulle singole aziende arriveranno qui.</p></div></section>`;
  return `<section class="band" style="min-height:50vh"><div class="in"><p class="kick">Spese</p><h1>Un foglio per le <em>spese</em></h1><p class="lead">Le spese di casa accanto agli investimenti. Questa sezione è in preparazione.</p><p><a class="btn" href="#mappa">Torna al mercato</a></p></div></section>`;
}

/* ---------- EVENTI ---------- */
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); $('s-' + g.dataset.go)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  const w = e.target.closest('[data-w]');
  if (w) { e.stopPropagation(); const t = w.dataset.w; WL = WL.includes(t) ? WL.filter(x => x !== t) : [...WL, t]; store.set('binnacle-wl', WL); w.setAttribute('aria-pressed', WL.includes(t)); if ($('tb') && st.f === 'wl') lista(); return; }
  const th = e.target.closest('#tab th[data-s]');
  if (th) { const k = th.dataset.s; st.d = st.s === k ? -st.d : (['tk', 'nm', 'pv'].includes(k) ? 1 : -1); st.s = k; lista(); return; }
  const tr = e.target.closest('#tb tr[data-t]');
  if (tr) location.hash = tr.dataset.t.toLowerCase();
});
document.addEventListener('input', e => {
  if (e.target.id === 'lq') { st.q = e.target.value; lista(); }
  if (e.target.id === 'q') suggest();
});
document.addEventListener('change', e => { if (e.target.id === 'lf') { st.f = e.target.value; lista(); } });
function suggest() {
  const q = $('q').value.trim().toLowerCase(), b = $('sug');
  if (!q || !ROWS) { b.style.display = 'none'; return; }
  const m = ROWS.filter(r => r.tk.toLowerCase().startsWith(q) || r.nm.toLowerCase().includes(q)).slice(0, 8);
  b.innerHTML = m.map(r => `<a href="#${E(r.tk.toLowerCase())}" role="option"><b>${E(r.tk)}</b> · ${E(r.nm)}</a>`).join('') || '<a href="#mappa">Nessuna azienda trovata</a>';
  b.style.display = 'block';
}
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const a = $('sug').querySelector('a'); if (a) location.hash = a.getAttribute('href').slice(1); } if (e.key === 'Escape') $('sug').style.display = 'none'; });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.find')) $('sug').style.display = 'none'; });
addEventListener('hashchange', () => { $('sug').style.display = 'none'; $('q').value = ''; render(); });
addEventListener('claude:export', e => ROWS && e.detail.setRows('#tab', ROWS.map(r => ({ Ticker: r.tk, Azienda: r.nm, Affidabilità: r.p, 'ROIC 10 anni': pc(r.roic), Prezzo: usd(r.prezzo), Valore: usd(r.val), 'Prezzo/valore': ok(r.pv) ? nf(r.pv, 2) : 'n.d.', 'Rendimento atteso': pc(r.irr) }))));
window.claude?.hot?.snapshot?.(() => ({ gz: GZ }));
boot();
}
