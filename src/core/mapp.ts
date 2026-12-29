import { z } from 'zod';
import { kontrollera } from './kontroll.ts';
import { Installningar, Post, type Data, type Underlag } from './schema.ts';
import type { Filer } from './zip.ts';

export const INSTALLNINGAR = 'installningar.json';
export const LASMIG = 'LASMIG.md';
export const postfil = (id: string): string => `poster/${id}.json`;
export const underlagsfil = (fil: string): string => `underlag/${fil}`;

export const tillJson = (varde: unknown): string => `${JSON.stringify(varde, null, 2)}\n`;

export class Datafel extends Error {
  readonly fel: string[];
  constructor(fel: string[]) {
    super(fel.join('\n'));
    this.fel = fel;
  }
}

/** Problems found by a schema, one per line, with the path to the value. */
export const beskrivFel = (fel: z.ZodError): string[] =>
  fel.issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message));

function tolkaFil<T>(schema: z.ZodType<T>, sokvag: string, text: string, fel: string[]): T | undefined {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    fel.push(`${sokvag}: filen är inte giltig JSON`);
    return undefined;
  }
  const svar = schema.safeParse(json);
  if (svar.success) return svar.data;
  fel.push(...beskrivFel(svar.error).map((f) => `${sokvag}: ${f}`));
  return undefined;
}

/** Reads `installningar.json` and `poster/*.json`; other paths are ignored. Throws `Datafel`. */
export function tolkaData(texter: ReadonlyMap<string, string>): Data {
  const fel: string[] = [];
  const installningstext = texter.get(INSTALLNINGAR);
  if (installningstext === undefined) throw new Datafel([`${INSTALLNINGAR} saknas`]);
  const installningar = tolkaFil(Installningar, INSTALLNINGAR, installningstext, fel);
  const poster: Post[] = [];
  for (const [sokvag, text] of texter) {
    if (!arPostfil(sokvag)) continue;
    const post = tolkaFil(Post, sokvag, text, fel);
    if (!post) continue;
    if (postfil(post.id) !== sokvag) fel.push(`${sokvag}: filnamnet stämmer inte med id ${post.id}`);
    poster.push(post);
  }
  if (!installningar || fel.length) throw new Datafel(fel);
  const data = { installningar, poster };
  const korsfel = kontrollera(data);
  if (korsfel.length) throw new Datafel(korsfel.map((f) => (f.post ? `${postfil(f.post)}: ${f.text}` : f.text)));
  return data;
}

export const arPostfil = (sokvag: string): boolean => /^poster\/[^/]+\.json$/.test(sokvag);

/** The files that are the source of truth, except the bills. */
export const dataTillTexter = ({ installningar, poster }: Data): Map<string, string> =>
  new Map([
    [INSTALLNINGAR, tillJson(installningar)],
    ...poster.map((p) => [postfil(p.id), tillJson(p)] as const),
  ]);

export async function sha256(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const summa = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(summa), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const allaUnderlag = ({ poster }: Data): Underlag[] =>
  poster.flatMap((p) => (p.typ === 'kostnad' ? p.underlag : []));

/** True when the files are a full export and not a receipt. */
export const arFullExport = (filer: Filer): boolean => rotmapp(filer) !== null;

/** The export may have been zipped again with an outer folder, as Finder does. */
function rotmapp(filer: Filer): string | null {
  const traffar = [...filer.keys()].filter((n) => n === INSTALLNINGAR || n.endsWith(`/${INSTALLNINGAR}`));
  const kortast = traffar.toSorted((a, b) => a.length - b.length)[0];
  return kortast === undefined ? null : kortast.slice(0, -INSTALLNINGAR.length);
}

/** Validates everything in an export, bills included. Throws `Datafel` with all problems found. */
export async function tolkaExport(export_: Filer): Promise<{ data: Data; filer: Filer }> {
  const rot = rotmapp(export_);
  if (rot === null) throw new Datafel([`Zip-filen saknar ${INSTALLNINGAR}`]);
  const filer: Filer = new Map();
  for (const [namn, fil] of export_) {
    if (namn.startsWith(rot)) filer.set(namn.slice(rot.length), fil);
  }
  const avkodare = new TextDecoder();
  const data = tolkaData(
    new Map(
      [...filer].filter(([n]) => n === INSTALLNINGAR || arPostfil(n)).map(([n, f]) => [n, avkodare.decode(f.data)]),
    ),
  );
  const fel: string[] = [];
  for (const { fil, sha256: vantad } of allaUnderlag(data)) {
    const underlag = filer.get(underlagsfil(fil));
    if (!underlag) fel.push(`${underlagsfil(fil)} saknas`);
    else if ((await sha256(underlag.data)) !== vantad) fel.push(`${underlagsfil(fil)} är inte samma fil som när den sparades`);
  }
  if (fel.length) throw new Datafel(fel);
  return { data, filer };
}
