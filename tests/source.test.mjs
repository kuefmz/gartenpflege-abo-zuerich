import test from 'node:test';
import assert from 'node:assert/strict';
import { productionReady } from '../src/lib/production.ts';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
test('homepage exact SEO title and H1', () => {const s=read('src/pages/index.astro');assert.match(s,/Gartenpflege Abo Zürich \| Regelmässiger Gartenunterhalt/);assert.match(s,/Gartenpflege im Jahresabo für Privatgärten in Zürich/);});
test('no unverified locations and no fake structured data', () => {for (const f of ['src/pages/index.astro','src/pages/leistungen.astro','src/pages/kosten.astro']) {const s=read(f);assert.doesNotMatch(s,/Küsnacht|Zollikon|Meilen|LocalBusiness|AggregateRating/);}});
test('preview stays gated without approved legal and storage configuration', () => {
  assert.equal(productionReady(new URL('https://garden-preview.vercel.app/')), false);
  assert.match(read('src/pages/offerte.astro'), /productionReady\(Astro.url\)/);
  assert.match(read('src/pages/api/enquiry.ts'), /productionReady\(url\)/);
});
test('server acknowledges only after the Apps Script result succeeds', () => {
  const source = read('src/pages/api/enquiry.ts');
  assert.ok(source.indexOf('await forwardEnquiry') < source.indexOf('result.ok === true'));
  assert.doesNotMatch(source, /upstash|rehomeo|process\.env/i);
});
test('page set and canonical',()=>{for(const p of ['index','leistungen','kosten','offerte','datenschutz','impressum']) assert.match(read(`src/pages/${p}.astro`),/import Base/);assert.match(read('src/layouts/Base.astro'),/rel="canonical"/);});
