import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
// Zwei neue Wissensartikel 22.12. (Suchanfragen ohne passende Seite, Zielgruppe Betriebe/Ausbilder/Lehrkräfte)
const root = process.env.ROOT ?? new URL('..', import.meta.url).pathname;
const slugs = ['ersthelfer-und-brandschutzhelfer', 'erste-hilfe-material-kostenlos'];
const lies = p => readFileSync(`${root}/${p}`, 'utf8').replace(/&shy;|<span class="fest">(.*?)<\/span>/g, '$1').replace(/&nbsp;/g, ' ');
for (const s of slugs) {
  test(`${s}: Seite mit FAQ, JSON-LD, Kurs-Kasten, BWW-Telefon, Illustration`, () => {
    assert.ok(existsSync(`${root}/wissen/${s}/index.html`));
    const h = lies(`wissen/${s}/index.html`);
    const ld = [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    const typen = ld.map(x => x['@type']);
    for (const t of ['Article', 'FAQPage', 'BreadcrumbList']) assert.ok(typen.includes(t), t);
    const faq = ld.find(x => x['@type'] === 'FAQPage');
    assert.ok(faq.mainEntity.length >= 4);
    for (const q of faq.mainEntity) assert.ok(h.includes(`<h3>${q.name}</h3>`), q.name);
    assert.match(h, new RegExp(`<link rel="canonical" href="https://www.multiplikatorenstelle.de/wissen/${s}/">`));
    assert.match(h, /<aside class="kurs-kasten"[\s\S]*tel:\+4955277487518[\s\S]*05527 7487518/);
    assert.doesNotMatch(h, /7488495|personal-paramedic\.de|erstehilfe-duderstadt|erstehilfekurse\.online/);
    assert.match(h, /<img [^>]*class="bww-ill" src="\/media\/illustrations\/bww\/(?:frei\/)?[a-z0-9-]+\.webp"/);
    const img = h.match(/src="(\/media\/illustrations\/bww\/(?:frei\/)?[a-z0-9-]+\.webp)"/)[1];
    assert.ok(existsSync(`${root}${img}`), img);
    assert.doesNotMatch(h, /\b(beste[nrs]?|führende[nr]?|Nr\. ?1)\b/i);
    const t = h.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(t.length <= 60, t);
  });
  test(`${s}: in Sitemap, llms.txt und Wissensübersicht`, () => {
    const url = `https://www.multiplikatorenstelle.de/wissen/${s}/`;
    assert.equal(lies('sitemap.xml').split(`<loc>${url}</loc>`).length, 2);
    assert.equal(lies('llms.txt').split(`(${url})`).length, 2);
    assert.equal(lies('wissen/index.html').split(`href="/wissen/${s}/"`).length, 2);
  });
}
test('Kinderreanimation: beide Werte genannt (DGUV 30:2, medizinisch 15:2)', () => {
  const h = lies('wissen/erste-hilfe-material-kostenlos/index.html');
  assert.match(h, /30:2/); assert.match(h, /15:2/);
});
