import { describe, expect, it } from 'vitest';
import { eased, follow, span } from './scroll.js';

const FRAMES_AT_60_HZ = 12;
const MS_AT_60_HZ = 1000 / 60;

function after(frames: number, frameMs: number): number {
  let at = 0;
  for (let i = 0; i < frames; i++) at = follow(at, 1, frameMs);
  return at;
}

describe('the scroll follower', () => {
  it('moves as far in the same time on a 60 Hz and a 120 Hz screen', () => {
    expect(after(FRAMES_AT_60_HZ * 2, MS_AT_60_HZ / 2)).toBeCloseTo(after(FRAMES_AT_60_HZ, MS_AT_60_HZ));
  });

  it('reaches its goal exactly, so the frames stop', () => {
    expect(after(FRAMES_AT_60_HZ * 5, MS_AT_60_HZ)).toBe(1);
  });
});

it('keeps a scene still before its start and after its end', () => {
  expect([span(0, 0.2, 0.4), eased(0.1, 0.2, 0.4), eased(0.9, 0.2, 0.4)]).toEqual([0, 0, 1]);
});
