import { describe, expect, it } from 'vitest';
import { playEachCaseOnce } from './play-each-case-once.js';

const CASES = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

function recorder() {
  const played: string[] = [];
  let running = 0;
  let mostAtOnce = 0;
  const play = async (c: { id: string }) => {
    played.push(c.id);
    mostAtOnce = Math.max(mostAtOnce, ++running);
    await Promise.resolve();
    running -= 1;
    return `${c.id} played`;
  };
  return { play, played, mostAtOnce: () => mostAtOnce };
}

describe('playEachCaseOnce', () => {
  it('plays a case the first time its outcome is asked for, and reuses that outcome after', async () => {
    const { play, played } = recorder();
    const cases = playEachCaseOnce(CASES, play);
    expect(await cases.outcomeOf(CASES[1]!)).toBe('b played');
    expect(await cases.outcomeOf(CASES[1]!)).toBe('b played');
    expect(played).toEqual(['b']);
  });

  it('gives every outcome in case order, playing only the cases not played yet, one at a time', async () => {
    const { play, played, mostAtOnce } = recorder();
    const cases = playEachCaseOnce(CASES, play);
    await cases.outcomeOf(CASES[2]!);
    expect(await cases.everyOutcome()).toEqual(['a played', 'b played', 'c played']);
    expect(played).toEqual(['c', 'a', 'b']);
    expect(mostAtOnce()).toBe(1);
  });

  it('gives a failed play to everyone who asks for that case', async () => {
    const cases = playEachCaseOnce(CASES, async (c) => {
      throw new Error(`${c.id} failed`);
    });
    await expect(cases.outcomeOf(CASES[0]!)).rejects.toThrow('a failed');
    await expect(cases.everyOutcome()).rejects.toThrow('a failed');
  });
});
