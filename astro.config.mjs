import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';

const launchReady = process.env.PUBLIC_LAUNCH_READY === 'true';
export default defineConfig({
  site: 'https://gartenpflege-abo-zuerich.ch',
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  integrations: [sitemap({ filter: (page) => launchReady && !page.includes('/api/') })],
  trailingSlash: 'always',
  security: { checkOrigin: true }
});
