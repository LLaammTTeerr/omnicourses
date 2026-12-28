import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { RouterView } from 'vue-router';
import '../styles.css';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import type { PlanIssues, PlanTerm } from './api.js';
import { course, CURRICULUM, issue, plan, PLAN_ID, report, summary } from './testing/fixtures.js';

const PHONE = 390;
const DESKTOP = 1280;
const HEIGHT = 1400;
const HALF_PIXEL = 0.5;
const LONGER_THAN_A_HOLD_MS = 400;
const MOUSE = 'mouse';
const TOUCH = 'touch';
const FIRST = { year: 2026, number: 1 } as const;
const SECOND = { year: 2026, number: 2 } as const;
const CAPS = { min: 10, max: 22 };

const SAVED: PlanTerm[] = [
  { term: FIRST, placements: [course('ZZ101'), course('ZZ102')] },
  { term: SECOND, placements: [course('ZZ201')] },
];
const load = (term: PlanTerm['term'], credits: number) => ({ term, kind: 'main' as const, credits, caps: CAPS });
const REFUSED = issue({ code: 'prerequisite_not_met', kind: 'violation', term: SECOND, position: 1, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] });
const BEFORE: PlanIssues = report({ terms: [load(FIRST, 8), load(SECOND, 3)], issues: [issue({ code: 'load_below_minimum', kind: 'flag', term: SECOND, credits: 3, limit: 10 })] });
const AFTER: PlanIssues = report({ terms: [load(FIRST, 4), load(SECOND, 23)], issues: [REFUSED, issue({ code: 'load_above_maximum', kind: 'flag', term: SECOND, credits: 23, limit: 22 })] });

type Boxes = Map<Element, DOMRect>;

describe('the board while a course is dragged', () => {
  let host: HTMLDivElement;
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await page.viewport(DESKTOP, HEIGHT);
    wrapper?.unmount();
    host.remove();
    vi.restoreAllMocks();
  });

  async function open(width: number, panel: 'courses' | 'closed'): Promise<VueWrapper> {
    localStorage.setItem('oc-planner-rail', panel);
    await page.viewport(width, HEIGHT);
    mockApi({
      [`GET /plans/${PLAN_ID}`]: plan(SAVED),
      [`GET /plans/${PLAN_ID}/issues`]: BEFORE,
      [`POST /plans/${PLAN_ID}/issues/drops`]: { reports: [{ term: FIRST, issues: BEFORE }, { term: SECOND, issues: AFTER }] },
      [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => Response.json({ ...plan((sentBody(init) as { terms: PlanTerm[] }).terms), check: AFTER }),
      'GET /programs/APCS/curricula/2024': CURRICULUM,
      'GET /users/me/transcript': { rows: [] },
      'GET /plans': { plans: [summary()] },
      'GET /users/me/audit': status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' }),
    });
    const app = await setup(`/plans/${PLAN_ID}`);
    wrapper = mount(RouterView, { attachTo: host, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => host.querySelector('[data-test="tile-ZZ102"]')).not.toBeNull();
    await expect.poll(() => host.querySelector('[data-test="estimate"]')).not.toBeNull();
    if (width === DESKTOP && panel === 'courses') await expect.poll(() => host.querySelector('[data-test="pool-ZZ414"]')).not.toBeNull();
    return wrapper;
  }

  const find = (hook: string): HTMLElement => host.querySelector<HTMLElement>(`[data-test="${hook}"]`)!;
  const centre = (el: Element) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { clientX: left + width / 2, clientY: top + height / 2 };
  };
  const pointer = (type: string, on: EventTarget, at: { clientX: number; clientY: number }, pointerType: string) =>
    on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerType, ...at }));

  async function settled(): Promise<void> {
    const ending = document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(ending.map((animation) => animation.finished.catch(() => undefined)));
  }
  const boxes = (): Boxes => new Map([...host.querySelectorAll('*')].map((el) => [el, el.getBoundingClientRect()]));

  function moved(before: Boxes, except: (el: Element) => boolean): string[] {
    return [...before].flatMap(([el, was]) => {
      if (!el.isConnected || except(el) || was.width === 0) return [];
      const now = el.getBoundingClientRect();
      const off = (['left', 'top', 'width', 'height'] as const).filter((side) => Math.abs(now[side] - was[side]) > HALF_PIXEL);
      return off.length ? [`${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''} ${off.map((side) => `${side} ${was[side].toFixed(1)}→${now[side].toFixed(1)}`).join(', ')}`] : [];
    });
  }

  async function hold(from: HTMLElement, over: HTMLElement, pointerType: string): Promise<void> {
    const start = centre(from);
    pointer('pointerdown', from, start, pointerType);
    if (pointerType === TOUCH) await new Promise((done) => setTimeout(done, LONGER_THAN_A_HOLD_MS));
    pointer('pointermove', window, centre(over), pointerType);
    await expect.poll(() => over.querySelector('[data-test="drop-reason"]')?.textContent).toContain('ZZ101');
    await settled();
  }
  const changesText = (el: Element) => el.closest('[data-test="load"], .cap, [data-test="placeholder"], .status-word') !== null;

  it.each([
    { width: DESKTOP, panel: 'courses', pointerType: MOUSE, from: 'tile-ZZ102' },
    { width: DESKTOP, panel: 'closed', pointerType: MOUSE, from: 'tile-ZZ102' },
    { width: DESKTOP, panel: 'courses', pointerType: MOUSE, from: 'pool-ZZ414' },
    { width: PHONE, panel: 'closed', pointerType: TOUCH, from: 'tile-ZZ102' },
  ] as const)('moves nothing but the held tile, from $from at $width px with the panel $panel', async ({ width, panel, pointerType, from }) => {
    await open(width, panel);
    await settled();
    const before = boxes();
    await hold(find(from), find('term-2026-2'), pointerType);
    expect(moved(before, changesText)).toEqual([]);
  });

  it.each([{ width: DESKTOP, pointerType: MOUSE }, { width: PHONE, pointerType: TOUCH }])('lands the tile exactly in the gap that was drawn for it at $width px', async ({ width, pointerType }) => {
    await open(width, 'closed');
    await settled();
    await hold(find('tile-ZZ102'), find('term-2026-2'), pointerType);
    const gap = find('placeholder').getBoundingClientRect();
    const others = [find('tile-ZZ101'), find('tile-ZZ201')].map((el) => ({ el, was: el.getBoundingClientRect().height }));
    pointer('pointerup', window, centre(find('term-2026-2')), pointerType);
    await expect.poll(() => find('term-2026-2').querySelector('[data-test="tile-ZZ102"]')).not.toBeNull();
    const landed = () => find('tile-ZZ102').getBoundingClientRect();
    await expect.poll(() => Math.abs(landed().left - gap.left)).toBeLessThanOrEqual(HALF_PIXEL);
    await settled();
    expect(Math.abs(landed().height - gap.height)).toBeLessThanOrEqual(HALF_PIXEL);
    if (width === DESKTOP) expect(Math.abs(landed().top - gap.top)).toBeLessThanOrEqual(HALF_PIXEL);
    for (const { el, was } of others) expect(Math.abs(el.getBoundingClientRect().height - was)).toBeLessThanOrEqual(HALF_PIXEL);
  });
});
