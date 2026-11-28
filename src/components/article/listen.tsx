/** A small speaker button that reads Japanese aloud. Only one plays at a time. */
import React, { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet } from 'react-native';

import type { JaLine } from '@/content/types';
import { hasJapaneseVoice, speakJapanese, stopSpeaking } from '@/platform/speech';
import { usePalette, useSettings } from '@/state/app';

import { Icon } from '../ui/icon';

type Listener = (playing: string | null) => void;
const listeners = new Set<Listener>();
let playing: string | null = null;
function setPlaying(id: string | null) {
  playing = id;
  for (const l of listeners) l(id);
}

let warned = false;
async function warnIfNoVoice(): Promise<boolean> {
  const has = await hasJapaneseVoice();
  if (has !== false) return true;
  if (!warned) {
    warned = true;
    Alert.alert(
      'No Japanese voice on this phone',
      'To hear Japanese, install a Japanese voice: in Android Settings, open Text-to-speech output, tap the settings next to the speech engine, then Install voice data and choose Japanese. It is free and works offline.',
      [
        { text: 'Not now', style: 'cancel' },
        ...(Platform.OS === 'android'
          ? [{ text: 'Open settings', onPress: () => Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings()) }]
          : []),
      ],
    );
  }
  return false;
}

export function lineText(line: JaLine): string {
  return line.map((t) => t.s.map((s) => s.b).join('')).join('');
}

/** Speak one text, or several in turn (a whole conversation). */
export function ListenButton({ text, label, size = 'small' }: { text: string | string[]; label?: string; size?: 'small' | 'large' }) {
  const p = usePalette();
  const { slowSpeech } = useSettings();
  const [current, setCurrent] = useState(playing);
  useEffect(() => {
    listeners.add(setCurrent);
    return () => {
      listeners.delete(setCurrent);
    };
  }, []);
  const texts = Array.isArray(text) ? text : [text];
  const id = texts.join('\n');
  const active = current === id;

  const onPress = async () => {
    if (active) {
      await stopSpeaking();
      setPlaying(null);
      return;
    }
    setPlaying(id);
    const ok = await warnIfNoVoice();
    if (!ok) {
      setPlaying(null);
      return;
    }
    for (const t of texts) {
      if (playing !== id) return;
      const r = await speakJapanese(t, { slow: slowSpeech });
      if (r !== 'done') break;
    }
    if (playing === id) setPlaying(null);
  };

  const dim = size === 'large' ? 48 : 36;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={active ? 'Stop' : (label ?? 'Listen')}
      hitSlop={6}
      android_ripple={{ color: p.rule, borderless: true, radius: dim / 2 + 4 }}
      style={[
        styles.btn,
        { width: dim, height: dim, borderRadius: dim / 2, borderColor: active ? p.brand : p.rule, backgroundColor: active ? p.accentSoft : 'transparent' },
      ]}>
      <Icon name={active ? 'stop' : 'volume-up'} size={size === 'large' ? 26 : 20} color={active ? p.brandInk : p.textSecondary} />
    </Pressable>
  );
}

/** Speak a short text without a button, e.g. when a kana cell is tapped. */
export function useSpeak() {
  const { slowSpeech } = useSettings();
  return async (text: string) => {
    if (await warnIfNoVoice()) await speakJapanese(text, { slow: slowSpeech });
  };
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
