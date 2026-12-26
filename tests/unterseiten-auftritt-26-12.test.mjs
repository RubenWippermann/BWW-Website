// Unterseiten gehören zur Startseite: gleicher Kopf und Fuß, ein Stil, ein H1; T-1946: Liste nach einem Satz mit Doppelpunkt bleibt sichtbar.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url).pathname, lies = (p) => readFileSync(root + p, 'utf8');
const seiten = readdirSync(root, { recursive: true }).filter((p) => p.endsWith('.html') && lies(p).includes('/assets/seiten.css'));
const teil = (t, re) => t.match(re)[0].replace(/ (class="hier"|aria-current="page")/g, '');
const KOPF = /<a class="sprung".*?<\/header>/s, FUSS = /<p class="mass hinweis">.*?<\/footer>/s, S = lies('index.html');
test('mindestens 425 Unterseiten umgestellt, keine lädt noch den alten Stil', () => {
  assert.ok(seiten.length >= 425);
  for (const p of readdirSync(root, { recursive: true }).filter((p) => p.endsWith('.html'))) assert.ok(!lies(p).includes('/assets/site.css'), p);
});
test('Kopf und Fuß wie auf der Startseite, genau ein H1, aktueller Stand von Stil und Skript', () => {
  const v = (a) => `/assets/${a}?v=${createHash('sha1').update(readFileSync(root + 'assets/' + a)).digest('hex').slice(0, 8)}"`;
  for (const p of seiten) { const t = lies(p);
    assert.equal(teil(t, KOPF), teil(S, KOPF), p); assert.equal(teil(t, FUSS), teil(S, FUSS), p);
    assert.equal(t.match(/<h1/g).length, 1, p); assert.ok(t.includes(v('seiten.css')) && t.includes(v('kopf.js')), p); }
});
test('T-1946: vor „Mehr Infos" steht nie ein Satz mit Doppelpunkt, dessen Liste oder Tabelle verschwindet', () => {
  for (const p of seiten) assert.doesNotMatch(lies(p), /:(?:<\/\w+>|\s)*<\/p>\s*<details class="mehr"><summary>Mehr Infos<\/summary>\s*<(ul|ol|table)/, p);
});
test('Zeichnungen liegen vor', () => {
  for (const p of seiten) for (const m of lies(p).matchAll(/src="(\/media\/[^"]+)"/g)) assert.ok(existsSync(root + m[1]), p + m[1]);
});
