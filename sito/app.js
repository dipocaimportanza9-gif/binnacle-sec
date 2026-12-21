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

/* ---------- FONTI, CONCETTI, ARTICOLI (collegati tra loro) ---------- */
const FONTI = {
  'dam-lb': { a: 'Aswath Damodaran', t: 'The Little Book of Valuation', ed: 'ed. aggiornata, 2024', p: 'Il DCF spiegato in breve. Da qui la capitalizzazione della R&S (cap. 7, esempio Alphabet) e la normalizzazione delle cicliche (cap. 11).' },
  'dam-iv': { a: 'Aswath Damodaran', t: 'Investment Valuation', ed: '4ª ed., 2023', p: 'Il manuale di riferimento: reinvestimento, crescita fondamentale e ritorno sul capitale (cap. 9–12), costo del capitale, valore terminale, quanto dura un vantaggio (cap. 31).' },
  'dam-dati': { a: 'Aswath Damodaran', t: 'Il modello Ginzu e le tabelle di settore', ed: 'NYU Stern, aggiornate ogni anno', p: 'Il modello a 10 anni del nostro Modello regolabile, e le tabelle pubbliche di beta di settore e rating sintetici che usiamo per il costo del capitale.', u: 'https://pages.stern.nyu.edu/~adamodar/' },
  'dam-clc': { a: 'Aswath Damodaran', t: 'The Corporate Life Cycle', ed: '2024', p: 'Le sei fasi di vita di un’azienda. Spiega perché start-up, aziende in perdita o in declino richiedono un metodo diverso dal nostro.' },
  'gw-vi': { s: 'Greenwald', a: 'Bruce Greenwald e altri', t: 'Value Investing: From Graham to Buffett and Beyond', ed: '2ª ed.', p: 'Tre valori: attivi, earnings power (utili sostenibili senza crescita, cap. 3 e 5) e crescita, che crea valore solo dentro un franchise (cap. 7–8).' },
  'gw-cd': { s: 'Greenwald e Kahn', a: 'Bruce Greenwald, Judd Kahn', t: 'Competition Demystified', ed: '', p: 'Le barriere all’ingresso che rendono durevole un vantaggio: offerta, domanda (clienti legati), economie di scala unite a clienti legati (cap. 2–4).' },
  'buffett': { a: 'Warren Buffett', t: 'Lettere agli azionisti di Berkshire Hathaway, 1965–2012', ed: 'riassunte lettera per lettera', p: 'Le abbiamo lette e riassunte una per una. Ne prendiamo gli owner earnings (lettera del 1986), Mr. Market (1987), la differenza tra franchise e semplice business (1991).' },
  'buffett-77': { a: 'Warren Buffett', t: 'How Inflation Swindles the Equity Investor', ed: 'Fortune, 1977', p: 'Perché con l’inflazione il rendimento sul capitale delle aziende conta più degli utili riportati.' },
  'klarman': { a: 'Seth Klarman', t: 'Margin of Safety', ed: '1991', p: 'Comprare con uno sconto sul valore per proteggersi dagli errori; il rischio è la perdita permanente di capitale, non la volatilità (cap. 6–8).' },
  'porter': { a: 'Michael Porter', t: 'Competitive Strategy e Competitive Advantage', ed: '', p: 'Le cinque forze di un settore e la catena del valore: il vocabolario per leggere dove nasce un vantaggio.' },
  'hagstrom': { a: 'Robert Hagstrom', t: 'The Warren Buffett Way', ed: '2ª ed.', p: 'La “premessa del dollaro”: ogni dollaro trattenuto deve creare almeno un dollaro di valore per l’azionista.' },
  'smith': { a: 'Terry Smith', t: 'Investing for Growth', ed: '', p: 'Comprare aziende di qualità (alto ritorno sul capitale), non pagarle troppo, poi non fare nulla.' }
};
const ALTRE_LETTURE = ['Philip Fisher, Common Stocks and Uncommon Profits', 'Poor Charlie’s Almanack (Charlie Munger)', 'Joel Greenblatt, The Little Book That Still Beats the Market', 'Damodaran, The Dark Side of Valuation e Narrative and Numbers', 'Greenwald, Knee, Seave, The Curse of the Mogul', 'Hagstrom, The Warren Buffett Portfolio'];
const CONCETTI = {
  storico: { t: 'Partire dallo storico', b: 'Il valore parte da quello che l’azienda ha fatto davvero in dieci anni di 10-K: quanto ha reinvestito e quanto le ha reso. La crescita futura è il tasso di reinvestimento per il ROIC, con un tetto al 10%.', f: ['dam-iv', 'dam-lb'], d: 'Scheda › Valutazione, valore Autopilota' },
  rd: { t: 'R&S e marketing come investimento', b: 'La contabilità li mette tra i costi dell’anno, ma producono benefici per anni. Li trattiamo come capitale: si sommano al capitale investito e si ammortizzano. Il margine sale, il ROIC di solito scende. Nella scheda trovi cinque varianti contabili a confronto.', f: ['dam-lb', 'dam-iv'], d: 'Scheda › Rendimenti e Scenari' },
  ginzu: { t: 'Il modello a 10 anni', b: 'Crescita dei ricavi, margine obiettivo, ricavi per dollaro investito, costo del capitale che scende verso un valore maturo, e un ROIC dopo l’anno 10. È il modello Ginzu di Damodaran, con le ipotesi di partenza prese dalla storia dell’azienda.', f: ['dam-dati', 'dam-iv'], d: 'Scheda › Modello regolabile' },
  montecarlo: { t: 'Diecimila rotte: il Monte Carlo', b: 'Un valore solo finge una certezza che non c’è. Rifacciamo il modello a 10 anni diecimila volte, ogni volta con ipotesi estratte a caso: crescita, margine, ricavi per dollaro investito, costo del capitale, tasso privo di rischio e ROIC dopo l’anno 10. Il centro è il modello della scheda; quanto ogni ipotesi può variare lo misuriamo sulla storia dei 10-K, con misure robuste. Crescita e margine si muovono insieme come nella storia. Il ROIC dopo l’anno 10 supera il costo del capitale solo quanto la qualità storica lo giustifica, fino a 4 punti. Il risultato è la quota di prove che vale più del prezzo, con un caso prudente e uno favorevole.', f: ['dam-iv', 'dam-dati'], d: 'Scheda › Monte Carlo' },
  epv: { t: 'Ancora: quanto vale senza crescita', b: 'Greenwald chiama earnings power value gli utili sostenibili di oggi divisi per il costo del capitale. Il nostro valore Ancora segue la stessa idea (è un nostro adattamento): utili sostenibili che crescono solo al tasso privo di rischio. Se il prezzo è sotto l’Ancora, il mercato non paga nulla per la crescita.', f: ['gw-vi'], d: 'Scheda › Valutazione, valore Ancora' },
  fossato: { t: 'Vantaggio competitivo durevole', b: 'Un ROIC alto non dura se chiunque può copiarlo. Servono barriere: vantaggi di offerta, clienti legati, economie di scala unite a clienti legati. Buffett distingue il franchise dal semplice business. Nei numeri si vede come un ROIC alto e stabile per dieci anni.', f: ['gw-cd', 'gw-vi', 'buffett', 'porter'], d: 'Mercato › Qualità; Scheda › Rendimenti' },
  owner: { t: 'Utili del proprietario e reinvestimento', b: 'Per Buffett contano gli utili più gli ammortamenti, meno il capex che serve a restare dove si è. E il reinvestimento crea valore solo se il ROIC supera il costo del capitale: un dollaro trattenuto deve valere almeno un dollaro.', f: ['buffett', 'dam-iv', 'hagstrom'], d: 'Scheda › Valutazione, rendimento atteso' },
  costo: { t: 'Il costo del capitale', b: 'Quanto devono rendere gli investimenti di un’azienda per creare valore. Partiamo dal beta del settore (tabelle di Damodaran), lo adattiamo al debito dell’azienda e stimiamo il costo del debito con un rating sintetico. Dopo l’anno 10 converge verso un valore maturo.', f: ['dam-dati', 'dam-iv'], d: 'Scheda › Valutazione, costo del capitale' },
  margine: { t: 'Margine di sicurezza', b: 'Ogni valutazione sbaglia un po’. Per questo si compra solo con uno sconto, e si guarda come cambia il valore se le ipotesi si muovono. Il rischio vero è perdere capitale per sempre, non le oscillazioni del prezzo.', f: ['klarman', 'buffett'], d: 'Mercato › Occasioni; Scheda › griglia “E se sbagli un po’?”' },
  perimetro: { t: 'Cosa lasciamo fuori', b: 'Banche, assicurazioni, REIT, cicliche, materie prime, aziende giovani o in perdita: i loro bilanci vanno letti con metodi diversi (valutare l’equity, normalizzare gli utili sul ciclo). Per ora non le valutiamo in automatico, e lo diciamo.', f: ['dam-lb', 'dam-clc'], d: 'Mercato › Affidabilità; schede fuori perimetro' },
  punteggio: { t: 'Il punteggio di affidabilità', b: 'È nostro: un voto da 0 a 10 su quanto i numeri ricostruiti tornano. Toglie punti per storia corta, voci non spiegate, anomalie. Sotto 4 l’azienda non si valuta, da 4 a 6 va verificata sul 10-K, da 7 in su è affidabile.', f: [], d: 'Scheda › Punteggio' }
};
const ARTICOLI = [
  { id: 'tre-regole', sez: 'diario', cat: 'Metodo', stato: 'pubblicato', data: '04/12/2026', t: 'Come lavoriamo: tre regole', b: 'Dati ufficiali dei 10-K, dieci anni di storia, nessuna stima per riempire i buchi.', testo: 'Primo: i dati sono quelli ufficiali del 10-K di ogni anno, non quelli dei data provider. Secondo: servono dieci anni di storia, e dove ne mancano lo diciamo e lo scontiamo nel punteggio. Terzo: nessuna stima per riempire i buchi. Se un numero non esiste resta vuoto, e il modello lo dichiara.', c: ['storico', 'punteggio'], az: [] },
  { id: 'rd-investimento', sez: 'diario', cat: 'Metodo', stato: 'in preparazione', t: 'Perché trattiamo R&S e marketing come investimento', b: 'Cosa cambia nei margini e nel ROIC quando la spesa in ricerca smette di essere un costo dell’anno, con l’esempio di Damodaran su Alphabet e i nostri numeri.', c: ['rd'], az: ['ADBE', 'MSFT'] },
  { id: 'roic-utili', sez: 'diario', cat: 'Metodo', stato: 'in preparazione', t: 'Perché il ROIC conta più degli utili', b: 'Un’azienda che guadagna tanto ma divora capitale non ti renderà ricco. Utili, reinvestimento e ritorno sul capitale, spiegati con i conti.', c: ['owner', 'storico'], az: [] },
  { id: 'tre-valori', sez: 'diario', cat: 'Modelli', stato: 'in preparazione', t: 'Autopilota, Ancora, Rendimento atteso: tre domande diverse', b: 'Quanto vale se cresce come in passato, quanto vale se smette di crescere, quanto rende comprarla oggi. Perché le mostriamo sempre insieme.', c: ['ginzu', 'epv', 'owner'], az: [] },
  { id: 'fossato-numeri', sez: 'diario', cat: 'Tesi', stato: 'in preparazione', t: 'Il vantaggio durevole si vede nei numeri', b: 'Dieci anni di ROIC alto e stabile: come distinguere un franchise da un’annata fortunata, con le barriere di Greenwald.', c: ['fossato'], az: ['AAPL', 'CAT'] },
  { id: 'lettere-buffett', sez: 'diario', cat: 'Tesi', stato: 'in preparazione', t: 'Le lettere di Buffett, una alla volta', b: 'Dalla prima lettera del 1965: cosa prendiamo per Binnacle e cosa no. Owner earnings, Mr. Market, franchise.', c: ['owner', 'fossato', 'margine'], az: [] },
  { id: 'leggere-10k', sez: 'diario', cat: 'Metodo', stato: 'in preparazione', t: 'Leggere un 10-K in venti minuti', b: 'Dove guardare, cosa saltare e le tre righe che dicono quasi tutto.', c: ['storico'], az: [] },
  { id: 'commissioni', sez: 'diario', cat: 'Tesi', stato: 'in preparazione', t: 'Le commissioni che non vedi', b: 'Quanto ti costa davvero un fondo all’1,8% in trent’anni, con i conti alla mano.', c: ['margine'], az: [] },
  { id: 'adobe-sconto', sez: 'notizie', cat: 'Aziende', stato: 'in preparazione', t: 'Adobe: cosa sta scontando il mercato?', b: 'Il motore la vede molto sotto il valore Autopilota. Proviamo a separare le paure del mercato dai numeri dei 10-K, e a capire quanto pesa la R&S trattata come investimento.', c: ['rd', 'margine'], az: ['ADBE'] },
  { id: 'amd-caro', sez: 'notizie', cat: 'Aziende', stato: 'in preparazione', t: 'AMD dieci volte sopra il valore: errore del modello o del mercato?', b: 'Quando una storia di dieci anni non racconta il futuro: acquisizioni, R&S e crescita recente. Un caso per capire i limiti del partire dallo storico.', c: ['storico', 'rd'], az: ['AMD'] },
  { id: 'consumi-logistica', sez: 'notizie', cat: 'Aziende', stato: 'in preparazione', t: 'Nike e UPS sotto il valore: due storie diverse', b: 'Un marchio e una rete di consegne, entrambi scontati dal mercato. Cosa dicono i margini degli ultimi anni e cosa dovrebbe cambiare per dar ragione al prezzo.', c: ['fossato', 'margine'], az: ['NKE', 'UPS'] },
  { id: 'tassi-valore', sez: 'notizie', cat: 'Macro', stato: 'in preparazione', t: 'Tassi e valore: un punto in più, quanto in meno?', b: 'Il tasso privo di rischio entra nel costo del capitale di ogni azienda. Rifacciamo i conti del campione con un punto in più e in meno.', c: ['costo'], az: [] },
  { id: 'inflazione', sez: 'notizie', cat: 'Macro', stato: 'in preparazione', t: 'Inflazione: chi riesce a scaricare i prezzi', b: 'La lezione di Buffett del 1977 riletta con i nostri numeri: con l’inflazione conta il rendimento sul capitale, non l’utile riportato.', c: ['fossato', 'owner'], az: [] },
  { id: 'dazi-10k', sez: 'notizie', cat: 'Geopolitica', stato: 'in preparazione', t: 'Dazi e catene di fornitura: cosa dichiarano i 10-K', b: 'Leggiamo la sezione dei rischi (Item 1A) delle aziende del campione per vedere chi dichiara più esposizione a dazi e forniture estere.', c: ['storico'], az: [] }
];
/* ---------- DISEGNI A SOLE LINEE (rapporti e articoli) ---------- */
const IL = (() => {
  const P = d => `<path d="${d}"/>`, T = d => `<path class="t" d="${d}"/>`, C = (x, y, r, t) => `<circle${t ? ' class="t"' : ''} cx="${x}" cy="${y}" r="${r}"/>`;
  const Rr = (x, y, w, h, r = 0, t) => `<rect${t ? ' class="t"' : ''} x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const quota = (x1, x2, y, lab) => `<g class="q"><path d="M${x1} ${y}H${x2}M${x1} ${y - 6}v12M${x2} ${y - 6}v12M${x1} ${y}l8 -3v6zM${x2} ${y}l-8 -3v6z"/><text x="${(x1 + x2) / 2}" y="${y - 6}">${lab}</text></g>`;
  const quotaV = (x, y1, y2, lab) => `<g class="q"><path d="M${x} ${y1}V${y2}M${x - 6} ${y1}h12M${x - 6} ${y2}h12"/><text x="${x - 8}" y="${(y1 + y2) / 2}" transform="rotate(-90 ${x - 8} ${(y1 + y2) / 2})">${lab}</text></g>`;
  const croce = (x, y) => `<path class="q" d="M${x - 10} ${y}h20M${x} ${y - 10}v20"/>`;
  const D = {
    chip: () => Rr(110, 110, 180, 180, 10) + Rr(122, 122, 156, 156, 6, 1) + Rr(160, 160, 80, 80, 3) + rep(5, i => T(`M${168 + i * 16} 160v80M160 ${168 + i * 16}h80`)) + C(136, 136, 6, 1)
      + rep(10, i => Rr(120 + i * 16, 88, 8, 22, 1) + Rr(120 + i * 16, 290, 8, 22, 1) + Rr(88, 120 + i * 16, 22, 8, 1) + Rr(290, 120 + i * 16, 22, 8, 1))
      + rep(5, i => T(`M${172 + i * 16} 160V${140 - i * 4}H${124 + i * 32}M${172 + i * 16} 240V${262 + i * 4}H${124 + i * 32}`)) + quota(110, 290, 345, '18 mm') + quotaV(62, 110, 290, '18 mm') + croce(200, 200),
    laptop: () => Rr(90, 70, 220, 152, 10) + Rr(102, 82, 196, 128, 3, 1) + P('M70 232H330L352 266H48Z') + T('M84 244H316M78 252H322M72 260H328') + Rr(170, 254, 60, 8, 2, 1)
      + rep(8, i => T(`M${114 + (i % 3) * 12} ${98 + i * 13}h${[70, 110, 50, 90, 130, 60, 100, 40][i]}`)) + C(200, 76, 2, 1) + quota(48, 352, 300, '35,6 cm') + croce(200, 146),
    telefono: () => Rr(140, 40, 120, 300, 26) + Rr(150, 62, 100, 252, 10, 1) + Rr(180, 48, 40, 8, 4, 1) + C(200, 326, 7, 1) + P('M260 110v34M140 100v20M140 130v20')
      + rep(4, i => Rr(162 + (i % 2) * 42, 84 + Math.floor(i / 2) * 42, 32, 32, 8, 1)) + rep(5, i => T(`M162 ${190 + i * 18}h${[76, 50, 64, 40, 70][i]}`)) + quota(140, 260, 372, '71,5') + quotaV(112, 40, 340, '147,6'),
    furgone: () => P('M60 140H250V270H60Z') + P('M250 180H300L332 222V270H250') + T('M258 188H296L320 222H258Z') + C(112, 272, 28) + C(112, 272, 12, 1) + C(288, 272, 28) + C(288, 272, 12, 1)
      + T('M155 140V270M60 160H250M226 150v110') + Rr(84, 176, 48, 36, 2, 1) + Rr(176, 176, 40, 30, 2, 1) + P('M40 300H360') + quota(60, 332, 330, '6,2 m') + croce(112, 272),
    scarpa: () => P('M46 268Q44 300 80 304H332Q362 302 360 274L356 262Z') + T('M50 282H356M60 294H344') + rep(14, i => T(`M${70 + i * 20} 294v10`)) + P('M52 262C50 226 62 206 86 200L150 186Q168 150 196 132L214 128Q222 156 246 176Q290 206 330 222Q356 232 356 262') + P('M86 200Q70 230 80 262') + T('M196 132Q210 118 224 116L232 124Q226 140 214 128') + rep(5, i => C(204 + i * 16, 152 + i * 12, 3, 1)) + rep(4, i => T(`M${204 + i * 16} ${152 + i * 12}L${228 + i * 16} ${150 + i * 12}`)) + P('M276 206Q300 228 330 222') + `<path class="t" stroke-dasharray="4 5" d="M60 250Q160 226 352 250"/>` + T('M120 196Q150 236 230 230') + quota(46, 360, 340, '28 cm'),
    casa: () => P('M70 196L200 92L330 196') + P('M92 180V332H308V180') + rep(9, i => T(`M${112 + i * 22} ${i < 4 ? 166 - i * 17 : 98 + (i - 4) * 17}V332`)) + T('M92 260H308') + Rr(214, 214, 60, 46, 2) + T('M244 214v46M214 237h60') + Rr(124, 268, 46, 64, 2)
      + P('M248 300L338 210M256 308L346 218') + P('M324 196L352 224L364 212L336 184Z') + quota(92, 308, 362, '9,40 m') + croce(200, 150),
    farmaco: () => P('M170 70H230V82H222V154L292 294Q302 318 276 318H124Q98 318 108 294L178 154V82H170Z') + T('M132 254H268') + rep(5, i => T(`M222 ${168 + i * 18}h12`)) + C(176, 282, 8, 1) + C(206, 270, 5, 1) + C(232, 290, 10, 1) + C(160, 300, 4, 1)
      + `<g transform="rotate(-30 320 120)">${Rr(290, 104, 64, 30, 15)}<path class="t" d="M322 104v30"/></g>` + `<g transform="rotate(20 86 130)">${Rr(56, 116, 60, 28, 14)}<path class="t" d="M86 116v28"/></g>` + quotaV(70, 70, 318, '250 ml'),
    bottiglia: () => P('M182 44H218V74Q218 96 228 116Q252 166 252 214Q252 246 240 274Q254 304 254 342Q254 360 234 360H166Q146 360 146 342Q146 304 160 274Q148 246 148 214Q148 166 172 116Q182 96 182 74Z')
      + rep(4, i => T(`M182 ${48 + i * 6}h36`)) + T('M150 196H250M149 238H251') + T('M168 140Q160 180 162 222', 1) + `<path class="t" stroke-dasharray="3 5" d="M160 274H240"/>` + quotaV(110, 44, 360, '24 cm') + quota(146, 254, 384, '7 cm'),
    auto: () => P('M48 262L58 222Q68 206 100 202L150 196L192 160Q204 150 228 150L276 152Q296 154 312 170L338 198Q362 204 362 228V262Z') + T('M200 164L170 198H252V158Z M262 158V198H322L304 174Q294 160 262 158Z')
      + C(115, 264, 32) + C(115, 264, 14, 1) + C(297, 264, 32) + C(297, 264, 14, 1) + T('M252 198V256M170 198V250M60 232H84M340 214H356') + P('M30 296H380') + quota(48, 362, 330, '4,7 m') + croce(115, 264),
    antenna: () => P('M200 40L140 360M200 40L260 360') + rep(7, i => { const y1 = 80 + i * 40, y2 = y1 + 40, a = (y => 200 - (y - 40) * 60 / 320), b = (y => 200 + (y - 40) * 60 / 320); return T(`M${a(y1)} ${y1}L${b(y2)} ${y2}M${b(y1)} ${y1}L${a(y2)} ${y2}M${a(y2)} ${y2}H${b(y2)}`); })
      + Rr(160, 70, 14, 50, 2) + Rr(226, 70, 14, 50, 2) + Rr(193, 52, 14, 40, 2) + T('M120 60Q100 90 120 120M100 44Q70 90 100 136M280 60Q300 90 280 120M300 44Q330 90 300 136') + P('M110 360H290') + quotaV(330, 40, 360, '42 m'),
    turbina: () => P('M190 360L195 132H205L210 360Z') + Rr(186, 112, 50, 22, 8) + C(190, 123, 10) + rep(3, i => `<path transform="translate(190 123) rotate(${i * 120 + 15})" d="M0 -10L8 -8L5 -112L-1 -114L-4 -10Z"/>`) + T('M196 200h8M196 260h8M195 320h10') + `<g transform="translate(250 180) scale(.5)">${P('M190 360L195 132H205L210 360Z')}${C(190, 123, 10)}${rep(3, i => `<path transform="translate(190 123) rotate(${i * 120 + 70})" d="M0 -10L8 -8L5 -112L-1 -114L-4 -10Z"/>`)}</g>` + P('M60 360H350') + quotaV(52, 123, 360, '90 m') + croce(190, 123),
    pozzo: () => P('M70 330H330') + P('M110 330L170 150L230 330') + T('M130 270H210M148 214H192') + P('M90 140L300 112L304 128L94 156Z') + P('M300 112Q340 116 330 170L318 168Q324 132 304 128') + T('M324 170V300')
      + C(110, 250, 30) + C(110, 250, 6, 1) + P('M110 250L96 150') + Rr(60, 250, 60, 26, 4, 1) + Rr(240, 270, 70, 60, 4) + T('M240 290h70M240 310h70') + quota(70, 330, 360, '12 m'),
    aereo: () => P('M200 30Q214 30 216 70V170L352 236V256L216 220V300L254 326V340L200 328L146 340V326L184 300V220L48 256V236L184 170V70Q186 30 200 30Z') + Rr(118, 206, 18, 36, 8, 1) + Rr(264, 206, 18, 36, 8, 1)
      + T('M200 40V320') + rep(8, i => C(200, 64 + i * 14, 2, 1)) + quota(48, 352, 376, '35,8 m') + croce(200, 190),
    carrello: () => P('M40 90H86L132 260H310') + P('M98 124H352L326 220H120') + rep(6, i => T(`M${134 + i * 36} 124L${140 + i * 32} 220`)) + T('M106 156H342M114 188H334') + C(150, 290, 18) + C(290, 290, 18) + C(150, 290, 5, 1) + C(290, 290, 5, 1) + P('M132 260L150 272M310 260L290 272') + quota(98, 352, 80, '60 cm'),
    pacco: () => P('M200 90L330 150L200 210L70 150Z') + P('M70 150V280L200 340V210') + P('M330 150V280L200 340') + T('M135 120L265 180V214M265 180L265 300') + T('M104 230L150 252M104 246L134 260') + `<path class="t" d="M226 266q30 20 60 0l-8 -10m8 10l-12 4"/>` + quota(70, 200, 372, '40 cm') + quota(200, 330, 372, '30 cm'),
    tazza: () => P('M136 120H264L248 340Q246 352 232 352H168Q154 352 152 340Z') + P('M126 96H274L268 120H132Z') + Rr(150, 78, 100, 18, 6) + P('M144 196H256L252 262H148Z') + T('M150 220h100M150 238h100')
      + T('M180 64Q170 48 182 32M204 62Q194 44 206 26M228 64Q218 48 230 32') + quotaV(106, 78, 352, '16 cm') + croce(200, 230),
    ruspa: () => Rr(60, 286, 200, 46, 23) + rep(5, i => C(86 + i * 37, 309, 14, 1)) + P('M90 286V226H200V286') + P('M200 286V196H252L268 236V286') + T('M210 206H246L258 236H210Z') + P('M228 196L282 96L298 104L246 204') + P('M282 96L346 150L334 164L288 120')
      + P('M346 150L372 206L322 214L318 176Z') + rep(4, i => T(`M${326 + i * 12} 212l-2 12`)) + C(290, 100, 6, 1) + P('M40 340H380') + quota(60, 372, 370, '9,9 m'),
    banca: () => P('M60 140L200 70L340 140Z') + T('M90 132L200 82L310 132') + P('M70 140H330V156H70Z') + rep(6, i => Rr(88 + i * 42, 166, 22, 140, 0) + T(`M${94 + i * 42} 170v132M${104 + i * 42} 170v132`)) + P('M70 306H330V320H70ZM54 320H346V336H54Z') + C(200, 112, 10, 1) + quota(54, 346, 366, '32 m'),
    film: () => C(170, 170, 110) + C(170, 170, 20, 1) + rep(6, i => { const a = i * Math.PI / 3; return C(170 + Math.cos(a) * 62, 170 + Math.sin(a) * 62, 26, 1); }) + P('M270 220Q320 260 330 340H372') + P('M286 196Q340 236 352 340') + rep(6, i => Rr(300 + i * 3, 264 + i * 13, 10, 7, 1, 1)) + croce(170, 170) + quota(60, 280, 312, 'Ø 35 cm'),
    rete: () => C(200, 200, 130) + `<ellipse class="t" cx="200" cy="200" rx="60" ry="130"/><ellipse class="t" cx="200" cy="200" rx="110" ry="130"/>` + T('M70 200H330M86 136H314M86 264H314M200 70V330') + rep(7, i => { const p = [[120, 110], [270, 120], [300, 230], [180, 300], [110, 240], [210, 170], [250, 280]][i]; return C(p[0], p[1], 7); })
      + P('M120 110L210 170L270 120M210 170L300 230L250 280L180 300L110 240L210 170L250 280') + croce(200, 200) + quota(70, 330, 360, 'Ø 12.742 km'),
    tassi: () => P('M60 330H340M60 330V70') + rep(5, i => Rr(84 + i * 52, 330 - [70, 110, 90, 160, 200][i], 32, [70, 110, 90, 160, 200][i], 0, 1)) + P('M80 250Q150 230 190 190T330 90') + C(330, 90, 6) + `<g transform="translate(240 150)">${C(0, 0, 14)}${C(50, 50, 14)}${P('M48 -10L2 60')}</g>` + rep(5, i => T(`M54 ${290 - i * 50}h12`)),
    inflazione: () => `<g transform="rotate(-12 200 200)">${P('M120 120H260L300 180L260 240H120Z')}${C(274, 180, 10, 1)}${T('M150 160h80M150 184h60M150 208h70')}</g>` + `<g transform="rotate(8 220 270) translate(20 80)">${P('M120 120H260L300 180L260 240H120Z')}${C(274, 180, 10, 1)}${T('M150 170h90M150 196h50')}</g>` + P('M70 330L140 280L190 300L320 170') + P('M320 170h-30M320 170v30') + T('M300 150Q330 130 340 100'),
    nave: () => P('M40 250H360L330 318H76Z') + T('M52 268H350') + rep(7, i => Rr(70 + i * 32, 210, 30, 40, 0) + T(`M${78 + i * 32} 214v32M${86 + i * 32} 214v32`)) + rep(5, i => Rr(102 + i * 32, 170, 30, 40, 0, 1)) + Rr(300, 150, 34, 100, 0) + T('M300 176h34M300 200h34') + P('M316 150V118M306 118h20')
      + T('M20 340Q50 330 80 340T140 340T200 340T260 340T320 340T380 340M20 360Q50 350 80 360T140 360T200 360T260 360T320 360T380 360') + quota(40, 360, 110, '366 m'),
    libro: () => P('M200 120Q140 96 60 108V304Q140 292 200 316Q260 292 340 304V108Q260 96 200 120Z') + T('M200 120V316') + rep(8, i => T(`M80 ${136 + i * 18}Q140 ${128 + i * 18} 186 ${142 + i * 18}M214 ${142 + i * 18}Q260 ${128 + i * 18} 320 ${136 + i * 18}`))
      + P('M256 40L224 200M256 40L300 196') + C(256, 40, 10) + T('M236 140L290 140') + P('M224 200l-4 16M300 196l2 14') + quota(60, 340, 350, 'A4'),
    lettera: () => `<g transform="rotate(-8 200 200)">${Rr(70, 110, 230, 150, 4)}${P('M70 110L185 200L300 110')}${T('M70 260L160 186M300 260L210 186')}</g>` + `<g transform="rotate(6 220 220)">${Rr(130, 160, 210, 180, 3)}${rep(8, i => T(`M150 ${190 + i * 16}h${[160, 140, 170, 120, 165, 150, 100, 60][i]}`))}${T('M150 322h40')}</g>` + C(320, 96, 24) + C(320, 96, 17, 1),
    fossato: () => P('M140 300V140H120V110H140V96H160V110H180V96H200V110H220V96H240V110H260V96H280V110H260V140H260V300') + Rr(176, 236, 48, 64, 24) + T('M200 236v64') + Rr(160, 160, 16, 28, 8, 1) + Rr(224, 160, 16, 28, 8, 1) + P('M60 300H340')
      + T('M40 320Q70 312 100 320T160 320T220 320T280 320T340 320T370 320M40 336Q70 328 100 336T160 336T220 336T280 336T340 336T370 336') + P('M176 300L150 344M224 300L250 344') + quotaV(100, 96, 300, '24 m'),
    lente: () => Rr(90, 60, 190, 260, 4) + P('M240 60V100H280') + rep(10, i => T(`M112 ${120 + i * 18}h${[130, 110, 140, 90, 150, 120, 100, 135, 80, 115][i]}`)) + C(250, 250, 62) + C(250, 250, 54, 1) + P('M294 294L344 344L356 332L306 282') + T('M212 230Q220 210 240 204'),
    monete: () => rep(6, i => `<ellipse cx="150" cy="${300 - i * 24}" rx="70" ry="20"/>`) + P('M80 300V180M220 300V180') + rep(4, i => `<ellipse cx="280" cy="${310 - i * 24}" rx="56" ry="16"/>`) + P('M224 310V238M336 310V238') + rep(8, i => T(`M${96 + i * 14} 176v8`)) + C(300, 120, 34) + C(300, 120, 26, 1) + T('M292 108h16M292 132h16M300 100v40') + quota(80, 336, 350, '€'),
    bilancia: () => P('M200 60V320M150 320H250M200 80L80 110M200 80L320 110') + C(200, 72, 10) + P('M80 110L50 210M80 110L110 210M320 110L290 210M320 110L350 210') + P('M40 210H120Q114 240 80 240T40 210ZM280 210H360Q354 240 320 240T280 210Z') + croce(200, 80) + quota(40, 360, 360, '1:1')
  };
  const SET = [[/software|programming|data proc/i, 'laptop'], [/semiconductor/i, 'chip'], [/electronic computers/i, 'telefono'], [/trucking|courier/i, 'furgone'], [/footwear/i, 'scarpa'], [/lumber|building/i, 'casa'], [/pharma|medical/i, 'farmaco'], [/beverage|soap|perfume/i, 'bottiglia'], [/motor vehicle/i, 'auto'], [/telephone/i, 'antenna'], [/electric/i, 'turbina'], [/petroleum/i, 'pozzo'], [/air|aircraft/i, 'aereo'], [/variety stores/i, 'carrello'], [/catalog|mail-order/i, 'pacco'], [/eating/i, 'tazza'], [/construction machinery/i, 'ruspa'], [/bank|insurance|real estate/i, 'banca'], [/video|amusement/i, 'film'], [/business services/i, 'rete']];
  const svg = k => `<svg class="ill" viewBox="0 0 400 400" fill="none" aria-hidden="true">${(D[k] || D.banca)()}</svg>`;
  return { svg, perSettore: s => svg((SET.find(x => x[0].test(s || '')) || [0, 'banca'])[1]) };
})();
const ART_IL = { 'tre-regole': 'libro', 'rd-investimento': 'lente', 'roic-utili': 'monete', 'tre-valori': 'bilancia', 'fossato-numeri': 'fossato', 'lettere-buffett': 'lettera', 'leggere-10k': 'lente', 'commissioni': 'monete', 'adobe-sconto': 'laptop', 'amd-caro': 'chip', 'consumi-logistica': 'furgone', 'tassi-valore': 'tassi', 'inflazione': 'inflazione', 'dazi-10k': 'nave' };


function rapporto(r, o, okv) {
  const short = s => nome(s).replace(/^Services-/, '').replace(/\s*\(.*\)$/, '').replace(/,? Etc\.?$/, '');
  const it = s => s ? s.split('-').reverse().join('/') : '';
  let bar = '';
  if (okv && r.ginzu) {
    const vs = [];
    [-.04, -.02, 0, .02, .04].forEach(g => [-.1, -.05, 0, .05, .1].forEach(m => { const x = gzRun(Object.assign({}, r.ginzu, { g1: r.ginzu.g1 + g, g2_5: r.ginzu.g2_5 + g, margine_target: r.ginzu.margine_target + m })); if (x && x.vps > 0) vs.push(x.vps); }));
    if (vs.length > 2) {
      const lo = Math.min(...vs), hi = Math.max(...vs), a = Math.min(lo, o.prezzo) * .9, b = Math.max(hi, o.prezzo, o.val) * 1.06, X = v => ((v - a) / (b - a) * 100).toFixed(2);
      bar = `<div class="rp-bar"><i class="in" style="left:${X(lo)}%;width:${(X(hi) - X(lo)).toFixed(2)}%"></i>${rep10()}<s class="pz" style="left:${X(o.prezzo)}%"><em>prezzo</em></s><s class="vl" style="left:${X(o.val)}%"></s></div>
      <div class="rp-ax"><span style="left:${X(o.val)}%">${usd(o.val).replace(/,\d+$/, '')}/azione</span></div>
      <p class="rp-n">Intervallo del modello: ${usd(lo).replace(/,\d+$/, '')}–${usd(hi).replace(/,\d+$/, '')}, se crescita e margine si spostano un po’.</p>`;
    }
  }
  const se = [...(r.serie || [])].slice(0, 6).reverse().filter(q => ok(q.roic)), mx = Math.max(...se.map(q => Math.abs(q.roic)), .01);
  return `<div class="rp">${IL.perSettore(r.settore)}
  <span class="rp-r">Rapporto</span><span class="rp-u">documento di bordo · Binnacle</span>
  <div class="rp-c">
  <p class="rp-k">Valutazione · ${okv ? 'risultati' : 'nessun valore automatico'}</p>
  <p class="rp-m"><span>dai bilanci 10-K</span><span>${it(D.prezzi_del || D.aggiornato)}</span></p>
  <h3>${E(o.nm)}</h3>
  <p class="rp-t"><b>${E(r.ticker)}</b><span>${E(short(r.settore))}</span></p>
  <p class="rp-h">Distribuzione del valore</p>
  ${okv ? `<p class="rp-v"><span>Valore Autopilota: <b>${usd(o.val).replace(/,\d+$/, '')}/azione</b></span><span>Prezzo: <b>${usd(o.prezzo).replace(/,\d+$/, '')}/azione</b></span></p>${bar}` : `<p class="rp-v"><span>${o.fuori ? 'Fuori dal perimetro del metodo' : 'Dati insufficienti per il valore'}</span><span>Prezzo: <b>${usd(o.prezzo).replace(/,\d+$/, '')}/azione</b></span></p>`}
  ${se.length ? `<p class="rp-h">ROIC, ultimi ${se.length} anni</p><div class="rp-b">${se.map(q => `<i style="height:${Math.max(4, Math.abs(q.roic) / mx * 100).toFixed(0)}%"${q.roic < 0 ? ' class="neg"' : ''} title="${q.anno}: ${pc(q.roic)}"></i>`).join('')}</div><div class="rp-y">${se.map(q => `<span>${String(q.anno).slice(2)}</span>`).join('')}</div>` : ''}
  </div></div>`;
}
const rep10 = () => Array.from({ length: 11 }, (_, i) => `<b style="left:${i * 10}%"></b>`).join('');

const artDi = tk => ARTICOLI.filter(a => a.az.includes(tk));
const artHref = a => `#${a.sez}/${a.id}`;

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
  if (!h || h === 'mappa' || h === 'mercato' || h === 'ponte') return ['mappa'];
  if (['metodo', 'diario', 'notizie', 'spese', 'occasioni', 'elenco', 'vedetta', 'blog'].includes(h)) return [h];
  const sl = h.match(/^(metodo|diario|notizie)\/(.+)$/); if (sl) return [sl[1], null, sl[2]];
  const t = h.toUpperCase();
  if (R[t]) return ['scheda', t];
  return ['mappa'];
}

function render() {
  const [p, t, foc] = route();
  document.querySelectorAll('#nav a').forEach(a => a.toggleAttribute('aria-current', a.dataset.p === (['occasioni', 'elenco'].includes(p) ? 'mappa' : p)));
  const m = $('main');
  document.body.classList.toggle('skd', p === 'scheda');
  if (p === 'scheda') { m.innerHTML = scheda(R[t]); after(R[t]); document.title = t + ' · Binnacle'; }
  else if (p === 'metodo') { m.innerHTML = foc ? metodo() : metodoHub(); document.title = 'Metodo · Binnacle'; }
  else if (p === 'diario' || p === 'notizie') { m.innerHTML = foc ? blog(p, foc) : p === 'diario' ? diarioHub() : notizieHub(); document.title = (p === 'diario' ? 'Diario' : 'Notizie') + ' · Binnacle'; }
  else if (p === 'vedetta') { m.innerHTML = vedetta(); vedettaInit(); document.title = 'Vedetta · Binnacle'; }
  else if (p === 'blog') { m.innerHTML = blogPagina(); document.title = 'Blog · Binnacle'; }
  else if (p === 'spese') { m.innerHTML = SPESE_HTML; speseInit(); document.title = 'Finanze · Binnacle'; }
  else if (p === 'occasioni') { m.innerHTML = occasioni(); document.title = 'Occasioni · Binnacle'; }
  else if (p === 'elenco') { m.innerHTML = elenco(); lista(); document.title = 'Elenco · Binnacle'; }
  else { m.innerHTML = mappa(); document.title = 'Binnacle'; }
  window.scrollTo(0, 0);
  if (foc) { const el = $((p === 'metodo' ? (foc.startsWith('f-') ? '' : 'm-') : 'a-') + foc); if (el) { el.classList.add('focus'); requestAnimationFrame(() => el.scrollIntoView({ block: 'start' })); } }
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
    <td class="l az"><b>${E(r.tk)}${artDi(r.tk).map(a => ` <a class="mk-nota" href="${artHref(a)}" title="${E(a.t)}">Nota</a>`).join('')}</b><span>${E(r.nm)}${r.fuori ? ' · fuori perimetro' : ''}</span></td>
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
}

/* ---------- HOME: la nebbia e la lente ---------- */
const NB = { x0: Math.log(0.25), x1: Math.log(6), ym: 0.8 };
const nbPts = () => ROWS.filter(r => r.usab && ok(r.pv) && ok(r.roic) && r.val > 0);
const nbX = pv => (Math.log(Math.min(Math.max(pv, 0.25), 6)) - NB.x0) / (NB.x1 - NB.x0) * 100;
const nbY = ro => (1 - Math.min(Math.max(ro, 0), NB.ym) / NB.ym) * 100;
function mappa() {
  const pts = nbPts(), sotto = pts.filter(r => r.pv < 1).sort((a, b) => a.pv - b.pv), care = pts.filter(r => r.pv > 1).sort((a, b) => b.pv - a.pv);
  const top = ROWS.filter(r => r.usab && r.p >= 7 && ok(r.roic)).sort((a, b) => b.roic - a.roic);
  const short = s => nome(s).replace(/^Services-/, '').replace(/\s*\(.*\)$/, '').replace(/,? Etc\.?$/, '');
  const sets = Object.values(pts.reduce((a, r) => ((a[r.set] ||= { s: r.set, v: [] }).v.push(r.pv), a), {})).filter(x => x.v.length > 1)
    .map(x => { const v = x.v.sort((a, b) => a - b); return { s: x.s, n: v.length, m: v[Math.floor((v.length - 1) / 2)] }; }).sort((a, b) => a.m - b.m).slice(0, 4);
  const bands = [['10/10', ROWS.filter(r => !r.fuori && r.p === 10).length, 'var(--ok)'], ['7–9', ROWS.filter(r => !r.fuori && r.p >= 7 && r.p < 10).length, '#86AE96'], ['4–6', ROWS.filter(r => !r.fuori && r.p >= 4 && r.p < 7).length, 'var(--warn)'], ['sotto 4 o fuori perimetro', ROWS.filter(r => r.fuori || !(r.p >= 4)).length, '#B9B7AE']];
  const li = (r, v, c) => { const a = artDi(r.tk)[0]; return `<li><a href="#${E(r.tk.toLowerCase())}"><b>${E(r.tk)}</b><span>${E(r.nm)}</span><em class="${c}">${v}</em></a>${a ? `<a class="mk-nota" href="${artHref(a)}" title="${E(a.t)}">Nota</a>` : ''}</li>`; };
  const it = s => s ? s.split('-').reverse().join('/') : '';
  const giorno = D.aggiornato ? new Date(D.aggiornato + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return `<section class="band mk-hero"><div class="in">
  <p class="kick">Il ponte${giorno ? ' · ' + E(giorno) : ''}</p>
  <h1>Dal ponte, <em>la rotta di oggi</em></h1>
  <p class="lead">Ogni notte il motore rilegge i bilanci 10-K e rifà i conti. Bilanci al ${it(D.aggiornato)}${D.prezzi_del ? ', prezzi del ' + it(D.prezzi_del) : ''}.</p>
  <ul class="pt-num"><li><b>${ROWS.length}</b><span>aziende a bordo</span></li><li><b>${pts.length}</b><span>valutate</span></li><li class="g"><b>${sotto.length}</b><span>sotto il loro valore</span></li><li><b>${ROWS.filter(r => !r.fuori && r.p >= 7).length}</b><span>con bilanci affidabili</span></li></ul>
</div></section>
${inEvidenza(pts)}
<section class="band mk-sec"><div class="in mk-grid">
  <article class="mk-t mk-occ"><p class="mk-k">Occasioni</p><h2><strong>${sotto.length}</strong> aziende costano meno del loro valore</h2>
    <ul class="mk-l">${sotto.slice(0, 6).map(r => li(r, '−' + pc(1 - r.pv, 0), 'g')).join('')}</ul>
    <a class="mk-m" href="#metodo/margine">Perché lo sconto conta →</a><a class="btn mk-b" href="#occasioni">Vedi le occasioni →</a></article>
  <article class="mk-t"><p class="mk-k">Affidabilità dei bilanci</p><h3>Quanto ci si può fidare dei numeri</h3>
    <p class="af-n"><b>${bands[0][1] + bands[1][1]}</b><span>su ${ROWS.length} hanno bilanci affidabili</span></p>
    <div class="af-g" role="img" aria-label="${bands.map(b => `${b[0]}: ${b[1]}`).join(', ')}">${bands.map((b, k) => `<i class="m${k}"></i>`.repeat(b[1])).join('')}</div>
    <ul class="af-l">${bands.map((b, k) => `<li><i class="m${k}"></i>${b[0]}<b>${b[1]}</b></li>`).join('')}</ul>
    <a class="mk-m" href="#metodo/punteggio">Come si calcola →</a><button class="btn mk-b" data-el="tutte|p|-1">Vedi l’elenco →</button></article>
  ${veTile()}
  <article class="mk-t mk-read"><div class="mk-rh"><div><p class="mk-k">Da leggere</p><h3>Notizie e diario di bordo</h3></div><div class="mk-rb"><a class="btn" href="#notizie">Tutte le notizie →</a><a class="btn" href="#diario">Il diario →</a><a class="btn" href="#metodo/fonti">Le fonti del metodo →</a></div></div>
    <div class="mk-rg">${[...ARTICOLI.filter(a => a.sez === 'notizie').slice(0, 2), ...ARTICOLI.filter(a => a.sez === 'diario').slice(0, 2)].map(a => artCard(a, 1)).join('')}</div></article>
  <article class="mk-t mk-all"><p class="mk-k">Tutte le aziende</p><h2><strong>${ROWS.length}</strong> aziende</h2>
    <form class="mk-q" id="mkq"><input type="search" id="mkqi" placeholder="Cerca nome o ticker" aria-label="Cerca nell'elenco"><button class="btn dark">Cerca</button></form>
    <p class="mk-n"><button class="mk-wl" data-el="wl|pv|1">★ La mia lista: ${WL.length} ${WL.length === 1 ? 'azienda' : 'aziende'}</button></p>
    <button class="btn mk-b" data-el="tutte|pv|1">Apri l’elenco →</button></article>
</div></section>`;
}
// Riquadro Vedetta nel Ponte: la mossa più grande di ogni grande investitore (13F) e gli ultimi comunicati 8-K
function veTile() {
  const ve = D.ve || {}, pf = ve.portafogli || [], nt = (ve.notizie || []).slice(0, 4);
  if (!pf.length && !nt.length) return '';
  const cogn = s => s.split(' ').slice(-1)[0];
  const mosse = pf.map(p => {
    const m = [...p.posizioni.filter(x => !x.opz && x.cambio !== 'invariata').map(x => ({ x, d: x.cambio === 'nuova' || !ok(x.var_azioni) ? x.valore : Math.abs(x.valore * x.var_azioni / (1 + x.var_azioni)) })),
      ...p.uscite.map(x => ({ x: { ...x, cambio: 'uscita' }, d: x.valore_prima || 0 }))].sort((a, b) => b.d - a.d)[0];
    return m && { p, ...m };
  }).filter(Boolean).sort((a, b) => b.p.trimestre.localeCompare(a.p.trimestre) || b.d - a.d).slice(0, 5);
  const tipo = { nuova: ['Nuova', 've-n'], aumentata: ['Aumentata', 've-up'], ridotta: ['Ridotta', 've-dn'], uscita: ['Venduta', 've-dn'] };
  return `<article class="mk-t mk-ve"><div class="mk-rh"><div><p class="mk-k">Vedetta</p><h3>Cosa si muove: grandi investitori e comunicati</h3></div><div class="mk-rb"><a class="btn" href="#vedetta">Apri la vedetta →</a></div></div>
    <div class="mk-vg"><div><p class="mk-vk">La mossa più grande di ognuno, dall’ultimo 13F</p><ul class="mk-vl">${mosse.map(({ p, x }) => { const t = tipo[x.cambio];
      return `<li><b>${E(cogn(p.investitore))}</b><em class="ve-b ${t[1]}">${t[0]}${(x.cambio === 'aumentata' || x.cambio === 'ridotta') && ok(x.var_azioni) ? ' ' + (x.var_azioni > 0 ? '+' : '') + pc(x.var_azioni, 0) : ''}</em><span>${x.tk ? `<a href="#${E(x.tk.toLowerCase())}">${E(x.nome)}</a>` : E(x.nome)}</span><small>${veIt(p.trimestre)}</small></li>`; }).join('')}</ul></div>
    <div><p class="mk-vk">Ultimi comunicati 8-K delle nostre aziende</p><ul class="mk-vl">${nt.map(x => `<li><b><a href="#${E(x.tk.toLowerCase())}">${E(x.tk)}</a></b><span>${E(x.titoli.join(' · ') || 'Comunicato')}</span><small>${veIt(x.data)}</small></li>`).join('')}</ul></div></div></article>`;
}
// Occasione in evidenza: la più scontata tra le aziende con bilanci affidabili (punteggio 7 o più)
function inEvidenza(pts) {
  const r = pts.filter(x => x.pv < 1 && x.p >= 7).sort((a, b) => a.pv - b.pv)[0];
  if (!r) return '';
  const d = R[r.tk], ser = (d.serie || []).filter(x => ok(x.roic)).sort((a, b) => a.anno - b.anno).slice(-10);
  const mx = Math.max(r.prezzo, r.val, ok(r.anc) ? r.anc : 0) * 1.12, X = v => 14 + v / mx * 452, m23 = r.val * 2 / 3;
  const segni = [[r.prezzo, 'Prezzo', 'p'], [r.val, 'Valore Autopilota', 'v'], ...(ok(r.anc) && r.anc > 0 ? [[r.anc, 'Valore Ancora', 'a']] : [])].sort((a, b) => a[0] - b[0]);
  let ly = [];
  const scala = `<svg class="fx-sc" viewBox="0 0 480 150" role="img" aria-label="${E(r.tk)}: prezzo ${nf(r.prezzo, 2)} dollari, valore Autopilota ${nf(r.val, 2)}${ok(r.anc) ? ', valore Ancora ' + nf(r.anc, 2) : ''}">
    <rect x="${X(0)}" y="64" width="${X(m23) - X(0)}" height="22" class="z"/><text x="${X(0) + 6}" y="104" class="s">sotto 2/3 del valore: margine di sicurezza</text>
    <line x1="${X(0)}" x2="${X(mx)}" y1="75" y2="75" class="ax"/>
    ${segni.map(([v, l, c], i) => { const up = i % 2 === 0; return `<line x1="${X(v)}" x2="${X(v)}" y1="${up ? 34 : 75}" y2="${up ? 75 : 128}" class="t ${c}"/><circle cx="${X(v)}" cy="75" r="${c === 'p' ? 8 : 6}" class="${c}"/><text x="${X(v)}" y="${up ? 20 : 142}" text-anchor="${X(v) > 400 ? 'end' : X(v) < 60 ? 'start' : 'middle'}" class="l"><tspan class="lb">${l}</tspan> ${nf(v, 0)} $</text>`; }).join('')}
  </svg>`;
  const rm = Math.max(...ser.map(x => x.roic), .01), med = r.roic, bw = 300 / Math.max(ser.length, 1);
  const barre = ser.length ? `<svg class="fx-ro" viewBox="0 0 300 96" role="img" aria-label="ROIC degli ultimi ${ser.length} anni, media ${pc(med, 0)}">${ser.map((x, i) => { const h = Math.max(x.roic, 0) / rm * 66; return `<rect x="${i * bw + 3}" y="${76 - h}" width="${bw - 6}" height="${h}" class="b"><title>${x.anno}: ${pc(x.roic, 1)}</title></rect>`; }).join('')}
    <line x1="0" x2="300" y1="${76 - med / rm * 66}" y2="${76 - med / rm * 66}" class="m"/><text x="300" y="${70 - med / rm * 66}" text-anchor="end" class="l">media ${pc(med, 0)}</text>
    <text x="0" y="92" class="s">${ser[0].anno}</text><text x="300" y="92" text-anchor="end" class="s">${ser[ser.length - 1].anno}</text></svg>` : '';
  return `<section class="band mk-fx-b"><div class="in"><article class="mk-fx">
    <div class="fx-a"><p class="mk-k">Occasione in evidenza</p>
      <h2><a href="#${E(r.tk.toLowerCase())}">${E(r.tk)}</a></h2><p class="fx-nm">${E(r.nm)}<small>${E(r.set || '')}</small></p>
      <p class="fx-sc-n"><b>−${pc(1 - r.pv, 0)}</b><span>il prezzo sotto il valore stimato dal motore</span></p>
      <p class="fx-tx">Il prezzo di ${nf(r.prezzo, 2)} $ ${r.pv < .5 ? 'è meno della metà' : r.pv < 2 / 3 ? 'è sotto i due terzi' : 'è sotto'} del valore Autopilota di ${nf(r.val, 2)} $.</p>
      <div class="fx-bt"><a class="btn" href="#${E(r.tk.toLowerCase())}">Apri la scheda →</a><a class="mk-m" href="#occasioni">Tutte le occasioni →</a></div></div>
    <div class="fx-b"><p class="fx-h">Prezzo e valore, in dollari per azione</p>${scala}
      <div class="fx-st"><div><b>${r.p}/10</b><span>affidabilità dei bilanci</span></div><div><b>${pc(r.irr, 1)}</b><span>rendimento atteso al prezzo di oggi</span></div><div><b>${pc(r.wacc, 1)}</b><span>costo del capitale</span></div></div></div>
    <div class="fx-c"><p class="fx-h">ROIC, anno per anno</p>${barre}<p class="fx-no">Scelta automatica: la più scontata tra le aziende con bilanci affidabili (punteggio 7 o più). Non è un consiglio d’acquisto: <a href="#metodo/margine">perché lo sconto conta</a>.</p></div>
  </article></div></section>`;
}
function occasioni() {
  return `<section class="band mk-top"><div class="in"><div class="crumbs"><a href="#mercato">Ponte</a> › Occasioni</div></div></section>${vetrina(nbPts())}`;
}
function elenco() {
  return `<section class="band mk-top"><div class="in"><div class="crumbs"><a href="#mercato">Ponte</a> › Elenco</div><h1 style="margin-top:14px">Tutte le <em>aziende</em></h1></div></section>
<section class="band" id="s-lista" style="padding-top:8px"><div class="in">
  <div class="mp-tools">
    <input id="lq" type="search" placeholder="Cerca per nome, ticker o settore" aria-label="Filtra la lista" value="${E(st.q)}">
    <select id="ls" aria-label="Ordina per">
      ${[['pv:1', 'Prezzo/valore: più conveniente'], ['pv:-1', 'Prezzo/valore: più caro'], ['irr:-1', 'Rendimento atteso: più alto'], ['roic:-1', 'ROIC: più alto'], ['p:-1', 'Affidabilità: più alta'], ['tk:1', 'Ticker A-Z'], ['nm:1', 'Nome A-Z']].map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}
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

function vetrina(pts) {
  const R0 = R, sotto = pts.filter(r => r.pv < 1).sort((a, b) => a.pv - b.pv), care = pts.filter(r => r.pv > 1).sort((a, b) => b.pv - a.pv).slice(0, 6);
  const short = s => nome(s).replace(/^Services-/, '').replace(/\s*\(.*\)$/, '').replace(/,? Etc\.?$/, '');
  const card = (r, i) => `<article class="vt-c${i === 0 ? ' big' : ''}">
    <div class="vt-t"><div><b>${E(r.tk)}</b><span>${E(r.nm)}</span></div>${pill(r.p)}</div>
    <p class="vt-s">${E(short(r.set))}</p>
    <div class="vt-d"><strong>−${pc(1 - r.pv, 0)}</strong><span>rispetto al valore</span></div>
    <div class="vt-bar" role="img" aria-label="Prezzo ${usd(r.prezzo)} contro valore ${usd(r.val)}"><i style="width:${(r.pv * 100).toFixed(1)}%"></i></div>
    <div class="vt-pv"><span>Prezzo <b>${usd(r.prezzo)}</b></span><span>Valore <b>${usd(r.val)}</b></span></div>
    <dl><div><dt>ROIC 10 anni</dt><dd>${skSpark(R0[r.tk])}${pc(r.roic, 0)}</dd></div><div><dt>Rendimento atteso</dt><dd class="${ok(r.irr) && r.irr >= r.wacc ? 'dark-ok' : 'dark-bad'}">${pc(r.irr)}<small> vs ${pc(r.wacc)}</small></dd></div></dl>
    ${i === 0 ? vtBig(r, R0[r.tk]) : ''}<div class="vt-f"><a class="vt-go" href="#${E(r.tk.toLowerCase())}">Apri la scheda →</a>${artDi(r.tk).map(a => `<a class="mk-nota" href="${artHref(a)}" title="${E(a.t)}">Nota: ${E(a.t)}</a>`).join('')}</div></article>`;
  const vtBig = (r, x) => { const se = [...(x.serie || [])].reverse().filter(q => ok(q.roic)), mx = Math.max(...se.map(q => q.roic), .01), n = se.length;
    return `<div class="vt-x"><div class="vt-rb" aria-hidden="true">${se.map(q => `<span style="height:${Math.max(4, q.roic / mx * 100).toFixed(0)}%"><em>${pc(q.roic, 0)}</em><small>${String(q.anno).slice(2)}</small></span>`).join('')}</div><p class="vt-cap">ROIC anno per anno, ultimi ${n} bilanci</p>
    <div class="vt-st"><div><small>Valore Ancora</small><b>${usd(r.anc)}</b></div><div><small>Costo del capitale</small><b>${pc(r.wacc)}</b></div><div><small>Affidabilità</small><b>${liv(r.p)}</b></div></div></div>`; };
  const cara = r => `<a class="vt-k" href="#${E(r.tk.toLowerCase())}"><div><b>${E(r.tk)}</b><span>${E(r.nm)}</span></div><strong>+${pc(r.pv - 1, 0)}</strong><div class="vt-bar o"><i style="width:${(100 / r.pv).toFixed(1)}%"></i></div><small>Valore ${usd(r.val)} · prezzo ${usd(r.prezzo)}</small></a>`;
  return `<section class="band vt-sec" id="s-vetrina"><div class="in">
  <div class="vt-head"><div><p class="kick">Le occasioni</p><h2>Costano meno di quanto <em>valgono</em></h2></div>
  <p class="soft">Le aziende valutate con il prezzo di oggi sotto il valore Autopilota, dalla più scontata. Calcoli automatici sui 10-K: un punto di partenza da verificare, non un consiglio. <a class="mlink" href="#metodo/margine">Il margine di sicurezza →</a></p></div>
  ${sotto.length ? `<div class="vt-grid">${sotto.map(card).join('')}</div>` : '<p class="soft">Oggi nessuna azienda valutata costa meno del suo valore.</p>'}
  ${care.length ? `<h3 class="vt-h3">Le più care <span class="soft">· quanto il prezzo supera il valore</span></h3><div class="vt-row">${care.map(cara).join('')}</div>` : ''}
</div></section>`;
}

/* ---------- SCHEDA ---------- */
const SK_STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const skRing = (p, sz = 64) => { const c = 2 * Math.PI * 26, f = ok(p) ? Math.max(0, Math.min(10, p)) / 10 : 0; return `<svg class="sk-ring" viewBox="0 0 60 60" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="30" cy="30" r="26" fill="none" stroke="var(--line)" stroke-width="5"/><circle cx="30" cy="30" r="26" fill="none" stroke="${p >= 7 ? 'var(--ok)' : p >= 4 ? 'var(--warn)' : 'var(--bad)'}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(f * c).toFixed(1)} 400" transform="rotate(-90 30 30)"/><text x="30" y="36" text-anchor="middle">${ok(p) ? p : '–'}</text></svg>`; };
const skSpark = r => { const s = [...(r?.serie || [])].reverse().map(x => x.roic).filter(ok); if (s.length < 2) return ''; const mx = Math.max(...s), mn = Math.min(0, ...s), W = 96, H = 34; const pts = s.map((v, i) => [(i / (s.length - 1) * W), (H - 3 - (v - mn) / (mx - mn || 1) * (H - 6))]); return `<svg class="sk-spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')}" fill="none" stroke="var(--mint)" stroke-width="2" stroke-linejoin="round"/><circle cx="${pts.at(-1)[0].toFixed(1)}" cy="${pts.at(-1)[1].toFixed(1)}" r="3" fill="var(--mint)"/></svg>`; };
const skBal = (p, v) => `<svg class="sk-bal" viewBox="0 0 320 200" role="img" aria-label="Bilancia tra prezzo ${usd(p)} e valore ${usd(v)}"><defs><linearGradient id="skB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e7cf96"/><stop offset="1" stop-color="#9a7431"/></linearGradient></defs><path d="M118 194h84l-14-14h-56Z" fill="url(#skB)"/><rect x="157" y="44" width="6" height="138" rx="2" fill="url(#skB)"/><g id="skBeam"><rect x="44" y="37" width="232" height="6" rx="3" fill="url(#skB)"/></g><circle cx="160" cy="40" r="8" fill="url(#skB)"/><g id="skL"><path d="M60 40 32 116M60 40 88 116" stroke="#9a7431"/><path d="M22 116h76q-6 16-38 16t-38-16Z" fill="#9aa7a2"/><text x="60" y="152" text-anchor="middle">prezzo ${usd(p)}</text></g><g id="skR"><path d="M260 40 232 116M260 40 288 116" stroke="#9a7431"/><path d="M222 116h76q-6 16-38 16t-38-16Z" fill="#C9A45C"/><text x="260" y="152" text-anchor="middle">valore ${usd(v)}</text></g></svg>`;
function skTilt(p, v) { const b = $('skBeam'); if (!b) return; const k = Math.max(-1, Math.min(1, (v - p) / Math.max(v, p))), a = k * 14, dy = Math.sin(a * Math.PI / 180) * 100; setTimeout(() => { b.style.transform = `rotate(${a.toFixed(2)}deg)`; $('skL').style.transform = `translate(0px,${(-dy).toFixed(1)}px)`; $('skR').style.transform = `translate(0px,${dy.toFixed(1)}px)`; }, 60); }
const skBar = x => ok(x) ? Math.max(0, Math.min(100, x / .2 * 100)).toFixed(1) : 0;

// Flussi del conto economico (stile rapporto): dai ricavi all'utile, dati dell'ultimo 10-K.
function flussi(r) {
  const c = r.ce; if (!c || !(c.ric > 0)) return '';
  const fm = v => { const a = Math.abs(v); return (v < 0 ? '−' : '') + (a >= 1000 ? '$' + (a / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' mld' : '$' + Math.round(a).toLocaleString('it-IT') + ' mln'); };
  const pr = v => Math.round(Math.abs(v) / c.ric * 100) + '%';
  const N = (n, v, t) => ({ n, v, t }); // t: ric | cost | prof | loss
  const cols = [], links = [], perdita = c.op <= 0;
  let seg = [];
  if (c.seg) {
    const tot = c.seg.voci.reduce((a, v) => a + v[1], 0), f = c.ric / tot, big = [], small = [];
    c.seg.voci.forEach(v => (big.length < 6 && v[1] >= tot * .015 ? big : small).push(v));
    if (small.length) big.push(['Altro', small.reduce((a, v) => a + v[1], 0)]);
    seg = big.map(([n, v]) => Object.assign(N(n, v, 'seg'), { vis: v * f }));
  }
  if (!perdita) {
    const ric = N('Ricavi', c.ric, 'ric'); cols.push([ric]);
    let src = ric;
    if (c.cv) { const gm = N('Margine lordo', c.ric - c.cv, 'ric'), cv = N('Costo del venduto', c.cv, 'cost'); cols.push([gm, cv]); links.push([ric, gm], [ric, cv]); src = gm; }
    const op = N('Utile operativo', c.op, 'prof'), vs = c.voci.map(([n, v]) => N(n, v, 'cost'));
    cols.push([op, ...vs]); [op, ...vs].forEach(x => links.push([src, x]));
    const altro = c.op - (c.tax || 0) - (c.un || 0);
    if (c.un > 0 && (c.tax || 0) >= 0 && altro >= -.03 * c.op) {
      const un = N('Utile netto', c.un, 'prof'); if (altro < 0) un.vis = c.op - (c.tax || 0); const tx = c.tax > 0 && N('Imposte', c.tax, 'cost'), al = altro > c.ric * .002 && N('Interessi e altro', altro, 'cost');
      const l = [un, tx, al].filter(Boolean); cols.push(l); l.forEach(x => links.push([op, x]));
    }
  } else {
    const ric = N('Ricavi', c.ric, 'ric'), lo = N('Perdita operativa', -c.op, 'loss');
    const cs = [c.cv && N('Costo del venduto', c.cv, 'cost'), ...c.voci.map(([n, v]) => N(n, v, 'cost'))].filter(Boolean);
    cols.push([ric, lo], cs);
  }
  if (seg.length) cols.unshift(seg);
  const W = seg.length ? 1060 : 900, top = 30, gap = 22, nw = 12, H = 420;
  const tot = perdita ? c.ric - c.op : c.ric, maxn = Math.max(...cols.map(l => l.length));
  const k = (H - top - 20 - gap * (maxn - 1)) / tot;
  const xs = cols.map((_, i) => 8 + i * (cols.length > 1 ? (W - 190) / (cols.length - 1) : 0));
  cols.forEach((l, i) => { let y = top; l.forEach((n, j) => { n.x = xs[i]; n.h = Math.max(1.5, (n.vis ?? n.v) * k); n.y = y; n.o = 0; n.oi = 0; y += n.h + ((perdita && l[0].n === 'Ricavi') ? 0 : gap); }); });
  const col = t => t === 'seg' ? '#8a8272' : t === 'prof' ? '#3B6448' : t === 'cost' ? 'var(--brick)' : t === 'loss' ? '#7a2b20' : '#5f5a50';
  let ps = '';
  const band = (x0, y0, x1, y1, h, t, tip) => { const m = (x0 + x1) / 2; ps += `<path class="fl-l fl-${t}" d="M${x0} ${y0}C${m} ${y0} ${m} ${y1} ${x1} ${y1}V${y1 + h}C${m} ${y1 + h} ${m} ${y0 + h} ${x0} ${y0 + h}Z"><title>${E(tip)}</title></path>`; };
  if (seg.length) { const ric = cols[1][0]; seg.forEach(n => { band(n.x + nw, n.y, ric.x, ric.y + ric.oi, n.h, 'seg', `${n.n}: ${fm(n.v)} (${Math.round(n.v / c.seg.voci.reduce((a, v) => a + v[1], 0) * 100)}% dei ricavi)`); ric.oi += n.h; }); }
  if (perdita) {
    const [ric, lo] = cols[seg.length ? 1 : 0]; let y0 = ric.y;
    cols[cols.length - 1].forEach(n => { band(ric.x + nw, y0, n.x, n.y, n.h, 'cost', `${n.n}: ${fm(n.v)}`); y0 += n.h; });
  } else links.forEach(([s, d]) => { const h = d.h; band(s.x + nw, s.y + s.o, d.x, d.y, h, d.t, `${s.n} → ${d.n}: ${fm(d.v)} (${pr(d.v)} dei ricavi)`); s.o += h; });
  // etichette: a destra del nodo, spinte in basso se si sovrappongono
  let lab = '';
  cols.forEach((l, i) => { let last = -99; l.forEach(n => { let y = Math.max(n.y + Math.min(n.h, 60) / 2 + 4, last + 40); last = y; const x = n.x + nw + 8, big = n.t === 'ric' || n.t === 'prof';
    const nn = n.n.length > 28 ? n.n.slice(0, 26) + '…' : n.n;
    lab += `<text class="fl-n${big ? ' b' : ''}" x="${x}" y="${y}"><title>${E(n.n)}</title>${E(nn)}</text><text class="fl-v" x="${x}" y="${y + 15}">${fm(n.t === 'loss' ? -n.v : n.v)} · ${n.t === 'seg' ? Math.round(n.v / c.seg.voci.reduce((a, v) => a + v[1], 0) * 100) + '%' : pr(n.v)}</text>`; }); });
  const nodes = cols.flat().map(n => `<rect x="${n.x}" y="${n.y}" width="${nw}" height="${n.h}" fill="${col(n.t)}"><title>${E(n.n)}: ${fm(n.v)}</title></rect>`).join('');
  const hmax = Math.max(...cols.flat().map(n => n.y + n.h), ...[...lab.matchAll(/y="([\d.]+)"/g)].map(m => +m[1])) + 24;
  const nota = perdita ? `Costi oltre i ricavi: la differenza è la perdita operativa. Utile netto ${fm(c.un ?? 0)}.` : (cols.length < 4 && c.un != null ? `Dopo l'utile operativo: imposte ${fm(c.tax ?? 0)}, utile netto ${fm(c.un)} (interessi, proventi e voci straordinarie spiegano la differenza).` : 'Ogni banda è proporzionale ai dollari: passa sopra per leggere l\'importo.');
  return `<section class="band" id="s-soldi"><div class="in"><div class="rp fl">${IL.perSettore(r.settore)}<span class="rp-r">Flussi</span>
  <p class="rp-k">Conto economico · anno fiscale ${c.a}</p>
  <h3>${seg.length ? 'Da dove arrivano e dove vanno' : 'Dove vanno'} i <em>soldi</em> di ${E(r.ticker)}</h3>
  <p class="rp-n">Su ${fm(c.ric)} di ricavi${perdita ? '' : `, ${fm(c.op)} restano come utile operativo (${pr(c.op)})`}. Dati del 10-K, senza stime.</p>
  <p class="fl-h">Scorri il grafico di lato →</p>
  <div class="fl-w"><svg viewBox="0 0 ${W} ${hmax}" role="img" aria-label="Flussi dai ricavi all'utile di ${E(r.ticker)}">${ps}${nodes}${lab}</svg></div>
  <p class="rp-n">${nota}</p>
  <p class="rp-n fl-x">${seg.length ? `A sinistra i ricavi ${({ prodotti: 'per linea di prodotto', segmenti: 'per segmento', aree: 'per area geografica' })[c.seg.asse]}, come li dichiara il <a href="${E(c.seg.fonte)}" target="_blank" rel="noopener">10-K</a>.` : 'Il 10-K non dà un dettaglio dei ricavi che torni con il totale: il grafico parte dal totale.'}${c.voci.some(v => v[0] === 'Altri costi operativi') ? ' «Altri costi operativi» raccoglie le voci che il bilancio non separa in modo uniforme.' : ''}</p>
</div></div></section>`;
}

// Trimestri e ultimi 12 mesi (r.per: dai 10-Q, valori come depositati la prima volta; stesse regole di lettura degli anni)
const PER_R = [['rev', 'Ricavi'], ['oi', 'Utile operativo'], ['mo', 'Margine operativo', 1], ['ocf', 'Flusso di cassa operativo'], ['capex', 'Investimenti in impianti'], ['fcf', 'Flusso di cassa libero'], ['liq', 'Cassa e titoli'], ['deb', 'Debito finanziario'], ['eq', 'Patrimonio netto']];
const perCol = x => ({ ...x, mo: ok(x.rev) && ok(x.oi) && x.rev ? x.oi / x.rev : null, fcf: ok(x.ocf) && ok(x.capex) ? x.ocf - Math.abs(x.capex) : null, liq: ok(x.cash) ? x.cash + (x.sti || 0) : null, deb: ok(x.dcur) || ok(x.dlt) ? (x.dcur || 0) + (x.dlt || 0) : null });
const perMese = s => { const d = new Date(s + 'T00:00:00'); return d.toLocaleDateString('it-IT', { month: 'short', year: 'numeric' }); };
const perN = x => ok(x) ? Number(x).toLocaleString('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' }) : 'n.d.';
const perIt = s => s ? s.split('-').reverse().join('/') : '';
function perTab(r, vista) {
  const p = r.per;
  let cols = vista === 'a' ? p.anni.slice(-5).map(x => [String(x.anno), 'Esercizio chiuso il ' + perIt(x.fine), x]) : p.trimestri.map((x, i) => { const g = i ? Math.round((new Date(x.fine) - new Date(p.trimestri[i - 1].fine)) / 864e5) : 91; return [perMese(x.fine) + (g > 100 ? '*' : ''), 'Trimestre chiuso il ' + perIt(x.fine) + (g > 100 ? ', di ' + Math.round(g / 7) + ' settimane' : ''), x]; }).slice(vista === 'q8' ? -8 : -4);
  const ult = cols.length ? cols[cols.length - 1][2].fine : '';
  if (p.ttm && (vista !== 'a' || p.ttm.fine > ult)) cols.push(['Ultimi 12 mesi', 'Somma degli ultimi 4 trimestri, al ' + perIt(p.ttm.fine), p.ttm, 1]);
  if (!cols.length) return '<p class="soft">Nessun trimestre disponibile.</p>';
  cols = cols.map(c => [c[0], c[1], perCol(c[2]), c[3]]).reverse();   // il più recente a sinistra, il passato verso destra
  const righe = PER_R.filter(([k]) => cols.some(c => ok(c[2][k])));
  if (righe.length < 2) return '<p class="soft">I 10-Q di questa azienda non hanno le voci che leggiamo.</p>';
  return `<table class="per-t"><thead><tr><th class="l">Milioni di dollari</th>${cols.map(c => `<th${c[3] ? ' class="per-ttm"' : ''} title="${E(c[1])}">${E(c[0])}</th>`).join('')}</tr></thead>
  <tbody>${righe.map(([k, n, pct]) => `<tr><td class="l">${n}</td>${cols.map(c => `<td${c[3] ? ' class="per-ttm"' : ''}>${pct ? pc(c[2][k], 1) : perN(c[2][k])}</td>`).join('')}</tr>`).join('')}</tbody></table>${cols.some(c => c[0].endsWith('*')) ? '<p class="soft sm">* Trimestre più lungo degli altri, come da calendario fiscale dell’azienda (passa sulla data per le settimane).</p>' : ''}`;
}
function perSez(r) {
  const p = r.per; if (!p || !(p.trimestri.length || p.ttm)) return '';
  const t = p.trimestri, ult = t.length ? t[t.length - 1].fine : p.ttm.fine;
  return `<section class="band" id="s-per"><div class="in">
  <h2>Gli ultimi <em>trimestri</em></h2><p class="soft">Dai 10-Q, con i numeri come depositati la prima volta. Ultimi 12 mesi: somma degli ultimi quattro trimestri (ultimo chiuso il ${perIt(ult)}); cassa, debito e patrimonio sono all’ultimo trimestre. Un trimestre che la SEC non ha ancora pubblicato resta vuoto.</p>
  <label class="per-sel">Mostra <select id="per-v" data-tk="${E(r.ticker)}"><option value="q4">Ultimi 4 trimestri</option><option value="q8">Ultimi 8 trimestri</option><option value="a">Ultimi 5 esercizi (10-K)</option></select></label>
  <div class="scroll" id="per-t">${perTab(r, 'q4')}</div></div></section>`;
}

function scheda(r) {
  const o = row(r), v = r.valutazione || {}, fuori = o.fuori, has = !!r.autopilota, okv = !fuori && ok(o.val) && o.val > 0;
  const head = fuori ? 'Fuori dal <em>perimetro</em> del metodo.' : !okv ? 'Nessuna valutazione <em>automatica</em>.' : o.pv < 1 ? `Quota il ${pc(1 - o.pv, 0)} <em>sotto</em> il suo valore.` : `Quota il ${pc(o.pv - 1, 0)} <em>sopra</em> il suo valore.`;
  const sub = fuori ? `${E(r.fuori_perimetro.join('; '))}. Il metodo non la valuta in automatico. <a class="mlink" href="#metodo/perimetro">Perché →</a>` : !okv ? `${E(v.motivo || 'Dati insufficienti')}.` : `Prezzo di oggi ${usd(o.prezzo)}, valore Autopilota ${usd(o.val)}: calcolato solo dai bilanci 10-K.`;
  const secs = [r.ce && ['soldi', 'Soldi'], r.per && (r.per.trimestri.length || r.per.ttm) && ['per', 'Trimestri'], ['rend', 'Rendimenti'], ['pen', 'Punteggio'], ['scen', 'Scenari'], has && ['val', 'Valutazione'], has && ['mod', 'Modello'], has && r.mc && ['mc', 'Monte Carlo'], ['segn', 'Segnali'], ['mot', 'Motore'], ['note', 'Note dai 10-K']].filter(Boolean);
  return `<section class="band sk-hero"><div class="in">
  <div class="crumbs"><a href="#mercato">Ponte</a> › ${E(r.ticker)}</div>
  <div class="sk-top"><div>
    <p class="kick">${E(r.ticker)} · ${E(r.settore)}</p>
    <div class="sk-name"><h1>${E(o.nm)}</h1><button class="star" data-w="${E(r.ticker)}" aria-pressed="${WL.includes(r.ticker)}" aria-label="Metti nella mia lista">★</button></div>
    <p class="soft" style="margin-top:8px">${r.anni} anni di bilanci 10-K${r.storia_10_anni ? '' : ' (storia sotto i 10 anni)'}</p>
    <p class="sk-head">${head}</p><p class="sk-sub">${sub}</p>
  </div><div class="sk-balw">${rapporto(r, o, okv)}</div></div>
  <div class="sk-dials">
    <div class="sk-d">${skRing(r.punteggio)}<div><b>${r.punteggio ?? '–'}/10</b><span>affidabilità · ${liv(r.punteggio)}</span></div></div>
    <div class="sk-d">${skSpark(r)}<div><b>${pc(r.roic10, 0)}</b><span>ROIC medio 10 anni</span></div></div>
    <div class="sk-d"><div><b>${usd(o.prezzo)}</b><span>prezzo di oggi</span></div></div>
    <div class="sk-d hot"><div><b>${usd(o.val)}</b><span>valore Autopilota</span></div></div>
    ${has ? `<div class="sk-d"><div><b>${usd(o.anc)}</b><span>valore Ancora, senza crescita</span></div></div>
    <div class="sk-d"><div style="flex:1"><b>${pc(o.irr)}</b><span>rendimento atteso · costo del capitale ${pc(o.wacc)}</span><i class="sk-irr"><u style="width:${skBar(o.irr)}%"></u><s style="left:${skBar(o.wacc)}%"></s></i></div></div>` : ''}
  </div>
  ${artDi(r.ticker).length ? `<div class="sk-read"><small>Da leggere su ${E(r.ticker)}</small>${artDi(r.ticker).map(a => `<a href="${artHref(a)}"><span>${E(a.cat)}${a.stato === 'pubblicato' ? '' : ' · in preparazione'}</span>${E(a.t)}</a>`).join('')}</div>` : ''}
</div></section>
<nav class="sk-nav" aria-label="Sezioni della scheda"><div class="in scroll"><div class="sec">${secs.map(s => `<a href="#${E(r.ticker.toLowerCase())}" data-go="${s[0]}">${s[1]}</a>`).join('')}</div></div></nav>
${flussi(r)}
${perSez(r)}
<section class="band" id="s-rend"><div class="in">
  <h2>Quanto rende il capitale <em>investito</em></h2><p class="soft">Milioni di dollari, con R&amp;S e marketing trattati come investimento. Passa sul grafico per leggere ogni anno; i punti segnano le anomalie non spiegate. <a class="mlink" href="#metodo/rd">Perché la R&amp;S è un investimento →</a> <a class="mlink" href="#metodo/fossato">ROIC alto e vantaggio durevole →</a></p>
  <div class="lw"><div class="lwh"><div class="leg"><span><i class="l1"></i>NOPAT</span><span><i class="l2"></i>Capitale investito</span></div>
  <div class="calls"><div class="c1"><small>ROIC medio 10 anni</small><b>${pc(r.roic10, 0)}</b></div><div class="c2"><small>NOPAT ${r.serie[0]?.anno ?? ''}</small><b>${nf(r.serie[0]?.nopat)}</b></div></div></div>
  <svg class="chart" id="roicc" role="img" aria-label="NOPAT e capitale investito per anno"></svg>
  <div class="sk-rb"><small>ROIC anno per anno</small><svg id="roicb" role="img" aria-label="ROIC per anno"></svg></div></div>
  <details class="sk-more"><summary>Tabella anno per anno (milioni di dollari)</summary><div class="scroll"><table>
  <thead><tr><th>Anno</th><th>NOPAT</th><th>Capitale investito</th><th>Reinvestimento</th><th>ROIC</th><th>Anomalia</th></tr></thead>
  <tbody>${r.serie.map(s => `<tr style="cursor:default"><td>${s.anno}</td><td>${nf(s.nopat)}</td><td>${nf(s.capitale)}</td><td>${nf(s.reinvestimento)}</td><td>${pc(s.roic)}</td><td>${s.anomalia ? '<span class="under">sì</span>' : ''}</td></tr>`).join('')}</tbody></table></div></details>
</div></section>
<section class="band sea" id="s-pen"><div class="in sk-pen">
  <div class="sk-penl">${skRing(r.punteggio, 120)}<div><h2>Perché il punteggio è ${r.punteggio ?? '–'}/10</h2><p class="soft">Lettura ${liv(r.punteggio)}. Ogni penalità toglie affidabilità alla lettura dei bilanci; gli avvisi dicono dove guardare con attenzione. <a class="mlink" href="#metodo/punteggio">Come si calcola il punteggio →</a></p></div></div>
  <ul class="sk-check">${r.penalita.length ? r.penalita.map(x => `<li class="no">${E(x)}</li>`).join('') : '<li class="si">Nessuna penalità.</li>'}${(r.avvisi || []).map(x => `<li class="info">${E(x)}</li>`).join('')}</ul>
</div></section>
<section class="band" id="s-scen"><div class="in">
  <h2>Cinque modi di leggere lo stesso <em>bilancio</em></h2><p class="soft">ROIC medio a 10 anni secondo la variante contabile. Evidenziata quella usata nella scheda. <a class="mlink" href="#metodo/rd">Le varianti contabili →</a></p>
  ${scenari(r)}
</div></section>
${has ? valut(r) + modello(r) : ''}${has && r.mc ? mcSez(r) : ''}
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
  <h2>Tre valutazioni <em>automatiche</em></h2><p class="soft">Tre modi indipendenti di dare un prezzo all’azienda, tutti dagli stessi bilanci.</p><p class="mlinks">Come le calcoliamo: <a class="mlink" href="#metodo/storico">Autopilota, partire dallo storico →</a><a class="mlink" href="#metodo/epv">Ancora, senza crescita →</a><a class="mlink" href="#metodo/owner">Rendimento atteso →</a><a class="mlink" href="#metodo/costo">Costo del capitale →</a></p>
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
/* ---------- MONTE CARLO (diecimila rotte) ----------
   Stessa logica del Monte Carlo del foglio Master Console, senza stime degli analisti: il centro di ogni ipotesi e' il modello a 10 anni
   della scheda (r.ginzu), l'incertezza viene dalla storia dei 10-K (r.mc, binnacle/montecarlo.py). Ogni prova estrae le ipotesi e rifa' il modello. */
const MC_N = 10000;
const mcRng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function mcSim(r, seed) {
  const a0 = r.ginzu, p = r.mc, R = mcRng(seed), z = () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); };
  const tr = (m, s, lo, hi, zz) => { let x = m + s * zz; for (let k = 0; k < 8 && (x < lo || x > hi); k++) x = m + s * z(); return Math.min(hi, Math.max(lo, x)); };
  const gC = a0.g2_5, mC = a0.margine_target, sC = a0.s2c_1_5, cC = a0.wacc, rfC = a0.riskfree, clC = a0.wacc_term, rho = p.rho || 0;
  const out = [], X = { g: [], m: [], stc: [], c: [], rf: [], rt: [] };
  for (let i = 0; i < MC_N; i++) {
    const z1 = z(), z2 = rho * z1 + Math.sqrt(1 - rho * rho) * z();
    const g = tr(gC, p.g.s, -0.1, 0.5, z1), m = tr(mC, p.m.s, -0.1, 0.7, z2), s2c = tr(sC, p.stc.s, 0.1, Math.max(6, sC * 3), z());
    const rf = tr(rfC, p.rf.s, 0.005, 0.08, z()), c = tr(cC, p.c.s, 0.04, 0.2, z()) + (rf - rfC), cl = tr(clC, p.cl.s, 0.04, 0.15, z()) + (rf - rfC), v = tr(p.rt.m, p.rt.s, 0, 0.04, z());
    if (cl - rf < 0.005) continue;
    const a = { ...a0, g1: a0.g1 + (g - gC), g2_5: g, margine1: a0.margine1 + (m - mC), margine_target: m, s2c_1_5: s2c, s2c_6_10: s2c, riskfree: rf, wacc: c, wacc_term: cl, roic_term: cl + v };
    const o = gzRun(a); if (!o) continue;
    out.push(o.vps); X.g.push(g); X.m.push(m); X.stc.push(s2c); X.c.push(c); X.rf.push(rf); X.rt.push(v);
  }
  return { v: out, X };
}
const mcPct = (s, q) => s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
const mcCorr = (a, b) => { const n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let c = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; c += x * y; sa += x * x; sb += y * y; } return sa && sb ? c / Math.sqrt(sa * sb) : 0; };
function mcDraw(r, seed) {
  const S = mcSim(r, seed), v = S.v, s = [...v].sort((x, y) => x - y), pr = r.prezzo, box = $('mc-out'); if (!box) return;
  if (s.length < 500) { box.innerHTML = '<p class="soft">Troppe prove senza un valore: il modello non regge le ipotesi di questa azienda.</p>'; return; }
  const p5 = mcPct(s, .05), p10 = mcPct(s, .1), p50 = mcPct(s, .5), p90 = mcPct(s, .9), p95 = mcPct(s, .95);
  const lo = Math.min(p5 * (p5 < 0 ? 1.05 : .9), ok(pr) ? pr * .9 : p5), hi = Math.max(p95 * 1.05, ok(pr) ? pr * 1.08 : p95), stretto = box.clientWidth < 560, NB = stretto ? 28 : 44, bw = (hi - lo) / NB, h = new Array(NB).fill(0);
  s.forEach(x => { if (x >= lo && x < hi) h[Math.floor((x - lo) / bw)]++; });
  const sopra = ok(pr) ? s.filter(x => x > pr).length / s.length : null, mx = Math.max(...h), W = stretto ? 400 : 820, H = stretto ? 250 : 230, X0 = 8, Y0 = stretto ? 214 : 196, cw = (W - 16) / NB, xs = x => X0 + (x - lo) / (hi - lo) * (W - 16);
  const bars = h.map((c, i) => { const x0 = lo + i * bw, bh = c / mx * (Y0 - 40); return `<rect x="${(X0 + i * cw + .6).toFixed(1)}" y="${(Y0 - bh).toFixed(1)}" width="${(cw - 1.2).toFixed(1)}" height="${bh.toFixed(1)}" class="${ok(pr) && x0 + bw / 2 > pr ? 'mc-su' : 'mc-giu'}"/>`; }).join('');
  const lin = (x, cl, t, dy) => `<line x1="${xs(x).toFixed(1)}" x2="${xs(x).toFixed(1)}" y1="14" y2="${Y0}" class="${cl}"/><text x="${Math.min(W - 6, Math.max(6, xs(x))).toFixed(1)}" y="${dy}" text-anchor="${xs(x) > W - 90 ? 'end' : xs(x) < 90 ? 'start' : 'middle'}" class="${cl}-t">${t}</text>`;
  const ax = [lo, (lo + hi) / 2, hi].map(x => `<text x="${xs(x).toFixed(1)}" y="${Y0 + 18}" text-anchor="${x === lo ? 'start' : x === hi ? 'end' : 'middle'}" class="mc-ax">${usd(x)}</text>`).join('');
  const nomi = { g: 'Crescita dei ricavi', m: 'Margine operativo', stc: 'Ricavi per dollaro investito', c: 'Costo del capitale', rf: 'Tasso privo di rischio', rt: 'Vantaggio del ROIC dopo l\u2019anno 10' };
  const sens = Object.keys(nomi).map(k => [k, mcCorr(S.X[k], v)]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])), smx = Math.max(...sens.map(x => Math.abs(x[1])), .01);
  box.innerHTML = `<div class="mc-top"><div class="mc-big"><b>${ok(sopra) ? pc(sopra, 0) : 'n.d.'}</b><span>delle ${perN(s.length)} prove dà un valore <em>sopra</em> il prezzo di oggi (${usd(pr)})</span></div>
  <dl class="mc-dl"><div><dt>Caso prudente</dt><dd>${usd(p10)}</dd><small>9 prove su 10 sopra</small></div><div><dt>Valore centrale</dt><dd>${usd(p50)}</dd><small>metà sopra, metà sotto</small></div><div><dt>Caso favorevole</dt><dd>${usd(p90)}</dd><small>1 prova su 10 sopra</small></div></dl></div>
  <svg class="mc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Distribuzione del valore per azione in ${s.length} prove: centrale ${usd(p50)}, prezzo ${usd(pr)}">${bars}${lin(p50, 'mc-med', 'centrale ' + usd(p50), 11)}${ok(pr) ? lin(pr, 'mc-pr', 'prezzo ' + usd(pr), Math.abs(xs(pr) - xs(p50)) < (stretto ? 150 : 120) ? 27 : 11) : ''}${ax}</svg>
  <p class="soft sm mc-leg"><i class="mc-su"></i>valore sopra il prezzo <i class="mc-giu"></i>sotto il prezzo</p>
  <h3 class="mc-h">Cosa sposta di più il valore</h3><div class="mc-sens">${sens.map(([k, c]) => `<div><span>${nomi[k]}</span><div class="t"><i class="${c < 0 ? 'neg' : ''}" style="width:${(Math.abs(c) / smx * 100).toFixed(0)}%"></i></div><small>${c < 0 ? 'più alto, valore più basso' : 'più alto, valore più alto'}</small></div>`).join('')}</div>`;
}
function mcSez(r) {
  const a = r.ginzu, p = r.mc, P = (x, d = 1) => pc(x, d);
  const ip = [['Crescita dei ricavi, anni 1-5', P(a.g2_5), '± ' + P(p.g.s), `dai tassi a 5 anni mobili dei ricavi (${p.g.n} finestre)`],
    ['Margine operativo obiettivo', P(a.margine_target), '± ' + P(p.m.s), 'dalle medie a 5 anni mobili, con R&S e marketing come investimento'],
    ['Ricavi per dollaro investito', nf(a.s2c_1_5, 2), '± ' + nf(p.stc.s, 2), 'dalla storia annuale di ricavi e capitale investito'],
    ['Costo del capitale', P(a.wacc), '± ' + P(p.c.s), 'errore su beta e premio per il rischio (Damodaran)'],
    ['Tasso privo di rischio', P(a.riskfree), '± ' + P(p.rf.s), 'variazioni a 5 anni del Treasury a 10 anni; sposta anche il costo del capitale'],
    ['ROIC dopo l\u2019anno 10', P(a.wacc_term + p.rt.m), '± ' + P(p.rt.s), `costo del capitale di lungo periodo + ${P(p.rt.m)}: qualità storica del ROIC ${nf(p.rt.qualita * 100)} su 100`]];
  return `<section class="band" id="s-mc"><div class="in">
  <h2>Diecimila <em>rotte</em></h2><p class="soft">Il Monte Carlo: lo stesso modello a 10 anni, rifatto ${perN(MC_N)} volte con ipotesi estratte a caso. Il centro di ogni ipotesi è quello del modello; quanto può variare lo dice la storia dei 10-K dell’azienda. Niente stime degli analisti. Crescita e margine si muovono insieme come hanno fatto nella storia (correlazione ${nf(p.rho, 2)}). <a class="mlink" href="#metodo/montecarlo">Come funziona →</a></p>
  <div id="mc-out" class="mc-out"><p class="soft">Calcolo in corso…</p></div>
  <p><button type="button" class="btn ghost" id="mc-again">Altre ${perN(MC_N)} prove</button></p>
  <details class="sk-more"><summary>Le ipotesi e da dove viene l’incertezza</summary><div class="scroll"><table class="mc-ip"><thead><tr><th class="l">Ipotesi</th><th>Centro</th><th>Variazione tipica</th><th class="l">Da dove viene</th></tr></thead><tbody>${ip.map(x => `<tr><td class="l">${x[0]}</td><td>${x[1]}</td><td>${x[2]}</td><td class="l soft">${E(x[3])}</td></tr>`).join('')}</tbody></table></div><p class="soft sm">Variazione tipica: una deviazione standard. Circa 2 prove su 3 cadono entro questo intervallo. Le misure sulla storia sono robuste: un anno letto male non le sposta.</p></details>
</div></section>`;
}

function modello(r) {
  return `<section class="band" id="s-mod"><div class="in sk-mod">
  <div><h2>Decidi tu la <em>rotta</em></h2><p>Il modello a 10 anni di Damodaran (Ginzu), con le ipotesi che partono dalla storia di ${E(r.ticker)}. Sposta un cursore e il valore si aggiorna. <a class="mlink" href="#metodo/ginzu">Come funziona il modello →</a></p>
    <div class="sk-res"><small>Valore per azione con le tue ipotesi</small><b id="gzv"></b><p id="gzs"></p><button class="btn" id="gzr">Torna alle ipotesi dalla storia</button></div></div>
  <div class="sk-sl">${GZF.map(f => `<div class="q"><label for="gz-${f[0]}">${f[1]}<output id="go-${f[0]}"></output></label><input id="gz-${f[0]}" type="range" min="${f[3]}" max="${f[4]}" step="${f[5]}"></div>`).join('')}</div>
</div>
<div class="in"><h3 style="margin-top:44px">E se sbagli un po’?</h3><p class="soft sm">Righe: crescita dei ricavi negli anni 1-5. Colonne: margine obiettivo. Al centro, con il bordo, le tue ipotesi. <a class="mlink" href="#metodo/margine">Perché serve un margine di sicurezza →</a> Verde: il valore supera il prezzo di oggi; rosso: il prezzo è più alto.</p><div class="sk-grid" id="gzg"></div></div></section>`;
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
    const f = n => { const p = SK_STILL ? 1 : Math.min(1, (n - t0) / 450); const gv = $('gzv'); if (!gv) return; gzShown = s0 + (out.vps - s0) * (1 - (1 - p) ** 3); gv.textContent = usd(gzShown); if (p < 1) gzTw = requestAnimationFrame(f); }; gzTw = requestAnimationFrame(f);
    const pv = r.prezzo / out.vps;
    $('gzs').textContent = `Il prezzo di ${usd(r.prezzo)} è ${out.vps > 0 ? (pv < 1 ? pc(1 - pv, 0) + ' sotto' : pc(pv - 1, 0) + ' sopra') : 'sopra'} questo valore. Valore operativo ${nf(out.op)} mln, di cui ${pc(out.pvtv / out.op, 0)} dopo l'anno 10.`;
  }
  const G = [4, 2, 0, -2, -4], M = [-10, -5, 0, 5, 10], ff = x => (x * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + '%';
  let h = '<div class="sh"><span>margine →</span><span>crescita ↓</span></div>' + M.map(m => `<div class="sh">${ff(a.margine_target + m / 100)}</div>`).join('');
  G.forEach(g => { const gg = a.g2_5 + g / 100; h += `<div class="sh">${ff(gg)}</div>` + M.map(m => { const o2 = gzRun(Object.assign({}, a, { g1: a.g1 + g / 100, g2_5: gg, margine_target: a.margine_target + m / 100 })), k = o2 && o2.vps > 0 ? o2.vps / r.prezzo : 0; return `<div class="c ${k >= 1.25 ? 'g2' : k >= 1 ? 'g1' : k >= .8 || !o2 ? '' : 'b'}${!g && !m ? ' me' : ''}">${o2 && o2.vps > 0 ? '$' + Math.round(o2.vps).toLocaleString('it-IT', { useGrouping: 'always' }) : 'n.d.'}</div>`; }).join(''); });
  $('gzg').innerHTML = h;
}

function heat(r) {
  const yrs = [...r.anni_lista], n = yrs.length;   // il più recente a sinistra
  const rows = (r.segnali || []).map(s => [s.nome, [...s.v]]);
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
  const cz = r.controlli;
  if (cz) h += cz.falliti.length ? `<h3>Controlli sui dati: ${cz.falliti.length} da verificare</h3><ul class="sk-check">${cz.falliti.map(c => `<li class="no"><b>${c.anno}</b> · ${E(c.testo)}</li>`).join('')}</ul>`
    : `<p class="sk-ctl">✓ Controlli sui dati superati negli ultimi ${cz.anni} anni: il bilancio quadra, l’utile netto è lo stesso in conto economico e rendiconto, nessun anno staccato dai vicini.</p>`;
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
    let o = `<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B6448" stop-opacity=".28"/><stop offset="1" stop-color="#3B6448" stop-opacity="0"/></linearGradient><clipPath id="rcl"><rect width="${(W * prog).toFixed(1)}" height="${H}"/></clipPath></defs>`;
    if (mn < 0) o += `<line x1="${L}" x2="${W - Rm}" y1="${Y(0)}" y2="${Y(0)}" stroke="#ffffff40"/>`;
    s.forEach((x, i) => { o += `<line x1="${X(i)}" x2="${X(i)}" y1="${Tm}" y2="${H - B}" stroke="#0000000f"/>`; if (W > 520 || i % 2 === (n - 1) % 2) o += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" style="fill:#6b675e">${x.anno}</text>`; });
    const pn = path('nopat'), base = Y(Math.max(mn, 0));
    o += '<g clip-path="url(#rcl)">';
    if (pn) o += `<path d="${pn}L${X(n - 1)} ${base}L${X(0)} ${base}Z" fill="url(#ga)"/>`;
    o += `<path d="${path('capitale')}" fill="none" stroke="#B4533F" stroke-width="2" stroke-dasharray="7 5"/><path d="${pn}" fill="none" stroke="#3B6448" stroke-width="3" stroke-linejoin="round"/>`;
    s.forEach((x, i) => { if (x.anomalia && ok(x.nopat)) o += `<circle cx="${X(i)}" cy="${Y(x.nopat)}" r="5.5" fill="#EFEAE0" stroke="#B4533F" stroke-width="2.5"><title>${x.anno}: anomalia non spiegata</title></circle>`; });
    o += '</g>';
    if (hov >= 0) {
      const x = s[hov], hx = X(hov), bw = 170, bx = hx + bw + 16 > W ? hx - bw - 12 : hx + 12, rows = [['NOPAT', nf(x.nopat), '#3B6448'], ['Capitale', nf(x.capitale), '#B4533F'], ['ROIC', pc(x.roic), '#E9ECE6']];
      o += `<line x1="${hx}" x2="${hx}" y1="${Tm}" y2="${H - B}" stroke="#ffffff66" stroke-dasharray="3 4"/>`;
      if (ok(x.nopat)) o += `<circle cx="${hx}" cy="${Y(x.nopat)}" r="5" fill="#3B6448"/>`; if (ok(x.capitale)) o += `<circle cx="${hx}" cy="${Y(x.capitale)}" r="5" fill="#B4533F"/>`;
      o += `<g transform="translate(${bx.toFixed(1)} ${Tm})"><rect width="${bw}" height="${x.anomalia ? 104 : 86}" rx="10" fill="#1d2220" stroke="#ffffff22"/><text x="12" y="20" style="fill:#E9ECE6;font-weight:600;font-size:13px">${x.anno}</text>${rows.map((q, k) => `<text x="12" y="${40 + k * 18}" style="fill:${q[2]};font-size:12px">${q[0]}</text><text x="${bw - 12}" y="${40 + k * 18}" text-anchor="end" style="fill:#E9ECE6;font-size:12px">${q[1]}</text>`).join('')}${x.anomalia ? `<text x="12" y="94" style="fill:#e9b36a;font-size:12px">anomalia non spiegata</text>` : ''}</g>`;
    }
    svg.innerHTML = o;
    if (sb) {
      const g2 = geo(sb), rs = s.map(x => ok(x.roic) ? Math.min(x.roic, 3) : null), vv = rs.filter(ok), mxb = Math.max(...vv, .01), mnb = Math.min(0, ...vv), Hb = g2.H, T2 = 18, B2 = 4;
      const Yb = v => T2 + (mxb - v) / (mxb - mnb) * (Hb - T2 - B2), bw2 = Math.max(6, (g2.W - L - Rm) / Math.max(1, n - 1) * .42);
      let b = `<line x1="${L - bw2 / 2}" x2="${g2.W - Rm + bw2 / 2}" y1="${Yb(0)}" y2="${Yb(0)}" stroke="#00000030"/>`;
      rs.forEach((v, i) => { if (!ok(v)) return; const y0 = Yb(0), y1 = Yb(v * prog), top = Math.min(y0, y1); b += `<rect x="${(g2.X(i) - bw2 / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw2.toFixed(1)}" height="${Math.max(1, Math.abs(y1 - y0)).toFixed(1)}" rx="3" fill="${v < 0 ? '#7a4b45' : '#C9765F'}" fill-opacity="${hov < 0 || hov === i ? .9 : .35}"/>`; if (g2.W > 520 || hov === i) b += `<text x="${g2.X(i)}" y="${(Math.min(top, y0) - 5).toFixed(1)}" text-anchor="middle" style="fill:#4a4f4c;font-size:11px">${pc(s[i].roic, 0)}</text>`; });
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
  if (r.autopilota && r.mc && $('mc-out')) {
    let sd = [...r.ticker].reduce((x, c) => x * 31 + c.charCodeAt(0), 7) | 0;
    setTimeout(() => mcDraw(r, sd), 30);
    $('mc-again').addEventListener('click', () => { sd = (sd * 1103515245 + 12345) | 0; $('mc-out').style.opacity = .5; setTimeout(() => { mcDraw(r, sd); $('mc-out').style.opacity = 1; }, 20); });
  }
}

/* ---------- VEDETTA: portafogli dei grandi (13F), conti del trimestre (10-Q), comunicati (8-K) ----------
   Dati da data/vedetta.json (binnacle/vedetta.py, ogni notte) e dalle schede (r.per). Solo documenti depositati alla SEC. */
const VE_CAMBIO = { nuova: ['Nuova', 've-n'], aumentata: ['Aumentata', 've-up'], ridotta: ['Ridotta', 've-dn'], invariata: ['', ''] };
const VE_GRUPPI = [['tutti', 'Tutti'], ['ris', 'Risultati', ['2.02']], ['dir', 'Dirigenti e consiglio', ['5.02', '5.07']], ['acc', 'Accordi e acquisizioni', ['1.01', '1.02', '2.01', '2.03']], ['com', 'Comunicazioni al mercato', ['7.01', '8.01']]];
const veNome = s => s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(\-&/.])([a-z])/g, (m, p, c) => p + c.toUpperCase()).replace(/\b(Inc|Corp|Co|Llc|Plc)\b\.?/g, m => m) : (s || '');
const veIt = s => s ? s.split('-').reverse().join('/') : '';
const veMld = x => ok(x) ? (x >= 1000 ? '$' + nf(x / 1000, x >= 10000 ? 0 : 1) + ' mld' : '$' + perN(x) + ' mln') : 'n.d.';
let veSel = 0, veFil = 'tutti';

function veTrim() {
  // ultimo trimestre di ogni azienda del sito: ricavi, crescita sullo stesso trimestre dell'anno prima, margine operativo
  const dep = (D.ve && D.ve.depositi) || {};
  return Object.values(R).filter(r => r.per && r.per.trimestri && r.per.trimestri.length).map(r => {
    const t = r.per.trimestri, q = t[t.length - 1], gg = s => new Date(s + 'T00:00:00');
    const p = t.find(x => Math.abs((gg(q.fine) - gg(x.fine)) / 864e5 - 364) <= 20);
    return { tk: r.ticker, nome: r.nome, fine: q.fine, rev: q.rev, g: ok(q.rev) && p && ok(p.rev) && p.rev > 0 ? q.rev / p.rev - 1 : null, mo: ok(q.rev) && ok(q.oi) && q.rev ? q.oi / q.rev : null, dep: dep[r.ticker] };
  }).filter(x => ok(x.rev)).sort((a, b) => ((b.dep && b.dep.data) || b.fine).localeCompare((a.dep && a.dep.data) || a.fine));
}

function vePort() {
  const pf = (D.ve && D.ve.portafogli) || []; if (!pf.length) return '<p class="soft">I portafogli non sono ancora stati scaricati.</p>';
  const p = pf[Math.min(veSel, pf.length - 1)], top = p.posizioni.filter(x => !x.opz).slice(0, 12), mx = Math.max(...top.map(x => x.peso), .01);
  return `<div class="ve-pc"><div class="ve-ph"><div><small>${E(p.fondo)}</small><h3>${E(p.investitore)}</h3></div>
    <dl><div><dt>Portafoglio dichiarato</dt><dd>${veMld(p.totale)}</dd></div><div><dt>Posizioni</dt><dd>${p.n_posizioni}</dd></div><div><dt>Trimestre</dt><dd>${veIt(p.trimestre)}</dd></div></dl></div>
    <div class="ve-bars">${top.map(x => { const c = VE_CAMBIO[x.cambio] || ['', '']; const nm = x.tk ? `<a href="#${E(x.tk.toLowerCase())}">${E(x.nome)}</a>` : E(x.nome);
      return `<div class="ve-r"><span class="ve-nm">${nm}${c[0] ? ` <em class="ve-b ${c[1]}">${c[0]}${x.cambio !== 'nuova' && ok(x.var_azioni) ? ' ' + (x.var_azioni > 0 ? '+' : '') + pc(x.var_azioni, 0) : ''}</em>` : ''}</span><div class="t"><i style="width:${(x.peso / mx * 100).toFixed(1)}%"></i></div><span class="ve-pv">${pc(x.peso, 1)}</span></div>`; }).join('')}</div>
    ${p.uscite.length ? `<p class="ve-usc"><b>Vendute del tutto:</b> ${p.uscite.map(x => E(x.nome)).join(' · ')}</p>` : ''}
    <p class="soft sm">Dal modulo 13F depositato alla SEC il ${veIt(p.depositato)}: posizioni in azioni USA al ${veIt(p.trimestre)}, cioè fino a 45 giorni prima. Variazioni sul trimestre precedente, in numero di azioni. Il nome sottolineato porta alla nostra scheda. <a class="mlink" href="https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${E(p.cik)}&type=13F-HR" target="_blank" rel="noopener">Il modulo sulla SEC →</a></p></div>`;
}

function veNews() {
  const g = VE_GRUPPI.find(x => x[0] === veFil), n = ((D.ve && D.ve.notizie) || []).filter(x => !g[2] || x.voci.some(v => g[2].includes(v)));
  if (!n.length) return '<p class="soft">Nessun comunicato di questo tipo negli ultimi 45 giorni.</p>';
  return `<ol class="ve-nl">${n.slice(0, 40).map(x => `<li><time>${veIt(x.data)}</time><a class="ve-tk" href="#${E(x.tk.toLowerCase())}">${E(x.tk)}</a><span class="ve-tt">${x.titoli.length ? x.titoli.map(t => `<em>${E(t)}</em>`).join('') : '<em>Comunicato</em>'}</span><a class="ve-go" href="${E(x.url)}" target="_blank" rel="noopener">Leggi sulla SEC →</a></li>`).join('')}</ol>`;
}

function vedetta() {
  const ve = D.ve || {}, pf = ve.portafogli || [], tr = veTrim(), nostre = {};
  pf.forEach(p => p.posizioni.forEach(x => { if (x.tk && !x.opz) (nostre[x.tk] ||= []).push(p.investitore); }));
  const pref = Object.entries(nostre).sort((a, b) => b[1].length - a[1].length).slice(0, 8);
  return `<section class="band ve-hero"><div class="in">
  <div class="crumbs"><a href="#mercato">Ponte</a> › Vedetta</div>
  <h1>La <em>vedetta</em></h1>
  <p class="lead">Dalla coffa si vede prima. Da qui guardiamo tre cose, solo dai documenti depositati alla SEC: cosa comprano i grandi investitori, i conti dell’ultimo trimestre, i comunicati delle aziende.</p>
  <nav class="ve-jump"><a href="#ve-port" data-ve="ve-port">Portafogli dei grandi</a><a href="#ve-trim" data-ve="ve-trim">Conti del trimestre</a><a href="#ve-news" data-ve="ve-news">Comunicati</a></nav>
  <p class="soft sm">Aggiornata il ${veIt(ve.aggiornato)}.</p></div></section>
<section class="band" id="ve-port"><div class="in">
  <h2>Cosa comprano i <em>grandi</em></h2><p class="soft">Gestori che investono sul valore, con il loro ultimo modulo 13F. Scegli un nome.</p>
  <div class="ve-chips" role="tablist">${pf.map((p, i) => `<button type="button" role="tab" data-vi="${i}" aria-selected="${i === veSel}">${E(p.investitore)}</button>`).join('')}</div>
  <div id="ve-pc">${vePort()}</div>
  ${pref.length ? `<h3 class="ve-h3">Le nostre aziende nei loro portafogli</h3><div class="ve-in">${pref.map(([tk, chi]) => `<a href="#${E(tk.toLowerCase())}"><b>${E(tk)}</b><span>${chi.length} su ${pf.length}</span><small>${E(chi.join(', '))}</small></a>`).join('')}</div>` : ''}
</div></section>
<section class="band sea" id="ve-trim"><div class="in">
  <h2>I conti del <em>trimestre</em></h2><p class="soft">L’ultimo trimestre di ogni azienda, dai 10-Q come depositati. Crescita: sullo stesso trimestre dell’anno prima. In alto chi ha depositato da poco.</p>
  ${tr.length ? '' : '<p class="soft">I trimestri arrivano con il prossimo aggiornamento notturno dei dati.</p>'}
  <div class="scroll"${tr.length ? '' : ' hidden'}><table class="ve-tt-t"><thead><tr><th class="l">Azienda</th><th>Trimestre chiuso</th><th>Ricavi</th><th>Crescita</th><th>Margine operativo</th><th class="l">Documento</th></tr></thead>
  <tbody>${tr.slice(0, 30).map(x => `<tr><td class="l"><a href="#${E(x.tk.toLowerCase())}"><b>${E(x.tk)}</b></a> <span class="soft">${E(veNome(x.nome))}</span></td><td>${veIt(x.fine)}${x.dep && x.dep.periodo > x.fine ? '*' : ''}</td><td>${veMld(x.rev)}</td><td class="${ok(x.g) ? (x.g >= 0 ? 've-pos' : 've-neg') : ''}">${ok(x.g) ? (x.g > 0 ? '+' : '') + pc(x.g, 1) : 'n.d.'}</td><td>${ok(x.mo) ? pc(x.mo, 1) : 'n.d.'}</td><td class="l">${x.dep ? `<a href="${E(x.dep.url)}" target="_blank" rel="noopener">${E(x.dep.form)} del ${veIt(x.dep.data)}</a>` : ''}</td></tr>`).join('')}</tbody></table></div>
  ${tr.slice(0, 30).some(x => x.dep && x.dep.periodo > x.fine) ? '<p class="soft sm">* L’azienda ha già depositato un trimestre più recente, ma la SEC non lo ha ancora caricato nei suoi dati strutturati: lo mostriamo appena arriva.</p>' : ''}
</div></section>
<section class="band" id="ve-news"><div class="in">
  <h2>Comunicati alla <em>SEC</em></h2><p class="soft">I moduli 8-K delle nostre aziende negli ultimi 45 giorni: quello che l’azienda deve dire subito al mercato. Il tipo viene dalle voci del modulo.</p>
  <div class="ve-chips ve-f">${VE_GRUPPI.map(g => `<button type="button" data-vf="${g[0]}" aria-pressed="${g[0] === veFil}">${g[1]}</button>`).join('')}</div>
  <div id="ve-nl">${veNews()}</div>
</div></section>`;
}

function vedettaInit() {
  document.querySelectorAll('[data-vi]').forEach(b => b.addEventListener('click', () => { veSel = +b.dataset.vi; document.querySelectorAll('[data-vi]').forEach(x => x.setAttribute('aria-selected', x === b)); $('ve-pc').innerHTML = vePort(); }));
  document.querySelectorAll('[data-vf]').forEach(b => b.addEventListener('click', () => { veFil = b.dataset.vf; document.querySelectorAll('[data-vf]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('ve-nl').innerHTML = veNews(); }));
  document.querySelectorAll('[data-ve]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); $(a.dataset.ve).scrollIntoView({ behavior: 'smooth' }); }));
}

/* ---------- BLOG (anteprima): gli articoli della Biblioteca dell'Archivio (binnacle/blog.py -> data/blog.json) ----------
   Qui solo la vetrina, come le Notizie: un articolo in prima pagina e i titoli per argomento. Il blog vero sta altrove (BLOG_URL). */
const BLOG_URL = '';   // indirizzo del blog completo: quando c'è, il pulsante in fondo porta lì
const BL_MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const blData = s => !s ? '' : s.length === 4 ? s : BL_MESI[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4);
const BL_ST = { 'Intelligenza artificiale e mercati': ['#3E6B5A', 'chip', 'AI e mercati'], 'Intelligenza artificiale ed economia': ['#5C6964', 'rete', 'AI ed economia'], 'Debito, inflazione e tassi': ['#A9772F', 'tassi', 'Debito e inflazione'], "Strategie d'investimento": ['#B4533F', 'libro', 'Strategie'], Geopolitica: ['#2F4A5E', 'nave', 'Geopolitica'] };
const blLink = v => (v.link[0] || {}).url;
function blogPagina() {
  const V = (D.bl && D.bl.voci) || []; if (!V.length) return '<section class="band"><div class="in"><p class="soft">Il blog non è ancora stato caricato.</p></div></section>';
  const lead = V.find(blLink) || V[0], args = [...new Set(V.map(v => v.argomento).filter(Boolean))], st = a => BL_ST[a] || ['#5C6964', 'rete', a];
  const aut = l => [...new Set(l.map(v => v.autore.split(' · ')[0].split(' ').slice(-1)[0]))];
  const tit = v => blLink(v) ? `<a href="${E(blLink(v))}" target="_blank" rel="noopener">${E(v.titolo)}</a>` : E(v.titolo);
  return `<section class="band mk-hero"><div class="in">
  <p class="kick">Blog</p><h1>Dal <em>blog</em></h1>
  <p class="lead">Le letture che riportiamo in italiano: ${V.length} articoli di ${aut(V).length} autori, da Damodaran a Howard Marks. Qui un assaggio; il blog completo è a parte.</p>
</div></section>
<section class="band mk-sec"><div class="in mk-grid">
  <article class="hb-front" style="--cc:${st(lead.argomento)[0]}">${IL.svg(st(lead.argomento)[1])}<span class="hb-fv">Novità</span>
    <p class="hb-fk"><span>${E(st(lead.argomento)[2])}</span>${E(lead.autore)} · ${E(blData(lead.data))}</p>
    <h2>${tit(lead)}</h2><p class="hb-fb">${E(lead.descrizione)}</p>
    ${blLink(lead) ? `<a class="btn dark hb-fbtn" href="${E(blLink(lead))}" target="_blank" rel="noopener">Leggi l’originale →</a>` : ''}</article>
  ${args.map(a => { const l = V.filter(v => v.argomento === a && v !== lead), s_ = st(a); if (!l.length) return ''; return `<article class="mk-t hb-cat" style="--cc:${s_[0]}"><div class="hb-ch">${IL.svg(s_[1])}<p class="hb-cn">${E(s_[2])}</p><span class="hb-cc">${l.length} ${l.length === 1 ? 'articolo' : 'articoli'}</span></div><h3>${E(aut(l).join(', '))}</h3>
    <ul class="hb-tit">${l.slice(0, 3).map(v => `<li>${tit(v)}<small>${E(blData(v.data))}</small></li>`).join('')}</ul></article>`; }).join('')}
  <article class="mk-t mk-occ bl-end"><p class="mk-k">Il blog completo</p><h2><strong>${V.length}</strong> articoli, interi e in italiano</h2><p class="mk-n">Qui trovi solo i titoli. Gli articoli completi, con grafici e traduzioni, sono nel blog.</p>${BLOG_URL ? `<a class="btn mk-b" href="${E(BLOG_URL)}" target="_blank" rel="noopener">Vai al blog →</a>` : '<span class="btn mk-b" aria-disabled="true">In arrivo</span>'}</article>
</div></section>`;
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
  return crumbs('metodo', 'Metodo', 'Tutto il metodo') + `<section class="band"><div class="in hero">
  <div><p class="kick">Il metodo</p><h1>Solo dati ufficiali, <em>nessuna stima</em></h1><p class="lead">Binnacle ricostruisce quanto capitale usa un’azienda e quanto rende, anno per anno. Dove un dato non si può decidere, il campo resta vuoto e viene segnalato.</p></div>
  <div><h3>Affidabilità da 0 a 10</h3><div class="scale"><div class="s-bad" style="flex:4">0–3 non considerabile</div><div class="s-warn" style="flex:3">4–6 da verificare</div><div class="s-ok" style="flex:4">7–10 affidabile</div></div><p class="sm soft">Ogni azienda parte da 10 e perde punti per ciò che non torna: anomalie non spiegate, capitale quasi nullo, storia sotto i 10 anni, settori fuori perimetro.</p></div>
</div></section>
<section class="band deep"><div class="in"><h2>Tre passaggi</h2><div class="cards">${C.map((c, i) => `<div class="card"><div class="ch"><span class="ic">${i + 1}</span><div><b>${c[0]}</b><small>${c[1]}</small></div></div><p>${c[2]}</p><div class="prog"><i style="width:${c[3]}%"></i></div></div>`).join('')}</div>
<h3 style="margin-top:36px">Fuori perimetro</h3><div class="chips">${['Banche, assicurazioni e finanziarie', 'REIT e SPAC', 'Materie prime, petrolio e miniere', 'Aziende cicliche', 'Aziende in perdita', 'Meno di 5 bilanci', 'Emittenti esteri'].map(x => `<span>${x}</span>`).join('')}</div></div></section>
${metodoPiu()}
<section class="band" id="m-domande"><div class="in faq"><div><h2 class="big">Domande</h2><p class="soft">Come leggere i numeri di Binnacle.</p></div>
<div>${Q.map((q, i) => `<details${i ? '' : ' open'}><summary>${q[0]}</summary><p>${q[1]}</p></details>`).join('')}</div></div></section>`;
}

/* ---------- NOTIZIE e DIARIO ---------- */
const artCard = (a, mini) => mini && a.sez === 'diario' ? tomoMini(a) : `<article class="ar${a.stato === 'pubblicato' ? ' pub' : ''}${mini ? ' mini' : ''}" id="a-${E(a.id)}">${IL.svg(ART_IL[a.id] || (a.sez === 'notizie' ? 'rete' : 'libro'))}<span class="ar-v">${a.sez === 'notizie' ? 'Notizia' : 'Diario'}</span>
  <div class="ar-m"><span class="ar-c">${E(a.cat)}</span><span class="ar-s">${a.stato === 'pubblicato' ? E(a.data) : 'In preparazione'}</span></div>
  <h3>${mini ? `<a href="${artHref(a)}">${E(a.t)}</a>` : E(a.t)}</h3><p>${E(a.b)}</p>
  ${!mini && a.testo ? `<details class="ar-x" open><summary>Leggi la voce</summary><p>${E(a.testo)}</p></details>` : ''}
  ${!mini && (a.az.length || a.c.length) ? `<div class="ar-l">${a.az.map(t => R[t] ? `<a class="ar-az" href="#${t.toLowerCase()}">${E(t)}</a>` : '').join('')}${a.c.map(c => `<a class="ar-co" href="#metodo/${c}">${E(CONCETTI[c].t)}</a>`).join('')}</div>` : ''}
</article>`;
// Diario come "portolano di bordo": tomi su uno scaffale con la ringhiera, poi l'indice per pilastri. Pagine che non scadono.
const ROM = n => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n - 1] || String(n);
const PILASTRI = { Metodo: ['Il metodo', 'Come leggiamo i bilanci e perché ci fidiamo dei numeri.', 'po-m'], Modelli: ['I modelli', 'Le macchine che trasformano dieci anni di conti in un valore.', 'po-o'], Tesi: ['Le tesi', 'Le idee di fondo: rendimento del capitale, vantaggi durevoli, costi nascosti.', 'po-t'] };
const rosa = s => `<svg class="po-rosa" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" stroke-width="1"/><path d="M20 3L23 17L37 20L23 23L20 37L17 23L3 20L17 17Z" fill="currentColor" opacity="${s}"/><path d="M20 3L23 17L20 20L17 17Z" fill="currentColor"/></svg>`;
function portolano() {
  const L = ARTICOLI.filter(a => a.sez === 'diario'), cats = Object.keys(PILASTRI).filter(c => L.some(a => a.cat === c));
  const vol = {}; L.forEach((a, i) => vol[a.id] = i + 1);
  const H = [300, 270, 320, 285, 305, 260, 315, 290];
  const tomo = (a, i) => { const p = a.stato === 'pubblicato'; return `<a class="po-tomo ${PILASTRI[a.cat]?.[2] || 'po-m'}${p ? ' pub' : ''}" href="#diario/${E(a.id)}" style="--h:${H[i % H.length]}px" title="${E(a.t)}${p ? '' : ' · in preparazione'}">
    <span class="po-b"></span><span class="po-n">${ROM(vol[a.id])}</span><span class="po-et"><span class="po-tt">${E(DORSI[a.id] || a.t)}</span></span>${rosa(p ? .35 : .15)}<span class="po-b"></span><span class="po-c">${E(a.cat)}</span></a>`; };
  return `<section class="band po-hero"><div class="in">
  <p class="kick">Diario di bordo</p>
  <h1>Il <em>portolano</em></h1>
  <p class="lead">I prezzi cambiano ogni minuto, le notizie ogni giorno. Queste pagine no. Il portolano era il libro che i naviganti tenevano a bordo per anni: rotte, fondali, punti fissi. Qui scriviamo i nostri: il metodo, i modelli, le tesi su cui poggia ogni numero di Binnacle.</p>
  <p class="sm po-sm">Un tomo chiaro è ancora in rilegatura: ne trovi l’anteprima nell’indice. Per quello che cambia ogni giorno ci sono le <a href="#notizie">Notizie</a>.</p>
  <div class="po-scaffale" role="list" aria-label="I volumi del portolano">${L.map((a, i) => `<div role="listitem">${tomo(a, i)}</div>`).join('')}<div class="po-fermo" aria-hidden="true"></div></div>
  <div class="po-mensola" aria-hidden="true"><i></i></div>
</div></section>
<section class="band po-ind"><div class="in">
  <h2>Indice per <em>pilastri</em></h2>
  <div class="po-g">${cats.map(c => `<div class="po-p ${PILASTRI[c][2]}" id="a-p-${c.toLowerCase()}"><h3><span>${E(PILASTRI[c][0])}</span></h3><p class="po-pd">${E(PILASTRI[c][1])}</p>
    <ol>${L.filter(a => a.cat === c).map(a => { const p = a.stato === 'pubblicato'; return `<li id="a-${E(a.id)}" class="${p ? 'pub' : ''}"><a href="#diario/${E(a.id)}"><span class="po-v">Vol. ${ROM(vol[a.id])}</span><b>${E(a.t)}</b><i></i><span class="po-s">${p ? E(a.data) : 'in rilegatura'}</span></a>
      <p>${E(a.b)}</p>
      ${a.testo ? `<div class="po-pag"><p>${E(a.testo)}</p></div>` : ''}
      ${(a.az.length || a.c.length) ? `<div class="po-l">${a.c.map(k => `<a href="#metodo/${k}">${E(CONCETTI[k].t)}</a>`).join('')}${a.az.map(t => R[t] ? `<a href="#${t.toLowerCase()}">${E(t)}</a>` : '').join('')}</div>` : ''}</li>`; }).join('')}</ol></div>`).join('')}</div>
</div></section>`;
}
const tomoMini = a => `<article class="ar mini po-mini ${PILASTRI[a.cat]?.[2] || 'po-m'}${a.stato === 'pubblicato' ? ' pub' : ''}" id="a-${E(a.id)}"><span class="po-ms"></span>
  <div class="ar-m"><span class="po-mc">Portolano · ${E(a.cat)}</span><span class="po-mst">${a.stato === 'pubblicato' ? E(a.data) : 'In rilegatura'}</span></div>
  <h3><a href="${artHref(a)}">${E(a.t)}</a></h3><p>${E(a.b)}</p></article>`;

/* ---------- pagine riassuntive (stessa logica di Mercato): riquadri brevi, pulsanti verso la pagina completa ---------- */
const crumbs = (sec, lab, tit) => `<section class="band mk-top"><div class="in"><div class="crumbs"><a href="#${sec}">${lab}</a> › ${tit}</div></div></section>`;
// Metodo: "prima pagina" con i maestri. Fatti presi dalle schede dell'archivio delle fonti (lettere di Buffett, biografia di Damodaran, Greenwald, Klarman).
const giornale = () => {
  const NP = 5, it = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const logo = `<svg class="gz-logo" viewBox="0 0 64 64" aria-hidden="true"><text x="28" y="54" text-anchor="middle" font-family="Cormorant Garamond,Georgia,serif" font-weight="600" font-size="58" style="font-size:58px" fill="currentColor">B</text><path d="M50 4L51.8 11.2L59 13L51.8 14.8L50 22L48.2 14.8L41 13L48.2 11.2Z" fill="#8a3e2e"/></svg>`;
  const testa = (n, sez) => n === 1 ? `<div class="gz-mast"><div class="gz-ear">${logo}<span>Un supplemento di<br><b>Binnacle</b></span></div><h2>Il Giornale di Bordo</h2><div class="gz-ear r"><span>Anno I · N. 1<br>Edizione del metodo</span><b class="gz-pr">Copia omaggio</b></div></div>
    <div class="gz-date"><span>${it(D.aggiornato)}</span><span>I maestri da cui impariamo</span><span>Bilanci SEC al ${E((D.aggiornato || '').split('-').reverse().join('/'))}</span></div>`
    : `<div class="gz-run"><span>${logo}Il Giornale di Bordo</span><span>${sez}</span><span>Pagina ${n}</span></div>`;
  const fig = (k, cap) => `<figure class="gz-fig">${IL.svg(k)}<figcaption>${cap}</figcaption></figure>`;
  const pg = (n, sez, corpo) => `<article class="gz-pg" data-n="${n}" aria-label="Pagina ${n} di ${NP}: ${sez}"${n > 1 ? ' hidden' : ''}><div class="gz-grana"></div>${testa(n, sez)}${corpo}<span class="gz-num">— ${n} —</span><i class="gz-ombra"></i></article>`;
  // grafico 1: un dollaro del 1965 (raccolta delle lettere: +586.817% e +7.433% fra 1965 e 2012)
  const g1 = `<svg class="gz-ch" viewBox="0 0 300 120" role="img" aria-label="Un dollaro del 1965 nel 2012: 5.869 dollari in Berkshire, 75 nell'S&P 500"><text x="0" y="14" class="t">1 dollaro del 1965, nel 2012</text>
    <text x="0" y="46" class="l">Berkshire</text><rect x="78" y="34" width="212" height="18" class="b1"/><text x="284" y="47" class="v vi" text-anchor="end">5.869 $</text>
    <text x="0" y="82" class="l">S&amp;P 500</text><rect x="78" y="70" width="${(212 * 75 / 5869).toFixed(1)}" height="18" class="b2"/><text x="${(84 + 212 * 75 / 5869).toFixed(1)}" y="83" class="v">75 $</text>
    <text x="0" y="112" class="s">Valore contabile per azione e indice con dividendi</text></svg>`;
  // grafico 2: ROIC contabile e con R&S e marketing (dati del motore)
  const tk2 = ['ADBE', 'MSFT', 'GOOGL', 'META', 'CRM'].filter(t => R[t]?.scenari), sc = (t, n) => R[t].scenari.find(x => x.nome === n)?.roic10;
  const mx2 = Math.max(...tk2.flatMap(t => [sc(t, 'Classico (contabile)'), sc(t, 'Con R&S e marketing')]).filter(ok), .1), X2 = v => 52 + Math.min(v, mx2) / mx2 * 160;
  const g2 = `<svg class="gz-ch" viewBox="0 0 300 ${38 + tk2.length * 24}" role="img" aria-label="ROIC contabile e con R&S e marketing"><text x="0" y="14" class="t">ROIC 10 anni: ● contabile ○ con R&amp;S</text>
    ${tk2.map((t, i) => { const a = sc(t, 'Classico (contabile)'), b = sc(t, 'Con R&S e marketing'), y = 36 + i * 24; return ok(a) && ok(b) ? `<text x="0" y="${y + 4}" class="l">${t}</text><line x1="${X2(a)}" x2="${X2(b)}" y1="${y}" y2="${y}" class="k"/><circle cx="${X2(a)}" cy="${y}" r="5" class="d1"/><circle cx="${X2(b)}" cy="${y}" r="5" class="d2"/><text x="300" y="${y + 4}" class="v" text-anchor="end">${pc(a, 0)} → ${pc(b, 0)}</text>` : ''; }).join('')}</svg>`;
  // grafico 3: schema dei tre valori di Greenwald
  const g3 = `<svg class="gz-ch" viewBox="0 0 300 118" role="img" aria-label="Schema dei tre valori"><text x="0" y="14" class="t">Tre valori, dal più sicuro al più incerto</text>
    <rect x="0" y="52" width="90" height="48" class="b2"/><rect x="100" y="24" width="90" height="76" class="b1"/><rect x="200" y="40" width="90" height="60" class="b3"/>
    <text x="45" y="114" class="l" text-anchor="middle">Attivi</text><text x="145" y="114" class="l" text-anchor="middle">Utili sostenibili</text><text x="245" y="114" class="l" text-anchor="middle">Crescita</text></svg>`;
  // grafico 4: prezzo/valore delle aziende valutate, zona di sconto di un terzo
  const pv = ROWS.filter(r => ok(r.pv) && r.pv > 0).map(r => r.pv), X4 = v => 10 + Math.min(v, 2.5) / 2.5 * 280, sc3 = pv.filter(v => v <= 2 / 3).length;
  const g4 = `<svg class="gz-ch" viewBox="0 0 300 112" role="img" aria-label="${sc3} aziende su ${pv.length} con uno sconto di almeno un terzo"><text x="0" y="14" class="t">Prezzo/valore delle ${pv.length} aziende valutate</text>
    <rect x="10" y="24" width="${X4(2 / 3) - 10}" height="56" class="zona"/><line x1="${X4(1)}" x2="${X4(1)}" y1="22" y2="84" class="k"/>
    ${pv.map((v, i) => `<circle cx="${X4(v).toFixed(1)}" cy="${34 + (i * 37 % 40)}" r="3.4" class="${v <= 2 / 3 ? 'd1' : 'd3'}"/>`).join('')}
    <text x="14" y="96" class="s">sconto di un terzo: ${sc3}</text><text x="${X4(1) + 4}" y="96" class="s">prezzo = valore</text><text x="290" y="96" class="s" text-anchor="end">2,5×</text></svg>`;
  const occ = ROWS.filter(r => ok(r.pv) && r.pv < 1).length, pub = ARTICOLI.filter(a => a.sez === 'diario' && a.stato === 'pubblicato').length;
  const pagine = [
    pg(1, 'Prima pagina', `<div class="gz-l1">
      <div class="gz-lead"><p class="gz-k">Omaha · Berkshire Hathaway</p>
        <h3 class="gz-t1">Buffett, 48 lettere per imparare a possedere un’azienda</h3>
        <p class="gz-deck">Dal 1965 al 2012 il socio di maggioranza di Berkshire ha spiegato ogni anno come ragiona. Le abbiamo lette tutte.</p>
        <div class="gz-col">${fig('lettera', 'Fig. 1 — Le lettere agli azionisti, dal 1965')}<p>Prese il controllo di Berkshire Hathaway nell’aprile del 1965, quando un’azione valeva circa 18 dollari. Allievo di Benjamin Graham, ogni anno ha raccontato ai soci gli affari dell’anno e il suo modo di pensare, in lettere che abbiamo letto e riassunto una per una.</p>
        <p>In quei 48 anni il valore contabile per azione di Berkshire è cresciuto del 19,7% l’anno, contro il 9,4% dell’indice S&amp;P 500 con i dividendi.</p>
        <p class="gz-imp"><b>Cosa impariamo.</b> Contano gli utili del proprietario, non quelli di bilancio (lettera del 1986). Il mercato è un socio lunatico da sfruttare, non da seguire (1987). Le aziende migliori hanno un franchise che i concorrenti non possono copiare (1991).</p></div>
        <p class="gz-ln"><a href="#metodo/owner">Utili del proprietario →</a><a href="#metodo/margine">Margine di sicurezza →</a><a href="#metodo/f-buffett">La fonte →</a></p></div>
      <aside class="gz-side">${g1}<div class="gz-box"><p class="gz-bt">Dal ponte di Binnacle</p><ul>
        <li><b>${ROWS.length}</b> aziende lette dai bilanci 10-K</li><li><b>${occ}</b> costano meno del loro valore · <a href="#occasioni">le occasioni</a></li><li><b>${pub}</b> ${pub === 1 ? 'volume scritto' : 'volumi scritti'} nel <a href="#diario">portolano</a></li></ul></div>
        <p class="gz-teas">All’interno: Damodaran, il decano della valutazione, p. 2 · Greenwald e Klarman, p. 3 · Gli altri maestri, p. 4</p></aside></div>`),
    pg(2, 'Valutazione', `<p class="gz-k">New York · NYU Stern</p><h3 class="gz-t1 w">Damodaran, «il decano della valutazione»</h3>
      <p class="gz-deck">Insegna finanza aziendale e valutazione alla Stern School della New York University. Da lui viene il motore che fa i conti di Binnacle.</p>
      <div class="gz-l2"><div class="gz-col">${fig('bilancia', 'Fig. 2 — Prezzo e valore, i due piatti')}<p>Professore di finanza alla Stern School, lo chiamano «the Dean of Valuation». Ogni anno pubblica, gratis, le tabelle di settore con cui si calcola il costo del capitale: le usiamo anche noi.</p>
        <p>Il suo modello a dieci anni è il cuore del nostro Modello regolabile. E da lui prendiamo un’idea che cambia i conti: ricerca e sviluppo non sono un costo dell’anno, ma un investimento che dura.</p>
        <p class="gz-imp"><b>Cosa impariamo.</b> Il modello a 10 anni; la R&amp;S da capitalizzare; il costo del capitale dalle tabelle di settore.</p></div>
        <aside class="gz-side">${g2}<p class="gz-cap">Con la R&amp;S e il marketing trattati come investimento il capitale cresce e il ROIC scende: numeri meno lusinghieri, ma più onesti. Dati del motore di Binnacle.</p>
        <p class="gz-ln"><a href="#metodo/ginzu">Il modello →</a><a href="#metodo/rd">R&amp;S →</a><a href="#metodo/costo">Costo del capitale →</a></p></aside></div>
      <div class="gz-brevi"><p class="gz-bt">Dal portolano · i volumi</p><div>${ARTICOLI.filter(a => a.sez === 'diario').slice(0, 4).map(a => `<a href="#diario/${a.id}"><span class="gz-k">${a.cat}${a.stato !== 'pubblicato' ? ' · in rilegatura' : ''}</span><b>${a.t}</b><span>${a.b}</span></a>`).join('')}</div></div>`),
    pg(3, 'Prudenza', `<div class="gz-2">
      <div><p class="gz-k">Columbia Business School</p><h3>Greenwald: il valore che non dipende dalla crescita</h3>
        ${g3}<p>Tre valori, dal più sicuro al più incerto: quello degli attivi, quello degli utili sostenibili di oggi, quello della crescita. E la crescita crea valore solo dentro un vantaggio competitivo protetto da barriere.</p>
        <p class="gz-cap">Schema, non in scala.</p><p class="gz-ln"><a href="#metodo/epv">Ancora →</a><a href="#metodo/fossato">Il fossato →</a></p></div>
      <div><p class="gz-k">Margin of Safety, 1991</p><h3>Klarman: comprare con uno sconto, sempre</h3>
        ${g4}<p>Ogni valutazione sbaglia un po’: il margine di sicurezza protegge dagli errori. Il rischio vero non è che il prezzo oscilli, ma perdere il capitale per sempre.</p>
        <p class="gz-cap">Ogni punto è un’azienda valutata da Binnacle; a sinistra, in rosso, quelle con uno sconto di almeno un terzo.</p><p class="gz-ln"><a href="#metodo/margine">Margine di sicurezza →</a><a href="#occasioni">Le occasioni →</a></p></div></div>
      <div class="gz-brevi"><p class="gz-bt">Dal porto · in breve</p><div>${ARTICOLI.filter(a => a.sez === 'notizie').slice(0, 4).map(a => `<a href="#notizie/${a.id}"><span class="gz-k">${a.cat}${a.stato !== 'pubblicato' ? ' · in preparazione' : ''}</span><b>${a.t}</b><span>${a.b}</span></a>`).join('')}</div></div>`),
    pg(4, 'Gli altri maestri', `<h3 class="gz-t1 w">Gli altri maestri</h3><p class="gz-deck">Sei autori che leggiamo e citiamo, con il loro libro di riferimento.</p>
      <div class="gz-m2">${[['Michael Porter', 'Competitive Strategy · Competitive Advantage', 'Harvard Business School'], ['Robert Hagstrom', 'The Warren Buffett Way · The Warren Buffett Portfolio', ''], ['Terry Smith', 'Investing for Growth', ''],
        ['Philip Fisher', 'Common Stocks and Uncommon Profits', ''], ['Charlie Munger', 'Poor Charlie’s Almanack', ''], ['Joel Greenblatt', 'The Little Book That Still Beats the Market', '']].map(m => `<div><span class="gz-in">${m[0].split(' ').map(x => x[0]).join('')}</span><b>${m[0]}</b><i>${m[1]}</i>${m[2] ? `<small>${m[2]}</small>` : ''}</div>`).join('')}</div>`),
    pg(5, 'Lo scaffale', `<h3 class="gz-t1 w">Lo scaffale di bordo</h3><p class="gz-deck">Le altre letture, raggruppate per autore e per tema.</p>
      <div class="gz-m3">${[['Damodaran', 'Investment Valuation · The Corporate Life Cycle · The Dark Side of Valuation · Narrative and Numbers · Applied Corporate Finance · Working capital in valuation'], ['Greenwald', 'Competition Demystified (con Kahn) · The Curse of the Mogul (con Knee e Seave) · interviste del 2014, 2020 e 2022'], ['Buffett su Fortune', 'How Inflation Swindles the Equity Investor (1977) · Mr. Buffett on the Stock Market (1999) · Why stocks beat gold and bonds'], ['Contabilità e circolante', 'Accounting All-in-One e Financial Accounting For Dummies · tre studi sul capitale circolante (2018–2019)']].map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('')}</div>
      <div class="gz-colo">${logo}<p><b>Il Giornale di Bordo</b> è un supplemento di Binnacle. Una pagina nostra, non un giornale vero: riassunti e parafrasi dai libri e dalle lettere elencati nelle <a href="#metodo/fonti">fonti</a>; i grafici usano i dati del motore. Non è consulenza finanziaria.</p></div>`)];
  const sez = ['Prima pagina', 'Damodaran', 'Greenwald e Klarman', 'Gli altri maestri', 'Lo scaffale'];
  return `<section class="band gz-w"><div class="in">
  <div class="gz-book" id="gzb" data-p="1" tabindex="0" aria-label="Il Giornale di Bordo, da sfogliare: frecce o trascinamento">${pagine.join('')}</div>
  <div class="gz-nav"><button class="gz-b" data-gz="-1" aria-label="Pagina precedente" disabled>‹</button>
    <div class="gz-dots">${sez.map((x, i) => `<button data-gzp="${i + 1}" aria-current="${i === 0}"><i></i><span>${x}</span></button>`).join('')}</div>
    <button class="gz-b" data-gz="1" aria-label="Pagina successiva">›</button></div>
</div></section>`;
};
function gzVai(n) {
  const b = $('gzb'); if (!b || b.dataset.busy) return; const ps = [...b.querySelectorAll('.gz-pg')], cur = +b.dataset.p; n = Math.max(1, Math.min(ps.length, n)); if (n === cur) return;
  const da = ps[cur - 1], a = ps[n - 1], av = n > cur, t = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
  b.dataset.p = n; b.dataset.busy = 1; a.hidden = false;
  if (av) { da.classList.add('gira'); a.classList.add('sotto'); } else { a.classList.add('torna'); da.classList.add('sotto'); }
  setTimeout(() => { da.hidden = true; [da, a].forEach(x => x.classList.remove('gira', 'torna', 'sotto')); delete b.dataset.busy; }, t);
  document.querySelectorAll('.gz-dots button').forEach(d => d.setAttribute('aria-current', +d.dataset.gzp === n));
  document.querySelector('[data-gz="-1"]').disabled = n === 1; document.querySelector('[data-gz="1"]').disabled = n === ps.length;
}
// Notizie: identità per categoria (colore e disegno) e prima pagina in evidenza
const CAT_ST = { Aziende: ['#B4533F', 'rete', 'ca-a'], Macro: ['#A9772F', 'tassi', 'ca-m'], Geopolitica: ['#2F4A5E', 'nave', 'ca-g'] };
const DORSI = { 'tre-regole': 'Tre regole', 'rd-investimento': 'R&S', 'roic-utili': 'Il ROIC', 'tre-valori': 'Tre valori', 'fossato-numeri': 'Il fossato', 'lettere-buffett': 'Buffett', 'leggere-10k': 'Il 10-K', 'commissioni': 'Commissioni' };

function metodoHub() {
  const fuori = ROWS.filter(r => r.fuori).length, val = ROWS.filter(r => !r.fuori);
  const bands = [['0–3', val.filter(r => r.p < 4).length, 's-bad', 'non considerabile'], ['4–6', val.filter(r => r.p >= 4 && r.p < 7).length, 's-warn', 'da verificare'], ['7–10', val.filter(r => r.p >= 7).length, 's-ok', 'affidabile']];
  const autori = [...new Set(Object.values(FONTI).map(f => f.s || f.a.split(' ').pop()))];
  const passi = [['Leggere', 'i bilanci 10-K, circa 12 anni, con regole uguali per tutti'], ['Ricostruire', 'capitale investito e ROIC, con R&S e marketing come investimento'], ['Valutare', 'quattro modi di dare un prezzo: Autopilota, Ancora, Rendimento, il tuo modello']];
  const dom = ['Da dove vengono i dati?', 'Perché alcune aziende non hanno un valore?', 'È un consiglio d’investimento?'];
  const met = ARTICOLI.filter(a => a.sez === 'diario' && a.c.length).slice(0, 2);
  return `<section class="band mk-hero"><div class="in">
  <p class="kick">Metodo</p><h1>Il metodo, <em>in breve</em></h1>
  <p class="lead">Solo dati ufficiali, nessuna stima. Qui i punti principali; il metodo scritto per intero, con concetti, fonti e domande, è nella pagina completa.</p>
</div></section>
${giornale()}
<section class="band mk-sec"><div class="in mk-grid">
  <article class="mk-t mk-occ"><p class="mk-k">Come lavora il motore</p><h2><strong>3</strong> passaggi, dai bilanci al valore</h2>
    <ol class="hb-passi">${passi.map((p, i) => `<li><span>${i + 1}</span><div><b>${p[0]}</b><small>${E(p[1])}</small></div></li>`).join('')}</ol>
    <a class="mk-m" href="#metodo/storico">Perché partiamo dalla storia →</a><a class="btn mk-b" href="#metodo/tutto">Tutto il metodo →</a></article>
  <article class="mk-t"><p class="mk-k">I concetti</p><h3>Le idee dietro ogni numero</h3>
    <div class="hb-chips">${Object.entries(CONCETTI).slice(0, 7).map(([k, c]) => `<a href="#metodo/${k}">${E(c.t)}</a>`).join('')}</div>
    <a class="btn mk-b" href="#metodo/concetti">Tutti i ${Object.keys(CONCETTI).length} concetti →</a></article>
  <article class="mk-t"><p class="mk-k">Le fonti</p><h3>Sulle spalle di chi è venuto prima</h3>
    <p class="hb-autori">${autori.map(a => `<span>${E(a)}</span>`).join('')}</p>
    <p class="mk-n">Libri, lettere agli azionisti e dati di mercato: ogni concetto dice da dove viene.</p>
    <a class="btn mk-b" href="#metodo/fonti">Tutte le fonti →</a></article>
  <article class="mk-t"><p class="mk-k">Fuori perimetro</p><h3><b class="hb-big">${fuori}</b> aziende che non valutiamo in automatico</h3>
    <p class="mk-n">Banche e assicurazioni, REIT, materie prime, cicliche, in perdita, meno di 5 bilanci, emittenti esteri.</p>
    <a class="btn mk-b" href="#metodo/perimetro">Perché le lasciamo fuori →</a></article>
  <article class="mk-t"><p class="mk-k">Domande</p><h3>Le risposte brevi</h3>
    <ul class="mk-s">${dom.map(d => `<li><a class="hb-q" href="#metodo/domande">${E(d)}</a></li>`).join('')}</ul>
    <a class="btn mk-b" href="#metodo/domande">Tutte le domande →</a></article>
  <article class="mk-t mk-read hb-r2" style="grid-column:1/-1"><div class="mk-rh"><div><p class="mk-k">Da leggere nel portolano</p><h3>Il metodo spiegato per esteso</h3></div><div class="mk-rb"><a class="btn" href="#diario">Il portolano →</a></div></div>
    <div class="mk-rg hb-rg2">${met.map(a => artCard(a, 1)).join('')}</div></article>
</div></section>`;
}
function notizieHub() {
  const L = ARTICOLI.filter(a => a.sez === 'notizie'), cats = [...new Set(L.map(a => a.cat))], lead = L.find(a => a.stato === 'pubblicato') || L[0];
  const tks = [...new Set(L.flatMap(a => a.az))].filter(t => R[t]);
  const desc = { Aziende: 'Le società del campione lette con i loro 10-K.', Macro: 'Tassi, inflazione, cicli: cosa cambiano nei valori.', Geopolitica: 'Dazi, catene di fornitura, tensioni tra paesi.' };
  return `<section class="band mk-hero"><div class="in">
  <p class="kick">Notizie</p><h1>Le notizie, <em>in breve</em></h1>
  <p class="lead">Quello che succede fuori, letto con i numeri della piattaforma. Qui i titoli principali; tutti gli articoli, dal primo all’ultimo, sono nell’archivio.</p>
</div></section>
<section class="band mk-sec"><div class="in mk-grid">
  <article class="hb-front ${(CAT_ST[lead.cat] || [])[2] || ''}">${IL.svg(ART_IL[lead.id] || 'rete')}<span class="hb-fv">In prima pagina</span>
    <p class="hb-fk"><span>${E(lead.cat)}</span>${lead.stato === 'pubblicato' ? E(lead.data) : 'In preparazione'}</p>
    <h2><a href="#notizie/${E(lead.id)}">${E(lead.t)}</a></h2><p class="hb-fb">${E(lead.b)}</p>
    <div class="hb-fl">${lead.az.map(t => R[t] ? `<a class="ar-az" href="#${t.toLowerCase()}">${E(t)}</a>` : '').join('')}${lead.c.map(c => `<a class="ar-co" href="#metodo/${c}">${E(CONCETTI[c].t)}</a>`).join('')}</div>
    <a class="btn dark hb-fbtn" href="#notizie/${E(lead.id)}">Leggi l’articolo →</a></article>
  ${cats.map(c => { const l = L.filter(a => a.cat === c), st = CAT_ST[c] || ['#5C6964', 'rete', '']; return `<article class="mk-t hb-cat ${st[2]}" style="--cc:${st[0]}"><div class="hb-ch">${IL.svg(st[1])}<p class="hb-cn">${E(c)}</p><span class="hb-cc">${l.length} ${l.length === 1 ? 'articolo' : 'articoli'}</span></div><h3>${E(desc[c] || '')}</h3>
    <ul class="hb-tit">${l.slice(0, 3).map(a => `<li><a href="#notizie/${E(a.id)}">${E(a.t)}</a><small>${a.stato === 'pubblicato' ? E(a.data) : 'in preparazione'}</small></li>`).join('')}</ul>
    <a class="btn mk-b" href="#notizie/tutte-${E(c.toLowerCase())}">Tutte su ${E(c.toLowerCase())} →</a></article>`; }).join('')}
  <article class="mk-t"><p class="mk-k">Aziende citate</p><h3>Le notizie toccano ${tks.length} aziende</h3>
    <div class="hb-chips">${tks.map(t => `<a href="#${t.toLowerCase()}">${E(t)}</a>`).join('')}</div>
    <p class="mk-n">Ogni scheda azienda mostra le notizie che la riguardano.</p></article>
  <article class="mk-t mk-all hb-arch hb-r2"><p class="mk-k">Archivio</p><h2><strong>${L.length}</strong> articoli</h2><p class="mk-n">Dal primo all’ultimo, con filtri per argomento.</p><a class="btn mk-b" href="#notizie/tutte">Apri l’archivio →</a></article>
</div></section>`;
}
function diarioHub() {
  const L = ARTICOLI.filter(a => a.sez === 'diario'), pub = L.filter(a => a.stato === 'pubblicato'), ult = pub[pub.length - 1];
  const vol = {}; L.forEach((a, i) => vol[a.id] = i + 1);
  const hero = portolano().split('<section class="band po-ind">')[0];
  return hero + `<section class="band mk-sec po-hub"><div class="in mk-grid">
  ${Object.entries(PILASTRI).filter(([c]) => L.some(a => a.cat === c)).map(([c, p]) => { const l = L.filter(a => a.cat === c); return `<article class="mk-t po-pt ${p[2]}"><p class="mk-k">Pilastro · ${l.length} ${l.length === 1 ? 'volume' : 'volumi'}</p><h3 class="po-pth">${E(p[0])}</h3><p class="mk-n">${E(p[1])}</p>
    <ul class="hb-tit">${l.slice(0, 3).map(a => `<li><a href="#diario/${E(a.id)}"><span>Vol. ${ROM(vol[a.id])}</span> ${E(a.t)}</a></li>`).join('')}</ul>
    <a class="btn mk-b" href="#diario/p-${E(c.toLowerCase())}">Apri il pilastro →</a></article>`; }).join('')}
  ${ult ? `<article class="mk-t po-ult hb-r2"><p class="mk-k">Ultima pagina scritta · ${E(ult.data)}</p><h3 class="po-pth">${E(ult.t)}</h3>
    <p class="po-cit">${E((ult.testo || ult.b).slice(0, 210))}…</p><a class="btn mk-b" href="#diario/${E(ult.id)}">Continua a leggere →</a></article>` : ''}
  <article class="mk-t hb-arch1"><p class="mk-k">Il portolano completo</p><h2><strong>${L.length}</strong> volumi</h2><p class="mk-n">${pub.length} scritti, ${L.length - pub.length} in rilegatura. Tutte le pagine, per pilastri.</p><a class="btn mk-b" href="#diario/tutto">Apri il portolano →</a></article>
</div></section>`;
}

function blog(sez, focus) {
  if (sez === 'diario') return crumbs('diario', 'Diario', 'Il portolano completo') + '<section class="band po-ind">' + portolano().split('<section class="band po-ind">')[1];
  const N = sez === 'notizie', L = ARTICOLI.filter(a => a.sez === sez), cats = [...new Set(L.map(a => a.cat))];
  const pre = cats.find(c => focus === 'tutte-' + c.toLowerCase()) || '';
  const altro = sez === 'notizie' ? 'diario' : 'notizie';
  return crumbs(sez, N ? 'Notizie' : 'Diario', N ? 'Archivio' : 'Tutto') + `<section class="band bl-hero"><div class="in">
  <p class="kick">${N ? 'Notizie' : 'Diario di bordo'}</p>
  <h1>${N ? 'Aziende, macro, <em>geopolitica</em>' : 'Note di metodo, modelli e <em>tesi</em>'}</h1>
  <p class="lead">${N ? 'Quello che succede fuori, letto con i numeri della piattaforma: le aziende del campione, i tassi, l’inflazione, le tensioni tra paesi. Scriviamo partendo dai 10-K, non dai titoli dei giornali.' : 'Come funziona il motore, perché lo abbiamo costruito così, e le tesi sulle aziende che abbiamo davvero studiato. Le parti tecniche, con le fonti accanto.'}</p>
  <p class="sm soft">Le voci segnate <b>In preparazione</b> sono anteprime: dicono di cosa parlerà l’articolo. ${N ? 'Per le note tecniche vai al' : 'Per le notizie su aziende e mercati vai alle'} <a href="#${altro}">${N ? 'Diario' : 'Notizie'}</a>.</p>
</div></section>
<section class="band sea"><div class="in">
  <div class="mp-chips" id="blf" role="group" aria-label="Categorie"><button data-cat="" aria-pressed="${!pre}">Tutte <small>${L.length}</small></button>${cats.map(c => `<button data-cat="${E(c)}" aria-pressed="${c === pre}">${E(c)} <small>${L.filter(a => a.cat === c).length}</small></button>`).join('')}</div>
  <div class="ar-g" id="blg">${L.map(a => artCard(a).replace('<article ', `<article ${pre && a.cat !== pre ? 'hidden ' : ''}`)).join('')}</div>
</div></section>`;
}

const metodoPiu = () => `<section class="band" id="m-concetti"><div class="in">
  <h2>I concetti, <em>uno per uno</em></h2><p class="soft" style="max-width:62ch">Le idee su cui poggia ogni numero di Binnacle. Per ognuna: cosa vuol dire, da dove la prendiamo, dove la trovi nella piattaforma e cosa ci leggerai.</p>
  <div class="co-g">${Object.entries(CONCETTI).map(([k, c]) => { const ar = ARTICOLI.filter(a => a.c.includes(k)); return `<article class="co-c" id="m-${k}">
    <h3>${E(c.t)}</h3><p>${E(c.b)}</p>
    <dl><div><dt>Fonti</dt><dd>${c.f.length ? c.f.map(f => `<a href="#metodo/f-${f}">${E(FONTI[f].s || FONTI[f].a.split(' ').pop())}, <i>${E(FONTI[f].t)}</i></a>`).join('') : '<span>Regola nostra</span>'}</dd></div>
    <div><dt>Dove lo trovi</dt><dd><span>${E(c.d)}</span></dd></div>
    ${ar.length ? `<div><dt>Da leggere</dt><dd>${ar.map(a => `<a href="${artHref(a)}">${E(a.t)}${a.stato === 'pubblicato' ? '' : ' <small>(in preparazione)</small>'}</a>`).join('')}</dd></div>` : ''}</dl></article>`; }).join('')}</div>
</div></section>
<section class="band deep" id="m-fonti"><div class="in">
  <h2>Le nostre <em>fonti</em></h2><p class="soft" style="max-width:62ch">I libri e i testi da cui viene il metodo. Li abbiamo letti e schedati capitolo per capitolo; qui sotto, per ognuno, cosa ne prendiamo.</p>
  <div class="fo-g">${Object.entries(FONTI).map(([k, f]) => { const co = Object.entries(CONCETTI).filter(([, c]) => c.f.includes(k)); return `<article class="fo-c" id="f-${k}"><small>${E(f.a)}</small><h3>${E(f.t)}</h3>${f.ed ? `<span class="fo-e">${E(f.ed)}</span>` : ''}<p>${E(f.p)}</p>
    ${co.length ? `<div class="fo-l">${co.map(([ck, c]) => `<a href="#metodo/${ck}">${E(c.t)}</a>`).join('')}</div>` : ''}${f.u ? `<a class="fo-u" href="${f.u}" target="_blank" rel="noopener">Il sito di Damodaran ↗</a>` : ''}</article>`; }).join('')}</div>
  <p class="sm" style="margin-top:22px;opacity:.8"><b>Altre letture:</b> ${ALTRE_LETTURE.map(E).join(' · ')}.</p>
</div></section>`;

function presto(p) {
  return `<section class="band" style="min-height:50vh"><div class="in"><p class="kick">Spese</p><h1>Un foglio per le <em>spese</em></h1><p class="lead">Le spese di casa accanto agli investimenti. Questa sezione è in preparazione.</p><p><a class="btn" href="#mercato">Torna al mercato</a></p></div></section>`;
}

/* ---------- EVENTI ---------- */
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); $('s-' + g.dataset.go)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  const w = e.target.closest('[data-w]');
  if (w) { e.stopPropagation(); const t = w.dataset.w; WL = WL.includes(t) ? WL.filter(x => x !== t) : [...WL, t]; store.set('binnacle-wl', WL); w.setAttribute('aria-pressed', WL.includes(t)); if ($('tb') && st.f === 'wl') lista(); return; }
  const el = e.target.closest('[data-el]');
  if (el) { const [f, k, d] = el.dataset.el.split('|'); Object.assign(st, { f, s: k, d: +d, q: '', set: '' }); store.set('binnacle-lista', st); location.hash = 'elenco'; return; }
  const fb = e.target.closest('#mpf [data-f]');
  if (fb) { st.f = fb.dataset.f; lista(); return; }
  const sb = e.target.closest('#mps [data-set]');
  if (sb) { st.set = sb.dataset.set; lista(); return; }
  const th = e.target.closest('#tab th[data-s]');
  if (th) { const k = th.dataset.s; st.d = st.s === k ? -st.d : (['tk', 'nm', 'pv'].includes(k) ? 1 : -1); st.s = k; lista(); return; }
  const gzb = e.target.closest('[data-gz],[data-gzp]');
  if (gzb) { const b = $('gzb'); gzVai(gzb.dataset.gzp ? +gzb.dataset.gzp : +b.dataset.p + +gzb.dataset.gz); return; }
  const bc = e.target.closest('#blf [data-cat]');
  if (bc) { const c = bc.dataset.cat; document.querySelectorAll('#blf button').forEach(b => b.setAttribute('aria-pressed', b === bc)); document.querySelectorAll('#blg .ar').forEach(x => x.hidden = !!c && x.querySelector('.ar-c').textContent !== c); return; }
  if (e.target.closest('#tb a')) return;
  const tr = e.target.closest('#tb tr[data-t]');
  if (tr) location.hash = tr.dataset.t.toLowerCase();
});
document.addEventListener('input', e => {
  if (e.target.id === 'lq') { st.q = e.target.value; lista(); }
  if (e.target.id === 'q') suggest();
});
document.addEventListener('submit', e => { if (e.target.id === 'mkq') { e.preventDefault(); Object.assign(st, { f: 'tutte', q: $('mkqi').value, set: '' }); store.set('binnacle-lista', st); location.hash = 'elenco'; } });
document.addEventListener('change', e => {
  if (e.target.id === 'ls') { const [k, d] = e.target.value.split(':'); st.s = k; st.d = +d; lista(); }
  if (e.target.id === 'mpsx') { st.set = e.target.value; lista(); }
  if (e.target.id === 'per-v') $('per-t').innerHTML = perTab(R[e.target.dataset.tk], e.target.value);
});
function suggest() {
  const q = $('q').value.trim().toLowerCase(), b = $('sug');
  if (!q || !ROWS) { b.style.display = 'none'; return; }
  const m = ROWS.filter(r => r.tk.toLowerCase().startsWith(q) || r.nm.toLowerCase().includes(q)).slice(0, 8);
  b.innerHTML = m.map(r => `<a href="#${E(r.tk.toLowerCase())}" role="option"><b>${E(r.tk)}</b> · ${E(r.nm)}</a>`).join('') || '<a href="#mercato">Nessuna azienda trovata</a>';
  b.style.display = 'block';
}
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const a = $('sug').querySelector('a'); if (a) location.hash = a.getAttribute('href').slice(1); } if (e.key === 'Escape') $('sug').style.display = 'none'; });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.find')) $('sug').style.display = 'none'; });
addEventListener('hashchange', () => { $('sug').style.display = 'none'; $('q').value = ''; render(); });
addEventListener('claude:export', e => ROWS && e.detail.setRows('#tab', ROWS.map(r => ({ Ticker: r.tk, Azienda: r.nm, Affidabilità: r.p, 'ROIC 10 anni': pc(r.roic), Prezzo: usd(r.prezzo), Valore: usd(r.val), 'Prezzo/valore': ok(r.pv) ? nf(r.pv, 2) : 'n.d.', 'Rendimento atteso': pc(r.irr) }))));
window.claude?.hot?.snapshot?.(() => ({ gz: GZ }));
boot();
}

// giornale: frecce della tastiera e scorrimento col dito
document.addEventListener('keydown', e => { if (e.target.id === 'gzb' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); gzVai(+e.target.dataset.p + (e.key === 'ArrowRight' ? 1 : -1)); } });
let gzX = null;
document.addEventListener('pointerdown', e => { gzX = e.target.closest('#gzb') ? e.clientX : null; });
document.addEventListener('pointerup', e => { if (gzX === null) return; const d = e.clientX - gzX; gzX = null; if (Math.abs(d) > 50) gzVai(+$('gzb').dataset.p + (d < 0 ? 1 : -1)); });
