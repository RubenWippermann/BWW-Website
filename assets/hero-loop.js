/* Hero-Loop (T-1641): startet erst im Sichtfeld und nach load, pausiert ausserhalb; nicht bei prefers-reduced-motion, saveData oder 2g (dann bleibt das Standbild). Stumm, mit Pause-Knopf. */
(function(){var v=document.querySelector("video.hero-loop-video");if(!v)return;
var m=window.matchMedia,c=navigator.connection||{};
if(!window.IntersectionObserver||(m&&m("(prefers-reduced-motion: reduce)").matches)||c.saveData||/(^|slow-)2g$/.test(c.effectiveType||""))return;
var box=v.parentElement,b=document.createElement("button"),stop=false;
b.type="button";b.className="hero-loop-pause";b.setAttribute("aria-label","Video pausieren");b.setAttribute("data-state","play");b.hidden=true;box.appendChild(b);
function play(){v.muted=true;if(!v.getAttribute("src"))v.src=v.getAttribute("data-src");var p=v.play();if(p&&p.catch)p.catch(function(){})}
v.addEventListener("playing",function(){v.hidden=false;b.hidden=false});
b.addEventListener("click",function(){stop=!v.paused;if(stop)v.pause();else play();b.setAttribute("aria-label",stop?"Video abspielen":"Video pausieren");b.setAttribute("data-state",stop?"pause":"play")});
function arm(){new IntersectionObserver(function(e){if(!e[0].isIntersecting)v.pause();else if(!stop)play()},{threshold:.25}).observe(box)}
if(document.readyState==="complete")arm();else addEventListener("load",arm);})();
