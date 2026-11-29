import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Quiz, type QuizAnswer } from '@/components/article/quiz';
import { Icon } from '@/components/ui/icon';
import { T } from '@/components/ui/text';
import { REVIEW_ATTEMPT_ID } from '@/data/user-repo';
import { todaysReview, type TodaysReview } from '@/domain/review-service';
import { useApp, usePalette } from '@/state/app';
import { GUTTER, fonts } from '@/theme';

export default function ReviewScreen() {
  const { content, user, bump } = useApp();
  const p = usePalette();
  // Picked once per visit, so the questions don't change while you answer them.
  const [review, setReview] = useState<TodaysReview | null>(null);
  const [round, setRound] = useState(0);
  const [finished, setFinished] = useState(false);
  const [startedAt, setStartedAt] = useState(new Date().toISOString());

  const load = useCallback(async () => {
    setReview(await todaysReview(content, user, new Date()));
    setStartedAt(new Date().toISOString());
    setFinished(false);
  }, [content, user]);

  useEffect(() => {
    load();
  }, [load, round]);

  const onComplete = async (answers: QuizAnswer[]) => {
    await user.saveAttempt({ articleId: REVIEW_ATTEMPT_ID, version: 0, startedAt, answers });
    setFinished(true);
    bump();
  };

  if (!review) return <View style={{ flex: 1, backgroundColor: p.bg }} />;

  const { questions, sources, pick, done } = review;
  const showQuiz = questions.length > 0 && (!done || round > 0);

  return (
    <ScrollView style={{ backgroundColor: p.bg }} contentContainerStyle={{ paddingBottom: 48 }}>
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 4 }}>
        <T v="title" color="secondary" style={{ fontFamily: fonts.sans, fontSize: 18 }}>
          復習コーナー
        </T>
        <T v="standfirst" style={{ marginTop: 8 }}>
          A few questions from lessons you have finished, each one coming back just before you would forget it.
        </T>
      </View>

      {showQuiz ? (
        <Quiz
          key={round}
          title={pick.due > 0 ? "Today's review" : 'Practice round'}
          questions={questions}
          onComplete={onComplete}
          allowRestart={false}
          style={{ marginTop: 20 }}
          caption={(q) => {
            const src = sources.get(q.id);
            return src ? (
              <Pressable onPress={() => router.push({ pathname: '/article/[id]', params: { id: src.articleId } })} accessibilityRole="link" style={{ marginBottom: 6 }}>
                <T v="meta" color="muted">
                  From: <T v="meta" style={{ color: p.brandInk }}>{src.headline}</T>
                </T>
              </Pressable>
            ) : null;
          }}
          finishedNote={(score, total) =>
            score === total
              ? 'All right first time. These questions now wait longer before they come back.'
              : 'Done. The ones you missed come back tomorrow; the rest wait a little longer each time you get them right.'
          }
        />
      ) : null}

      {!showQuiz || finished ? (
        <View style={[styles.box, { borderTopColor: p.ruleStrong }]}>
          {questions.length === 0 && !done ? (
            <>
              <Icon name="history-edu" size={30} color={p.textMuted} />
              <T v="title" style={{ marginTop: 8 }}>
                Nothing to review yet
              </T>
              <T v="body" color="secondary" style={{ marginTop: 6, fontSize: 16, lineHeight: 23 }}>
                Finish a lesson and its quiz questions will start coming back here, a day later and then at longer and longer gaps.
              </T>
            </>
          ) : (
            <>
              {done && !finished ? (
                <>
                  <Icon name="check-circle" size={30} color={p.good} />
                  <T v="title" style={{ marginTop: 8 }}>
                    Today's review is done
                  </T>
                  <T v="body" color="secondary" style={{ marginTop: 6, fontSize: 16, lineHeight: 23 }}>
                    You scored {done.score} of {done.total}. New questions arrive with tomorrow's edition.
                  </T>
                </>
              ) : null}
              {questions.length > 0 && (finished || done) ? (
                <Pressable onPress={() => setRound((r) => r + 1)} accessibilityRole="button" style={[styles.again, { borderColor: p.text }]}>
                  <Icon name="refresh" size={18} />
                  <T v="ui" style={{ marginLeft: 6, fontFamily: fonts.sansMedium }}>
                    {pick.backlog > 0 ? 'Review more' : 'Practise a few more'}
                  </T>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 24, marginHorizontal: GUTTER, paddingTop: 16, borderTopWidth: 2 },
  again: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10, marginTop: 14 },
});
