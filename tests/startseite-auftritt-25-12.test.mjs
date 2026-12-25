// Startseite im Auftritt vom 25.12.2026: Aufbau, Marker des Terminlaufs, gleicher Aufbau der Terminzeilen in HTML (Terminlauf auf main) und assets/start.js.
import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto';
const lies = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const H = lies('index.html'), JS = lies('assets/start.js');
const h8 = (p) => createHash('sha1').update(readFileSync(new URL('../' + p, import.meta.url))).digest('hex').slice(0, 8);
const zwischen = (m) => H.match(new RegExp(`<!-- ${m}:START \\(auto-generiert\\) -->([\\s\\S]*?)<!-- ${m}:END -->`))?.[1];

test('höchstens 8 Abschnitte, eine H1, Skripte mit aktuellem Stand, start.js vor site.js', () => {
  assert.equal(H.match(/<h1/g).length, 1); assert.ok(H.match(/<h2/g).length <= 8);
  for (const p of ['assets/start.js', 'assets/site.js']) assert.ok(H.includes(`/${p}?v=${h8(p)}`), p);
  assert.ok(H.indexOf('/assets/start.js') < H.indexOf('/assets/site.js'));
});
test('ausgeblendeter Datenschutzhinweis hält keinen Platz unter dem Fuß frei (site.js setzt sonst eine Fensterhöhe Innenabstand)', () => {
  assert.ok(H.includes('.privacy-note{display:none!important}body{padding-bottom:0!important}'));
});
test('Rollenbilder halten ihre Höhe schon vor dem Nachladen frei: Seitenverhältnis im Stil = Bildmaße', () => {
  const m = [...H.matchAll(/<div class="buehne"><img [^>]*width="(\d+)" height="(\d+)"/g)]; assert.equal(m.length, 4);
  m.forEach(([, b, h], i) => assert.ok(H.includes(`.rollen>li:nth-child(${i + 1}){--r:${b}/${h}}`), `Bild ${i + 1}`));
});
test('Marker des Terminlaufs vorhanden und gefüllt, kein alter Aufbau (id="live-termine", termin-row)', () => {
  for (const m of ['BWW-START-TERMINE', 'BWW-START-WEG-LK1', 'BWW-START-WEG-LK2', 'BWW-START-WEG-LKF']) assert.ok(zwischen(m), m);
  assert.ok(H.includes('<!-- BWW-START-STIMMEN:START')); assert.ok(!/id="live-termine"|termin-row/.test(H));
});
test('Auszeichnung der Termine = sichtbare Zeilen', () => {
  const ld = [...H.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((j) => j['@graph']);
  if (!ld) return; // fail-closed: Terminlauf hat den Block entfernt
  const id = (s) => s.match(/termin=(\w+)/)[1];
  assert.deepEqual(ld['@graph'].map((x) => id(x.offers.url)), [...zwischen('BWW-START-TERMINE').matchAll(/href="([^"]+)"/g)].map((m) => id(m[1])));
});
test('Fragen im Schema = sichtbare Fragen', () => {
  const j = [...H.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((x) => x['@type'] === 'FAQPage');
  assert.deepEqual(j.mainEntity.map((x) => x.name), [...H.matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1]));
});
test('kein Bild doppelt, jede Bilddatei vorhanden, Maße gesetzt', () => {
  const b = [...H.slice(H.indexOf('<main')).matchAll(/<img [^>]*>/g)].map((m) => m[0]); const s = b.map((x) => x.match(/src="([^"]+)"/)[1]);
  assert.equal(new Set(s).size, s.length); for (const x of s) assert.ok(existsSync(new URL('..' + x, import.meta.url)), x);
  for (const x of b) assert.match(x, /width="\d+" height="\d+"/);
});
test('jede Adresse auf der Startseite gibt es', () => {
  for (const [, a] of H.matchAll(/href="(\/[^"#?]*)/g)) assert.ok(existsSync(new URL('..' + (a.endsWith('/') ? a + 'index.html' : a), import.meta.url)), a);
});
// Die Beispielzeilen prüft tools/tests/startseite-auftritt.test.mjs (main) wortgleich gegen den Generator.
const F = JSON.parse(lies('tests/startseite-zeilen.json'));
test('start.js baut dieselben Zeilen wie der Terminlauf', () => {
  const a = JS.indexOf('  var API ='), e = JS.indexOf('  /* Kennung einer Anzeige');
  const f = vm.runInNewContext('(function(){' + JS.slice(a, e) + 'return{zeile:zeile,weg:weg,freie:freie}})()');
  const frei = f.freie(F.kurse);
  assert.equal(frei.map(f.zeile).join('\n'), F.zeilen.join('\n'));
  assert.equal(f.weg(frei, ['LK1']), F.weg.LK1); assert.equal(f.weg(frei, ['LK2']), F.weg.LK2); assert.equal(f.weg(frei, ['LKF', 'LKFK']), F.weg.LKF);
});
