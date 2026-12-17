// T-1641: Lehnt der Browser den Start ab, bleibt das Standbild: Video entfernt, kein Knopf, kein erneuter Versuch.
import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs'; import vm from 'node:vm';
const JS = fs.readFileSync(process.env.FILM ?? new URL('../assets/film.js', import.meta.url), 'utf8');
function lauf({ klappt }) {
  const vev = {}; let video = null, beo, knopf = null;
  const el = (t) => { const e = { tag: t, children: [], attrs: {}, classList: { add() {}, toggle() {} }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(ty, f) { if (t === 'video') vev[ty] = f; },
    appendChild(c) { c.parentNode = this; this.children.push(c); if (c.tag === 'button') knopf = c; }, removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; }, insertBefore() {} };
    if (t === 'video') { video = e; e.plays = 0; e.pause = () => {}; e.play = () => { e.plays++; if (klappt) { vev.playing && vev.playing(); return Promise.resolve(); } return Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })); }; }
    return e; };
  const img = { parentNode: { insertBefore() {} }, getAttribute: () => '/media/x.mp4', appendChild() {} };
  const ctx = { document: { querySelectorAll: () => [img], createElement: el }, matchMedia: () => ({ matches: false }), navigator: {}, IntersectionObserver: class { constructor(f) { beo = f; } observe() {} } };
  ctx.window = ctx; vm.runInNewContext(JS, ctx);
  const box = { };
  return { go: () => beo([{ isIntersecting: true }]), get video() { return video; }, get knopf() { return knopf; } };
}
const warte = () => new Promise((r) => setTimeout(r, 10));
test('Start abgelehnt: Video entfernt, kein Knopf, kein zweiter Versuch', async () => {
  const t = lauf({ klappt: false }); t.go(); await warte(); const v = t.video; assert.equal(v.parentNode, null); assert.equal(t.knopf, null); t.go(); await warte(); assert.equal(v.plays, 1);
});
test('Start klappt: Pause-Knopf erst nach playing', async () => {
  const t = lauf({ klappt: true }); t.go(); await warte(); assert.ok(t.knopf); assert.equal(t.video.parentNode !== null, true);
});
