import type { JaLine, JaToken } from './types';

/** Glossary entries are keyed by a word's written form and its reading, so 今日 (きょう) and 今日 (こんにち) stay apart. */
export function glossKey(surface: string, reading: string): string {
  return reading && reading !== surface ? `${surface}|${reading}` : surface;
}

export const tokenSurface = (t: JaToken) => t.s.map((x) => x.b).join('');
export const tokenReading = (t: JaToken) => t.s.map((x) => x.r ?? x.b).join('');

export interface LineWord {
  /** Index of the first token of the word in the line. */
  start: number;
  /** Index after the last token. */
  end: number;
  surface: string;
  reading: string;
}

/**
 * The words of a line. Usually one token is one word, but in prose a word is
 * split at its kanji (so the reading can follow each one); those pieces carry
 * j and are joined back here. Punctuation is never part of a word.
 */
export function lineWords(line: JaLine): LineWord[] {
  const out: LineWord[] = [];
  line.forEach((t, i) => {
    if (t.p) return;
    const last = out[out.length - 1];
    if (t.j && last && last.end === i) {
      last.end = i + 1;
      last.surface += tokenSurface(t);
      last.reading += tokenReading(t);
    } else {
      out.push({ start: i, end: i + 1, surface: tokenSurface(t), reading: tokenReading(t) });
    }
  });
  return out;
}
