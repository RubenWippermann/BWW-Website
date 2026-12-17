import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs'; import path from 'node:path';
// Regel Ruben 17.12.: auf der Website nur Illustrationen, echte Menschen/Fotos nur im Shop.
const root = process.env.ROOT ?? new URL('..', import.meta.url).pathname;
const seiten = []; (function lauf(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) {
  if (e.name.startsWith('.') || e.name==='media' || e.name==='node_modules') continue;
  const p = path.join(d,e.name); if (e.isDirectory()) lauf(p); else if (e.name.endsWith('.html')) seiten.push(p); } })(root);
test('keine Fotos (m1612, B-BWW, S2-BWW, hero-loop) auf BWW-Seiten', () => {
  const treffer = seiten.filter(p => !p.includes(`${path.sep}shop${path.sep}`) && /m1612|B-BWW-|S2-BWW-|hero-loop/.test(fs.readFileSync(p,'utf8')));
  assert.deepStrictEqual(treffer.map(p=>path.relative(root,p)), []);
});
test('Startseite: Illustrations-Hero hero-uebungsraum mit illustriertem Film', () => {
  const h = fs.readFileSync(`${root}/index.html`,'utf8');
  assert.match(h, /<img class="bww-ill hero-illu" data-film="\/media\/video-uebungsraum\.mp4" src="\/media\/illustrations\/bww\/hero-uebungsraum-1024\.webp"/);
  assert.match(h, /rel="preload" as="image" href="\/media\/illustrations\/bww\/hero-uebungsraum-1024\.webp"/);
});
