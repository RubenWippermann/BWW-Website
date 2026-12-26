/* Unterseiten: Menü, Linie unter dem Kopf, Klappen und Schnellzugriff. Gestaltung: seiten.css */
(function () {
  'use strict';
  var d = document, w = d.documentElement;
  setTimeout(function () { w.classList.remove('wickelt'); }, 1600);

  var kopf = d.querySelector('.kopf'), knopf = kopf.querySelector('.menue'), nav = kopf.querySelector('nav');
  function menue(auf) { nav.classList.toggle('auf', auf); knopf.setAttribute('aria-expanded', auf); knopf.textContent = auf ? 'Schließen' : 'Menü'; }
  knopf.onclick = function () { menue(!nav.classList.contains('auf')); };
  nav.onclick = function () { menue(false); };
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('auf')) { menue(false); knopf.focus(); } });
  var h1 = d.querySelector('h1');
  if (window.IntersectionObserver && h1) new IntersectionObserver(function (e) { kopf.classList.toggle('rollt', !e[0].isIntersecting); }).observe(h1);

  /* „Mehr Infos": öffnet sich, wenn ein Sprungziel darin liegt, und vor dem Drucken */
  function auf() {
    var z = location.hash.length > 1 && d.getElementById(decodeURIComponent(location.hash.slice(1))), k = z && z.closest('details');
    if (k && !k.open) { k.open = true; z.scrollIntoView(); }
  }
  auf(); addEventListener('hashchange', auf);
  addEventListener('beforeprint', function () { d.querySelectorAll('details').forEach(function (k) { k.open = true; }); });

  /* Schnellzugriff weicht, solange Terminliste oder Formular im Bild sind: dort stehen dieselben Wege */
  var leiste = d.querySelector('.sticky-book'), ziele = d.querySelectorAll('#live-termine, main form'), im = new Set();
  if (leiste && ziele.length && window.IntersectionObserver) {
    var io = new IntersectionObserver(function (e) { e.forEach(function (x) { im[x.isIntersecting ? 'add' : 'delete'](x.target); }); leiste.classList.toggle('weg', im.size > 0); });
    ziele.forEach(function (z) { io.observe(z); });
  }
})();
