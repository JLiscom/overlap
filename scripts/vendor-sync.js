// Syncs the QR generator from npm into vendor/ so deployment is a zero-build
// static copy. Run after `npm install` (dev dependency only; never needed at runtime
// beyond the vendored file itself).
//
// Provenance is documented in vendor/PROVENANCE.md (written by this script).
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.devDependencies['qrcode-generator'];
const src = join(root, 'node_modules', 'qrcode-generator', 'dist', 'qrcode.mjs');
const dest = join(root, 'vendor', 'qrcode-generator.js');

if (!existsSync(src)) {
  console.error('qrcode-generator not found in node_modules. Run `npm install` first.');
  process.exit(1);
}

copyFileSync(src, dest);
const hash = createHash('sha256').update(readFileSync(dest)).digest('hex');

const provenance = `# Vendored dependency provenance

- Package: \`qrcode-generator\` (MIT, (c) 2009 Kazuhiko Arase)
- Version: ${version} (pinned exactly in package.json devDependencies)
- Source file: \`node_modules/qrcode-generator/dist/qrcode.mjs\`
- Copied verbatim to: \`vendor/qrcode-generator.js\`
- SHA-256 of vendored file: ${hash}
- Synced by: \`npm run vendor\` (scripts/vendor-sync.js) on ${new Date().toISOString()}

The vendored file is an ES module (\`export const qrcode\` / \`export default qrcode\`).
It is imported directly by \`src/app.js\` and injected as the QR factory into
\`createQrRenderer\`, so tests can swap in a fake factory. Dev dependencies are never
needed at runtime; the app runs entirely from these static files.
`;

writeFileSync(join(root, 'vendor', 'PROVENANCE.md'), provenance);
console.log(`Vendored qrcode-generator@${version} -> vendor/qrcode-generator.js (sha256 ${hash.slice(0, 16)}…)`);