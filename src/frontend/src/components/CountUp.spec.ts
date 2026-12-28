import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { askForReducedMotion } from '../testing/motion.js';
import CountUp from './CountUp.vue';

const LONG_ENOUGH_MS = 1000;
const HALFWAY_MS = 100;

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
});

const render = (props: Record<string, unknown> = {}) => mount(CountUp, { props: { value: 48, ...props } });
const shown = (w: ReturnType<typeof render>) => w.get('.counting').attributes('data-shown');

it('counts from 0 to the value once, with the value there for a screen reader from the start', async () => {
  const w = render();
  expect([shown(w), w.get('.sr-only').text()]).toEqual(['0', '48']);
  await vi.advanceTimersByTimeAsync(HALFWAY_MS);
  expect(Number(shown(w))).toBeGreaterThan(0);
  expect(Number(shown(w))).toBeLessThan(48);
  await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
  expect(shown(w)).toBe('48');
});

it('shows a later value at once, also in the middle of the count', async () => {
  const w = render();
  await vi.advanceTimersByTimeAsync(HALFWAY_MS);
  await w.setProps({ value: 52 });
  expect(shown(w)).toBe('52');
  await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
  expect(shown(w)).toBe('52');
});

it('counts a figure with a name once in a session', async () => {
  const first = render({ once: 'zz-credits' });
  expect(shown(first)).toBe('0');
  expect(shown(render({ once: 'zz-credits' }))).toBe('48');
  expect(shown(render({ once: 'zz-other' }))).toBe('0');
});

it('does not count for a reader who asked for less motion', () => {
  askForReducedMotion();
  expect(shown(render({ format: (value: number) => value.toFixed(2) }))).toBe('48.00');
});
