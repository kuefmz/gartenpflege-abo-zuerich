import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
test('homepage exact SEO title and H1', () => {const s=read('src/pages/index.astro');assert.match(s,/Gartenpflege Abo Zürich \| Regelmässiger Gartenunterhalt/);assert.match(s,/Gartenpflege im Jahresabo für Privatgärten in Zürich/);});
test('no unverified locations and no fake structured data', () => {for (const f of ['src/pages/index.astro','src/pages/leistungen.astro','src/pages/kosten.astro']) {const s=read(f);assert.doesNotMatch(s,/Küsnacht|Zollikon|Meilen|LocalBusiness|AggregateRating/);}});
test('preview form disabled unless both flags enable it',()=>{const s=read('src/pages/offerte.astro');assert.match(s,/ENABLE_ENQUIRIES === 'true' && import.meta.env.PUBLIC_LAUNCH_READY === 'true'/);});
test('server stores before confirming and has no partner forward',()=>{const s=read('src/pages/api/enquiry.ts');assert.ok(s.indexOf('await redis.set(`garden:enquiry:')<s.indexOf('return respond(201'));assert.doesNotMatch(s,/rehomeo\.ch/);});
test('page set and canonical',()=>{for(const p of ['index','leistungen','kosten','offerte','datenschutz','impressum']) assert.match(read(`src/pages/${p}.astro`),/import Base/);assert.match(read('src/layouts/Base.astro'),/rel="canonical"/);});
