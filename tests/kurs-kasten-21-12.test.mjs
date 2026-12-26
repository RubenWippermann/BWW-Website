import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const TEXT = 'Du willst das Wissen aus diesem Artikel in einem anerkannten Kurs üben? Die BWW UG zeigt dir die offenen Termine und Inhouse-Angebote.';
const artikel = readdirSync(root + 'wissen').filter(d => existsSync(`${root}wissen/${d}/index.html`));

test('jeder Wissensartikel hat genau einen Kurs-Kasten mit festgelegtem Wortlaut', () => {
  assert.ok(artikel.length > 200);
  for (const d of artikel) {
    const s = readFileSync(`${root}wissen/${d}/index.html`, 'utf8');
    assert.equal(s.split('class="kurs-kasten"').length - 1, 1, d);
    const k = s.slice(s.indexOf('<aside class="kurs-kasten"'), s.indexOf('</aside>', s.indexOf('class="kurs-kasten"')));
    assert.ok(k.includes(TEXT), d);
    assert.ok(k.includes('href="https://www.multiplikatorenstelle.de/kurse/#live-termine">Termine ansehen</a>'), d);
    assert.ok(k.includes('href="tel:+4955277487518">05527 7487518</a>'), d);
    assert.ok(!k.includes('7488495') && !/personal-paramedic|erstehilfekurse\.online/.test(k), d);
    assert.ok(s.indexOf('class="kurs-kasten"') < s.indexOf('</main>'), d);
  }
});

test('Kasten-CSS: nur Tokens, Knopf und Telefon mind. 44 px', () => {
  const css = readFileSync(root + 'assets/seiten.css', 'utf8');
  const regeln = css.match(/\.kurs-kasten[^{]*\{[^}]*\}/g) || [];
  assert.ok(regeln.length >= 4);
  const alle = regeln.join('');
  assert.ok(!/#[0-9a-f]{3,6}|rgb|oklch/i.test(alle));
  assert.match(alle, /\.kurs-kasten \.btn\{[^}]*min-height:44px/);
  assert.match(alle, /\.kurs-kasten \.kk-tel a\{[^}]*min-height:44px/);
});

test('Artikel binden seiten.css mit aktuellem Hash ein', async () => {
  const { createHash } = await import('node:crypto');
  const h = createHash('sha1').update(readFileSync(root + 'assets/seiten.css')).digest('hex').slice(0, 8);
  for (const d of artikel) {
    const s = readFileSync(`${root}wissen/${d}/index.html`, 'utf8');
    assert.ok(s.includes(`/assets/seiten.css?v=${h}"`), d);
  }
});
