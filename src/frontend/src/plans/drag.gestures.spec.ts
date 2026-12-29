import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pointerDrag, type DragHandlers } from './drag.js';

const START_PX = 6;
const HOLD_MS = 280;
const FLY_HOME_MS = 300;
const FLY_HOME_FALLBACK_MS = FLY_HOME_MS + 100;
const FLY_HOME_EASING = 'cubic-bezier(0.1, 0.2, 0.3, 1)';
const PRESS = { x: 10, y: 10 };
const FAR = { x: 40, y: 40 };
const TILE_BOX = { left: 30, top: 20, width: 200, height: 100 };
const ROW = 'row:2026-2';

let source: HTMLElement;
let row: HTMLElement;
let under: Element | null;
const calls: string[] = [];

const at = (type: string, x: number, y: number, pointerType = 'mouse') =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }), { pointerType });
const move = (x: number, y: number, pointerType = 'mouse') => window.dispatchEvent(at('pointermove', x, y, pointerType));
const key = (name: string) => {
  const press = new KeyboardEvent('keydown', { key: name, cancelable: true });
  window.dispatchEvent(press);
  return press;
};
const prevented = (type: string) => {
  const e = new Event(type, { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};
const ghost = () => document.querySelector<HTMLElement>('.ghost-tile');
const offset = () => ghost()!.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/)!.slice(1).map(Number);

const recorded = (): DragHandlers<string> => ({
  begin: (what) => calls.push(`begin ${what}`),
  over: (target) => calls.push(`over ${target ?? '-'}`),
  drop: (what, target) => calls.push(`drop ${what} ${target}`),
  cancel: (what) => calls.push(`cancel ${what}`),
});

const setup = (overrides: Partial<DragHandlers<string>> = {}) => pointerDrag<string>({ ...recorded(), hit: () => under, ...overrides });

function startDrag(drag = setup(), pointerType = 'mouse') {
  drag.down(at('pointerdown', PRESS.x, PRESS.y, pointerType), source, 'ZZ101');
  move(FAR.x, FAR.y, pointerType);
  return drag;
}

function dropTarget(name: string, attribute = 'drop'): HTMLElement {
  const el = document.createElement('div');
  el.dataset[attribute] = name;
  document.body.append(el);
  return el;
}

beforeEach(() => {
  calls.length = 0;
  source = document.createElement('div');
  source.textContent = 'ZZ101';
  source.getBoundingClientRect = () => TILE_BOX as DOMRect;
  row = dropTarget(ROW);
  document.body.append(source);
  under = null;
  document.documentElement.style.setProperty('--dur-medium', `${FLY_HOME_MS}ms`);
  document.documentElement.style.setProperty('--ease-out', FLY_HOME_EASING);
});
afterEach(() => {
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = '';
  document.body.className = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('pressing a tile', () => {
  it('starts dragging only once the pointer has moved more than six pixels', () => {
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, PRESS.y), source, 'ZZ101');
    move(PRESS.x + START_PX, PRESS.y);
    expect(drag.active()).toBe(false);
    move(PRESS.x + START_PX + 1, PRESS.y);
    expect(drag.active()).toBe(true);
    drag.stop();
  });

  it('ends a press released before the drag starts, so moving afterwards drags nothing', () => {
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, PRESS.y), source, 'ZZ101');
    window.dispatchEvent(at('pointerup', PRESS.x, PRESS.y));
    move(FAR.x, FAR.y);
    expect([drag.active(), calls]).toEqual([false, []]);
  });

  it('starts no drag while a mouse button is held still, however long', () => {
    vi.useFakeTimers();
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, PRESS.y), source, 'ZZ101');
    vi.advanceTimersByTime(HOLD_MS);
    expect(drag.active()).toBe(false);
    drag.stop();
  });

  it('ends a press the browser cancels before the drag starts, and keeps a drag the browser cancels after', () => {
    vi.useFakeTimers();
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, PRESS.y, 'touch'), source, 'ZZ101');
    window.dispatchEvent(at('pointercancel', PRESS.x, PRESS.y, 'touch'));
    vi.advanceTimersByTime(HOLD_MS);
    expect(calls).toEqual([]);

    startDrag(drag);
    window.dispatchEvent(at('pointercancel', FAR.x, FAR.y));
    expect(drag.active()).toBe(true);
    drag.stop();
  });

  it('ends a press with Escape before the drag starts, cancelling nothing, and ignores other keys', () => {
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, PRESS.y), source, 'ZZ101');
    expect(key('Enter').defaultPrevented).toBe(false);
    expect(key('Escape').defaultPrevented).toBe(true);
    move(FAR.x, FAR.y);
    expect(calls).toEqual([]);

    startDrag(drag);
    expect(key('Enter').defaultPrevented).toBe(false);
    expect(drag.active()).toBe(true);
    drag.stop();
  });

  it('counts the touch hold from the latest press, ending the one before', () => {
    vi.useFakeTimers();
    const drag = setup();
    const press = () => drag.down(at('pointerdown', PRESS.x, PRESS.y, 'touch'), source, 'ZZ101');
    press();
    vi.advanceTimersByTime(HOLD_MS - 1);
    press();
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual(['begin ZZ101', 'over -']);
    drag.stop();
  });

  it('lets the page scroll and open its menu until the drag starts, then holds both until it ends', () => {
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, PRESS.y), source, 'ZZ101');
    expect([prevented('touchmove'), prevented('contextmenu')]).toEqual([false, false]);
    move(FAR.x, FAR.y);
    expect([prevented('touchmove'), prevented('contextmenu')]).toEqual([true, true]);
    drag.stop();
    expect([prevented('touchmove'), prevented('contextmenu')]).toEqual([false, false]);
  });

  it('listens to touch moves without the passive default, so a drag can stop the page scrolling', () => {
    const listen = vi.spyOn(window, 'addEventListener');
    const drag = setup();
    try {
      drag.down(at('pointerdown', PRESS.x, PRESS.y, 'touch'), source, 'ZZ101');
      expect(listen.mock.calls.find(([type]) => type === 'touchmove')?.[2]).toEqual({ passive: false });
    } finally {
      drag.stop();
    }
  });
});

describe('the target under the pointer', () => {
  it('asks the page for the element under the pointer when no hit test is given', () => {
    document.elementFromPoint = (x, y) => (x === FAR.x && y === FAR.y ? row : null);
    startDrag(pointerDrag<string>(recorded()));
    window.dispatchEvent(at('pointerup', FAR.x, FAR.y));
    Reflect.deleteProperty(document, 'elementFromPoint');
    expect(calls).toEqual(['begin ZZ101', `over ${ROW}`, `drop ZZ101 ${ROW}`]);
  });

  it('keeps the row over the gap between rows, but not a target that is not a row', () => {
    const gap = dropTarget('', 'dropGap');
    const bin = dropTarget('bin');
    under = gap;
    const drag = startDrag();
    under = row;
    move(FAR.x + 1, FAR.y);
    under = gap;
    move(FAR.x + 2, FAR.y);
    under = bin;
    move(FAR.x + 3, FAR.y);
    under = gap;
    move(FAR.x + 4, FAR.y);
    expect(calls).toEqual(['begin ZZ101', 'over -', `over ${ROW}`, 'over bin', 'over -']);
    drag.stop();
  });

  it('finds the target again when a scrolling panel under a still pointer scrolls', () => {
    const drag = startDrag();
    under = row;
    row.dispatchEvent(new Event('scroll'));
    expect(calls.at(-1)).toBe(`over ${ROW}`);
    drag.stop();
  });

  it('reports no target while the press has not become a drag', () => {
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, PRESS.y), source, 'ZZ101');
    under = row;
    window.dispatchEvent(new Event('scroll'));
    expect(calls).toEqual([]);
    drag.stop();
  });
});

describe('the ghost', () => {
  function framesByHand() {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    return (n: number) => {
      for (let i = 0; i < n; i++) frames.shift()?.(0);
    };
  }

  function leanAfter(fromX: number, toX: number, frames: number): string {
    const run = framesByHand();
    const drag = setup();
    drag.down(at('pointerdown', fromX, PRESS.y), source, 'ZZ101');
    move(toX, FAR.y);
    run(frames);
    const degrees = ghost()!.style.transform.match(/rotate\(([-\d.]+)deg\)/)![1]!;
    drag.stop();
    return degrees;
  }

  it('leans into the move, at most eight degrees, and eases as the pointer slows', () => {
    const fast = 290;
    const slow = 5;
    expect([leanAfter(PRESS.x, PRESS.x + fast, 1), leanAfter(PRESS.x + fast, PRESS.x, 1), leanAfter(PRESS.x, PRESS.x + slow, 1), leanAfter(PRESS.x, PRESS.x + slow, 2)]).toEqual(['1.44', '-1.44', '0.72', '1.17']);
  });

  it('finds the target again after the page scrolls under a pointer held at the bottom edge', () => {
    const run = framesByHand();
    vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, window.innerHeight - FAR.y), source, 'ZZ101');
    move(FAR.x, window.innerHeight - 1);
    under = row;
    run(1);
    expect(calls).toEqual(['begin ZZ101', 'over -', `over ${ROW}`]);
    drag.stop();
  });

  it('keeps the page still under a pointer resting on the bin at the bottom edge, before the bin is even the target', () => {
    const run = framesByHand();
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const bin = dropTarget('bin');
    bin.className = 'drop-bin';
    const drag = setup();
    drag.down(at('pointerdown', PRESS.x, window.innerHeight - FAR.y), source, 'ZZ101');
    move(FAR.x, window.innerHeight - 1);
    under = bin;
    run(1);
    expect(scroll).not.toHaveBeenCalled();
    drag.stop();
  });

  it('is a hidden copy of the tile that takes no focus, as wide as the tile, without its ids or its drag states', () => {
    source.tabIndex = 0;
    source.classList.add('tile', 'dragging-src', 'lifted', 'flash');
    const inner = document.createElement('span');
    inner.id = 'tile-1-credits';
    inner.dataset.test = 'tile-credits';
    source.append(inner);
    const drag = startDrag();
    const copy = ghost()!;
    expect([...copy.classList]).toEqual(['tile', 'ghost-tile']);
    expect([copy.hasAttribute('tabindex'), copy.getAttribute('aria-hidden'), copy.style.width]).toEqual([false, 'true', `${TILE_BOX.width}px`]);
    expect(copy.querySelector('span')!.attributes).toHaveLength(0);
    drag.stop();
  });

  it('moves with the pointer from the first pixel, held where it was grabbed', () => {
    const drag = startDrag();
    expect(offset()).toEqual([TILE_BOX.left + FAR.x - PRESS.x, TILE_BOX.top + FAR.y - PRESS.y]);
    drag.stop();
  });

  it('flies back to the tile when the drag is cancelled, and goes when the flight ends', () => {
    const flight = { onfinish: null as (() => void) | null };
    const animate = vi.fn(() => flight);
    const drag = setup({ begin: () => (ghost()!.animate = animate as unknown as HTMLElement['animate']) });
    startDrag(drag);
    const from = ghost()!.style.transform;
    key('Escape');
    expect(animate).toHaveBeenCalledWith([{ transform: from }, { transform: `translate(${TILE_BOX.left}px, ${TILE_BOX.top}px)` }], { duration: FLY_HOME_MS, easing: FLY_HOME_EASING });
    expect(ghost()).not.toBeNull();
    flight.onfinish!();
    expect(ghost()).toBeNull();
  });

  it('goes after a short wait even if the flight never reports its end', () => {
    vi.useFakeTimers();
    const drag = setup({ begin: () => (ghost()!.animate = (() => ({})) as unknown as HTMLElement['animate']) });
    startDrag(drag);
    window.dispatchEvent(at('pointerup', FAR.x, FAR.y));
    vi.advanceTimersByTime(FLY_HOME_FALLBACK_MS - 1);
    expect(ghost()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(ghost()).toBeNull();
  });

  it('goes at once, without a flight, when the student asks for reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const animate = vi.fn();
    const drag = setup({ begin: () => (ghost()!.animate = animate) });
    startDrag(drag);
    key('Escape');
    expect(animate).not.toHaveBeenCalled();
    expect(ghost()).toBeNull();
    expect(calls.at(-1)).toBe('cancel ZZ101');
  });
});
