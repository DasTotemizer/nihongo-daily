import { lookupWord, splitKey } from '../glossary';

describe('word glossary', () => {
  it('finds plain words by written form and reading', () => {
    expect(lookupWord('学生', 'がくせい')?.entry.m[0]).toMatch(/student/);
  });
  it('traces conjugated words back to their dictionary form', () => {
    const e = lookupWord('食べなかった', 'たべなかった')?.entry;
    expect(e?.b).toEqual({ w: '食べる', r: 'たべる' });
    expect(e?.f).toBe('negative, past');
  });
  it('splits a word written together with a particle', () => {
    const e = lookupWord('私は', 'わたしは')?.entry;
    expect(e?.parts?.map((p) => p.s)).toEqual(['私', 'は']);
  });
  it('explains particles in the course’s own words', () => {
    expect(lookupWord('は', 'は')?.entry.src).toBe('note');
  });
  it('ignores trailing punctuation', () => {
    expect(lookupWord('好き?', 'すき?')?.key).toBe('好き|すき');
  });
  it('keeps kana fragments out of prose, where they are usually grammar endings', () => {
    expect(lookupWord('くない', 'くない', true)).toBeNull();
  });
  it('splits keys back into surface and reading', () => {
    expect(splitKey('学生|がくせい')).toEqual({ surface: '学生', reading: 'がくせい' });
    expect(splitKey('です')).toEqual({ surface: 'です', reading: 'です' });
  });
});
