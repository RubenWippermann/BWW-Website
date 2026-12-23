/* BWW – Anbindung Kurs-/Buchungs-API (software-wippermann.de) */
(function () {
  var API = 'https://software-wippermann.de';
  var ORG = 'bww';
  // Anzeigen-Kennung aus der Adresse (?quelle=ads-w|d|p|b), nur Allowlist, nur im Arbeitsspeicher dieser Seite (kein Speicher, keine Weitergabe an andere Seiten)
  var KENNUNG = (function () { var m = /[?&]quelle=(ads-[wdpb])(?:&|$)/.exec(location.search); return m ? m[1] : ''; })();
  function mitZeit(o) { if (window.AbortController) { var c = new AbortController(); setTimeout(function () { c.abort(); }, 30000); o.signal = c.signal; } return o; }   // Zeitgrenze 30 s, danach greift die Fehlermeldung mit Telefonnummer
  function mitKennung(u) { return (KENNUNG && u && u.indexOf('kennung=') === -1) ? u + (u.indexOf('?') > -1 ? '&' : '?') + 'kennung=' + KENNUNG : u; }
  var QUELLE = 'multiplikatorenstelle';   // Herkunft (Schema: Domain ohne Endung) — an jede Buchung/Anfrage anhängen, NIE org ersetzen
  /* Rechts-Guard: BG/UK-Erstattung NUR fuer betriebliche Erste-Hilfe-Aus-/Fortbildung (EHA/EHF/EHB), unabhaengig vom Feed-Flag (§23 Abs.2 SGB VII). Strenger als der Feed. */
  var BG_UK_ALLOW = { EHA: 1, EHF: 1, EHB: 1 };
  function bgUk(k){ return !!(k && k.bg_uk_abrechenbar && BG_UK_ALLOW[k.kursart]); }
  var TEL = '+49 5527 748 7518';
  var MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { var d = new Date(); function p(n){return (n<10?'0':'')+n;} return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function fmtDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
    if (!m) return esc(d);
    return parseInt(m[3], 10) + '. ' + MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1];
  }

  // Datum bzw. Datumsbereich (mehrtägige Kurse: datum_ende aus dem Feed)
  function fmtRange(k) {
    var a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k.datum || '');
    var b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k.datum_ende || '');
    if (!a) return esc(k.datum);
    if (!b || k.datum_ende === k.datum) return fmtDate(k.datum);
    var d1 = parseInt(a[3], 10), m1 = parseInt(a[2], 10), y1 = a[1];
    var d2 = parseInt(b[3], 10), m2 = parseInt(b[2], 10), y2 = b[1];
    if (y1 === y2 && m1 === m2) return d1 + '.–' + d2 + '. ' + MONTHS[m1 - 1] + ' ' + y1;
    if (y1 === y2) return d1 + '. ' + MONTHS[m1 - 1] + ' – ' + d2 + '. ' + MONTHS[m2 - 1] + ' ' + y1;
    return fmtDate(k.datum) + ' – ' + fmtDate(k.datum_ende);
  }

  function fmtBlocks(k) {
    try {
      var arr = (k.termine || []).map(function (x) { return x && x.datum; }).filter(Boolean);
      var uniq = arr.filter(function (d, i) { return arr.indexOf(d) === i; }).sort();
      if (uniq.length < 2) return fmtRange(k);
      var blocks = [[uniq[0]]];
      for (var i = 1; i < uniq.length; i++) {
        var prev = new Date(uniq[i - 1] + 'T00:00:00'), cur = new Date(uniq[i] + 'T00:00:00');
        if (Math.round((cur - prev) / 86400000) === 1) blocks[blocks.length - 1].push(uniq[i]);
        else blocks.push([uniq[i]]);
      }
      if (blocks.length < 2) return fmtRange(k);
      var y = uniq[0].split('-')[0];
      var months = blocks.map(function (b) { return parseInt(b[0].split('-')[1], 10); });
      var sameMonth = months.every(function (m) { return m === months[0]; });
      var parts = blocks.map(function (b) {
        var d1 = parseInt(b[0].split('-')[2], 10), d2 = parseInt(b[b.length - 1].split('-')[2], 10), mo = parseInt(b[0].split('-')[1], 10);
        var span = (d1 === d2) ? (d1 + '.') : (d1 + '.–' + d2 + '.');
        return sameMonth ? span : (span + ' ' + MONTHS[mo - 1]);
      });
      return parts.join(' + ') + (sameMonth ? ' ' + MONTHS[months[0] - 1] + ' ' + y : ' ' + y);
    } catch (e) { return fmtRange(k); }
  }

  /* ---------- Live-Termine ---------- */
  function anzeigeTitel(t) { var s = String(t == null ? '' : t); var r = s.split(/\s+[\u00b7\u2022]\s+/)[0].trim(); return r || s; }
function cleanLabel(t) { return anzeigeTitel(t).replace(/\s*\([^)]*\)/g, '').trim(); }

  /* ---------- Kursart-Farben (zentral): Farbe nur als Akzent, Name steht immer dabei ----------
     Alle Farben >= 4,5:1 auf Weiss (WCAG AA). Unbekannte Kursarten bekommen Grau. */
  var KURS_STIL = {
    EHA: ['#1d5fa6', 'EH-Ausbildung'], EHB: ['#0b6b83', 'EH Bildung/Betreuung'], EHBK: ['#9c2a9f', 'EH Baby & Kind'],
    EHF: ['#3f51b5', 'EH-Fortbildung'], NFT: ['#a84e0b', 'Notfalltraining'], BH: ['#b3261e', 'Brandschutz'],
    BSG: ['#6a35c9', 'Betriebssan. Grund'], BSA: ['#a3195b', 'Betriebssan. Aufbau'], LK1: ['#0d7a6b', 'Lehrkraft Bereich 1'],
    LK2: ['#2e7d32', 'Lehrkraft Bereich 2'], LKF: ['#8a5a00', 'Lehrkraft-Fortbildung'], LKBSQ: ['#557a00', 'Lehrkraft Sanitätsd.'],
    LKBSAS: ['#7a3b1e', 'Lehrkraft Arbeitsschutz'], LBEH: ['#0d6fa3', 'Lehrbeauftragter'], LBEHF: ['#2a3f8f', 'Lehrbeauftr.-Fortb.'],
    SanH: ['#c2185b', 'Sanitätshelfer']
  };
  function artFarbe(code) { var e = KURS_STIL[code]; return e ? e[0] : '#4b5563'; }
  function artKurz(k) { var e = KURS_STIL[k.kursart]; return e ? e[1] : cleanLabel(k.titel).slice(0, 22); }
  var ANSICHT_CSS = '' +
    '.termin-row{position:relative}' +
    'html:root:root:root body main .termin-item .termin-art{color:var(--kc)!important;font-weight:700}' +
    '.termin-streifen{position:absolute;left:0;top:0;bottom:0;width:6px;border-radius:var(--glas-radius,12px) 0 0 var(--glas-radius,12px);pointer-events:none}' +
    '.termin-item{display:block}.termin-item.has-hosp .termin-row{padding-bottom:3.2rem}' +
    '.termin-item.has-hosp{position:relative}' +
    '.termin-item .termin-hospitieren{position:absolute;left:1.2rem;bottom:.35rem;margin:0;min-height:44px;z-index:1;font-weight:600;text-decoration:underline;text-underline-offset:3px}' +
    '.termin-item .termin-hospitieren:hover{text-decoration-thickness:2px}' +
    '.tf-ansicht{display:inline-flex;border:1px solid var(--bww-line,#d9e5dd);border-radius:var(--r-m,10px);overflow:hidden;background:#fff}' +
    '.tf-ansicht button{font:inherit;font-weight:600;min-height:44px;min-width:44px;padding:.5rem 1rem;border:0;background:#fff;color:#16321f;cursor:pointer}' +
    '.tf-ansicht button[aria-pressed=true]{background:#16321f;color:#fff}' +
    '.tf-ansicht button:focus-visible,.tk-nav button:focus-visible,.tk-tag-btn:focus-visible{outline:3px solid #25704e;outline-offset:2px}' +
    '.termine-filter.tf-v2 .tf-ansicht{grid-column:1/-1;justify-self:start}' +
    '.tk-leg{margin:0 0 .8rem}.tk-leg summary{display:flex;align-items:center;min-height:44px;cursor:pointer;font-weight:600;font-size:.9rem;color:#16321f}.tk-leg summary:focus-visible{outline:3px solid #25704e;outline-offset:2px}.tk-legende{display:flex;flex-wrap:wrap;gap:.2rem .7rem;margin:0 0 .7rem;padding:0;list-style:none;font-size:.8rem;color:#16321f}' +
    '.tk-legende li{display:inline-flex;align-items:center;gap:.4rem}' +
    '.tk-punkt{width:12px;height:12px;border-radius:3px;flex:none}' +
    '.tk-hinweis{margin:0 0 .9rem;font-size:var(--t-s,.9rem);color:#3b4a43}' +
    '.tk{margin:0 0 1rem}.tk[hidden],html:root .termine-rows[hidden]{display:none!important}' +
    '.tk-nav{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:.5rem}' +
    '.tk-nav button{font:inherit;font-weight:600;min-height:44px;min-width:44px;border:1px solid var(--bww-line,#d9e5dd);border-radius:var(--r-m,10px);background:#fff;color:#16321f;cursor:pointer}' +
    '.tk-nav button:disabled{opacity:.4;cursor:default}' +
    '.tk-monat{margin:0;font-size:1.1rem;font-weight:700;color:#16321f}' +
    '.tk-grid{width:100%;border-collapse:separate;border-spacing:3px;table-layout:fixed}' +
    '.tk-grid th{font-size:.78rem;font-weight:600;color:#3b4a43;padding:.2rem 0;text-align:center}' +
    '.tk-grid td{padding:0;height:58px;vertical-align:top}' +
    '.tk-tag-btn,.tk-tag-leer{display:flex;flex-direction:column;align-items:stretch;gap:2px;width:100%;height:100%;min-height:58px;padding:3px;border-radius:8px;box-sizing:border-box;font:inherit;text-align:left}' +
    '.tk-tag-btn{border:1px solid var(--bww-line,#d9e5dd);background:#fff;color:#16321f;cursor:pointer}' +
    '.tk-tag-btn[aria-pressed=true]{border:2px solid #16321f;padding:2px;background:#f3f7f5}' +
    '.tk-tag-leer{color:#5b6a63;border:1px solid transparent}' +
    '.tk-nr{font-size:.78rem;font-weight:700;line-height:1}' +
    '.tk-m{display:block;font-size:10px;font-weight:700;line-height:1.25;color:#fff;border-radius:4px;padding:1px 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.tk-m.voll{background:#fff!important;border:1px dashed currentColor}' +
    '.tk-k,.tk-v{display:none}.tk-mehr{font-size:10px;font-weight:700;color:#3b4a43}' +
    '.tk-tag-kopf{margin:1rem 0 .6rem;font-size:1.05rem;font-weight:700;color:#16321f}' +
    '.tk-tag-liste{display:grid;gap:.8rem}' +
    '@media(min-width:720px){.tk-grid td{height:92px}.tk-tag-btn,.tk-tag-leer{min-height:92px;padding:4px}.tk-c{display:none}.tk-k,.tk-v{display:inline}.tk-m{font-size:11.5px}.tk-grid th{font-size:.85rem}}' +
    '@media(prefers-reduced-motion:reduce){.termin-item *{transition:none!important}}';
  function stilEinfuegen() {
    if (document.getElementById('termin-ansicht-css')) return;
    var st = document.createElement('style'); st.id = 'termin-ansicht-css'; st.appendChild(document.createTextNode(ANSICHT_CSS)); document.head.appendChild(st);
  }

  function rowHTML(k) {
    stilEinfuegen(); // auch ohne Filterleiste (Startseite): sonst belegt der Farbstreifen eine Rasterspalte
    var tags = [];
    if (k.fuehrerschein_geeignet) tags.push('Führerschein');
    if (bgUk(k)) tags.push('BG/UK abrechenbar');
    if (k.mehrtaegig) tags.push('mehrtägig');
    // org=bww nur anhängen, falls die API es nicht schon liefert (sonst Dublette)
    var burl = k.buchungs_url || '';
    if (burl.indexOf('org=') === -1) burl += (burl.indexOf('?') > -1 ? '&' : '?') + 'org=' + ORG;
    if (burl.indexOf('quelle=') === -1) burl += (burl.indexOf('?') > -1 ? '&' : '?') + 'quelle=' + QUELLE;  // Herkunft anhängen, org bleibt unangetastet
    burl = mitKennung(burl);
    if (window.bwwHerkunft) burl = window.bwwHerkunft(burl);   // utm_* nur weiterreichen, nie eigene setzen
    var voll = !!k.ausgebucht;
    var zeit = k.uhrzeit ? esc(k.uhrzeit) + (k.uhrzeit_ende ? '–' + esc(k.uhrzeit_ende) : '') + ' Uhr' : '';
    var preis = (k.preis != null && k.preis !== '') ? esc(k.preis) + ' €' : '';
    var ort = (k.adresse || k.stadt || '');                                   // Feed-Adresse, Fallback auf Stadt
    var inner =
      '<span class="termin-date"><b>' + fmtBlocks(k) + '</b>' + (zeit ? '<small>' + zeit + '</small>' : '') + '</span>' +
      '<span class="termin-info"><b>' + esc(anzeigeTitel(k.titel)) + '</b><small>' + tags.filter(Boolean).map(esc).join(' · ') + '</small>' + (ort ? '<small class="termin-ort" style="display:block;margin-top:.15rem"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg> ' + esc(ort) + '</small>' : '') + '</span>' +
      '<span class="termin-meta"><b>' + preis + '</b><small>' + (voll ? 'Ausgebucht' : 'Termin ansehen / buchen') + '</small></span>';
    // Hospitation: eigenes Feld im Feed, noch nicht im Software-Deploy — fehlt es, erscheint
    // hier nichts (kein Rückfall, kein geratener Link), bis der Software-Branch live ist.
    var hurl = k.hospitation_url || '';
    if (hurl && hurl.indexOf('quelle=') === -1) hurl += (hurl.indexOf('?') > -1 ? '&' : '?') + 'quelle=' + QUELLE;   // Herkunft auch bei Hospitation
    hurl = mitKennung(hurl);
    if (window.bwwHerkunft) hurl = window.bwwHerkunft(hurl);
    var hosp = (!voll && k.hospitation_moeglich === true && k.hospitation_url)
      ? '<a class="termin-hospitieren" href="' + esc(hurl) + '" title="Hospitieren: als Gast zusehen, z. B. für angehende Ausbilder:innen" aria-label="Hospitieren bei ' + esc(anzeigeTitel(k.titel)) + ' am ' + esc(fmtRange(k)) + ' (z. B. für angehende Ausbilder:innen)">Hospitieren</a>'
      : '';
    var farbe = artFarbe(k.kursart);
    var streifen = '<span class="termin-streifen" aria-hidden="true" style="background:' + farbe + '"></span>';
    var artMarke = '<small class="termin-art" style="--kc:' + farbe + '">' + esc(artKurz(k)) + '</small>';
    inner = streifen + inner.replace('<span class="termin-info">', '<span class="termin-info">' + artMarke);
    if (voll) {
      // Ausgebucht: echte Warteliste (POST /api/warteliste), kein Link zur Buchung, keine Hospitation
      return '<div class="termin-item" data-kid="' + esc(k.id || '') + '"><div class="termin-row is-full">' + inner +
        '<button type="button" class="termin-cta waitlist-toggle" data-termin="' + esc(k.id) + '" data-titel="' + esc(anzeigeTitel(k.titel)) + '" data-datum="' + esc(fmtRange(k)) + (k.stadt ? ' · ' + esc(k.stadt) : '') + '">Warteliste →</button></div></div>';
    }
    return '<div class="termin-item' + (hosp ? ' has-hosp' : '') + '" data-kid="' + esc(k.id || '') + '"><a class="termin-row" href="' + esc(burl) + '"' +
      ' data-termin-id="' + esc(k.id || '') + '" data-titel="' + esc(cleanLabel(k.titel) || '') + '">' + inner +
      '<span class="termin-cta">Buchen →</span></a>' + hosp + '</div>';
  }

  var EMPTY_MSG = '<p class="termine-empty">Aktuell sind hier keine offenen Termine gelistet. Fragt gern einen Wunschtermin oder <a href="/inhouse-kurse/">Inhouse-Kurs</a> an.</p>';

  // Feste Namen je Kursart (Label nicht aus dem Titel des ersten Kurses, sonst heißt die ganze LKF-Option wie eine Variante)
  var ART_NAMEN = {
    LKF: 'Lehrkräfte-Fortbildung', LKFK: 'Lehrkräfte-Fortbildung, Schwerpunkt Kindernotfälle',
    LBEH: 'Lehrbeauftragter Erste Hilfe', LBEHF: 'Lehrbeauftragten-Fortbildung',
    LKBSQ: 'Ausbildung Lehrkraft betrieblicher Sanitätsdienst', LKBSAS: 'Arbeitsschutzschulung Lehrkraft Betriebssanitätsdienst'
  };
  var KAT_REIHE = ['Erste Hilfe', 'Betriebssanitäter', 'Lehrkräfte & Ausbilder', 'Brandschutz & Evakuierung', 'Weitere Kurse'];
  function kategorie(code) {
    var c = String(code || '').toUpperCase();
    if (/^EH/.test(c)) return 'Erste Hilfe';
    if (/^BS/.test(c)) return 'Betriebssanitäter';
    if (/^(LK|LB)/.test(c)) return 'Lehrkräfte & Ausbilder';
    if (/^(BH|EV)/.test(c)) return 'Brandschutz & Evakuierung';
    return 'Weitere Kurse';
  }

  // Grosse Terminlisten in Scheiben rendern: erste Zeilen sofort, Rest in Leerlaufzeit
  // (token verwirft laufende Scheiben, wenn ein Filter neu rendert).
  var CHUNK_FIRST = 12, CHUNK = 24;
  function fillRows(box, items, token) {
    var idle = window.requestIdleCallback || function (fn) { return setTimeout(function () { fn({ timeRemaining: function () { return 8; } }); }, 50); };
    box.innerHTML = items.slice(0, CHUNK_FIRST).map(rowHTML).join('');
    var pos = CHUNK_FIRST;
    (function next() {
      if (pos >= items.length || box.__tok !== token) return;
      idle(function () {
        if (box.__tok !== token) return;
        box.insertAdjacentHTML('beforeend', items.slice(pos, pos + CHUNK).map(rowHTML).join(''));
        pos += CHUNK; next();
      });
    })();
  }

  /* ---------- Legende + Kalender-Monatsansicht ---------- */
  function legendeBauen(ul, f) {
    if (!ul) return; var seen = {}, out = [];
    var det = ul.parentNode; if (det && det.tagName === 'DETAILS' && !det.__user) det.open = window.innerWidth >= 720;
    f.forEach(function (k) { if (!seen[k.kursart]) { seen[k.kursart] = 1; out.push(k); } });
    var hatVoll = f.some(function (k) { return k.ausgebucht; });
    ul.innerHTML = (hatVoll ? '<li class="tk-voll-legende"><span class="tk-punkt" aria-hidden="true" style="background:#fff;border:1px dashed #16321f"></span>gestrichelt = ausgebucht</li>' : '') + out.map(function (k) { return '<li><span class="tk-punkt" aria-hidden="true" style="background:' + artFarbe(k.kursart) + '"></span>' + esc(artKurz(k)) + '</li>'; }).join('');
  }
  var WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], WT_LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MON_LANG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function kalTage(k) {
    var arr = (k.termine || []).map(function (x) { return x && x.datum; }).filter(Boolean);
    if (!arr.length && k.datum) {
      arr = [k.datum];
      var a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k.datum), e = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k.datum_ende || '');
      if (a && e && k.datum_ende > k.datum) {   // mehrtägig ohne termine[]: alle Tage von datum bis datum_ende
        var t0 = Date.UTC(+a[1], +a[2] - 1, +a[3]), t1 = Date.UTC(+e[1], +e[2] - 1, +e[3]);
        for (var t = t0 + 86400000, n = 0; t <= t1 && n < 60; t += 86400000, n++) { var d = new Date(t); arr.push(d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate())); }
      }
    }
    return arr.filter(function (d, i) { return arr.indexOf(d) === i; });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function kalBauen(box, f) {
    var tage = {}, monate = {};
    f.forEach(function (k) { kalTage(k).forEach(function (d) { (tage[d] = tage[d] || []).push(k); monate[d.slice(0, 7)] = 1; }); });
    var mk = Object.keys(monate).sort();
    if (!mk.length) { box.innerHTML = '<p class="termine-empty">Für diese Auswahl sind aktuell keine Termine frei.</p>'; return; }
    var cur = box.__mon && monate[box.__mon] ? box.__mon : mk[0];
    function monatsZeichnen() {
      var y = parseInt(cur.slice(0, 4), 10), m = parseInt(cur.slice(5, 7), 10);
      var erster = new Date(Date.UTC(y, m - 1, 1)), tageImMonat = new Date(Date.UTC(y, m, 0)).getUTCDate();
      var lead = (erster.getUTCDay() + 6) % 7, i0 = mk.indexOf(cur);
      var sel = box.__sel && box.__sel.slice(0, 7) === cur && tage[box.__sel] ? box.__sel : null;
      if (!sel) { for (var d = 1; d <= tageImMonat; d++) { var kk = cur + '-' + pad(d); if (tage[kk]) { sel = kk; break; } } }
      box.__sel = sel; box.__mon = cur;
      var imMonat = []; Object.keys(tage).forEach(function (dk) { if (dk.slice(0, 7) === cur) imMonat = imMonat.concat(tage[dk]); });
      legendeBauen(box.parentNode.querySelector('.tk-legende'), imMonat);
      var h = '<div class="tk-nav"><button type="button" class="tk-zurueck" aria-label="Vorheriger Monat"' + (i0 <= 0 ? ' disabled' : '') + '>‹</button>' +
        '<h3 class="tk-monat" aria-live="polite">' + MON_LANG[m - 1] + ' ' + y + '</h3>' +
        '<button type="button" class="tk-weiter" aria-label="Nächster Monat"' + (i0 >= mk.length - 1 ? ' disabled' : '') + '>›</button></div>' +
        '<table class="tk-grid"><caption class="sr-only" style="position:absolute;left:-9999px">Terminkalender ' + MON_LANG[m - 1] + ' ' + y + '</caption><thead><tr>' + WT.map(function (w) { return '<th scope="col">' + w + '</th>'; }).join('') + '</tr></thead><tbody>';
      var zelle = 0; h += '<tr>';
      for (var l = 0; l < lead; l++) { h += '<td></td>'; zelle++; }
      for (var dn = 1; dn <= tageImMonat; dn++) {
        if (zelle && zelle % 7 === 0) h += '</tr><tr>';
        var key = cur + '-' + pad(dn), ev = tage[key] || [];
        if (!ev.length) { h += '<td><div class="tk-tag-leer"><span class="tk-nr">' + dn + '</span></div></td>'; }
        else {
          var voll = ev.filter(function (k) { return k.ausgebucht; }).length;
          var lab = dn + '. ' + MON_LANG[m - 1] + ' ' + y + ': ' + ev.length + (ev.length === 1 ? ' Termin' : ' Termine') + (voll ? ', davon ' + voll + ' ausgebucht' : '') + ': ' + ev.map(artKurz).join(', ');
          h += '<td><button type="button" class="tk-tag-btn" data-tag="' + key + '" aria-pressed="' + (key === sel ? 'true' : 'false') + '" aria-label="' + esc(lab) + '"><span class="tk-nr">' + dn + '</span>' +
            ev.slice(0, 3).map(function (k) {
              var c = artFarbe(k.kursart);
              return '<span class="tk-m' + (k.ausgebucht ? ' voll' : '') + '" style="background:' + c + ';color:' + (k.ausgebucht ? c : '#fff') + '" aria-hidden="true"><span class="tk-c">' + esc(k.kursart || '·') + '</span><span class="tk-k">' + esc(artKurz(k)) + '</span>' + (k.ausgebucht ? '<span class="tk-v"> · ausgebucht</span>' : '') + '</span>';
            }).join('') + (ev.length > 3 ? '<span class="tk-mehr" aria-hidden="true">+' + (ev.length - 3) + '</span>' : '') + '</button></td>';
        }
        zelle++;
      }
      while (zelle % 7) { h += '<td></td>'; zelle++; }
      h += '</tr></tbody></table><div class="tk-tag"></div>';
      box.innerHTML = h;
      function tagZeigen(key) {
        box.__sel = key; var d = key.split('-');
        var wd = WT_LANG[new Date(Date.UTC(+d[0], +d[1] - 1, +d[2])).getUTCDay()];
        Array.prototype.forEach.call(box.querySelectorAll('.tk-tag-btn'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-tag') === key ? 'true' : 'false'); });
        box.querySelector('.tk-tag').innerHTML = '<h4 class="tk-tag-kopf">' + wd + ', ' + (+d[2]) + '. ' + MON_LANG[+d[1] - 1] + ' ' + d[0] + '</h4><div class="tk-tag-liste">' + (tage[key] || []).map(rowHTML).join('') + '</div>';
      }
      if (sel) tagZeigen(sel);
      Array.prototype.forEach.call(box.querySelectorAll('.tk-tag-btn'), function (b) { b.addEventListener('click', function () { tagZeigen(b.getAttribute('data-tag')); var t = box.querySelector('.tk-tag'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest', behavior: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }); });
      box.querySelector('.tk-zurueck').addEventListener('click', function () { cur = mk[mk.indexOf(cur) - 1]; monatsZeichnen(); });
      box.querySelector('.tk-weiter').addEventListener('click', function () { cur = mk[mk.indexOf(cur) + 1]; monatsZeichnen(); });
    }
    monatsZeichnen();
  }

  function renderWithFilter(el, all) {
    // eindeutige Kursarten (Code -> lesbares Label aus dem Titel) und Städte
    var arten = {}, staedte = {};
    all.forEach(function (k) {
      if (k.kursart && !arten[k.kursart]) arten[k.kursart] = ART_NAMEN[String(k.kursart).toUpperCase()] || cleanLabel(k.titel);
      if (k.stadt) staedte[k.stadt] = 1;
    });
    var artKeys = Object.keys(arten).sort(function (a, b) { return arten[a].localeCompare(arten[b]); });
    var stadtKeys = Object.keys(staedte).sort();
    var showArt = artKeys.length > 1, showStadt = stadtKeys.length > 1, hasBg = all.some(function (k) { return bgUk(k); });
    // Kursarten nach Kategorie gruppiert (neue Formate ordnen sich über den Code-Präfix selbst ein)
    var katOrder = [], katArts = {};
    artKeys.forEach(function (c) { var g = kategorie(c); if (!katArts[g]) { katArts[g] = []; katOrder.push(g); } katArts[g].push(c); });
    katOrder.sort(function (a, b) { return KAT_REIHE.indexOf(a) - KAT_REIHE.indexOf(b); });
    var artOpts = katOrder.map(function (g) {
      var codes = katArts[g];
      return '<optgroup label="' + esc(g) + '">' + (codes.length > 1 ? '<option value="k:' + esc(g) + '">Alle: ' + esc(g) + '</option>' : '') +
        codes.map(function (c) { return '<option value="' + esc(c) + '">' + esc(arten[c]) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
    var bar = '';
    if (showArt || showStadt || hasBg) {
      bar = '<div class="termine-filter tf-v2">' +
        (showArt ? '<select class="tf-art' + (showStadt ? '' : ' tf-full') + '" aria-label="Nach Kursart filtern"><option value="">Alle Kursarten</option>' + artOpts + '</select>' : '') +
        (showStadt ? '<select class="tf-stadt' + (showArt ? '' : ' tf-full') + '" aria-label="Nach Ort filtern"><option value="">Alle Orte</option>' + stadtKeys.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('') + '</select>' : '') +
        (hasBg ? '<label class="tf-bg"><input type="checkbox" class="tf-bgchk"> Nur BG/UK-abrechenbar</label>' : '') + '<span class="tf-ansicht" role="group" aria-label="Ansicht wählen"><button type="button" data-ansicht="liste" aria-pressed="true">Liste</button><button type="button" data-ansicht="kalender" aria-pressed="false">Kalender</button></span><span class="tf-count" aria-live="polite"></span></div>';
    }
    stilEinfuegen();
    el.innerHTML = bar + '<details class="tk-leg"><summary>Farben erklären</summary><ul class="tk-legende" aria-label="Farben der Kursarten"></ul></details>' +
      '<p class="tk-hinweis">Hospitieren für angehende Ausbilder:innen: bei freien Terminen über den Link „Hospitieren“.</p>' +
      '<div class="termine-rows"></div><div class="tk" hidden></div>';
    var stadtSel = el.querySelector('.tf-stadt'), artSel = el.querySelector('.tf-art');
    var rowsEl = el.querySelector('.termine-rows'), countEl = el.querySelector('.tf-count');
    function passtArt(k, a) { return !a || (a.indexOf('k:') === 0 ? kategorie(k.kursart) === a.slice(2) : k.kursart === a); }
    function apply() {
      var a = artSel ? artSel.value : '', s = stadtSel ? stadtSel.value : '';
      var bgChk = el.querySelector('.tf-bgchk'), bg = bgChk && bgChk.checked;
      var f = all.filter(function (k) { return passtArt(k, a) && (!s || k.stadt === s) && (!bg || bgUk(k)); });
      var tok = rowsEl.__tok = (rowsEl.__tok || 0) + 1;
      if (f.length) fillRows(rowsEl, f, tok);
      else rowsEl.innerHTML = '<p class="termine-empty">Für diese Auswahl sind aktuell keine Termine frei. <a href="/inhouse-kurse/">Wunschtermin anfragen →</a></p>';
      if (countEl) countEl.textContent = f.length + (f.length === 1 ? ' Termin' : ' Termine');
      legendeBauen(el.querySelector('.tk-legende'), f);
      kalFilter = f; if (ansicht === 'kalender') kalBauen(el.querySelector('.tk'), f);
    }
    var ansicht = 'liste', kalFilter = [];
    var legDet = el.querySelector('.tk-leg'); if (legDet) legDet.addEventListener('toggle', function () { if (document.activeElement && document.activeElement.parentNode === legDet) legDet.__user = true; });
    Array.prototype.forEach.call(el.querySelectorAll('.tf-ansicht button'), function (b) {
      b.addEventListener('click', function () {
        ansicht = b.getAttribute('data-ansicht');
        Array.prototype.forEach.call(el.querySelectorAll('.tf-ansicht button'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        var kal = el.querySelector('.tk'); el.querySelector('.tk-hinweis').hidden = ansicht === 'kalender'; rowsEl.hidden = ansicht === 'kalender'; kal.hidden = ansicht !== 'kalender';
        if (ansicht === 'kalender') kalBauen(kal, kalFilter); else legendeBauen(el.querySelector('.tk-legende'), kalFilter);
      });
    });
    if (artSel) artSel.addEventListener('change', apply);
    var m = location.search.match(/[?&]art=([^&]*)/); if (m && artSel) { var v = decodeURIComponent(m[1]); if (artSel.querySelector('option[value="' + v.replace(/"/g, '') + '"]')) artSel.value = v; }
    if (stadtSel) stadtSel.addEventListener('change', apply);
    var bgChk0 = el.querySelector('.tf-bgchk'); if (bgChk0) bgChk0.addEventListener('change', apply);
    apply();
  }

  function loadTermine() {
    var el = document.getElementById('live-termine');
    if (!el) return;
    var limitAttr = el.getAttribute('data-limit');
    // data-limit="all" (oder 0/leer) => alle Termine + Filter; sonst begrenzte Teaser-Liste
    var limit = (!limitAttr || limitAttr === 'all') ? 0 : parseInt(limitAttr, 10);
    var stadt = el.getAttribute('data-stadt') || '';
    // data-art="EHA" (oder mehrere per Komma) => nur diese Kursformate, ohne Filter-Dropdown (dedizierte Kursseite)
    var art = (el.getAttribute('data-art') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    // ab_datum=heute IMMER mitgeben — sonst liefert der Feed auch vergangene Termine
    var url = API + '/api/kurse?org=' + ORG + '&ab_datum=' + today() + (stadt ? '&stadt=' + encodeURIComponent(stadt) : '');
    fetch(url).then(function (r) { return r.json(); }).then(function (data) {
      var all = (data && data.kurse) ? data.kurse : [];
      if (art.length) {
        all = all.filter(function (k) { return art.indexOf(String(k.kursart || '')) !== -1; });
        if (!all.length) { el.innerHTML = '<p class="termine-empty">Für dieses Format sind aktuell keine offenen Termine gelistet. Als Inhouse-Kurs jederzeit buchbar — <a href="#anfrage">Wunschtermin anfragen →</a></p>'; return; }
        var shown = limit > 0 ? all.slice(0, limit) : all;
        if (shown.length > CHUNK_FIRST) { el.innerHTML = '<div style="display:contents"></div>'; var box = el.firstChild; fillRows(box, shown, box.__tok = 1); }
        else el.innerHTML = shown.map(rowHTML).join('');
        return;
      }
      if (!all.length) { el.innerHTML = EMPTY_MSG; return; }
      if (limit > 0) { el.innerHTML = all.slice(0, limit).map(rowHTML).join(''); return; }
      renderWithFilter(el, all);
    }).catch(function () {
      el.innerHTML = '<p class="termine-empty">Termine konnten gerade nicht geladen werden. Bitte später erneut versuchen oder <a href="/inhouse-kurse/">Wunschtermin anfragen →</a></p>';
    });
  }

  /* ---------- Formulare (Inhouse, Dozent, Kurs-Buchung) ---------- */
  function successHTML(ticketId) {
    return '<div class="form-success"><span class="form-success-ic">✓</span><h3>Danke – wir haben deine Anfrage erhalten!</h3><p>Wir melden uns zeitnah persönlich bei dir.' + (ticketId ? ' Vorgangsnummer: <b>' + esc(ticketId) + '</b>.' : '') + '</p></div>';
  }
  // Client-seitiger Dublettenschutz, unabhängig vom Server: verhindert, dass derselbe
  // Formularinhalt (auch nach Neuladen der Seite) einen zweiten Vorgang erzeugt.
  var SENT_PREFIX = 'bww_sent_';
  var SENT_TTL_MS = 24 * 60 * 60 * 1000;
  var SENT_MEM = {};   // nur Arbeitsspeicher dieser Seite: kein Browser-Speicher, kein Klartext-Payload (§ 25 TDDDG, Datenminimierung)
  // Alte Einträge früherer Fassungen (Schlüssel enthielt den Anfrage-Inhalt) einmalig vom Gerät entfernen
  try {
    var alt = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(SENT_PREFIX) === 0) alt.push(k); }
    alt.forEach(function (k) { localStorage.removeItem(k); });
  } catch (e) {}
  try { sessionStorage.removeItem('bww-bewertungen-v1'); localStorage.removeItem('bww-bewertungen-v1'); } catch (e) {}   // abgeschaffter Bewertungs-Cache früherer Fassungen
  function sentKey(apiName, payload) {
    var str = JSON.stringify(payload), h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return SENT_PREFIX + apiName + '_' + (h >>> 0).toString(36);
  }
  function readSent(key) {
    var c = SENT_MEM[key];
    if (!c || Date.now() - c.t > SENT_TTL_MS) return null;
    return c;
  }
  function writeSent(key, ticketId) { SENT_MEM[key] = { t: Date.now(), ticket_id: ticketId || '' }; }
  function wireForms() {
    var forms = document.querySelectorAll('form[data-api]');
    Array.prototype.forEach.call(forms, function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var status = form.querySelector('.form-status');
        var hp = form.querySelector('input[name="website"]');
        if (hp && hp.value) { if (status) status.textContent = 'Danke!'; return; }
        if (form.getAttribute('data-api') === 'inhouse-anfrage') {
          // Pflichtangaben für ein vollständiges Angebot: Kursart (Checkbox-Gruppe, nativ nicht erzwingbar) und keine reinen Leerzeichen
          var fehlt = null;
          if (!form.querySelector('input[name="kursart"]:checked')) fehlt = { el: form.querySelector('input[name="kursart"]'), msg: 'Bitte mindestens eine Kursart auswählen.' };
          Array.prototype.forEach.call(form.querySelectorAll('input[required]:not([type="checkbox"])'), function (r) {
            if (!fehlt && !String(r.value).trim()) fehlt = { el: r, msg: 'Bitte alle mit * markierten Felder ausfüllen.' };
          });
          if (fehlt) {
            if (status) { status.className = 'form-status is-error'; status.textContent = fehlt.msg; }
            if (fehlt.el && fehlt.el.focus) fehlt.el.focus();
            return;
          }
        }
        var payload = { org: ORG, website: '' };
        if (KENNUNG) payload.kennung = KENNUNG;
        // Lead-Quelle für die Software (Büro trennt Inhouse-Website-Leads von Buchungen)
        if (form.getAttribute('data-api') === 'inhouse-anfrage') payload.quelle = QUELLE;   // Seiten-Herkunft, NICHT der generische Formularname (kollidierte mit einem anderen Absender + Server-Default)
        Array.prototype.forEach.call(form.querySelectorAll('[name]'), function (f) {
          var n = f.getAttribute('name');
          if (n === 'website' || n === 'consent') return; // Consent nur clientseitig erzwungen, nicht senden
          if (n === 'newsletter') return; // separat via POST /api/newsletter, nicht im Anfrage-Payload
          if (f.type === 'checkbox') {
            if (f.checked) { (payload[n] = payload[n] || []).push(f.value); }
          } else {
            payload[n] = f.value;
          }
        });
        if (form.getAttribute('data-api') === 'widerruf' && !String(payload.nachricht || '').trim()) payload.nachricht = 'Widerruf';   // API verlangt eine Nachricht; Feld ist im Formular optional
        var dupKey = sentKey(form.getAttribute('data-api'), payload);
        var already = readSent(dupKey);
        if (already) { form.innerHTML = successHTML(already.ticket_id); return; }
        var btn = form.querySelector('button[type="submit"]');
        var origTxt = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Wird gesendet …'; }
        if (status) { status.className = 'form-status'; status.textContent = ''; }
        // Newsletter (Opt-out) separat an eigenen Endpoint, fire-and-forget
        var nlEl = form.querySelector('input[name="newsletter"]');
        if (nlEl && nlEl.checked) {
          var nlMail = (form.querySelector('[name="email"]') || {}).value || '';
          if (nlMail) { try { fetch(API + '/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(KENNUNG ? { org: ORG, email: nlMail, quelle: QUELLE, kennung: KENNUNG, website: '' } : { org: ORG, email: nlMail, quelle: QUELLE, website: '' }) }); } catch (e) {} }
        }
        var httpStatus = 0;
        fetch(API + '/api/' + form.getAttribute('data-api'), mitZeit({
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        })).then(function (r) { httpStatus = r.status; return r.json().catch(function () { return {}; }); }).then(function (res) {
          if (res && res.ok) {
            writeSent(dupKey, res.ticket_id);
            form.innerHTML = successHTML(res.ticket_id);
            return;
          }
          var msg;
          if (httpStatus === 429 || (res && res.error === 'too_many_requests')) {
            msg = 'Zu viele Anfragen in kurzer Zeit. Bitte in etwa einer Stunde erneut versuchen – oder ruf uns an: ' + TEL + '.';
          } else if (res && res.error === 'invalid_input') {
            msg = 'Bitte prüf deine Eingaben (Pflichtfelder, gültige E-Mail) und versuch es erneut.';
          } else {
            msg = 'Das hat leider nicht geklappt. Bitte versuch es erneut oder ruf uns an: ' + TEL + '.';
          }
          if (status) { status.className = 'form-status is-error'; status.textContent = msg; }
          if (btn) { btn.disabled = false; btn.textContent = origTxt; }
        }).catch(function (e) {
          if (status) { status.className = 'form-status is-error'; status.textContent = (e && e.name === 'AbortError') ? 'Wir haben keine Antwort erhalten. Ihre Anfrage ist möglicherweise angekommen. Bitte prüfen Sie Ihr Postfach oder rufen Sie uns an, bevor Sie erneut senden. Telefon: ' + TEL : 'Verbindung fehlgeschlagen. Bitte später erneut versuchen oder anrufen: ' + TEL + '.'; }
          if (btn) { btn.disabled = false; btn.textContent = origTxt; }
        });
      });
    });
  }

  /* ---------- Warteliste (ausgebuchte Termine -> POST /api/warteliste) ---------- */
  function ensureWaitlistModal() {
    if (document.getElementById('wlModal')) return;
    var o = document.createElement('div');
    o.id = 'wlModal'; o.className = 'wl-overlay'; o.hidden = true;
    o.innerHTML =
      '<div class="wl-box" role="dialog" aria-modal="true" aria-labelledby="wlTitle">' +
        '<button type="button" class="wl-close" aria-label="Schließen">×</button>' +
        '<h3 id="wlTitle">Auf die Warteliste</h3>' +
        '<p class="wl-course"></p>' +
        '<form class="wl-form" novalidate>' +
          '<label for="wl-name">Name *</label><input id="wl-name" name="name" required>' +
          '<label for="wl-mail">E-Mail *</label><input id="wl-mail" name="email" type="email" required>' +
          '<div class="hp"><label>Bitte frei lassen<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"></label></div>' +
          '<button type="submit" class="btn primary">Eintragen</button>' +
          '<p class="wl-note">Wir verwenden deine Angaben nur, um dich zu benachrichtigen, wenn ein Platz frei wird (Art. 6 Abs. 1 lit. b DSGVO). Mehr dazu in der <a href="/datenschutz/" target="_blank" rel="noopener">Datenschutzerklärung</a>.</p>' +
          '<p class="wl-status" role="status"></p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(o);
    // Fokus-Falle + Fokus-Rückgabe: Tab konnte bisher aus dem Modal HERAUS auf die
    // Seite dahinter springen (role="dialog" allein kapselt den Fokus nicht), und
    // beim Schliessen ging der Fokus einfach verloren, statt zum auslösenden
    // "Warteliste"-Knopf zurückzukehren — für Tastatur-Menschen fehlte die Orientierung.
    document.addEventListener('keydown', function (e) {
      if (o.hidden) return;
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'Tab') return;
      var focusable = o.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    function close() {
      o.hidden = true; document.body.classList.remove('wl-open');
      if (o.__opener && o.__opener.focus) o.__opener.focus();
    }
    o.querySelector('.wl-close').addEventListener('click', close);
    o.addEventListener('click', function (e) { if (e.target === o) close(); });
    o.querySelector('.wl-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var form = e.target, status = form.querySelector('.wl-status');
      var hp = form.querySelector('input[name="website"]');
      if (hp && hp.value) { close(); return; }
      var name = form.querySelector('input[name="name"]').value.trim();
      var email = form.querySelector('input[name="email"]').value.trim();
      if (!name || !email) { status.className = 'wl-status is-error'; status.textContent = 'Bitte Name und E-Mail ausfüllen.'; return; }
      var wlPayload = { termin: o.dataset.termin || '', name: name, email: email };
      var wlDupKey = sentKey('warteliste', wlPayload);
      var wlAlready = readSent(wlDupKey);
      if (wlAlready) {
        form.innerHTML = '<div class="form-success"><span class="form-success-ic">✓</span><h3>Du stehst schon auf der Warteliste!</h3><p>Wir melden uns, sobald ein Platz frei wird.' + (wlAlready.ticket_id ? ' Vorgang: <b>' + esc(wlAlready.ticket_id) + '</b>.' : '') + '</p></div>';
        return;
      }
      var btn = form.querySelector('button[type="submit"]'); var orig = btn.textContent;
      btn.disabled = true; btn.textContent = 'Wird gesendet …'; status.textContent = ''; status.className = 'wl-status';
      var httpStatus = 0;
      fetch(API + '/api/warteliste', mitZeit({
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(KENNUNG ? { org: ORG, quelle: QUELLE, kennung: KENNUNG, termin: o.dataset.termin || '', name: name, email: email, website: '' } : { org: ORG, quelle: QUELLE, termin: o.dataset.termin || '', name: name, email: email, website: '' })
      })).then(function (r) { httpStatus = r.status; return r.json().catch(function () { return {}; }); }).then(function (res) {
        if (res && res.ok) {
          writeSent(wlDupKey, res.ticket_id);
          form.innerHTML = '<div class="form-success"><span class="form-success-ic">✓</span><h3>Du stehst auf der Warteliste!</h3><p>Wir melden uns, sobald ein Platz frei wird.' + (res.ticket_id ? ' Vorgang: <b>' + esc(res.ticket_id) + '</b>.' : '') + '</p></div>';
          return;
        }
        var msg = (httpStatus === 429 || (res && res.error === 'too_many_requests'))
          ? 'Zu viele Anfragen. Bitte später erneut versuchen oder anrufen: ' + TEL + '.'
          : 'Das hat nicht geklappt. Bitte erneut versuchen oder anrufen: ' + TEL + '.';
        status.className = 'wl-status is-error'; status.textContent = msg;
        btn.disabled = false; btn.textContent = orig;
      }).catch(function (e) {
        status.className = 'wl-status is-error'; status.textContent = (e && e.name === 'AbortError') ? 'Wir haben keine Antwort erhalten. Ihre Anfrage ist möglicherweise angekommen. Bitte prüfen Sie Ihr Postfach oder rufen Sie uns an, bevor Sie erneut senden. Telefon: ' + TEL : 'Verbindung fehlgeschlagen. Bitte später erneut versuchen oder anrufen: ' + TEL + '.';
        btn.disabled = false; btn.textContent = orig;
      });
    });
  }
  function wireWaitlist() {
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('.waitlist-toggle') : null;
      if (!t) return;
      e.preventDefault();
      ensureWaitlistModal();
      var o = document.getElementById('wlModal');
      o.dataset.termin = t.getAttribute('data-termin') || '';
      o.querySelector('.wl-course').textContent = (t.getAttribute('data-titel') || '') + (t.getAttribute('data-datum') ? ' – ' + t.getAttribute('data-datum') : '');
      // Formular zurücksetzen (falls zuvor abgeschickt)
      var f = o.querySelector('.wl-form'); if (f && f.querySelector('.form-success')) { o.remove(); ensureWaitlistModal(); o = document.getElementById('wlModal'); o.dataset.termin = t.getAttribute('data-termin') || ''; o.querySelector('.wl-course').textContent = (t.getAttribute('data-titel') || '') + (t.getAttribute('data-datum') ? ' – ' + t.getAttribute('data-datum') : ''); }
      o.__opener = t;
      o.hidden = false; document.body.classList.add('wl-open');
      var ni = o.querySelector('input[name="name"]'); if (ni) ni.focus();
    });
  }

  /* ---------- Kundenstimmen / Bewertungen (GET /api/bewertungen) ---------- */
  /* Sterne als SVG (currentColor) statt Textzeichen: gleiche Bedeutung, auf allen Systemen gleiche Form */
  function sternSvg(n, gap) {
    n = Math.max(0, Math.min(5, parseInt(n, 10) || 0));
    var path = 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z';
    var out = '';
    for (var i = 0; i < 5; i++) {
      out += '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="display:inline-block;width:1em;height:1em;vertical-align:-.15em;margin-right:' + gap + '">' +
        '<path d="' + path + '" fill="' + (i < n ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    }
    return out;
  }
  function stars(n) { return sternSvg(n, '2px'); }
  function reviewHTML(b) {
    var meta = [b.quelle, b.datum].filter(Boolean).map(esc).join(' · ');
    var n = parseInt(b.sterne, 10) || 0;
    return '<figure class="review-card"><div class="review-stars" role="img" aria-label="' + n + ' von 5 Sternen">' + stars(n) + '</div>' +
      '<blockquote>' + esc(b.text || '') + '</blockquote>' +
      '<figcaption><b>' + esc(b.name || 'Anonym') + '</b>' + (meta ? '<small>' + meta + '</small>' : '') + '</figcaption></figure>';
  }
  function loadReviews() {
    var el = document.getElementById('reviews-list');
    if (!el) return;
    fetch(API + '/api/bewertungen?org=' + ORG).then(function (r) { return r.json(); }).then(function (data) {
      var list = (data && data.bewertungen) ? data.bewertungen : [];
      if (!list.length) return; // Fallback: Sektion bleibt mit Instagram/Google-CTA sichtbar
      el.innerHTML = list.slice(0, 12).map(reviewHTML).join('');
      el.hidden = false;
    }).catch(function () { /* still: kein Bruch, Fallback-CTA bleibt */ });
  }

  /* ---------- Kurskarten anreichern: nächster Termin + Preis + Verfügbarkeit ---------- */
  function enrichCourseCards() {
    var cards = document.querySelectorAll('.course-card[data-art]');
    if (!cards.length) return;
    fetch(API + '/api/kurse?org=' + ORG + '&ab_datum=' + today()).then(function (r) { return r.json(); }).then(function (data) {
      var all = (data && data.kurse) ? data.kurse : [];
      var byArt = {};
      all.forEach(function (k) { var a = String(k.kursart || ''); (byArt[a] = byArt[a] || []).push(k); });
      Object.keys(byArt).forEach(function (a) { byArt[a].sort(function (x, y) { return String(x.datum || '').localeCompare(String(y.datum || '')); }); });
      Array.prototype.forEach.call(cards, function (card) {
        if (card.querySelector('.course-card-meta')) return;
        var list = [];
        card.getAttribute('data-art').split(',').forEach(function (key) { list = list.concat(byArt[key.trim()] || []); });
        list.sort(function (x, y) { return String(x.datum || '').localeCompare(String(y.datum || '')); });
        var next = list.filter(function (k) { return !k.ausgebucht; })[0] || list[0];
        var meta = document.createElement('div'); meta.className = 'course-card-meta';
        if (next) {
          var voll = !!next.ausgebucht;
          var preis = (next.preis != null && next.preis !== '') ? esc(next.preis) + ' €' : '';
          meta.innerHTML = '<span class="ccm-date">' + fmtRange(next) + '</span>' +
            (preis ? '<span class="ccm-price">' + preis + '</span>' : '') +
            '<span class="ccm-status ' + (voll ? 'is-full' : 'is-free') + '">' + (voll ? 'Warteliste' : 'Termin ansehen / buchen') + '</span>';
        } else {
          meta.innerHTML = '<span class="ccm-inhouse">Inhouse jederzeit buchbar</span>';
        }
        var link = card.querySelector('.text-link');
        if (link) card.insertBefore(meta, link); else card.appendChild(meta);
      });
    }).catch(function () { /* kein Bruch: Karten bleiben ohne Meta */ });
  }

  var UE_MAP = {
    'Erste-Hilfe-Ausbildung': 9, 'Erste-Hilfe-Fortbildung': 9,
    'Erste Hilfe am Kind (Baby/Kleinkind)': 4,
    'Erste-Hilfe-Schulung in Bildungs- und Betreuungseinrichtungen': 9,
    'Reanimation & AED-Training': 4, 'AED-Einweisung': 2,
    'Brandschutzhelfer': 4, 'Evakuierungshelfer': 4, 'Betriebssanitäter Grundausbildung': 72,
    'Betriebssanitäter Aufbaulehrgang': 40, 'Betriebssanitäter Fortbildung': 16,
    'Notfalltraining (Gesundheitswesen)': 4, 'Schulsanitäter-Ausbildung': 16,
    'Sanitätshelfer-Ausbildung': 24, 'Lehrkräfte-Ausbildung (Themenbereich I & II)': 24,
    'Lehrkräfte-Fortbildung': 8
  };
  // Uhrzeit-Dauer-Override in Zeitstunden für Formate, deren Zeitdauer von UE×45min abweicht (Feed/öffentliche Angabe maßgeblich)
  var DUR_H_OVERRIDE = { 'Notfalltraining (Gesundheitswesen)': 4 };
  function fmtDurMin(name) { if (DUR_H_OVERRIDE[name] != null) return DUR_H_OVERRIDE[name] * 60; var ue = UE_MAP[name]; if (ue == null) return 0; var m = ue * 45; if (ue >= 6) m += 45; return m; }
  function fmtHM(mins) { var h = Math.floor(mins / 60) % 24, m = mins % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
  function wireStartzeit() {
    var forms = document.querySelectorAll('form[data-api="inhouse-anfrage"]');
    Array.prototype.forEach.call(forms, function (form) {
      var timeEl = form.querySelector('input[name="wunsch_startzeit"]');
      var hint = form.querySelector('.startzeit-hint');
      if (!timeEl || !hint) return;
      function upd() {
        var v = timeEl.value;
        if (!v) { hint.textContent = ''; return; }
        var checked = Array.prototype.filter.call(form.querySelectorAll('input[name="kursart"]:checked'), function (c) { return fmtDurMin(c.value) > 0; });
        if (!checked.length) { hint.textContent = 'Endzeit richtet sich nach dem gewählten Kursformat.'; return; }
        var mins = Math.max.apply(null, checked.map(function (c) { return fmtDurMin(c.value); }));
        var multiDay = mins > 9 * 60;
        var daily = multiDay ? 8 * 60 : mins;
        var pp = v.split(':'); var start = (+pp[0]) * 60 + (+pp[1]);
        hint.textContent = 'ca. ' + v + '–' + fmtHM(start + daily) + ' Uhr' + (multiDay ? ' · pro Tag (mehrtägig)' : '') + ' – Richtwert';
      }
      timeEl.addEventListener('change', upd); timeEl.addEventListener('input', upd);
      Array.prototype.forEach.call(form.querySelectorAll('input[name="kursart"]'), function (c) { c.addEventListener('change', upd); });
    });
  }

  /* ---------- Testimonials (freigegebene Kundenstimmen mit Logo) — Sektion bleibt verborgen, bis Daten da sind ---------- */
  function testimonialHTML(t) {
    var logo = (t.logo_url || t.logo) ? '<img class="tm-logo" src="' + esc(t.logo_url || t.logo) + '" alt="' + esc(t.firma || 'Kundenlogo') + '" loading="lazy" decoding="async">' : '';
    var who = [t.person, t.rolle].filter(Boolean).map(esc).join(' · ');
    var mon = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
    var dm = /^(\d{4})-(\d{2})/.exec(t.datum || '');
    var datum = dm ? '<time class="tm-date" datetime="' + esc(t.datum) + '">' + mon[parseInt(dm[2], 10) - 1] + ' ' + dm[1] + '</time>' : '';
    var meta = [who, datum].filter(Boolean).join(' · ');
    return '<figure class="testimonial-card">' + logo +
      '<blockquote>' + esc(t.text || '') + '</blockquote>' +
      '<figcaption>' + (t.firma ? '<b>' + esc(t.firma) + '</b>' : '') + (meta ? '<span>' + meta + '</span>' : '') + '</figcaption></figure>';
  }
  function loadTestimonials() {
    var el = document.getElementById('testimonials-list');
    if (!el) return;
    if (!featureOn('testimonials')) return;           // Büro-Schalter: aus, bis erste Firmenstimme freigegeben ist
    fetch(API + '/api/testimonials?org=' + ORG).then(function (r) { return r.json(); }).then(function (data) {
      var list = (data && data.testimonials) ? data.testimonials : [];
      if (!list.length) return;                       // keine Freigaben -> Sektion bleibt aus (nichts erfinden)
      el.innerHTML = list.slice(0, 9).map(testimonialHTML).join('');
      var sec = document.getElementById('testimonials');
      if (sec) sec.hidden = false;
    }).catch(function () { /* Endpoint noch nicht live -> Sektion bleibt aus */ });
  }

  /* ---------- Feature-Flags (schalten Online-Zahlung scharf, ohne Deploy) ---------- */
  var FEATURES = {};
  function featureOn(name) { var v = FEATURES && FEATURES[name]; return v === true || v === 'true'; }
  function loadFeatures() {
    return fetch(API + '/api/features?org=' + ORG).then(function (r) { return r.json(); })
      .then(function (f) { FEATURES = f || {}; }).catch(function () { FEATURES = {}; });
  }

  /* Online-Buchung: Der Klick auf "Buchen" führt auf die Buchungsseite der Kurssoftware
     (buchungs_url, /buchen). Das frühere Modal "Kurs buchen & bezahlen" schickte name/email
     nur verschachtelt (teilnehmer[]) und ohne datenschutz_akzeptiert/agb_akzeptiert/geburtsdatum
     an /api/kurs-buchung — der Server lehnt das immer ab (invalid_input, feld=email). /buchen
     nutzt denselben Endpunkt vollständig und kennt Zahlerart, Absage und Ausbuchung. */

  function init() { loadTermine(); wireForms(); wireWaitlist(); loadReviews(); enrichCourseCards(); wireStartzeit(); loadFeatures().then(loadTestimonials); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
// Feste Buchungslinks zur Software ergänzen (nur mit gültiger Kennung)
(function () { if (!/[?&]quelle=ads-[wdpb](?:&|$)/.test(location.search)) return; function run() { var k = /[?&]quelle=(ads-[wdpb])(?:&|$)/.exec(location.search)[1]; Array.prototype.forEach.call(document.querySelectorAll('a[href*="software-wippermann.de/buchen"]'), function (a) { var u = a.getAttribute('href'); if (u.indexOf('kennung=') === -1) a.setAttribute('href', u + (u.indexOf('?') > -1 ? '&' : '?') + 'kennung=' + k); }); } if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run(); })();
