// @ts-check
import { defineConfig } from 'astro/config';

// ShipPipe: static Astro build on Cloudflare Pages (output: dist), served at pipe.sujikumar.com.
export default defineConfig({
  site: 'https://pipe.sujikumar.com',
  output: 'static',
  outDir: './dist',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  trailingSlash: 'ignore',
});
