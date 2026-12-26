import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const lies = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/&shy;|<span class="fest">(.*?)<\/span>/g, '$1').replace(/&nbsp;/g, ' ');
test('Zuzahlung Krankentransport: Höhe und Quelle § 60/61 SGB V', () => {
  const s = lies('wissen/kosten-rettungsdienst-krankenwagen/index.html');
  const notfall = s.split('<h2>Der medizinische Notfall</h2>')[1].split('<h2>')[0];
  // § 61 Satz 3 SGB V: Notfallversorgung/Notfalltransport (§ 30 Abs. 2 Nr. 2/3) jeweils 15 Euro
  assert.match(notfall, /15 € je Notfalltransport bzw\. notfallmedizinischer Versorgung/);
  assert.match(notfall, /§ 30 Abs\. 2 Nr\. 2 und 3/);
  // § 60 Abs. 7 i.V.m. § 61 Satz 1: planbare Krankenfahrten/-transporte
  assert.match(notfall, /planbare[^.]*10 % der Kosten, mindestens 5 € und höchstens 10 €[^.]*nie mehr als die Kosten/);
  assert.match(notfall, /Belastungsgrenze/);
  assert.doesNotMatch(notfall, /Notfall[^.]*5–10 €/);
  assert.match(s, /href="https:\/\/www\.gesetze-im-internet\.de\/sgb_5\/__60\.html"/);
  assert.match(s, /href="https:\/\/www\.gesetze-im-internet\.de\/sgb_5\/__61\.html"/);
});
test('9 gewerbliche BGen mit Quelle DGUV-Mitgliederliste', () => {
  const s = lies('wissen/zustaendige-berufsgenossenschaft-finden/index.html');
  assert.match(s, /9 gewerbliche Berufsgenossenschaften<\/strong>[^<]*\(Quelle: <a href="https:\/\/www\.dguv\.de\/de\/wir-ueber-uns\/mitglieder\/index\.jsp"/);
});
