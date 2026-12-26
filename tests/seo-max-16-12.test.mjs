// SEO/GEO/AEO 16.12.: Meta-Description 120–155, BreadcrumbList, Antwortabsatz + Faktentabelle auf Kursseiten. Lauf: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const R = new URL('..', import.meta.url).pathname;
const sm = readFileSync(join(R, 'sitemap.xml'), 'utf8');
const seiten = [...sm.matchAll(/<loc>https:\/\/www\.multiplikatorenstelle\.de(\/[^<]*)<\/loc>/g)].map((m) => m[1])
  .filter((r) => r.endsWith('/') && existsSync(join(R, r, 'index.html')));
const lies = (r) => readFileSync(join(R, r, 'index.html'), 'utf8');
const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
test('jede Sitemap-Seite hat eine Description mit 120–155 Zeichen', () => {
  const falsch = seiten.filter((r) => { const m = lies(r).match(/<meta name="description" content="([^"]*)"/); const n = m ? unescape(m[1]).length : 0; return n < 120 || n > 155; });
  assert.deepEqual(falsch, []);
});
test('jede Unterseite der Sitemap hat eine BreadcrumbList', () => {
  assert.deepEqual(seiten.filter((r) => r !== '/' && !lies(r).includes('BreadcrumbList')), []);
});
test('jede Kursseite hat oben einen Antwortabsatz (40–60 Wörter) und eine Faktentabelle', () => {
  const kurse = seiten.filter((r) => r.startsWith('/kurse/') && r !== '/kurse/');
  assert.ok(kurse.length >= 20);
  for (const r of kurse) {
    const h = lies(r).replace(/<svg.*?<\/svg>/gs, '').replace(/&nbsp;/g, ' ').replace(/<span class="fest">([^<]*)<\/span>/g, '$1');
    const m = h.match(/<p class="aeo-antwort">([^<]*)<\/p>/);
    assert.ok(m, `${r}: Antwortabsatz fehlt`);
    const w = unescape(m[1]).trim().split(/\s+/).length;
    assert.ok(w >= 40 && w <= 60, `${r}: ${w} Wörter`);
    assert.ok(h.indexOf('aeo-antwort') < h.indexOf('</h1>') + 4000, `${r}: Antwort nicht oben`);
    assert.match(h, /<table class="aeo-fakten">/);
  }
});
