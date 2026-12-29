import { strFromU8, unzipSync, zipSync, type Zippable } from 'fflate';

export type Fil = {
  data: Uint8Array<ArrayBuffer>;
  /** Last changed, in milliseconds since 1970. */
  andrad: number;
};
/** File contents by path, with `/` between folders. */
export type Filer = Map<string, Fil>;

/** 1980–2099 is what the zip format can express. */
const TIDIGAST = new Date(1980, 0, 2).getTime();

export function packa(filer: Filer): Uint8Array<ArrayBuffer> {
  const innehall: Zippable = {};
  for (const [namn, { data, andrad }] of [...filer].toSorted(([a], [b]) => (a < b ? -1 : 1))) {
    const komprimerad = /\.(jpe?g|png|heic|heif|webp|pdf|zip)$/i.test(namn);
    innehall[namn] = [data, { mtime: Math.max(andrad, TIDIGAST), level: komprimerad ? 0 : 6 }];
  }
  return zipSync(innehall);
}

const CRC_TABELL = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});

function crc32(data: Uint8Array): number {
  let crc = ~0;
  for (const byte of data) crc = (crc >>> 8) ^ CRC_TABELL[(crc ^ byte) & 0xff]!;
  return ~crc >>> 0;
}

type Post = { namn: string; crc: number; andrad: number };

/** fflate neither verifies checksums nor exposes modification times, so both are read here. */
function lasKatalog(zip: Uint8Array): Post[] {
  const vy = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let slut = zip.length - 22;
  while (slut >= 0 && vy.getUint32(slut, true) !== 0x06054b50) slut--;
  if (slut < 0) throw new Error('Filen är inte en hel zip-fil');
  const poster: Post[] = [];
  let o = vy.getUint32(slut + 16, true);
  for (let i = 0; i < vy.getUint16(slut + 10, true); i++) {
    if (vy.getUint32(o, true) !== 0x02014b50) throw new Error('Zip-filens innehållsförteckning är skadad');
    const utf8 = (vy.getUint16(o + 8, true) & 0x800) !== 0;
    const [tid, dag] = [vy.getUint16(o + 12, true), vy.getUint16(o + 14, true)];
    const namnlangd = vy.getUint16(o + 28, true);
    poster.push({
      namn: strFromU8(zip.subarray(o + 46, o + 46 + namnlangd), !utf8),
      crc: vy.getUint32(o + 16, true),
      andrad: new Date(
        (dag >> 9) + 1980, ((dag >> 5) & 15) - 1, dag & 31, tid >> 11, (tid >> 5) & 63, (tid & 31) * 2,
      ).getTime(),
    });
    o += 46 + namnlangd + vy.getUint16(o + 30, true) + vy.getUint16(o + 32, true);
  }
  return poster;
}

/** Throws when the zip is damaged. Folders and hidden files, such as macOS metadata, are left out. */
export function packaUpp(zip: Uint8Array): Filer {
  const katalog = lasKatalog(zip);
  const innehall = unzipSync(zip);
  const filer: Filer = new Map();
  for (const { namn, crc, andrad } of katalog) {
    if (namn.endsWith('/') || namn.split('/').some((del) => del.startsWith('.') || del === '__MACOSX')) continue;
    const data = innehall[namn];
    if (!data || crc32(data) !== crc) throw new Error(`Filen ${namn} i zip-filen är skadad`);
    filer.set(namn, { data: new Uint8Array(data), andrad });
  }
  return filer;
}
