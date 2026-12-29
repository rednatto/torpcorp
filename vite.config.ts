import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'src',
  // Relative addresses, so the site can live in a subfolder on any host.
  base: './',
  plugins: [svelte()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rolldownOptions: { input: { kassan: 'src/kassan/index.html' } },
  },
  test: { include: ['**/*.test.ts'] },
});
