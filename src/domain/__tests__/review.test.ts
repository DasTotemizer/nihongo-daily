import { pickReview, scheduleFor, type PastAnswer, type ReviewCandidate } from '../review';

// Paper days in these tests are simply the UTC date of the answer.
const day = (d: Date) => d.toISOString().slice(0, 10);
const at = (date: string, correct: boolean, questionId = 'q1'): PastAnswer => ({ questionId, correct, at: `${date}T09:00:00.000Z` });

describe('scheduleFor', () => {
  it('is null for a question never answered', () => {
    expect(scheduleFor([], day)).toBeNull();
  });
  it('brings a wrong answer back the next day', () => {
    expect(scheduleFor([at('2026-11-20', false)], day)).toEqual({ streak: 0, lastWrong: true, due: '2026-11-21' });
  });
  it('waits longer with each right answer in a row', () => {
    expect(scheduleFor([at('2026-11-20', true)], day)?.due).toBe('2026-11-21');
    expect(scheduleFor([at('2026-11-20', true), at('2026-11-21', true)], day)?.due).toBe('2026-11-24');
    expect(scheduleFor([at('2026-11-20', true), at('2026-11-21', true), at('2026-11-24', true)], day)?.due).toBe('2026-12-01');
  });
  it('starts again after a mistake', () => {
    const s = scheduleFor([at('2026-11-01', true), at('2026-11-02', true), at('2026-11-10', false)], day);
    expect(s).toEqual({ streak: 0, lastWrong: true, due: '2026-11-11' });
  });
  it('caps the gap at 60 days', () => {
    const many = Array.from({ length: 10 }, (_, i) => at(`2026-01-${String(i + 1).padStart(2, '0')}`, true));
    expect(scheduleFor(many, day)?.due).toBe('2026-03-11');
  });
});

describe('pickReview', () => {
  const q = (id: string, conceptId = id, articleId = 'a'): ReviewCandidate => ({ id, conceptId, articleId });

  it('offers nothing before any lesson is read', () => {
    expect(pickReview({ candidates: [], answers: [], today: '2026-11-28', day })).toEqual({ questionIds: [], due: 0, backlog: 0 });
  });

  it('puts wrong answers first, then the most overdue, then new questions', () => {
    const answers = [
      at('2026-11-20', true, 'old'), // due 11-21: a week overdue
      at('2026-11-26', true, 'recent'), // due 11-27
      at('2026-11-27', false, 'missed'), // due 11-28
      at('2026-11-27', true, 'notyet'), // due 11-28... answered once right, so due tomorrow from the 27th
      at('2026-11-28', true, 'today'), // due 11-29: not yet
    ];
    const pick = pickReview({
      candidates: [q('new1'), q('old'), q('recent'), q('missed'), q('today'), q('new2'), q('notyet')],
      answers,
      today: '2026-11-28',
      day,
    });
    expect(pick.questionIds).toEqual(['missed', 'old', 'recent', 'notyet', 'new1']);
    expect(pick.due).toBe(4);
    expect(pick.backlog).toBe(0);
  });

  it('takes at most two questions on one grammar point', () => {
    const pick = pickReview({ candidates: [q('a1', 'wa'), q('a2', 'wa'), q('a3', 'wa'), q('b1', 'ga')], answers: [], today: '2026-11-28', day });
    expect(pick.questionIds).toEqual(['a1', 'a2', 'b1']);
  });

  it('counts due questions left for another round', () => {
    const answers = Array.from({ length: 8 }, (_, i) => at('2026-11-20', false, `q${i}`));
    const pick = pickReview({ candidates: answers.map((a) => q(a.questionId)), answers, today: '2026-11-28', day });
    expect(pick.questionIds).toHaveLength(5);
    expect(pick.backlog).toBe(3);
  });
});
