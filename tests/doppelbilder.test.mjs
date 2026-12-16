import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
const root = process.env.ROOT ?? new URL('..', import.meta.url).pathname;
for (const p of ['fuer-behoerden','fuer-schulen']) test(`${p}: kein Bild doppelt`, () => {
  const h = fs.readFileSync(`${root}/${p}/index.html`,'utf8');
  const srcs = [...h.matchAll(/<img[^>]*class="bww-ill"[^>]*\ssrc="([^"]+)"/g)].map(m=>m[1]);
  const d = srcs.filter((s,i)=>srcs.indexOf(s)!==i);
  assert.deepStrictEqual(d, []);
});
