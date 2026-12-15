import type { APIRoute } from 'astro';
import { productionReady, siteOrigin } from '../lib/production';

// Let crawlers see the noindex meta/header on preview HTML.
export const GET: APIRoute = ({ url }) => new Response(productionReady(url)
  ? `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${siteOrigin}/sitemap.xml\n`
  : 'User-agent: *\nAllow: /\nDisallow: /api/\n',
  { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
