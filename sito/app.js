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
  const base = ROWS.filter(r =>
    st.f === 'tutte' ? true : st.f === 'fuori' ? r.fuori : st.f === 'wl' ? WL.includes(r.tk) :
      st.f === 'sotto' ? r.usab && ok(r.pv) && r.pv < 1 : r.usab);
  let rs = st.set ? base.filter(r => r.set === st.set) : base;
  if (q) rs = rs.filter(r => (r.tk + ' ' + r.nm + ' ' + r.set).toLowerCase().includes(q));
  const k = st.s, d = st.d;
  rs.sort((a, b) => {
    const x = k === 'wl' ? +WL.includes(a.tk) : a[k], y = k === 'wl' ? +WL.includes(b.tk) : b[k];
    if (!ok(x) && typeof x !== 'string') return 1; if (!ok(y) && typeof y !== 'string') return -1;
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * d;
  });
  const pvBar = pv => { if (!ok(pv)) return '<span class="soft">n.d.</span>'; const l = Math.log(Math.min(Math.max(pv, .4), 2.5)) / Math.log(2.5), w = Math.abs(l) * 50; return `<span class="mp-pv"><i class="${pv < 1 ? 'u' : 'o'}" style="${pv < 1 ? 'right' : 'left'}:50%;width:${w.toFixed(1)}%"></i></span><b class="${pv < 1 ? 'under' : ''}">${nf(pv, 2)}</b>`; };
  $('tb').innerHTML = rs.map(r => `<tr data-t="${E(r.tk)}">
    <td class="st"><button class="star" data-w="${E(r.tk)}" aria-pressed="${WL.includes(r.tk)}" aria-label="Metti ${E(r.tk)} nella mia lista">★</button></td>
    <td class="l az"><b>${E(r.tk)}</b><span>${E(r.nm)}${r.fuori ? ' · fuori perimetro' : ''}</span></td>
    <td class="af">${pill(r.p)}</td><td class="ro"><span class="rw">${skSpark(R[r.tk])}<span>${pc(r.roic)}</span></span></td><td class="pz" data-k="Prezzo">${usd(r.prezzo)}</td><td class="va" data-k="Valore">${usd(r.val)}</td>
    <td class="pv" data-k="Prezzo/valore">${pvBar(r.pv)}</td>
    <td class="ir" data-k="Rendimento">${ok(r.irr) ? `<span class="${r.irr >= r.wacc ? 'dark-ok' : 'dark-bad'}">${pc(r.irr)}</span>` : 'n.d.'}</td></tr>`).join('') ||
    `<tr class="vuoto"><td colspan="8" class="l soft">${st.f === 'wl' ? 'La tua lista è vuota: tocca la stella accanto a un\'azienda per aggiungerla.' : 'Nessuna azienda con questi filtri.'}</td></tr>`;
  const cnt = f => ROWS.filter(r => f === 'tutte' ? true : f === 'fuori' ? r.fuori : f === 'wl' ? WL.includes(r.tk) : f === 'sotto' ? r.usab && ok(r.pv) && r.pv < 1 : r.usab).length;
  $('mpf').innerHTML = [['valutabili', 'Valutabili'], ['sotto', 'Sotto il valore'], ['wl', 'La mia lista'], ['tutte', 'Tutte'], ['fuori', 'Fuori perimetro']].map(o => `<button data-f="${o[0]}" aria-pressed="${st.f === o[0]}">${o[1]} <small>${cnt(o[0])}</small></button>`).join('');
  const sets = Object.entries(base.reduce((a, r) => (a[r.set] = (a[r.set] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (st.set && !sets.some(s => s[0] === st.set)) sets.unshift([st.set, 0]);
  $('mps').innerHTML = `<button data-set="" aria-pressed="${!st.set}">Tutti i settori</button>` + sets.slice(0, 5).map(s => `<button data-set="${E(s[0])}" aria-pressed="${st.set === s[0]}">${E(nome(s[0]))} <small>${s[1]}</small></button>`).join('') + (sets.length > 5 ? `<select id="mpsx" aria-label="Altri settori"><option value="">Altri settori…</option>${sets.slice(5).map(s => `<option value="${E(s[0])}"${st.set === s[0] ? ' selected' : ''}>${E(nome(s[0]))} (${s[1]})</option>`).join('')}</select>` : '');
  $('ls').value = k + ':' + d;
  $('cnt').textContent = `${rs.length} aziende mostrate. Valore = Autopilota (flussi di cassa a 10 anni). Barra verde: il prezzo è sotto il valore. Rendimento atteso in verde se supera il costo del capitale.`;
  document.querySelectorAll('#tab th').forEach(th => th.dataset.s === k ? th.setAttribute('aria-sort', d > 0 ? 'ascending' : 'descending') : th.removeAttribute('aria-sort'));
  store.set('binnacle-lista', st);
  ptDim();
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
  const fig = (n, t, ic, hot) => `<div class="sk-d${hot ? ' hot' : ''}"><i class="mp-ic" aria-hidden="true">${ic}</i><div><b>${n}</b><span>${t}</span></div></div>`;
  return `<section class="band sk-hero mp-hero"><div class="in">
  <p class="kick">Il mercato, letto dai bilanci SEC</p>
  <h1>Su ${pts.length} aziende valutate, <em>${sotto.length}</em> costano meno di quanto valgono</h1>
  <p class="lead" style="max-width:60ch">Ogni valore viene dai 10-K ufficiali, senza stime né correzioni a mano. Filtra la lista, scegli un settore, apri una scheda.</p>
  <div class="cta"><button class="btn dark" data-go="lista">Vai alla lista</button><a class="btn" href="#metodo">Come leggiamo i bilanci</a></div>
  <div class="sk-dials mp-figs">
    ${fig(ROWS.length, 'aziende lette dai bilanci SEC', '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6Z M15 3v4h4 M9 12h7M9 16h7"/></svg>')}
    ${fig(aff, 'con affidabilità 7 o più', '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6Z M9 12l2 2 4-4"/></svg>')}
    ${fig(pts.length, 'valutate in automatico', '<svg viewBox="0 0 24 24"><path d="M12 4v16 M5 8h14 M5 8l-3 6h6Z M19 8l-3 6h6Z M8 20h8"/></svg>')}
    ${fig(sotto.length, 'con il prezzo sotto il valore', '<svg viewBox="0 0 24 24"><path d="M4 6l6 6 4-4 6 6 M20 9v5h-5"/></svg>', 1)}
  </div>
</div></section>
<section class="band pt-sec" id="nebbia"><div class="in">
  <div class="pt-head"><div>
    <p class="kick">Il porto</p>
    <h2>Chi è al riparo, chi è al <em>largo</em></h2>
    <p class="lead">Ogni barca è un’azienda valutata. Più è vicina alla banchina, meno costa rispetto al suo valore. Vela più grande, bilancio più affidabile. Tocca una barca per vederla.</p>
  </div><div class="pt-leg"><span><i class="u"></i>in porto: prezzo sotto il valore</span><span><i class="o"></i>al largo: prezzo sopra il valore</span><span><i class="s"></i><i class="s b"></i>affidabilità bassa → alta</span></div></div>
  <div class="pt-box" id="porto"><svg class="pt-bg" id="ptbg" aria-hidden="true"></svg><div id="ptsea" role="list" aria-label="Aziende nel porto, ordinate da chi costa meno rispetto al valore"></div><div class="pt-card" id="ptc" role="status" aria-live="polite"></div></div>
</div></section>
<section class="band" id="s-lista"><div class="in">
  <h2>Le <em>aziende</em></h2>
  <div class="mp-tools">
    <input id="lq" type="search" placeholder="Cerca per nome, ticker o settore" aria-label="Filtra la lista" value="${E(st.q)}">
    <select id="ls" aria-label="Ordina per">
      ${[['pv:1', 'Prezzo/valore: più conveniente'], ['irr:-1', 'Rendimento atteso: più alto'], ['roic:-1', 'ROIC: più alto'], ['p:-1', 'Affidabilità: più alta'], ['tk:1', 'Ticker A-Z'], ['nm:1', 'Nome A-Z']].map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}
    </select>
  </div>
  <div class="mp-chips" id="mpf" role="group" aria-label="Quali aziende"></div>
  <div class="mp-chips mp-set" id="mps" role="group" aria-label="Settore"></div>
  <table class="mp-tab" id="tab"><thead><tr>
    <th class="l" data-s="wl" aria-label="Nella mia lista"></th><th class="l" data-s="tk">Azienda</th><th data-s="p">Affidabilità</th><th data-s="roic">ROIC 10 anni</th><th data-s="prezzo">Prezzo</th><th data-s="val">Valore</th><th data-s="pv">Prezzo/valore</th><th data-s="irr">Rendimento atteso</th>
  </tr></thead><tbody id="tb"></tbody></table>
  <p class="sm soft" id="cnt" style="margin-top:10px"></p>
</div></section>`;
}

const PT = { lo: Math.log(.35), hi: Math.log(3) };
const ptF = pv => (Math.log(Math.min(Math.max(pv, .35), 3)) - PT.lo) / (PT.hi - PT.lo);
const ptBoat = (u, c) => `<svg viewBox="0 0 48 44" aria-hidden="true"><path d="M23 4v28" stroke="#3a4a46" stroke-width="1.6"/><path d="M24.5 5 40 30H24.5Z" fill="${u ? '#fff' : '#eef1ef'}" stroke="#12302a22"/><path d="M21.5 9 9 30h12.5Z" fill="${u ? '#e3f1ea' : '#e2e6e4'}" stroke="#12302a22"/><path d="M23 4h8l-2 2 2 2h-8" fill="${c}"/><path d="M4 32h40l-6 8H10Z" fill="${u ? '#12302a' : '#8b9793'}"/><path d="M6 33.5h36" stroke="#fff" stroke-opacity=".35"/></svg>`;
function drawMap() {
  const box = $('porto'); if (!box) return;
  const pts = nbPts().sort((a, b) => a.pv - b.pv), sea = $('ptsea'), bg = $('ptbg'), card = $('ptc');
  const hs = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) / 997 - .5;
  let sel = null, lastW = 0, geo = [];
  sea.innerHTML = pts.map((r, i) => `<button class="pt-b${r.pv < 1 ? ' u' : ''}" role="listitem" data-t="${E(r.tk)}" data-set="${E(r.set)}" style="--k:${(.62 + Math.min(r.p, 10) / 10 * .55).toFixed(2)};--d:-${(i * .37 % 4).toFixed(2)}s" aria-label="${E(r.tk)}, ${E(r.nm)}: prezzo/valore ${nf(r.pv, 2)}, affidabilità ${r.p}/10">${ptBoat(r.pv < 1, r.pv < 1 ? '#2E7D5B' : '#B23A2A')}<b>${E(r.tk)}</b></button>`).join('');
  const btns = [...sea.children];
  const show = (i, keep) => {
    if (i == null) { card.classList.remove('on'); btns.forEach(b => b.removeAttribute('aria-pressed')); sel = null; return; }
    const r = pts[i], g = geo[i]; if (keep) sel = i;
    btns.forEach((b, k) => b.toggleAttribute('aria-pressed', k === i));
    card.innerHTML = `<small>${E(r.tk)} · affidabilità ${r.p}/10</small><b>${E(r.nm)}</b><span>ROIC 10 anni <strong>${pc(r.roic, 0)}</strong></span><span>Prezzo ${usd(r.prezzo)} · valore ${usd(r.val)}</span><em class="${r.pv < 1 ? 'su' : ''}">${r.pv < 1 ? `Costa il ${pc(1 - r.pv, 0)} meno del suo valore` : `Costa il ${pc(r.pv - 1, 0)} più del suo valore`}</em><a href="#${E(r.tk.toLowerCase())}">Apri la scheda →</a>`;
    card.classList.add('on');
    const W = box.clientWidth, H = box.clientHeight, cw = card.offsetWidth, ch = card.offsetHeight;
    const x = Math.min(Math.max(g.x - cw / 2, 8), W - cw - 8), y = g.y + 36 + ch < H ? g.y + 34 : g.y - 40 - ch;
    card.style.transform = `translate(${x.toFixed(0)}px,${Math.max(8, y).toFixed(0)}px)`;
  };
  const draw = () => {
    const W = box.clientWidth; if (!W || W === lastW) return; lastW = W;
    const V = W < 700, D = V ? 58 : 84, lane = V ? 60 : 64, gap = V ? 50 : 66;
    let len = V ? 560 : W, lanes, rows, pos;
    for (; ;) {
      const a0 = D + (V ? 52 : 60), a1 = len - (V ? 40 : 70);
      pos = pts.map(r => a0 + ptF(r.pv) * (a1 - a0)); rows = []; const ends = [];
      pos.forEach((p, i) => { let k = ends.findIndex(e => e <= p - gap); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = p; rows[i] = k; });
      lanes = ends.length;
      if (!V || lanes * lane <= W - 40 || len > 2400) break; len += 60;
    }
    const cross = V ? W : Math.max(380, lanes * lane + 110), H = V ? len : cross;
    box.style.height = H + 'px';
    const c0 = V ? (W - 34 - lanes * lane) / 2 : (cross - 26 - lanes * lane) / 2 + 10;
    geo = pts.map((r, i) => { const k = rows[i], vk = (lanes - 1) / 2 + (k % 2 ? (k + 1) / 2 : -k / 2) * (lanes % 2 ? 1 : 1), c = c0 + (Math.min(Math.max(Math.round(vk - .01), 0), lanes - 1) + .5) * lane + hs(r.tk) * 14, a = pos[i]; return V ? { x: c, y: a } : { x: a, y: c }; });
    btns.forEach((b, i) => { b.style.left = geo[i].x + 'px'; b.style.top = geo[i].y + 'px'; });
    // fondale
    const A = f => (V ? D + 52 : D + 60) + f * ((V ? len - 40 : len - 70) - (V ? D + 52 : D + 60)), m1 = A(ptF(1));
    const P = (a, c) => V ? `${c.toFixed(1)} ${a.toFixed(1)}` : `${a.toFixed(1)} ${c.toFixed(1)}`;
    let s = `<defs><linearGradient id="ptw" x1="0" y1="0" x2="${V ? 0 : 1}" y2="${V ? 1 : 0}"><stop offset="0" stop-color="#dfeae6"/><stop offset="${(m1 / (V ? H : W)).toFixed(3)}" stop-color="#d3e3de"/><stop offset="1" stop-color="#b9d0cb"/></linearGradient><pattern id="ptp" width="${V ? 10 : 14}" height="${V ? 14 : 10}" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#b89a6a"/><path d="${V ? 'M0 13.5h10' : 'M13.5 0v10'}" stroke="#8f7348" stroke-width="1"/></pattern></defs>`;
    s += `<rect width="${W}" height="${H}" fill="url(#ptw)"/>`;
    for (let k = 0; k < 14; k++) { const c = (k + .5) / 14 * (V ? W : H), a = 30 + ((k * 137) % 200); let d = ''; for (let t = a + D; t < (V ? H : W) - 20; t += 46 + (k % 3) * 9) d += `M${P(t, c)}q${V ? '3 5 0 10' : '5 -3 10 0'}`; s += `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.2"/>`; }
    s += `<rect x="0" y="0" width="${V ? W : D}" height="${V ? D : H}" fill="url(#ptp)"/><rect x="${V ? 0 : D - 5}" y="${V ? D - 5 : 0}" width="${V ? W : 5}" height="${V ? 5 : H}" fill="#7a5f38"/>`;
    for (let k = 0; k < lanes + 1; k++) { const c = c0 + k * lane; if (c > 6 && c < (V ? W : H) - 6) s += `<circle cx="${V ? c : D - 14}" cy="${V ? D - 14 : c}" r="5" fill="#3a3530"/><circle cx="${V ? c : D - 14}" cy="${V ? D - 14 : c}" r="2.4" fill="#6b625a"/>`; }
    s += `<text class="dk" x="${V ? 14 : D / 2}" y="${V ? D / 2 + 5 : 30}" ${V ? '' : 'text-anchor="middle"'}>Banchina</text>`;
    const mouth = V ? [W * .38, W * .62] : [H * .4, H * .6], cl = V ? W : H;
    s += `<path d="M${P(m1, 0)}L${P(m1, mouth[0])}M${P(m1, mouth[1])}L${P(m1, cl)}" stroke="#8d9a96" stroke-width="9" stroke-linecap="round" stroke-dasharray="1 13"/>`;
    s += `<path d="M${P(m1, 0)}L${P(m1, mouth[0])}M${P(m1, mouth[1])}L${P(m1, cl)}" stroke="#aab4b0" stroke-width="4" stroke-opacity=".7"/>`;
    const lx = V ? mouth[0] : m1, ly = V ? m1 : mouth[0];
    s += `<g transform="translate(${(V ? 14 : m1).toFixed(1)} ${(V ? m1 - 4 : H - 34).toFixed(1)})"><path d="M-5 0 -3.5 -22h7L5 0Z" fill="#f4f1ea" stroke="#12302a55"/><path d="M-4.2 -8h8.4M-3.8 -15h7.6" stroke="#B23A2A" stroke-width="3"/><rect x="-4" y="-27" width="8" height="5" fill="#E9C46A"/><path d="M-5 -27h10l-5 -5Z" fill="#12302a"/></g>`;
    [.5, .75, 1, 1.5, 2, 3].forEach(v => { const a = A(ptF(v)); s += V ? `<text class="sc" x="${W - 6}" y="${a + 4}" text-anchor="end">${nf(v, v % 1 ? 2 : 0).replace(/,?0+$/, '')}×</text>` : `<text class="sc" x="${a}" y="${H - 10}" text-anchor="middle">${String(v).replace('.', ',')}×</text><path d="M${a} ${H - 26}v6" stroke="#5c6964"/>`; });
    s += V ? `<text class="zn" x="10" y="${D + 24}">In porto</text><text class="zn" x="10" y="${m1 + 34}">Al largo</text>` : `<text class="zn" x="${D + 16}" y="26">In porto · costa meno del suo valore</text><text class="zn" x="${m1 + 16}" y="26">Al largo · costa più del suo valore</text><text class="sc" x="${W - 12}" y="${H - 30}" text-anchor="end">prezzo/valore</text>`;
    bg.setAttribute('viewBox', `0 0 ${W} ${H}`); bg.setAttribute('width', W); bg.setAttribute('height', H); bg.innerHTML = s;
    if (sel != null) show(sel, 1);
  };
  sea.addEventListener('click', e => { const b = e.target.closest('.pt-b'); if (!b) return; const i = btns.indexOf(b); sel === i ? show(null) : show(i, 1); e.stopPropagation(); });
  sea.addEventListener('pointerover', e => { const b = e.target.closest('.pt-b'); if (b && e.pointerType === 'mouse') show(btns.indexOf(b)); });
  sea.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && !e.relatedTarget?.closest?.('.pt-b,.pt-card')) sel != null ? show(sel, 1) : show(null); });
  sea.addEventListener('focusin', e => { const b = e.target.closest('.pt-b'); if (b) show(btns.indexOf(b)); });
  box.addEventListener('click', e => { if (!e.target.closest('.pt-card,.pt-b')) show(null); });
  new ResizeObserver(draw).observe(box); draw();
  ptDim();
}
const ptDim = () => document.querySelectorAll('.pt-b').forEach(b => b.classList.toggle('dim', !!st.set && b.dataset.set !== st.set));

/* ---------- SCHEDA ---------- */
const SK_STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const skRing = (p, sz = 64) => { const c = 2 * Math.PI * 26, f = ok(p) ? Math.max(0, Math.min(10, p)) / 10 : 0; return `<svg class="sk-ring" viewBox="0 0 60 60" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="30" cy="30" r="26" fill="none" stroke="var(--line)" stroke-width="5"/><circle cx="30" cy="30" r="26" fill="none" stroke="${p >= 7 ? 'var(--ok)' : p >= 4 ? 'var(--warn)' : 'var(--bad)'}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(f * c).toFixed(1)} 400" transform="rotate(-90 30 30)"/><text x="30" y="36" text-anchor="middle">${ok(p) ? p : '–'}</text></svg>`; };
const skSpark = r => { const s = [...(r?.serie || [])].reverse().map(x => x.roic).filter(ok); if (s.length < 2) return ''; const mx = Math.max(...s), mn = Math.min(0, ...s), W = 96, H = 34; const pts = s.map((v, i) => [(i / (s.length - 1) * W), (H - 3 - (v - mn) / (mx - mn || 1) * (H - 6))]); return `<svg class="sk-spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')}" fill="none" stroke="var(--mint)" stroke-width="2" stroke-linejoin="round"/><circle cx="${pts.at(-1)[0].toFixed(1)}" cy="${pts.at(-1)[1].toFixed(1)}" r="3" fill="var(--mint)"/></svg>`; };
const skBal = (p, v) => `<svg class="sk-bal" viewBox="0 0 320 200" role="img" aria-label="Bilancia tra prezzo ${usd(p)} e valore ${usd(v)}"><defs><linearGradient id="skB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e7cf96"/><stop offset="1" stop-color="#9a7431"/></linearGradient></defs><path d="M118 194h84l-14-14h-56Z" fill="url(#skB)"/><rect x="157" y="44" width="6" height="138" rx="2" fill="url(#skB)"/><g id="skBeam"><rect x="44" y="37" width="232" height="6" rx="3" fill="url(#skB)"/></g><circle cx="160" cy="40" r="8" fill="url(#skB)"/><g id="skL"><path d="M60 40 32 116M60 40 88 116" stroke="#9a7431"/><path d="M22 116h76q-6 16-38 16t-38-16Z" fill="#9aa7a2"/><text x="60" y="152" text-anchor="middle">prezzo ${usd(p)}</text></g><g id="skR"><path d="M260 40 232 116M260 40 288 116" stroke="#9a7431"/><path d="M222 116h76q-6 16-38 16t-38-16Z" fill="#C9A45C"/><text x="260" y="152" text-anchor="middle">valore ${usd(v)}</text></g></svg>`;
function skTilt(p, v) { const b = $('skBeam'); if (!b) return; const k = Math.max(-1, Math.min(1, (v - p) / Math.max(v, p))), a = k * 14, dy = Math.sin(a * Math.PI / 180) * 100; setTimeout(() => { b.style.transform = `rotate(${a.toFixed(2)}deg)`; $('skL').style.transform = `translate(0px,${(-dy).toFixed(1)}px)`; $('skR').style.transform = `translate(0px,${dy.toFixed(1)}px)`; }, 60); }
const skBar = x => ok(x) ? Math.max(0, Math.min(100, x / .2 * 100)).toFixed(1) : 0;

function scheda(r) {
  const o = row(r), v = r.valutazione || {}, fuori = o.fuori, has = !!r.autopilota, okv = !fuori && ok(o.val) && o.val > 0;
  const head = fuori ? 'Fuori dal <em>perimetro</em> del metodo.' : !okv ? 'Nessuna valutazione <em>automatica</em>.' : o.pv < 1 ? `Quota il ${pc(1 - o.pv, 0)} <em>sotto</em> il suo valore.` : `Quota il ${pc(o.pv - 1, 0)} <em>sopra</em> il suo valore.`;
  const sub = fuori ? `${E(r.fuori_perimetro.join('; '))}. Il metodo non la valuta in automatico.` : !okv ? `${E(v.motivo || 'Dati insufficienti')}.` : `Prezzo di oggi ${usd(o.prezzo)}, valore Autopilota ${usd(o.val)}: calcolato solo dai bilanci 10-K.`;
  const secs = [['rend', 'Rendimenti'], ['pen', 'Punteggio'], ['scen', 'Scenari'], has && ['val', 'Valutazione'], has && ['mod', 'Modello'], ['segn', 'Segnali'], ['mot', 'Motore'], ['note', 'Note dai 10-K']].filter(Boolean);
  return `<section class="band sk-hero"><div class="in">
  <div class="crumbs"><a href="#mappa">Mappa</a> › ${E(r.ticker)}</div>
  <div class="sk-top"><div>
    <p class="kick">${E(r.ticker)} · ${E(r.settore)}</p>
    <div class="sk-name"><h1>${E(o.nm)}</h1><button class="star" data-w="${E(r.ticker)}" aria-pressed="${WL.includes(r.ticker)}" aria-label="Metti nella mia lista">★</button></div>
    <p class="soft" style="margin-top:8px">${r.anni} anni di bilanci 10-K${r.storia_10_anni ? '' : ' (storia sotto i 10 anni)'}</p>
    <p class="sk-head">${head}</p><p class="sk-sub">${sub}</p>
  </div>${okv ? `<div class="sk-balw">${skBal(o.prezzo, o.val)}</div>` : ''}</div>
  <div class="sk-dials">
    <div class="sk-d">${skRing(r.punteggio)}<div><b>${r.punteggio ?? '–'}/10</b><span>affidabilità · ${liv(r.punteggio)}</span></div></div>
    <div class="sk-d">${skSpark(r)}<div><b>${pc(r.roic10, 0)}</b><span>ROIC medio 10 anni</span></div></div>
    <div class="sk-d"><div><b>${usd(o.prezzo)}</b><span>prezzo di oggi</span></div></div>
    <div class="sk-d hot"><div><b>${usd(o.val)}</b><span>valore Autopilota</span></div></div>
    ${has ? `<div class="sk-d"><div><b>${usd(o.anc)}</b><span>valore Ancora, senza crescita</span></div></div>
    <div class="sk-d"><div style="flex:1"><b>${pc(o.irr)}</b><span>rendimento atteso · costo del capitale ${pc(o.wacc)}</span><i class="sk-irr"><u style="width:${skBar(o.irr)}%"></u><s style="left:${skBar(o.wacc)}%"></s></i></div></div>` : ''}
  </div>
</div></section>
<nav class="sk-nav" aria-label="Sezioni della scheda"><div class="in scroll"><div class="sec">${secs.map(s => `<a href="#${E(r.ticker.toLowerCase())}" data-go="${s[0]}">${s[1]}</a>`).join('')}</div></div></nav>
<section class="band" id="s-rend"><div class="in">
  <h2>Quanto rende il capitale <em>investito</em></h2><p class="soft">Milioni di dollari, con R&amp;S e marketing trattati come investimento. Passa sul grafico per leggere ogni anno; i punti segnano le anomalie non spiegate.</p>
  <div class="lw"><div class="lwh"><div class="leg"><span><i class="l1"></i>NOPAT</span><span><i class="l2"></i>Capitale investito</span></div>
  <div class="calls"><div class="c1"><small>ROIC medio 10 anni</small><b>${pc(r.roic10, 0)}</b></div><div class="c2"><small>NOPAT ${r.serie[0]?.anno ?? ''}</small><b>${nf(r.serie[0]?.nopat)}</b></div></div></div>
  <svg class="chart" id="roicc" role="img" aria-label="NOPAT e capitale investito per anno"></svg>
  <div class="sk-rb"><small>ROIC anno per anno</small><svg id="roicb" role="img" aria-label="ROIC per anno"></svg></div></div>
  <details class="sk-more"><summary>Tabella anno per anno (milioni di dollari)</summary><div class="scroll"><table>
  <thead><tr><th>Anno</th><th>NOPAT</th><th>Capitale investito</th><th>Reinvestimento</th><th>ROIC</th><th>Anomalia</th></tr></thead>
  <tbody>${r.serie.map(s => `<tr style="cursor:default"><td>${s.anno}</td><td>${nf(s.nopat)}</td><td>${nf(s.capitale)}</td><td>${nf(s.reinvestimento)}</td><td>${pc(s.roic)}</td><td>${s.anomalia ? '<span class="under">sì</span>' : ''}</td></tr>`).join('')}</tbody></table></div></details>
</div></section>
<section class="band sea" id="s-pen"><div class="in sk-pen">
  <div class="sk-penl">${skRing(r.punteggio, 120)}<div><h2>Perché il punteggio è ${r.punteggio ?? '–'}/10</h2><p class="soft">Lettura ${liv(r.punteggio)}. Ogni penalità toglie affidabilità alla lettura dei bilanci; gli avvisi dicono dove guardare con attenzione.</p></div></div>
  <ul class="sk-check">${r.penalita.length ? r.penalita.map(x => `<li class="no">${E(x)}</li>`).join('') : '<li class="si">Nessuna penalità.</li>'}${(r.avvisi || []).map(x => `<li class="info">${E(x)}</li>`).join('')}</ul>
</div></section>
<section class="band" id="s-scen"><div class="in">
  <h2>Cinque modi di leggere lo stesso <em>bilancio</em></h2><p class="soft">ROIC medio a 10 anni secondo la variante contabile. Evidenziata quella usata nella scheda.</p>
  ${scenari(r)}
</div></section>
${has ? valut(r) + modello(r) : ''}
<section class="band sea" id="s-segn"><div class="in"><h2>Segnali del <em>motore</em></h2><p class="soft">Gli anni in cui il motore ha acceso un segnale.</p>${heat(r)}</div></section>
<section class="band" id="s-mot"><div class="in"><h2>Il motore, riga per <em>riga</em></h2><p class="soft">Valori in milioni di dollari; aliquote in percentuale.</p><details class="sk-more"><summary>Mostra tutte le voci del motore</summary>${motore(r)}</details></div></section>
<section class="band sea" id="s-note"><div class="in">${note(r)}</div></section>`;
}

function scenari(r) {
  const sc = r.scenari || [];
  const mx = Math.max(...sc.map(s => ok(s.roic10) ? Math.min(s.roic10, 3) : 0), 0.01);
  let hl = sc.findIndex(s => ok(s.roic10) && Math.abs(s.roic10 - r.roic10) < 1e-6);
  return `<div class="bars">${sc.map((s, i) => `<div class="r${i === hl ? ' hl' : ''}"><span>${E(s.nome)}<br><small class="soft">5 anni ${pc(s.roic5, 0)} · crescita ${pc(s.g10, 0)}</small></span><div class="t"><i style="width:${ok(s.roic10) ? Math.max(0, Math.min(s.roic10, 3)) / mx * 100 : 0}%"></i></div><span class="v">${pc(s.roic10, 0)}</span></div>`).join('')}</div>`;
}

function skFall(i, v) {
  const items = [['Flussi dei prossimi 10 anni', i.pv_flussi], ['Valore dopo l’anno 10', i.pv_terminale], ['Valore operativo', null, 1], ['Debito, con leasing', -i.debito], ['Cassa', i.cassa], ['Attività non operative', i.non_operativi], ['Minoranze', -i.minoranze], ['Valore del patrimonio', null, 1]];
  let cum = 0; const rows = items.map(([l, d, t]) => { if (t) return { l, a: 0, b: cum, t: 1 }; const a = cum; cum += d || 0; return { l, a, b: cum, d: d || 0 }; });
  const all = rows.flatMap(x => [x.a, x.b]), mx = Math.max(...all, 1), mn = Math.min(0, ...all), pos = x => (x - mn) / (mx - mn) * 100;
  return `<div class="sk-fall">${rows.map(x => { const lo = Math.min(x.a, x.b), hi = Math.max(x.a, x.b); return `<div class="r${x.t ? ' tot' : ''}"><span>${E(x.l)}</span><div class="t"><i class="${x.t ? 'k' : x.d < 0 ? 'n' : 'p'}" style="left:${pos(lo).toFixed(2)}%;width:${Math.max(.4, pos(hi) - pos(lo)).toFixed(2)}%"></i></div><b>${x.t ? nf(x.b) : (x.d < 0 ? '− ' : '+ ') + nf(Math.abs(x.d))}</b></div>`; }).join('')}<div class="r tot fin"><span>÷ ${nf(i.azioni, 1)} mln di azioni</span><div class="t"></div><b class="under">${usd(v.valore_per_azione)}</b></div></div>`;
}
function valut(r) {
  const a = r.autopilota, v = r.valutazione, an = r.ancora, re = r.rendimento, i = a.ingressi, c = a.costo_capitale, t = a.terminale;
  return `<section class="band sea" id="s-val"><div class="in">
  <h2>Tre valutazioni <em>automatiche</em></h2><p class="soft">Tre modi indipendenti di dare un prezzo all’azienda, tutti dagli stessi bilanci.</p>
  <div class="sk-vals">
    <div class="sk-v hot"><small>Autopilota</small><b>${usd(v.valore_per_azione)}</b><p>Flussi di cassa a 10 anni. Crescita ${pc(v.g)} (dalla storia: ${pc(v.g_fondamentale)}), reinvestimento ${pc(v.reinvestimento)} del NOPAT, ROIC dopo l'anno 10 ${pc(v.roic_terminale)}, costo del capitale ${pc(v.wacc)}. Il valore dopo l'anno 10 pesa il ${pc(v.quota_terminale, 0)}.</p>${(v.avvisi || []).map(x => `<p class="sm" style="opacity:.75">${E(x)}</p>`).join('')}</div>
    <div class="sk-v"><small>Ancora</small><b>${usd(an.valore_per_azione)}</b><p>Utili sostenibili di oggi (${nf(an.utili_sostenibili)} mln, margine ${pc(an.margine)}) che crescono solo al tasso privo di rischio (${pc(an.crescita)}). Margine di sicurezza ${pc(an.margine_sicurezza, 0)}.</p></div>
    <div class="sk-v"><small>Rendimento atteso</small><b>${pc(re.irr)}</b><p>Comprando al prezzo di oggi, contro un costo del capitale di ${pc(re.wacc)}: differenza ${pc(re.spread)}. Utili per l'azionista ${nf(re.owner_earnings)} mln, rendimento di cassa ${pc(re.rendimento_cassa)}.</p></div>
  </div>
  <div class="grid2" style="margin-top:40px">
    <div><h3>Dal valore operativo al valore per azione</h3><p class="soft sm">Milioni di dollari. Il ${pc(i.pv_terminale / i.valore_operativo, 0)} del valore operativo arriva dopo l’anno 10.</p>${skFall(i, v)}</div>
    <div><h3>Costo del capitale ${pc(c.wacc, 2)}</h3><p>Settore ${E(c.settore)}, beta senza debito ${nf(c.beta_u, 2)} → con debito ${nf(c.beta_l, 2)}, rating sintetico ${E(c.rating)}. Costo dell'equity ${pc(c.ke, 2)}, del debito ${pc(c.kd, 2)}. Dopo l'anno 10: crescita ${pc(t.g, 2)}, costo del capitale ${pc(t.costo_capitale, 2)}.</p></div>
  </div>
  <details class="sk-more"><summary>Proiezione a 10 anni (milioni di dollari)</summary><div class="scroll"><table><thead><tr><th>Anno</th><th>Crescita</th><th>EBIT</th><th>NOPAT</th><th>Reinvestimento</th><th>Flusso di cassa</th><th>Valore ad oggi</th></tr></thead>
  <tbody>${a.tabella.map(x => `<tr style="cursor:default"><td>${x.anno}</td><td>${pc(x.crescita)}</td><td>${nf(x.ebit)}</td><td>${nf(x.nopat)}</td><td>${nf(x.reinvestimento)}</td><td>${nf(x.fcff)}</td><td>${nf(x.pv)}</td></tr>`).join('')}</tbody></table></div></details>
</div></section>`;
}

const GZF = [['g1', 'Crescita ricavi anno 1', 1, -20, 50, .5], ['g2_5', 'Crescita anni 2-5', 1, -20, 50, .5], ['margine1', 'Margine operativo anno 1', 1, -30, 70, .5], ['margine_target', 'Margine obiettivo', 1, -30, 70, .5], ['anno_conv', 'Anno in cui lo raggiunge', 0, 1, 10, 1], ['s2c_1_5', 'Ricavi per $ investito, anni 1-5', 0, .1, 8, .05], ['s2c_6_10', 'Ricavi per $ investito, anni 6-10', 0, .1, 8, .05], ['wacc', 'Costo del capitale', 1, 3, 16, .1], ['roic_term', 'ROIC dopo l\'anno 10', 1, 0, 80, .5]];
let gzShown = 0, gzTw = 0;
function modello(r) {
  return `<section class="band" id="s-mod"><div class="in sk-mod">
  <div><h2>Decidi tu la <em>rotta</em></h2><p>Il modello a 10 anni di Damodaran (Ginzu), con le ipotesi che partono dalla storia di ${E(r.ticker)}. Sposta un cursore e il valore si aggiorna.</p>
    <div class="sk-res"><small>Valore per azione con le tue ipotesi</small><b id="gzv"></b><p id="gzs"></p><button class="btn" id="gzr">Torna alle ipotesi dalla storia</button></div></div>
  <div class="sk-sl">${GZF.map(f => `<div class="q"><label for="gz-${f[0]}">${f[1]}<output id="go-${f[0]}"></output></label><input id="gz-${f[0]}" type="range" min="${f[3]}" max="${f[4]}" step="${f[5]}"></div>`).join('')}</div>
</div>
<div class="in"><h3 style="margin-top:44px">E se sbagli un po’?</h3><p class="soft sm">Righe: crescita dei ricavi negli anni 1-5. Colonne: margine obiettivo. Al centro, con il bordo, le tue ipotesi. Verde: il valore supera il prezzo di oggi; rosso: il prezzo è più alto.</p><div class="sk-grid" id="gzg"></div></div></section>`;
}
const gzFmt = (f, v) => f[2] ? nf(v, 1) + '%' : nf(v, f[5] < 1 ? 2 : 0);
function gzFill(r) {
  const g = r.ginzu, o = GZ[r.ticker] || {};
  GZF.forEach(f => { const v = o[f[0]] ?? g[f[0]], el = $('gz-' + f[0]); if (!ok(v)) return; const d = f[2] ? v * 100 : v; if (d < +el.min) el.min = Math.floor(d); if (d > +el.max) el.max = Math.ceil(d); el.value = d; $('go-' + f[0]).textContent = gzFmt(f, d); });
  gzCalc(r);
}
const gzRun = a => { try { const o = ginzu(a); return o && ok(o.vps) ? o : null; } catch (e) { return null; } };
function gzCalc(r) {
  const a = Object.assign({}, r.ginzu, GZ[r.ticker] || {}), out = gzRun(a);
  if (!out) { gzShown = 0; $('gzv').textContent = 'n.d.'; $('gzs').textContent = 'Con queste ipotesi il modello non dà un valore (controlla che il costo del capitale superi la crescita finale).'; }
  else {
    cancelAnimationFrame(gzTw); const s0 = gzShown || out.vps, t0 = performance.now();
    const f = n => { const p = SK_STILL ? 1 : Math.min(1, (n - t0) / 450); gzShown = s0 + (out.vps - s0) * (1 - (1 - p) ** 3); $('gzv').textContent = usd(gzShown); if (p < 1) gzTw = requestAnimationFrame(f); }; gzTw = requestAnimationFrame(f);
    const pv = r.prezzo / out.vps;
    $('gzs').textContent = `Il prezzo di ${usd(r.prezzo)} è ${out.vps > 0 ? (pv < 1 ? pc(1 - pv, 0) + ' sotto' : pc(pv - 1, 0) + ' sopra') : 'sopra'} questo valore. Valore operativo ${nf(out.op)} mln, di cui ${pc(out.pvtv / out.op, 0)} dopo l'anno 10.`;
  }
  const G = [4, 2, 0, -2, -4], M = [-10, -5, 0, 5, 10], ff = x => (x * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + '%';
  let h = '<div class="sh"><span>margine →</span><span>crescita ↓</span></div>' + M.map(m => `<div class="sh">${ff(a.margine_target + m / 100)}</div>`).join('');
  G.forEach(g => { const gg = a.g2_5 + g / 100; h += `<div class="sh">${ff(gg)}</div>` + M.map(m => { const o2 = gzRun(Object.assign({}, a, { g1: a.g1 + g / 100, g2_5: gg, margine_target: a.margine_target + m / 100 })), k = o2 && o2.vps > 0 ? o2.vps / r.prezzo : 0; return `<div class="c ${k >= 1.25 ? 'g2' : k >= 1 ? 'g1' : k >= .8 || !o2 ? '' : 'b'}${!g && !m ? ' me' : ''}">${o2 && o2.vps > 0 ? '$' + Math.round(o2.vps).toLocaleString('it-IT', { useGrouping: 'always' }) : 'n.d.'}</div>`; }).join(''); });
  $('gzg').innerHTML = h;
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
  const svg = $('roicc'), sb = $('roicb'); if (!svg) return;
  const s = [...r.serie].reverse(), n = s.length; let hov = -1, prog = SK_STILL ? 1 : 0;
  const L = 26, Rm = 26, geo = el => { const W = el.clientWidth; return { W, H: el.clientHeight, X: i => L + (n > 1 ? i / (n - 1) : .5) * (W - L - Rm) }; };
  const draw = () => {
    const { W, H, X } = geo(svg); if (!W || !n) return;
    const all = s.flatMap(x => [x.nopat, x.capitale]).filter(ok), mx = Math.max(...all, 1), mn = Math.min(0, ...all), Tm = 16, B = 26;
    const Y = v => Tm + (mx - v) / (mx - mn) * (H - Tm - B);
    const path = k => s.map((x, i) => ok(x[k]) ? `${i && ok(s[i - 1][k]) ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x[k]).toFixed(1)}` : '').join('');
    let o = `<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3cc48f" stop-opacity=".28"/><stop offset="1" stop-color="#3cc48f" stop-opacity="0"/></linearGradient><clipPath id="rcl"><rect width="${(W * prog).toFixed(1)}" height="${H}"/></clipPath></defs>`;
    if (mn < 0) o += `<line x1="${L}" x2="${W - Rm}" y1="${Y(0)}" y2="${Y(0)}" stroke="#ffffff40"/>`;
    s.forEach((x, i) => { o += `<line x1="${X(i)}" x2="${X(i)}" y1="${Tm}" y2="${H - B}" stroke="#ffffff10"/>`; if (W > 520 || i % 2 === (n - 1) % 2) o += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" style="fill:#9aa7a2">${x.anno}</text>`; });
    const pn = path('nopat'), base = Y(Math.max(mn, 0));
    o += '<g clip-path="url(#rcl)">';
    if (pn) o += `<path d="${pn}L${X(n - 1)} ${base}L${X(0)} ${base}Z" fill="url(#ga)"/>`;
    o += `<path d="${path('capitale')}" fill="none" stroke="#c9a45c" stroke-width="2" stroke-dasharray="7 5"/><path d="${pn}" fill="none" stroke="#3cc48f" stroke-width="3" stroke-linejoin="round"/>`;
    s.forEach((x, i) => { if (x.anomalia && ok(x.nopat)) o += `<circle cx="${X(i)}" cy="${Y(x.nopat)}" r="5.5" fill="#1d2220" stroke="#3cc48f" stroke-width="2.5"><title>${x.anno}: anomalia non spiegata</title></circle>`; });
    o += '</g>';
    if (hov >= 0) {
      const x = s[hov], hx = X(hov), bw = 170, bx = hx + bw + 16 > W ? hx - bw - 12 : hx + 12, rows = [['NOPAT', nf(x.nopat), '#3cc48f'], ['Capitale', nf(x.capitale), '#c9a45c'], ['ROIC', pc(x.roic), '#E9ECE6']];
      o += `<line x1="${hx}" x2="${hx}" y1="${Tm}" y2="${H - B}" stroke="#ffffff66" stroke-dasharray="3 4"/>`;
      if (ok(x.nopat)) o += `<circle cx="${hx}" cy="${Y(x.nopat)}" r="5" fill="#3cc48f"/>`; if (ok(x.capitale)) o += `<circle cx="${hx}" cy="${Y(x.capitale)}" r="5" fill="#c9a45c"/>`;
      o += `<g transform="translate(${bx.toFixed(1)} ${Tm})"><rect width="${bw}" height="${x.anomalia ? 104 : 86}" rx="10" fill="#0f1513" stroke="#ffffff22"/><text x="12" y="20" style="fill:#E9ECE6;font-weight:600;font-size:13px">${x.anno}</text>${rows.map((q, k) => `<text x="12" y="${40 + k * 18}" style="fill:${q[2]};font-size:12px">${q[0]}</text><text x="${bw - 12}" y="${40 + k * 18}" text-anchor="end" style="fill:#E9ECE6;font-size:12px">${q[1]}</text>`).join('')}${x.anomalia ? `<text x="12" y="94" style="fill:#e9b36a;font-size:12px">anomalia non spiegata</text>` : ''}</g>`;
    }
    svg.innerHTML = o;
    if (sb) {
      const g2 = geo(sb), rs = s.map(x => ok(x.roic) ? Math.min(x.roic, 3) : null), vv = rs.filter(ok), mxb = Math.max(...vv, .01), mnb = Math.min(0, ...vv), Hb = g2.H, T2 = 18, B2 = 4;
      const Yb = v => T2 + (mxb - v) / (mxb - mnb) * (Hb - T2 - B2), bw2 = Math.max(6, (g2.W - L - Rm) / Math.max(1, n - 1) * .42);
      let b = `<line x1="${L - bw2 / 2}" x2="${g2.W - Rm + bw2 / 2}" y1="${Yb(0)}" y2="${Yb(0)}" stroke="#ffffff26"/>`;
      rs.forEach((v, i) => { if (!ok(v)) return; const y0 = Yb(0), y1 = Yb(v * prog), top = Math.min(y0, y1); b += `<rect x="${(g2.X(i) - bw2 / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw2.toFixed(1)}" height="${Math.max(1, Math.abs(y1 - y0)).toFixed(1)}" rx="3" fill="${v < 0 ? '#e07a5f' : '#3cc48f'}" fill-opacity="${hov < 0 || hov === i ? .9 : .35}"/>`; if (g2.W > 520 || hov === i) b += `<text x="${g2.X(i)}" y="${(Math.min(top, y0) - 5).toFixed(1)}" text-anchor="middle" style="fill:#c9d2ce;font-size:11px">${pc(s[i].roic, 0)}</text>`; });
      sb.innerHTML = b;
    }
  };
  const pick = e => { const el = e.currentTarget, { W } = geo(el), x = e.clientX - el.getBoundingClientRect().left; hov = Math.max(0, Math.min(n - 1, Math.round((x - L) / (W - L - Rm) * (n - 1)))); draw(); };
  [svg, sb].forEach(el => { if (!el) return; el.addEventListener('pointermove', pick); el.addEventListener('pointerdown', pick); el.addEventListener('pointerleave', () => { hov = -1; draw(); }); });
  new ResizeObserver(draw).observe(svg);
  if (!SK_STILL) { const t0 = performance.now(), st2 = now => { prog = Math.max(0, Math.min(1, (now - t0) / 1300)); prog = 1 - (1 - prog) ** 3; draw(); if (prog < 1) requestAnimationFrame(st2); }; requestAnimationFrame(st2); }
}

function after(r) {
  drawRoic(r);
  const o = row(r); if (!o.fuori && ok(o.val) && o.val > 0) skTilt(o.prezzo, o.val);
  const links = [...document.querySelectorAll('.sk-nav a[data-go]')];
  const io2 = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.toggleAttribute('aria-current', 's-' + a.dataset.go === e.target.id)); }), { rootMargin: '-35% 0px -60% 0px' });
  document.querySelectorAll('section[id^="s-"]').forEach(x => io2.observe(x));
  if (r.autopilota) {
    gzShown = 0; gzFill(r);
    GZF.forEach(f => $('gz-' + f[0]).addEventListener('input', e => {
      const v = parseFloat(e.target.value); if (!ok(v)) return;
      $('go-' + f[0]).textContent = gzFmt(f, v);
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
  const fb = e.target.closest('#mpf [data-f]');
  if (fb) { st.f = fb.dataset.f; lista(); return; }
  const sb = e.target.closest('#mps [data-set]');
  if (sb) { st.set = sb.dataset.set; lista(); return; }
  const th = e.target.closest('#tab th[data-s]');
  if (th) { const k = th.dataset.s; st.d = st.s === k ? -st.d : (['tk', 'nm', 'pv'].includes(k) ? 1 : -1); st.s = k; lista(); return; }
  const tr = e.target.closest('#tb tr[data-t]');
  if (tr) location.hash = tr.dataset.t.toLowerCase();
});
document.addEventListener('input', e => {
  if (e.target.id === 'lq') { st.q = e.target.value; lista(); }
  if (e.target.id === 'q') suggest();
});
document.addEventListener('change', e => {
  if (e.target.id === 'ls') { const [k, d] = e.target.value.split(':'); st.s = k; st.d = +d; lista(); }
  if (e.target.id === 'mpsx') { st.set = e.target.value; lista(); }
});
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
