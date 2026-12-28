// T-2009: Die Adresse steht schon im HTML so, wie das Skript sie aus dem Feed einsetzt; sonst springt die Zeile bei 1280 px.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const h = readFileSync(new URL('../kurse/offene-kurse-worbis/index.html', import.meta.url), 'utf8');
test('Veranstaltungsort im HTML gleich der Adresse der ausgezeichneten Termine', () => {
  const strasse = h.match(/"streetAddress": "([^"]+)"/)[1], plz = h.match(/"postalCode": "(\d+)"/)[1], ort = h.match(/"addressLocality": "([^"]+)"/)[1];
  assert.equal(h.match(/<span id="venue-adr">([^<]*)</)[1], `${strasse}, ${plz} ${ort}`);
});
