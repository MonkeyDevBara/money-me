// Cloudflare menyimpan js/css berjam-jam: tiap rilis harus memakai URL berversi supaya tidak tercampur file lama.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sw = read('sw.js'), v = sw.match(/moneybos-v(\d+)/)[1];

test('index.html, sw.js, dan registrasi memakai versi yang sama', () => {
  const refs = [...read('index.html').matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map((m) => m[1]);
  assert.equal(refs.length, 7);
  for (const r of refs) { assert.ok(r.endsWith('?v=' + v), r); assert.ok(sw.includes("'" + r + "'"), 'tidak di-precache: ' + r); }
  assert.ok(read('js/app.js').includes("register('sw.js?v=" + v + "')"));
});
test('parameter versi hanya diabaikan untuk navigasi', () => {
  assert.match(sw, /ignoreSearch: e\.request\.mode === 'navigate'/);
});
