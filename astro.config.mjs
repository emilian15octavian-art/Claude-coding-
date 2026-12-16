// @ts-check
import { defineConfig } from 'astro/config';

// The public address of the site. Change SITE_URL (Cloudflare build variable) if you move to a custom domain later.
const site = process.env.SITE_URL || 'https://bleedingdebts316.com';

export default defineConfig({
  site,
  output: 'static',
  outDir: process.env.OUT_DIR || 'dist',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'auto', assets: '_astro' },
  compressHTML: true,
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' }, // QoL 16 Dec: next page loads on hover/touch; Astro skips it on Save-Data and 2G
  image: { responsiveStyles: false, domains: ['i.ytimg.com'] },
  vite: { build: { assetsInlineLimit: 0 } },
});
