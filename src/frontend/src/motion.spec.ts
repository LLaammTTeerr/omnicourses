import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { prefersReducedMotion, shake, stepIn, useOptimistic } from './motion.js';
import { askForReducedMotion } from './testing/motion.js';

describe('stepIn', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it.each([[true, '1'], [false, '-1']])('comes in from the side it was asked for (forward: %s)', (forward, side) => {
    const el = document.createElement('div');
    stepIn(el, forward);
    expect(el.classList.contains('step-in')).toBe(true);
    expect(el.style.getPropertyValue('--step-from')).toBe(side);
  });

  it('stays still for a student who asked for less motion', () => {
    askForReducedMotion();
    const el = document.createElement('div');
    stepIn(el, true);
    expect(el.classList.contains('step-in')).toBe(false);
  });
});

describe('shake', () => {
  it('adds the shake class and takes it off when the animation ends', () => {
    const el = document.createElement('form');
    shake(el);
    expect(el.classList.contains('shake')).toBe(true);
    el.dispatchEvent(new Event('animationend'));
    expect(el.classList.contains('shake')).toBe(false);
  });

  it('keeps shaking when the animation of a child ends', () => {
    const el = document.createElement('form');
    const child = el.appendChild(document.createElement('i'));
    shake(el);
    child.dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(el.classList.contains('shake')).toBe(true);
  });

  it('restarts from the first frame on a second failure', () => {
    const el = document.createElement('form');
    shake(el);
    const laidOutWhileShaking: boolean[] = [];
    vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() => {
      laidOutWhileShaking.push(el.classList.contains('shake'));
      return new DOMRect();
    });
    shake(el);
    expect(laidOutWhileShaking).toEqual([false]);
    expect(el.classList.contains('shake')).toBe(true);
  });

  it('does nothing for a reader who asked for less motion, or without an element', () => {
    expect(prefersReducedMotion()).toBe(false);
    askForReducedMotion();
    expect(prefersReducedMotion()).toBe(true);
    const el = document.createElement('form');
    shake(el);
    expect(el.classList.contains('shake')).toBe(false);
    expect(() => shake(null)).not.toThrow();
  });
});

describe('useOptimistic', () => {
  function deferred() {
    let resolve!: () => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<void>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve, reject };
  }

  it('shows the new value at once and the server value once the action has stored it', async () => {
    const server = ref('old');
    const { value, pending, run } = useOptimistic(() => server.value);
    const request = deferred();
    const done = run('new', async () => {
      await request.promise;
      server.value = 'new, as the server wrote it';
    });
    expect([value.value, pending.value]).toEqual(['new', true]);
    request.resolve();
    expect(await done).toBeNull();
    expect([value.value, pending.value]).toEqual(['new, as the server wrote it', false]);
  });

  it('goes back to the old value and returns the error on failure', async () => {
    const { value, pending, run } = useOptimistic(() => 'old');
    const error = new Error('offline');
    expect(await run('new', () => Promise.reject(error))).toEqual({ error });
    expect([value.value, pending.value]).toEqual(['old', false]);
  });

  it('keeps the newest guess when an older action fails after it started', async () => {
    const { value, run } = useOptimistic(() => 'old');
    const first = deferred();
    const second = deferred();
    const firstDone = run('first', () => first.promise);
    const secondDone = run('second', () => second.promise);
    first.reject(new Error('late'));
    expect(await firstDone).not.toBeNull();
    expect(value.value).toBe('second');
    second.resolve();
    await secondDone;
    expect(value.value).toBe('old');
  });

  it('can show an empty value as the guess', () => {
    const { value, run } = useOptimistic<string | null>(() => 'old');
    void run(null, () => new Promise(() => undefined));
    expect(value.value).toBeNull();
  });
});
