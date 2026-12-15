import { defineMiddleware } from 'astro:middleware';
import { productionReady } from './lib/production';

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  if (productionReady(context.url)) return response;
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
});
