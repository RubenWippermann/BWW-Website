// T-1776: Terminkarten ohne Filterleiste (Startseite) brauchen denselben Stil; T-1611: Medizin-Hinweis im Baby-/Kind-Kurs.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs';
const lies = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
import { createHash } from 'node:crypto';
const h = (p) => createHash('sha1').update(readFileSync(new URL('../' + p, import.meta.url))).digest('hex').slice(0, 8);
test('jede gerenderte Terminkarte bringt ihren Stil mit (Farbstreifen absolut, keine leere Spalte)', () => {
  const js = lies('assets/booking.js');
  assert.match(js, /function rowHTML\(k\) \{\s*stilEinfuegen\(\);/);
  assert.match(js, /\.termin-streifen\{position:absolute/);
});
test('Kursseite bindet den aktuellen Stand ein (Startseite: startseite-auftritt-25-12)', () => {
  for (const p of ['kurse/index.html']) { assert.ok(lies(p).includes('booking.js?v=' + h('assets/booking.js')), p); assert.ok(lies(p).includes('site.css?v=' + h('assets/site.css')), p); }
});
test('Stornohinweis klebt nicht am Knopf', () => assert.ok(lies('assets/site.css').includes('.page-hero .hero-note{margin:1rem 0 0}')));
test('Baby-/Kind-Kurs trägt den Medizin-Hinweis der Site', () => {
  const t = lies('kurse/erste-hilfe-baby-kind/index.html');
  assert.equal(t.split('Allgemeine Informationen zur Gesundheit.</strong> Sie ersetzen keine ärztliche Beratung').length, 2);
});
