// Layout 20.12.: Datenschutzhinweis wird Teil der Buchungsleiste (eine Leiste), unten Platz frei; Film mit autoplay muted loop playsinline, ohne poster.
import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs'; import vm from 'node:vm';
const SITE = fs.readFileSync(new URL('../assets/site.js', import.meta.url), 'utf8');
const FILM = fs.readFileSync(new URL('../assets/film.js', import.meta.url), 'utf8');
const a = SITE.indexOf('/* Dezenter Datenschutz-Hinweis'); const e = SITE.indexOf('})();', a) + 5;
const HINWEIS = SITE.slice(a, e);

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
function lauf(mitLeiste) {
  const body = el('body'); const sb = mitLeiste ? el('aside') : null; if (sb) sb.top = 747;
  const ctx = { localStorage: { getItem: () => null, setItem() {} }, innerHeight: 812, setTimeout: () => 0, clearTimeout() {},
    addEventListener() {}, requestIdleCallback: (f) => f(),
    document: { readyState: 'complete', body, activeElement: null, createElement: el, querySelector: (q) => (q === '.sticky-book' ? sb : null) } };
  ctx.window = ctx; vm.runInNewContext(HINWEIS, ctx);
  return { body, sb };
}
test('mit Buchungsleiste: Hinweis sitzt in der Leiste, nicht als eigene fixe Leiste', () => {
  const { body, sb } = lauf(true);
  assert.equal(body.children.length, 0, 'kein zweites fixes Element im body');
  assert.equal(sb.children[0].attrs['aria-label'], 'Datenschutzhinweis');
  assert.ok(sb.cls.has('mit-hinweis'));
  assert.equal(body.style.paddingBottom, '65px', 'unten Platz in Höhe der Leiste');
});
test('ohne Buchungsleiste: Hinweis wie bisher im body', () => {
  const { body } = lauf(false); assert.equal(body.children.length, 1);
});
test('CSS: Hinweis in der Leiste ist statisch, Knöpfe ruhen solange', () => {
  const css = fs.readFileSync(new URL('../assets/site.css', import.meta.url), 'utf8');
  assert.match(css, /\.sticky-book>\.privacy-note\{position:static!important/);
  assert.match(css, /\.sticky-book\.mit-hinweis>a\{display:none!important\}/);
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
