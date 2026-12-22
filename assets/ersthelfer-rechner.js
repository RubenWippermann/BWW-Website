/* Ersthelfer-Rechner nach DGUV Vorschrift 1 § 26 (ohne externe Bibliotheken) */
(function (g) {
  function ersthelferMindestzahl(anwesende, betriebsart) {
    var n = Math.floor(Number(anwesende));
    if (!(n >= 2)) return 0;
    if (n <= 20) return 1;
    var prozent = betriebsart === 'verwaltung' ? 5 : 10;
    return Math.ceil((n * prozent) / 100);
  }
  g.ersthelferMindestzahl = ersthelferMindestzahl;
  if (typeof document === 'undefined') return;
  var form = document.getElementById('eh-rechner');
  if (!form) return;
  form.hidden = false;
  var out = document.getElementById('eh-ergebnis');
  function rechne(e) {
    if (e) e.preventDefault();
    var n = form.elements.anwesende.value;
    var art = form.elements.betriebsart.value;
    var z = ersthelferMindestzahl(n, art);
    out.textContent = Number(n) >= 2
      ? 'Mindestens ' + z + (z === 1 ? ' Ersthelfer' : ' Ersthelfende') + ' bei ' + Math.floor(n) + ' gleichzeitig Anwesenden.'
      : 'Unter 2 Anwesenden schreibt § 26 keine Mindestzahl vor.';
  }
  form.addEventListener('submit', rechne);
  form.addEventListener('change', rechne);
})(typeof window !== 'undefined' ? window : globalThis);
