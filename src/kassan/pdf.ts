import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from 'pdfjs-dist';
import type { Fil } from '../core/zip.ts';
import type { Textbit } from './hitta-belopp.ts';

export type Pdfsida = { page: PDFPageProxy; viewport: PageViewport };

/** The legacy build also runs in Safari and Firefox versions a few years old. Loaded only when needed. */
export async function oppnaPdf(
  data: Fil['data'],
  resurser: string,
  worker = `${resurser}pdf.worker.js`,
): Promise<PDFDocumentProxy> {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  GlobalWorkerOptions.workerSrc = worker;
  return getDocument({
    // The buffer is handed over to the worker, so it gets a copy.
    data: data.slice(),
    cMapUrl: `${resurser}cmaps/`,
    standardFontDataUrl: `${resurser}standard_fonts/`,
    wasmUrl: `${resurser}wasm/`,
    iccUrl: `${resurser}iccs/`,
    // The page's Content-Security-Policy does not cover fetches made by the worker.
    useWorkerFetch: false,
  }).promise;
}

/** The text of a page in the coordinates of the viewport. Rotated text is left out. */
export async function textbitar({ page, viewport }: Pdfsida): Promise<Textbit[]> {
  const { items } = await page.getTextContent();
  return items.flatMap((item) => {
    if (!('str' in item)) return [];
    const [a, b, , , e, f] = item.transform as number[];
    const [x, bas] = viewport.convertToViewportPoint(e!, f!) as [number, number];
    const [x2, bas2] = viewport.convertToViewportPoint(e! + a!, f! + b!) as [number, number];
    if (x2 <= x || Math.abs(bas2 - bas) > 0.01 * (x2 - x)) return [];
    const height = item.height * viewport.scale;
    return [{ str: item.str, x, y: bas - height, width: item.width * viewport.scale, height }];
  });
}

/** The text of a PDF line by line, or null when there is none, as in a scan. */
export async function pdftext(data: Fil['data'], resurser: string, worker?: string): Promise<string | null> {
  const pdf = await oppnaPdf(data, resurser, worker);
  try {
    let text = '';
    for (let nr = 1; nr <= pdf.numPages; nr++) {
      const { items } = await (await pdf.getPage(nr)).getTextContent();
      for (const item of items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ');
      text += '\n';
    }
    return /\p{L}{3}/u.test(text) ? text.replace(/ {2,}/g, ' ').trim() : null;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export const pdfresurser = (): string => new URL('../pdfjs/', document.baseURI).href;
