export const prerender = true;
import type { APIRoute } from 'astro';
import { publicSite, siteOrigin } from '../lib/production';

export const GET: APIRoute = ({ url }) => {
  if (!publicSite(url)) return new Response(null, { status: 404 });
  return new Response(`# Gartenpflege Abo Zürich

> Deutschschweizer Informationen zur regelmässigen Pflege von Privatgärten und zur Vorbereitung einer unverbindlichen Anfrage. Kein eigener Gartenbaubetrieb.

- [Leistungen](${siteOrigin}/leistungen/): Arbeiten und saisonale Gartenpflege.
- [Kosten und Planung](${siteOrigin}/kosten/): Faktoren, die eine Offerte beeinflussen.
- [Anfrage](${siteOrigin}/offerte/): Angaben zu Garten und Pflegebedarf.
- [Gartenpflege-Kalender](${siteOrigin}/gartenpflege-kalender/): Saisonale Aufgaben.\n- [Gartenunterhalt-Kosten](${siteOrigin}/gartenunterhalt-kosten/): Offerten vergleichen.\n- [Rasenpflege](${siteOrigin}/rasenpflege/): Pflegeplan für Rasenflächen.\n- [Impressum](${siteOrigin}/impressum/): Betreiberangaben.
`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
