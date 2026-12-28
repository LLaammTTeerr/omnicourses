import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { askForReducedMotion } from '../testing/motion.js';
import { useBeats, type Beats } from './beats.js';

const LENGTHS = [100, 200];

function start(): Beats {
  let beats!: Beats;
  mount(defineComponent({ setup: () => ((beats = useBeats(LENGTHS)), () => null) }));
  return beats;
}

describe('useBeats', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('plays once and rests on the last beat', () => {
    const { beat, playing, ended } = start();
    expect([beat.value, playing.value]).toEqual([0, true]);
    vi.advanceTimersByTime(100);
    expect(beat.value).toBe(1);
    vi.advanceTimersByTime(200);
    expect([beat.value, playing.value, ended.value]).toEqual([2, false, true]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('pauses, goes on from the same beat, and plays again from the start', () => {
    const { beat, toggle } = start();
    vi.advanceTimersByTime(100);
    toggle();
    vi.advanceTimersByTime(1000);
    expect(beat.value).toBe(1);
    toggle();
    vi.advanceTimersByTime(200);
    expect(beat.value).toBe(2);
    toggle();
    expect(beat.value).toBe(0);
  });

  it('shows the result at once to a student who asked for less motion', () => {
    askForReducedMotion();
    const { beat, playing } = start();
    expect([beat.value, playing.value]).toEqual([LENGTHS.length, false]);
  });
});
