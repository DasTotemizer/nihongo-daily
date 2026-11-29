import type { QuizQuestion } from '@/content/types';
import type { ContentRepo } from '@/data/content-repo';
import type { UserRepo } from '@/data/user-repo';

import { issueDateFor, paperDayStart } from './dates';
import { pickReview, type ReviewPick } from './review';

export interface TodaysReview {
  questions: QuizQuestion[];
  /** Which article each question comes from, for the "From:" line. */
  sources: Map<string, { articleId: string; headline: string }>;
  pick: ReviewPick;
  /** Today's finished review, if there is one. */
  done: { score: number; total: number } | null;
}

/** Today's Revision Corner: questions from finished articles, picked by spaced repetition. */
export async function todaysReview(content: ContentRepo, user: UserRepo, now: Date): Promise<TodaysReview> {
  const [lessons, readIds, answers, doneRows] = await Promise.all([
    content.lessons(),
    user.readIds(),
    user.answerHistory(),
    user.reviewsSince(paperDayStart(now).toISOString()),
  ]);
  // Course order: lessons by sequence, then any other finished article with a quiz.
  const lessonOrder = lessons.map((l) => l.id).filter((id) => readIds.has(id));
  const others = [...readIds].filter((id) => !lessonOrder.includes(id)).sort();
  const items = await content.quizQuestions([...lessonOrder, ...others]);
  const pick = pickReview({
    candidates: items.map((i) => ({ id: i.question.id, conceptId: i.question.concept, articleId: i.articleId })),
    answers,
    today: issueDateFor(now),
  });
  const byId = new Map(items.map((i) => [i.question.id, i]));
  const questions = pick.questionIds.map((id) => byId.get(id)!.question);
  const cards = await content.cards([...new Set(pick.questionIds.map((id) => byId.get(id)!.articleId))]);
  const headline = new Map(cards.map((c) => [c.id, c.headline]));
  const sources = new Map(
    pick.questionIds.map((id) => {
      const articleId = byId.get(id)!.articleId;
      return [id, { articleId, headline: headline.get(articleId) ?? '' }];
    }),
  );
  return { questions, sources, pick, done: doneRows[0] ? { score: doneRows[0].score, total: doneRows[0].total } : null };
}
