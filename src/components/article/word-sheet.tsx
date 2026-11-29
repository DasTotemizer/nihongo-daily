/**
 * Tap-to-look-up: tapping a Japanese word anywhere opens this sheet with its
 * reading, meaning, dictionary form, a Listen button and Save.
 */
import { router } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { GlossEntry } from '@/content/types';
import { lookupWord } from '@/data/glossary';
import { useApp, usePalette } from '@/state/app';
import { GUTTER, fonts } from '@/theme';

import { Icon } from '../ui/icon';
import { T } from '../ui/text';
import { ListenButton } from './listen';

export interface WordRef {
  surface: string;
  reading: string;
  romaji?: string;
}

interface Ctx {
  open: (w: WordRef & { key: string; entry: GlossEntry }) => void;
}

const WordCtx = createContext<Ctx | null>(null);

export function useWordLookup(): Ctx | null {
  return useContext(WordCtx);
}

/** Looks a word up and, if it is in the glossary, returns a function that opens the sheet for it. */
export function useWordPress() {
  const ctx = useWordLookup();
  return useCallback(
    (w: WordRef, prose: boolean) => {
      if (!ctx) return null;
      const found = lookupWord(w.surface, w.reading, prose);
      if (!found) return null;
      return () => ctx.open({ ...w, ...found });
    },
    [ctx],
  );
}

export function WordLookupProvider({ children }: { children: React.ReactNode }) {
  const [word, setWord] = useState<(WordRef & { key: string; entry: GlossEntry }) | null>(null);
  const { settings, setSetting } = useApp();
  const value = useMemo<Ctx>(
    () => ({
      open: (w) => {
        setWord(w);
        if (!settings.lookupTipSeen) setSetting('lookupTipSeen', true);
      },
    }),
    [settings.lookupTipSeen, setSetting],
  );
  return (
    <WordCtx.Provider value={value}>
      {children}
      <WordSheet word={word} onClose={() => setWord(null)} />
    </WordCtx.Provider>
  );
}

function WordSheet({ word, onClose }: { word: (WordRef & { key: string; entry: GlossEntry }) | null; onClose: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { user, settings, bump } = useApp();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (word) user.isWordSaved(word.key).then(setSaved);
  }, [word, user]);

  const toggleSave = async () => {
    if (!word) return;
    const v = !saved;
    setSaved(v);
    await user.setSaved(word.key, v, 'vocab');
    bump();
  };

  const e = word?.entry;
  const showReading = !!word && word.reading !== word.surface;
  const s = settings.textScale;

  return (
    <Modal visible={!!word} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: p.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      {word && e ? (
        <View style={[styles.sheet, { backgroundColor: p.bg, paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
          <View style={[styles.handle, { backgroundColor: p.rule }]} />
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ paddingHorizontal: GUTTER }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                {showReading ? (
                  <T v="ui" style={{ color: p.ruby, fontSize: 15 * s }}>
                    {word.reading}
                  </T>
                ) : null}
                <T v="ui" style={{ fontSize: 34 * s, lineHeight: 44 * s, fontFamily: fonts.sans }} accessibilityRole="header">
                  {word.surface}
                </T>
                {word.romaji ? (
                  <T v="meta" color="secondary" style={{ fontFamily: fonts.serifItalic, fontSize: 15 * s }}>
                    {word.romaji}
                  </T>
                ) : null}
              </View>
              <ListenButton text={word.surface} size="large" label={`Listen to ${word.surface}`} />
            </View>

            {e.b && e.b.w !== word.surface ? (
              <View style={[styles.formRow, { backgroundColor: p.surface }]}>
                <T v="meta" color="muted">
                  Dictionary form
                </T>
                <T v="ui" style={{ marginTop: 2 }}>
                  {e.b.w}
                  {e.b.r !== e.b.w ? <T v="ui" style={{ color: p.ruby }}>{`  ${e.b.r}`}</T> : null}
                </T>
                {e.f ? (
                  <T v="meta" color="secondary" style={{ marginTop: 2 }}>
                    This is its {e.f} form
                  </T>
                ) : null}
              </View>
            ) : null}

            {e.parts ? (
              <View style={{ marginTop: 14 }}>
                <T v="label" color="muted">
                  Two words written together
                </T>
                {e.parts.map((part, i) => (
                  <View key={i} style={[styles.part, { borderTopColor: p.rule }]}>
                    <View style={{ minWidth: 84, paddingRight: 12 }}>
                      <T v="ui" style={{ fontSize: 20 * s, lineHeight: 28 * s }}>
                        {part.s}
                      </T>
                      {part.r !== part.s ? (
                        <T v="meta" style={{ color: p.ruby }}>
                          {part.r}
                        </T>
                      ) : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <T v="ui" scale={s}>
                        {part.m}
                      </T>
                      {part.b && part.b.w !== part.s ? (
                        <T v="meta" color="muted">
                          from {part.b.w}
                          {part.f ? `, ${part.f}` : ''}
                        </T>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={{ marginTop: 14 }}>
                {e.m.map((m, i) => (
                  <View key={i} style={{ flexDirection: 'row', marginTop: i ? 8 : 0 }}>
                    {e.m.length > 1 ? (
                      <T v="ui" style={{ width: 22, fontFamily: fonts.headlineBold }} scale={s}>
                        {i + 1}.
                      </T>
                    ) : null}
                    <T v="body" scale={s} style={{ flex: 1, fontSize: 18, lineHeight: 25 }}>
                      {m}
                    </T>
                  </View>
                ))}
              </View>
            )}

            <T v="meta" color="muted" style={{ marginTop: 14 }}>
              {e.src === 'dict' ? 'Meaning from JMdict, the property of the Electronic Dictionary Research and Development Group, used under its licence (CC BY-SA 4.0).' : 'Meaning from the 日本語 Daily course.'}
            </T>
          </ScrollView>

          <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: GUTTER, marginTop: 14 }}>
            <Pressable
              onPress={toggleSave}
              accessibilityRole="button"
              accessibilityState={{ selected: saved }}
              android_ripple={{ color: p.rule }}
              style={[styles.button, saved ? { backgroundColor: p.accentSoft, borderColor: p.accentSoft } : { borderColor: p.text }]}>
              <Icon name={saved ? 'bookmark' : 'bookmark-border'} size={20} color={saved ? p.brandInk : p.text} />
              <T v="ui" style={{ marginLeft: 6, fontFamily: fonts.sansMedium, color: saved ? p.brandInk : p.text }}>
                {saved ? 'Saved to your words' : 'Save word'}
              </T>
            </Pressable>
            {saved ? (
              <Pressable
                onPress={() => {
                  onClose();
                  router.navigate('/saved');
                }}
                accessibilityRole="link"
                style={[styles.button, { borderColor: p.rule }]}>
                <T v="ui" color="secondary">
                  See all
                </T>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  formRow: { marginTop: 14, padding: 12 },
  part: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  button: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
});
