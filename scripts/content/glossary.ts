/**
 * Builds the word glossary that powers tap-to-look-up.
 * Run: npm run content (it runs after the content pack is built).
 *
 * Every distinct Japanese word in the articles gets an entry, keyed by its
 * written form and reading. Meanings come from, in order:
 *   1. content/glossary-overrides.json (names, course-specific wording),
 *   2. the course's own vocab boxes,
 *   3. JMdict, with conjugated words traced back to their dictionary form.
 * Words written together with a particle or copula (私は, 学生です) are split
 * into their parts. Fragments that only appear in conjugation tables get no entry.
 *
 * JMdict is the property of the Electronic Dictionary Research and Development
 * Group, used under CC BY-SA 4.0 (https://www.edrdg.org/edrdg/licence.html).
 * The generated glossary is shared under the same licence.
 */
import fs from 'node:fs';
import path from 'node:path';

import { inflectedOf, loadWords, wordsOf } from '@johnmorrisdotca/jisho/words';

import type { ContentPack, GlossEntry, GlossPart, JaLine } from '../../src/content/types';
import { glossKey, lineWords, tokenReading, tokenSurface } from '../../src/content/words';

type Words = Awaited<ReturnType<typeof loadWords>>;
type Word = ReturnType<typeof wordsOf>[number];

const ROOT = path.join(__dirname, '..', '..');
const KANA_ONLY = /^[぀-ヿー]+$/;
const TRAILING_MARKS = /[?？!！。、～〜]+$/;
const HAS_KANA_OR_KANJI = /[぀-ヿ㐀-䶿一-鿿々]/;

/** Particles, copulas and titles that are often written onto the word before them. */
const ENDINGS: Record<string, string> = {
  は: 'topic marker: "as for…"',
  が: 'subject marker',
  を: 'object marker',
  に: 'at, to, on (a time or place)',
  へ: 'towards',
  で: 'at, by, with (where or how something happens)',
  も: 'also, too',
  と: 'and, with',
  や: 'and (among others)',
  の: 'of, \'s',
  か: 'question marker',
  ね: 'isn\'t it? (seeking agreement)',
  よ: 'I tell you (new information)',
  から: 'from; because',
  まで: 'until, up to',
  より: 'than',
  だけ: 'only',
  だ: 'is (casual)',
  です: 'is (polite)',
  ですか: 'is it? (polite question)',
  だった: 'was (casual)',
  でした: 'was (polite)',
  じゃない: 'is not (casual)',
  じゃなかった: 'was not (casual)',
  じゃありません: 'is not (polite)',
  ではありません: 'is not (polite)',
  さん: 'Mr, Ms (polite title)',
  様: 'Mr, Ms (very polite title)',
  さま: 'Mr, Ms (very polite title)',
  先生: 'teacher, doctor (as a title)',
  くん: 'title for boys and younger men',
  ちゃん: 'friendly title for children and close friends',
};
const ENDINGS_LONGEST_FIRST = Object.keys(ENDINGS).sort((a, b) => b.length - a.length);

const FORM_LABELS: Record<string, string> = {
  te: 'te form',
  polite: 'polite',
  negative: 'negative',
  past: 'past',
  potential: 'potential',
  passive: 'passive',
  causative: 'causative',
  volitional: 'let\'s / volitional',
  conditional: 'conditional',
  plain: 'casual',
};

interface Override {
  meanings: string[];
  base?: { w: string; r: string };
}

function meaningsOf(w: Word): string[] {
  return w.senses
    .filter((s) => s.glosses.length)
    .slice(0, 3)
    .map((s) => s.glosses.slice(0, 3).join('; '));
}


/** The dictionary entry that best fits this exact written form and reading. */
function plainMatch(words: Words, surface: string, reading: string): Word | null {
  const cands = wordsOf(words, surface).filter((w) => {
    // Kana-only words are matched only to common entries, and never as a single kana: those are mostly
    // fragments from conjugation tables, where a dictionary match (き "spirit") would only mislead.
    if (KANA_ONLY.test(surface)) return surface.length > 1 && w.common && (w.written === surface || w.reading === surface);
    return (w.written === surface || w.forms.includes(surface)) && w.reading === reading;
  });
  const score = (w: Word) => (w.written === surface ? 0 : 1) * 100000 + (w.common ? 0 : 50000) + w.rank;
  return cands.sort((a, b) => score(a) - score(b))[0] ?? null;
}

function stemsAgree(tokenReading: string, baseReading: string) {
  // 行きます (いきます) ← 行く (いく): readings share everything but the last kana of the base.
  const stem = baseReading.slice(0, Math.max(1, baseReading.length - 1));
  return tokenReading.startsWith(stem) || baseReading === 'くる' || baseReading === 'する';
}

function inflectedMatch(words: Words, surface: string, reading: string): { word: Word; path: readonly string[] } | null {
  const cands = inflectedOf(words, surface).filter((c) => {
    if (c.path.length === 0) return false;
    if (KANA_ONLY.test(surface) && (!c.word.common || surface.length < 3)) return false;
    if (!(c.word.written === c.form || c.word.forms.includes(c.form) || c.word.reading === c.form)) return false;
    return stemsAgree(reading, c.word.reading);
  });
  const score = (c: (typeof cands)[number]) => (c.word.common ? 0 : 50000) + c.word.rank + c.path.length;
  const best = cands.sort((a, b) => score(a) - score(b))[0];
  return best ? { word: best.word, path: best.path } : null;
}

function describePath(p: readonly string[]): string {
  return p.map((x) => FORM_LABELS[x] ?? x).join(', ');
}

export async function buildGlossary(pack: ContentPack, overrides: Record<string, Override>) {
  // Every distinct word in the articles, quizzes included.
  const tokens = new Map<string, { surface: string; reading: string }>();
  const add = (rawSurface: string, rawReading: string) => {
    // 好き? is stored as 好き; the app strips the same marks before looking up.
    const surface = rawSurface.replace(TRAILING_MARKS, '');
    const reading = rawReading.replace(TRAILING_MARKS, '');
    if (HAS_KANA_OR_KANJI.test(surface)) tokens.set(glossKey(surface, reading), { surface, reading });
  };
  const isToken = (x: unknown) => !!x && typeof x === 'object' && Array.isArray((x as { s?: unknown }).s);
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) {
      if (o.length && o.every(isToken)) {
        const line = o as JaLine;
        // Both the whole word and, for words split in prose, each piece (in case the whole is not in the dictionary).
        for (const w of lineWords(line)) {
          add(w.surface, w.reading);
          if (w.end - w.start > 1) for (const t of line.slice(w.start, w.end)) add(tokenSurface(t), tokenReading(t));
        }
        return;
      }
      return o.forEach(walk);
    }
    if (!o || typeof o !== 'object') return;
    // The wrong half of a "common mistake" box is wrong on purpose: no lookups there.
    for (const [k, v] of Object.entries(o)) if (k !== 'wrong') walk(v);
  };
  walk(pack.articles);

  const course = new Map<string, string>();
  for (const v of pack.vocab) course.set(glossKey(v.written, v.reading), v.meaning);

  const texts = new Set<string>();
  for (const { surface } of tokens.values()) {
    const bare = surface.replace(TRAILING_MARKS, '');
    texts.add(bare);
    for (const e of ENDINGS_LONGEST_FIRST) if (bare.endsWith(e) && bare.length > e.length) texts.add(bare.slice(0, -e.length));
  }
  const words = await loadWords([...texts], { inflected: true });

  const single = (rawSurface: string, rawReading: string): GlossEntry | null => {
    // 好き? and だめ! are looked up without their punctuation.
    const surface = rawSurface.replace(TRAILING_MARKS, '');
    const reading = rawReading.replace(TRAILING_MARKS, '');
    if (!surface) return null;
    const key = glossKey(surface, reading);
    const o = overrides[key] ?? overrides[surface];
    if (o) return { m: o.meanings, ...(o.base ? { b: o.base } : {}), src: 'note' };
    if (ENDINGS[surface]) return { m: [ENDINGS[surface]], src: 'note' };
    const courseMeaning = course.get(key);
    const plain = plainMatch(words, surface, reading);
    const inf = inflectedMatch(words, surface, reading);
    const kana = KANA_ONLY.test(surface);
    const fromPlain = (w: Word, sentenceOnly: boolean): GlossEntry => {
      const m = meaningsOf(w);
      return {
        m: courseMeaning ? [courseMeaning, ...m.filter((x) => x !== courseMeaning)].slice(0, 3) : m,
        src: courseMeaning ? 'course' : 'dict',
        ...(sentenceOnly && !courseMeaning ? { so: true } : {}),
      };
    };
    const fromInflected = (i: NonNullable<typeof inf>): GlossEntry => ({
      m: meaningsOf(i.word),
      b: { w: i.word.written, r: i.word.reading },
      f: describePath(i.path),
      src: 'dict',
      // Kana-only conjugated forms in prose are usually endings from a grammar table (くない, ければ).
      ...(kana ? { so: true } : {}),
    });
    if (!kana) {
      if (plain) return fromPlain(plain, false);
      if (courseMeaning) return { m: [courseMeaning], src: 'course' };
      return inf ? fromInflected(inf) : null;
    }
    // Kana: a word whose usual spelling is this kana (です, わかる) beats a kanji word that happens
    // to sound the same (しない is する, not 市内 "in the city").
    if (plain && plain.written === surface) return fromPlain(plain, false);
    if (courseMeaning) return { m: [courseMeaning], src: 'course' };
    if (inf && inf.word.written === inf.word.reading) return fromInflected(inf);
    if (plain) return fromPlain(plain, true);
    return inf ? fromInflected(inf) : null;
  };

  const glossary: Record<string, GlossEntry> = {};
  let split = 0;
  let missing = 0;
  for (const [key, { surface, reading }] of tokens) {
    const direct = single(surface, reading);
    if (direct) {
      glossary[key] = direct;
      continue;
    }
    // 私は → 私 + は, 学生じゃなかった → 学生 + じゃなかった
    const bare = surface.replace(TRAILING_MARKS, '');
    const bareReading = reading.replace(TRAILING_MARKS, '');
    let parts: GlossPart[] | null = null;
    for (const e of ENDINGS_LONGEST_FIRST) {
      if (!bare.endsWith(e) || bare.length === e.length || !bareReading.endsWith(e)) continue;
      const hs = bare.slice(0, -e.length);
      const hr = bareReading.slice(0, -e.length);
      if (KANA_ONLY.test(hs) && hs.length < 2) continue;
      const head = single(hs, hr);
      if (!head) continue;
      parts = [
        { s: hs, r: hr, m: head.m[0], ...(head.b ? { b: head.b } : {}), ...(head.f ? { f: head.f } : {}) },
        { s: e, r: e, m: ENDINGS[e] },
      ];
      break;
    }
    if (parts) {
      glossary[key] = { m: [parts.map((p) => p.m).join(' + ')], parts, src: 'dict' };
      split++;
    } else missing++;
  }
  return { glossary, stats: { words: tokens.size, found: Object.keys(glossary).length, split, missing } };
}

async function main() {
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/generated/content-pack.json'), 'utf8')) as ContentPack;
  const overridesFile = path.join(ROOT, 'content/glossary-overrides.json');
  const overrides = fs.existsSync(overridesFile) ? (JSON.parse(fs.readFileSync(overridesFile, 'utf8')) as Record<string, Override>) : {};
  const { glossary, stats } = await buildGlossary(pack, overrides);
  const sorted = Object.fromEntries(Object.entries(glossary).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  fs.writeFileSync(path.join(ROOT, 'src/generated/glossary.json'), JSON.stringify(sorted) + '\n');
  console.log(
    `Glossary: ${stats.found} of ${stats.words} words have a meaning (${stats.split} split into parts). ` +
      `${stats.missing} have none, mostly conjugation-table fragments; add any that matter to content/glossary-overrides.json.`,
  );
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
