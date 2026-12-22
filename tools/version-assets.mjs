// Adds a version to the CSS and JS links in every page: /js/site.js?v=1a2b3c4d
//   node tools/version-assets.mjs     (tools/seo-pass.mjs also runs it)
// Cloudflare and browsers keep old CSS/JS for hours. The version changes whenever a
// file in css/ or js/ changes, so visitors get the new files as soon as a page loads.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LINK = /((?:href|src)="\/(?:css|js)\/[\w-]+\.(?:css|js))(?:\?v=\w+)?"/g;

export function assetVersion() {
  const hash = createHash('sha256');
  for (const dir of ['css', 'js']) for (const f of fs.readdirSync(path.join(ROOT, dir)).sort()) {
    hash.update(f + fs.readFileSync(path.join(ROOT, dir, f), 'utf8').replace(/\r\n/g, '\n'));
  }
  return hash.digest('hex').slice(0, 8);
}

export function htmlFiles(dir = '') {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) return /^(\.|node_modules)/.test(e.name) ? [] : htmlFiles(rel);
    return e.name.endsWith('.html') ? [rel] : [];
  });
}

export function versionAssets() {
  const v = assetVersion();
  let changed = 0;
  for (const f of htmlFiles()) {
    const before = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const after = before.replace(LINK, `$1?v=${v}"`);
    if (after !== before) { fs.writeFileSync(path.join(ROOT, f), after); changed++; }
  }
  console.log(`CSS/JS version ${v}: ${changed} pages updated.`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) versionAssets();
