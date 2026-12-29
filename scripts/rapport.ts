// Regenerates resultat/ in a data folder and writes a zip of everything next to the folder:
//   node scripts/rapport.ts <folder> [current month, YYYY-MM]
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import { lokaltDatum, manadAv } from '../src/core/datum.ts';
import { tolkaExport } from '../src/core/mapp.ts';
import { Manad } from '../src/core/schema.ts';
import { packa, type Filer } from '../src/core/zip.ts';
import { resultatfiler } from '../src/rapport/filer.ts';

const [mappArg, manadArg] = process.argv.slice(2);
if (!mappArg) throw new Error('Ange en datamapp: node scripts/rapport.ts <mapp> [ÅÅÅÅ-MM]');
const mapp = resolve(mappArg);
const manad = Manad.parse(manadArg ?? manadAv(lokaltDatum(new Date())));

const filer: Filer = new Map();
for (const e of await readdir(mapp, { recursive: true, withFileTypes: true })) {
  const sokvag = join(e.parentPath, e.name);
  const namn = relative(mapp, sokvag).split(sep).join('/');
  if (!e.isFile() || namn.split('/').some((d) => d.startsWith('.')) || namn.startsWith('resultat/')) continue;
  filer.set(namn, { data: new Uint8Array(await readFile(sokvag)), andrad: (await stat(sokvag)).mtimeMs });
}

const { data } = await tolkaExport(filer);
await mkdir(join(mapp, 'resultat'), { recursive: true });
for (const [namn, text] of resultatfiler(data, manad)) {
  await writeFile(join(mapp, namn), text);
  filer.set(namn, { data: new TextEncoder().encode(text), andrad: Date.now() });
  if (namn.endsWith('.html')) console.log(join(mapp, namn));
}
const zip = join(mapp, '..', `${basename(mapp)}.zip`);
await writeFile(zip, packa(filer));
console.log(zip);
