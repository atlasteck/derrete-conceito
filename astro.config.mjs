import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://derrete-conceito.vercel.app',
  compressHTML: true,
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    build: {
      // Three.js is large but must not be split into a waterfall of chunks
      chunkSizeWarningLimit: 800,
    },
  },
});