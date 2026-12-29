import type { Installningar, Post } from './schema.ts';

/** For costs that nobody has sorted yet. */
export const OVRIGT = { id: 'ovrigt', namn: 'Övrigt' };

/** Where a new pot starts, and what Kvitto suggests. */
export const STANDARDKATEGORIER = [
  { id: 'el', namn: 'El' },
  { id: 'vatten', namn: 'Vatten och avlopp' },
  { id: 'sopor', namn: 'Sopor' },
  { id: 'forsakring', namn: 'Försäkring' },
  { id: 'vag', namn: 'Väg' },
  { id: 'drivmedel', namn: 'Drivmedel' },
  { id: 'underhall', namn: 'Underhåll' },
  { id: 'skog', namn: 'Skog' },
  { id: 'fastighetsavgift', namn: 'Fastighetsavgift' },
  OVRIGT,
];

/** Adds the category Övrigt to the settings when a post uses it and it is not there. */
export function medOvrigt(installningar: Installningar, poster: Post[]): Installningar {
  const finns = installningar.kategorier.some((k) => k.id === OVRIGT.id);
  const behovs = poster.some((p) => p.typ === 'kostnad' && p.delar.some((d) => d.kategori === OVRIGT.id));
  return behovs && !finns ? { ...installningar, kategorier: [...installningar.kategorier, OVRIGT] } : installningar;
}
