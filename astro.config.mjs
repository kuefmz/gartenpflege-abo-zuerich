import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

export default defineConfig({
  site: 'https://gartenpflege-abo-zuerich.ch',
  output: 'server',
  adapter: vercel(),
  trailingSlash: 'always',
  security: { checkOrigin: true }
});
