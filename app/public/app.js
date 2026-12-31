'use strict';
// ---------- état ----------
const S = {
  data: null, view: 'home', modal: null, toast: null, print: null, menuOpen: false,
  q: '', login: { users: [], uid: null, pin: '', err: '' },
  lotq: '', lotRes: [], lot: null,
  art: { tab: 'art', st: '', fam: '', sup: '', sort: 'couv', dir: 1, archived: false, sel: new Set() },
  sor: { mode: 'S', bench: '', lab: '', lines: [], bq: '', note: '' },
  cmd: { sup: null, pq: '', note: '' },
  rec: null, recErr: '', recScan: '',
  per: { month: null },
  inv: { by: 'fam', key: null, cnt: {}, q: '', scan: false, mult: '1', lots: {}, order: [], log: [], last: null },
  ech: { dir: 'E', lab: '', art: '', q: '1', lot: '', exp: '', aq: '', fLab: '', fSt: 'open' },
  reg: { filter: 'due', inv: { sup: '', no: '', amount: '', due: '' }, cr: { sup: '', reason: '', amount: '' } },
  hist: { rows: null, q: '', kind: '' },
  val: { by: 'fam', q: '', ttc: false },
  det: null, detMv: null,
};

// ---------- utilitaires ----------
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const att = (o) => esc(JSON.stringify(o));
const N = (n) => { n = Math.round((Number(n) || 0) * 1000) / 1000; return String(n).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'); };
const DH = (n) => (Number(n) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '\u202f') + '\u00a0DH';
const FD = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const FDT = (d) => (d ? FD(d) + ' ' + d.slice(11, 16) : '');
const num = (v) => { const n = Number(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return Number.isFinite(n) ? n : 0; };
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const plural = (n, a, b) => `${N(n)} ${n > 1 ? b : a}`;
const PLUR = { 'flacon': 'flacons', 'boîte': 'boîtes', 'coffret': 'coffrets', 'galerie': 'galeries', 'kit': 'kits', 'sachet': 'sachets', 'bidon': 'bidons', 'unité': 'unités', 'paquet': 'paquets', 'carton': 'cartons', 'rouleau': 'rouleaux', 'tube': 'tubes', 'ampoule': 'ampoules' };
const U = (n, u) => `${N(n)} ${n > 1 ? (PLUR[u] || u) : u}`;
const days = (d) => Math.round((Date.parse(d) - Date.parse(S.data.today)) / 864e5);
const when = (e) => { if (!e) return 'Sans péremption'; const n = days(e); return n < 0 ? 'Périmé' : n === 0 ? "Aujourd'hui" : n < 60 ? `Dans ${n} j` : `Dans ${Math.round(n / 30)} mois`; };
const eCls = (e) => (!e ? 'mut' : days(e) < 0 ? 'bad' : days(e) <= 45 ? 'warn' : '');
const COLN = { code: 'Code', name: 'Désignation', family: 'Famille', sub: 'Sous-famille (ignorée)', stock: 'Stock', threshold: 'Seuil', price: 'Prix achat', vat: 'TVA', supplier: 'Fournisseur', unit: 'Unité', barcode: 'Code-barres', expiry: 'Péremption', lot: 'Lot', phone: 'Téléphone', email: 'E-mail', address: 'Adresse', notes: 'Notes' };
const PSHORT = { sortie: 'sorties', sortie_annuler: 'annuler un bon', sortie_perime: 'sortir du périmé', voir_couts: 'voir les prix', articles: 'articles', lots_retirer: 'retirer des lots', commandes: 'commandes', livraisons: 'livraisons', inventaire: 'inventaire', echanges: 'échanges', reglements: 'règlements', fournisseurs: 'fournisseurs', paillasses: 'paillasses', export: 'export et sauvegardes', admin: 'administration' };
const can = (p) => !!S.data && (!p || p.split('+').every((x) => S.data.me.perms.includes(x)));
const $$ = () => can('voir_couts');
const roleName = (id) => ((S.data.roles || []).find((r) => r.id === id) || {}).name || id;
const KIND = { sortie: 'Sortie', retour: 'Retour', livraison: 'Livraison', correction: 'Correction', retrait: 'Retrait', echange: 'Échange', annulation: 'Annulation', blocage: 'Blocage' };
const STATUS = { envoyee: ['Envoyée', 'blue'], partielle: ['Partielle', 'amb'], recue: ['Reçue', 'grn'], annulee: ['Annulée', ''], cloturee: ['Clôturée', ''] };
const ICO = { home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', art: 'M9 3h6M10 3v15a2 2 0 004 0V3M10 11h4', sor: 'M4 14v6h16v-6M12 15V4M8 8l4-4 4 4', liv: 'M4 14v6h16v-6M12 4v11M8 11l4 4 4-4', cmd: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', per: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', inv: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M9 13l2 2 4-4', ech: 'M4 8h15l-4-4M20 16H5l4 4', reg: 'M3 6h18v12H3zM3 10h18M7 15h3', fou: 'M3 20V9l6 4V9l6 4V4h6v16z', val: 'M4 20V10M10 20V4M16 20v-7M2 20h20', his: 'M12 7v5l3 2M3 12a9 9 0 109-9 9 9 0 00-7 3.3M3 4v4h4', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4', x: 'M6 6l12 12M18 6L6 18', out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10' };
const ic = (k) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[k]}"></path></svg>`;
const X = (a, label = 'Fermer') => `<button class="x" data-a="${a}" aria-label="${label}">${ic('x')}</button>`;

// ---------- serveur ----------
async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && path !== '/api/login') { S.data = null; await showLogin(); throw new Error(j.error || 'Session expirée.'); }
  if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
  return j;
}
async function act(type, payload = {}, opt = {}) {
  try {
    const r = await api('/api/act', { type, ...payload });
    if (r.data) S.data = r.data;
    if (r.msg && !opt.quiet) toast(r.msg, r.undo);
    if (opt.then) opt.then(r);
    render();
    return r;
  } catch (e) { toast(e.message, null, true); render(); return null; }
}
let tmr;
function toast(msg, undo, err) { clearTimeout(tmr); S.toast = { msg, undo, err }; tmr = setTimeout(() => { S.toast = null; render(); }, err ? 10000 : 8000); }

// ---------- données dérivées ----------
let D = {};
function derive() {
  const d = S.data;
  const fam = new Map(d.families.map((f) => [f.id, f])), sup = new Map(d.suppliers.map((s) => [s.id, s])), lab = new Map(d.labs.map((l) => [l.id, l]));
  const arts = d.articles.map((a) => {
    const f = fam.get(a.family_id) || { name: 'Sans famille', color: '#9aa5b1' };
    const cv = a.conso > 0 ? Math.floor(a.stock / a.conso * 30) : Infinity;
    const lo = a.active && a.stock <= a.threshold;
    const good = a.lots.filter((l) => !l.blocked && (!l.expiry || days(l.expiry) >= 0));
    const next = good.find((l) => l.expiry);
    return {
      ...a, f, c: f.color, famN: f.name, supN: (sup.get(a.supplier_id) || {}).name || '', cv, lo,
      lvl: Math.min(100, a.stock / ((a.threshold || 0.5) * 2) * 100), next,
      couv: a.stock <= 0 ? 'Rupture' : cv === Infinity ? 'Pas de conso' : cv > 90 ? '+ de 3 mois' : cv + (cv > 1 ? ' jours' : ' jour'),
      sCls: a.stock <= 0 ? 'bad' : lo ? 'warn' : '',
    };
  });
  const byId = new Map(arts.map((a) => [a.id, a]));
  D = { fam, sup, lab, arts, byId, active: arts.filter((a) => a.active), drafts: new Map(d.drafts.map((x) => [x.article_id, x.qty])) };
  D.low = D.active.filter((a) => a.lo).sort((a, b) => a.stock / (a.threshold || 1) - b.stock / (b.threshold || 1) || a.cv - b.cv);
  D.todo = D.low.filter((a) => !a.onOrder && !D.drafts.has(a.id));
  D.lots = [];
  for (const a of D.active) for (const l of a.lots) if (l.expiry) D.lots.push({ ...l, a });
  D.lots.sort((x, y) => (x.expiry < y.expiry ? -1 : 1));
  D.soon = D.lots.filter((l) => days(l.expiry) <= 45);
  D.pending = d.orders.filter((o) => o.status === 'envoyee' || o.status === 'partielle');
}
const sq = (q) => (q === 0 ? '' : (q > 0 ? '+' : '−') + N(Math.abs(q)));
const art = (id) => D.byId.get(id) || { name: 'Article supprimé', unit: '', c: '#999', lots: [], stock: 0 };
const tube = (a, cls = '') => `<span class="tube ${cls}"><span class="cap" style="background:${a.c}"></span><span class="gl"><i style="height:${a.lvl}%;background:${a.c}"></i><u></u></span></span>`;
const match = (a, q) => { const k = norm(q).trim(); if (!k) return true; return norm(a.name).includes(k) || norm(a.code).includes(k) || (a.barcode && a.barcode.includes(q.trim())) || a.lots.some((l) => norm(l.lot).includes(k)); };

// Lecture d'un code-barres GS1 (01 GTIN, 17 péremption, 10 lot)
function gs1(raw) {
  let s = String(raw || '').trim().replace(/^\][A-Za-z]\d/, '');
  const out = {};
  if (s.includes('(')) { const re = /\((\d{2,4})\)([^(]*)/g; let m; while ((m = re.exec(s))) out[m[1]] = m[2].trim(); }
  else if (/^\d{16,}/.test(s) && s.startsWith('01')) {
    const fixed = { '01': 14, '17': 6, '11': 6, '15': 6, '13': 6 };
    let i = 0;
    while (i < s.length) {
      const ai = s.substr(i, 2); i += 2;
      if (fixed[ai]) { out[ai] = s.substr(i, fixed[ai]); i += fixed[ai]; }
      else if (ai === '10' || ai === '21') { let j = s.indexOf('\x1d', i); if (j < 0) { const k = s.slice(i).search(/(17|11)\d{6}$/); j = k > 0 ? i + k : s.length; } out[ai] = s.slice(i, j); i = j + (s[j] === '\x1d' ? 1 : 0); }
      else break;
    }
  } else return null;
  const r = {};
  if (out['01']) r.gtin = out['01'];
  if (out['10']) r.lot = out['10'].replace(/\x1d/g, '');
  const e = out['17'] || out['15'];
  if (e && /^\d{6}$/.test(e)) { let dd = e.slice(4, 6); const y = 2000 + +e.slice(0, 2), m = e.slice(2, 4); if (dd === '00') dd = String(new Date(y, +m, 0).getDate()); r.expiry = `${y}-${m}-${dd}`; }
  return r.gtin || r.lot || r.expiry ? r : null;
}
function findByScan(raw) {
  const s = String(raw).trim(); if (!s) return null;
  const g = gs1(s);
  const a = D.active.find((x) => x.code === s || (x.barcode && (x.barcode === s || (g && g.gtin && (x.barcode === g.gtin || x.barcode === g.gtin.replace(/^0/, ''))))));
  return a ? { a, g } : null;
}

// ---------- connexion ----------
async function showLogin() {
  try { const r = await (await fetch('/api/users')).json(); S.login = { users: r.users, labName: r.labName, uid: r.users.length === 1 ? r.users[0].id : S.login.uid, pin: '', err: '' }; } catch (e) { S.login.err = 'Le serveur ne répond pas. Relancez Stock Labo.'; }
  S.data = null; render();
}
function loginView() {
  const L = S.login;
  return `<div class="login"><form class="box" data-f="login">
    <div><h1>${esc(L.labName || 'Stock Labo')}</h1><p class="mut">Choisissez votre nom, puis tapez votre code.</p></div>
    <div class="users">${L.users.map((u) => `<button type="button" class="${L.uid === u.id ? 'on' : ''}" data-a="pickUser" data-id="${u.id}">${esc(u.name)}</button>`).join('')}</div>
    <label class="fld">Code<input class="in" id="pin" type="password" inputmode="numeric" autocomplete="off" value="${esc(L.pin)}" data-b="login.pin"></label>
    ${L.err ? `<p class="bad" role="alert">${esc(L.err)}</p>` : ''}
    <button class="btn p" ${L.uid ? '' : 'disabled'}>Se connecter</button>
    <p class="sm mut">Premier lancement : compte « Administrateur », code 0000.</p>
  </form></div>`;
}
async function doLogin() {
  const L = S.login;
  try {
    const r = await api('/api/login', { userId: L.uid, pin: L.pin });
    await load();
    if (r.defaultPin) openPinChange(true);
  } catch (e) { L.err = e.message; L.pin = ''; render(); }
}
async function load() { S.data = await api('/api/data'); render(); }

// ---------- navigation ----------
const NAV = [
  ['', [['home', "Aujourd'hui", '']]],
  ['Stock', [['art', 'Articles', ''], ['per', 'Péremptions', ''], ['inv', 'Inventaire', 'inventaire'], ['val', 'Estimation du stock', 'voir_couts']]],
  ['Mouvements', [['sor', 'Sorties et retours', 'sortie'], ['cmd', 'Commandes', 'commandes'], ['liv', 'Livraisons', 'livraisons'], ['ech', 'Échanges', 'echanges'], ['his', 'Historique', '']]],
  ['Gestion', [['reg', 'Règlements', 'reglements+voir_couts'], ['fou', 'Fournisseurs', 'fournisseurs'], ['set', 'Réglages', '']]],
];
function go(v, extra) {
  S.view = v; S.q = ''; S.modal = null; S.det = null;
  Object.assign(S, extra || {});
  if (v === 'his') loadHistory();
  render(); const b = $('.body'); if (b) b.scrollTop = 0;
}
function shell(inner) {
  const badge = { art: D.todo.length, per: D.soon.length, liv: D.pending.length };
  const qRes = S.q ? D.active.filter((a) => match(a, S.q)).slice(0, 8) : [];
  const qLots = []; if (S.q.trim().length >= 2) { const k = norm(S.q.trim()); for (const a of D.active) for (const l of a.lots) if (norm(l.lot).includes(k)) qLots.push({ l, a }); }
  return `<div class="app">
  <nav class="side" aria-label="Navigation">
    <div class="brand">${esc(S.data.settings.labName)}<span>Gestion du stock</span></div>
    ${NAV.map(([t, items]) => { const vis = items.filter((i) => can(i[2])); return vis.length ? `${t ? `<div class="grp">${t}</div>` : ''}${vis.map(([k, l]) => `<button class="${S.view === k ? 'on' : ''}" data-a="nav" data-v="${k}">${ic(k)}<span>${l}</span>${badge[k] ? `<em>${badge[k]}</em>` : ''}</button>`).join('')}` : ''; }).join('')}
    <div class="me"><b>${esc(S.data.me.name)}</b>${esc(roleName(S.data.me.role))}<div class="row" style="margin-top:8px"><button class="lnk" style="color:#fff" data-a="logout">Se déconnecter</button></div></div>
  </nav>
  <div class="main">
    <header class="top">
      <div class="find">
        <input class="in" type="search" id="q" aria-label="Chercher un article" placeholder="Chercher un article, un code, un lot, ou scanner" value="${esc(S.q)}" data-b="q" data-r autocomplete="off">
        ${S.q ? `<div class="drop">${qLots.slice(0, 4).map(({ l, a }) => `<button data-a="openLot" data-id="${l.id}"><span class="tag ${l.blocked ? 'red' : 'blue'}">Lot</span><span><b>${esc(l.lot)}</b><br><span class="sm mut">${esc(a.name)}, ${U(l.qty, a.unit)}${l.expiry ? ', ' + FD(l.expiry) : ''}</span></span></button>`).join('')}${qRes.map((a, i) => `<button class="${i === 0 ? 'hi' : ''}" data-a="openArt" data-id="${a.id}">${tube(a)}<span><b>${esc(a.name)}</b><br><span class="sm mut">${esc(a.code)}, ${U(a.stock, a.unit)} en stock</span></span></button>`).join('') || '<div class="empty"><p class="b">Aucun article trouvé</p><p class="mut">Vérifiez le code, ou essayez un mot plus court.</p></div>'}</div>` : ''}
      </div>
      <div style="flex:1" class="hs"></div>
      ${can('livraisons') ? '<button class="btn" data-a="nav" data-v="liv">Réceptionner</button>' : ''}
      ${can('sortie') ? '<button class="btn p" data-a="newSlip">Sortir du stock</button>' : ''}
    </header>
    <main class="body"><div class="pg">${inner}</div></main>
  </div></div>`;
}

// ---------- Aujourd'hui ----------
function vHome() {
  const t = D.todo.length, s = D.soon.length;
  const mv = S.data.movements.slice(0, 6);
  return `<div class="hd"><div><h1>${t ? plural(t, 'article à commander', 'articles à commander') : 'Rien à commander'}, ${s ? plural(s, 'lot à surveiller', 'lots à surveiller') : 'aucun lot à surveiller'}</h1>
    <p class="mut">${new Date(S.data.today).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
    ${can('commandes') ? `<button class="btn p" data-a="prepare">${t ? 'Préparer la commande' : 'Voir les commandes'}</button>` : ''}</div>
  <section class="col"><div class="hd"><h2>Les prochains à manquer</h2><p class="sm mut">Le trait noir marque le seuil. Touchez un tube pour voir l'article.</p></div>
  ${D.low.length ? `<div class="rack">${D.low.slice(0, 12).map((a) => `<button data-a="openArt" data-id="${a.id}"><span class="bar" style="top:58px"></span><span class="bar" style="top:132px"></span>${tube(a)}<strong class="${a.sCls}">${a.couv}</strong><span class="nm">${esc(a.name)}</span>${a.onOrder ? '<span class="tag blue">En commande</span>' : D.drafts.has(a.id) ? '<span class="tag">Dans le panier</span>' : ''}</button>`).join('')}</div>`
    : `<div class="empty"><p class="b">Tout est au-dessus du seuil</p><p class="mut">${D.active.length ? 'Rien ne risque de manquer pour le moment.' : 'Ajoutez vos articles dans Articles, ou importez-les depuis ForLab dans Réglages.'}</p></div>`}</section>
  <div class="two">
    <section><div class="hd"><h2>Lots à utiliser ou retirer</h2><button class="lnk" data-a="nav" data-v="per">Toutes les péremptions</button></div>
    <div>${D.soon.slice(0, 7).map(lotRow).join('') || '<div class="empty"><p class="b">Aucun lot proche de la date</p><p class="mut">Rien ne périme dans les 45 prochains jours.</p></div>'}</div></section>
    <section>${can('livraisons') ? `<h2>Livraisons attendues</h2><div>${D.pending.slice(0, 5).map((o) => `<div class="li"><div class="g"><div class="b">${esc((D.sup.get(o.supplier_id) || {}).name)}</div><div class="sm mut">Commande ${esc(o.no)}, ${plural(o.lines.length, 'article', 'articles')}</div></div><button class="btn s" data-a="receive" data-id="${o.id}">Réceptionner</button></div>`).join('') || '<div class="empty"><p class="b">Rien en attente</p><p class="mut">Les commandes enregistrées s\'affichent ici.</p></div>'}</div>` : ''}
    <h2 style="margin-top:12px">Derniers mouvements</h2><div>${mv.map(mvRow).join('') || '<p class="mut">Aucun mouvement pour le moment.</p>'}</div></section>
  </div>`;
}
function mvRow(m) { return `<div class="li"><div class="g">${esc(art(m.article_id).name)}<div class="sm mut">${KIND[m.kind] || m.kind}${m.note ? ', ' + esc(m.note) : ''} · ${FDT(m.at)}${m.user ? ', ' + esc(m.user) : ''}</div></div><span class="b ${m.qty > 0 ? 'ok' : ''}">${sq(m.qty)}</span></div>`; }
function lotRow(l) {
  const bad = days(l.expiry) < 0;
  return `<div class="li"><span class="dot" style="background:${l.a.c}"></span><div class="g"><div class="b">${esc(l.a.name)}</div><div class="sm mut">Lot ${esc(l.lot)}, ${U(l.qty, l.a.unit)}</div></div><span class="${eCls(l.expiry)}">${when(l.expiry)}</span>
  ${bad ? `${can('sortie+sortie_perime') ? `<button class="btn s" data-a="toSlip" data-id="${l.a.id}" data-lot="${l.id}">Sortir</button>` : ''}${can('lots_retirer') ? `<button class="btn s" data-a="retireLot" data-id="${l.id}">Retirer</button>` : ''}` : can('sortie') ? `<button class="btn s" data-a="toSlip" data-id="${l.a.id}" data-lot="${l.id}">Sortir</button>` : ''}</div>`;
}

// ---------- Articles ----------
function artList() {
  const F = S.art;
  const sorts = { nom: (x, y) => x.name.localeCompare(y.name, 'fr'), stock: (x, y) => x.stock - y.stock, couv: (x, y) => (x.stock > 0) - (y.stock > 0) || x.cv - y.cv || x.name.localeCompare(y.name, 'fr'), sup: (x, y) => (x.supN || '~').localeCompare(y.supN || '~', 'fr') || x.name.localeCompare(y.name, 'fr') };
  const base = F.archived ? D.arts.filter((a) => !a.active) : D.active;
  return base.filter((a) => (!F.fam || a.family_id === +F.fam) && (!F.sup || (F.sup === '0' ? !a.supplier_id : a.supplier_id === +F.sup)) && (F.st === 'low' ? a.lo : F.st === 'out' ? a.stock <= 0 : F.st === 'ok' ? !a.lo : F.st === 'exp' ? a.expired > 0 : F.st === 'noprice' ? !(a.price > 0) : true)).sort((x, y) => sorts[F.sort](x, y) * F.dir);
}
function artTabs() { const t = S.art.tab === 'lot'; return `<div class="row"><button class="chip ${t ? '' : 'on'}" data-a="artTab" data-k="art">Articles</button><button class="chip ${t ? 'on' : ''}" data-a="artTab" data-k="lot">Lots</button></div>`; }
function vLots() {
  const q = S.lotq.trim();
  const inStock = []; for (const a of D.active) for (const l of a.lots) inStock.push({ ...l, a });
  const rows = q ? (S.lotRes || []).map((l) => ({ ...l, a: art(l.article_id) })) : inStock.sort((x, y) => (!!y.blocked - !!x.blocked) || ((x.expiry || '9999') < (y.expiry || '9999') ? -1 : 1));
  const nb = inStock.filter((l) => l.blocked).length;
  return `${artTabs()}<div class="hd"><div><h1>Lots</h1><p class="mut">${q ? 'Recherche dans tous les lots, même ceux déjà épuisés.' : `${plural(inStock.length, 'lot en stock', 'lots en stock')}${nb ? `, dont <b class="bad">${nb} bloqué${nb > 1 ? 's' : ''}</b>` : ''}.`}</p></div></div>
  <input class="in" id="lotq" style="max-width:520px" placeholder="N° de lot (ou scannez la boîte)" value="${esc(S.lotq)}" data-b="lotq" data-r autocomplete="off">
  ${q && S.lotRes === null ? '<p class="mut">Recherche…</p>' : rows.length ? `<div class="wrap"><table class="t"><thead><tr><th style="width:22%">Lot</th><th style="width:36%">Article</th><th>Reste</th><th>Péremption</th><th class="r"></th></tr></thead><tbody>${rows.slice(0, 400).map((l) => `<tr><td><button class="art" data-a="openLot" data-id="${l.id}"><span class="n">${esc(l.lot)}</span></button>${l.blocked ? '<span class="tag red">Bloqué</span>' : ''}</td><td>${esc(l.a.name)}<br><span class="sm mut">${esc(l.a.code || '')}</span></td><td>${l.qty > 0 ? U(l.qty, l.a.unit) : '<span class="mut">Épuisé</span>'}</td><td><span class="${l.qty > 0 ? eCls(l.expiry) : 'mut'}">${l.expiry ? FD(l.expiry) : '—'}</span></td><td class="r"><button class="btn s" data-a="openLot" data-id="${l.id}">Voir le lot</button></td></tr>`).join('')}</tbody></table></div>`
  : `<div class="empty"><p class="b">${q ? 'Aucun lot trouvé' : 'Aucun lot en stock'}</p>${q ? '<p class="mut">Vérifiez le numéro, ou tapez seulement une partie.</p>' : ''}</div>`}`;
}
let lotT;
function searchLots() { clearTimeout(lotT); const q = S.lotq.trim(); if (!q) { S.lotRes = []; return; } S.lotRes = null; lotT = setTimeout(async () => { try { const r = await api('/api/lot?q=' + encodeURIComponent(q)); if (S.lotq.trim() === q) { S.lotRes = r; render(); } } catch (e) {} }, 250); }
async function openLot(id) { S.det = null; S.modal = null; S.q = ''; S.lot = { id, d: null }; render(); try { const r = await api('/api/lot?id=' + id); if (S.lot && S.lot.id === id) { S.lot.d = r[0] || false; render(); } } catch (e) { S.lot = null; render(); } }
function lotView() {
  const L = S.lot, l = L.d;
  if (!l) return `<button class="scr" data-a="close" aria-label="Fermer"></button><aside class="dr" role="dialog" aria-modal="true"><div class="row" style="justify-content:space-between"><h2>Lot</h2>${X('close')}</div><p class="mut">${l === false ? 'Lot introuvable.' : 'Chargement…'}</p></aside>`;
  const a = art(l.article_id); const bad = l.expiry && days(l.expiry) < 0;
  const recv = l.received.reduce((t, x) => t + x.qty, 0);
  return `<button class="scr" data-a="close" aria-label="Fermer"></button><aside class="dr" role="dialog" aria-modal="true" aria-label="Fiche du lot">
  <div class="row" style="justify-content:space-between;flex-wrap:nowrap;align-items:flex-start"><div><p class="sm mut">Lot</p><h2 style="font-size:26px">${esc(l.lot)}</h2><button class="lnk" style="padding:0" data-a="openArt" data-id="${a.id}">${esc(a.name)}</button></div>${X('close')}</div>
  ${l.blocked ? `<div class="note" style="background:#fbe3ea;border-color:#e6a5bc"><b class="bad">Lot bloqué</b> depuis le ${FDT(l.blocked_at)}<div class="sm">${esc(l.blocked)}</div><div class="sm mut">Il ne peut pas sortir du stock tant qu'il est bloqué.</div></div>` : ''}
  <div class="f2"><div><span class="sm mut">Reste en stock</span><div class="b" style="font-size:24px">${U(l.qty, a.unit)}</div></div><div><span class="sm mut">Péremption</span><div class="b ${eCls(l.expiry)}" style="font-size:24px">${l.expiry ? FD(l.expiry) : '—'}</div></div></div>
  <p class="sm mut">${recv ? `Reçu ${U(recv, a.unit)}, ` : ''}sorti ou prêté ${U(l.used, a.unit)}.</p>
  <div class="row">${can('lots_retirer') ? (l.blocked ? `<button class="btn p" data-a="lotUnblock" data-id="${l.id}">Débloquer</button>` : `<button class="btn d" data-a="lotBlock" data-id="${l.id}">Bloquer ce lot</button>`) : ''}${!l.blocked && l.qty > 0 && can('sortie') && (!bad || can('sortie_perime')) ? `<button class="btn" data-a="toSlip" data-id="${a.id}" data-lot="${l.id}">Sortir</button>` : ''}${can('articles') ? `<button class="btn" data-a="editLot" data-id="${l.id}">Corriger</button>` : ''}${l.qty > 0 && can('lots_retirer') ? `<button class="btn" data-a="retireLot" data-id="${l.id}">Retirer du stock</button>` : ''}</div>
  <div class="col"><h3>Provenance</h3>${l.received.length ? `<div>${l.received.map((x) => `<div class="li"><div class="g"><b>${esc(x.sup || 'Fournisseur inconnu')}</b><div class="sm mut">Reçu le ${FD(x.at)}${x.ono ? ', commande ' + esc(x.ono) : ''}${x.invoice_no ? ', facture ' + esc(x.invoice_no) : ''}${x.price != null && $$() ? ', ' + DH(x.price) + ' HT l\'unité' : ''}</div></div><span class="b">${U(x.qty, a.unit)}</span></div>`).join('')}</div>` : '<p class="mut sm">Pas de livraison enregistrée pour ce lot (import, inventaire ou emprunt).</p>'}</div>
  <div class="col"><h3>Où il est allé</h3>${l.movements.length ? `<div>${l.movements.slice().reverse().map((m) => `<div class="li"><div class="g">${KIND[m.kind] || m.kind}${m.ref ? ' · ' + esc(m.ref) : ''}<div class="sm mut">${FDT(m.at)}${m.user ? ', ' + esc(m.user) : ''}${m.note && !m.ref ? ', ' + esc(m.note) : ''}</div></div><span class="b ${m.qty > 0 ? 'ok' : ''}">${sq(m.qty)}</span></div>`).join('')}</div>` : '<p class="mut sm">Aucun mouvement enregistré.</p>'}</div>
  </aside>`;
}
function vArt() {
  const F = S.art;
  const base = F.archived ? D.arts.filter((a) => !a.active) : D.active;
  const list = artList();
  const CA = can('articles'), sel = F.sel; for (const i of [...sel]) if (!D.byId.has(i)) sel.delete(i);
  const allSel = list.length && list.every((a) => sel.has(a.id));
  const ar = (k) => (F.sort === k ? (F.dir > 0 ? ' ↑' : ' ↓') : '');
  const chips = [['', 'Tous'], ['low', 'Sous le seuil'], ['out', 'En rupture'], ['ok', 'Stock suffisant'], ['exp', 'Avec périmés'], ...($$() ? [['noprice', 'Sans prix']] : [])];
  const shown = list.slice(0, 400);
  if (F.tab === 'lot') return vLots();
  return `${artTabs()}<div class="hd"><div><h1>Articles</h1><p class="mut">${N(list.length)} sur ${N(base.length)}${F.sort === 'couv' ? ', les plus urgents en premier' : ''}</p></div>
    <div class="row">${can('export+voir_couts') ? '<a class="btn" href="/api/export?kind=articles">Exporter (Excel)</a>' : ''}${can('articles') ? '<button class="btn p" data-a="newArt">Nouvel article</button>' : ''}</div></div>
  <div class="col">
    <div class="row">${chips.map(([k, l]) => `<button class="chip ${F.st === k ? 'on' : ''}" data-a="setF" data-k="st" data-val="${k}">${l}</button>`).join('')}</div>
    <div class="row">${S.data.families.filter((f) => f.active).map((f) => `<button class="chip ${+F.fam === f.id ? 'on' : ''}" data-a="setF" data-k="fam" data-val="${+F.fam === f.id ? '' : f.id}"><span class="dot" style="background:${f.color}"></span>${esc(f.name)}</button>`).join('')}</div>
    <div class="row"><select class="in s" style="width:auto" data-b="art.sup" data-r aria-label="Fournisseur"><option value="">Tous les fournisseurs</option><option value="0" ${F.sup === '0' ? 'selected' : ''}>Sans fournisseur</option>${S.data.suppliers.filter((s) => s.active).map((s) => `<option value="${s.id}" ${+F.sup === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
    <label class="chk sm"><input type="checkbox" data-b="art.archived" data-r ${F.archived ? 'checked' : ''}> Voir les articles archivés</label></div>
  </div>
  ${CA && sel.size ? `<div class="note row" style="position:sticky;top:-26px;z-index:4"><b>${plural(sel.size, 'article sélectionné', 'articles sélectionnés')}</b>
    <select class="in s" style="width:auto" id="bulkSup" aria-label="Fournisseur"><option value="-">Fournisseur…</option><option value="">Aucun</option>${S.data.suppliers.filter((s) => s.active).map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select><button class="btn s" data-a="bulkSup">Attribuer</button>
    <select class="in s" style="width:auto" id="bulkFam" aria-label="Famille"><option value="-">Famille…</option>${S.data.families.filter((f) => f.active).map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select><button class="btn s" data-a="bulkFam">Déplacer</button>
    <button class="lnk" data-a="selNone">Tout désélectionner</button></div>` : ''}
  ${list.length ? `<div class="wrap"><table class="t"><thead><tr>
    ${CA ? `<th style="width:36px"><input type="checkbox" aria-label="Tout sélectionner" data-a="selAll" ${allSel ? 'checked' : ''} style="width:18px;height:18px"></th>` : ''}
    <th style="width:36%"><button data-a="sort" data-k="nom">Article${ar('nom')}</button></th>
    <th style="width:15%"><button data-a="sort" data-k="stock">En stock${ar('stock')}</button></th>
    <th style="width:14%"><button data-a="sort" data-k="couv">Tient encore${ar('couv')}</button></th>
    <th class="hs" style="width:13%">Péremption</th><th class="r" style="width:20%"></th></tr></thead><tbody>
    ${shown.map((a) => `<tr>${CA ? `<td><input type="checkbox" aria-label="Sélectionner ${esc(a.name)}" data-a="selTog" data-id="${a.id}" ${sel.has(a.id) ? 'checked' : ''} style="width:18px;height:18px"></td>` : ''}<td><button class="art" data-a="openArt" data-id="${a.id}">${tube(a)}<span><span class="n">${esc(a.name)}</span><span class="sm mut">${esc(a.code)}, ${esc(a.famN)}${a.supN ? ', ' + esc(a.supN) : ''}</span></span></button></td>
      <td><span class="${a.sCls}">${U(a.stock, a.unit)}</span><br><span class="sm mut">seuil ${N(a.threshold)}${a.expired ? `, <span class="bad">${N(a.expired)} périmé${a.expired > 1 ? 's' : ''}</span>` : ''}${a.blocked ? `, <span class="bad">${N(a.blocked)} bloqué${a.blocked > 1 ? 's' : ''}</span>` : ''}</span></td>
      <td><span class="${a.sCls}">${a.couv}</span>${a.onOrder ? '<br><span class="tag blue">En commande</span>' : ''}</td>
      <td class="hs"><span class="${a.next ? eCls(a.next.expiry) : 'mut'}">${a.next ? FD(a.next.expiry) : a.lots.length ? '—' : 'Pas de lot'}</span></td>
      <td class="r"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap;gap:8px">${a.active ? `${can('sortie') ? `<button class="btn s" data-a="toSlip" data-id="${a.id}" ${a.stock > 0 ? '' : 'disabled'}>Sortir</button>` : ''}${can('commandes') ? `<button class="btn s" data-a="toOrder" data-id="${a.id}">Commander</button>` : ''}` : (can('articles') ? `<button class="btn s" data-a="restoreArt" data-id="${a.id}">Réactiver</button>` : '')}</div></td></tr>`).join('')}
  </tbody></table></div>${list.length > shown.length ? `<p class="mut">${N(list.length - shown.length)} articles de plus : affinez avec les filtres ou la recherche.</p>` : ''}`
  : `<div class="empty"><p class="b">${base.length ? 'Aucun article avec ces filtres' : 'Aucun article pour le moment'}</p>${base.length ? '<button class="lnk" data-a="clearF">Effacer les filtres</button>' : can('articles') ? '<p class="mut">Créez-en un avec « Nouvel article », ou importez votre liste ForLab dans Réglages.</p>' : ''}</div>`}`;
}

function detView() {
  const a = art(S.det);
  const lots = a.lots;
  const firstGood = lots.find((l) => !l.blocked && (!l.expiry || days(l.expiry) >= 0));
  const mv = S.detMv;
  return `<button class="scr" data-a="close" aria-label="Fermer"></button><aside class="dr" role="dialog" aria-modal="true" aria-label="Fiche article">
  <div class="row" style="justify-content:space-between;flex-wrap:nowrap;align-items:flex-start"><div><h2 style="font-size:24px">${esc(a.name)}</h2><p class="mut">${esc(a.code)}, ${esc(a.famN)}${a.active ? '' : ', archivé'}</p></div>${X('close')}</div>
  <div class="row" style="gap:24px;flex-wrap:nowrap">${tube(a, 'rk')}<div class="col"><div><div style="font-size:30px;line-height:1.1" class="b">${U(a.stock, a.unit)}</div>
    <div class="${a.sCls}">${a.stock <= 0 ? 'En rupture' : a.lo ? 'Sous le seuil, tient encore ' + a.couv : a.cv === Infinity ? 'Aucune sortie ces 3 derniers mois' : 'Tient encore ' + a.couv}</div>
    <div class="sm mut">${a.conso ? N(a.conso) + ' utilisés par mois en moyenne' : 'Pas encore de consommation mesurée'}${a.onOrder ? `, ${N(a.onOrder)} en commande` : ''}</div>
    ${a.expired ? `<div class="sm bad">${U(a.expired, a.unit)} périmé${a.expired > 1 ? 's' : ''} encore en stock</div>` : ''}${a.blocked ? `<div class="sm bad">${U(a.blocked, a.unit)} dans un lot bloqué</div>` : ''}</div>
    <div class="row"><span>Seuil</span>${can('articles') ? `<div class="st"><button aria-label="Baisser le seuil" data-a="thr" data-d="-1">−</button><input aria-label="Seuil" value="${N(a.threshold)}" data-a2="thrSet" inputmode="decimal"><button aria-label="Monter le seuil" data-a="thr" data-d="1">+</button></div>` : `<b>${N(a.threshold)}</b>`}</div></div></div>
  ${a.active ? `<div class="row">${can('sortie') ? `<button class="btn p" style="flex:1" data-a="toSlip" data-id="${a.id}" ${a.stock > 0 ? '' : 'disabled'}>Sortir</button>` : ''}${can('commandes') ? `<button class="btn" style="flex:1" data-a="toOrder" data-id="${a.id}">Commander</button>` : ''}${can('articles') ? `<button class="btn" data-a="editArt" data-id="${a.id}">Modifier</button>` : ''}</div>` : (can('articles') ? `<button class="btn" data-a="restoreArt" data-id="${a.id}">Réactiver l'article</button>` : '')}
  <div class="col"><h3>Lots en stock</h3><div>${lots.map((l) => `<div class="li"><div class="g"><button class="lnk" style="min-height:0;padding:0" data-a="openLot" data-id="${l.id}">${esc(l.lot)}</button> ${l.blocked ? '<span class="tag red">Bloqué</span>' : l === firstGood && lots.length > 1 ? '<span class="tag blue">À utiliser d\'abord</span>' : ''}<div class="sm mut">${U(l.qty, a.unit)}${l.expiry ? ', péremption ' + FD(l.expiry) : ''}</div></div><span class="${eCls(l.expiry)}">${when(l.expiry)}</span>
    ${can('articles') ? `<button class="lnk" data-a="editLot" data-id="${l.id}">Corriger</button>` : ''}${can('lots_retirer') ? `<button class="lnk" style="color:#b00f4b" data-a="retireLot" data-id="${l.id}">Retirer</button>` : ''}</div>`).join('') || '<div class="empty">Aucun lot en stock.</div>'}</div></div>
  <div class="col"><h3>Achat</h3><div><div class="tot"><span class="mut">Fournisseur</span><span>${esc(a.supN || 'Non renseigné')}</span></div>${$$() ? `<div class="tot"><span class="mut">Prix d'achat HT</span><span>${DH(a.price)}</span></div><div class="tot"><span class="mut">TVA</span><span>${N(a.vat)} %</span></div>` : ''}${a.barcode ? `<div class="tot"><span class="mut">Code-barres</span><span>${esc(a.barcode)}</span></div>` : ''}</div>${a.notes ? `<p class="sm">${esc(a.notes)}</p>` : ''}</div>
  <div class="col"><h3>Mouvements</h3><div>${mv === null ? '<p class="mut">Chargement…</p>' : mv.length ? mv.slice(0, 40).map((m) => `<div class="li"><div class="g">${KIND[m.kind] || m.kind}${m.note ? ', ' + esc(m.note) : ''}<div class="sm mut">${FDT(m.at)}${m.lot ? ', lot ' + esc(m.lot) : ''}${m.user ? ', ' + esc(m.user) : ''}</div></div><span class="b ${m.qty > 0 ? 'ok' : ''}">${sq(m.qty)}</span></div>`).join('') : '<p class="mut">Aucun mouvement.</p>'}</div></div>
  </aside>`;
}
async function openArt(id) { S.det = id; S.detMv = null; S.q = ''; S.modal = null; render(); try { S.detMv = await api('/api/movements?article=' + id); } catch (e) { S.detMv = []; } if (S.det === id) render(); }

function artForm() {
  const f = S.modal.v;
  return `<button class="scr" data-a="close" aria-label="Fermer"></button><aside class="dr" role="dialog" aria-modal="true" aria-label="Article"><form class="col" style="gap:16px" data-f="artSave">
  <div class="row" style="justify-content:space-between"><h2 style="font-size:24px">${f.id ? "Modifier l'article" : 'Nouvel article'}</h2>${X('close')}</div>
  <label class="fld">Désignation<input class="in" id="f-name" value="${esc(f.name)}" data-b="modal.v.name" required></label>
  <div class="f2"><label class="fld">Code<input class="in" value="${esc(f.code)}" data-b="modal.v.code" placeholder="Automatique si vide"></label><label class="fld">Code-barres<input class="in" value="${esc(f.barcode)}" data-b="modal.v.barcode" placeholder="Scannez une boîte"></label></div>
  <div class="col" style="gap:8px"><span class="b sm">Famille</span><div class="row">${S.data.families.filter((x) => x.active || x.id === +f.family_id).map((x) => `<button type="button" class="chip ${+f.family_id === x.id ? 'on' : ''}" data-a="formFam" data-id="${x.id}"><span class="dot" style="background:${x.color}"></span>${esc(x.name)}</button>`).join('')}</div></div>
  <div class="f2"><label class="fld"><span class="row" style="justify-content:space-between">Fournisseur${can('fournisseurs') ? '<button type="button" class="lnk" style="min-height:0" data-a="supQuick">+ Nouveau</button>' : ''}</span><select class="in" data-b="modal.v.supplier_id"><option value="">Aucun</option>${S.data.suppliers.filter((s) => s.active || s.id === +f.supplier_id).map((s) => `<option value="${s.id}" ${+f.supplier_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
  <label class="fld">Unité<input class="in" list="units" value="${esc(f.unit)}" data-b="modal.v.unit"></label>
  <label class="fld">Seuil d'alerte<input class="in" inputmode="decimal" value="${esc(f.threshold)}" data-b="modal.v.threshold"></label>
  ${$$() ? `<label class="fld">Prix d'achat HT (DH)<input class="in" inputmode="decimal" value="${esc(f.price)}" data-b="modal.v.price"></label>` : ''}
  <label class="fld">TVA (%)<input class="in" inputmode="decimal" value="${esc(f.vat)}" data-b="modal.v.vat"></label></div>
  <datalist id="units">${Object.keys(PLUR).map((u) => `<option value="${u}">`).join('')}</datalist>
  <label class="chk"><input type="checkbox" data-b="modal.v.track_expiry" ${f.track_expiry ? 'checked' : ''}> Suivre la date de péremption</label>
  <label class="fld">Notes<textarea class="in" data-b="modal.v.notes">${esc(f.notes)}</textarea></label>
  <div class="row"><button class="btn p" style="flex:1">Enregistrer l'article</button>${f.id ? '<button type="button" class="btn d" data-a="delArt">Supprimer</button>' : ''}</div>
  </form></aside>`;
}

// ---------- Sorties et retours ----------
function slipLines() {
  const R = S.sor.mode === 'R';
  return S.sor.lines.map((l, i) => {
    const a = art(l.article_id);
    let txt = '';
    if (R) txt = l.lot_id ? 'Revient dans le lot ' + ((a.lots.find((x) => x.id === +l.lot_id) || {}).lot || '') : 'Revient dans le lot en cours';
    else if (l.lot_id) { const x = a.lots.find((y) => y.id === +l.lot_id); txt = x ? `Lot ${x.lot} (${U(x.qty, a.unit)})` : 'Lot vide'; }
    else { let r = l.qty; txt = a.lots.filter((x) => !x.blocked && (!x.expiry || days(x.expiry) >= 0)).filter((x) => { if (r <= 0) return false; r -= x.qty; return true; }).map((x) => 'Lot ' + x.lot + (x.expiry ? ', périme ' + when(x.expiry).toLowerCase() : '')).join(' puis '); }
    return { ...l, a, i, txt };
  });
}
function vSor() {
  const F = S.sor;
  if (!can('sortie') && can('echanges')) F.mode = 'P';
  const R = F.mode === 'R', P = F.mode === 'P';
  const benches = S.data.benches, labs = S.data.labs.filter((l) => l.active);
  if (!F.bench && benches.length) F.bench = benches[0].name;
  if (P && !labs.some((l) => l.id === +F.lab) && labs[0]) F.lab = labs[0].id;
  const pick = D.active.filter((a) => (R || a.stock > 0 || (can('sortie_perime') && a.expired > 0)) && match(a, F.bq)).sort((x, y) => y.conso - x.conso || x.name.localeCompare(y.name, 'fr')).slice(0, 40);
  const lines = slipLines();
  return `<div class="hd"><div><h1>${P ? 'Prêt à un laboratoire' : R ? 'Retour en stock' : 'Sortir du stock'}</h1><p class="mut">${P ? "Le stock sort et l'échange est suivi dans Échanges, jusqu'à ce que le labo vous le rende." : R ? "Remettez en stock ce qui n'a pas servi." : 'Le lot qui périme en premier est choisi automatiquement.'}</p></div>
    <div class="row">${can('sortie') ? `<button class="chip ${F.mode === 'S' ? 'on' : ''}" data-a="sorMode" data-m="S">Sortie</button><button class="chip ${R ? 'on' : ''}" data-a="sorMode" data-m="R">Retour en stock</button>` : ''}${can('echanges') ? `<button class="chip ${P ? 'on' : ''}" data-a="sorMode" data-m="P">Prêt à un labo</button>` : ''}</div></div>
  <div class="two"><section>
    <input class="in" id="bq" aria-label="Chercher un article à ajouter" placeholder="Scanner un code-barres ou taper un nom, puis Entrée" value="${esc(F.bq)}" data-b="sor.bq" data-r autocomplete="off">
    <div class="pick">${pick.map((a) => `<button data-a="addSlip" data-id="${a.id}">${tube(a)}<span style="flex:1"><b>${esc(a.name)}</b><br><span class="sm mut">${U(a.stock, a.unit)} en stock</span></span><span class="tag blue">Ajouter</span></button>`).join('') || `<div class="empty"><p class="b">Aucun article</p><p class="mut">${F.bq ? 'Rien ne correspond à cette recherche.' : 'Aucun article en stock.'}</p></div>`}</div>
  </section>
  <section class="paper"><h2>${P ? 'Bon de prêt' : R ? 'Bon de retour' : 'Bon de sortie'}</h2>
    ${P ? `<div class="col" style="gap:8px"><span class="sm mut">Prêté à</span><div class="row">${labs.map((l) => `<button class="chip ${+F.lab === l.id ? 'on' : ''}" data-a="setLab" data-id="${l.id}">${esc(l.name)}</button>`).join('')}<button class="lnk" data-a="labNew">+ Ajouter un laboratoire</button></div></div>`
    : `<div class="col" style="gap:8px"><span class="sm mut">${R ? 'Vient de' : 'Pour'}</span><div class="row">${benches.map((b) => `<button class="chip ${F.bench === b.name ? 'on' : ''}" data-a="setBench" data-n="${esc(b.name)}">${esc(b.name)}</button>`).join('') || '<span class="mut sm">Ajoutez des paillasses dans Réglages.</span>'}</div></div>`}
    ${lines.length ? `<div>${lines.map((l) => `<div class="li"><div class="g"><div class="b">${esc(l.a.name)}</div><div class="sm mut">${esc(l.txt)}</div>
      <select class="in s" style="margin-top:6px" data-b="sor.lines.${l.i}.lot_id" data-r aria-label="Lot"><option value="">${R ? 'Lot en cours (automatique)' : 'Automatique : périme en premier'}</option>${l.a.lots.filter((x) => (R || !x.blocked) && (R || can('sortie_perime') || (!x.expiry || days(x.expiry) >= 0))).map((x) => `<option value="${x.id}" ${+l.lot_id === x.id ? 'selected' : ''}>${!R && x.expiry && days(x.expiry) < 0 ? 'PÉRIMÉ · ' : ''}Lot ${esc(x.lot)}, ${U(x.qty, l.a.unit)}${x.expiry ? ', ' + FD(x.expiry) : ''}</option>`).join('')}</select></div>
      <div class="st"><button aria-label="Retirer un" data-a="slipQ" data-i="${l.i}" data-d="-1">−</button><input inputmode="decimal" aria-label="Quantité" value="${N(l.qty)}" data-a2="slipSet" data-i="${l.i}"><button aria-label="Ajouter un" data-a="slipQ" data-i="${l.i}" data-d="1">+</button></div>
      <button class="x" aria-label="Retirer la ligne" data-a="slipDel" data-i="${l.i}">${ic('x')}</button></div>`).join('')}</div>`
      : '<div class="empty"><p class="b">Le bon est vide</p><p class="mut">Choisissez un article dans la liste ou scannez-le.</p></div>'}
    <label class="fld">Remarque (facultatif)<input class="in" value="${esc(F.note)}" data-b="sor.note"></label>
    <button class="btn p" data-a="slipOk" ${lines.length && (!P || labs.length) ? '' : 'disabled'}>${P ? 'Enregistrer le prêt' : R ? 'Valider le retour' : 'Valider la sortie'}</button>
  </section></div>
  ${P ? '' : `<section class="col"><h2>Bons récents</h2>${S.data.slips.length ? `<div class="wrap"><table class="t"><thead><tr><th>N°</th><th>Date</th><th>Paillasse</th><th class="hs">Contenu</th><th class="hs">Par</th><th></th></tr></thead><tbody>
    ${S.data.slips.slice(0, 25).map((s) => `<tr class="${s.cancelled_at ? 'off' : ''}"><td class="b">${esc(s.no)}</td><td>${FDT(s.at)}</td><td>${esc(s.bench)} ${s.kind === 'R' ? '<span class="tag amb">Retour</span>' : ''}${s.cancelled_at ? ' <span class="tag">Annulé</span>' : ''}</td>
      <td class="hs sm">${esc(slipText(s))}</td><td class="hs sm">${esc(s.user || '')}</td>
      <td class="r"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap;gap:6px"><button class="btn s" data-a="printSlip" data-id="${s.id}">Imprimer</button>${!s.cancelled_at && can('sortie_annuler') ? `<button class="btn s d" data-a="cancelSlip" data-id="${s.id}">Annuler</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">Aucun bon pour le moment.</p>'}</section>`}`;
}
function slipText(s) { const m = new Map(); for (const l of s.lines) m.set(l.article_id, (m.get(l.article_id) || 0) + l.qty); return [...m].map(([id, q]) => art(id).name + ' × ' + N(q)).join(', '); }
function addSlip(id, lotId) {
  const a = art(id); const R = S.sor.mode === 'R';
  const ex = S.sor.lines.find((l) => l.article_id === id && (!lotId || +l.lot_id === lotId));
  const max = R ? Infinity : lotId ? (a.lots.find((x) => x.id === lotId) || {}).qty || 0 : a.stock > 0 ? a.stock : can('sortie_perime') ? a.expired : 0;
  if (!R && !lotId && a.stock <= 0 && can('sortie_perime') && a.expired > 0 && !ex) { const exp = a.lots.find((x) => x.expiry && days(x.expiry) < 0); if (exp) lotId = exp.id; }
  const cur = ex ? ex.qty : 0;
  if (cur + 1 > max) { toast(max ? 'Tout le stock disponible est déjà sur le bon.' : `« ${a.name} » est en rupture.`, null, true); return; }
  if (ex) ex.qty = cur + 1; else S.sor.lines.push({ article_id: id, qty: 1, lot_id: lotId || '' });
  S.sor.bq = '';
}

// ---------- Commandes ----------
function vCmd() {
  const drafts = S.data.drafts;
  const supIds = new Set(drafts.map((d) => art(d.article_id).supplier_id || 0));
  const sups = S.data.suppliers.filter((s) => s.active || supIds.has(s.id));
  if (S.cmd.sup === null) S.cmd.sup = [...supIds][0] ?? (sups[0] ? sups[0].id : 0);
  const sid = S.cmd.sup;
  const lines = drafts.filter((d) => (art(d.article_id).supplier_id || 0) === sid).map((d) => ({ ...d, a: art(d.article_id) })).sort((x, y) => x.a.name.localeCompare(y.a.name, 'fr'));
  const ht = lines.reduce((t, l) => t + l.a.price * l.qty, 0), tva = lines.reduce((t, l) => t + l.a.price * l.qty * l.a.vat / 100, 0);
  const pRes = S.cmd.pq ? D.active.filter((a) => match(a, S.cmd.pq)).sort((x, y) => (y.supplier_id === sid) - (x.supplier_id === sid)).slice(0, 8) : [];
  const supName = sid ? (D.sup.get(sid) || {}).name : 'Sans fournisseur';
  const tabs = [...sups.map((s) => [s.id, s.name]), ...(supIds.has(0) ? [[0, 'Sans fournisseur']] : [])];
  return `<div class="hd"><div><h1>Commandes</h1><p class="mut">Les quantités proposées couvrent deux mois de consommation. Changez-les si besoin.</p></div><button class="btn" data-a="suggest">Ajouter les articles sous le seuil</button></div>
  ${tabs.length ? `<div class="row">${tabs.map(([id, n]) => { const c = drafts.filter((d) => (art(d.article_id).supplier_id || 0) === id).length; return `<button class="chip ${sid === id ? 'on' : ''}" data-a="cmdSup" data-id="${id}">${esc(n)}${c ? ` (${c})` : ''}</button>`; }).join('')}</div>` : '<div class="note">Ajoutez d\'abord vos fournisseurs dans Fournisseurs, puis indiquez le fournisseur de chaque article.</div>'}
  <div class="two"><section><h2>${sid ? 'À commander chez ' + esc(supName) : 'Articles sans fournisseur'}</h2>
    ${!sid && lines.length ? '<div class="note">Ces articles n\'ont pas de fournisseur. Ouvrez-les et choisissez-en un pour pouvoir les commander.</div>' : ''}
    ${lines.length ? `<div>${lines.map((l) => `<div class="li">${tube(l.a)}<div class="g"><div class="b">${esc(l.a.name)}</div><div class="sm mut">Reste ${U(l.a.stock, l.a.unit)}${$$() ? `, ${DH(l.a.price)} l'unité` : ''}${l.a.onOrder ? `, déjà ${N(l.a.onOrder)} en commande` : ''}</div></div>
      <div class="st"><button aria-label="Retirer un" data-a="draftQ" data-id="${l.article_id}" data-d="-1">−</button><input inputmode="decimal" aria-label="Quantité" value="${N(l.qty)}" data-a2="draftSet" data-id="${l.article_id}"><button aria-label="Ajouter un" data-a="draftQ" data-id="${l.article_id}" data-d="1">+</button></div>
      ${$$() ? `<span class="b r" style="min-width:110px">${DH(l.a.price * l.qty)}</span>` : ''}${sid ? '' : `<button class="btn s" data-a="editArt" data-id="${l.article_id}">Choisir le fournisseur</button>`}<button class="x" aria-label="Retirer la ligne" data-a="draftDel" data-id="${l.article_id}">${ic('x')}</button></div>`).join('')}</div>`
      : '<div class="empty"><p class="b">Aucune ligne pour ce fournisseur</p><p class="mut">Ajoutez un article ci-dessous, ou « Ajouter les articles sous le seuil ».</p></div>'}
    <div class="find" style="max-width:none"><input class="in" id="pq" aria-label="Ajouter un article à la commande" placeholder="Ajouter un article (nom, code ou scan)" value="${esc(S.cmd.pq)}" data-b="cmd.pq" data-r autocomplete="off">
      ${S.cmd.pq ? `<div class="drop">${pRes.map((a) => `<button data-a="toOrder" data-id="${a.id}"><span class="dot" style="background:${a.c}"></span><span style="flex:1"><b>${esc(a.name)}</b><br><span class="sm mut">${esc(a.supN || 'Sans fournisseur')}</span></span><span class="sm mut">${U(a.stock, a.unit)}</span></button>`).join('') || '<div class="empty">Aucun article trouvé.</div>'}</div>` : ''}</div>
  </section>
  <section class="paper"><h2>Nouvelle commande</h2>${$$() ? `<div><div class="tot"><span>Total HT</span><span>${DH(ht)}</span></div><div class="tot"><span>TVA</span><span>${DH(tva)}</span></div></div><div class="tot big"><span>Total TTC</span><span>${DH(ht + tva)}</span></div>` : `<p class="mut">${plural(lines.length, 'ligne', 'lignes')}</p>`}
    <label class="fld">Remarque (facultatif)<input class="in" value="${esc(S.cmd.note)}" data-b="cmd.note"></label>
    <button class="btn p" data-a="orderSend" ${lines.length && sid ? '' : 'disabled'}>Enregistrer la commande</button>
    <button class="btn" data-a="printDraft" ${lines.length ? '' : 'disabled'}>Imprimer le bon de commande</button>
    ${sid && D.sup.get(sid) && D.sup.get(sid).phone ? `<p class="sm mut">Téléphone : ${esc(D.sup.get(sid).phone)}</p>` : ''}
  </section></div>
  <section class="col"><h2>Commandes passées</h2>${S.data.orders.length ? `<div class="wrap"><table class="t"><thead><tr><th>N°</th><th>Fournisseur</th><th class="hs">Date</th>${$$() ? '<th class="r hs">Total TTC</th>' : ''}<th>État</th><th></th></tr></thead><tbody>
    ${S.data.orders.map((o) => { const [st, c] = STATUS[o.status] || [o.status, '']; const open = o.status === 'envoyee' || o.status === 'partielle'; return `<tr><td class="b">${esc(o.no)}</td><td>${esc((D.sup.get(o.supplier_id) || {}).name)}</td><td class="hs">${FD(o.at)}</td>${$$() ? `<td class="r hs">${DH(orderTotal(o))}</td>` : ''}<td><span class="tag ${c}">${st}</span></td>
      <td class="r"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap;gap:6px"><button class="btn s" data-a="printOrder" data-id="${o.id}">Imprimer</button>${open ? `<button class="btn s" data-a="receive" data-id="${o.id}">Réceptionner</button><button class="btn s d" data-a="cancelOrder" data-id="${o.id}">${o.status === 'partielle' ? 'Clôturer' : 'Annuler'}</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="mut">Aucune commande pour le moment.</p>'}</section>`;
}
const orderTotal = (o) => o.lines.reduce((t, l) => t + l.qty * l.price * (1 + (art(l.article_id).vat ?? 20) / 100), 0);

// ---------- Livraisons ----------
function startRec(o) {
  if (o) S.rec = { order_id: o.id, supplier_id: o.supplier_id, invoice_no: '', invoice_amount: '', due: '', lines: o.lines.filter((l) => l.qty - l.received > 0).map((l) => ({ article_id: l.article_id, order_line_id: l.id, att: l.qty - l.received, qty: l.qty - l.received, lot: '', expiry: '', price: l.price })) };
  else S.rec = { order_id: null, supplier_id: '', invoice_no: '', invoice_amount: '', due: '', lines: [], free: true, aq: '' };
  S.recErr = ''; S.recScan = '';
}
function vLiv() {
  const rc = S.rec;
  if (!rc) return `<div class="hd"><div><h1>Livraisons</h1><p class="mut">Choisissez la commande qui vient d'arriver.</p></div><button class="btn" data-a="recFree">Livraison sans commande</button></div>
    <div>${D.pending.map((o) => { const [st, c] = STATUS[o.status]; return `<div class="li"><div class="g"><div class="b" style="font-size:18px">${esc((D.sup.get(o.supplier_id) || {}).name)}</div><div class="mut">Commande ${esc(o.no)} du ${FD(o.at)}, ${plural(o.lines.length, 'article', 'articles')}</div></div><span class="tag ${c}">${st}</span><button class="btn p" data-a="receive" data-id="${o.id}">Réceptionner</button></div>`; }).join('') || '<div class="empty"><p class="b">Aucune livraison attendue</p><button class="lnk" data-a="nav" data-v="cmd">Préparer une commande</button></div>'}</div>`;
  const o = rc.order_id ? S.data.orders.find((x) => x.id === rc.order_id) : null;
  const est = rc.lines.reduce((t, l) => t + num(l.qty) * num(l.price) * (1 + art(l.article_id).vat / 100), 0);
  const aRes = rc.free && rc.aq ? D.active.filter((a) => match(a, rc.aq)).slice(0, 8) : [];
  const err = S.recErr;
  return `<div class="hd"><div><h1>Livraisons</h1><p class="mut">Vérifiez les quantités, puis scannez chaque boîte pour remplir le lot et la date.</p></div><button class="lnk" data-a="recBack">Choisir une autre commande</button></div>
  <section class="col"><h2>${o ? esc((D.sup.get(o.supplier_id) || {}).name) + ', commande ' + esc(o.no) : 'Livraison sans commande'}</h2>
  ${rc.free ? `<label class="fld" style="max-width:360px">Fournisseur<select class="in ${err && !rc.supplier_id ? 'err' : ''}" data-b="rec.supplier_id" data-r><option value="">Choisir…</option>${S.data.suppliers.filter((s) => s.active).map((s) => `<option value="${s.id}" ${+rc.supplier_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
  <label class="fld" style="max-width:520px">Scanner une boîte<input class="in" id="recScan" placeholder="Bipez le code-barres ici : le lot et la date se remplissent" value="${esc(S.recScan)}" data-b="recScan" autocomplete="off"></label>
  <div>${rc.lines.map((l, i) => { const a = art(l.article_id); const d = num(l.qty) - (l.att || 0); const need = num(l.qty) > 0; return `<div class="li" style="align-items:flex-end">
    <div class="g" style="flex-basis:220px"><div class="b">${esc(a.name)}</div><div class="sm">${l.att ? `<span class="mut">Attendu ${N(l.att)}.</span> <span class="${d === 0 ? 'mut' : 'warn'}">${d === 0 ? 'Conforme' : d < 0 ? 'Il en manque ' + N(-d) : N(d) + ' en trop'}</span>` : `<span class="mut">${esc(a.code)}</span>`}</div></div>
    <div class="st"><button aria-label="Retirer un" data-a="recQ" data-i="${i}" data-d="-1">−</button><input inputmode="decimal" aria-label="Quantité reçue" id="rq-${i}" value="${esc(l.qty)}" data-b="rec.lines.${i}.qty" data-r2><button aria-label="Ajouter un" data-a="recQ" data-i="${i}" data-d="1">+</button></div>
    <label class="fld" style="width:140px">N° de lot<input class="in ${err && need && !l.lot ? 'err' : ''}" id="rl-${i}" value="${esc(l.lot)}" data-b="rec.lines.${i}.lot"></label>
    <label class="fld" style="width:170px">${a.track_expiry ? 'Péremption' : 'Péremption (facultatif)'}<input type="date" class="in ${err && need && a.track_expiry && !l.expiry ? 'err' : ''}" value="${esc(l.expiry)}" data-b="rec.lines.${i}.expiry"></label>
    ${$$() ? `<label class="fld" style="width:120px">Prix U. HT<input class="in" inputmode="decimal" id="rp-${i}" value="${esc(l.price)}" data-b="rec.lines.${i}.price" data-r2></label>` : ''}
    ${rc.free ? `<button class="x" aria-label="Retirer la ligne" data-a="recDel" data-i="${i}">${ic('x')}</button>` : ''}</div>`; }).join('') || '<div class="empty"><p class="b">Aucun article</p><p class="mut">Ajoutez les articles reçus ci-dessous.</p></div>'}</div>
  ${rc.free ? `<div class="find" style="max-width:520px"><input class="in" id="recAdd" placeholder="Ajouter un article reçu" value="${esc(rc.aq)}" data-b="rec.aq" data-r autocomplete="off">${rc.aq ? `<div class="drop">${aRes.map((a) => `<button data-a="recAdd" data-id="${a.id}"><span class="dot" style="background:${a.c}"></span><b style="flex:1">${esc(a.name)}</b><span class="sm mut">${esc(a.code)}</span></button>`).join('') || '<div class="empty">Aucun article trouvé.</div>'}</div>` : ''}</div>` : ''}
  <div class="f2" style="max-width:760px"><label class="fld">N° de facture (facultatif)<input class="in" placeholder="FACT 0000" value="${esc(rc.invoice_no)}" data-b="rec.invoice_no" data-r></label>
    ${rc.invoice_no && $$() ? `<label class="fld">Montant TTC<input class="in" inputmode="decimal" placeholder="${esc(N(Math.round(est * 100) / 100))}" value="${esc(rc.invoice_amount)}" data-b="rec.invoice_amount"></label><label class="fld">Échéance<input class="in" type="date" value="${esc(rc.due)}" data-b="rec.due"></label>` : ''}</div>
  ${$$() ? `<p class="sm mut">Valeur estimée de la livraison : ${DH(est)} TTC${rc.invoice_no ? '. Laissez le montant vide pour garder cette valeur.' : ''}</p>` : ''}
  <div class="row" style="justify-content:flex-end">${err ? `<span class="bad" role="alert">${esc(err)}</span>` : ''}<button class="btn p" data-a="recOk">Entrer en stock</button></div></section>`;
}
function recScan(raw) {
  const rc = S.rec; const f = findByScan(raw); const g = (f && f.g) || gs1(raw);
  let i = f ? rc.lines.findIndex((l) => l.article_id === f.a.id && !l.lot) : -1;
  if (i < 0 && f) i = rc.lines.findIndex((l) => l.article_id === f.a.id);
  if (i < 0 && f && rc.free) { rc.lines.push({ article_id: f.a.id, qty: 1, lot: '', expiry: '', price: f.a.price }); i = rc.lines.length - 1; }
  if (i < 0 && !f) i = rc.lines.findIndex((l) => !l.lot);
  if (i < 0 || !g) { toast(f ? `« ${f.a.name} » n'est pas dans cette livraison.` : "Code-barres non reconnu. Saisissez le lot à la main, ou ajoutez ce code-barres sur la fiche de l'article.", null, true); S.recScan = ''; render(); return; }
  const l = rc.lines[i];
  if (g.lot) l.lot = g.lot; if (g.expiry) l.expiry = g.expiry;
  toast(`${art(l.article_id).name} : lot ${l.lot || '?'}${l.expiry ? ', péremption ' + FD(l.expiry) : ''}.`);
  S.recScan = ''; render();
}

// ---------- Péremptions ----------
function vPer() {
  const MN = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const t = new Date(S.data.today); const ms = [['x', 'Périmé']];
  for (let i = 0; i < 6; i++) { const d = new Date(t.getFullYear(), t.getMonth() + i, 1); ms.push([`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, MN[d.getMonth()] + (d.getMonth() === 0 || i === 0 ? ' ' + String(d.getFullYear()).slice(2) : '')]); }
  const inM = (l, k) => (k === 'x' ? days(l.expiry) < 0 : days(l.expiry) >= 0 && l.expiry.startsWith(k));
  const grp = ms.map((m) => D.lots.filter((l) => inM(l, m[0])));
  const cnt = grp.map((g) => g.length), vals = grp.map((g) => g.reduce((s, l) => s + l.qty * l.a.price, 0)), mx = Math.max(...cnt, 1);
  const list = S.per.month ? D.lots.filter((l) => inM(l, S.per.month)) : D.lots;
  return `<div class="hd"><div><h1>${D.soon.length ? plural(D.soon.length, 'lot périmé ou proche de la date', 'lots périmés ou proches de la date') : 'Aucun lot proche de la date'}</h1><p class="mut">Nombre de lots qui périment, mois par mois. Touchez un mois pour filtrer.</p></div><a class="btn" href="/api/export?kind=lots">Exporter les lots</a></div>
  <div class="mon">${ms.map((m, i) => `<button class="${S.per.month === m[0] ? 'on' : ''}" data-a="perM" data-m="${m[0]}" aria-pressed="${S.per.month === m[0]}"><span class="sm"><b>${cnt[i] ? plural(cnt[i], 'lot', 'lots') : '—'}</b>${vals[i] && $$() ? `<br><span class="mut">${N(Math.round(vals[i]))} DH</span>` : ''}</span><i style="height:${cnt[i] ? Math.max(10, cnt[i] / mx * 120) : 3}px;background:${i === 0 ? '#b00f4b' : i < 3 ? '#e0a100' : '#8fa9ea'}"></i><span class="sm">${m[1]}</span></button>`).join('')}</div>
  ${list.length ? `<div class="wrap"><table class="t"><thead><tr><th style="width:40%">Article</th><th class="hs">Quantité</th><th>Péremption</th><th class="r"></th></tr></thead><tbody>${list.slice(0, 500).map((l) => { const bad = days(l.expiry) < 0; return `<tr><td><button class="art" data-a="openArt" data-id="${l.a.id}"><span class="dot" style="background:${l.a.c}"></span><span><span class="n">${esc(l.a.name)}</span><span class="sm mut">Lot ${esc(l.lot)}</span></span></button></td><td class="hs">${U(l.qty, l.a.unit)}</td><td><span class="${eCls(l.expiry)}">${when(l.expiry)}</span><br><span class="sm mut">${FD(l.expiry)}</span></td>
    <td class="r"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap;gap:6px">${bad ? `${can('sortie+sortie_perime') ? `<button class="btn s" data-a="toSlip" data-id="${l.a.id}" data-lot="${l.id}">Sortir</button>` : ''}${can('lots_retirer') ? `<button class="btn s d" data-a="retireLot" data-id="${l.id}">Retirer</button>` : ''}` : can('sortie') ? `<button class="btn s" data-a="toSlip" data-id="${l.a.id}" data-lot="${l.id}">Sortir</button>` : ''}${can('articles') ? `<button class="btn s" data-a="editLot" data-id="${l.id}">Corriger</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table></div>`
  : `<div class="empty"><p class="b">Aucun lot ne périme à cette date</p>${S.per.month ? '<button class="lnk" data-a="perM" data-m="">Voir tous les mois</button>' : ''}</div>`}`;
}

// ---------- Inventaire ----------
function scanPanel() {
  const L = S.inv.last;
  return `<div class="paper col" style="max-width:760px"><div class="row" style="align-items:flex-end">
    <label class="fld" style="flex:1;min-width:260px">Scanner<input class="in" id="invscan" style="height:54px;font-size:18px" placeholder="Bipez une boîte" autocomplete="off" autofocus></label>
    <label class="fld" style="width:130px">Quantité par bip<input class="in" id="invmult" inputmode="numeric" value="${esc(S.inv.mult)}" data-b="inv.mult"></label></div>
    ${L ? `<div class="row" style="padding:12px 14px;border-radius:10px;background:${L.ok ? '#e3f4ea' : '#fbe3ea'}"><div class="g" style="flex:1"><b style="font-size:18px">${esc(L.title)}</b><div class="sm">${esc(L.sub)}</div></div>${L.ok ? `<span style="font-size:26px" class="b">${esc(L.total)}</span>` : ''}</div>` : ''}
    <div class="row sm mut"><span>${plural(S.inv.log.length, 'bip', 'bips')} pour ${plural(S.inv.order.length, 'article', 'articles')}</span>${S.inv.log.length ? '<button class="lnk" data-a="scanUndo">Annuler le dernier bip</button><button class="lnk" data-a="scanReset" style="color:#b00f4b">Tout recommencer</button>' : ''}</div></div>`;
}
let actx;
function beep(ok) { try { actx = actx || new AudioContext(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = ok ? 1250 : 220; o.type = ok ? 'sine' : 'square'; g.gain.value = 0.08; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + (ok ? 0.08 : 0.35)); } catch (e) {} }
function countScan(a, g, n) {
  const I = S.inv;
  I.cnt[a.id] = String(Math.round((num(I.cnt[a.id]) + n) * 1000) / 1000);
  let key = null;
  if (g && g.lot) { key = g.lot + '|' + (g.expiry || ''); I.lots[a.id] = I.lots[a.id] || {}; const l = I.lots[a.id][key] = I.lots[a.id][key] || { lot: g.lot, expiry: g.expiry || '', qty: 0 }; l.qty += n; }
  I.order = [a.id, ...I.order.filter((x) => x !== a.id)];
  I.log.push({ id: a.id, n, key });
  I.last = { ok: true, title: a.name, sub: `+${N(n)}${g && g.lot ? `, lot ${g.lot}` : ''}${g && g.expiry ? `, péremption ${FD(g.expiry)}` : ''}`, total: U(num(I.cnt[a.id]), a.unit) };
  beep(true);
}
function invScanCode(raw) {
  const code = String(raw).trim(); if (!code) return;
  const n = num(S.inv.mult) > 0 ? num(S.inv.mult) : 1;
  const f = findByScan(code);
  if (f) { countScan(f.a, f.g, n); render(); return; }
  beep(false);
  const g = gs1(code);
  S.inv.last = { ok: false, title: 'Code-barres inconnu', sub: code };
  if (!can('inventaire')) { render(); return; }
  S.modal = { type: 'link', code, gtin: g && g.gtin ? g.gtin : code, g, n, q: '' }; render();
  setTimeout(() => $('#linkq') && $('#linkq').focus(), 30);
}
function invGroups() {
  if (S.inv.by === 'sup') {
    const g = S.data.suppliers.filter((s) => s.active || D.active.some((a) => a.supplier_id === s.id)).map((s) => ({ id: s.id, name: s.name, color: '#5b6bd6' }));
    if (D.active.some((a) => !a.supplier_id)) g.push({ id: 0, name: 'Sans fournisseur', color: '#9aa5b1' });
    return g;
  }
  const g = S.data.families.filter((f) => f.active).map((f) => ({ id: f.id, name: f.name, color: f.color }));
  if (D.active.some((a) => !a.family_id)) g.push({ id: 0, name: 'Sans famille', color: '#9aa5b1' });
  return g;
}
function invGroupsShown() { const k = S.inv.by === 'sup' ? 'supplier_id' : 'family_id'; return invGroups().filter((g) => g.id === S.inv.key || D.active.some((a) => (a[k] || 0) === g.id)); }
function invList() {
  if (S.inv.scan) return S.inv.order.map((i) => D.byId.get(i)).filter(Boolean); const k = S.inv.by === 'sup' ? 'supplier_id' : 'family_id'; const q = S.inv.q.trim(); const f = q ? findByScan(q) : null; return (q ? (f ? [f.a] : D.active.filter((a) => match(a, q))) : D.active.filter((a) => (a[k] || 0) === S.inv.key)).sort((x, y) => x.name.localeCompare(y.name, 'fr')); }
function vInv() {
  let groups = invGroupsShown();
  if (S.inv.key === null || !groups.some((g) => g.id === S.inv.key)) { const k = S.inv.by === 'sup' ? 'supplier_id' : 'family_id'; const g = groups.find((x) => D.active.some((a) => (a[k] || 0) === x.id)) || groups[0]; S.inv.key = g ? g.id : 0; groups = invGroupsShown(); }
  const list = invList();
  const ck = Object.keys(S.inv.cnt).filter((k) => S.inv.cnt[k] !== '');
  return `<div class="hd"><div><h1>Inventaire</h1><p class="mut">Comptez un groupe à la fois. Seuls les articles comptés seront corrigés. Le théorique inclut les boîtes périmées encore en stock.</p></div>
    <div class="row">${can('articles') ? '<button class="btn" data-a="invNewArt">Nouvel article</button>' : ''}<button class="btn" data-a="printInv">Imprimer la feuille de comptage</button><button class="btn p" data-a="invOk" ${ck.length ? '' : 'disabled'}>${ck.length ? 'Valider ' + plural(ck.length, 'comptage', 'comptages') : 'Valider les comptages'}</button></div></div>
  <div class="row"><span class="sm mut">Grouper par</span><button class="chip ${S.inv.by === 'fam' ? 'on' : ''}" data-a="invBy" data-k="fam">Famille</button><button class="chip ${S.inv.by === 'sup' ? 'on' : ''}" data-a="invBy" data-k="sup">Fournisseur</button></div>
  <div class="row"><button class="chip ${S.inv.scan ? 'on' : ''}" data-a="invScan">${ic('liv')} Compter en scannant</button>${S.inv.scan ? '<span class="sm mut">Chaque bip ajoute la quantité choisie à l\'article scanné.</span>' : ''}</div>
  ${S.inv.scan ? scanPanel() : `<div class="row"><input class="in" type="search" id="invq" style="max-width:460px" placeholder="Chercher un article dans tout le stock (nom, code, lot ou scan)" value="${esc(S.inv.q)}" data-b="inv.q" data-r autocomplete="off">${S.inv.q ? `<span class="sm mut">${plural(list.length, 'résultat', 'résultats')}, tous groupes confondus</span><button class="lnk" data-a="invClear">Effacer</button>` : ''}</div>
  <div class="row" style="${S.inv.q ? 'opacity:.45' : ''}">${groups.map((f) => `<button class="chip ${S.inv.key === f.id && !S.inv.q ? 'on' : ''}" data-a="invFam" data-id="${f.id}">${S.inv.by === 'fam' ? `<span class="dot" style="background:${f.color}"></span>` : ''}${esc(f.name)} <span class="sm" style="opacity:.75">${D.active.filter((a) => (a[S.inv.by === 'sup' ? 'supplier_id' : 'family_id'] || 0) === f.id).length}</span></button>`).join('') || '<span class="mut">Aucun groupe.</span>'}</div>`}
  ${list.length ? `<div class="wrap"><table class="t"><thead><tr><th style="width:46%">Article</th><th>Théorique</th><th>Compté</th><th>Écart</th></tr></thead><tbody>${list.map((a) => { const th = a.stock + a.expired + (a.blocked || 0); const c = S.inv.cnt[a.id]; const has = c !== undefined && c !== ''; const e = has ? Math.round((num(c) - th) * 1000) / 1000 : 0; return `<tr><td><b>${esc(a.name)}</b><br><span class="sm mut">${esc(a.code)}, ${esc(S.inv.by === 'sup' ? a.famN : (a.supN || 'sans fournisseur'))}</span>${S.inv.lots[a.id] ? `<br><span class="sm">${Object.values(S.inv.lots[a.id]).map((l) => `lot ${esc(l.lot)}${l.expiry ? ' (' + FD(l.expiry) + ')' : ''} × ${N(l.qty)}`).join(', ')}</span>` : ''}</td><td>${U(th, a.unit)}${a.expired ? `<br><span class="sm bad">dont ${N(a.expired)} périmé${a.expired > 1 ? 's' : ''}</span>` : ''}</td>
    <td><input class="in s" style="max-width:110px" inputmode="decimal" aria-label="Compté, ${esc(a.name)}" id="ic-${a.id}" value="${esc(c ?? '')}" data-b="inv.cnt.${a.id}" data-r2></td><td class="${e ? 'warn' : 'mut'}">${!has ? '' : e === 0 ? 'Juste' : (e > 0 ? '+' : '−') + N(Math.abs(e))}</td></tr>`; }).join('')}</tbody></table></div>`
    : (S.inv.scan ? '<div class="empty"><p class="b">Rien de scanné pour le moment</p><p class="mut">Cliquez dans la case de scan et bipez les boîtes une par une.</p></div>' : S.inv.q ? '<div class="empty"><p class="b">Aucun article trouvé</p><p class="mut">Vérifiez le code, ou essayez un mot plus court.</p></div>' : '<div class="empty"><p class="b">Aucun article dans ce groupe</p></div>')}
  ${S.data.counts.length ? `<section class="col"><h2>Inventaires passés</h2><div>${S.data.counts.slice(0, 8).map((c) => `<div class="li"><div class="g"><b>${esc(c.family_id ? (D.fam.get(c.family_id) || {}).name : 'Divers')}</b><div class="sm mut">${FDT(c.at)}, ${esc(c.user || '')}</div></div><span>${plural(c.lines, 'article compté', 'articles comptés')}, ${plural(c.diffs, 'écart', 'écarts')}</span></div>`).join('')}</div></section>` : ''}`;
}

// ---------- Échanges ----------
function exGroups() {
  const m = new Map();
  for (const e of S.data.exchanges) { const k = e.grp || 'x' + e.id; if (!m.has(k)) m.set(k, { grp: e.grp || '', dir: e.dir, lab_id: e.lab_id, at: e.at, user: e.user, note: e.note, rows: [] }); m.get(k).rows.push(e); }
  return [...m.values()].map((g) => ({ ...g, open: g.rows.filter((e) => !e.returned_at).length }));
}
function vEch() {
  const E = S.ech; const labs = S.data.labs.filter((l) => l.active);
  if (!E.lab && labs[0]) E.lab = String(labs[0].id);
  const aRes = E.aq && !E.art ? D.active.filter((a) => match(a, E.aq)).slice(0, 8) : [];
  const sel = E.art ? art(+E.art) : null;
  const groups = exGroups().filter((g) => (!E.fLab || g.lab_id === +E.fLab) && (E.fSt === 'all' ? true : E.fSt === 'done' ? !g.open : g.open)).sort((x, y) => (y.open > 0) - (x.open > 0) || (x.at < y.at ? 1 : -1));
  const bal = (lid, dir) => S.data.exchanges.filter((e) => e.lab_id === lid && e.dir === dir && !e.returned_at).length;
  return `<div class="hd"><div><h1>Échanges entre labos</h1><p class="mut">Ce que vous avez prêté ou emprunté, et ce qui reste à rendre.</p></div>${labs.length ? '<button class="btn p" data-a="newLoan">Nouveau prêt</button>' : ''}</div>
  <section class="col"><div class="hd"><h2>Laboratoires partenaires</h2><button class="btn s" data-a="labNew">Ajouter un laboratoire</button></div>
    ${labs.length ? `<div class="f2">${labs.map((l) => { const p = bal(l.id, 'P'), e = bal(l.id, 'E'); return `<div class="paper col" style="gap:6px!important"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b>${esc(l.name)}</b><button class="lnk" style="min-height:0" data-a="labEdit" data-id="${l.id}">Modifier</button></div>
      <span class="sm mut">${esc([l.phone, l.email].filter(Boolean).join(', ') || 'Pas de contact renseigné')}</span>
      <div class="row" style="gap:6px">${p ? `<span class="tag blue">On nous doit ${p} ligne${p > 1 ? 's' : ''}</span>` : ''}${e ? `<span class="tag amb">À rendre : ${e} ligne${e > 1 ? 's' : ''}</span>` : ''}${!p && !e ? '<span class="tag">Rien en cours</span>' : ''}</div>
      <div class="row" style="gap:8px"><button class="lnk" style="min-height:0" data-a="exFilterLab" data-id="${l.id}">Voir ses échanges</button></div></div>`; }).join('')}</div>`
    : '<div class="empty"><p class="b">Aucun laboratoire partenaire</p><p class="mut">Ajoutez les labos avec qui vous échangez des réactifs.</p></div>'}
  </section>
  <div class="two"><section>
    <div class="hd"><h2>Échanges</h2><div class="row">${[['open', 'En cours'], ['done', 'Soldés'], ['all', 'Tous']].map(([k, l]) => `<button class="chip ${(E.fSt || 'open') === k ? 'on' : ''}" data-a="exFilterSt" data-k="${k}">${l}</button>`).join('')}${E.fLab ? `<button class="chip on" data-a="exFilterLab" data-id="">${esc((D.lab.get(+E.fLab) || {}).name || '')} ✕</button>` : ''}</div></div>
    ${groups.map((g) => `<div class="paper col" style="gap:8px!important;margin-bottom:12px"><div class="row" style="justify-content:space-between"><div><b>${g.dir === 'P' ? 'Prêt' : 'Emprunt'} ${esc(g.grp)}</b> <span class="mut">${g.dir === 'P' ? 'à' : 'à'} ${esc((D.lab.get(g.lab_id) || {}).name || '?')}</span><div class="sm mut">${FDT(g.at)}${g.user ? ', ' + esc(g.user) : ''}${g.note ? ', ' + esc(g.note) : ''}</div></div>
      <div class="row" style="gap:6px"><span class="tag ${!g.open ? 'grn' : g.dir === 'P' ? 'blue' : 'amb'}">${!g.open ? 'Soldé' : g.dir === 'P' ? 'On nous doit' : 'À rendre'}</span>${g.grp ? `<button class="btn s" data-a="exPrint" data-g="${esc(g.grp)}">Imprimer</button>` : ''}${g.grp && g.open === g.rows.length ? `<button class="lnk" style="color:#b00f4b" data-a="exDelGroup" data-g="${esc(g.grp)}">Annuler</button>` : ''}</div></div>
      <div>${g.rows.map((e) => { const a = art(e.article_id); return `<div class="li" style="padding:8px 0"><div class="g"><b>${U(e.qty, a.unit)}</b> ${esc(a.name)}<div class="sm mut">${e.lots.map((l) => 'lot ' + esc(l.lot || '?') + (l.expiry ? ' (' + FD(l.expiry) + ')' : '')).join(', ')}${e.returned_at ? (e.lots.length ? ', ' : '') + 'rendu le ' + FD(e.returned_at) : ''}</div></div>${e.returned_at ? '' : `<button class="btn s" data-a="exRet" data-id="${e.id}">Marquer rendu</button>${g.grp ? '' : `<button class="lnk" style="color:#b00f4b" data-a="exDel" data-id="${e.id}">Annuler</button>`}`}</div>`; }).join('')}</div></div>`).join('') || `<div class="empty"><p class="b">${(E.fSt || 'open') === 'open' ? 'Aucun échange en cours' : 'Aucun échange ici'}</p><p class="mut">Un prêt se fait depuis « Nouveau prêt » ou Sorties > Prêt à un labo.</p></div>`}
  </section>
  <section class="paper"><h2>${E.dir === 'E' ? 'Nouvel emprunt' : 'Prêt rapide'}</h2><div class="row"><button class="chip ${E.dir === 'E' ? 'on' : ''}" data-a="exDir" data-d="E">J'emprunte</button><button class="chip ${E.dir === 'P' ? 'on' : ''}" data-a="exDir" data-d="P">Je prête</button></div>
    ${E.dir === 'P' ? '<p class="sm mut">Pour prêter plusieurs articles à la fois, ou choisir le lot, utilisez « Nouveau prêt ».</p>' : ''}
    ${labs.length ? `<label class="fld">Laboratoire<select class="in" data-b="ech.lab">${labs.map((l) => `<option value="${l.id}" ${+E.lab === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>` : '<div class="note">Ajoutez d\'abord un laboratoire partenaire.</div>'}
    <div class="fld">Article${sel ? `<div class="li" style="padding:6px 0"><span class="dot" style="background:${sel.c}"></span><b class="g">${esc(sel.name)}</b><span class="sm mut">${U(sel.stock, sel.unit)}</span><button class="lnk" data-a="exArt" data-id="">Changer</button></div>` : `<div class="find" style="max-width:none"><input class="in" id="exaq" placeholder="Chercher l'article" value="${esc(E.aq)}" data-b="ech.aq" data-r autocomplete="off">${E.aq ? `<div class="drop">${aRes.map((a) => `<button type="button" data-a="exArt" data-id="${a.id}"><span class="dot" style="background:${a.c}"></span><b style="flex:1">${esc(a.name)}</b><span class="sm mut">${U(a.stock, a.unit)}</span></button>`).join('') || '<div class="empty">Aucun article.</div>'}</div>` : ''}</div>`}</div>
    <label class="fld">Quantité<input class="in" inputmode="decimal" value="${esc(E.q)}" data-b="ech.q"></label>
    ${E.dir === 'E' ? `<div class="f2"><label class="fld">N° de lot (facultatif)<input class="in" value="${esc(E.lot)}" data-b="ech.lot"></label><label class="fld">Péremption<input class="in" type="date" value="${esc(E.exp)}" data-b="ech.exp"></label></div>` : ''}
    <button class="btn p" data-a="exOk" ${labs.length ? '' : 'disabled'}>${E.dir === 'E' ? "Enregistrer l'emprunt" : 'Enregistrer le prêt'}</button></section></div>`;
}
function printExchange(grp) {
  const rows = S.data.exchanges.filter((e) => e.grp === grp); if (!rows.length) return;
  const e0 = rows[0], L = D.lab.get(e0.lab_id) || {};
  doPrint(printHead((e0.dir === 'P' ? 'Bon de prêt ' : "Bon d'emprunt ") + grp, `${e0.dir === 'P' ? 'Prêté à' : 'Emprunté à'} : <b>${esc(L.name || '')}</b><br>${esc(L.phone || '')}${L.address ? '<br>' + esc(L.address) : ''}<br>Date : ${FDT(e0.at)}<br>Par : ${esc(e0.user || '')}`) +
    `<table><thead><tr><th>Code</th><th>Désignation</th><th>Lot</th><th>Péremption</th><th class="r">Qté</th></tr></thead><tbody>${rows.map((e) => { const a = art(e.article_id); const ls = e.lots.length ? e.lots : [{ lot: '', expiry: '', qty: e.qty }]; return ls.map((l) => `<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td>${esc(l.lot || '')}</td><td>${l.expiry ? FD(l.expiry) : ''}</td><td class="r">${N(l.qty)} ${esc(a.unit)}</td></tr>`).join(''); }).join('')}</tbody></table>
    ${e0.note ? `<p>Remarque : ${esc(e0.note)}</p>` : ''}<p>Articles à rendre à ${esc(e0.dir === 'P' ? S.data.settings.labName : L.name || '')}.</p><div class="sig"><span>Remis par</span><span>Reçu par (cachet du laboratoire)</span></div>`);
}

// ---------- Règlements ----------
function vReg() {
  const R = S.reg;
  const due = S.data.invoices.filter((f) => !f.paid_at).reduce((t, f) => t + f.amount, 0) - S.data.credits.reduce((t, c) => t + c.amount, 0);
  const list = S.data.invoices.filter((f) => (R.filter === 'due' ? !f.paid_at : R.filter === 'paid' ? f.paid_at : true));
  const sups = S.data.suppliers.filter((s) => s.active);
  const supSel = (path, v) => `<select class="in" data-b="${path}"><option value="">Choisir…</option>${sups.map((s) => `<option value="${s.id}" ${+v === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`;
  return `<div class="hd"><div><h1>${DH(due)} à régler</h1><p class="mut">Factures ouvertes, moins les avoirs.</p></div><a class="btn" href="/api/export?kind=invoices">Exporter les factures</a></div>
  <div class="two"><section><div class="row">${[['due', 'À régler'], ['paid', 'Réglées'], ['all', 'Toutes']].map(([k, l]) => `<button class="chip ${R.filter === k ? 'on' : ''}" data-a="regF" data-k="${k}">${l}</button>`).join('')}</div>
    ${list.length ? `<div class="wrap"><table class="t"><thead><tr><th>Facture</th><th class="hs">Échéance</th><th class="r">Montant</th><th class="r"></th></tr></thead><tbody>${list.map((f) => `<tr><td><b>${esc((D.sup.get(f.supplier_id) || {}).name || '?')}</b><br><span class="sm mut">${esc(f.no)}, du ${FD(f.at)}</span></td><td class="hs"><span class="${!f.paid_at && days(f.due) < 0 ? 'bad' : ''}">${FD(f.due)}</span></td><td class="r b">${DH(f.amount)}</td>
      <td class="r"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap;gap:6px">${f.paid_at ? `<span class="tag grn">Réglée le ${FD(f.paid_at)}${f.method ? ', ' + esc(f.method) : ''}</span><button class="lnk" data-a="unpay" data-id="${f.id}">Annuler</button>` : `<button class="btn s" data-a="pay" data-id="${f.id}">Régler</button><button class="lnk" style="color:#b00f4b" data-a="invDel" data-id="${f.id}">Supprimer</button>`}</div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><p class="b">Aucune facture ici</p></div>'}
    <div class="paper col" style="margin-top:10px"><h2>Ajouter une facture</h2><div class="f2"><label class="fld">Fournisseur${supSel('reg.inv.sup', R.inv.sup)}</label><label class="fld">N° de facture<input class="in" value="${esc(R.inv.no)}" data-b="reg.inv.no"></label><label class="fld">Montant TTC (DH)<input class="in" inputmode="decimal" value="${esc(R.inv.amount)}" data-b="reg.inv.amount"></label><label class="fld">Échéance<input class="in" type="date" value="${esc(R.inv.due)}" data-b="reg.inv.due"></label></div><button class="btn" data-a="invAdd">Ajouter la facture</button></div></section>
  <section class="paper"><h2>Bons d'avoir</h2><div>${S.data.credits.map((c) => `<div class="li"><div class="g"><div class="b">${esc((D.sup.get(c.supplier_id) || {}).name || '?')}</div><div class="sm mut">${esc(c.reason)}, le ${FD(c.at)}</div></div><span class="b">${DH(c.amount)}</span><button class="x" aria-label="Supprimer l'avoir" data-a="crDel" data-id="${c.id}">${ic('x')}</button></div>`).join('') || '<p class="mut">Aucun avoir.</p>'}</div>
    <label class="fld">Fournisseur${supSel('reg.cr.sup', R.cr.sup)}</label><label class="fld">Motif<input class="in" placeholder="Boîte abîmée à la livraison" value="${esc(R.cr.reason)}" data-b="reg.cr.reason"></label><label class="fld">Montant TTC (DH)<input class="in" inputmode="decimal" value="${esc(R.cr.amount)}" data-b="reg.cr.amount"></label><button class="btn" data-a="crAdd">Créer l'avoir</button></section></div>`;
}

// ---------- Fournisseurs ----------
function vFou() {
  const bal = (id) => S.data.invoices.filter((f) => f.supplier_id === id && !f.paid_at).reduce((t, f) => t + f.amount, 0) - S.data.credits.filter((c) => c.supplier_id === id).reduce((t, c) => t + c.amount, 0);
  const list = S.data.suppliers.filter((s) => s.active);
  return `<div class="hd"><h1>Fournisseurs</h1><button class="btn p" data-a="supEdit" data-id="">Nouveau fournisseur</button></div>
  ${list.length ? `<div class="wrap"><table class="t"><thead><tr><th style="width:28%">Fournisseur</th><th class="hs">Contact</th><th class="hs">Articles</th>${$$() ? '<th class="r">Solde dû</th>' : ''}<th class="r"></th></tr></thead><tbody>${list.map((s) => `<tr><td><b>${esc(s.name)}</b><br><span class="sm mut">Livre en ${s.delay} jour${s.delay > 1 ? 's' : ''} environ</span></td><td class="hs sm">${esc(s.phone)}${s.email ? '<br>' + esc(s.email) : ''}${s.notes ? `<br><span class="mut">${esc(s.notes)}</span>` : ''}</td><td class="hs">${D.active.filter((a) => a.supplier_id === s.id).length}</td>${$$() ? `<td class="r b">${DH(bal(s.id))}</td>` : ''}
    <td class="r"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap;gap:6px"><button class="btn s" data-a="cmdSup" data-id="${s.id}" data-go="1">Commander</button><button class="btn s" data-a="supEdit" data-id="${s.id}">Modifier</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><p class="b">Aucun fournisseur</p><p class="mut">Ajoutez-les ici, ou importez-les depuis ForLab dans Réglages.</p></div>'}`;
}

// ---------- Estimation du stock ----------
function vVal() {
  const V = S.val, T = V.ttc;
  const v = (a, q) => q * (a.price || 0) * (T ? 1 + (a.vat || 0) / 100 : 1);
  const rows = D.active.map((a) => ({ a, good: v(a, a.stock), exp: v(a, a.expired) })).filter((x) => x.a.stock + x.a.expired > 0);
  const total = rows.reduce((t, x) => t + x.good, 0), expT = rows.reduce((t, x) => t + x.exp, 0);
  const noPrice = rows.filter((x) => !(x.a.price > 0));
  const soon = D.lots.filter((l) => days(l.expiry) >= 0 && days(l.expiry) <= 90).reduce((t, l) => t + v(l.a, l.qty), 0);
  const key = V.by === 'sup' ? (x) => x.a.supplier_id || 0 : (x) => x.a.family_id || 0;
  const name = V.by === 'sup' ? (k) => (k ? (D.sup.get(k) || {}).name : 'Sans fournisseur') : (k) => (k ? (D.fam.get(k) || {}).name : 'Sans famille');
  const color = V.by === 'sup' ? () => '#5b6bd6' : (k) => (k ? (D.fam.get(k) || {}).color : '#9aa5b1');
  const g = new Map(); for (const x of rows) { const k = key(x); const o = g.get(k) || { k, v: 0, n: 0 }; o.v += x.good; o.n++; g.set(k, o); }
  const groups = [...g.values()].sort((p, q) => q.v - p.v); const gmax = Math.max(1, ...groups.map((x) => x.v));
  const list = rows.filter((x) => match(x.a, V.q)).sort((p, q) => q.good - p.good);
  const pct = (x) => (total ? Math.round(x / total * 1000) / 10 : 0);
  return `<div class="hd"><div><h1>${DH(total)} en stock</h1><p class="mut">Valeur d'achat ${T ? 'TTC' : 'HT'} des lots non périmés, au ${FD(S.data.today)}. Calculée avec le dernier prix d'achat de chaque article.</p></div>
    <div class="row"><button class="chip ${T ? '' : 'on'}" data-a="valTtc" data-v="">HT</button><button class="chip ${T ? 'on' : ''}" data-a="valTtc" data-v="1">TTC</button><button class="btn" data-a="printVal">Imprimer</button>${can('export') ? '<a class="btn" href="/api/export?kind=articles">Exporter (Excel)</a>' : ''}</div></div>
  <div class="f2">
    <div class="paper col" style="gap:4px!important"><span class="sm mut">Articles en stock</span><b style="font-size:26px">${N(rows.filter((x) => x.a.stock > 0).length)}</b></div>
    <div class="paper col" style="gap:4px!important"><span class="sm mut">Périme dans les 3 mois</span><b style="font-size:26px" class="${soon ? 'warn' : ''}">${DH(soon)}</b></div>
    <div class="paper col" style="gap:4px!important"><span class="sm mut">Déjà périmé, encore en stock</span><b style="font-size:26px" class="${expT ? 'bad' : ''}">${DH(expT)}</b></div>
  </div>
  ${noPrice.length ? `<div class="note row"><span><b>${plural(noPrice.length, 'article en stock n\'a', 'articles en stock n\'ont')} pas de prix</b> : ${noPrice.length > 1 ? 'ils comptent' : 'il compte'} pour 0 DH, donc l'estimation est trop basse.</span><button class="lnk" data-a="valNoPrice">Voir ces articles</button></div>` : ''}
  <section class="col"><div class="hd"><h2>Répartition</h2><div class="row"><button class="chip ${V.by === 'fam' ? 'on' : ''}" data-a="valBy" data-k="fam">Par famille</button><button class="chip ${V.by === 'sup' ? 'on' : ''}" data-a="valBy" data-k="sup">Par fournisseur</button></div></div>
    ${groups.length ? `<div class="col" style="gap:8px">${groups.map((x) => `<div style="display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr) 150px;gap:14px;align-items:center"><span class="row" style="flex-wrap:nowrap;gap:8px"><span class="dot" style="background:${color(x.k)}"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(name(x.k))}</span></span><span style="background:#eef2f7;border-radius:5px;height:22px;overflow:hidden"><i style="display:block;height:100%;width:${Math.max(0.5, x.v / gmax * 100)}%;background:${color(x.k)}"></i></span><span class="r"><b>${DH(x.v)}</b> <span class="sm mut">${N(pct(x.v))} %</span></span></div>`).join('')}</div>` : '<div class="empty"><p class="b">Rien en stock</p><p class="mut">Faites un inventaire pour saisir le stock réel.</p></div>'}
  </section>
  <section class="col"><div class="hd"><h2>Par article</h2><input class="in" id="valq" style="max-width:340px" placeholder="Chercher un article" value="${esc(V.q)}" data-b="val.q" data-r autocomplete="off"></div>
    ${list.length ? `<div class="wrap"><table class="t"><thead><tr><th style="width:40%">Article</th><th class="r">En stock</th><th class="r hs">Prix U. ${T ? 'TTC' : 'HT'}</th><th class="r">Valeur</th><th class="r hs">Part</th></tr></thead><tbody>${list.slice(0, 300).map((x) => `<tr><td><button class="art" data-a="openArt" data-id="${x.a.id}"><span class="dot" style="background:${x.a.c}"></span><span><span class="n">${esc(x.a.name)}</span><span class="sm mut">${esc(x.a.code)}${x.a.expired ? `, <span class="bad">${N(x.a.expired)} périmé${x.a.expired > 1 ? 's' : ''} (${DH(x.exp)})</span>` : ''}</span></span></button></td><td class="r">${U(x.a.stock, x.a.unit)}</td><td class="r hs">${x.a.price > 0 ? DH(v(x.a, 1)) : '<span class="warn">Sans prix</span>'}</td><td class="r b">${DH(x.good)}</td><td class="r hs sm mut">${N(pct(x.good))} %</td></tr>`).join('')}</tbody></table></div>${list.length > 300 ? `<p class="mut">${N(list.length - 300)} articles de plus : utilisez la recherche.</p>` : ''}` : '<div class="empty"><p class="b">Aucun article</p></div>'}
  </section>`;
}

// ---------- Historique ----------
async function loadHistory() { S.hist.rows = null; try { S.hist.rows = await api('/api/history?limit=1500'); } catch (e) { S.hist.rows = []; } if (S.view === 'his') render(); }
function vHis() {
  const H = S.hist; const rows = (H.rows || []).filter((m) => (!H.kind || m.kind === H.kind) && (!H.q || norm(m.article + ' ' + (m.lot || '') + ' ' + m.note + ' ' + (m.user || '')).includes(norm(H.q))));
  const hp = S.data.historyPurged;
  return `<div class="hd"><div><h1>Historique des mouvements</h1><p class="mut">Chaque entrée et sortie, avec qui l'a faite. Les 1 500 derniers mouvements sont affichés.</p>${hp ? `<p class="sm mut">Historique effacé le ${FDT(hp.at)} par ${esc(hp.by)}${hp.before ? ` (mouvements avant le ${FD(hp.before)})` : ''}.</p>` : ''}</div>
    <div class="row">${can('export') ? '<a class="btn" href="/api/export?kind=movements">Exporter tout (Excel)</a>' : ''}${can('admin') ? '<button class="btn d" data-a="purgeHist">Effacer l\'historique</button>' : ''}</div></div>
  <div class="row"><input class="in" style="max-width:380px" placeholder="Filtrer : article, lot, personne…" value="${esc(H.q)}" data-b="hist.q" data-r id="hq"><select class="in" style="width:auto" data-b="hist.kind" data-r><option value="">Tous les types</option>${Object.entries(KIND).map(([k, l]) => `<option value="${k}" ${H.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  ${H.rows === null ? '<p class="mut">Chargement…</p>' : rows.length ? `<div class="wrap"><table class="t"><thead><tr><th>Date</th><th>Article</th><th class="hs">Lot</th><th>Type</th><th class="r">Qté</th><th class="hs">Par</th></tr></thead><tbody>${rows.slice(0, 600).map((m) => `<tr><td class="sm">${FDT(m.at)}</td><td><b>${esc(m.article)}</b>${m.note ? `<br><span class="sm mut">${esc(m.note)}</span>` : ''}</td><td class="hs sm">${esc(m.lot || '')}</td><td>${KIND[m.kind] || m.kind}</td><td class="r b ${m.qty > 0 ? 'ok' : ''}">${sq(m.qty)}</td><td class="hs sm">${esc(m.user || '')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><p class="b">Aucun mouvement</p></div>'}`;
}

// ---------- Réglages ----------
function vSet() {
  const st = S.data.settings, A3 = can('admin');
  const section = (t, body) => `<section class="col" style="gap:12px"><h2>${t}</h2>${body}</section>`;
  return `<div class="hd"><h1>Réglages</h1></div>
  <div class="two"><div class="col" style="gap:32px">
    ${A3 ? section('Laboratoire', `<div class="f2"><label class="fld">Nom<input class="in" id="s-lab" value="${esc(st.labName)}"></label><label class="fld">Biologiste responsable<input class="in" id="s-bio" value="${esc(st.bio)}"></label><label class="fld">Délai de paiement (jours)<input class="in" id="s-due" inputmode="numeric" value="${esc(st.dueDays)}"></label></div><div><button class="btn" data-a="saveSet">Enregistrer</button></div>`) : ''}
    ${section('Mon compte', `<p>${esc(S.data.me.name)}, ${esc(roleName(S.data.me.role))}</p><div><button class="btn" data-a="myPin">Changer mon code</button></div>`)}
    ${A3 ? section('Utilisateurs', `<div class="wrap"><table class="t"><thead><tr><th>Nom</th><th>Rôle</th><th></th></tr></thead><tbody>${S.data.users.map((u) => `<tr class="${u.active ? '' : 'off'}"><td class="b">${esc(u.name)}</td><td>${esc(roleName(u.role))}${u.active ? '' : ' (désactivé)'}</td><td class="r"><button class="btn s" data-a="userEdit" data-id="${u.id}">${u.active ? 'Modifier' : 'Réactiver'}</button></td></tr>`).join('')}</tbody></table></div>
      <div><button class="btn" data-a="userEdit" data-id="">Ajouter un utilisateur</button></div>`) : ''}
    ${A3 ? section('Rôles et droits', `<p class="sm mut">Tout le monde peut consulter le stock, les péremptions et l'historique. Le reste dépend du rôle.</p><div>${S.data.roles.map((r) => { const n = S.data.users.filter((u) => u.role === r.id && u.active).length; return `<div class="li"><div class="g"><b>${esc(r.name)}</b><div class="sm mut">${r.locked ? 'Tous les droits' : r.perms.length ? esc(r.perms.map((p) => PSHORT[p] || p).join(', ')) : 'Consultation seulement'}</div></div><span class="sm mut">${plural(n, 'utilisateur', 'utilisateurs')}</span><button class="lnk" data-a="roleEdit" data-id="${esc(r.id)}">${r.locked ? 'Renommer' : 'Modifier'}</button></div>`; }).join('')}</div><div><button class="btn" data-a="roleEdit" data-id="">Ajouter un rôle</button></div>`) : ''}
    ${can('paillasses') ? section('Paillasses', `<div>${S.data.benches.map((b) => `<div class="li"><span class="g">${esc(b.name)}</span><button class="x" aria-label="Supprimer ${esc(b.name)}" data-a="benchDel" data-id="${b.id}">${ic('x')}</button></div>`).join('')}</div><div class="row"><input class="in" style="max-width:280px" id="newBench" placeholder="Nouvelle paillasse"><button class="btn" data-a="benchAdd">Ajouter</button></div>`) : ''}
    ${can('echanges') ? section('Laboratoires partenaires', `<div>${S.data.labs.filter((l) => l.active).map((l) => `<div class="li"><div class="g"><b>${esc(l.name)}</b>${l.phone ? `<div class="sm mut">${esc(l.phone)}</div>` : ''}</div><button class="lnk" data-a="labEdit" data-id="${l.id}">Modifier</button><button class="x" aria-label="Supprimer ${esc(l.name)}" data-a="labDel" data-id="${l.id}">${ic('x')}</button></div>`).join('') || '<p class="mut">Aucun laboratoire.</p>'}</div><div><button class="btn" data-a="labNew">Ajouter un laboratoire</button></div>`) : ''}
  </div><div class="col" style="gap:32px">
    ${section("Familles d'articles", `<div>${S.data.families.filter((f) => f.active).map((f) => `<div class="li"><span class="dot" style="background:${f.color}"></span><span class="g">${esc(f.name)}</span><span class="mut sm">${plural(D.active.filter((a) => a.family_id === f.id).length, 'article', 'articles')}</span>${A3 ? `<button class="lnk" data-a="famEdit" data-id="${f.id}">Modifier</button>` : ''}</div>`).join('')}</div>${A3 ? '<div><button class="btn" data-a="famEdit" data-id="">Ajouter une famille</button></div>' : ''}`)}
    ${A3 ? section('Importer depuis ForLab', `<p class="sm">Dans ForLab, exportez la liste des articles (ou des fournisseurs) vers Excel, enregistrez-la en CSV, puis choisissez le fichier. Colonnes reconnues : Code, Désignation, Famille, Fournisseur, Stock, Seuil ou Stock min, Prix achat, TVA, Unité, Code-barres, Lot, Péremption. Vous verrez un aperçu avant l'import.</p>
      <div class="row"><select class="in" style="width:auto" id="impKind"><option value="articles">Articles</option><option value="suppliers">Fournisseurs</option></select><label class="btn">Choisir un fichier CSV<input type="file" accept=".csv,.txt,text/csv" id="impFile" hidden></label></div>`) : ''}
    ${can('export') ? section('Exporter vers Excel', `<div class="row">${[['articles', 'Articles et stocks', 1], ['lots', 'Lots'], ['movements', 'Mouvements'], ['orders', 'Commandes', 1], ['invoices', 'Factures', 1]].filter((x) => !x[2] || $$()).map(([k, l]) => `<a class="btn s" href="/api/export?kind=${k}">${l}</a>`).join('')}</div><p class="sm mut">Fichiers CSV qui s'ouvrent dans Excel.</p>`) : ''}
    ${can('export') ? section('Sauvegardes', `<p class="sm">Une copie de la base est faite automatiquement chaque jour dans le dossier <b>sauvegardes</b> (les 30 dernières sont gardées). Copiez ce dossier sur une clé USB de temps en temps.</p>
      <p class="sm mut">Dernière sauvegarde : ${esc(FDT(S.data.lastBackup) || 'aucune')}</p><div><button class="btn" data-a="backup">Sauvegarder maintenant</button></div>
      ${A3 && S.data.backups.length ? `<div style="max-height:260px;overflow:auto">${S.data.backups.slice(0, 40).map((b) => `<div class="li"><span class="g sm">${esc(b.name)}</span><span class="sm mut">${N(Math.round(b.size / 1024))} Ko</span><button class="btn s" data-a="restore" data-f="${esc(b.name)}">Restaurer</button></div>`).join('')}</div>` : ''}`) : ''}
    ${A3 ? section('Mises à jour', `<p>Version installée : <b>${esc(S.data.version)}</b></p>${S.data.updatesOn ? `<p class="sm mut">L'ordinateur ne se connecte à internet que quand vous cliquez ici. Une sauvegarde est faite avant chaque mise à jour.</p>
      ${S.upd ? `<div class="note">${S.upd.available ? `<b>Version ${esc(S.upd.latest)} disponible</b>${S.upd.date ? ` (${esc(FD(S.upd.date))})` : ''}${S.upd.notes ? `<p class="sm" style="margin-top:6px;white-space:pre-line">${esc(S.upd.notes)}</p>` : ''}` : 'Vous avez déjà la dernière version.'}</div>` : ''}
      <div class="row"><button class="btn" data-a="updCheck" ${S.updBusy ? 'disabled' : ''}>${S.updBusy === 'check' ? 'Recherche…' : 'Rechercher une mise à jour'}</button>${S.upd && S.upd.available ? `<button class="btn p" data-a="updInstall" ${S.updBusy ? 'disabled' : ''}>${S.updBusy === 'install' ? 'Installation…' : 'Installer la version ' + esc(S.upd.latest)}</button>` : ''}</div>` : '<p class="sm mut">Les mises à jour ne sont pas réglées sur cet ordinateur (fichier config.json).</p>'}`) : ''}
    ${A3 ? section("Fin d'année", `<p class="sm">Les numéros de bons et de commandes repartent à 0001 automatiquement au 1er janvier. Ce bouton crée une archive de l'année, à garder à part.</p><div><button class="btn" data-a="yearClose">Archiver l'année</button></div>`) : ''}
  </div></div>`;
}

// ---------- fenêtres ----------
function dlg(inner, wide) { return `<button class="scr" data-a="close" aria-label="Fermer"></button><div class="dlg ${wide ? 'w' : ''}" role="dialog" aria-modal="true">${inner}</div>`; }
function modalView() {
  const m = S.modal; if (!m) return '';
  if (m.type === 'art') return artForm();
  if (m.type === 'form') {
    return dlg(`<form class="col" style="gap:14px" data-f="modalForm"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2>${esc(m.title)}</h2>${X('close')}</div>
      ${m.text ? `<p>${esc(m.text)}</p>` : ''}
      ${(m.fields || []).map((f, i) => f.type === 'select' ? `<label class="fld">${esc(f.label)}<select class="in" data-b="modal.v.${f.k}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${String(m.v[f.k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`
        : f.type === 'perms' ? `<div class="fld">${esc(f.label)}<div class="col" style="gap:2px">${Object.entries(S.data.permLabels).map(([k, l]) => `<label class="chk" style="font-weight:400"><input type="checkbox" ${m.v.perms.includes(k) ? 'checked' : ''} ${f.locked ? 'disabled' : ''} data-a2="permTog" data-k="${k}"> ${esc(l)}</label>`).join('')}</div></div>`
        : f.type === 'colors' ? `<div class="fld">${esc(f.label)}<div class="row">${['#8a63b8', '#4b9bd6', '#3c9468', '#dba514', '#c06a3c', '#7a8794', '#d0457a', '#2a9d9a', '#5b6bd6', '#9c6b3f'].map((c) => `<button type="button" class="sw ${m.v[f.k] === c ? 'on' : ''}" style="background:${c}" data-a="pickColor" data-k="${f.k}" data-c="${c}" aria-label="Couleur ${c}"></button>`).join('')}</div></div>`
        : `<label class="fld">${esc(f.label)}<input class="in" id="mf-${i}" type="${f.type || 'text'}" ${f.type === 'password' ? 'inputmode="numeric" autocomplete="new-password"' : ''} value="${esc(m.v[f.k] ?? '')}" data-b="modal.v.${f.k}" placeholder="${esc(f.ph || '')}"></label>`).join('')}
      ${m.err ? `<p class="bad" role="alert">${esc(m.err)}</p>` : ''}
      <div class="row" style="justify-content:flex-end">${m.extra ? `<button type="button" class="btn d" data-a="modalExtra" style="margin-right:auto">${esc(m.extra.label)}</button>` : ''}${m.noCancel ? '' : '<button type="button" class="btn" data-a="close">Annuler</button>'}<button class="btn ${m.danger ? 'dp' : 'p'}">${esc(m.ok || 'Valider')}</button></div></form>`, m.wide);
  }
  if (m.type === 'link') {
    const res = m.q ? D.active.filter((a) => match(a, m.q)).slice(0, 8) : [];
    return dlg(`<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2>Code-barres inconnu</h2>${X('close')}</div>
      <p>Ce code n'est encore sur aucun article : <b>${esc(m.gtin)}</b>${m.g && m.g.lot ? `<br><span class="sm mut">Lot ${esc(m.g.lot)}${m.g.expiry ? ', péremption ' + FD(m.g.expiry) : ''}</span>` : ''}</p>
      <p class="sm">Choisissez l'article de cette boîte. Le code-barres sera enregistré dessus, et les prochains bips seront reconnus tout seuls.</p>
      <input class="in" id="linkq" placeholder="Chercher l'article (nom ou code)" value="${esc(m.q)}" data-b="modal.q" data-r autocomplete="off">
      <div class="pick" style="max-height:300px">${res.map((a) => `<button data-a="linkPick" data-id="${a.id}">${tube(a)}<span style="flex:1"><b>${esc(a.name)}</b><br><span class="sm mut">${esc(a.code)}${a.barcode ? ', a déjà le code ' + esc(a.barcode) : ''}</span></span></button>`).join('') || `<div class="empty sm">${m.q ? 'Aucun article trouvé.' : 'Tapez quelques lettres.'}</div>`}</div>
      <div class="row" style="justify-content:flex-end">${can('articles') ? '<button class="btn" data-a="linkNew" style="margin-right:auto">Créer un nouvel article avec ce code</button>' : ''}<button class="btn" data-a="close">Ignorer ce bip</button></div>`, true);
  }
  if (m.type === 'import') {
    const p = m.preview;
    return dlg(`<div class="row" style="justify-content:space-between"><h2>Aperçu de l'import</h2>${X('close')}</div>
      <p>Fichier : <b>${esc(m.name)}</b>, ${N(p.total ?? p.created + p.updated)} lignes.</p>
      <ul style="margin:0;padding-left:20px;line-height:1.7"><li>${plural(p.created, 'nouvel élément créé', 'nouveaux éléments créés')}</li><li>${plural(p.updated, 'élément existant mis à jour', 'éléments existants mis à jour')}</li>
      ${p.stockRows !== undefined ? `<li>${plural(p.stockRows, 'stock repris', 'stocks repris')} (en lot « IMPORT » si le fichier n'a pas de lot)</li>` : ''}${p.skipped ? `<li>${p.skipped} lignes sans désignation ignorées</li>` : ''}
      ${p.newFamilies && p.newFamilies.length ? `<li>Familles ajoutées : ${esc(p.newFamilies.join(', '))}</li>` : ''}${p.newSuppliers && p.newSuppliers.length ? `<li>Fournisseurs ajoutés : ${esc(p.newSuppliers.join(', '))}</li>` : ''}</ul>
      <p class="sm mut">Colonnes reconnues : ${esc(p.columns.map((k) => COLN[k] || k).join(', '))}.</p>
      ${p.stockRows ? '<div class="note sm">Importer deux fois le même fichier ajouterait le stock deux fois. Une sauvegarde est faite juste avant.</div>' : ''}
      <div class="row" style="justify-content:flex-end"><button class="btn" data-a="close">Annuler</button><button class="btn p" data-a="impRun">Importer</button></div>`, true);
  }
  return '';
}
function openForm(o) { S.modal = { type: 'form', v: {}, ...o }; render(); setTimeout(() => { const i = document.querySelector('.dlg input:not([type=hidden])'); if (i) i.focus(); }, 30); }
function confirmBox(title, text, ok, fn, danger = true) { openForm({ title, text, ok, danger, onOk: fn }); }
function openPinChange(forced) {
  openForm({ title: forced ? 'Choisissez votre code' : 'Changer mon code', text: forced ? 'Vous utilisez le code de départ 0000. Choisissez un code à vous (4 à 8 chiffres).' : '', ok: 'Enregistrer',
    v: { old: forced ? '0000' : '', pin: '', pin2: '' }, fields: [...(forced ? [] : [{ k: 'old', label: 'Code actuel', type: 'password' }]), { k: 'pin', label: 'Nouveau code', type: 'password' }, { k: 'pin2', label: 'Répétez le nouveau code', type: 'password' }],
    onOk: async (v) => { if (v.pin !== v.pin2) return 'Les deux codes ne sont pas identiques.'; const r = await act('me.pin', { old: v.old, pin: v.pin }); return r ? true : false; } });
}

// ---------- impression ----------
function doPrint(html) { $('#print').innerHTML = html; setTimeout(() => window.print(), 50); }
const printHead = (title, right = '') => `<div class="hdr"><div><h1>${esc(title)}</h1><div>${esc(S.data.settings.labName)}</div>${S.data.settings.bio ? `<div>${esc(S.data.settings.bio)}</div>` : ''}</div><div style="text-align:right">${right}</div></div>`;
function printOrderHtml(no, supId, date, lines, note) {
  const s = D.sup.get(supId) || {}; let ht = 0, tv = 0;
  if (!$$()) return printHead('Bon de commande ' + (no || ''), `<b>${esc(s.name || '')}</b><br>${esc(s.phone || '')}<br>${esc(s.email || '')}<br>Date : ${FD(date)}`) + `<table><thead><tr><th>Code</th><th>Désignation</th><th class="r">Qté</th><th>Unité</th></tr></thead><tbody>${lines.map((l) => { const a = art(l.article_id); return `<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td class="r">${N(l.qty)}</td><td>${esc(a.unit)}</td></tr>`; }).join('')}</tbody></table>${note ? `<p>Remarque : ${esc(note)}</p>` : ''}<div class="sig"><span>Cachet et signature</span><span></span></div>`;
  const rows = lines.map((l) => { const a = art(l.article_id); const t = l.qty * l.price; ht += t; tv += t * a.vat / 100; return `<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td class="r">${N(l.qty)}</td><td>${esc(a.unit)}</td><td class="r">${DH(l.price)}</td><td class="r">${DH(t)}</td></tr>`; }).join('');
  return printHead('Bon de commande ' + (no || ''), `<b>${esc(s.name || '')}</b><br>${esc(s.phone || '')}<br>${esc(s.email || '')}<br>Date : ${FD(date)}`) +
    `<table><thead><tr><th>Code</th><th>Désignation</th><th class="r">Qté</th><th>Unité</th><th class="r">Prix U. HT</th><th class="r">Total HT</th></tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><td colspan="5" class="r">Total HT</td><td class="r">${DH(ht)}</td></tr><tr><td colspan="5" class="r">TVA</td><td class="r">${DH(tv)}</td></tr><tr><td colspan="5" class="r"><b>Total TTC</b></td><td class="r"><b>${DH(ht + tv)}</b></td></tr></tfoot></table>
    ${note ? `<p>Remarque : ${esc(note)}</p>` : ''}<div class="sig"><span>Cachet et signature</span><span></span></div>`;
}
function printSlipHtml(s) {
  return printHead((s.kind === 'R' ? 'Bon de retour ' : 'Bon de sortie ') + s.no, `Date : ${FDT(s.at)}<br>${s.kind === 'R' ? 'Vient de' : 'Pour'} : <b>${esc(s.bench)}</b><br>Par : ${esc(s.user || '')}${s.cancelled_at ? '<br><b>ANNULÉ</b>' : ''}`) +
    `<table><thead><tr><th>Code</th><th>Désignation</th><th>Lot</th><th>Péremption</th><th class="r">Qté</th></tr></thead><tbody>${s.lines.map((l) => { const a = art(l.article_id); const lot = a.lots.find((x) => x.id === l.lot_id); return `<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td>${esc(lot ? lot.lot : '')}</td><td>${lot && lot.expiry ? FD(lot.expiry) : ''}</td><td class="r">${N(l.qty)}</td></tr>`; }).join('')}</tbody></table>
    ${s.note ? `<p>Remarque : ${esc(s.note)}</p>` : ''}<div class="sig"><span>Remis par</span><span>Reçu par</span></div>`;
}

// ---------- rendu ----------
let rendering = false;
function render() {
  if (rendering) { setTimeout(render, 0); return; }
  rendering = true;
  try { renderNow(); } finally { rendering = false; }
}
function renderNow() {
  const app = $('#app');
  const ae = document.activeElement; const fid = ae && ae.id; let s0, s1; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) {}
  const scroll = $('.body') ? $('.body').scrollTop : 0, dscroll = $('.dr') ? $('.dr').scrollTop : 0;
  if (!S.data) { app.innerHTML = loginView(); }
  else {
    derive();
    const V = { val: vVal, home: vHome, art: vArt, sor: vSor, cmd: vCmd, liv: vLiv, per: vPer, inv: vInv, ech: vEch, reg: vReg, fou: vFou, his: vHis, set: vSet }[S.view] || vHome;
    app.innerHTML = shell(V()) + (S.det && !S.modal ? detView() : '') + (S.lot && !S.modal && !S.det ? lotView() : '') + modalView() +
      (S.toast ? `<div class="toast ${S.toast.err ? 'err' : ''}" role="status"><span>${esc(S.toast.msg)}</span>${S.toast.undo ? '<button data-a="undo">Annuler</button>' : ''}<button class="x" aria-label="Fermer le message" data-a="noToast">${ic('x')}</button></div>` : '');
  }
  if ($('.body')) $('.body').scrollTop = scroll;
  if ($('.dr')) $('.dr').scrollTop = dscroll;
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); try { if (s0 != null) el.setSelectionRange(s0, s1); } catch (e) {} } }
  else if (!S.data) { const p = $('#pin'); if (p) p.focus(); }
}

// ---------- liaisons ----------
function setPath(path, val) { const k = path.split('.'); let o = S; for (let i = 0; i < k.length - 1; i++) { if (o[k[i]] == null) o[k[i]] = {}; o = o[k[i]]; } o[k[k.length - 1]] = val; }
document.addEventListener('input', (e) => {
  const el = e.target; const b = el.dataset.b; if (!b) return;
  setPath(b, el.type === 'checkbox' ? el.checked : el.value);
  if (b.startsWith('sor.lines.') && b.endsWith('lot_id')) { const l = S.sor.lines[+b.split('.')[2]]; l.lot_id = el.value ? +el.value : ''; }
  if (b === 'lotq') searchLots();
  if (el.hasAttribute('data-r') || el.type === 'checkbox' || el.tagName === 'SELECT') render();
  else if (el.hasAttribute('data-r2')) { clearTimeout(el._t); el._t = setTimeout(render, 450); }
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.a2) { H2[el.dataset.a2](el); return; }
  if (el.id === 'impFile' && el.files[0]) { importFile(el.files[0]); el.value = ''; }
  if (el.hasAttribute('data-r2')) render();
});
document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (e.key === 'Escape') { if (S.modal || S.det || S.lot) { H.close(); return; } if (S.q || S.cmd.pq) { S.q = ''; S.cmd.pq = ''; render(); return; } }
  if (e.key !== 'Enter' || el.tagName === 'TEXTAREA') return;
  if (el.dataset.a2) { e.preventDefault(); H2[el.dataset.a2](el); return; }
  if (el.id === 'q') { e.preventDefault(); const f = findByScan(el.value); const list = D.active.filter((a) => match(a, S.q)); const a = f ? f.a : list[0]; if (a) openArt(a.id); return; }
  if (el.id === 'bq') { e.preventDefault(); const f = findByScan(el.value); const list = D.active.filter((a) => (S.sor.mode === 'R' || a.stock > 0) && match(a, S.sor.bq)); const a = f ? f.a : list.length === 1 ? list[0] : null; if (a) { let lot = null; if (f && f.g && f.g.lot) { const x = a.lots.find((y) => y.lot === f.g.lot); if (x) lot = x.id; } addSlip(a.id, lot); render(); } else toast(list.length ? 'Plusieurs articles correspondent : touchez le bon dans la liste.' : 'Aucun article trouvé pour ce code.', null, true); return; }
  if (el.id === 'pq') { e.preventDefault(); const f = findByScan(el.value); const list = D.active.filter((a) => match(a, S.cmd.pq)); const a = f ? f.a : list.length === 1 ? list[0] : null; if (a) H.toOrder({ id: a.id }); return; }
  if (el.id === 'recScan') { e.preventDefault(); recScan(el.value); return; }
  if (el.id === 'recAdd') { e.preventDefault(); const f = findByScan(el.value); const list = D.active.filter((a) => match(a, S.rec.aq)); const a = f ? f.a : list.length === 1 ? list[0] : null; if (a) H.recAdd({ id: a.id }); return; }
  if (el.id === 'invscan') { e.preventDefault(); const v = el.value; el.value = ''; invScanCode(v); setTimeout(() => $('#invscan') && $('#invscan').focus(), 0); return; }
  if (el.id === 'linkq') { e.preventDefault(); return; }
  if (el.id === 'invq') { e.preventDefault(); const l = invList(); if (l.length) { const i = document.getElementById('ic-' + l[0].id); if (i) { i.focus(); i.select(); } } else toast('Aucun article trouvé.', null, true), render(); return; }
  if (el.id && el.id.startsWith('ic-') && S.inv.q) { e.preventDefault(); S.inv.q = ''; render(); const q = $('#invq'); if (q) q.focus(); return; }
  if (el.id === 'newBench') { e.preventDefault(); H.benchAdd(); }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target.dataset.f;
  if (f === 'login') doLogin();
  if (f === 'artSave') { const v = S.modal.v, after = S.modal.after;
    await act('article.save', v, { then: (r) => {
      S.modal = null; derive();
      if (after && after.type === 'scan') { countScan(art(r.id), after.g, after.n); setTimeout(() => $('#invscan') && $('#invscan').focus(), 30); return; }
      if (after && after.type === 'inv') { S.inv.q = art(r.id).code; if (S.inv.scan) S.inv.scan = false; setTimeout(() => { const i = document.getElementById('ic-' + r.id); if (i) i.focus(); }, 60); return; }
      S.det = r.id; openArt(r.id); } }); }
  if (f === 'modalForm') { const m = S.modal; const r = await m.onOk(m.v); if (r === true || r === undefined) { if (S.modal === m) S.modal = null; render(); } else if (typeof r === 'string') { m.err = r; render(); } }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.find') && (S.q || S.cmd.pq || (S.rec && S.rec.aq) || (S.ech.aq && !S.ech.art))) { S.q = ''; S.cmd.pq = ''; if (S.rec) S.rec.aq = ''; S.ech.aq = ''; if (!e.target.closest('[data-a]')) { render(); return; } }
  const el = e.target.closest('[data-a]'); if (!el) return;
  const fn = H[el.dataset.a]; if (!fn) return;
  e.preventDefault(); fn({ ...el.dataset, id: /^\d+$/.test(el.dataset.id || '') ? +el.dataset.id : el.dataset.id }, el);
});

const H2 = {
  permTog: (el) => { const p = S.modal.v.perms, k = el.dataset.k; const i = p.indexOf(k); if (el.checked && i < 0) p.push(k); if (!el.checked && i >= 0) p.splice(i, 1); },
  thrSet: (el) => act('article.threshold', { id: S.det, threshold: num(el.value) }),
  slipSet: (el) => { const l = S.sor.lines[+el.dataset.i]; const a = art(l.article_id); let q = num(el.value); if (S.sor.mode === 'S') q = Math.min(q, l.lot_id ? (a.lots.find((x) => x.id === +l.lot_id) || {}).qty || 0 : a.stock); if (q > 0) l.qty = q; else S.sor.lines.splice(+el.dataset.i, 1); render(); },
  draftSet: (el) => act('draft.set', { article_id: +el.dataset.id, qty: Math.max(0, num(el.value)) }, { quiet: true }),
};
const H = {
  pickUser: (d) => { S.login.uid = d.id; S.login.err = ''; render(); $('#pin') && $('#pin').focus(); },
  logout: async () => { S.toast = null; S.modal = null; S.det = null; S.view = 'home'; try { await api('/api/logout', {}); } catch (e) {} showLogin(); },
  nav: (d) => go(d.v),
  close: () => { const back = S.modal && S.modal.onCancel; S.modal = back || null; if (!back) { S.det = null; S.lot = null; } render(); },
  undo: async () => { const u = S.toast && S.toast.undo; S.toast = null; if (u) { const { type, ...p } = u; await act(type, p); } },
  noToast: () => { S.toast = null; render(); },
  openArt: (d) => { S.lot = null; openArt(d.id); },
  newSlip: () => go('sor', { sor: { ...S.sor, mode: 'S' } }),
  toSlip: (d) => { S.det = null; S.lot = null; if (S.sor.mode !== 'S') S.sor = { ...S.sor, mode: 'S', lines: [] }; addSlip(d.id, d.lot ? +d.lot : null); go('sor'); },
  toOrder: async (d) => { const a = art(d.id); S.cmd.pq = ''; await act('draft.set', { article_id: a.id, qty: D.drafts.get(a.id) || Math.max(1, Math.ceil(Math.max(a.conso * 2, a.threshold * 2) - a.stock)) }, { quiet: true }); S.cmd.sup = a.supplier_id || 0; go('cmd'); toast(`${a.name} ajouté à la commande.`); render(); },
  prepare: async () => { await act('draft.suggest'); const first = S.data.drafts[0]; S.cmd.sup = first ? (art(first.article_id).supplier_id || 0) : null; go('cmd'); },
  setF: (d) => { S.art[d.k] = d.val; render(); },
  clearF: () => { Object.assign(S.art, { st: '', fam: '', sup: '' }); render(); },
  sort: (d) => { if (S.art.sort === d.k) S.art.dir = -S.art.dir; else { S.art.sort = d.k; S.art.dir = 1; } render(); },
  newArt: () => { S.det = null; S.modal = { type: 'art', v: { id: '', name: '', code: '', barcode: '', family_id: S.art.fam || (S.data.families[0] || {}).id || '', supplier_id: S.art.sup || '', unit: 'coffret', threshold: '2', price: '', vat: '20', track_expiry: true, notes: '' } }; render(); setTimeout(() => $('#f-name') && $('#f-name').focus(), 30); },
  editArt: (d) => { const a = art(d.id); S.det = null; S.modal = { type: 'art', v: { id: a.id, name: a.name, code: a.code, barcode: a.barcode, family_id: a.family_id || '', supplier_id: a.supplier_id || '', unit: a.unit, threshold: N(a.threshold).replace(/\u202f/g, ''), price: String(a.price).replace('.', ','), vat: N(a.vat), track_expiry: !!a.track_expiry, notes: a.notes } }; render(); },
  formFam: (d) => { S.modal.v.family_id = d.id; render(); },
  delArt: () => { const v = S.modal.v; confirmBox('Supprimer cet article ?', `« ${v.name} » sera supprimé. S'il a un historique, il sera archivé et pourra être réactivé.`, 'Supprimer', async () => !!(await act('article.delete', { id: v.id }))); },
  restoreArt: (d) => { const a = art(d.id); act('article.save', { ...a, track_expiry: !!a.track_expiry }); },
  thr: (d) => { const a = art(S.det); act('article.threshold', { id: a.id, threshold: Math.max(0, a.threshold + +d.d) }); },
  retireLot: (d) => { const a = D.arts.find((x) => x.lots.some((l) => l.id === d.id)); const l = a && a.lots.find((x) => x.id === d.id); if (!l) return; confirmBox('Retirer ce lot du stock ?', `${U(l.qty, a.unit)} de « ${a.name} », lot ${l.lot}, seront sortis du stock${l.expiry && days(l.expiry) < 0 ? ' comme périmés' : ''}.`, 'Retirer', async () => { const r = await act('lot.retire', { id: l.id }); if (r && S.det) openArt(S.det); if (r && S.lot) openLot(S.lot.id); return !!r; }); },
  editLot: (d) => { const fromLot = S.lot && S.lot.id === d.id && S.lot.d; const a = fromLot ? art(S.lot.d.article_id) : D.arts.find((x) => x.lots.some((l) => l.id === d.id)); const l = fromLot ? S.lot.d : a.lots.find((x) => x.id === d.id); openForm({ title: 'Corriger le lot', text: a.name, ok: 'Enregistrer', v: { lot: l.lot, expiry: l.expiry || '' }, fields: [{ k: 'lot', label: 'N° de lot' }, { k: 'expiry', label: 'Péremption', type: 'date' }], onOk: async (v) => { const r = await act('lot.edit', { id: l.id, ...v }); if (r && S.det) openArt(S.det); if (r && fromLot) openLot(d.id); return !!r; } }); },
  sorMode: (d) => { if (S.sor.mode !== d.m) S.sor = { ...S.sor, mode: d.m, lines: [], bq: '' }; render(); },
  setBench: (d) => { S.sor.bench = d.n; render(); },
  addSlip: (d) => { addSlip(d.id); render(); setTimeout(() => $('#bq') && $('#bq').focus(), 0); },
  slipQ: (d) => { const l = S.sor.lines[+d.i]; const a = art(l.article_id); const max = S.sor.mode === 'R' ? Infinity : l.lot_id ? (a.lots.find((x) => x.id === +l.lot_id) || {}).qty || 0 : a.stock; const q = Math.min(max, l.qty + +d.d); if (q <= 0) S.sor.lines.splice(+d.i, 1); else l.qty = q; if (+d.d > 0 && q === l.qty && l.qty >= max && max !== Infinity) toast('Tout le stock disponible est sur le bon.', null, true); render(); },
  slipDel: (d) => { S.sor.lines.splice(+d.i, 1); render(); },
  setLab: (d) => { S.sor.lab = d.id; render(); },
  slipOk: async () => { const F = S.sor;
    if (F.mode === 'P') { const r = await act('exchange.batch', { lab_id: F.lab, dir: 'P', note: F.note, lines: F.lines }, { then: () => { F.lines = []; F.note = ''; } }); if (r) confirmBox('Imprimer le bon de prêt ?', `${r.grp} enregistré. Le labo peut signer le bon à la remise.`, 'Imprimer', () => { printExchange(r.grp); return true; }, false); return; }
    await act('slip.create', { kind: F.mode, bench: F.bench, note: F.note, lines: F.lines }, { then: () => { F.lines = []; F.note = ''; } }); },
  printSlip: (d) => { const s = S.data.slips.find((x) => x.id === d.id); if (s) doPrint(printSlipHtml(s)); },
  cancelSlip: (d) => { const s = S.data.slips.find((x) => x.id === d.id); confirmBox(`Annuler le bon ${s.no} ?`, s.kind === 'S' ? 'Les quantités reviendront dans leurs lots.' : 'Les quantités retournées seront retirées du stock.', 'Annuler le bon', async () => !!(await act('slip.cancel', { id: s.id }))); },
  suggest: async () => { await act('draft.suggest'); const first = S.data.drafts.find((x) => (art(x.article_id).supplier_id || 0) === S.cmd.sup) || S.data.drafts[0]; if (first) S.cmd.sup = art(first.article_id).supplier_id || 0; render(); },
  cmdSup: (d) => { S.cmd.sup = d.id || 0; S.cmd.pq = ''; if (d.go) go('cmd'); else render(); },
  draftQ: (d) => { const q = (D.drafts.get(d.id) || 0) + +d.d; act('draft.set', { article_id: d.id, qty: Math.max(q, 0) }, { quiet: true }); },
  draftDel: (d) => act('draft.set', { article_id: d.id, qty: 0 }, { quiet: true }),
  orderSend: async () => { const sid = S.cmd.sup; const r = await act('order.send', { supplier_id: sid, note: S.cmd.note }, { then: () => { S.cmd.note = ''; } }); if (r) { const o = S.data.orders.find((x) => x.id === r.orderId); if (o) confirmBox('Imprimer le bon de commande ?', `Commande ${o.no} enregistrée pour ${(D.sup.get(o.supplier_id) || {}).name}.`, 'Imprimer', () => { doPrint(printOrderHtml(o.no, o.supplier_id, o.at, o.lines, o.note)); return true; }, false); } },
  printDraft: () => { const sid = S.cmd.sup; const lines = S.data.drafts.filter((x) => (art(x.article_id).supplier_id || 0) === sid).map((x) => ({ article_id: x.article_id, qty: x.qty, price: art(x.article_id).price })); doPrint(printOrderHtml('(brouillon)', sid, S.data.today, lines, S.cmd.note)); },
  printOrder: (d) => { const o = S.data.orders.find((x) => x.id === d.id); doPrint(printOrderHtml(o.no, o.supplier_id, o.at, o.lines, o.note)); },
  cancelOrder: (d) => { const o = S.data.orders.find((x) => x.id === d.id); const part = o.status === 'partielle'; confirmBox(part ? `Clôturer la commande ${o.no} ?` : `Annuler la commande ${o.no} ?`, part ? "Le reste ne sera plus attendu. Ce qui a déjà été reçu reste en stock." : 'Elle ne sera plus attendue en livraison.', part ? 'Clôturer' : 'Annuler la commande', async () => !!(await act('order.cancel', { id: o.id }))); },
  receive: (d) => { const o = S.data.orders.find((x) => x.id === d.id); startRec(o); go('liv', { rec: S.rec }); },
  recFree: () => { startRec(null); render(); },
  recBack: () => { S.rec = null; S.recErr = ''; render(); },
  recQ: (d) => { const l = S.rec.lines[+d.i]; l.qty = Math.max(0, num(l.qty) + +d.d); render(); },
  recDel: (d) => { S.rec.lines.splice(+d.i, 1); render(); },
  recAdd: (d) => { const a = art(d.id); S.rec.lines.push({ article_id: a.id, qty: 1, lot: '', expiry: '', price: a.price }); S.rec.aq = ''; if (!S.rec.supplier_id && a.supplier_id) S.rec.supplier_id = a.supplier_id; render(); },
  recOk: async () => {
    const rc = S.rec; const k = rc.lines.filter((l) => num(l.qty) > 0);
    if (rc.free && !rc.supplier_id) { S.recErr = 'Choisissez le fournisseur.'; render(); return; }
    if (!k.length) { S.recErr = 'Indiquez au moins une quantité reçue.'; render(); return; }
    if (k.some((l) => !l.lot || (art(l.article_id).track_expiry && !l.expiry))) { S.recErr = 'Il manque un lot ou une date.'; render(); return; }
    S.recErr = '';
    await act('delivery.receive', { ...rc, lines: rc.lines.map((l) => ({ ...l, qty: num(l.qty), price: l.price === '' ? '' : num(l.price) })) }, { then: () => { S.rec = null; } });
  },
  perM: (d) => { S.per.month = d.m && S.per.month !== d.m ? d.m : null; render(); },
  invFam: (d) => { S.inv.key = d.id; S.inv.q = ''; render(); },
  valTtc: (d) => { S.val.ttc = !!d.v; render(); },
  valBy: (d) => { S.val.by = d.k; render(); },
  valNoPrice: () => { Object.assign(S.art, { st: 'noprice', fam: '', sup: '' }); go('art'); },
  printVal: () => { const T = S.val.ttc; const v = (a, q) => q * (a.price || 0) * (T ? 1 + (a.vat || 0) / 100 : 1); const rows = D.active.filter((a) => a.stock > 0).map((a) => ({ a, val: v(a, a.stock) })).sort((p, q) => q.val - p.val); const tot = rows.reduce((t, x) => t + x.val, 0);
    doPrint(printHead('Estimation du stock', `Au ${FD(S.data.today)}<br>Valeur ${T ? 'TTC' : 'HT'} : <b>${DH(tot)}</b>`) + `<table><thead><tr><th>Code</th><th>Désignation</th><th class="r">Quantité</th><th class="r">Prix U. ${T ? 'TTC' : 'HT'}</th><th class="r">Valeur</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${esc(x.a.code)}</td><td>${esc(x.a.name)}</td><td class="r">${U(x.a.stock, x.a.unit)}</td><td class="r">${x.a.price > 0 ? DH(v(x.a, 1)) : 'sans prix'}</td><td class="r">${DH(x.val)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4" class="r"><b>Total</b></td><td class="r"><b>${DH(tot)}</b></td></tr></tfoot></table>`); },
  purgeHist: () => openForm({ title: "Effacer l'historique ?", text: "Les mouvements effacés ne pourront plus être consultés ici ni dans les fiches articles. Le stock, les lots, les bons, les commandes et les factures ne changent pas. Une sauvegarde est faite juste avant. Pensez à exporter l'historique d'abord si vous voulez le garder.", ok: 'Effacer', danger: true,
    v: { mode: 'before', before: S.data.today.slice(0, 4) + '-01-01', pin: '' },
    fields: [{ k: 'mode', label: 'Que faut-il effacer ?', type: 'select', options: [['before', 'Les mouvements avant une date'], ['all', 'Tout l\'historique']] }, { k: 'before', label: 'Avant le (seulement si « avant une date »)', type: 'date' }, { k: 'pin', label: 'Votre code, pour confirmer', type: 'password' }],
    onOk: async (v) => { const r = await act('history.purge', v); if (!r) return false; loadHistory(); return true; } }),
  invScan: () => { S.inv.scan = !S.inv.scan; S.inv.q = ''; render(); setTimeout(() => $('#invscan') && $('#invscan').focus(), 30); },
  scanUndo: () => { const I = S.inv, x = I.log.pop(); if (!x) return; I.cnt[x.id] = String(Math.max(0, num(I.cnt[x.id]) - x.n)); if (x.key && I.lots[x.id] && I.lots[x.id][x.key]) { I.lots[x.id][x.key].qty -= x.n; if (I.lots[x.id][x.key].qty <= 0) delete I.lots[x.id][x.key]; } if (!I.log.some((y) => y.id === x.id)) { delete I.cnt[x.id]; delete I.lots[x.id]; I.order = I.order.filter((i) => i !== x.id); } const a = art(x.id); I.last = { ok: true, title: a.name, sub: `Bip annulé (−${N(x.n)})`, total: U(num(I.cnt[x.id] || 0), a.unit) }; render(); setTimeout(() => $('#invscan') && $('#invscan').focus(), 0); },
  scanReset: () => confirmBox('Tout recommencer ?', 'Les quantités scannées depuis le début seront effacées. Rien n\'a encore été enregistré.', 'Effacer', () => { Object.assign(S.inv, { cnt: {}, lots: {}, order: [], log: [], last: null }); return true; }),
  artTab: (d) => { S.art.tab = d.k; render(); setTimeout(() => { const i = $(d.k === 'lot' ? '#lotq' : '#q'); if (i && d.k === 'lot') i.focus(); }, 0); },
  openLot: (d) => openLot(d.id),
  lotBlock: (d) => { const id = d.id; openForm({ title: 'Bloquer ce lot ?', text: "Le lot reste en stock mais personne ne pourra le sortir ni le prêter tant qu'il est bloqué.", ok: 'Bloquer', danger: true, v: { reason: '' }, fields: [{ k: 'reason', label: 'Raison', ph: 'Contrôle qualité non conforme, rappel du fournisseur…' }], onOk: async (v) => { const r = await act('lot.block', { id, reason: v.reason }); if (!r) return false; openLot(id); return true; } }); },
  lotUnblock: async (d) => { const r = await act('lot.unblock', { id: d.id }); if (r) openLot(d.id); },
  invNewArt: () => { H.newArt(); S.modal.v.family_id = S.inv.by === 'fam' && S.inv.key ? S.inv.key : S.modal.v.family_id; S.modal.v.supplier_id = S.inv.by === 'sup' && S.inv.key ? S.inv.key : ''; S.modal.after = { type: 'inv' }; render(); },
  linkNew: () => { const m = S.modal; H.newArt(); S.modal.v.barcode = m.gtin; S.modal.after = { type: 'scan', g: m.g, n: m.n }; render(); setTimeout(() => $('#f-name') && $('#f-name').focus(), 30); },
  linkPick: async (d) => { const m = S.modal; const r = await act('article.barcode', { id: d.id, barcode: m.gtin }); if (!r) return; S.modal = null; countScan(art(d.id), m.g, m.n); render(); setTimeout(() => $('#invscan') && $('#invscan').focus(), 30); },
  invClear: () => { S.inv.q = ''; render(); setTimeout(() => $('#invq') && $('#invq').focus(), 0); },
  invOk: () => { const ck = Object.keys(S.inv.cnt).filter((k) => S.inv.cnt[k] !== ''); confirmBox('Valider l\'inventaire ?', `${plural(ck.length, 'article compté', 'articles comptés')}. Le stock de chaque article compté sera remplacé par la quantité comptée.`, 'Valider', async () => !!(await act('count.validate', { family_id: S.inv.by === 'fam' ? S.inv.key || null : null, lines: ck.map((k) => ({ article_id: +k, counted: S.inv.cnt[k], lots: S.inv.lots[k] ? Object.values(S.inv.lots[k]) : [] })) }, { then: () => { Object.assign(S.inv, { cnt: {}, lots: {}, order: [], log: [], last: null }); } })), false); },
  printInv: () => { const list = invList(); const g = invGroups().find((x) => x.id === S.inv.key); doPrint(printHead('Feuille de comptage', `${esc(g ? g.name : '')}<br>Date : ${FD(S.data.today)}`) + `<table><thead><tr><th>Code</th><th>Désignation</th><th>Unité</th><th class="r">Théorique</th><th style="width:22%">Compté</th></tr></thead><tbody>${list.map((a) => `<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td>${esc(a.unit)}</td><td class="r">${N(a.stock + a.expired)}</td><td></td></tr>`).join('')}</tbody></table><div class="sig"><span>Compté par</span><span>Vérifié par</span></div>`); },
  exDir: (d) => { S.ech.dir = d.d; render(); },
  newLoan: () => { if (S.sor.mode !== 'P') S.sor = { ...S.sor, mode: 'P', lines: [], bq: '' }; go('sor'); },
  exFilterLab: (d) => { S.ech.fLab = d.id ? String(d.id) : ''; render(); },
  exFilterSt: (d) => { S.ech.fSt = d.k; render(); },
  exPrint: (d) => printExchange(d.g),
  exDelGroup: (d) => confirmBox(`Annuler ${d.g} ?`, 'Tout le stock de cet échange sera remis comme avant.', 'Annuler cet échange', async () => !!(await act('exchange.deleteGroup', { grp: d.g }))),
  exArt: (d) => { S.ech.art = d.id ? String(d.id) : ''; S.ech.aq = ''; render(); },
  exOk: async () => { const E = S.ech; if (!E.art) { toast("Choisissez l'article.", null, true); render(); return; } await act('exchange.create', { lab_id: E.lab, article_id: E.art, qty: E.q, dir: E.dir, lot: E.lot, expiry: E.exp }, { then: () => Object.assign(E, { art: '', q: '1', lot: '', exp: '' }) }); },
  exRet: (d) => { const e = S.data.exchanges.find((x) => x.id === d.id); const a = art(e.article_id); if (e.dir === 'P') openForm({ title: 'Ils nous ont rendu', text: `${U(e.qty, a.unit)} de « ${a.name} » reviennent en stock. Indiquez le lot reçu si vous le connaissez.`, ok: 'Enregistrer le retour', v: { lot: '', expiry: '' }, fields: [{ k: 'lot', label: 'N° de lot (facultatif)' }, { k: 'expiry', label: 'Péremption (facultatif)', type: 'date' }], onOk: async (v) => !!(await act('exchange.return', { id: e.id, ...v })) }); else confirmBox('Rendre au laboratoire ?', `${U(e.qty, a.unit)} de « ${a.name} » sortent du stock.`, 'Rendre', async () => !!(await act('exchange.return', { id: e.id })), false); },
  exDel: (d) => confirmBox("Annuler l'échange ?", 'Le stock sera remis comme avant cet échange.', "Annuler l'échange", async () => !!(await act('exchange.delete', { id: d.id }))),
  regF: (d) => { S.reg.filter = d.k; render(); },
  pay: (d) => { const f = S.data.invoices.find((x) => x.id === d.id); openForm({ title: `Régler ${f.no}`, text: `${(D.sup.get(f.supplier_id) || {}).name}, ${DH(f.amount)}`, ok: 'Marquer réglée', v: { method: 'Chèque' }, fields: [{ k: 'method', label: 'Mode de paiement', type: 'select', options: ['Chèque', 'Virement', 'Espèces', 'Effet', 'Autre'].map((x) => [x, x]) }], onOk: async (v) => !!(await act('invoice.pay', { id: f.id, method: v.method })) }); },
  unpay: (d) => act('invoice.unpay', { id: d.id }),
  invDel: (d) => confirmBox('Supprimer cette facture ?', 'Elle disparaîtra des montants à régler.', 'Supprimer', async () => !!(await act('invoice.delete', { id: d.id }))),
  invAdd: () => { const v = S.reg.inv; act('invoice.create', { supplier_id: v.sup, no: v.no, amount: v.amount, due: v.due }, { then: () => { S.reg.inv = { sup: '', no: '', amount: '', due: '' }; } }); },
  crAdd: () => { const v = S.reg.cr; act('credit.create', { supplier_id: v.sup, reason: v.reason, amount: v.amount }, { then: () => { S.reg.cr = { sup: '', reason: '', amount: '' }; } }); },
  crDel: (d) => confirmBox("Supprimer l'avoir ?", '', 'Supprimer', async () => !!(await act('credit.delete', { id: d.id }))),
  supEdit: (d) => { const s = d.id ? D.sup.get(d.id) : { name: '', phone: '', email: '', address: '', delay: 3, notes: '' }; openForm({ title: d.id ? 'Modifier le fournisseur' : 'Nouveau fournisseur', ok: 'Enregistrer', v: { ...s }, fields: [{ k: 'name', label: 'Nom' }, { k: 'phone', label: 'Téléphone' }, { k: 'email', label: 'E-mail' }, { k: 'address', label: 'Adresse' }, { k: 'delay', label: 'Délai de livraison (jours)' }, { k: 'notes', label: 'Notes' }], extra: d.id ? { label: 'Supprimer', fn: () => confirmBox('Supprimer ce fournisseur ?', "S'il a des articles, des commandes ou des factures, il sera seulement archivé.", 'Supprimer', async () => !!(await act('supplier.delete', { id: d.id }))) } : null, onOk: async (v) => !!(await act('supplier.save', v)) }); },
  modalExtra: () => { const m = S.modal; S.modal = null; m.extra.fn(); },
  pickColor: (d) => { S.modal.v[d.k] = d.c; render(); },
  saveSet: () => act('settings.save', { labName: $('#s-lab').value, bio: $('#s-bio').value, dueDays: $('#s-due').value }),
  myPin: () => openPinChange(false),
  userEdit: (d) => { const u = d.id ? S.data.users.find((x) => x.id === d.id) : { name: '', role: [...S.data.roles].sort((p, q) => p.locked - q.locked || p.perms.length - q.perms.length)[0].id }; openForm({ title: d.id ? "Modifier l'utilisateur" : 'Nouvel utilisateur', ok: 'Enregistrer', v: { id: u.id || '', name: u.name, role: u.role, pin: '' }, fields: [{ k: 'name', label: 'Nom' }, { k: 'role', label: 'Rôle', type: 'select', options: S.data.roles.map((r) => [r.id, r.name]) }, { k: 'pin', label: d.id ? 'Nouveau code (laisser vide pour garder)' : 'Code (4 à 8 chiffres)', type: 'password' }], extra: d.id && u.active && u.id !== S.data.me.id ? { label: 'Désactiver', fn: () => confirmBox(`Désactiver ${u.name} ?`, 'Ce compte ne pourra plus se connecter. Son historique est gardé.', 'Désactiver', async () => !!(await act('user.delete', { id: u.id }))) } : null, onOk: async (v) => !!(await act('user.save', v)) }); },
  benchAdd: () => { const i = $('#newBench'); if (i && i.value.trim()) act('bench.save', { name: i.value }); },
  benchDel: (d) => act('bench.delete', { id: d.id }),
  labNew: () => H.labEdit({ id: '' }),
  labEdit: (d) => { const l = d.id ? D.lab.get(d.id) : { name: '', phone: '', email: '', address: '', notes: '' }; openForm({ title: d.id ? 'Modifier le laboratoire' : 'Nouveau laboratoire', ok: 'Enregistrer', v: { ...l }, fields: [{ k: 'name', label: 'Nom' }, { k: 'phone', label: 'Téléphone' }, { k: 'email', label: 'E-mail' }, { k: 'address', label: 'Adresse' }, { k: 'notes', label: 'Notes' }],
    extra: d.id ? { label: 'Supprimer', fn: () => H.labDel({ id: d.id }) } : null,
    onOk: async (v) => !!(await act('lab.save', v, { then: (r) => { S.ech.lab = ''; if (!d.id && r.id) S.sor.lab = r.id; } })) }); },
  labDel: (d) => confirmBox('Supprimer ce laboratoire ?', "S'il a des échanges, il sera seulement archivé.", 'Supprimer', async () => !!(await act('lab.delete', { id: d.id }))),
  famEdit: (d) => { const f = d.id ? D.fam.get(d.id) : { name: '', color: '#5b6bd6' }; openForm({ title: d.id ? 'Modifier la famille' : 'Nouvelle famille', ok: 'Enregistrer', v: { ...f }, fields: [{ k: 'name', label: 'Nom' }, { k: 'color', label: 'Couleur', type: 'colors' }], extra: d.id ? { label: 'Supprimer', fn: () => confirmBox('Supprimer cette famille ?', 'Possible seulement si aucun article actif n\'y est rangé ; sinon elle est archivée.', 'Supprimer', async () => !!(await act('family.delete', { id: d.id }))) } : null, onOk: async (v) => !!(await act('family.save', v)) }); },
  backup: () => act('backup.now'),
  restore: (d) => confirmBox('Restaurer cette sauvegarde ?', `Toutes les données seront remplacées par celles de « ${d.f} ». Une sauvegarde de l'état actuel est faite juste avant. Tout le monde devra se reconnecter.`, 'Restaurer', async () => { try { const r = await api('/api/act', { type: 'backup.restore', file: d.f }); toast(r.msg); S.modal = null; await showLogin(); } catch (e) { return e.message; } return true; }),
  yearClose: () => confirmBox("Archiver l'année ?", 'Une copie complète des données est créée dans le dossier sauvegardes. Rien n\'est effacé.', 'Archiver', async () => !!(await act('year.close')), false),
  updCheck: async () => { S.updBusy = 'check'; S.upd = null; render(); try { S.upd = await api('/api/act', { type: 'update.check' }); } catch (e) { toast(e.message, null, true); } S.updBusy = null; render(); },
  updInstall: () => confirmBox(`Installer la version ${S.upd.latest} ?`, "Stock Labo va redémarrer, ça prend quelques secondes. Les données ne sont pas touchées, et une sauvegarde est faite avant.", 'Installer', async () => {
    S.updBusy = 'install'; S.modal = null; render();
    try { const r = await api('/api/act', { type: 'update.install' }); toast(r.msg); render(); }
    catch (e) { S.updBusy = null; toast(e.message, null, true); render(); return true; }
    for (let i = 0; i < 60; i++) { await new Promise((ok) => setTimeout(ok, 1000)); try { const x = await fetch('/api/users'); if (x.ok) { location.reload(); return true; } } catch (e) {} }
    toast("Le redémarrage prend du temps. Relancez Stock Labo avec l'icône du bureau.", null, true); render(); return true;
  }, false),
  roleEdit: (d) => {
    const ro = d.id ? S.data.roles.find((x) => x.id === d.id) : { id: '', name: '', perms: ['sortie'], locked: 0 };
    openForm({ title: d.id ? `Rôle : ${ro.name}` : 'Nouveau rôle', text: ro.locked ? "L'administrateur a toujours tous les droits. Vous pouvez seulement le renommer." : '', ok: 'Enregistrer', wide: true,
      v: { id: ro.id, name: ro.name, perms: ro.locked ? Object.keys(S.data.permLabels) : [...ro.perms] }, fields: [{ k: 'name', label: 'Nom du rôle' }, { k: 'perms', label: 'Ce rôle peut :', type: 'perms', locked: !!ro.locked }],
      extra: d.id && !ro.locked ? { label: 'Supprimer', fn: () => confirmBox(`Supprimer le rôle ${ro.name} ?`, 'Possible seulement si plus personne ne l\'a.', 'Supprimer', async () => !!(await act('role.delete', { id: ro.id }))) } : null,
      onOk: async (v) => !!(await act('role.save', v)) });
  },
  selTog: (d) => { const s = S.art.sel; if (s.has(d.id)) s.delete(d.id); else s.add(d.id); render(); },
  selAll: () => { const ids = artList().map((a) => a.id); const all = ids.every((i) => S.art.sel.has(i)); ids.forEach((i) => (all ? S.art.sel.delete(i) : S.art.sel.add(i))); render(); },
  selNone: () => { S.art.sel.clear(); render(); },
  bulkSup: () => { const v = $('#bulkSup').value; if (v === '-') return toast('Choisissez un fournisseur.', null, true), render(); act('article.bulk', { ids: [...S.art.sel], supplier_id: v || null }, { then: () => S.art.sel.clear() }); },
  bulkFam: () => { const v = $('#bulkFam').value; if (v === '-') return toast('Choisissez une famille.', null, true), render(); act('article.bulk', { ids: [...S.art.sel], family_id: v || null }, { then: () => S.art.sel.clear() }); },
  supQuick: () => { const keep = S.modal; openForm({ title: 'Nouveau fournisseur', ok: 'Ajouter', v: { name: '', phone: '', delay: 3 }, fields: [{ k: 'name', label: 'Nom' }, { k: 'phone', label: 'Téléphone' }, { k: 'delay', label: 'Délai de livraison (jours)' }],
    onOk: async (v) => { const r = await act('supplier.save', v); if (!r) return false; keep.v.supplier_id = r.id; S.modal = keep; render(); return true; }, onCancel: keep }); },
  invBy: (d) => { S.inv.by = d.k; S.inv.key = null; render(); },
  impRun: async () => { const m = S.modal; try { const r = await api('/api/act', { type: 'import.run', kind: m.kind, csv: m.csv }); S.data = r.data; S.modal = null; toast(r.msg); render(); } catch (e) { toast(e.message, null, true); render(); } },
};
async function importFile(file) {
  const kind = $('#impKind').value;
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(buf);
  try { const r = await api('/api/act', { type: 'import.preview', kind, csv: text }); S.modal = { type: 'import', kind, csv: text, name: file.name, preview: r.preview }; render(); }
  catch (e) { toast(e.message, null, true); render(); }
}

// ---------- démarrage ----------
(async () => { try { await load(); } catch (e) { if (!S.data) await showLogin(); } })();
