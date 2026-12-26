// T-1776: Terminkarten ohne Filterleiste (Startseite) brauchen denselben Stil; T-1611: Medizin-Hinweis im Baby-/Kind-Kurs.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs';
const lies = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
import { createHash } from 'node:crypto';
const h = (p) => createHash('sha1').update(readFileSync(new URL('../' + p, import.meta.url))).digest('hex').slice(0, 8);
test('jede gerenderte Terminkarte bringt ihren Stil mit (Farbstreifen absolut, keine leere Spalte)', () => {
  assert.match(lies('assets/seiten.css'), /\.termin-streifen\{position:absolute/);
  assert.ok(!lies('assets/booking.js').includes('ANSICHT_CSS'));
});
test('Kursseite bindet den aktuellen Stand ein (Startseite: startseite-auftritt-25-12)', () => {
  for (const p of ['kurse/index.html']) { assert.ok(lies(p).includes('booking.js?v=' + h('assets/booking.js')), p); assert.ok(lies(p).includes('seiten.css?v=' + h('assets/seiten.css')), p); }
});
test('Baby-/Kind-Kurs trägt den Medizin-Hinweis der Site', () => {
  const t = lies('kurse/erste-hilfe-baby-kind/index.html');
  assert.equal(t.split('Allgemeine Informationen zur Gesundheit.</strong> Sie ersetzen keine ärztliche Beratung').length, 2);
});
