# Stock Labo

Offline stock management for a medical lab: one Windows PC, data in a local SQLite file, browser UI on `localhost:8420`. No dependencies beyond Node 22.13+ (the shipped zip bundles `runtime/node.exe`, which is not in this repo).

- `app/` : the app as it sits on the lab PC (minus `runtime/`, `data/`, `sauvegardes/`)
- `devkit/publier.js` : builds a signed `stocklabo-update.json`

## Shipping an update

The private signing key (`cle-privee.pem`) is **not** in this repo. Put it in `devkit/` on your own machine only (it's gitignored).

```
cd devkit
node publier.js ../app 1.0.1 "Ce qui change (en français, affiché au labo)"
cd .. && git add -A && git commit -m "1.0.1" && git push
```

At the lab: Réglages > Mises à jour > Rechercher > Installer. The app checks
`stocklabo-update.json` on `main` (via raw.githubusercontent.com, which can take ~5 minutes to refresh after a push), verifies the ed25519 signature against the key built into `server.js`, backs up the database, keeps the old files in `ancienne-version/`, replaces the files and restarts.

An update can replace `server.js`, `VERSION`, `LISEZMOI.txt`, `*.bat`, `outils/*.ps1` and `public/**`. It never touches `data/`, `sauvegardes/`, `config.json` or `runtime/node.exe`.
