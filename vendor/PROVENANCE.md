# Vendored dependency provenance

- Package: `qrcode-generator` (MIT, (c) 2009 Kazuhiko Arase)
- Version: 2.0.4 (pinned exactly in package.json devDependencies)
- Source file: `node_modules/qrcode-generator/dist/qrcode.mjs`
- Copied verbatim to: `vendor/qrcode-generator.js`
- SHA-256 of vendored file: ea91d7118a5395289170da848b7c6758b996163bfbccf312591ab65a4911b7c0
- Synced by: `npm run vendor` (scripts/vendor-sync.js) on 2026-12-12T23:21:08.586Z

The vendored file is an ES module (`export const qrcode` / `export default qrcode`).
It is imported directly by `src/app.js` and injected as the QR factory into
`createQrRenderer`, so tests can swap in a fake factory. Dev dependencies are never
needed at runtime; the app runs entirely from these static files.
