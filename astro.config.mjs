// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import { contact, personal } from './src/data/contact.js';

// The one setting for where the site lives. Everything else (site, base, links,
// assets) follows from it. SITE_URL overrides it for a single build:
//   SITE_URL=https://arcanovisuri.ai npm run build
const address = new URL(process.env.SITE_URL || 'https://brainy-bots.github.io/arcane-website');

// PREVIEW=1 allows a local look at the build for the new domain before that.
const open = [contact, ...Object.values(personal)].filter((a) => !a.confirmed).map((a) => a.email);
if (address.hostname === 'arcanovisuri.ai' && open.length && !process.env.PREVIEW) {
  throw new Error(`Not confirmed yet: ${open.join(', ')}. See src/data/contact.js.`);
}

// https://astro.build/config
export default defineConfig({
  site: address.origin,
  base: address.pathname,
  trailingSlash: 'always',
  vite: {
    plugins: [tailwindcss()]
  }
});
