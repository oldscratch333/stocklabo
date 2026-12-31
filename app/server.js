// Stock Labo : serveur local, hors ligne. Données dans data/labo.db (SQLite).
'use strict';
process.removeAllListeners('warning');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); } catch (e) {
  console.error('\nCette version de Node est trop ancienne. Installez Node.js 22.13 ou plus récent (version LTS).\n');
  process.exit(1);
}

const PORT = Number(process.env.PORT) || 8420;
const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const BACKUPS = path.join(ROOT, 'sauvegardes');
const DB_FILE = path.join(DATA, 'labo.db');
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(BACKUPS, { recursive: true });
// journal : tout ce qui s'affiche est aussi écrit dans data/journal.txt (utile quand la fenêtre est cachée)
for (const k of ['log', 'error']) { const o = console[k].bind(console); console[k] = (...a) => { o(...a); try { fs.appendFileSync(path.join(DATA, 'journal.txt'), `[${new Date().toLocaleString('fr-FR')}] ${a.map(String).join(' ')}\n`); } catch (e) {} }; }

// ---------- dates (heure locale) ----------
const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const now = () => { const d = new Date(); return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const year = () => new Date().getFullYear();

// ---------- base de données ----------
let db;
function openDb() {
  db = new DatabaseSync(DB_FILE);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  db.exec(`
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS roles(id TEXT PRIMARY KEY, name TEXT NOT NULL, perms TEXT NOT NULL DEFAULT '[]', locked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, pin TEXT NOT NULL, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS families(id INTEGER PRIMARY KEY, name TEXT NOT NULL, color TEXT DEFAULT '#7a8794', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS suppliers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '', email TEXT DEFAULT '', address TEXT DEFAULT '', delay INTEGER DEFAULT 3, notes TEXT DEFAULT '', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS benches(id INTEGER PRIMARY KEY, name TEXT NOT NULL, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS labs(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS articles(id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, barcode TEXT DEFAULT '', name TEXT NOT NULL,
  family_id INTEGER REFERENCES families(id), unit TEXT DEFAULT 'unité', threshold REAL DEFAULT 1, price REAL DEFAULT 0, vat REAL DEFAULT 20,
  supplier_id INTEGER REFERENCES suppliers(id), track_expiry INTEGER DEFAULT 1, notes TEXT DEFAULT '', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS lots(id INTEGER PRIMARY KEY, article_id INTEGER NOT NULL REFERENCES articles(id), lot TEXT NOT NULL, expiry TEXT, qty REAL NOT NULL DEFAULT 0, created_at TEXT);
CREATE INDEX IF NOT EXISTS lots_art ON lots(article_id);
CREATE TABLE IF NOT EXISTS movements(id INTEGER PRIMARY KEY, at TEXT NOT NULL, user_id INTEGER, article_id INTEGER NOT NULL, lot_id INTEGER, qty REAL NOT NULL,
  kind TEXT NOT NULL, ref_type TEXT, ref_id INTEGER, note TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS mv_art ON movements(article_id, at);
CREATE INDEX IF NOT EXISTS mv_at ON movements(at);
CREATE TABLE IF NOT EXISTS slips(id INTEGER PRIMARY KEY, no TEXT NOT NULL, year INTEGER, seq INTEGER, kind TEXT NOT NULL, bench TEXT, note TEXT DEFAULT '', user_id INTEGER, at TEXT, cancelled_at TEXT);
CREATE TABLE IF NOT EXISTS slip_lines(id INTEGER PRIMARY KEY, slip_id INTEGER NOT NULL REFERENCES slips(id), article_id INTEGER NOT NULL, lot_id INTEGER, qty REAL NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, no TEXT NOT NULL, year INTEGER, seq INTEGER, supplier_id INTEGER REFERENCES suppliers(id), status TEXT NOT NULL, at TEXT, user_id INTEGER, note TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS order_lines(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), article_id INTEGER NOT NULL, qty REAL NOT NULL, price REAL DEFAULT 0, received REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS drafts(article_id INTEGER PRIMARY KEY, qty REAL NOT NULL);
CREATE TABLE IF NOT EXISTS deliveries(id INTEGER PRIMARY KEY, order_id INTEGER, supplier_id INTEGER, invoice_no TEXT DEFAULT '', at TEXT, user_id INTEGER);
CREATE TABLE IF NOT EXISTS delivery_lines(id INTEGER PRIMARY KEY, delivery_id INTEGER NOT NULL, article_id INTEGER NOT NULL, lot_id INTEGER, qty REAL NOT NULL, price REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY, supplier_id INTEGER, no TEXT, amount REAL NOT NULL, at TEXT, due TEXT, paid_at TEXT, method TEXT DEFAULT '', delivery_id INTEGER);
CREATE TABLE IF NOT EXISTS credits(id INTEGER PRIMARY KEY, supplier_id INTEGER, reason TEXT, amount REAL NOT NULL, at TEXT);
CREATE TABLE IF NOT EXISTS exchanges(id INTEGER PRIMARY KEY, lab_id INTEGER, article_id INTEGER NOT NULL, qty REAL NOT NULL, dir TEXT NOT NULL, at TEXT, returned_at TEXT, note TEXT DEFAULT '', user_id INTEGER);
CREATE TABLE IF NOT EXISTS counts(id INTEGER PRIMARY KEY, at TEXT, user_id INTEGER, family_id INTEGER, lines INTEGER, diffs INTEGER);
CREATE TABLE IF NOT EXISTS count_lines(id INTEGER PRIMARY KEY, count_id INTEGER NOT NULL, article_id INTEGER NOT NULL, expected REAL, counted REAL);
`);
  const addCol = (t, c, def) => { if (!db.prepare(`PRAGMA table_info(${t})`).all().some((x) => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
  addCol('labs', 'email', "TEXT DEFAULT ''"); addCol('labs', 'address', "TEXT DEFAULT ''"); addCol('labs', 'notes', "TEXT DEFAULT ''");
  addCol('lots', 'blocked', 'TEXT'); addCol('lots', 'blocked_at', 'TEXT');
  addCol('exchanges', 'grp', 'TEXT');
  db.exec("UPDATE movements SET ref_type='exchange_annule' WHERE ref_type='exchange' AND (ref_id NOT IN (SELECT id FROM exchanges) OR at < (SELECT at FROM exchanges WHERE id=ref_id))"); addCol('exchanges', 'year', 'INTEGER'); addCol('exchanges', 'seq', 'INTEGER');
  if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) seed();
  if (!db.prepare('SELECT 1 FROM roles LIMIT 1').get()) {
    const ins = db.prepare('INSERT INTO roles(id,name,perms,locked) VALUES(?,?,?,?)');
    ins.run('admin', 'Administrateur', JSON.stringify(Object.keys(PERMS)), 1);
    ins.run('stock', 'Responsable stock', JSON.stringify(Object.keys(PERMS).filter((p) => p !== 'admin')), 0);
    ins.run('tech', 'Technicien', JSON.stringify(['sortie']), 0);
    setSet('perms_v2', '1');
  }
  if (!getSet('perms_v2')) {
    // 1.3.0 : nouveaux droits ; ceux qui voyaient déjà les prix (commandes, règlements) les gardent
    for (const r of all('SELECT * FROM roles WHERE locked=0')) {
      const p = JSON.parse(r.perms || '[]');
      if ((p.includes('commandes') || p.includes('reglements') || p.includes('admin')) && !p.includes('voir_couts')) p.push('voir_couts');
      run('UPDATE roles SET perms=? WHERE id=?', JSON.stringify(p), r.id);
    }
    setSet('perms_v2', '1');
  }
}

function seed() {
  const st = db.prepare('INSERT INTO settings(k,v) VALUES(?,?)');
  st.run('labName', 'Laboratoire'); st.run('bio', ''); st.run('dueDays', '30'); st.run('created', now());
  db.prepare('INSERT INTO users(name,role,pin) VALUES(?,?,?)').run('Administrateur', 'admin', hashPin('0000'));
  const f = db.prepare('INSERT INTO families(name,color) VALUES(?,?)');
  [['Hématologie', '#8a63b8'], ['Hémostase', '#4b9bd6'], ['Biochimie', '#3c9468'], ['Sérologie', '#dba514'], ['Bactériologie', '#c06a3c'], ['Consommables', '#7a8794']].forEach((x) => f.run(...x));
  const b = db.prepare('INSERT INTO benches(name) VALUES(?)');
  ['Hématologie', 'Biochimie', 'Sérologie', 'Bactériologie', 'Prélèvement'].forEach((x) => b.run(x));
}

// ---------- utilitaires ----------
function hashPin(pin) { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(String(pin), s, 32).toString('hex'); }
function checkPin(pin, h) { const [s, k] = String(h).split(':'); const a = Buffer.from(k, 'hex'); const b = crypto.scryptSync(String(pin), s, 32); return a.length === b.length && crypto.timingSafeEqual(a, b); }
class UserError extends Error {}
const fail = (m) => { throw new UserError(m); };
const all = (sql, ...p) => db.prepare(sql).all(...p);
const one = (sql, ...p) => db.prepare(sql).get(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);
const str = (v, max = 300) => String(v ?? '').trim().slice(0, max);
const num = (v, def = 0) => { const n = Number(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return Number.isFinite(n) ? n : def; };
const qty = (v) => { const n = num(v, NaN); if (!Number.isFinite(n) || n <= 0) fail('Quantité invalide.'); return Math.round(n * 1000) / 1000; };
const id = (v) => { const n = parseInt(v, 10); return n > 0 ? n : null; };
const getSet = (k, d = '') => (one('SELECT v FROM settings WHERE k=?', k) || {}).v ?? d;
const setSet = (k, v) => run('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, String(v));
const isGood = (l, d = today()) => !l.blocked && (!l.expiry || l.expiry >= d);

function nextNo(table, prefix, y = year()) {
  const r = one(`SELECT MAX(seq) m FROM ${table} WHERE year=?` + (table === 'slips' ? ' AND kind=?' : ''), ...(table === 'slips' ? [y, prefix[0]] : [y]));
  const seq = (r && r.m ? r.m : 0) + 1;
  return { seq, no: `${prefix}${String(seq).padStart(4, '0')}/${y}` };
}

function article(aid) { const a = one('SELECT * FROM articles WHERE id=?', aid); if (!a) fail('Article introuvable.'); return a; }
function fefoLots(aid, includeExpired = false) {
  return all('SELECT * FROM lots WHERE article_id=? AND qty>0 ORDER BY CASE WHEN expiry IS NULL OR expiry=\'\' THEN 1 ELSE 0 END, expiry, id', aid)
    .filter((l) => includeExpired || isGood(l));
}
function goodStock(aid) { return fefoLots(aid).reduce((s, l) => s + l.qty, 0); }

function move(ctx, aid, lotId, q, kind, refType, refId, note = '') {
  run('INSERT INTO movements(at,user_id,article_id,lot_id,qty,kind,ref_type,ref_id,note) VALUES(?,?,?,?,?,?,?,?,?)', now(), ctx.user.id, aid, lotId, q, kind, refType, refId, note);
}
// retire q d'un article, lot le plus proche de la péremption d'abord ; renvoie [{lot_id, qty}]
function take(ctx, aid, q, kind, refType, refId, opts = {}) {
  const a = article(aid);
  let lots = opts.lotId ? all('SELECT * FROM lots WHERE id=? AND article_id=?', opts.lotId, aid) : fefoLots(aid, opts.includeExpired);
  if (opts.checkExpired && lots.some((l) => l.blocked)) fail(`Le lot ${lots.find((l) => l.blocked).lot} de « ${a.name} » est bloqué (${lots.find((l) => l.blocked).blocked}). Débloquez-le d'abord dans Articles > Lots.`);
  if (opts.checkExpired && lots.some((l) => !isGood(l)) && !permsOf(ctx.user).has('sortie_perime')) fail(`Ce lot de « ${a.name} » est périmé. Votre compte n'a pas le droit de sortir un lot périmé.`);
  const avail = lots.reduce((s, l) => s + l.qty, 0);
  if (avail + 1e-9 < q) fail(`Stock insuffisant pour « ${a.name} » : il reste ${fmtQ(avail)}${opts.lotId ? ' dans ce lot' : ''}.`);
  const used = []; let r = q;
  for (const l of lots) {
    if (r <= 1e-9) break;
    const t = Math.min(l.qty, r); r -= t;
    run('UPDATE lots SET qty=qty-? WHERE id=?', t, l.id);
    move(ctx, aid, l.id, -t, kind, refType, refId, opts.note || '');
    used.push({ lot_id: l.id, qty: t });
  }
  return used;
}
function addToLot(aid, lotNo, expiry) {
  lotNo = str(lotNo, 60) || 'SANS LOT'; expiry = str(expiry, 10) || null;
  const ex = one('SELECT * FROM lots WHERE article_id=? AND lot=? AND IFNULL(expiry,\'\')=IFNULL(?,\'\')', aid, lotNo, expiry);
  if (ex) return ex.id;
  return Number(run('INSERT INTO lots(article_id,lot,expiry,qty,created_at) VALUES(?,?,?,0,?)', aid, lotNo, expiry, now()).lastInsertRowid);
}
// remet q en stock : lot donné, sinon le premier lot valide, sinon un lot « SANS LOT »
function give(ctx, aid, q, kind, refType, refId, opts = {}) {
  article(aid);
  let lotId = opts.lotId;
  if (!lotId && opts.lot) lotId = addToLot(aid, opts.lot, opts.expiry);
  if (!lotId) { const g = all('SELECT * FROM lots WHERE article_id=? ORDER BY CASE WHEN expiry IS NULL OR expiry=\'\' THEN 1 ELSE 0 END, expiry, id', aid).filter((l) => isGood(l)); lotId = g.length ? g[0].id : addToLot(aid, 'SANS LOT', null); }
  run('UPDATE lots SET qty=qty+? WHERE id=?', q, lotId);
  move(ctx, aid, lotId, q, kind, refType, refId, opts.note || '');
  return lotId;
}
const fmtQ = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',');

// ---------- droits ----------
const PERMS = {
  sortie: 'Faire des sorties et des retours', sortie_perime: 'Sortir un lot périmé', voir_couts: 'Voir les prix et les montants', sortie_annuler: 'Annuler un bon de sortie ou de retour',
  articles: 'Créer et modifier les articles et les lots', lots_retirer: 'Retirer des lots du stock',
  commandes: 'Préparer et envoyer les commandes', livraisons: 'Réceptionner les livraisons', inventaire: "Faire l'inventaire",
  echanges: 'Échanges entre labos', reglements: 'Factures, règlements et avoirs', fournisseurs: 'Fournisseurs et labos partenaires',
  paillasses: 'Gérer les paillasses', export: 'Exporter vers Excel et sauvegarder',
  admin: 'Administration : utilisateurs, rôles, familles, import, restauration, mises à jour',
};
const NEED = {
  'slip.create': 'sortie', 'slip.cancel': 'sortie_annuler', 'me.pin': null,
  'article.save': 'articles', 'article.delete': 'articles', 'article.threshold': 'articles', 'article.bulk': 'articles', 'article.barcode': 'inventaire', 'lot.edit': 'articles',
  'lot.retire': 'lots_retirer', 'lot.unretire': 'lots_retirer', 'lot.block': 'lots_retirer', 'lot.unblock': 'lots_retirer',
  'draft.set': 'commandes', 'draft.suggest': 'commandes', 'draft.clear': 'commandes', 'order.send': 'commandes', 'order.cancel': 'commandes',
  'delivery.receive': 'livraisons', 'count.validate': 'inventaire',
  'exchange.create': 'echanges', 'exchange.batch': 'echanges', 'exchange.return': 'echanges', 'exchange.delete': 'echanges', 'exchange.deleteGroup': 'echanges',
  'invoice.create': 'reglements', 'invoice.pay': 'reglements', 'invoice.unpay': 'reglements', 'invoice.delete': 'reglements', 'credit.create': 'reglements', 'credit.delete': 'reglements',
  'supplier.save': 'fournisseurs', 'supplier.delete': 'fournisseurs', 'lab.save': 'echanges', 'lab.delete': 'echanges',
  'bench.save': 'paillasses', 'bench.delete': 'paillasses', 'backup.now': 'export',
  'family.save': 'admin', 'family.delete': 'admin', 'user.save': 'admin', 'user.delete': 'admin', 'settings.save': 'admin',
  'role.save': 'admin', 'role.delete': 'admin', 'year.close': 'admin', 'history.purge': 'admin',
};
function permsOf(user) {
  const r = one('SELECT * FROM roles WHERE id=?', user.role);
  if (!r) return new Set();
  const p = new Set(JSON.parse(r.perms || '[]'));
  if (r.locked || p.has('admin')) Object.keys(PERMS).forEach((k) => p.add(k));
  return p;
}

// ---------- actions ----------
const A = {};

A['me.pin'] = (ctx, p) => {
  const u = one('SELECT * FROM users WHERE id=?', ctx.user.id);
  if (!checkPin(p.old, u.pin)) fail('Ancien code incorrect.');
  if (!/^\d{4,8}$/.test(String(p.pin))) fail('Le nouveau code doit faire 4 à 8 chiffres.');
  run('UPDATE users SET pin=? WHERE id=?', hashPin(p.pin), u.id);
  return { msg: 'Code changé.' };
};

A['article.save'] = (ctx, p) => {
  const name = str(p.name, 200); if (!name) fail("Donnez un nom à l'article.");
  let code = str(p.code, 40);
  const aid = id(p.id);
  if (!code) { let n = (one('SELECT COUNT(*) c FROM articles').c || 0) + 1; do { code = 'A' + String(n++).padStart(5, '0'); } while (one('SELECT 1 FROM articles WHERE code=?', code)); }
  const dup = one('SELECT id FROM articles WHERE code=? AND id<>?', code, aid || 0);
  if (dup) fail(`Le code ${code} est déjà utilisé par un autre article.`);
  const bc = str(p.barcode, 80);
  if (bc && one('SELECT 1 FROM articles WHERE barcode=? AND id<>?', bc, aid || 0)) fail('Ce code-barres est déjà sur un autre article.');
  const seePrice = permsOf(ctx.user).has('voir_couts'); const oldPrice = aid ? (one('SELECT price FROM articles WHERE id=?', aid) || { price: 0 }).price : 0;
  const v = [code, bc, name, id(p.family_id), str(p.unit, 30) || 'unité', Math.max(0, num(p.threshold, 1)), seePrice ? Math.max(0, num(p.price)) : oldPrice, Math.max(0, num(p.vat, 20)), id(p.supplier_id), p.track_expiry ? 1 : 0, str(p.notes, 2000)];
  if (aid) { article(aid); run('UPDATE articles SET code=?,barcode=?,name=?,family_id=?,unit=?,threshold=?,price=?,vat=?,supplier_id=?,track_expiry=?,notes=?,active=1 WHERE id=?', ...v, aid); return { msg: `${name} enregistré.`, id: aid }; }
  const r = run('INSERT INTO articles(code,barcode,name,family_id,unit,threshold,price,vat,supplier_id,track_expiry,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?)', ...v);
  return { msg: `${name} créé.`, id: Number(r.lastInsertRowid) };
};
A['article.delete'] = (ctx, p) => {
  const a = article(id(p.id));
  if (goodStock(a.id) > 0) fail('Cet article a encore du stock. Sortez ou retirez le stock avant de le supprimer.');
  if (one('SELECT 1 FROM movements WHERE article_id=? LIMIT 1', a.id) || one('SELECT 1 FROM order_lines WHERE article_id=? LIMIT 1', a.id)) {
    run('UPDATE articles SET active=0 WHERE id=?', a.id); run('DELETE FROM drafts WHERE article_id=?', a.id);
    return { msg: `${a.name} archivé (son historique est gardé).` };
  }
  run('DELETE FROM lots WHERE article_id=?', a.id); run('DELETE FROM drafts WHERE article_id=?', a.id); run('DELETE FROM articles WHERE id=?', a.id);
  return { msg: `${a.name} supprimé.` };
};
A['article.threshold'] = (ctx, p) => { const a = article(id(p.id)); run('UPDATE articles SET threshold=? WHERE id=?', Math.max(0, num(p.threshold, a.threshold)), a.id); return {}; };

A['lot.retire'] = (ctx, p) => {
  const l = one('SELECT * FROM lots WHERE id=?', id(p.id)); if (!l || l.qty <= 0) fail('Lot introuvable ou vide.');
  const q = l.qty; run('UPDATE lots SET qty=0 WHERE id=?', l.id);
  move(ctx, l.article_id, l.id, -q, 'retrait', 'lot', l.id, str(p.reason) || (isGood(l) ? 'Retiré' : 'Périmé'));
  return { msg: `Lot ${l.lot} retiré du stock.`, undo: { type: 'lot.unretire', id: l.id, qty: q } };
};
A['lot.unretire'] = (ctx, p) => {
  const l = one('SELECT * FROM lots WHERE id=?', id(p.id)); if (!l) fail('Lot introuvable.');
  give(ctx, l.article_id, qty(p.qty), 'annulation', 'lot', l.id, { lotId: l.id, note: 'Retrait annulé' });
  return { msg: `Lot ${l.lot} remis en stock.` };
};
A['lot.block'] = (ctx, p) => {
  const l = one('SELECT * FROM lots WHERE id=?', id(p.id)); if (!l) fail('Lot introuvable.');
  const why = str(p.reason, 200); if (!why) fail('Indiquez la raison du blocage.');
  run('UPDATE lots SET blocked=?, blocked_at=? WHERE id=?', why, now(), l.id);
  move(ctx, l.article_id, l.id, 0, 'blocage', 'lot', l.id, 'Lot bloqué : ' + why);
  return { msg: `Lot ${l.lot} bloqué. Il ne peut plus sortir du stock.`, undo: { type: 'lot.unblock', id: l.id } };
};
A['lot.unblock'] = (ctx, p) => {
  const l = one('SELECT * FROM lots WHERE id=?', id(p.id)); if (!l) fail('Lot introuvable.');
  run('UPDATE lots SET blocked=NULL, blocked_at=NULL WHERE id=?', l.id);
  move(ctx, l.article_id, l.id, 0, 'blocage', 'lot', l.id, 'Lot débloqué');
  return { msg: `Lot ${l.lot} débloqué.` };
};
A['lot.edit'] = (ctx, p) => {
  const l = one('SELECT * FROM lots WHERE id=?', id(p.id)); if (!l) fail('Lot introuvable.');
  const lot = str(p.lot, 60); if (!lot) fail('Indiquez le numéro de lot.');
  run('UPDATE lots SET lot=?, expiry=? WHERE id=?', lot, str(p.expiry, 10) || null, l.id);
  return { msg: 'Lot corrigé.' };
};

A['slip.create'] = (ctx, p) => {
  const kind = p.kind === 'R' ? 'R' : 'S';
  const lines = (p.lines || []).filter((l) => num(l.qty) > 0);
  if (!lines.length) fail('Le bon est vide.');
  const bench = str(p.bench, 80) || 'Non précisé';
  const { seq, no } = nextNo('slips', kind === 'S' ? 'S-' : 'R-');
  const sid = Number(run('INSERT INTO slips(no,year,seq,kind,bench,note,user_id,at) VALUES(?,?,?,?,?,?,?,?)', no, year(), seq, kind, bench, str(p.note, 500), ctx.user.id, now()).lastInsertRowid);
  for (const l of lines) {
    const aid = id(l.article_id), q = qty(l.qty);
    if (kind === 'S') {
      for (const u of take(ctx, aid, q, 'sortie', 'slip', sid, { lotId: id(l.lot_id), note: bench, checkExpired: true })) run('INSERT INTO slip_lines(slip_id,article_id,lot_id,qty) VALUES(?,?,?,?)', sid, aid, u.lot_id, u.qty);
    } else {
      const lotId = give(ctx, aid, q, 'retour', 'slip', sid, { lotId: id(l.lot_id), note: bench });
      run('INSERT INTO slip_lines(slip_id,article_id,lot_id,qty) VALUES(?,?,?,?)', sid, aid, lotId, q);
    }
  }
  return { msg: `Bon ${no} enregistré.`, undo: { type: 'slip.cancel', id: sid }, slipId: sid };
};
A['slip.cancel'] = (ctx, p) => {
  const s = one('SELECT * FROM slips WHERE id=?', id(p.id)); if (!s) fail('Bon introuvable.'); if (s.cancelled_at) fail('Ce bon est déjà annulé.');
  for (const l of all('SELECT * FROM slip_lines WHERE slip_id=?', s.id)) {
    if (s.kind === 'S') give(ctx, l.article_id, l.qty, 'annulation', 'slip', s.id, { lotId: l.lot_id, note: 'Annulation ' + s.no });
    else take(ctx, l.article_id, l.qty, 'annulation', 'slip', s.id, { lotId: l.lot_id, note: 'Annulation ' + s.no, includeExpired: true });
  }
  run('UPDATE slips SET cancelled_at=? WHERE id=?', now(), s.id);
  return { msg: `Bon ${s.no} annulé, stock rétabli.` };
};

A['draft.set'] = (ctx, p) => {
  const aid = id(p.article_id); article(aid);
  const q = num(p.qty);
  if (q > 0) run('INSERT INTO drafts(article_id,qty) VALUES(?,?) ON CONFLICT(article_id) DO UPDATE SET qty=excluded.qty', aid, Math.round(q * 1000) / 1000);
  else run('DELETE FROM drafts WHERE article_id=?', aid);
  return {};
};
A['draft.suggest'] = () => {
  const stats = articleStats(); let n = 0;
  for (const a of stats) {
    if (!a.active || a.stock > a.threshold || a.onOrder > 0) continue;
    if (one('SELECT 1 FROM drafts WHERE article_id=?', a.id)) continue;
    run('INSERT INTO drafts(article_id,qty) VALUES(?,?)', a.id, suggestQty(a)); n++;
  }
  return { msg: n ? `${n} article${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''} à la commande.` : 'Rien de nouveau à commander.' };
};
A['draft.clear'] = (ctx, p) => {
  const sid = id(p.supplier_id);
  if (sid) run('DELETE FROM drafts WHERE article_id IN (SELECT id FROM articles WHERE supplier_id=?)', sid);
  else run('DELETE FROM drafts WHERE article_id IN (SELECT id FROM articles WHERE supplier_id IS NULL)');
  return { msg: 'Lignes retirées.' };
};
A['order.send'] = (ctx, p) => {
  const sid = id(p.supplier_id); if (!sid || !one('SELECT 1 FROM suppliers WHERE id=?', sid)) fail('Choisissez un fournisseur.');
  const lines = all('SELECT d.article_id, d.qty, a.price FROM drafts d JOIN articles a ON a.id=d.article_id WHERE a.supplier_id=?', sid);
  if (!lines.length) fail('Aucune ligne pour ce fournisseur.');
  const { seq, no } = nextNo('orders', '');
  const oid = Number(run('INSERT INTO orders(no,year,seq,supplier_id,status,at,user_id,note) VALUES(?,?,?,?,?,?,?,?)', no, year(), seq, sid, 'envoyee', now(), ctx.user.id, str(p.note, 500)).lastInsertRowid);
  for (const l of lines) { run('INSERT INTO order_lines(order_id,article_id,qty,price) VALUES(?,?,?,?)', oid, l.article_id, l.qty, l.price); run('DELETE FROM drafts WHERE article_id=?', l.article_id); }
  return { msg: `Commande ${no} enregistrée.`, undo: { type: 'order.cancel', id: oid, restore: true }, orderId: oid };
};
A['order.cancel'] = (ctx, p) => {
  const o = one('SELECT * FROM orders WHERE id=?', id(p.id)); if (!o) fail('Commande introuvable.');
  if (!['envoyee', 'partielle'].includes(o.status)) fail("Cette commande n'est plus en attente.");
  const got = one('SELECT SUM(received) r FROM order_lines WHERE order_id=?', o.id).r || 0;
  if (p.restore && !got) for (const l of all('SELECT * FROM order_lines WHERE order_id=?', o.id)) run('INSERT INTO drafts(article_id,qty) VALUES(?,?) ON CONFLICT(article_id) DO UPDATE SET qty=excluded.qty', l.article_id, l.qty);
  run('UPDATE orders SET status=? WHERE id=?', got ? 'cloturee' : 'annulee', o.id);
  return { msg: got ? `Commande ${o.no} clôturée : le reste n'est plus attendu.` : `Commande ${o.no} annulée.` };
};

A['delivery.receive'] = (ctx, p) => {
  const oid = id(p.order_id); const o = oid ? one('SELECT * FROM orders WHERE id=?', oid) : null;
  if (oid && !o) fail('Commande introuvable.');
  const sid = o ? o.supplier_id : id(p.supplier_id); if (!sid) fail('Choisissez un fournisseur.');
  const lines = (p.lines || []).filter((l) => num(l.qty) > 0);
  if (!lines.length) fail('Indiquez au moins une quantité reçue.');
  for (const l of lines) {
    const a = article(id(l.article_id));
    if (!str(l.lot)) fail(`Il manque le n° de lot pour « ${a.name} ».`);
    if (a.track_expiry && !str(l.expiry)) fail(`Il manque la date de péremption pour « ${a.name} ».`);
    if (str(l.expiry) && !/^\d{4}-\d{2}-\d{2}$/.test(str(l.expiry))) fail(`Date de péremption invalide pour « ${a.name} ».`);
  }
  const did = Number(run('INSERT INTO deliveries(order_id,supplier_id,invoice_no,at,user_id) VALUES(?,?,?,?,?)', oid, sid, str(p.invoice_no, 60), now(), ctx.user.id).lastInsertRowid);
  let total = 0;
  for (const l of lines) {
    const a = article(id(l.article_id)), q = qty(l.qty), price = l.price === '' || l.price == null || !permsOf(ctx.user).has('voir_couts') ? a.price : Math.max(0, num(l.price));
    const lotId = give(ctx, a.id, q, 'livraison', 'delivery', did, { lot: l.lot, expiry: l.expiry, note: o ? 'Commande ' + o.no : 'Livraison' });
    run('INSERT INTO delivery_lines(delivery_id,article_id,lot_id,qty,price) VALUES(?,?,?,?,?)', did, a.id, lotId, q, price);
    total += q * price * (1 + a.vat / 100);
    if (price > 0 && price !== a.price) run('UPDATE articles SET price=? WHERE id=?', price, a.id);
    if (o) {
      let r = q;
      const ols = l.order_line_id ? all('SELECT * FROM order_lines WHERE id=? AND order_id=?', id(l.order_line_id), o.id) : all('SELECT * FROM order_lines WHERE order_id=? AND article_id=?', o.id, a.id);
      ols.forEach((ol, i) => { if (r <= 1e-9) return; const t = i === ols.length - 1 ? r : Math.min(r, Math.max(0, ol.qty - ol.received)); if (t > 0) { run('UPDATE order_lines SET received=received+? WHERE id=?', t, ol.id); r -= t; } });
    }
  }
  let status = null;
  if (o) {
    const left = all('SELECT * FROM order_lines WHERE order_id=?', o.id).some((l) => l.received + 1e-9 < l.qty);
    status = left ? 'partielle' : 'recue'; run('UPDATE orders SET status=? WHERE id=?', status, o.id);
  }
  if (str(p.invoice_no)) {
    const amt = p.invoice_amount !== '' && p.invoice_amount != null && permsOf(ctx.user).has('voir_couts') ? Math.max(0, num(p.invoice_amount)) : Math.round(total * 100) / 100;
    run('INSERT INTO invoices(supplier_id,no,amount,at,due,delivery_id) VALUES(?,?,?,?,?,?)', sid, str(p.invoice_no, 60), amt, today(), str(p.due, 10) || addDays(today(), num(getSet('dueDays', '30'), 30)), did);
  }
  return { msg: status === 'partielle' ? 'Livraison enregistrée. Le reste est toujours attendu.' : 'Livraison enregistrée, stock mis à jour.' };
};

A['count.validate'] = (ctx, p) => {
  const lines = (p.lines || []).filter((l) => l.counted !== '' && l.counted != null && Number.isFinite(num(l.counted, NaN)));
  if (!lines.length) fail('Aucun article compté.');
  const cid = Number(run('INSERT INTO counts(at,user_id,family_id,lines,diffs) VALUES(?,?,?,?,0)', now(), ctx.user.id, id(p.family_id), lines.length).lastInsertRowid);
  let diffs = 0;
  for (const l of lines) {
    const a = article(id(l.article_id)); const counted = Math.max(0, num(l.counted));
    const expected = fefoLots(a.id, true).reduce((s, x) => s + x.qty, 0);
    run('INSERT INTO count_lines(count_id,article_id,expected,counted) VALUES(?,?,?,?)', cid, a.id, expected, counted);
    const d = Math.round((counted - expected) * 1000) / 1000;
    const scanned = (Array.isArray(l.lots) ? l.lots : []).map((x) => ({ lot: str(x.lot, 60), expiry: /^\d{4}-\d{2}-\d{2}$/.test(str(x.expiry)) ? str(x.expiry) : null, qty: Math.max(0, num(x.qty)) })).filter((x) => x.lot && x.qty > 0);
    const scannedTotal = scanned.reduce((t, x) => t + x.qty, 0);
    if (scanned.length && Math.abs(scannedTotal - counted) < 1e-9) {
      // toutes les boîtes ont été bipées avec leur lot : le stock prend exactement ces lots
      let changed = false;
      const want = new Map(scanned.map((x) => [x.lot + '|' + (x.expiry || ''), x]));
      for (const lt of all('SELECT * FROM lots WHERE article_id=? AND qty>0', a.id)) {
        const k = lt.lot + '|' + (lt.expiry || ''); const w = want.get(k); const target = w ? w.qty : 0;
        if (w) want.delete(k);
        const delta = Math.round((target - lt.qty) * 1000) / 1000;
        if (delta > 0) give(ctx, a.id, delta, 'correction', 'count', cid, { lotId: lt.id, note: 'Inventaire (scan)' });
        if (delta < 0) take(ctx, a.id, -delta, 'correction', 'count', cid, { lotId: lt.id, note: 'Inventaire (scan)' });
        if (delta) changed = true;
      }
      for (const w of want.values()) { give(ctx, a.id, w.qty, 'correction', 'count', cid, { lot: w.lot, expiry: w.expiry, note: 'Inventaire (scan)' }); changed = true; }
      if (changed) diffs++;
      continue;
    }
    if (d > 0) {
      // une partie seulement a été bipée avec son lot : le surplus va d'abord dans ces lots
      let left = d;
      for (const sl of scanned) {
        if (left <= 1e-9) break;
        const have = (one('SELECT qty FROM lots WHERE article_id=? AND lot=? AND IFNULL(expiry,\'\')=IFNULL(?,\'\')', a.id, sl.lot, sl.expiry) || { qty: 0 }).qty;
        const add = Math.min(left, Math.max(0, sl.qty - have));
        if (add > 0) { give(ctx, a.id, add, 'correction', 'count', cid, { lot: sl.lot, expiry: sl.expiry, note: 'Inventaire (scan)' }); left -= add; }
      }
      if (left > 1e-9) give(ctx, a.id, left, 'correction', 'count', cid, { note: 'Inventaire' });
      diffs++;
    }
    if (d < 0) { take(ctx, a.id, -d, 'correction', 'count', cid, { includeExpired: true, note: 'Inventaire' }); diffs++; }
  }
  run('UPDATE counts SET diffs=? WHERE id=?', diffs, cid);
  return { msg: diffs ? `${diffs} article${diffs > 1 ? 's' : ''} corrigé${diffs > 1 ? 's' : ''}.` : 'Inventaire validé, aucun écart.' };
};

function exchangeNo(dir) {
  const y = year(); const r = one('SELECT MAX(seq) m FROM exchanges WHERE year=? AND dir=?', y, dir);
  const seq = (r && r.m ? r.m : 0) + 1; return { seq, y, no: `${dir === 'P' ? 'PR-' : 'EM-'}${String(seq).padStart(4, '0')}/${y}` };
}
A['exchange.batch'] = (ctx, p) => {
  const lab = id(p.lab_id); const L = lab && one('SELECT * FROM labs WHERE id=?', lab); if (!L) fail('Choisissez un laboratoire.');
  const dir = p.dir === 'E' ? 'E' : 'P';
  const lines = (p.lines || []).filter((l) => num(l.qty) > 0); if (!lines.length) fail('Le bon est vide.');
  const { seq, y, no } = exchangeNo(dir); const ids = [];
  for (const l of lines) {
    const aid = id(l.article_id); article(aid); const q = qty(l.qty);
    const eid = Number(run('INSERT INTO exchanges(lab_id,article_id,qty,dir,at,note,user_id,grp,year,seq) VALUES(?,?,?,?,?,?,?,?,?,?)', lab, aid, q, dir, now(), str(p.note, 300), ctx.user.id, no, y, seq).lastInsertRowid);
    if (dir === 'P') take(ctx, aid, q, 'echange', 'exchange', eid, { lotId: id(l.lot_id), checkExpired: true, note: `Prêt ${no} à ${L.name}` });
    else give(ctx, aid, q, 'echange', 'exchange', eid, { lot: str(l.lot) || 'EMPRUNT', expiry: str(l.expiry), note: `Emprunt ${no} à ${L.name}` });
    ids.push(eid);
  }
  return { msg: `${dir === 'P' ? 'Prêt' : 'Emprunt'} ${no} enregistré.`, undo: { type: 'exchange.deleteGroup', grp: no }, grp: no };
};
A['exchange.deleteGroup'] = (ctx, p) => {
  const rows = all('SELECT * FROM exchanges WHERE grp=?', str(p.grp, 40)); if (!rows.length) fail('Échange introuvable.');
  if (rows.some((e) => e.returned_at)) fail('Une partie a déjà été rendue : annulez les lignes une par une.');
  for (const e of rows) A['exchange.delete'](ctx, { id: e.id });
  return { msg: `${p.grp} annulé, stock rétabli.` };
};
A['exchange.create'] = (ctx, p) => {
  const lab = id(p.lab_id); if (!lab) fail('Choisissez un laboratoire.');
  const aid = id(p.article_id); article(aid); const q = qty(p.qty); const dir = p.dir === 'E' ? 'E' : 'P';
  const { seq, y, no } = exchangeNo(dir);
  const eid = Number(run('INSERT INTO exchanges(lab_id,article_id,qty,dir,at,note,user_id,grp,year,seq) VALUES(?,?,?,?,?,?,?,?,?,?)', lab, aid, q, dir, now(), str(p.note, 300), ctx.user.id, no, y, seq).lastInsertRowid);
  const labName = one('SELECT name FROM labs WHERE id=?', lab).name;
  if (dir === 'P') take(ctx, aid, q, 'echange', 'exchange', eid, { checkExpired: true, note: 'Prêt à ' + labName });
  else give(ctx, aid, q, 'echange', 'exchange', eid, { lot: str(p.lot) || 'EMPRUNT', expiry: str(p.expiry), note: 'Emprunt à ' + labName });
  return { msg: 'Échange enregistré.', undo: { type: 'exchange.delete', id: eid } };
};
A['exchange.return'] = (ctx, p) => {
  const e = one('SELECT * FROM exchanges WHERE id=?', id(p.id)); if (!e) fail('Échange introuvable.'); if (e.returned_at) fail('Déjà soldé.');
  const labName = (one('SELECT name FROM labs WHERE id=?', e.lab_id) || {}).name || '';
  if (e.dir === 'P') give(ctx, e.article_id, e.qty, 'echange', 'exchange', e.id, { lot: str(p.lot), expiry: str(p.expiry), note: 'Rendu par ' + labName });
  else take(ctx, e.article_id, e.qty, 'echange', 'exchange', e.id, { note: 'Rendu à ' + labName });
  run('UPDATE exchanges SET returned_at=? WHERE id=?', now(), e.id);
  return { msg: `Échange soldé avec ${labName}.` };
};
A['exchange.delete'] = (ctx, p) => {
  const e = one('SELECT * FROM exchanges WHERE id=?', id(p.id)); if (!e) fail('Échange introuvable.');
  if (e.returned_at) fail('Un échange soldé ne peut plus être supprimé.');
  for (const m of all("SELECT * FROM movements WHERE ref_type='exchange' AND ref_id=? AND kind='echange' AND at>=?", e.id, e.at)) {
    if (m.qty < 0) give(ctx, m.article_id, -m.qty, 'annulation', 'exchange', e.id, { lotId: m.lot_id, note: 'Échange annulé' });
    else take(ctx, m.article_id, m.qty, 'annulation', 'exchange', e.id, { lotId: m.lot_id, includeExpired: true, note: 'Échange annulé' });
  }
  // détache ses mouvements : un futur échange qui reprendrait ce numéro ne doit pas les récupérer
  run("UPDATE movements SET ref_type='exchange_annule' WHERE ref_type='exchange' AND ref_id=?", e.id);
  run('DELETE FROM exchanges WHERE id=?', e.id);
  return { msg: 'Échange annulé, stock rétabli.' };
};

A['invoice.create'] = (ctx, p) => {
  const sid = id(p.supplier_id); if (!sid) fail('Choisissez un fournisseur.');
  const amt = num(p.amount, NaN); if (!(amt > 0)) fail('Indiquez un montant.');
  run('INSERT INTO invoices(supplier_id,no,amount,at,due) VALUES(?,?,?,?,?)', sid, str(p.no, 60) || 'Sans numéro', amt, today(), str(p.due, 10) || addDays(today(), num(getSet('dueDays', '30'), 30)));
  return { msg: 'Facture ajoutée.' };
};
A['invoice.pay'] = (ctx, p) => { const f = one('SELECT * FROM invoices WHERE id=?', id(p.id)); if (!f) fail('Facture introuvable.'); run('UPDATE invoices SET paid_at=?, method=? WHERE id=?', today(), str(p.method, 40), f.id); return { msg: `${f.no} marquée réglée.`, undo: { type: 'invoice.unpay', id: f.id } }; };
A['invoice.unpay'] = (ctx, p) => { run('UPDATE invoices SET paid_at=NULL, method=\'\' WHERE id=?', id(p.id)); return { msg: 'Règlement annulé.' }; };
A['invoice.delete'] = (ctx, p) => { const f = one('SELECT * FROM invoices WHERE id=?', id(p.id)); if (!f) fail('Facture introuvable.'); if (f.paid_at) fail('Annulez le règlement avant de supprimer la facture.'); run('DELETE FROM invoices WHERE id=?', f.id); return { msg: 'Facture supprimée.' }; };
A['credit.create'] = (ctx, p) => {
  const sid = id(p.supplier_id); if (!sid) fail('Choisissez un fournisseur.');
  const amt = num(p.amount, NaN); if (!(amt > 0) || !str(p.reason)) fail('Indiquez un motif et un montant.');
  run('INSERT INTO credits(supplier_id,reason,amount,at) VALUES(?,?,?,?)', sid, str(p.reason, 300), amt, today());
  return { msg: 'Avoir créé.' };
};
A['credit.delete'] = (ctx, p) => { run('DELETE FROM credits WHERE id=?', id(p.id)); return { msg: 'Avoir supprimé.' }; };

function simpleCrud(name, table, fields, usedSql, label) {
  A[name + '.save'] = (ctx, p) => {
    const n = str(p.name, 120); if (!n) fail('Indiquez un nom.');
    if (one(`SELECT 1 FROM ${table} WHERE lower(name)=lower(?) AND active=1 AND id<>?`, n, id(p.id) || 0)) fail(`« ${n} » existe déjà.`);
    const vals = fields.map((f) => (f === 'delay' ? Math.max(0, Math.round(num(p[f], 3))) : str(p[f], 300)));
    const rid = id(p.id);
    if (rid) run(`UPDATE ${table} SET name=?${fields.map((f) => `,${f}=?`).join('')},active=1 WHERE id=?`, n, ...vals, rid);
    else return { msg: `${n} enregistré.`, id: Number(run(`INSERT INTO ${table}(name${fields.map((f) => ',' + f).join('')}) VALUES(?${fields.map(() => ',?').join('')})`, n, ...vals).lastInsertRowid) };
    return { msg: `${n} enregistré.`, id: rid };
  };
  A[name + '.delete'] = (ctx, p) => {
    const rid = id(p.id); const r = one(`SELECT * FROM ${table} WHERE id=?`, rid); if (!r) fail('Introuvable.');
    if (usedSql && one(usedSql, rid)) { run(`UPDATE ${table} SET active=0 WHERE id=?`, rid); return { msg: `${r.name} archivé (${label}).` }; }
    run(`DELETE FROM ${table} WHERE id=?`, rid); return { msg: `${r.name} supprimé.` };
  };
}
simpleCrud('supplier', 'suppliers', ['phone', 'email', 'address', 'delay', 'notes'], 'SELECT 1 FROM articles WHERE supplier_id=?1 UNION SELECT 1 FROM orders WHERE supplier_id=?1 UNION SELECT 1 FROM invoices WHERE supplier_id=?1 LIMIT 1', 'il a un historique');
simpleCrud('lab', 'labs', ['phone', 'email', 'address', 'notes'], 'SELECT 1 FROM exchanges WHERE lab_id=? LIMIT 1', 'il a des échanges');
simpleCrud('bench', 'benches', [], null, '');
simpleCrud('family', 'families', ['color'], 'SELECT 1 FROM articles WHERE family_id=? AND active=1 LIMIT 1', 'des articles y sont rangés');

A['role.save'] = (ctx, p) => {
  const n = str(p.name, 60); if (!n) fail('Donnez un nom au rôle.');
  const perms = [...new Set((p.perms || []).filter((x) => PERMS[x]))];
  let rid = str(p.id, 40);
  if (rid) {
    const r = one('SELECT * FROM roles WHERE id=?', rid); if (!r) fail('Rôle introuvable.');
    if (r.locked) { run('UPDATE roles SET name=? WHERE id=?', n, rid); return { msg: `Rôle ${n} enregistré. Ses droits ne peuvent pas changer.` }; }
    if (!perms.includes('admin') && all('SELECT role FROM users WHERE active=1').filter((u) => u.role !== rid && isAdminRole(u.role)).length === 0) fail("Il ne resterait plus aucun administrateur. Gardez le droit « Administration » sur ce rôle.");
    run('UPDATE roles SET name=?, perms=? WHERE id=?', n, JSON.stringify(perms), rid);
  } else {
    rid = norm(n).slice(0, 30) || 'role'; let i = 2; const base = rid; while (one('SELECT 1 FROM roles WHERE id=?', rid)) rid = base + i++;
    run('INSERT INTO roles(id,name,perms) VALUES(?,?,?)', rid, n, JSON.stringify(perms));
  }
  return { msg: `Rôle ${n} enregistré.`, id: rid };
};
A['role.delete'] = (ctx, p) => {
  const r = one('SELECT * FROM roles WHERE id=?', str(p.id, 40)); if (!r) fail('Rôle introuvable.');
  if (r.locked) fail('Le rôle Administrateur ne peut pas être supprimé.');
  const c = one('SELECT COUNT(*) c FROM users WHERE role=? AND active=1', r.id).c;
  if (c) fail(`${c} utilisateur${c > 1 ? 's ont' : ' a'} encore ce rôle. Changez-leur de rôle d'abord.`);
  run('DELETE FROM roles WHERE id=?', r.id);
  return { msg: `Rôle ${r.name} supprimé.` };
};
A['article.barcode'] = (ctx, p) => {
  const a = article(id(p.id)); const bc = str(p.barcode, 80); if (!bc) fail('Code-barres vide.');
  const other = one('SELECT name FROM articles WHERE barcode=? AND id<>?', bc, a.id);
  if (other) fail(`Ce code-barres est déjà sur « ${other.name} ».`);
  run('UPDATE articles SET barcode=? WHERE id=?', bc, a.id);
  return { msg: `Code-barres associé à ${a.name}.` };
};
A['article.bulk'] = (ctx, p) => {
  const ids = (p.ids || []).map(id).filter(Boolean); if (!ids.length) fail('Aucun article sélectionné.');
  const sets = [], vals = [];
  if (p.supplier_id !== undefined) { const s = id(p.supplier_id); if (s && !one('SELECT 1 FROM suppliers WHERE id=?', s)) fail('Fournisseur introuvable.'); sets.push('supplier_id=?'); vals.push(s); }
  if (p.family_id !== undefined) { const f = id(p.family_id); if (f && !one('SELECT 1 FROM families WHERE id=?', f)) fail('Famille introuvable.'); sets.push('family_id=?'); vals.push(f); }
  if (!sets.length) fail('Rien à changer.');
  const st = db.prepare(`UPDATE articles SET ${sets.join(',')} WHERE id=?`);
  for (const a of ids) st.run(...vals, a);
  return { msg: `${ids.length} article${ids.length > 1 ? 's' : ''} modifié${ids.length > 1 ? 's' : ''}.` };
};
A['user.save'] = (ctx, p) => {
  const n = str(p.name, 80); if (!n) fail('Indiquez un nom.');
  const role = str(p.role, 40); if (!one('SELECT 1 FROM roles WHERE id=?', role)) fail('Choisissez un rôle.');
  const uid = id(p.id);
  if (p.pin && !/^\d{4,8}$/.test(String(p.pin))) fail('Le code doit faire 4 à 8 chiffres.');
  if (uid) {
    const u = one('SELECT * FROM users WHERE id=?', uid); if (!u) fail('Utilisateur introuvable.');
    if (isAdminRole(u.role) && !isAdminRole(role) && adminCount() < 2) fail('Il faut garder au moins un administrateur.');
    run('UPDATE users SET name=?, role=?, active=1 WHERE id=?', n, role, uid);
    if (p.pin) run('UPDATE users SET pin=? WHERE id=?', hashPin(p.pin), uid);
  } else {
    if (!p.pin) fail('Choisissez un code de 4 à 8 chiffres.');
    run('INSERT INTO users(name,role,pin) VALUES(?,?,?)', n, role, hashPin(p.pin));
  }
  return { msg: `${n} enregistré.` };
};
A['user.delete'] = (ctx, p) => {
  const u = one('SELECT * FROM users WHERE id=?', id(p.id)); if (!u) fail('Utilisateur introuvable.');
  if (u.id === ctx.user.id) fail('Vous ne pouvez pas supprimer votre propre compte.');
  if (isAdminRole(u.role) && adminCount() < 2) fail('Il faut garder au moins un administrateur.');
  run('UPDATE users SET active=0 WHERE id=?', u.id);
  for (const [t, s] of sessions) if (s.userId === u.id) sessions.delete(t);
  return { msg: `${u.name} désactivé.` };
};
function isAdminRole(rid) { const r = one('SELECT * FROM roles WHERE id=?', rid); return !!r && (r.locked || JSON.parse(r.perms).includes('admin')); }
function adminCount() { return all('SELECT role FROM users WHERE active=1').filter((u) => isAdminRole(u.role)).length; }
A['history.purge'] = (ctx, p) => {
  const me = one('SELECT * FROM users WHERE id=?', ctx.user.id);
  if (!checkPin(String(p.pin || ''), me.pin)) fail('Code incorrect.');
  const before = p.mode === 'before' ? str(p.before, 10) : null;
  if (p.mode === 'before' && !/^\d{4}-\d{2}-\d{2}$/.test(before || '')) fail('Choisissez une date.');
  // on garde les mouvements des échanges encore en cours : ils servent à les annuler correctement
  const keep = "NOT (ref_type='exchange' AND ref_id IN (SELECT id FROM exchanges WHERE returned_at IS NULL))";
  const r = before ? run(`DELETE FROM movements WHERE at < ? AND ${keep}`, before) : run(`DELETE FROM movements WHERE ${keep}`);
  const n = Number(r.changes);
  setSet('historyPurged', JSON.stringify({ at: now(), by: ctx.user.name, before, n }));
  return { msg: n ? `${n} mouvement${n > 1 ? 's' : ''} effacé${n > 1 ? 's' : ''}. Le stock ne change pas, et une sauvegarde a été faite juste avant.` : 'Aucun mouvement à effacer.' };
};
A['settings.save'] = (ctx, p) => {
  if (p.labName !== undefined) setSet('labName', str(p.labName, 120) || 'Laboratoire');
  if (p.bio !== undefined) setSet('bio', str(p.bio, 120));
  if (p.dueDays !== undefined) setSet('dueDays', Math.max(0, Math.round(num(p.dueDays, 30))));
  return { msg: 'Réglages enregistrés.' };
};
A['backup.now'] = () => ({ msg: `Sauvegarde créée : ${backup('manuelle')}` });
A['year.close'] = () => {
  const y = year() - (new Date().getMonth() < 6 ? 1 : 0);
  const f = backup('cloture-' + y);
  setSet('closed_' + y, now());
  return { msg: `Archive de l'année ${y} créée (${f}). Les numéros de bons et de commandes repartent à 0001 au 1er janvier.` };
};

// ---------- calculs ----------
function suggestQty(a) { return Math.max(1, Math.ceil(Math.max(a.conso * 2, a.threshold * 2) - a.stock)); }
function articleStats() {
  const d = today(), since = addDays(d, -90);
  const arts = all('SELECT * FROM articles');
  const lots = all('SELECT * FROM lots WHERE qty>0 ORDER BY CASE WHEN expiry IS NULL OR expiry=\'\' THEN 1 ELSE 0 END, expiry, id');
  const byA = new Map(); for (const l of lots) { if (!byA.has(l.article_id)) byA.set(l.article_id, []); byA.get(l.article_id).push(l); }
  const used = new Map(); for (const r of all(`SELECT sl.article_id a, SUM(CASE s.kind WHEN 'S' THEN sl.qty ELSE -sl.qty END) q FROM slip_lines sl JOIN slips s ON s.id=sl.slip_id WHERE s.cancelled_at IS NULL AND s.at>=? GROUP BY sl.article_id`, since)) used.set(r.a, r.q);
  const onOrder = new Map(); for (const r of all("SELECT ol.article_id a, SUM(MAX(ol.qty-ol.received,0)) q FROM order_lines ol JOIN orders o ON o.id=ol.order_id WHERE o.status IN ('envoyee','partielle') GROUP BY ol.article_id")) onOrder.set(r.a, r.q);
  const first = one("SELECT MIN(at) m FROM slips").m; const span = first ? Math.min(90, Math.max(7, (Date.parse(d) - Date.parse(first.slice(0, 10))) / 864e5)) : 90;
  return arts.map((a) => {
    const ls = byA.get(a.id) || [];
    const good = ls.filter((l) => isGood(l, d));
    const stock = good.reduce((s, l) => s + l.qty, 0);
    const conso = Math.max(0, (used.get(a.id) || 0) / span * 30);
    const blocked = ls.filter((l) => l.blocked).reduce((s, l) => s + l.qty, 0);
    return { ...a, lots: ls, stock, blocked, expired: ls.reduce((s, l) => s + l.qty, 0) - stock - blocked, conso: Math.round(conso * 100) / 100, onOrder: onOrder.get(a.id) || 0 };
  });
}

function snapshot(ctx) {
  const P = permsOf(ctx.user);
  const arts = articleStats();
  const openOrders = all("SELECT * FROM orders WHERE status IN ('envoyee','partielle') OR id IN (SELECT id FROM orders ORDER BY id DESC LIMIT 60) ORDER BY id DESC");
  const ol = all(`SELECT * FROM order_lines WHERE order_id IN (${openOrders.map((o) => o.id).join(',') || 0})`);
  const slips = all('SELECT s.*, u.name user FROM slips s LEFT JOIN users u ON u.id=s.user_id ORDER BY s.id DESC LIMIT 60');
  const sl = all(`SELECT * FROM slip_lines WHERE slip_id IN (${slips.map((s) => s.id).join(',') || 0})`);
  const C = P.has('voir_couts');
  return {
    me: { id: ctx.user.id, name: ctx.user.name, role: ctx.user.role, perms: [...P] },
    roles: all('SELECT * FROM roles ORDER BY locked DESC, name').map((r) => ({ ...r, perms: JSON.parse(r.perms) })), permLabels: PERMS,
    today: today(), year: year(),
    settings: { labName: getSet('labName'), bio: getSet('bio'), dueDays: getSet('dueDays', '30') },
    families: all('SELECT * FROM families ORDER BY name COLLATE NOCASE'),
    suppliers: all('SELECT * FROM suppliers ORDER BY name COLLATE NOCASE'),
    benches: all('SELECT * FROM benches WHERE active=1 ORDER BY name COLLATE NOCASE'),
    labs: all('SELECT * FROM labs ORDER BY name COLLATE NOCASE'),
    users: P.has('admin') ? all('SELECT id,name,role,active FROM users ORDER BY name') : [],
    articles: C ? arts : arts.map((a) => ({ ...a, price: null })),
    drafts: all('SELECT * FROM drafts'),
    orders: openOrders.map((o) => ({ ...o, lines: ol.filter((l) => l.order_id === o.id).map((l) => (C ? l : { ...l, price: null })) })),
    slips: slips.map((s) => ({ ...s, lines: sl.filter((l) => l.slip_id === s.id) })),
    invoices: !C ? [] : all('SELECT * FROM invoices ORDER BY paid_at IS NOT NULL, due, id DESC'),
    credits: !C ? [] : all('SELECT * FROM credits ORDER BY id DESC'),
    exchanges: (() => { const ex = all('SELECT e.*, u.name user FROM exchanges e LEFT JOIN users u ON u.id=e.user_id ORDER BY e.returned_at IS NOT NULL, e.id DESC LIMIT 500');
      const mv = ex.length ? all(`SELECT m.ref_id, m.qty, l.lot, l.expiry FROM movements m JOIN exchanges x ON x.id=m.ref_id AND m.at>=x.at LEFT JOIN lots l ON l.id=m.lot_id WHERE m.ref_type='exchange' AND m.kind='echange' AND m.ref_id IN (${ex.map((e) => e.id).join(',')})`) : [];
      return ex.map((e) => ({ ...e, lots: mv.filter((m) => m.ref_id === e.id && (e.dir === 'P' ? m.qty < 0 : m.qty > 0)).map((m) => ({ lot: m.lot, expiry: m.expiry, qty: Math.abs(m.qty) })) })); })(),
    counts: all('SELECT c.*, u.name user FROM counts c LEFT JOIN users u ON u.id=c.user_id ORDER BY id DESC LIMIT 20'),
    movements: all('SELECT m.*, u.name user FROM movements m LEFT JOIN users u ON u.id=m.user_id ORDER BY m.id DESC LIMIT 40'),
    backups: P.has('export') ? listBackups() : [],
    lastBackup: getSet('lastBackup'),
    historyPurged: (() => { try { return JSON.parse(getSet('historyPurged') || 'null'); } catch (e) { return null; } })(),
    version: VERSION, updatesOn: !!(CONFIG.updateUrl && !/VOTRE-COMPTE/.test(CONFIG.updateUrl)),
  };
}

// ---------- sauvegardes ----------
function backup(label = 'auto') {
  const base = `labo-${today()}-${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}-${label.replace(/[^\w-]/g, '')}`;
  let name = base + '.db', i = 2; while (fs.existsSync(path.join(BACKUPS, name))) name = `${base}-${i++}.db`;
  db.exec(`VACUUM INTO '${path.join(BACKUPS, name).replace(/'/g, "''")}'`);
  setSet('lastBackup', now());
  const autos = fs.readdirSync(BACKUPS).filter((f) => /-auto\.db$/.test(f)).sort();
  while (autos.length > 30) fs.unlinkSync(path.join(BACKUPS, autos.shift()));
  return name;
}
function listBackups() {
  return fs.readdirSync(BACKUPS).filter((f) => f.endsWith('.db')).map((f) => ({ name: f, size: fs.statSync(path.join(BACKUPS, f)).size })).sort((a, b) => (a.name < b.name ? 1 : -1));
}
function maybeAutoBackup() { const l = getSet('lastBackup'); if (!l || l.slice(0, 10) !== today()) { try { backup('auto'); } catch (e) { console.error('Sauvegarde impossible :', e.message); } } }
function restore(file) {
  if (!/^[\w.-]+\.db$/.test(file) || !fs.existsSync(path.join(BACKUPS, file))) fail('Sauvegarde introuvable.');
  const test = new DatabaseSync(path.join(BACKUPS, file), { readOnly: true });
  try { if (!test.prepare("SELECT 1 FROM sqlite_master WHERE name='articles'").get()) fail("Ce fichier n'est pas une sauvegarde de Stock Labo."); } finally { test.close(); }
  backup('avant-restauration');
  db.close();
  for (const ext of ['-wal', '-shm']) { try { fs.unlinkSync(DB_FILE + ext); } catch (e) {} }
  fs.copyFileSync(path.join(BACKUPS, file), DB_FILE);
  openDb();
  sessions.clear();
}

// ---------- import / export CSV ----------
function parseCsv(text) {
  text = String(text).replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/)[0] || '';
  const sep = [';', '\t', ','].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const COLS = {
  code: ['code', 'ref', 'reference', 'codearticle'], name: ['designation', 'nom', 'libelle', 'article', 'name'], family: ['famille', 'family'],
  sub: ['sousfamille'], stock: ['stock', 'quantite', 'qte', 'qtt'], threshold: ['seuil', 'stockmin', 'stockminimum', 'seuilalerte'],
  price: ['prixachat', 'prix', 'prixht', 'prixuht', 'pu'], vat: ['tva', 'tauxtva'], supplier: ['fournisseur', 'supplier'],
  unit: ['unite', 'natstockage', 'conditionnement'], barcode: ['codebarre', 'codebarres', 'ean', 'gtin'], expiry: ['peremption', 'dateperemption', 'expiration'],
  lot: ['lot', 'numlot', 'nlot'], phone: ['telephone', 'tel', 'phone'], notes: ['notes', 'remarque', 'remarques', 'observations', 'evaluation'], email: ['email', 'mail'], address: ['adresse'],
};
function mapCols(header) {
  const h = header.map(norm); const m = {};
  for (const [k, names] of Object.entries(COLS)) { const i = h.findIndex((x) => names.includes(x)); if (i >= 0) m[k] = i; }
  if (m.code === undefined) { const i = h.findIndex((x) => x.startsWith('code') && !x.includes('barre')); if (i >= 0) m.code = i; }
  return m;
}
function parseDate(s) {
  s = String(s || '').trim(); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}`;
  return null;
}
function importCsv(ctx, kind, text, apply) {
  const rows = parseCsv(text); if (rows.length < 2) fail('Le fichier est vide ou ne contient pas de ligne de titres.');
  const m = mapCols(rows[0]); const data = rows.slice(1);
  if (m.name === undefined) fail('Colonne « Désignation » ou « Nom » introuvable dans la première ligne.');
  const cell = (r, k) => (m[k] === undefined ? '' : String(r[m[k]] ?? '').trim());
  if (kind === 'suppliers') {
    let created = 0, updated = 0;
    for (const r of data) {
      const n = cell(r, 'name'); if (!n) continue;
      const ex = one('SELECT id FROM suppliers WHERE lower(name)=lower(?)', n);
      if (apply) { if (ex) run('UPDATE suppliers SET phone=COALESCE(NULLIF(?,\'\'),phone), email=COALESCE(NULLIF(?,\'\'),email), address=COALESCE(NULLIF(?,\'\'),address), notes=COALESCE(NULLIF(?,\'\'),notes), active=1 WHERE id=?', cell(r, 'phone'), cell(r, 'email'), cell(r, 'address'), cell(r, 'notes'), ex.id); else run('INSERT INTO suppliers(name,phone,email,address,notes) VALUES(?,?,?,?,?)', n, cell(r, 'phone'), cell(r, 'email'), cell(r, 'address'), cell(r, 'notes')); }
      ex ? updated++ : created++;
    }
    return { msg: apply ? `Fournisseurs importés : ${created} créés, ${updated} mis à jour.` : null, preview: { created, updated, columns: Object.keys(m) } };
  }
  let created = 0, updated = 0, stockRows = 0, skipped = 0; const newFam = new Set(), newSup = new Set();
  const famId = (n) => { if (!n) return null; const f = one('SELECT id FROM families WHERE lower(name)=lower(?)', n); if (f) return f.id; newFam.add(n); return apply ? Number(run('INSERT INTO families(name) VALUES(?)', n).lastInsertRowid) : null; };
  const supId = (n) => { if (!n) return null; const f = one('SELECT id FROM suppliers WHERE lower(name)=lower(?)', n); if (f) return f.id; newSup.add(n); return apply ? Number(run('INSERT INTO suppliers(name) VALUES(?)', n).lastInsertRowid) : null; };
  for (const r of data) {
    const n = cell(r, 'name'); if (!n) { skipped++; continue; }
    let code = cell(r, 'code');
    const ex = code ? one('SELECT * FROM articles WHERE code=?', code) : one('SELECT * FROM articles WHERE lower(name)=lower(?)', n);
    const fam = famId(cell(r, 'family')), sup = supId(cell(r, 'supplier'));
    const exp = parseDate(cell(r, 'expiry'));
    const vals = { barcode: cell(r, 'barcode'), unit: cell(r, 'unit'), threshold: cell(r, 'threshold'), price: cell(r, 'price'), vat: cell(r, 'vat') };
    if (apply) {
      if (ex) {
        run(`UPDATE articles SET name=?, family_id=COALESCE(?,family_id), supplier_id=COALESCE(?,supplier_id), barcode=COALESCE(NULLIF(?,''),barcode), unit=COALESCE(NULLIF(?,''),unit),
          threshold=CASE WHEN ?<>'' THEN ? ELSE threshold END, price=CASE WHEN ?<>'' THEN ? ELSE price END, vat=CASE WHEN ?<>'' THEN ? ELSE vat END, active=1 WHERE id=?`,
        n, fam, sup, vals.barcode, vals.unit, vals.threshold, num(vals.threshold), vals.price, num(vals.price), vals.vat, num(vals.vat, 20), ex.id);
      } else {
        if (!code) { let i = (one('SELECT COUNT(*) c FROM articles').c || 0) + 1; do { code = 'A' + String(i++).padStart(5, '0'); } while (one('SELECT 1 FROM articles WHERE code=?', code)); }
        run('INSERT INTO articles(code,barcode,name,family_id,unit,threshold,price,vat,supplier_id,track_expiry) VALUES(?,?,?,?,?,?,?,?,?,?)', code, vals.barcode, n, fam, vals.unit || 'unité', num(vals.threshold, 1), num(vals.price), vals.vat === '' ? 20 : num(vals.vat, 20), sup, 1);
      }
    }
    ex ? updated++ : created++;
    const st = num(cell(r, 'stock'));
    if (st > 0) {
      stockRows++;
      if (apply) { const a = one('SELECT id FROM articles WHERE code=?', code || ex.code); give(ctx, a.id, st, 'correction', 'import', null, { lot: cell(r, 'lot') || 'IMPORT', expiry: exp, note: 'Import ForLab' }); }
    }
  }
  return {
    msg: apply ? `Import terminé : ${created} article${created > 1 ? 's' : ''} créé${created > 1 ? 's' : ''}, ${updated} mis à jour, ${stockRows} stock${stockRows > 1 ? 's' : ''} repris.` : null,
    preview: { created, updated, stockRows, skipped, newFamilies: [...newFam], newSuppliers: [...newSup], columns: Object.keys(m), total: data.length },
  };
}
const csvCell = (v) => { if (typeof v === 'number') v = String(Math.round(v * 1000) / 1000).replace('.', ','); v = String(v ?? ''); return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
function exportCsv(kind) {
  const fam = new Map(all('SELECT id,name FROM families').map((f) => [f.id, f.name]));
  const sup = new Map(all('SELECT id,name FROM suppliers').map((f) => [f.id, f.name]));
  let head, rows;
  if (kind === 'articles') {
    head = ['Code', 'Désignation', 'Famille', 'Fournisseur', 'Unité', 'Stock', 'Périmé', 'Seuil', 'Conso par mois', 'Prix achat HT', 'TVA', 'Valeur stock HT', 'Code-barres', 'Actif'];
    rows = articleStats().map((a) => [a.code, a.name, fam.get(a.family_id) || '', sup.get(a.supplier_id) || '', a.unit, a.stock, a.expired, a.threshold, a.conso, a.price, a.vat, a.stock * a.price, a.barcode, a.active ? 'oui' : 'non']);
  } else if (kind === 'lots') {
    head = ['Code', 'Désignation', 'Lot', 'Péremption', 'Quantité'];
    rows = all('SELECT a.code, a.name, l.lot, l.expiry, l.qty FROM lots l JOIN articles a ON a.id=l.article_id WHERE l.qty>0 ORDER BY a.name, l.expiry').map((r) => [r.code, r.name, r.lot, r.expiry || '', r.qty]);
  } else if (kind === 'movements') {
    head = ['Date', 'Utilisateur', 'Code', 'Désignation', 'Lot', 'Quantité', 'Type', 'Détail'];
    rows = all('SELECT m.at, u.name u, a.code, a.name, l.lot, m.qty, m.kind, m.note FROM movements m LEFT JOIN users u ON u.id=m.user_id JOIN articles a ON a.id=m.article_id LEFT JOIN lots l ON l.id=m.lot_id ORDER BY m.id DESC').map((r) => [r.at, r.u || '', r.code, r.name, r.lot || '', r.qty, r.kind, r.note]);
  } else if (kind === 'orders') {
    head = ['N°', 'Date', 'Fournisseur', 'État', 'Code', 'Désignation', 'Commandé', 'Reçu', 'Prix HT'];
    rows = all('SELECT o.no, o.at, o.supplier_id, o.status, a.code, a.name, ol.qty, ol.received, ol.price FROM orders o JOIN order_lines ol ON ol.order_id=o.id JOIN articles a ON a.id=ol.article_id ORDER BY o.id DESC').map((r) => [r.no, r.at.slice(0, 10), sup.get(r.supplier_id) || '', r.status, r.code, r.name, r.qty, r.received, r.price]);
  } else if (kind === 'invoices') {
    head = ['Facture', 'Fournisseur', 'Date', 'Échéance', 'Montant TTC', 'Réglée le', 'Mode'];
    rows = all('SELECT * FROM invoices ORDER BY id DESC').map((r) => [r.no, sup.get(r.supplier_id) || '', r.at, r.due, r.amount, r.paid_at || '', r.method]);
  } else fail('Export inconnu.');
  return '\uFEFF' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}

// ---------- mises à jour (internet seulement quand on clique) ----------
const VERSION = (() => { try { return fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim(); } catch (e) { return '1.0.0'; } })();
const CONFIG = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8')); } catch (e) { return {}; } })();
const UPDATE_KEY = crypto.createPublicKey('-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA+QNVXOxuwH5nBIZTpK/3/ZtiMiQCFEyTTVQbUU/fJI0=\n-----END PUBLIC KEY-----\n');
const PREV = path.join(ROOT, 'ancienne-version');
const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
const SAFE_PATH = /^(server\.js|VERSION|LISEZMOI\.txt|[\w .-]+\.bat|outils\/[\w.-]+\.ps1|public\/[\w./-]+)$/;
async function fetchUpdate() {
  const url = CONFIG.updateUrl;
  if (!url || /VOTRE-COMPTE/.test(url)) fail("L'adresse des mises à jour n'est pas réglée (fichier config.json).");
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'Cache-Control': 'no-cache' } }); }
  catch (e) { fail("Impossible de joindre le serveur des mises à jour. Vérifiez la connexion internet de cet ordinateur."); }
  if (res.status === 404) return null;
  if (!res.ok) fail('Le serveur des mises à jour a répondu : erreur ' + res.status + '.');
  let m; try { m = await res.json(); } catch (e) { fail('Fichier de mise à jour illisible.'); }
  const body = Buffer.from(JSON.stringify({ app: m.app, version: m.version, date: m.date, notes: m.notes, files: m.files }));
  let ok = false; try { ok = crypto.verify(null, body, UPDATE_KEY, Buffer.from(String(m.signature || ''), 'base64')); } catch (e) {}
  if (!ok || m.app !== 'stocklabo') fail("La mise à jour n'a pas une signature valide. Elle a été refusée.");
  for (const p of Object.keys(m.files || {})) if (!SAFE_PATH.test(p) || p.includes('..')) fail('Mise à jour refusée : fichier non autorisé (' + p + ').');
  return m;
}
async function checkUpdate() {
  const m = await fetchUpdate();
  if (!m) return { current: VERSION, available: false };
  return { current: VERSION, latest: m.version, date: m.date, notes: m.notes, available: verCmp(m.version, VERSION) > 0 };
}
async function installUpdate() {
  const m = await fetchUpdate();
  if (!m || verCmp(m.version, VERSION) <= 0) fail('Aucune mise à jour plus récente.');
  backup('avant-maj-' + m.version.replace(/\./g, '-'));
  fs.rmSync(PREV, { recursive: true, force: true });
  const files = { ...m.files, VERSION: Buffer.from(m.version).toString('base64') };
  for (const rel of Object.keys(files)) {
    const dst = path.join(ROOT, rel);
    if (fs.existsSync(dst)) { fs.mkdirSync(path.dirname(path.join(PREV, rel)), { recursive: true }); fs.copyFileSync(dst, path.join(PREV, rel)); }
  }
  fs.writeFileSync(path.join(PREV, 'VERSION-PRECEDENTE.txt'), VERSION);
  for (const [rel, b64] of Object.entries(files)) {
    const dst = path.join(ROOT, rel); fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst + '.tmp', Buffer.from(b64, 'base64')); fs.renameSync(dst + '.tmp', dst);
  }
  console.log(`Mise à jour installée : ${VERSION} -> ${m.version}`);
  return m.version;
}
function restart() {
  setTimeout(() => {
    server.close(); try { db.close(); } catch (e) {}
    const { spawn } = require('node:child_process');
    spawn(process.execPath, [...process.execArgv, path.join(ROOT, 'server.js')], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, SL_RESTART: '1', NO_BROWSER: '1' } }).unref();
    process.exit(0);
  }, 400);
}

// ---------- serveur HTTP ----------
const sessions = new Map();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((ok, ko) => { let n = 0; const ch = []; req.on('data', (c) => { n += c.length; if (n > 30e6) { ko(new UserError('Fichier trop gros.')); req.destroy(); } else ch.push(c); }); req.on('end', () => { try { ok(ch.length ? JSON.parse(Buffer.concat(ch).toString('utf8')) : {}); } catch (e) { ko(new UserError('Requête invalide.')); } }); });
}
function session(req) {
  const m = /(?:^|;\s*)sl=([a-f0-9]{48})/.exec(req.headers.cookie || ''); if (!m) return null;
  const s = sessions.get(m[1]); if (!s) return null;
  const user = one('SELECT * FROM users WHERE id=? AND active=1', s.userId); if (!user) return null;
  s.seen = Date.now(); return { user, token: m[1] };
}
function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch (x) {} throw e; } }

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    // n'accepte que les requêtes venant de cet ordinateur
    if (req.method === 'POST') { const o = req.headers.origin; if (o && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) return send(res, 403, { error: 'Origine refusée.' }); }
    if (p === '/api/users' && req.method === 'GET') return send(res, 200, { labName: getSet('labName'), users: all('SELECT id,name FROM users WHERE active=1 ORDER BY name') });
    if (p === '/api/login' && req.method === 'POST') {
      const b = await readBody(req); const u = one('SELECT * FROM users WHERE id=? AND active=1', id(b.userId));
      await new Promise((r) => setTimeout(r, 300));
      if (!u || !checkPin(String(b.pin || ''), u.pin)) return send(res, 401, { error: 'Code incorrect.' });
      const t = crypto.randomBytes(24).toString('hex'); sessions.set(t, { userId: u.id, seen: Date.now() });
      return send(res, 200, { ok: true, defaultPin: checkPin('0000', u.pin) }, undefined, { 'Set-Cookie': `sl=${t}; HttpOnly; SameSite=Strict; Path=/` });
    }
    if (p.startsWith('/api/')) {
      const ctx = session(req); if (!ctx) return send(res, 401, { error: 'Session expirée.' });
      const P = permsOf(ctx.user);
      if (p === '/api/logout') { sessions.delete(ctx.token); return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': 'sl=; Max-Age=0; Path=/' }); }
      if (p === '/api/data') return send(res, 200, snapshot(ctx));
      if (p === '/api/movements') {
        const aid = id(url.searchParams.get('article'));
        return send(res, 200, all('SELECT m.*, u.name user, l.lot FROM movements m LEFT JOIN users u ON u.id=m.user_id LEFT JOIN lots l ON l.id=m.lot_id WHERE m.article_id=? ORDER BY m.id DESC LIMIT 200', aid));
      }
      if (p === '/api/lot') {
        const q = str(url.searchParams.get('q'), 60), lid = id(url.searchParams.get('id'));
        const lots = lid ? all('SELECT * FROM lots WHERE id=?', lid) : q ? all("SELECT * FROM lots WHERE lot LIKE ? ESCAPE '\\' ORDER BY (lower(lot)=lower(?)) DESC, qty DESC LIMIT 30", '%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%', q) : [];
        const C = P.has('voir_couts');
        return send(res, 200, lots.map((l) => {
          const mv = all(`SELECT m.*, u.name user FROM movements m LEFT JOIN users u ON u.id=m.user_id WHERE m.lot_id=? ORDER BY m.id`, l.id).map((m) => {
            let ref = '';
            if (m.ref_type === 'slip') { const s = one('SELECT no, bench, cancelled_at FROM slips WHERE id=?', m.ref_id); if (s) ref = `${s.no}, ${s.bench}${s.cancelled_at ? ' (bon annulé)' : ''}`; }
            else if (m.ref_type === 'delivery') { const d = one('SELECT d.invoice_no, o.no ono, s.name sup FROM deliveries d LEFT JOIN orders o ON o.id=d.order_id LEFT JOIN suppliers s ON s.id=d.supplier_id WHERE d.id=?', m.ref_id); if (d) ref = [d.sup, d.ono ? 'commande ' + d.ono : '', d.invoice_no ? 'facture ' + d.invoice_no : ''].filter(Boolean).join(', '); }
            else if (m.ref_type === 'exchange') { const e = one('SELECT e.grp, l.name lab FROM exchanges e LEFT JOIN labs l ON l.id=e.lab_id WHERE e.id=?', m.ref_id); if (e) ref = [e.grp, e.lab].filter(Boolean).join(', '); }
            return { at: m.at, kind: m.kind, qty: m.qty, note: m.note, user: m.user, ref };
          });
          const dl = all('SELECT dl.qty, dl.price, d.at, d.invoice_no, s.name sup, o.no ono FROM delivery_lines dl JOIN deliveries d ON d.id=dl.delivery_id LEFT JOIN suppliers s ON s.id=d.supplier_id LEFT JOIN orders o ON o.id=d.order_id WHERE dl.lot_id=?', l.id).map((x) => (C ? x : { ...x, price: null }));
          const out = mv.filter((m) => m.qty < 0 && ['sortie', 'echange'].includes(m.kind)).reduce((t, m) => t - m.qty, 0);
          return { ...l, received: dl, movements: mv, used: out };
        }));
      }
      if (p === '/api/history') {
        const lim = Math.min(2000, id(url.searchParams.get('limit')) || 300);
        return send(res, 200, all('SELECT m.*, u.name user, l.lot, a.name article, a.unit FROM movements m LEFT JOIN users u ON u.id=m.user_id LEFT JOIN lots l ON l.id=m.lot_id JOIN articles a ON a.id=m.article_id ORDER BY m.id DESC LIMIT ?', lim));
      }
      if (p === '/api/export') {
        if (!P.has('export')) return send(res, 403, { error: 'Accès réservé.' });
        const kind = url.searchParams.get('kind') || 'articles';
        if (['articles', 'orders', 'invoices'].includes(kind) && !P.has('voir_couts')) return send(res, 403, { error: 'Cet export contient des prix : réservé aux comptes qui voient les coûts.' });
        return send(res, 200, exportCsv(kind), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="stock-${kind}-${today()}.csv"` });
      }
      if (req.method !== 'POST') return send(res, 404, { error: 'Introuvable.' });
      const b = await readBody(req);
      const type = p === '/api/act' ? String(b.type || '') : p.slice(5);
      if (type === 'import.preview' || type === 'import.run') {
        if (!P.has('admin')) return send(res, 403, { error: "Réservé à l'administrateur." });
        const apply = type === 'import.run';
        const r = apply ? tx(() => importCsv(ctx, b.kind, b.csv, true)) : (() => { db.exec('BEGIN'); try { return importCsv(ctx, b.kind, b.csv, false); } finally { db.exec('ROLLBACK'); } })();
        if (apply) maybeAutoBackup();
        return send(res, 200, { ...r, data: apply ? snapshot(ctx) : undefined });
      }
      if (type === 'update.check' || type === 'update.install') {
        if (!P.has('admin')) return send(res, 403, { error: "Réservé à l'administrateur." });
        if (type === 'update.check') return send(res, 200, await checkUpdate());
        const v = await installUpdate();
        send(res, 200, { ok: true, version: v, msg: `Version ${v} installée. Redémarrage…` });
        return restart();
      }
      if (type === 'backup.restore') {
        if (!P.has('admin')) return send(res, 403, { error: "Réservé à l'administrateur." });
        restore(String(b.file || ''));
        return send(res, 200, { ok: true, msg: 'Sauvegarde restaurée. Reconnectez-vous.', relogin: true });
      }
      const fn = A[type]; if (!fn) return send(res, 404, { error: 'Action inconnue.' });
      const need = type in NEED ? NEED[type] : 'admin';
      if (need && !P.has(need)) return send(res, 403, { error: "Votre compte n'a pas le droit de faire cette action." });
      if (type === 'history.purge' && P.has('admin')) { const me = one('SELECT pin FROM users WHERE id=?', ctx.user.id); if (checkPin(String(b.pin || ''), me.pin)) backup('avant-effacement-historique'); }
      const r = type === 'backup.now' || type === 'year.close' ? fn(ctx, b) : tx(() => fn(ctx, b));
      return send(res, 200, { ok: true, ...r, data: snapshot(ctx) });
    }
    // fichiers de l'interface
    let f = p === '/' ? '/index.html' : p;
    const file = path.normalize(path.join(ROOT, 'public', f));
    if (!file.startsWith(path.join(ROOT, 'public') + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, 'Introuvable', 'text/plain');
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
  } catch (e) {
    if (e instanceof UserError) return send(res, 400, { error: e.message });
    console.error(e);
    return send(res, 500, { error: 'Erreur interne : ' + e.message });
  }
});

function openBrowser(url) {
  if (process.env.NO_BROWSER) return;
  const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  execFile(cmd[0], cmd[1], () => {});
}

openDb();
if (process.argv.includes('--reset-admin')) {
  const u = one("SELECT * FROM users WHERE role='admin' ORDER BY active DESC, id LIMIT 1");
  run('UPDATE users SET pin=?, active=1 WHERE id=?', hashPin('0000'), u.id);
  console.log(`\n  Le code du compte « ${u.name} » est remis à 0000.\n  Relancez Stock Labo et choisissez un nouveau code.\n`);
  process.exit(0);
}
maybeAutoBackup();
setInterval(maybeAutoBackup, 60 * 60 * 1000);
setInterval(() => { for (const [t, s] of sessions) if (Date.now() - s.seen > 12 * 3600e3) sessions.delete(t); }, 600e3);
let tries = 0;
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && process.env.SL_RESTART && tries++ < 40) { setTimeout(() => server.listen(PORT, '127.0.0.1'), 500); return; }
  if (e.code === 'EADDRINUSE') { console.log('Stock Labo est déjà ouvert. Ouverture du navigateur…'); openBrowser(`http://localhost:${PORT}`); setTimeout(() => process.exit(0), 1500); }
  else { console.error(e); process.exit(1); }
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Stock Labo ${VERSION} est lancé : http://localhost:${PORT}\n  Données : ${DB_FILE}\n  Pour arrêter : « Arreter Stock Labo.bat ».\n`);
  openBrowser(`http://localhost:${PORT}`);
});
const stop = () => { try { db.close(); } catch (e) {} process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
