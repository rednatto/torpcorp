import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Serves PDF.js's worker, character maps, fonts and decoders from `pdfjs/` on the same site. The
 * worker is named .js because some static hosts send .mjs with a type that browsers refuse.
 */
function pdfjsresurser(): Plugin {
  const paket = dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')));
  const kalla = (namn: string) =>
    join(paket, namn === 'pdf.worker.js' ? 'legacy/build/pdf.worker.min.mjs' : namn);
  const mappar = ['cmaps', 'standard_fonts', 'wasm', 'iccs'];
  return {
    name: 'pdfjsresurser',
    configureServer(server) {
      server.middlewares.use('/pdfjs', async (req, res, next) => {
        const namn = decodeURIComponent(req.url!.split('?')[0]!.slice(1));
        if (namn.includes('..') || !(namn === 'pdf.worker.js' || mappar.includes(namn.split('/')[0]!))) return next();
        try {
          const data = await readFile(kalla(namn));
          if (namn.endsWith('.js')) res.setHeader('Content-Type', 'text/javascript');
          if (namn.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
          res.end(data);
        } catch {
          next();
        }
      });
    },
    async generateBundle() {
      const filer = (await Promise.all(mappar.map(async (m) => (await readdir(join(paket, m))).map((f) => `${m}/${f}`)))).flat();
      for (const namn of ['pdf.worker.js', ...filer]) {
        this.emitFile({ type: 'asset', fileName: `pdfjs/${namn}`, source: await readFile(kalla(namn)) });
      }
    },
  };
}

export default defineConfig({
  root: 'src',
  // Relative addresses, so the site can live in a subfolder on any host.
  base: './',
  plugins: [svelte({ configFile: false }), pdfjsresurser()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rolldownOptions: { input: { kassan: 'src/kassan/index.html', kvitto: 'src/kvitto/index.html' } },
  },
  test: { include: ['**/*.test.ts'] },
});
