/**
 * Revision Corner: a short daily review drawn from the quizzes of lessons
 * already read, spaced so that each question comes back just as it is about
 * to be forgotten. Pure functions with no database or clock.
 *
 * - Each question has its own schedule. After a right answer it waits
 *   1, 3, 7, 14, 30, then 60 days, growing with each right answer in a row.
 *   A wrong answer brings it back the next day.
 * - Due questions come first (wrong ones, then the most overdue), then
 *   questions from read lessons that were never answered.
 * - At most two questions on the same grammar point, so a review is varied.
 */
import { addDays, daysBetween, issueDateFor, type IsoDate } from './dates';

export const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 60];
export const REVIEW_SIZE = 5;
const MAX_PER_CONCEPT = 2;

export interface ReviewCandidate {
  id: string;
  conceptId: string;
  articleId: string;
}

export interface PastAnswer {
  questionId: string;
  correct: boolean;
  /** ISO timestamp. */
  at: string;
}

export interface Schedule {
  /** Right answers in a row, counting back from the latest. */
  streak: number;
  lastWrong: boolean;
  /** The paper day the question is next due. */
  due: IsoDate;
}

/** When a question is next due, from its answers (any order). Null if it was never answered. */
export function scheduleFor(answers: PastAnswer[], rolloverNow?: (d: Date) => IsoDate): Schedule | null {
  if (!answers.length) return null;
  const day = rolloverNow ?? ((d: Date) => issueDateFor(d));
  const sorted = [...answers].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  let streak = 0;
  for (let i = sorted.length - 1; i >= 0 && sorted[i].correct; i--) streak++;
  const last = sorted[sorted.length - 1];
  const lastDay = day(new Date(last.at));
  const wait = streak === 0 ? 1 : REVIEW_INTERVALS[Math.min(streak, REVIEW_INTERVALS.length) - 1];
  return { streak, lastWrong: !last.correct, due: addDays(lastDay, wait) };
}

export interface ReviewPick {
  questionIds: string[];
  /** How many of the picked questions were due (the rest are first-time questions). */
  due: number;
  /** Due questions left over after this review, for "more tomorrow". */
  backlog: number;
}

export function pickReview(args: {
  /** Questions from lessons the reader has finished, in course order. */
  candidates: ReviewCandidate[];
  answers: PastAnswer[];
  today: IsoDate;
  size?: number;
  day?: (d: Date) => IsoDate;
}): ReviewPick {
  const size = args.size ?? REVIEW_SIZE;
  const byQuestion = new Map<string, PastAnswer[]>();
  for (const a of args.answers) {
    const list = byQuestion.get(a.questionId) ?? [];
    list.push(a);
    byQuestion.set(a.questionId, list);
  }

  const due: { c: ReviewCandidate; s: Schedule }[] = [];
  const fresh: ReviewCandidate[] = [];
  for (const c of args.candidates) {
    const s = scheduleFor(byQuestion.get(c.id) ?? [], args.day);
    if (!s) fresh.push(c);
    else if (daysBetween(s.due, args.today) >= 0) due.push({ c, s });
  }
  due.sort((a, b) => {
    if (a.s.lastWrong !== b.s.lastWrong) return a.s.lastWrong ? -1 : 1;
    // Most overdue first, then the least well known.
    const overdue = daysBetween(b.s.due, args.today) - daysBetween(a.s.due, args.today);
    return overdue || a.s.streak - b.s.streak;
  });

  const picked: string[] = [];
  const perConcept = new Map<string, number>();
  const take = (c: ReviewCandidate) => {
    if (picked.length >= size || picked.includes(c.id)) return false;
    const n = perConcept.get(c.conceptId) ?? 0;
    if (n >= MAX_PER_CONCEPT) return false;
    perConcept.set(c.conceptId, n + 1);
    picked.push(c.id);
    return true;
  };
  let dueTaken = 0;
  for (const d of due) if (take(d.c)) dueTaken++;
  for (const c of fresh) take(c);
  return { questionIds: picked, due: dueTaken, backlog: due.length - dueTaken };
}
