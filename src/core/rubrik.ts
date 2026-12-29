import type { Kostnad } from './schema.ts';

/** What a cost is called in lists: what it is for, or else the supplier. */
export const kostnadsrubrik = ({ notering, leverantor }: Pick<Kostnad, 'notering' | 'leverantor'>): string =>
  notering?.trim().split('\n')[0]!.trim() || leverantor;
