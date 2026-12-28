import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SelectMenu from '../components/SelectMenu.vue';
import { useLocale } from '../locale.js';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import type { PlanTerm } from './api.js';
import { rememberLastPlan } from './last-plan.js';
import NextTermCodes from './NextTermCodes.vue';
import { course, CURRICULUM, ELECTIVE_GROUP, listItem, OTHER_ID, plan, PLAN_ID } from './testing/fixtures.js';

const TERM_1_2026 = new Date('2026-11-10T03:00:00Z');
const NEXT = { year: 2026, number: 2 as const };
const EARLIER = { year: 2026, number: 1 as const };
const slot = { kind: 'slot' as const, courseCode: null, requirementGroupId: ELECTIVE_GROUP, credits: 4 };
const CURRICULUM_ROUTE = 'GET /programs/APCS/curricula/2024';

const routes = (terms: PlanTerm[] = [{ term: NEXT, placements: [course('ZZ101'), course('ZZ201'), slot] }]) => ({
  'GET /plans': { plans: [listItem()] },
  [`GET /plans/${PLAN_ID}`]: plan(terms),
  [CURRICULUM_ROUTE]: CURRICULUM,
});

let wrapper: VueWrapper | undefined;
const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: TERM_1_2026 });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  writeText.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
});

async function render({ signedIn = true, lang = 'en' as 'vi' | 'en' } = {}): Promise<VueWrapper> {
  const { pinia, router } = await setup('/guides/register-courses', { signedIn });
  useLocale().set(lang);
  wrapper = mount(NextTermCodes, { global: { plugins: [pinia, router] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

const rows = (w: VueWrapper) => w.findAll('[data-test="term-course"]').map((row) => row.text());

describe('next term course codes (UC-10 A4)', () => {
  it('lists the courses and slots of the next term only, with a link to the plan', async () => {
    mockApi(routes([{ term: EARLIER, placements: [course('ZZ102')] }, { term: NEXT, placements: [course('ZZ101'), course('ZZ201'), slot] }]));
    const w = await render();
    expect(w.get('h2').text()).toBe('Course codes · Term 2 2026–2027');
    expect(rows(w)).toEqual([
      'ZZ101Nhập môn thử4 credits',
      'ZZ201Giải thuật thử3 credits',
      'Not chosen yetTự chọn Computer Science (C)4 credits',
    ]);
    expect(w.get('[data-test="choose-slot"]').attributes('href')).toBe(`/plans/${PLAN_ID}`);
    expect(w.findComponent(SelectMenu).exists()).toBe(false);
  });

  it('speaks Vietnamese', async () => {
    mockApi(routes());
    const w = await render({ lang: 'vi' });
    expect(w.get('h2').text()).toBe('Mã học phần · HK2 2026–2027');
    expect(rows(w)[0]).toBe('ZZ101Nhập môn thử4 tín chỉ');
    expect(rows(w)[2]).toContain('Chưa chọn');
    expect(w.get('[data-test="copy-all"]').text()).toBe('Chép tất cả');
    expect(w.get('[data-test="copy-code"]').attributes('aria-label')).toBe('Chép ZZ101');
  });

  it('copies one code, then all of them, and announces it', async () => {
    mockApi(routes());
    const w = await render();
    const regions = statusRegions(w);

    await w.get('[data-test="copy-code"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenLastCalledWith('ZZ101');
    expect(regions).toContain(statusRegionOf(w.get('[data-test="copied"]')));
    expect(w.get('[data-test="copied"]').text()).toBe('Copied ZZ101');

    await w.get('[data-test="copy-all"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenLastCalledWith('ZZ101, ZZ201');
  });

  it('selects the codes for a manual copy when the browser refuses the clipboard', async () => {
    mockApi(routes());
    writeText.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
    const w = await render();

    await w.get('[data-test="copy-all"]').trigger('click');
    await flushPromises();

    const field = w.get<HTMLInputElement>('[data-test="manual-copy"]').element;
    expect(field.value).toBe('ZZ101, ZZ201');
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
    expect(w.text()).toContain('Copy the selected text');
  });

  it('keeps the focus on the button when the old copy command works', async () => {
    mockApi(routes());
    writeText.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(() => true) });
    const w = await render();
    const button = w.get<HTMLButtonElement>('[data-test="copy-code"]');

    button.element.focus();
    await button.trigger('click');
    await flushPromises();
    Reflect.deleteProperty(document, 'execCommand');

    expect(w.find('[data-test="manual-copy"]').exists()).toBe(false);
    expect(document.activeElement).toBe(button.element);
    expect(w.get('[data-test="copied"]').text()).toBe('Copied ZZ101');
  });

  it('offers no "Copy all" for a single code', async () => {
    mockApi(routes([{ term: NEXT, placements: [course('ZZ101'), slot] }]));
    const w = await render();
    expect(w.findAll('[data-test="copy-code"]')).toHaveLength(1);
    expect(w.find('[data-test="copy-all"]').exists()).toBe(false);
  });

  it('offers no "Copy all" when the next term holds only slots', async () => {
    mockApi(routes([{ term: NEXT, placements: [slot] }]));
    const w = await render();
    expect(rows(w)).toHaveLength(1);
    expect(w.find('[data-test="copy-all"]').exists()).toBe(false);
    expect(w.find('[data-test="copy-code"]').exists()).toBe(false);
  });

  it('lists a retaken course in the term the plan places it again', async () => {
    mockApi(routes([{ term: EARLIER, placements: [course('ZZ101')] }, { term: NEXT, placements: [course('ZZ101')] }]));
    const w = await render();
    expect(rows(w)).toEqual(['ZZ101Nhập môn thử4 credits']);
  });

  it('keeps the code of a course that left the curriculum', async () => {
    mockApi(routes([{ term: NEXT, placements: [course('ZZ999')] }]));
    const w = await render();
    expect(rows(w)).toEqual(['ZZ999']);
  });

  it('says when nothing is planned in the next term, with a link to the plan', async () => {
    mockApi(routes([{ term: EARLIER, placements: [course('ZZ101')] }]));
    const w = await render();
    const empty = w.get('[data-test="empty-term"]');
    expect(empty.text()).toContain('Nothing planned in this term');
    expect(empty.get('a').attributes('href')).toBe(`/plans/${PLAN_ID}`);
  });

  it('opens on the last plan and lets the student pick another', async () => {
    rememberLastPlan(OTHER_ID);
    mockApi({
      ...routes(),
      'GET /plans': { plans: [listItem(), listItem({ id: OTHER_ID, name: 'Second' })] },
      [`GET /plans/${OTHER_ID}`]: plan([{ term: NEXT, placements: [course('ZZ102')] }], { id: OTHER_ID }),
    });
    const w = await render();
    expect(rows(w)).toEqual(['ZZ102Cấu trúc thử4 credits']);

    w.findComponent(SelectMenu).vm.$emit('update:modelValue', PLAN_ID);
    await flushPromises();
    expect(rows(w)).toHaveLength(3);
  });

  it('offers to make a plan when there is none', async () => {
    mockApi({ 'GET /plans': { plans: [] } });
    const w = await render();
    expect(w.get('[data-test="make-plan"]').attributes('href')).toBe('/plans');
  });

  it.each([
    ['en', 'Sign in to see your course codes'],
    ['vi', 'Đăng nhập để xem mã học phần của bạn'],
  ] as const)('offers a signed-out reader one sign-in link back to the guide, in %s', async (lang, line) => {
    const fetch = mockApi({});
    const w = await render({ signedIn: false, lang });
    expect(w.text()).toBe(line);
    expect(w.get('a').attributes('href')).toBe('/sign-in?redirect=/guides/register-courses');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says when the plans cannot be loaded, and tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let attempts = 0;
    mockApi({ ...routes(), 'GET /plans': () => (++attempts === 1 ? status(503)() : Response.json({ plans: [listItem()] })) });
    const w = await render();
    expect(w.get('[role="alert"]').text()).toContain('Could not load your plan');

    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(rows(w)).toHaveLength(3);
  });
});
