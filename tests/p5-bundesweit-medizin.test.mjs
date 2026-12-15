// P5 BWW: „bundesweit als Inhouse-Schulung in Betrieben“ (T-1617) und Medizin-Hinweis auf medizinnahen Wissensseiten. Lauf: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const R = new URL('..', import.meta.url).pathname;
const MEDK = /Reanimation|Herzdruckmassage|Defibrillator|AED|stabile Seitenlage|Blutung|Verbrennung|Vergiftung|Schlaganfall|Herzinfarkt|Wundversorgung|Bewusstlos|Atemstillstand|Krampf|Unterzucker|Anaphyla/gi;
const text = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
test('Inhouse-Seite nennt „bundesweit als Inhouse-Schulung in Betrieben“', () => {
  assert.match(readFileSync(join(R, 'inhouse-kurse/index.html'), 'utf8'), /bundesweit als Inhouse-Schulung in Betrieben/);
});
test('medizinnahe Wissensseiten tragen den Medizin-Hinweis', () => {
  let geprueft = 0;
  for (const d of readdirSync(join(R, 'wissen'))) {
    const p = join(R, 'wissen', d, 'index.html');
    if (!statSync(join(R, 'wissen', d)).isDirectory()) continue;
    let h; try { h = readFileSync(p, 'utf8'); } catch { continue; }
    const t = text(h.slice(h.indexOf('<main'), h.indexOf('</main>')));  // nur der Artikel, nicht der Chat-Hinweis
    if ((t.match(MEDK) || []).length < 3) continue;
    geprueft++;
    assert.match(t, /ersetzt keine (ärztliche|medizinische)|ersetzt weder[^.<]{0,80}ärztlichen Rat/, d);
  }
  assert.ok(geprueft > 30, 'zu wenige medizinnahe Seiten gefunden');
});
test('Facebook-Link bleibt draußen, bis die FB-Seite einen Impressum-Link hat', () => {
  for (const f of ['index.html', 'impressum/index.html', 'kurse/index.html']) assert.ok(!/facebook\.com/.test(readFileSync(join(R, f), 'utf8')), f);
});
