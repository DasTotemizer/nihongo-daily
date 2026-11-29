import type { GlossEntry } from '@/content/types';
import { glossKey } from '@/content/words';
import glossary from '@/generated/glossary.json';

const G = glossary as unknown as Record<string, GlossEntry>;
const TRAILING_MARKS = /[?？!！。、～〜]+$/;

/** The glossary entry for a word, or null. In prose, entries marked sentence-only are left out. */
export function lookupWord(surface: string, reading: string, prose = false): { key: string; entry: GlossEntry } | null {
  for (const [s, r] of [
    [surface, reading],
    [surface.replace(TRAILING_MARKS, ''), reading.replace(TRAILING_MARKS, '')],
  ]) {
    const key = glossKey(s, r);
    const entry = G[key];
    if (entry && !(prose && entry.so)) return { key, entry };
  }
  return null;
}

export function glossByKey(key: string): GlossEntry | null {
  return G[key] ?? null;
}

/** Surface and reading back from a key. */
export function splitKey(key: string): { surface: string; reading: string } {
  const i = key.indexOf('|');
  return i < 0 ? { surface: key, reading: key } : { surface: key.slice(0, i), reading: key.slice(i + 1) };
}
