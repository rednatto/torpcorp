import type { Ore } from './schema.ts';

const NBSP = '\u00a0';

/** `1 234,50` with non-breaking spaces; the öre are left out when they are zero, unless `alltidOre`. */
export function formateraOre(ore: Ore, { alltidOre = false } = {}): string {
  const abs = Math.abs(ore);
  const kronor = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+$)/g, NBSP);
  const rest = abs % 100;
  const decimaler = rest || alltidOre ? `,${String(rest).padStart(2, '0')}` : '';
  return `${ore < 0 ? '\u2212' : ''}${kronor}${decimaler}`;
}

export const formateraKr = (ore: Ore): string => `${formateraOre(ore)}${NBSP}kr`;

export const formateraProcent = (kvot: number | null): string =>
  kvot === null ? '–' : `${Math.round(kvot * 100)}${NBSP}%`;
