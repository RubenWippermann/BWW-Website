// Vorgabe Ruben 25.12.2026: höchstens 20 je Kurs, nur Erste Hilfe für Babys und Kleinkinder (EHBK) höchstens 30.
// T-1703 (Jurist Nr. 398) gilt weiter: Erste-Hilfe-Lehrgänge nach DGUV 304-001 in der Regel 10–15, höchstens 20 nur mit Ausbildungshelfer. Lauf: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const R = new URL('..', import.meta.url).pathname;
const dateien = ['llms-full.txt', 'llms.txt'];
for (const d of ['kurse', 'wissen', 'standorte']) for (const n of readdirSync(join(R, d))) if (existsSync(join(R, d, n, 'index.html'))) dateien.push(`${d}/${n}/index.html`);
dateien.push('wissen/index.html');
const text = (f) => readFileSync(join(R, f), 'utf8').replace(/&shy;|<span class="fest">(.*?)<\/span>/g, '$1').replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// verbotene Formulierungen: 20 als nackte Obergrenze ohne Ausbildungshelfer im selben Satz
const nackt = /(?:höchstens|maximal|max\.|bis zu|keinesfalls über) 20 (?:Teilnehmende|Personen|Plätze)/gi;
test('keine nackte Obergrenze 20 ohne Ausbildungshelfer im Umfeld', () => {
  const falsch = [];
  for (const f of dateien) {
    const t = text(f);
    for (const m of t.matchAll(nackt)) {
      const umfeld = t.slice(Math.max(0, m.index - 70), m.index + 90);
      if (!/Ausbildungshelfer/i.test(umfeld) && !/Gruppengröße bei BWW|Gruppe höchstens 20 Teilnehmende|Gewerbe|Lehrkräfte|Lehrgänge der Lehrkräfte/i.test(umfeld)) falsch.push(`${f}: …${umfeld}…`);
    }
  }
  assert.deepEqual(falsch, []);
});
test('Kursseite Erste-Hilfe-Ausbildung: höchstens 20, DGUV-Regel 10 bis 15 mit Ausbildungshelfer, auch im JSON-LD und in llms-full.txt', () => {
  const satz = 'Je Kurs nehmen höchstens 20 Personen teil, ab 16 mit Ausbildungshelfer. Der DGUV Grundsatz 304-001 sieht in der Regel 10 bis 15 Personen vor';
  assert.equal(text('kurse/erste-hilfe-ausbildung/index.html').split(satz).length - 1, 2);
  assert.ok(text('llms-full.txt').includes(satz));
});
test('Jede Kursseite mit Kursfakten nennt die Gruppe: EHBK 30, sonst 20, Erste-Hilfe-Lehrgänge ab 16 mit Ausbildungshelfer', () => {
  let n = 0;
  for (const k of readdirSync(join(R, 'kurse'))) {
    const f = `kurse/${k}/index.html`;
    if (!existsSync(join(R, f)) || !readFileSync(join(R, f), 'utf8').includes('class="course-facts"')) continue;
    n++;
    const t = text(f), zahl = k === 'erste-hilfe-baby-kind' ? 30 : 20;
    assert.deepEqual([...t.matchAll(/Gruppe höchstens (\d+) Teilnehmende/g)].map((m) => +m[1]), [zahl], k);
    if (/^(erste-hilfe-(ausbildung|fortbildung|bildungseinrichtungen)|betriebssanitaeter-(grundkurs|aufbau|fortbildung))$/.test(k)) assert.match(t, /Gruppe höchstens 20 Teilnehmende, ab 16 mit Ausbildungshelfer/, k);
  }
  assert.ok(n >= 18, `nur ${n} Kursseiten geprüft`);
});
test('Obergrenze 30 steht nur beim Kurs für Babys und Kleinkinder, höhere Gruppengrößen nirgends', () => {
  const falsch = [];
  for (const f of [...dateien, 'inhouse-kurse/index.html']) {
    const t = text(f);
    for (const m of t.matchAll(/(?:höchstens|maximal|max\.|bis zu) (2[1-9]|[3-9]\d) ?(?:Teilnehmende|Personen|Plätze|\.)/gi)) {
      if (m[1] !== '30' || (f !== 'kurse/erste-hilfe-baby-kind/index.html' && !/Babys und Kleinkinder/.test(t.slice(Math.max(0, m.index - 80), m.index)))) falsch.push(`${f}: ${m[0]}`);
    }
  }
  assert.deepEqual(falsch, []);
});
test('Übersicht offene Kurse Worbis: Gruppe 20, Erste-Hilfe-Kurse ab 16 mit Ausbildungshelfer, Babys und Kleinkinder 30', () => {
  assert.ok(text('kurse/offene-kurse-worbis/index.html').includes('höchstens 20 Teilnehmende je Kurs, in Erste-Hilfe-Kursen ab 16 mit Ausbildungshelfer, beim Kurs Erste Hilfe für Babys und Kleinkinder höchstens 30'));
});
test('Wissensübersicht: Karten ohne geschätzte Höhe, sonst springt die Seite beim Scrollen', () => {
  const css = readFileSync(join(R, 'assets/seiten.css'), 'utf8');
  for (const regel of css.match(/\.knowledge-card\{[^}]*\}/g)) assert.doesNotMatch(regel, /content-visibility|contain-intrinsic/);
});
