// Startseite im Auftritt vom 25.12.2026: Der Terminlauf füllt nur die BWW-START-Marker, die Auszeichnung zeigt dieselben Termine, der alte Aufbau kommt nicht zurück.
// startseite-zeilen.json liegt wortgleich auf gh-pages unter tests/ und prüft dort assets/start.js.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const GEN = new URL('../gen_event_jsonld.py', import.meta.url).pathname, T = '(auto-generiert)';
const F = JSON.parse(readFileSync(new URL('./startseite-zeilen.json', import.meta.url), 'utf8'));
const m = (n, i = 'alt') => `<!-- ${n}:START ${T} -->${i}<!-- ${n}:END -->`;
const SEITE = `<html><head></head><body><h1>Neu</h1><ul id="start-termine">${m('BWW-START-TERMINE')}</ul>${['LK1', 'LK2', 'LKF'].map((s) => m('BWW-START-WEG-' + s)).join('')}${m('BWW-START-STIMMEN')}</body></html>`;
function lauf(kurse, { seite = SEITE, stimmen, feed = true } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'start-')); mkdirSync(d + '/site'); writeFileSync(d + '/site/index.html', seite);
  if (feed) writeFileSync(d + '/feed.json', JSON.stringify({ kurse })); if (stimmen) writeFileSync(d + '/b.json', JSON.stringify({ bewertungen: stimmen }));
  const r = spawnSync('python3', ['-B', GEN, 'site/index.html', '--write', '--max', '4'], { cwd: d, env: { ...process.env, BWW_PRERENDER: '1', BWW_FEED: `file://${d}/feed.json`, BWW_FEED_STIMMEN: `file://${d}/b.json` } });
  return { status: r.status, out: readFileSync(d + '/site/index.html', 'utf8') };
}
const teil = (h, n) => h.split(`<!-- ${n}:START ${T} -->`)[1].split(`<!-- ${n}:END -->`)[0];
// Termine in die Zukunft schieben, damit der Test nicht altert: nur das Jahr zählt hoch
const plus = Math.max(0, new Date().getFullYear() + 1 - 2027);
const K = F.kurse.map((k) => JSON.parse(JSON.stringify(k).replace(/\b20(2[78])-/g, (_, j) => `20${+j + plus}-`)));

test('Zeilen und Stufen wortgleich zur gemeinsamen Vorlage', () => {
  const py = `import sys,json;sys.path.insert(0,${JSON.stringify(join(GEN, '..'))});import gen_event_jsonld as g;F=json.load(open(${JSON.stringify(new URL('./startseite-zeilen.json', import.meta.url).pathname)}));f=g.freie_termine(F['kurse']);assert g.start_zeilen(f,99)==''.join(F['zeilen']);assert {s:g.start_weg(f,a) for s,a in g.START_WEG.items()}==F['weg'];print('ok')`;
  assert.equal(execFileSync('python3', ['-B', '-c', py]).toString().trim(), 'ok');
});
test('vier freie Termine, Auszeichnung dieselben, kein alter Aufbau', () => {
  const { out } = lauf(K); const ids = [...teil(out, 'BWW-START-TERMINE').matchAll(/termin=(\w+)/g)].map((x) => x[1]);
  assert.equal(ids.length, 4); assert.ok(!ids.includes('voll') && !ids.includes('weg'));
  const ld = JSON.parse(out.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(ld['@graph'].map((e) => e.offers.url.match(/termin=(\w+)/)[1]), ids); assert.ok(!/termin-row|live-termine|BWW-FEED-LISTE/.test(out));
});
test('Rückmeldung wortgleich und maskiert; Abruf fehlgeschlagen: letzter Stand bleibt; keine passende: leer', () => {
  const text = 'Es war ein wirklich <b>beeindruckender</b> Lehrgang.\nHerzlichen Dank dafür & weiter so.';
  assert.match(teil(lauf(K, { stimmen: [{ name: 'A', text: 'kurz' }, { name: 'Dana', text }] }).out, 'BWW-START-STIMMEN'), /„Es war ein wirklich &lt;b&gt;beeindruckender&lt;\/b&gt; Lehrgang\. Herzlichen Dank dafür &amp; weiter so\.“<\/blockquote><figcaption>Dana,/);
  assert.equal(teil(lauf(K).out, 'BWW-START-STIMMEN'), 'alt'); assert.equal(teil(lauf(K, { stimmen: [{ text: 'kurz' }] }).out, 'BWW-START-STIMMEN'), '');
});
test('Feed tot: frischer Stand bleibt, Stand ab 2 Tagen wird geleert statt veraltet gezeigt', () => {
  const mit = (ga) => SEITE.replace('</body>', `<!-- BWW-FEED-EVENTS:START (auto-generiert, nicht von Hand editieren) -->\n<!-- generated_at: ${ga} -->\nx\n<!-- BWW-FEED-EVENTS:END --></body>`);
  const frisch = lauf([], { feed: false, seite: mit(new Date().toISOString().slice(0, 19) + '+00:00') }); assert.equal(frisch.status, 3); assert.equal(teil(frisch.out, 'BWW-START-TERMINE'), 'alt');
  const alt = lauf([], { feed: false, seite: mit('2026-01-01T00:00:00+01:00') }); assert.equal(alt.status, 0);
  assert.match(teil(alt.out, 'BWW-START-TERMINE'), /gerade nicht laden.*05527 7487518/); assert.ok(!alt.out.includes('BWW-FEED-EVENTS'));
});
