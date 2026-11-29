/**
 * Japanese read aloud with the phone's own text-to-speech voice, so it works
 * offline once a Japanese voice is installed (Google's is free on Android).
 */
import * as Speech from 'expo-speech';

let voice: Promise<string | null | undefined> | null = null;

/** The best installed Japanese voice, or null if there is none. undefined if the phone can't tell us. */
function japaneseVoice(): Promise<string | null | undefined> {
  if (!voice) {
    voice = Speech.getAvailableVoicesAsync()
      .then((voices) => {
        if (!voices.length) return undefined;
        const ja = voices.filter((v) => v.language.toLowerCase().replace('_', '-').startsWith('ja'));
        if (!ja.length) return null;
        // Prefer an offline, higher-quality voice.
        const ranked = [...ja].sort((a, b) => Number(b.quality === Speech.VoiceQuality.Enhanced) - Number(a.quality === Speech.VoiceQuality.Enhanced));
        return ranked[0].identifier;
      })
      .catch(() => undefined);
  }
  return voice;
}

export async function hasJapaneseVoice(): Promise<boolean | undefined> {
  const v = await japaneseVoice();
  return v === undefined ? undefined : v !== null;
}

let speakingId = 0;

/** Speak Japanese text. Resolves when it finishes or is interrupted. Calling again stops the previous one. */
export async function speakJapanese(text: string, opts: { slow?: boolean; onStart?: () => void } = {}): Promise<'done' | 'stopped' | 'error'> {
  const id = ++speakingId;
  await Speech.stop();
  const v = await japaneseVoice();
  const clean = text.replace(/[＿_～〜]/g, '、').trim();
  if (!clean) return 'done';
  return new Promise((resolve) => {
    Speech.speak(clean, {
      language: 'ja-JP',
      ...(v ? { voice: v } : {}),
      rate: opts.slow ? 0.65 : 0.9,
      onStart: () => {
        if (id === speakingId) opts.onStart?.();
      },
      onDone: () => resolve('done'),
      onStopped: () => resolve('stopped'),
      onError: () => resolve('error'),
    });
  });
}

export function stopSpeaking() {
  speakingId++;
  return Speech.stop();
}
