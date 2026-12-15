import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';

const launchReady = process.env.PUBLIC_LAUNCH_READY === 'true';
export default defineConfig({
  site: 'https://gartenpflege-abo-zuerich.ch',
  output: 'static',
  adapter: vercel(),
  integrations: [sitemap({ filter: (page) => launchReady && !page.includes('/api/') })],
  trailingSlash: 'always',
  security: { checkOrigin: true }
});
