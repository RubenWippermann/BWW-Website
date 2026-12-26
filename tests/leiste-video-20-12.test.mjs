// Datenschutzhinweis steht seit 26.12. im Seitenfluss; Film mit autoplay muted loop playsinline, ohne poster.
import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs'; import vm from 'node:vm';
const SITE = fs.readFileSync(new URL('../assets/site.js', import.meta.url), 'utf8');
const FILM = fs.readFileSync(new URL('../assets/film.js', import.meta.url), 'utf8');
function el(tag) {
  const n = { tag, children: [], attrs: {}, style: {}, parentNode: null, cls: new Set(),
    classList: { add(c) { n.cls.add(c); }, remove(c) { n.cls.delete(c); }, toggle() {} },
    setAttribute(k, v) { n.attrs[k] = v; }, getAttribute(k) { return n.attrs[k]; }, addEventListener() {},
    querySelector() { return { addEventListener() {} }; }, contains() { return false; },
    insertBefore(c) { c.parentNode = n; n.children.unshift(c); }, appendChild(c) { c.parentNode = n; n.children.push(c); },
    remove() { if (n.parentNode) n.parentNode.children = n.parentNode.children.filter((x) => x !== n); n.parentNode = null; },
    getBoundingClientRect() { return { top: n.top ?? 800 }; } };
  return n;
}
test('Datenschutzhinweis steht als Zeile vor dem Fuß, keine schwebende Leiste (Auftritt 26.12.)', () => {
  assert.ok(!SITE.includes('privacy-note'));
  assert.match(fs.readFileSync(new URL('../kurse/index.html', import.meta.url), 'utf8'), /<\/main><p class="mass hinweis">[^\n]*Datenschutz/);
});
test('Film: autoplay muted loop playsinline als Attribute, kein poster', () => {
  let video = null; const mk = (t) => { const n = el(t); if (t === 'video') { video = n; n.play = () => Promise.resolve(); n.pause = () => {}; } return n; };
  const img = { parentNode: { insertBefore() {} }, getAttribute: () => '/media/video-uebungsraum.mp4' };
  let beo; const ctx = { document: { querySelectorAll: () => [img], createElement: mk }, matchMedia: () => ({ matches: false }), navigator: {},
    IntersectionObserver: class { constructor(f) { beo = f; } observe() {} } };
  ctx.window = ctx; vm.runInNewContext(FILM, ctx); beo([{ isIntersecting: true }]);
  for (const k of ['autoplay', 'muted', 'loop', 'playsinline']) assert.ok(k in video.attrs, k);
  assert.ok(!('poster' in video.attrs)); assert.ok(!/poster/.test(FILM));
});
