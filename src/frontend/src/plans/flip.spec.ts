import { describe, expect, it, vi } from 'vitest';
import { edgeScroll, play, snapshot, stripScroll } from './flip.js';

describe('dragging near the edge of the window', () => {
  it('scrolls up near the top and down near the bottom, faster closer to the edge, and not in between', () => {
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    expect(edgeScroll(0, 800)).toBe(-16);
    expect(edgeScroll(60, 800)).toBe(-4);
    expect(edgeScroll(400, 800)).toBe(0);
    expect(edgeScroll(790, 800)).toBe(14);
    expect(edgeScroll(790, 800, 80, true)).toBe(0);
    expect(scroll.mock.calls).toEqual([
      [0, -16],
      [0, -4],
      [0, 14],
    ]);
  });
});

describe('dragging near the side of the board', () => {
  it('scrolls the strip toward the edge the pointer is near, and leaves it when the pointer is inside or off the strip', () => {
    const strip = document.createElement('div');
    strip.getBoundingClientRect = () => ({ left: 100, right: 900, top: 200, bottom: 600 }) as DOMRect;
    strip.scrollLeft = 300;
    expect(stripScroll(500, 400, strip)).toBe(0);
    expect(stripScroll(895, 100, strip)).toBe(0);
    expect(strip.scrollLeft).toBe(300);
    expect(stripScroll(895, 400, strip)).toBeGreaterThan(0);
    expect(strip.scrollLeft).toBeGreaterThan(300);
    strip.scrollLeft = 300;
    expect(stripScroll(105, 400, strip)).toBeLessThan(0);
    expect(strip.scrollLeft).toBeLessThan(300);
    expect(stripScroll(500, 400, null)).toBe(0);
  });
});

describe('tiles gliding to their new place', () => {
  it('plays each tile from where it was, fades in a new one, and leaves one that did not move', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span data-flip="a"></span><span data-flip="b"></span><span data-flip="c"></span>';
    const [a, b, c] = [...root.querySelectorAll<HTMLElement>('[data-flip]')];
    const at = (left: number, top: number) => ({ left, top }) as DOMRect;
    a!.getBoundingClientRect = () => at(0, 0);
    b!.getBoundingClientRect = () => at(10, 10);
    const before = snapshot(root);
    expect([...before.keys()]).toEqual(['a', 'b', 'c']);
    before.delete('c');
    a!.getBoundingClientRect = () => at(0, 50);
    const calls = new Map<string, unknown>();
    for (const el of [a, b, c]) el!.animate = ((frames: Keyframe[]) => (calls.set(el!.dataset.flip!, frames[0]), {})) as unknown as HTMLElement['animate'];
    play(root, before);
    expect(calls.get('a')).toEqual({ transform: 'translate(0px, -50px)' });
    expect(calls.has('b')).toBe(false);
    expect(calls.get('c')).toEqual({ opacity: 0, transform: 'scale(.92)' });
  });

  it('reads where every tile is before it starts any animation, so the board is laid out once', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span data-flip="a"></span><span data-flip="b"></span><span data-flip="c"></span>';
    const log: string[] = [];
    for (const el of root.querySelectorAll<HTMLElement>('[data-flip]')) {
      const name = el.dataset.flip!;
      el.getBoundingClientRect = () => (log.push(`read ${name}`), { left: 0, top: 0 }) as DOMRect;
      el.animate = (() => (log.push(`animate ${name}`), {})) as unknown as HTMLElement['animate'];
    }
    const away = { left: 0, top: 40 } as DOMRect;
    play(root, new Map([['a', away], ['b', away]]));
    expect(log).toEqual(['read a', 'read b', 'read c', 'animate a', 'animate b', 'animate c']);
  });

  it('lands a dropped tile from where the ghost was, with a little spring', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span data-flip="a"></span>';
    const a = root.querySelector<HTMLElement>('[data-flip]')!;
    a.getBoundingClientRect = () => ({ left: 100, top: 200 }) as DOMRect;
    document.documentElement.style.setProperty('--dur-spring', '640ms');
    document.documentElement.style.setProperty('--ease-spring', 'cubic-bezier(0.3, 1.25, 0.4, 1)');
    let frames: Keyframe[] = [];
    let options: KeyframeAnimationOptions = {};
    a.animate = ((f: Keyframe[], o: KeyframeAnimationOptions) => ((frames = f), (options = o), {})) as unknown as HTMLElement['animate'];
    play(root, new Map(), { flip: 'a', rect: { left: 40, top: 20 } as DOMRect });
    expect(frames[0]).toMatchObject({ transform: 'translate(-60px, -180px) scale(1.03)' });
    expect(options).toEqual({ duration: 640, easing: 'cubic-bezier(0.3, 1.25, 0.4, 1)' });
    document.documentElement.removeAttribute('style');
  });

  it('does nothing when the student asks for reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const root = document.createElement('div');
    root.innerHTML = '<span data-flip="a"></span>';
    const el = root.querySelector<HTMLElement>('[data-flip]')!;
    const animate = vi.fn();
    el.animate = animate;
    play(root, new Map());
    expect(animate).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
