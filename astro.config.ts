import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { site } from './src/config/site';
import launchChecks from './src/integrations/launch-checks';

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  site: site.url,
  output: 'static',
  // Pages serves /tests.html at /tests (no redirect hop); /tests/ would 308 to /tests.
  trailingSlash: 'never',
  build: {
    format: 'file',
  },
  i18n: {
    locales: ['en'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({
      // /go/* are click-counting redirects, not content.
      filter: (page) => !new URL(page).pathname.startsWith('/go/'),
    }),
    launchChecks(),
  ],
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Never inline scripts: the CSP is script-src 'self' (no 'unsafe-inline'), so every
      // script must be an external file. See public/_headers.
      assetsInlineLimit: 0,
    },
  },
});
