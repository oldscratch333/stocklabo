// Fabrique une mise à jour signée de Stock Labo.
// Utilisation : node publier.js <dossier StockLabo> <version> "notes de version"
// Exemple :     node publier.js ../app 1.1.0 "Correction de l'import ForLab"
// Puis :        git add -A && git commit -m "1.1.0" && git push
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [dir, version, notes = ''] = process.argv.slice(2);
if (!dir || !/^\d+\.\d+\.\d+$/.test(version || '')) { console.log('Utilisation : node publier.js <dossier StockLabo> <version x.y.z> "notes"'); process.exit(1); }
const key = crypto.createPrivateKey(fs.readFileSync(path.join(__dirname, 'cle-privee.pem')));
const files = {};
const add = (rel) => { files[rel] = fs.readFileSync(path.join(dir, rel)).toString('base64'); };
const walk = (rel) => { for (const f of fs.readdirSync(path.join(dir, rel))) { const r = rel + '/' + f; if (fs.statSync(path.join(dir, r)).isDirectory()) walk(r); else add(r); } };
add('server.js'); walk('public');
if (fs.existsSync(path.join(dir, 'outils'))) for (const f of fs.readdirSync(path.join(dir, 'outils'))) if (f.endsWith('.ps1')) add('outils/' + f);
for (const f of fs.readdirSync(dir)) if (f.endsWith('.bat') || f === 'LISEZMOI.txt') add(f);
const m = { app: 'stocklabo', version, date: new Date().toISOString().slice(0, 10), notes, files };
m.signature = crypto.sign(null, Buffer.from(JSON.stringify(m)), key).toString('base64');
const out = path.join(__dirname, '..', 'stocklabo-update.json');
fs.writeFileSync(out, JSON.stringify(m));
fs.writeFileSync(path.join(dir, 'VERSION'), version);
console.log(`${out} prêt : version ${version}, ${Object.keys(files).length} fichiers. Il reste à faire git add, commit et push.`);
