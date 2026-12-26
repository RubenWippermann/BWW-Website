/* Illustrations-Filme: das Standbild bleibt die Grundlage, der Film liegt deckungsgleich darüber.
   Ohne JS, mit reduzierter Bewegung oder Datensparmodus wird kein Video geladen. */
(function () {
  "use strict";
  var mm = window.matchMedia, cn = navigator.connection;
  /* dunkel: Die Filme haben einen weißen Grund, dort bleibt die freigestellte Zeichnung stehen */
  if (!mm || mm("(prefers-reduced-motion: reduce)").matches || mm("(prefers-color-scheme: dark)").matches || (cn && cn.saveData) || !("IntersectionObserver" in window)) return;

  Array.prototype.forEach.call(document.querySelectorAll("img[data-film]"), function (img) {
    var box = document.createElement("span");
    box.className = "film";
    img.parentNode.insertBefore(box, img);
    box.appendChild(img);

    var io = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting) { if (box.v) box.v.pause(); return; }
      if (box.failed) return; if (!box.v) build(); else if (!box.stopped) box.v.play();
    }, { threshold: 0.35 });
    io.observe(box);

    function build() {
      var v = box.v = document.createElement("video");
      v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
      /* Attribute zusätzlich setzen: iOS/Android starten stumme Filme nur mit muted + playsinline im Markup (Layout 20.12.) */
      v.setAttribute("autoplay", ""); v.setAttribute("muted", ""); v.setAttribute("loop", ""); v.setAttribute("playsinline", "");
      v.setAttribute("aria-hidden", "true"); v.tabIndex = -1;
      v.src = img.getAttribute("data-film");
      v.addEventListener("error", function () { box.removeChild(v); });
      var b = document.createElement("button");
      b.type = "button"; b.className = "film-toggle";
      function label() { b.setAttribute("aria-label", box.stopped ? "Animation abspielen" : "Animation anhalten"); b.classList.toggle("is-paused", !!box.stopped); }
      b.addEventListener("click", function () { box.stopped = !box.stopped; if (box.stopped) v.pause(); else v.play(); label(); });
      v.addEventListener("playing", function () { box.classList.add("film-on"); if (!b.parentNode) { box.appendChild(b); label(); } }, { once: true });
      box.appendChild(v);
      var p = v.play(); if (p) p.catch(function () { /* Start abgelehnt (z. B. Stromsparmodus): Video entfernen, das Standbild bleibt, kein Knopf */ if (v.parentNode) box.removeChild(v); box.v = null; box.failed = true; });
    }
  });
})();
