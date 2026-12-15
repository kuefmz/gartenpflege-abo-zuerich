import type { APIRoute } from 'astro';
export const GET: APIRoute = () => new Response(import.meta.env.PUBLIC_LAUNCH_READY === 'true' ? `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://gartenpflege-abo-zuerich.ch/sitemap-index.xml\n` : `User-agent: *\nDisallow: /\n`, {headers:{'Content-Type':'text/plain; charset=utf-8'}});
