// T-1703 (Jurist Nr. 398): Gruppengröße EH nach DGUV 304-001: in der Regel 10–15, höchstens 20 nur mit Ausbildungshelfer. Lauf: node --test tests/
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
      if (!/Ausbildungshelfer/i.test(umfeld) && !/Gewerbe|Lehrkräfte|Lehrgänge der Lehrkräfte/i.test(umfeld)) falsch.push(`${f}: …${umfeld}…`);
    }
  }
  assert.deepEqual(falsch, []);
});
test('Kursseite Erste-Hilfe-Ausbildung nennt 10 bis 15 und Ausbildungshelfer', () => {
  assert.match(text('kurse/erste-hilfe-ausbildung/index.html'), /10 bis 15 Personen teil, mit Ausbildungshelfer höchstens 20/);
});
test('Betriebssanitäter-Kursseiten nennen höchstens 15 Teilnehmende (DGUV 304-002, Jurist Nr. 398)', () => {
  for (const p of ['grundkurs', 'aufbau', 'fortbildung']) {
    const t = text(`kurse/betriebssanitaeter-${p}/index.html`);
    assert.match(t, /Gruppe höchstens 15 Teilnehmende/, p);
    assert.doesNotMatch(t, /höchstens 15 Teilnehmende[^.]{0,40}Ausbildungshelfer/, p);
  }
});
