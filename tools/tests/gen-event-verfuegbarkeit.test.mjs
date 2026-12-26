// T-1460: Termine aus dem Live-Feed -> sichtbare Liste (Startseite) + Event-Schema mit availability, freie Plaetze nur mit Zahl.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const GEN = process.env.GEN || new URL('../gen_event_jsonld.py', import.meta.url).pathname;
const morgen = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const k = (id, extra = {}) => ({ id, eventStatus: 'scheduled', kursart: 'EHA', titel: 'Betriebliche Erste Hilfe Ausbildung', datum: morgen, datum_ende: morgen,
  uhrzeit: '09:00', uhrzeit_ende: '16:30', stadt: 'Leinefelde-Worbis', adresse: 'Nordhäuser Straße 38, 37339 Leinefelde-Worbis', ausgebucht: false,
  plaetze_frei: null, plaetze_gesamt: 20, preis: 30, buchungs_url: `https://software-wippermann.de/buchen/?termin=${id}&org=bww`, ...extra });
function lauf(kurse) {
  const d = mkdtempSync(join(tmpdir(), 'gen-')); mkdirSync(d + '/site', { recursive: true });
  writeFileSync(d + '/feed.json', JSON.stringify({ veranstalter: null, kurse }));
  writeFileSync(d + '/site/index.html', '<html><head><!-- generated_at: 2020-01-01T00:00:00+01:00 --></head><body><div id="live-termine" class="termine-list" data-limit="4">Termine auf Anfrage. </div></body></html>');
  const out = execFileSync('python3', [GEN, 'site/index.html'], { cwd: d, env: { ...process.env, BWW_FEED: 'file://' + d + '/feed.json', BWW_PRERENDER: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  const ld = [...out.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
  const ev = ld.flatMap((x) => x['@graph'] || [x]).filter((x) => /Event/.test(x['@type']));
  return { out, ev };
}
test('Event-Offer traegt availability aus ausgebucht, Liste zeigt Knopf', () => {
  const { out, ev } = lauf([k('a1'), k('a2', { ausgebucht: true })]);
  const av = Object.fromEntries(ev.map((e) => [e.offers.url.match(/termin=(\w+)/)[1], e.offers.availability]));
  assert.equal(av.a1, 'https://schema.org/InStock');
  assert.equal(av.a2, 'https://schema.org/SoldOut');
  assert.match(out, /class="termin-cta">Platz buchen/);
});
test('freie Plaetze erscheinen nur, wenn der Feed eine Zahl liefert', () => {
  assert.doesNotMatch(lauf([k('b1')]).out, /Plätze? frei/);
  assert.match(lauf([k('b2', { plaetze_frei: 7 })]).out, /7 Plätze frei/);
  assert.match(lauf([k('b3', { plaetze_frei: 1 })]).out, /1 Platz frei/);
});
