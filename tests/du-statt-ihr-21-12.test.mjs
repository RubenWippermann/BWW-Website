// Du statt ihr (Ruben 21.12.): Kunden werden einzeln geduzt, keine ihr/euch/euer-Anrede
// im gebauten HTML außerhalb der Rechtstexte. Prüft vor allem den Abschlussblock über
// „Kurs in deiner Nähe“ („Bring dein Wissen in die Praxis“).
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = join(dirname(fileURLToPath(import.meta.url)), "..");
const RECHT = /^(impressum|datenschutz|agb|agb-fassung|widerruf|barrierefreiheit)(\/|\.html$)/;
function walk(d, out = []) { for (const n of readdirSync(d)) { if (n === ".git" || n === "node_modules" || n === "tests") continue; const p = join(d, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; }
const klartext = (s) => s.replace(/<(script|style)\b(?![^>]*ld\+json)[^>]*>[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

export function ihrTreffer(text) {
  const re = /\b(euch|[Ee]uer|[Ee]ure[mnrs]?|Bringt euer|Findet den)\b|\b(?!mit\b)\w+t ihr\b(?! (?:erhalten|Wille|Wissen)\b)|\bIhr [a-zäöü]\w*t\b/g;
  return [...text.matchAll(re)].map((m) => m[0]);
}

const dateien = walk(SITE).filter((f) => { const r = relative(SITE, f); return !RECHT.test(r) && /\.html$/.test(r); });

test("Abschlussblock über dem Kurs-Kasten duzt", () => {
  let n = 0;
  for (const f of dateien) {
    const t = readFileSync(f, "utf8");
    const m = t.match(/<section class="section home-final">[\s\S]*?<\/section>/);
    if (!m || !/Wissen in die Praxis/.test(m[0])) continue;
    n++;
    assert.deepEqual(ihrTreffer(klartext(m[0])), [], relative(SITE, f));
    assert.match(m[0], /Bring dein Wissen in die Praxis/, relative(SITE, f));
  }
  assert.ok(n > 200, `nur ${n} Abschlussblöcke gefunden`);
});

test("gebautes HTML: keine ihr/euch/euer-Anrede außerhalb der Rechtstexte", () => {
  const fehler = [];
  for (const f of dateien) for (const p of ihrTreffer(klartext(readFileSync(f, "utf8")))) fehler.push(`${relative(SITE, f)}: ${p}`);
  assert.deepEqual(fehler, [], fehler.slice(0, 20).join("\n"));
});

test("Rot-Kontrolle: Wächter erkennt ihr-Anrede", () => {
  assert.ok(ihrTreffer("Bringt euer Wissen in die Praxis. Findet den Kurs bei euch.").length >= 3);
  assert.equal(ihrTreffer("Bring dein Wissen in die Praxis. Die Qualifikation bleibt ihr erhalten.").length, 0);
});
