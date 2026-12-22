import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
// Ersthelfer-Rechner auf /wissen/ersthelfer-anzahl-dguv/ (DGUV Vorschrift 1 § 26)
const root = process.env.ROOT ?? new URL('..', import.meta.url).pathname;
const ctx = {};
vm.runInNewContext(readFileSync(`${root}/assets/ersthelfer-rechner.js`, 'utf8'), ctx);
const f = ctx.ersthelferMindestzahl;
test('Grenzfälle Verwaltung/Handel', () => {
  for (const [n, z] of [[1, 0], [2, 1], [20, 1], [21, 2], [60, 3], [100, 5], [101, 6]]) assert.equal(f(n, 'verwaltung'), z, `n=${n}`);
});
test('Grenzfälle sonstige Betriebe', () => {
  for (const [n, z] of [[1, 0], [2, 1], [20, 1], [21, 3], [60, 6], [100, 10], [101, 11]]) assert.equal(f(n, 'sonstige'), z, `n=${n}`);
});
test('Seite bindet Rechner barrierefrei ein, Tabelle bleibt', () => {
  const h = readFileSync(`${root}/wissen/ersthelfer-anzahl-dguv/index.html`, 'utf8');
  for (const s of ['id="eh-rechner"', 'for="eh-anwesende"', 'for="eh-betriebsart"', 'aria-live="polite"', '/assets/ersthelfer-rechner.js', 'Kindertageseinrichtungen haben eigene Regeln', '<noscript>', '<table>']) assert.ok(h.includes(s), s);
});
