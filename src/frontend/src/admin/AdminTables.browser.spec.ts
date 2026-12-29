import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp, page, server, userEvent } from 'vitest/browser';
import App from '../App.vue';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { adminPrograms, BASE_GROUP, course, curriculum, ELECTIVE_GROUP, PROGRAM_ADMIN } from './testing/fixtures.js';

const DRAG_STEPS = 12;
const ABOVE_ROW_PX = 20;
const TWO_PANES = [1280, 900] as const;
const PHONE = [400, 900] as const;

interface MouseProtocol {
  send: (method: 'Input.dispatchMouseEvent', event: Record<string, unknown>) => Promise<unknown>;
}

async function mouse(type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', x: number, y: number, buttons = 1, clickCount = 1): Promise<void> {
  const frame = window.frameElement!.getBoundingClientRect();
  const scale = frame.width / window.innerWidth;
  await (cdp() as unknown as MouseProtocol).send('Input.dispatchMouseEvent', { type, x: frame.left + x * scale, y: frame.top + y * scale, button: 'left', buttons, clickCount });
}

async function drag(from: [number, number], to: [number, number]): Promise<void> {
  await mouse('mousePressed', ...from);
  for (let step = 1; step <= DRAG_STEPS; step++) await mouse('mouseMoved', from[0] + ((to[0] - from[0]) * step) / DRAG_STEPS, from[1] + ((to[1] - from[1]) * step) / DRAG_STEPS);
  await mouse('mouseReleased', ...to, 0);
}

const COURSES = [course('ZZ101', { prerequisites: null }), course('ZZ102', { prerequisites: [] }), course('ZZ103', { prerequisites: [] })];
let unmount = (): void => {};
afterEach(() => unmount());

async function open([width, height]: readonly [number, number], courses = COURSES): Promise<void> {
  await page.viewport(width, height);
  mockApi({
    'GET /admin/grants': PROGRAM_ADMIN,
    'GET /notifications/unread-count': { unread: 0 },
    'GET /admin/programs': { programs: [adminPrograms().programs[1]] },
    'GET /programs/ZZPROG/curricula/2024': curriculum([{ ...BASE_GROUP, courses }, ELECTIVE_GROUP]),
  });
  const { pinia, router } = await setup('/admin/curriculum');
  const app = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  unmount = () => app.unmount();
  await expect.poll(() => document.querySelectorAll('[data-test="group-row"]').length).toBe(2);
  await document.fonts.ready;
}

const find = (selector: string) => document.querySelector<HTMLElement>(selector);
const box = (selector: string) => find(selector)!.getBoundingClientRect();
const NONE = '[data-course="ZZ102"] [data-test="prerequisites"] .rule-value > span';

describe.runIf(server.browser === 'chromium')('selecting the text of one rule with the mouse', () => {
  it('takes only that text when the drag strays into the row above, and on a triple click', async () => {
    await open(TWO_PANES);
    find(NONE)!.scrollIntoView({ block: 'center' });
    const text = box(NONE);
    const middle = text.top + text.height / 2;
    await drag([text.right - 1, middle], [text.left + 1, text.top - ABOVE_ROW_PX]);
    expect(find(NONE)!.textContent).toContain(getSelection()!.toString().trim());
    expect(getSelection()!.toString().trim().length).toBeGreaterThan(2);
    getSelection()!.removeAllRanges();
    for (let click = 1; click <= 3; click++) {
      await mouse('mousePressed', text.left + 5, middle, 1, click);
      await mouse('mouseReleased', text.left + 5, middle, 0, click);
    }
    expect(getSelection()!.toString().trim()).toBe(find(NONE)!.textContent);
    expect(find('dialog[open]')).toBeNull();
  });
});

describe('the groups and the courses of a cohort', () => {
  it('shows the opened group beside the list on a wide screen, both in view, with no control cut off', async () => {
    await open(TWO_PANES);
    await userEvent.click(find(`[data-group-name="${ELECTIVE_GROUP.name}"] [data-test="group-open"]`)!);
    await expect.poll(() => find('[data-test="group-panel"]')?.dataset.groupId).toBe(ELECTIVE_GROUP.id);
    const [list, panel] = [box('.admin-groups'), box('[data-test="group-panel"]')];
    expect(panel.left).toBeGreaterThan(list.right);
    expect(panel.top).toBeLessThan(window.innerHeight / 2);
    await userEvent.click(find(`[data-group-name="${BASE_GROUP.name}"] [data-test="group-open"]`)!);
    await expect.poll(() => find('[data-test="unlink-course"]')).not.toBeNull();
    const table = box('.admin-courses');
    const wrap = box('.table-wrap.long');
    expect(table.right).toBeLessThanOrEqual(wrap.right + 1);
    expect(box('[data-test="unlink-course"]').right).toBeLessThanOrEqual(wrap.right);
  });

  it('keeps a rule that is not recorded on one line', async () => {
    await open(TWO_PANES);
    await userEvent.click(find(`[data-group-name="${BASE_GROUP.name}"] [data-test="group-open"]`)!);
    await expect.poll(() => find('.gap-mark')).not.toBeNull();
    const mark = find('.gap-mark')!;
    expect(mark.getClientRects()).toHaveLength(1);
  });

  it('keeps the column names in view while a long group scrolls', async () => {
    await open(TWO_PANES, Array.from({ length: 40 }, (_, i) => course(`ZZ${200 + i}`)));
    const wrap = find('.table-wrap.long')!;
    wrap.scrollTop = wrap.scrollHeight;
    await expect.poll(() => wrap.scrollTop).toBeGreaterThan(0);
    expect(Math.abs(box('.admin-courses thead th').top - wrap.getBoundingClientRect().top)).toBeLessThanOrEqual(2);
  });

  it('opens a group in a drawer on a phone, only once it is asked for', async () => {
    await open(PHONE);
    expect(find('[data-test="group-panel"]')).toBeNull();
    await userEvent.click(find(`[data-group-name="${BASE_GROUP.name}"] [data-test="group-open"]`)!);
    await expect.poll(() => find('dialog[open] [data-test="group-panel"]')).not.toBeNull();
    await expect.poll(() => document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE[0]);
  });
});
