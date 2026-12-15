export const prerender = true;
import type { APIRoute } from 'astro';
import { publicSite, publicPaths, siteOrigin } from '../lib/production';

export const GET: APIRoute = ({ url }) => {
  if (!publicSite(url)) return new Response(null, { status: 404 });
  const list = publicPaths.map((path) => `<url><loc>${siteOrigin}${path}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
