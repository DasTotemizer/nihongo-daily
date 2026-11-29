import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ListenButton } from '@/components/article/listen';
import { useWordLookup } from '@/components/article/word-sheet';
import { PageHeader } from '@/components/editorial/masthead';
import { StoryRow } from '@/components/editorial/stories';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { T } from '@/components/ui/text';
import { glossByKey, splitKey } from '@/data/glossary';
import { useData, usePalette, useSettings } from '@/state/app';
import { GUTTER } from '@/theme';

export default function Saved() {
  const p = usePalette();
  const s = useSettings();
  const lookup = useWordLookup();
  const [tab, setTab] = useState<'articles' | 'words'>('articles');
  const { data } = useData(async ({ content, user }) => {
    const saved = await user.savedArticles();
    const words = (await user.savedWordKeys()).map((w) => ({ ...w, ...splitKey(w.key), entry: glossByKey(w.key) }));
    return { cards: await content.cards(saved.map((x) => x.articleId)), states: await user.readingStates(), words };
  });

  const empty = (title: string, body: string) => (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: 24, alignItems: 'flex-start' }}>
      <Icon name="bookmark-border" size={32} color={p.textMuted} />
      <T v="title" style={{ marginTop: 10 }}>
        {title}
      </T>
      <T v="body" color="secondary" style={{ marginTop: 6, fontSize: 16, lineHeight: 23 }}>
        {body}
      </T>
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: p.bg }} contentContainerStyle={{ paddingBottom: 40 }}>
      <PageHeader title="Saved" ja="保存済み" />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: GUTTER, marginBottom: 12 }}>
        <Chip label={`Articles${data ? ` (${data.cards.length})` : ''}`} active={tab === 'articles'} onPress={() => setTab('articles')} />
        <Chip label={`Words${data ? ` (${data.words.length})` : ''}`} active={tab === 'words'} onPress={() => setTab('words')} />
      </View>

      {tab === 'articles' ? (
        data && data.cards.length === 0 ? (
          empty('No articles saved yet', 'Tap the bookmark at the top of any article to keep it here. Saved articles stay until you remove them.')
        ) : (
          <>
            <T v="meta" color="muted" style={{ paddingHorizontal: GUTTER, marginBottom: 4 }}>
              {data?.cards.length ?? 0} saved, newest first
            </T>
            <View style={{ height: 2, backgroundColor: p.ruleStrong, marginHorizontal: GUTTER }} />
            {data?.cards.map((c, i) => <StoryRow key={c.id} card={c} state={data.states.get(c.id)} first={i === 0} />)}
          </>
        )
      ) : data && data.words.length === 0 ? (
        empty('No words saved yet', 'Tap any Japanese word in an article to see what it means, then tap Save word. Your words collect here.')
      ) : (
        <>
          <T v="meta" color="muted" style={{ paddingHorizontal: GUTTER, marginBottom: 4 }}>
            {data?.words.length === 1 ? '1 word' : `${data?.words.length ?? 0} words`}, newest first. Tap one for its meaning.
          </T>
          <View style={{ height: 2, backgroundColor: p.ruleStrong, marginHorizontal: GUTTER }} />
          {data?.words.map((w, i) => (
            <Pressable
              key={w.key}
              onPress={() => w.entry && lookup?.open({ surface: w.surface, reading: w.reading, key: w.key, entry: w.entry })}
              android_ripple={{ color: p.rule }}
              accessibilityRole="button"
              style={[styles.word, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.rule }]}>
              <View style={{ minWidth: 110, paddingRight: 12 }}>
                {w.reading !== w.surface ? (
                  <T v="meta" style={{ color: p.ruby }}>
                    {w.reading}
                  </T>
                ) : null}
                <T v="ui" style={{ fontSize: 22 * s.textScale, lineHeight: 30 * s.textScale }}>
                  {w.surface}
                </T>
              </View>
              <T v="ui" color="secondary" numberOfLines={2} style={{ flex: 1 }}>
                {w.entry?.m[0] ?? ''}
              </T>
              <ListenButton text={w.surface} label={`Listen to ${w.surface}`} />
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  word: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: GUTTER, paddingVertical: 12 },
});
