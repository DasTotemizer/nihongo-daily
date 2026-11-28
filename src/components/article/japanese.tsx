/**
 * Japanese text rendering. React Native has no ruby support, so each word is
 * laid out as a small column: furigana above, base text below. Lines wrap
 * between words only, never inside one.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import type { Inline, JaLine, JaToken } from '@/content/types';
import { lineWords } from '@/content/words';
import { usePalette, useSettings } from '@/state/app';
import { fonts } from '@/theme';

import { useWordPress } from './word-sheet';

export interface JaOptions {
  furigana?: boolean;
  romaji?: boolean;
  /** Tap a word to look it up (default true). Off inside quiz tiles, where a tap means something else. */
  lookup?: boolean;
  /** Base font size before the user's text scale. */
  size?: number;
  weight?: TextStyle['fontWeight'];
  color?: string;
  center?: boolean;
}

const KANJI = /[㐀-䶿一-鿿々]/;

export function surface(line: JaLine): string {
  return line.map((t) => t.s.map((s) => s.b).join('')).join('');
}

export function romaji(line: JaLine): string {
  let out = '';
  for (const t of line) {
    if (t.p) {
      const b = t.s[0].b;
      if (/[。！？]/.test(b)) out += b === '。' ? '.' : b === '！' ? '!' : '?';
      else if (/[、]/.test(b)) out += ',';
      continue;
    }
    out += (out && !t.j ? ' ' : '') + (t.rm ?? '');
  }
  return out.replace(/\s+([.,!?])/g, '$1');
}

function Token({ token, furigana, size, rubySize, color, rubyColor, weight }: {
  token: JaToken; furigana: boolean; size: number; rubySize: number; color: string; rubyColor: string; weight?: TextStyle['fontWeight'];
}) {
  const baseStyle = { fontSize: size, lineHeight: size * 1.35, color, fontWeight: weight, fontFamily: fonts.sans };
  if (!furigana || !token.s.some((s) => s.r)) {
    return (
      <View style={furigana ? { paddingTop: rubySize * 1.25 } : undefined}>
        <Text style={baseStyle}>{token.s.map((s) => s.b).join('')}</Text>
      </View>
    );
  }
  return (
    <View style={styles.token}>
      {token.s.map((seg, i) => (
        <View key={i} style={styles.seg}>
          {seg.r ? (
            <Text style={{ fontSize: rubySize, lineHeight: rubySize * 1.25, color: rubyColor, fontFamily: fonts.sans }} numberOfLines={1}>
              {seg.r}
            </Text>
          ) : (
            <View style={{ height: rubySize * 1.25 }} />
          )}
          <Text style={baseStyle}>{seg.b}</Text>
        </View>
      ))}
    </View>
  );
}

function wordRomaji(line: JaLine, start: number, end: number) {
  return line
    .slice(start, end)
    .map((t) => t.rm ?? '')
    .join('');
}

/** A full Japanese sentence with optional furigana and romaji. Each word can be tapped to look it up. */
export function JaText({ line, ...opts }: { line: JaLine } & JaOptions) {
  const p = usePalette();
  const settings = useSettings();
  const wordPress = useWordPress();
  const furigana = (opts.furigana ?? settings.furigana) && line.some((t) => t.s.some((s) => s.r));
  const showRomaji = opts.romaji ?? settings.romaji;
  const size = (opts.size ?? 22) * settings.textScale;
  const rubySize = Math.max(10, size * 0.48);
  const color = opts.color ?? p.text;
  const lookup = opts.lookup !== false;
  const token = (t: JaToken, i: number) => (
    <Token key={i} token={t} furigana={furigana} size={size} rubySize={rubySize} color={color} rubyColor={p.ruby} weight={opts.weight} />
  );

  // Group tokens into words; a word with a glossary entry becomes a tap target.
  const pieces: React.ReactNode[] = [];
  let next = 0;
  for (const w of lookup ? lineWords(line) : []) {
    while (next < w.start) pieces.push(token(line[next], next++));
    const press = wordPress({ surface: w.surface, reading: w.reading, romaji: wordRomaji(line, w.start, w.end) }, false);
    const toks = line.slice(w.start, w.end).map((t, k) => token(t, w.start + k));
    if (press) {
      pieces.push(
        <Pressable
          key={`w${w.start}`}
          onPress={press}
          accessibilityRole="button"
          accessibilityLabel={`${w.surface}, look up`}
          style={({ pressed }) => [styles.token, pressed && { backgroundColor: p.accentSoft }]}>
          {toks}
        </Pressable>,
      );
    } else pieces.push(...toks);
    next = w.end;
  }
  while (next < line.length) pieces.push(token(line[next], next++));

  return (
    <View accessible={!lookup} accessibilityLabel={lookup ? undefined : surface(line)}>
      <View style={[styles.line, opts.center && { justifyContent: 'center' }]}>{pieces}</View>
      {showRomaji ? (
        <Text style={{ fontSize: 15 * settings.textScale, lineHeight: 21 * settings.textScale, color: p.textSecondary, fontFamily: fonts.serifItalic, marginTop: 2, textAlign: opts.center ? 'center' : 'left' }}>
          {romaji(line)}
        </Text>
      ) : null}
    </View>
  );
}

export function InlineText({ text, style, scale = 1, lookup = true }: { text: Inline; style?: TextStyle | TextStyle[]; scale?: number; lookup?: boolean }) {
  const p = usePalette();
  const settings = useSettings();
  const wordPress = useWordPress();
  return (
    <Text style={style}>
      {text.map((run, i) => {
        if (run.k === 'text') {
          const st: TextStyle = run.bold ? { fontFamily: fonts.headlineBold } : run.italic ? { fontFamily: fonts.serifItalic } : {};
          return (
            <Text key={i} style={st}>
              {run.t}
            </Text>
          );
        }
        const jaSize = 17 * scale * settings.textScale;
        const rubyStyle = { fontFamily: fonts.sans, color: p.ruby, fontSize: 12 * scale * settings.textScale };
        const tokenText = (t: JaToken, j: number) => {
          const base = t.s.map((x) => x.b).join('');
          const hasKanji = t.s.some((x) => x.r && KANJI.test(x.b));
          return (
            <Text key={j}>
              <Text style={{ fontFamily: fonts.sans, fontWeight: run.bold ? '700' : undefined, fontSize: jaSize }}>{base}</Text>
              {settings.furigana && hasKanji ? <Text style={rubyStyle}>{`（${t.s.map((x) => x.r ?? x.b).join('')}）`}</Text> : null}
            </Text>
          );
        };
        const words = lookup ? lineWords(run.tokens) : [];
        const out: React.ReactNode[] = [];
        let next = 0;
        for (const w of words) {
          while (next < w.start) out.push(tokenText(run.tokens[next], next++));
          const toks = run.tokens.slice(w.start, w.end);
          // Prose splits a word at each kanji; if the whole word is unknown, each piece may still be.
          const whole = wordPress({ surface: w.surface, reading: w.reading, romaji: wordRomaji(run.tokens, w.start, w.end) }, true);
          if (whole) {
            out.push(
              <Text key={`w${w.start}`} onPress={whole}>
                {toks.map((t, k) => tokenText(t, w.start + k))}
              </Text>,
            );
          } else {
            toks.forEach((t, k) => {
              const piece = toks.length > 1 ? wordPress({ surface: t.s.map((x) => x.b).join(''), reading: t.s.map((x) => x.r ?? x.b).join(''), romaji: t.rm }, true) : null;
              out.push(
                piece ? (
                  <Text key={`p${w.start + k}`} onPress={piece}>
                    {tokenText(t, w.start + k)}
                  </Text>
                ) : (
                  tokenText(t, w.start + k)
                ),
              );
            });
          }
          next = w.end;
        }
        while (next < run.tokens.length) out.push(tokenText(run.tokens[next], next++));
        return (
          <Text key={i}>
            {out}
            {settings.romaji ? <Text style={{ ...rubyStyle, fontFamily: fonts.serifItalic }}>{` (${romaji(run.tokens)})`}</Text> : null}
          </Text>
        );
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  token: { flexDirection: 'row' },
  seg: { alignItems: 'center' },
});
