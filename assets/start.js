/* Startseite: Menü, Termine, Rückmeldung und Notruf-Übung. Fragen und Auswertung der Übung stehen in site.js (notrufPrompts, scoreAnswer).
   Muss vor site.js eingebunden sein: main.__mehr schaltet dort das Einklappen langer Absatzfolgen für diese Seite ab. */
(function () {
  'use strict';
  var d = document, $ = function (i) { return d.getElementById(i); };
  d.querySelector('main').__mehr = 1;

  /* Binde: nach dem Abwickeln die Masken entfernen, damit Druck und Ganzseitenbilder das Band vollständig zeigen */
  var fertig = function () { d.documentElement.classList.remove('wickelt'); };
  setTimeout(fertig, 1600); addEventListener('beforeprint', fertig);

  /* Menü */
  var kopf = d.querySelector('.kopf'), knopf = kopf.querySelector('.menue'), nav = kopf.querySelector('nav');
  function menue(auf) { nav.classList.toggle('auf', auf); knopf.setAttribute('aria-expanded', auf); knopf.textContent = auf ? 'Schließen' : 'Menü'; }
  knopf.onclick = function () { menue(!nav.classList.contains('auf')); };
  nav.onclick = function () { menue(false); };
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('auf')) { menue(false); knopf.focus(); } });
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { kopf.classList.toggle('rollt', !e[0].isIntersecting); }).observe(d.querySelector('h1'));

  /* Termine: Der Terminlauf (tools/gen_event_jsonld.py auf main) schreibt sie täglich ins HTML. Hier kommt der Live-Stand dazu, im selben Aufbau. */
  var API = 'https://software-wippermann.de', MON = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'],
    WOT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
    ZUSATZ = { '901bb0f8779245ad7fd666845d05ad2f': 'berufsbegleitend an Wochenenden', '89ebe143a8e9f8e85453b3401b2f9e8c': 'Kompaktlehrgang in Blockform' };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function tm(s) { return +s.slice(8, 10) + '. ' + MON[+s.slice(5, 7) - 1]; }
  function de(s) { return s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4); }
  function titel(k) { var s = String(k.titel || ''), t = s.split(/\s+[·•]\s+/)[0].trim() || s; return ZUSATZ[k.id] ? t + ' (' + ZUSATZ[k.id] + ')' : t; }
  function preis(k) { return k.preis != null ? Math.trunc(k.preis) + '\u00a0€' : ''; }
  function zeitraum(k) {
    var a = k.datum, b = k.datum_ende || a;
    if (a === b) return tm(a) + ' ' + a.slice(0, 4);
    if (a.slice(0, 7) === b.slice(0, 7)) return +a.slice(8, 10) + '.–' + tm(b) + ' ' + b.slice(0, 4);
    return tm(a) + (a.slice(0, 4) === b.slice(0, 4) ? '' : ' ' + a.slice(0, 4)) + ' – ' + tm(b) + ' ' + b.slice(0, 4);
  }
  function unterzeile(k) {
    var tage = (k.termine || []).map(function (t) { return t && t.datum; }).filter(function (t, i, l) { return t && l.indexOf(t) === i; }).sort();
    var ende = k.datum_ende || k.datum, n = tage.length, teile;
    if (ende === k.datum) teile = [WOT[new Date(k.datum + 'T12:00:00Z').getUTCDay()] + ', ' + de(k.datum)];
    else if (n > 1 && n <= 4 && tage[0].slice(0, 4) === tage[n - 1].slice(0, 4)) teile = [tage.slice(0, -1).map(function (t) { return de(t).slice(0, 6); }).join(', ') + ' und ' + de(tage[n - 1])];
    else teile = [de(k.datum) + ' bis ' + de(ende)];
    if (k.uhrzeit) teile.push(k.uhrzeit + (k.uhrzeit_ende ? '–' + k.uhrzeit_ende : '') + ' Uhr');
    if (k.stadt) teile.push(k.stadt);
    if (Number.isInteger(k.plaetze_frei) && k.plaetze_frei > 0) teile.push(k.plaetze_frei === 1 ? '1 Platz frei' : k.plaetze_frei + ' Plätze frei');
    return teile.join(', ');
  }
  function link(k) { var u = k.buchungs_url; return u.indexOf('quelle=') > -1 ? u : u + (u.indexOf('?') > -1 ? '&' : '?') + 'quelle=multiplikatorenstelle'; }
  function zeile(k) {
    return '<li><b class="dat">' + tm(k.datum) + '</b><div class="was"><h3>' + esc(titel(k)) + '</h3><p>' + esc(unterzeile(k)) + '</p></div><b class="preis">' + preis(k) +
      '</b><a class="kn2 klein" href="' + esc(link(k)) + '" aria-label="Platz buchen: ' + esc(titel(k)) + ', ' + tm(k.datum) + '">Platz buchen</a></li>';
  }
  function weg(frei, arten) {
    var k = frei.filter(function (x) { return arten.indexOf(x.kursart) > -1 && x.preis != null; })[0];
    return k ? '<b>' + preis(k) + ' je Person</b><br>' + zeitraum(k) : 'Termine auf Anfrage';
  }
  function freie(kurse) {
    return kurse.filter(function (k) { return k.buchungs_url && k.datum && !k.ausgebucht && (!k.eventStatus || k.eventStatus === 'scheduled'); })
      .sort(function (a, b) { var x = a.datum + (a.uhrzeit || ''), y = b.datum + (b.uhrzeit || ''); return x < y ? -1 : x > y ? 1 : 0; });
  }
  /* Kennung einer Anzeige (?quelle=ads-…) und utm-Angaben nur weiterreichen, wie auf den Unterseiten */
  var kennung = (/[?&]quelle=(ads-[wdpb])(?:&|$)/.exec(location.search) || [])[1];
  function herkunft(box) {
    [].forEach.call(box.querySelectorAll('a[href*="software-wippermann.de/buchen"]'), function (a) {
      var u = a.getAttribute('href');
      if (kennung && u.indexOf('kennung=') < 0) u += (u.indexOf('?') > -1 ? '&' : '?') + 'kennung=' + kennung;
      a.setAttribute('href', window.bwwHerkunft ? window.bwwHerkunft(u) : u);
    });
  }
  function ohneMarker(el) { return el.innerHTML.replace(/<!--.*?-->/g, ''); }
  function setze(el, stand, neu) {
    var t = d.createElement(el.tagName); t.innerHTML = neu;
    if (t.innerHTML === stand) return;
    el.innerHTML = neu; herkunft(el);
  }
  var liste = $('start-termine'), stufen = [].slice.call(d.querySelectorAll('[data-weg]')), stand = ohneMarker(liste), stufenStand = stufen.map(ohneMarker);
  herkunft(liste);
  function heute() { var t = new Date(); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  function hole(pfad) { return fetch(API + pfad).then(function (r) { if (!r.ok) throw 0; return r.json(); }); }
  hole('/api/kurse?org=bww&ab_datum=' + heute()).then(function (a) {
    if (!a.kurse) return;
    var f = freie(a.kurse);
    setze(liste, stand, f.slice(0, 4).map(zeile).join('') || '<li class="leer">Gerade steht kein freier Termin fest. <a href="/inhouse-kurse/#anfrage">Frag einen Wunschtermin an.</a></li>');
    stufen.forEach(function (el, i) { setze(el, stufenStand[i], weg(f, el.getAttribute('data-weg').split(','))); });
  }).catch(function () { /* Stand des Terminlaufs bleibt stehen */ });

  /* Rückmeldung: Nimmt das Büro die Freigabe zurück, verschwindet sie sofort und nicht erst mit dem nächsten Terminlauf */
  var stimme = d.querySelector('figure.stimmen');
  if (stimme) hole('/api/bewertungen?org=bww').then(function (a) {
    var glatt = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); }, text = stimme.querySelector('blockquote').textContent.slice(1, -1);
    if (Array.isArray(a.bewertungen) && !a.bewertungen.some(function (b) { return glatt(b.text) === text; })) stimme.remove();
  }).catch(function () {});

  /* Notruf-Übung */
  d.addEventListener('DOMContentLoaded', function () {
    var NAMEN = ['Wo', 'Was', 'Wie viele', 'Verletzung', 'Warten'], modus = 'adult', schritt = 0, erg = [], versuch = 0, ein = $('ein'), form = $('antw'), knoepfe = [].slice.call(d.querySelectorAll('.modus button'));
    function zeig(nach) {
      var q = notrufPrompts[modus][schritt], gut = erg.filter(Boolean).length;
      [].forEach.call($('w5').children, function (l, i) {
        l.className = i === schritt ? 'dran' : erg[i] === false ? 'offen' : ''; l.textContent = NAMEN[i];
        if (i in erg) { var s = d.createElement('small'); s.textContent = erg[i] ? 'klar genannt' : 'noch unklar'; l.appendChild(s); }
        if (i === schritt) l.setAttribute('aria-current', 'step'); else l.removeAttribute('aria-current');
      });
      $('stand').textContent = q ? 'Frage ' + (schritt + 1) + ' von 5: ' + q[1] : 'Fertig, ' + gut + ' von 5 Punkten klar genannt';
      $('frage').textContent = q ? q[1] : gut === 5 ? 'Du hast alle fünf Punkte klar genannt.' : 'Du hast ' + gut + ' von 5 Punkten klar genannt.';
      $('tipp').textContent = !q ? 'Starte gern eine neue Runde.' : nach ? (modus === 'child' ? 'Das ist okay. ' : 'Ich frage noch einmal genauer: ') + q[2] : q[2];
      form.querySelector('label').hidden = ein.hidden = !q; form.querySelector('button').textContent = q ? 'Antwort senden' : 'Neue Runde starten';
    }
    function neu(m) { modus = m; schritt = versuch = 0; erg = []; $('log').textContent = ''; knoepfe.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-m') === m); }); zeig(); }
    knoepfe.forEach(function (b) { b.onclick = function () { neu(b.getAttribute('data-m')); }; });
    form.onsubmit = function (e) {
      e.preventDefault();
      if (schritt > 4) { neu(modus); ein.focus(); return; }
      var x = ein.value.trim(); if (!x) { ein.focus(); return; }
      var ok = scoreAnswer(notrufPrompts[modus][schritt][0], x), l = d.createElement('li');
      l.textContent = NAMEN[schritt] + ': ' + x; $('log').appendChild(l); ein.value = '';
      if (!ok && ++versuch < 2) { zeig(true); return; }
      erg[schritt] = ok; schritt++; versuch = 0; zeig();
    };
  });
})();
