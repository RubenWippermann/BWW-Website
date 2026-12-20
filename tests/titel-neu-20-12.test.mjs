// T-1703/Zahlen 20.12.: neue Titel (<= 60) und Beschreibungen (120-155) laut Koordinator/titel-neu-20-12.md. Lauf: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const R = new URL('..', import.meta.url).pathname;
const un = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const SOLL = {
  'index.html': 'BWW Bildungswerk: Erste Hilfe & Brandschutz inhouse',
  'wissen/zustaendige-berufsgenossenschaft-finden/index.html': 'Welche BG ist zuständig? Nach Branche, nicht Bundesland',
  'wissen/kosten-rettungsdienst-krankenwagen/index.html': 'Wer zahlt den Krankenwagen? Meist die Krankenkasse',
  'wissen/rettungskette/index.html': 'Rettungskette: 4 oder 5 Glieder? Ablauf erklärt',
  'wissen/erste-hilfe-teilnahmebescheinigung/index.html': 'Erste-Hilfe-Bescheinigung: Pflichtangaben im Überblick',
  'notruf-simulator/index.html': 'Notruf 112 üben: kostenloser Simulator, ohne Anmeldung',
};
for (const [f, titel] of Object.entries(SOLL)) {
  test(`${f}: Titel, og/twitter-Titel gleich, höchstens 60; Beschreibung 120–155 und in og/twitter gleich`, () => {
    const h = readFileSync(join(R, f), 'utf8');
    assert.equal(un(h.match(/<title>([^<]*)<\/title>/)[1]), titel);
    assert.ok(titel.length <= 60);
    for (const re of [/property="og:title" content="([^"]*)"/, /name="twitter:title" content="([^"]*)"/]) assert.equal(un(h.match(re)[1]), titel);
    const d = un(h.match(/name="description" content="([^"]*)"/)[1]);
    assert.ok(d.length >= 120 && d.length <= 155, `${f}: ${d.length}`);
    for (const re of [/property="og:description" content="([^"]*)"/, /name="twitter:description" content="([^"]*)"/]) assert.equal(un(h.match(re)[1]), d);
  });
}
