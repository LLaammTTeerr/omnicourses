import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { useLocale } from '../locale.js';
import { createAppRouter } from '../router.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import { fetchGuides, type GuideListItem, type GuideListText } from './api.js';
import GuidesView from './GuidesView.vue';
import { listText } from './testing/guide-fixtures.js';
import { GUIDE_MESSAGES } from './messages.js';

const { mockedFetchGuides } = vi.hoisted(() => ({ mockedFetchGuides: vi.fn() }));
vi.mock('./api.js', async (importOriginal) => ({ ...(await importOriginal<typeof import('./api.js')>()), fetchGuides: mockedFetchGuides }));

const PORTAL = { name: 'Cổng thử', url: 'https://example.com/portal?x=1', account: 'Tài khoản thử' };
const text = (title: string, keywords: string[], extra: Partial<GuideListText> = {}) =>
  listText({ title, keywords, portal: PORTAL, lastCheckedOn: '2026-11-01', ...extra });

const LIST: GuideListItem[] = [
  { id: 'pay-tuition', group: 'tuition-and-fees', texts: { vi: text('Đóng học phí', ['hoc phi']), en: text('Pay tuition', ['tuition']) } },
  { id: 'register-courses', group: 'registration', texts: { vi: text('Đăng ký học phần', ['dkhp']), en: text('Register for courses', ['register']) } },
  { id: 'zz-vi-only', group: 'registration', texts: { vi: text('Hướng dẫn thử zz-vi-only', ['zz-vi-only'], { outOfDate: true }) } },
];

let wrapper: VueWrapper | undefined;

async function render() {
  const pinia = createPinia();
  setActivePinia(pinia);
  const router = createAppRouter(createMemoryHistory());
  await router.push('/guides');
  await router.isReady();
  wrapper = mount(GuidesView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

const tasks = (w: VueWrapper) => w.findAll('[data-test="tasks"] button').map((button) => button.text());
const pressedTasks = (w: VueWrapper) => w.findAll('[data-test="tasks"] [aria-pressed="true"]').map((button) => button.text());
const boardCard = (w: VueWrapper) => w.get('.top [data-test="guide-accounts-and-portals"]');
const portalNames = (w: VueWrapper) => boardCard(w).findAll('[data-test="portal"]').map((chip) => chip.text());
const titles = (w: VueWrapper) => w.findAll('[data-test="title"]').map((a) => a.text());

describe('GuidesView (UC-10 steps 1–3)', () => {
  beforeEach(() => {
    vi.mocked(fetchGuides).mockResolvedValue(LIST);
  });

  it('features registration, then lists the guides in the order of the guides plan, with a button for each task', async () => {
    const w = await render();
    expect(tasks(w)).toEqual([GUIDE_MESSAGES.vi.allTasks, GUIDE_MESSAGES.vi.groups.registration, GUIDE_MESSAGES.vi.groups['tuition-and-fees']]);
    expect(titles(w)).toEqual(['Đăng ký học phần', 'Hướng dẫn thử zz-vi-only', 'Đóng học phí']);
    expect(w.findAll('.featured [data-test="title"]').map((title) => title.text())).toEqual(['Đăng ký học phần']);
  });

  it('puts no line of text between the title, the search field and the tasks', async () => {
    const w = await render();
    expect(w.findAll('.finder p')).toHaveLength(0);
    expect(w.get('input[type="search"]').attributes('placeholder')).toBe(GUIDE_MESSAGES.vi.searchLabel);
  });

  it('shows one task at a time, and searches every task again once the student types', async () => {
    const w = await render();
    await w.findAll('[data-test="tasks"] button')[2]!.trigger('click');
    expect(titles(w)).toEqual(['Đóng học phí']);
    expect(pressedTasks(w)).toEqual([GUIDE_MESSAGES.vi.groups['tuition-and-fees']]);
    await w.get('input[type="search"]').setValue('dang ky');
    expect(titles(w)).toEqual(['Đăng ký học phần']);
    expect(pressedTasks(w)).toEqual([GUIDE_MESSAGES.vi.allTasks]);
  });

  it('puts the portal guide in a tile that names the first portals', async () => {
    const accounts: GuideListItem = { id: 'accounts-and-portals', group: 'accounts-and-portals', texts: { vi: text('Tài khoản và cổng', []) } };
    vi.mocked(fetchGuides).mockResolvedValue([...LIST, accounts]);
    const w = await render();
    expect(w.get('.top [data-test="guide-accounts-and-portals"]').text()).toBe(`Tài khoản và cổng${PORTAL.name}`);
    expect(titles(w).filter((title) => title === 'Tài khoản và cổng')).toHaveLength(1);
  });

  it('gives the hero to the first other guide while the registration guide is not published', async () => {
    const accounts: GuideListItem = { id: 'accounts-and-portals', group: 'accounts-and-portals', texts: { vi: text('Tài khoản và cổng', []) } };
    vi.mocked(fetchGuides).mockResolvedValue([accounts, LIST[0]!]);
    const w = await render();
    expect(w.get('.featured').text()).toContain('Đóng học phí');
    expect(w.get('.top').classes('split')).toBe(true);
    expect(w.find('.grid').exists()).toBe(false);
  });

  it('gives the whole row to the portal guide when it is the only one', async () => {
    vi.mocked(fetchGuides).mockResolvedValue([{ id: 'accounts-and-portals', group: 'accounts-and-portals', texts: { vi: text('Tài khoản và cổng', []) } }]);
    const w = await render();
    expect(titles(w)).toEqual(['Tài khoản và cổng']);
    expect(w.find('.featured').exists()).toBe(false);
    expect(w.get('.top').classes('split')).toBe(false);
  });

  it('names the task and the portal on a card that leads to its guide and to a portal that is still checked (A1)', async () => {
    const w = await render();
    const entry = w.get('[data-test="guide-register-courses"]');
    expect(entry.get(`a[href="${PORTAL.url}"]`).text()).toBe('Cổng thử (mở ở tab mới)');
    expect(w.get('[data-test="guide-pay-tuition"]').text()).toBe('Đóng học phíHọc phí và lệ phíCổng thử (mở ở tab mới)');
    expect(w.get('[data-test="guide-zz-vi-only"]').text()).toContain(PORTAL.name);
    expect(w.text()).not.toContain(PORTAL.account);
    expect(entry.findAll('a').map((link) => link.attributes('href'))).toEqual(['/guides/register-courses', PORTAL.url]);
    expect(w.get('[data-test="guide-zz-vi-only"]').findAll('a').map((link) => link.attributes('href'))).toEqual(['/guides/zz-vi-only']);
    const link = entry.get('a[href="https://example.com/portal?x=1"]');
    expect(link.text()).toBe('Cổng thử (mở ở tab mới)');
    expect(link.attributes('target')).toBe('_blank');
    expect(link.attributes('rel')).toContain('noopener');
  });

  it('names each checked portal once on the portal card, which opens the accounts guide, and prefers the current language', async () => {
    const guide = (id: string, texts: GuideListItem['texts']): GuideListItem => ({ id, group: 'accounts-and-portals', texts });
    const at = (name: string, url: string, extra: Partial<GuideListText> = {}) => text(name, [], { portal: { ...PORTAL, name, url }, ...extra });
    vi.mocked(fetchGuides).mockResolvedValue([
      guide('fallback', { en: at('English portal', 'https://example.com') }),
      guide('localized', { vi: at('Trang chủ', 'https://Example.com/') }),
      guide('accounts-and-portals', { vi: at('Cổng điểm', 'https://example.com/grades') }),
      guide('stale', { vi: at('Stale', 'https://example.com/stale', { outOfDate: true }) }),
      guide('insecure', { vi: at('Insecure', 'http://example.com/insecure') }),
      guide('placeholder', { vi: at('Placeholder', '#') }),
      guide('invalid', { vi: at('Invalid', 'https://:') }),
    ]);
    const w = await render();
    expect(portalNames(w)).toEqual(['Trang chủ', 'Cổng điểm']);
    expect(boardCard(w).find('[data-test="more-portals"]').exists()).toBe(false);
    expect(boardCard(w).get('a').attributes('href')).toBe('/guides/accounts-and-portals');

    useLocale().set('en');
    await nextTick();
    expect(portalNames(w)).toEqual(['English portal', 'Cổng điểm']);
  });

  it('counts the portals that the portal card does not name', async () => {
    const guides = Array.from({ length: 5 }, (_, i): GuideListItem => ({
      id: i ? `zz-${i}` : 'accounts-and-portals',
      group: 'accounts-and-portals',
      texts: { vi: text(`Guide ${i}`, [], { portal: { ...PORTAL, name: `Portal ${i}`, url: `https://example.com/${i}` } }) },
    }));
    vi.mocked(fetchGuides).mockResolvedValue(guides);
    const w = await render();
    expect(portalNames(w)).toEqual(['Portal 0', 'Portal 1']);
    expect(boardCard(w).get('[data-test="more-portals"]').text()).toBe('+3');
  });

  it('names no portal when no guide has a usable portal address', async () => {
    vi.mocked(fetchGuides).mockResolvedValue([
      { id: 'accounts-and-portals', group: 'accounts-and-portals', texts: { vi: text('Guide with an invalid address', [], { portal: { ...PORTAL, url: '#' } }) } },
    ]);
    const w = await render();
    expect(portalNames(w)).toEqual([]);
    expect(titles(w)).toEqual(['Guide with an invalid address']);
  });

  it('narrows the list as the student types, in either language', async () => {
    const w = await render();
    await w.get('input[type="search"]').setValue('tuition');
    expect(titles(w)).toEqual(['Đóng học phí']);
    await w.get('input[type="search"]').setValue('dang ky');
    expect(titles(w)).toEqual(['Đăng ký học phần']);
  });

  it.each([
    ['vi', 'học phí', 'Tài khoản và cổng thông tin'],
    ['vi', 'hoc phi', 'Tài khoản và cổng thông tin'],
    ['en', 'tuition', 'Accounts and portals'],
    ['en', 'payment deadline', 'Accounts and portals'],
  ] as const)('finds the accounts guide from its displayed body or portal name in %s for %s', async (lang, query, title) => {
    const accounts = {
      id: 'accounts-and-portals',
      group: 'accounts-and-portals',
      texts: {
        vi: { ...text('Tài khoản và cổng thông tin', ['tài khoản']), searchText: ['Thu học phí online'] },
        en: { ...text('Accounts and portals', ['account']), searchText: ['Online tuition portal', 'Check the payment deadline.'] },
      },
    } satisfies GuideListItem;
    vi.mocked(fetchGuides).mockResolvedValue([accounts, LIST[1]!]);
    const w = await render();
    useLocale().set(lang);
    await w.get('input[type="search"]').setValue(query);
    expect(titles(w)).toEqual([title]);
  });

  it('searches the displayed translation for body text', async () => {
    const guide = { ...LIST[1]!, texts: { ...LIST[1]!.texts, en: { ...LIST[1]!.texts.en!, searchText: ['activation code'] } } } satisfies GuideListItem;
    vi.mocked(fetchGuides).mockResolvedValue([guide]);
    const w = await render();
    await w.get('input[type="search"]').setValue('activation code');
    expect(titles(w)).toEqual([]);
    useLocale().set('en');
    await nextTick();
    expect(titles(w)).toEqual(['Register for courses']);
  });

  it('says no guide covers the query and offers the task groups to browse (A2)', async () => {
    const w = await render();
    const regions = statusRegions(w);
    await w.get('input[type="search"]').setValue('xyzzy');
    const empty = w.get('[data-test="no-match"]');
    expect(empty.text()).toContain(GUIDE_MESSAGES.vi.noMatch);
    expect(regions).toContain(statusRegionOf(empty));
    expect(empty.findAll('button').map((b) => b.text())).toEqual([GUIDE_MESSAGES.vi.groups.registration, GUIDE_MESSAGES.vi.groups['tuition-and-fees']]);
    expect(empty.findAll('a')).toHaveLength(0);

    await empty.findAll('button')[1]!.trigger('click');
    await flushPromises();
    expect((w.get('input[type="search"]').element as HTMLInputElement).value).toBe('');
    expect(titles(w)).toEqual(['Đóng học phí']);
    expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement?.textContent?.trim()).toBe('Học phí và lệ phí');
  });

  it('says no guide covers a query typed while the guides load, in a status region that was there and empty before they arrived', async () => {
    let answer!: (guides: GuideListItem[]) => void;
    vi.mocked(fetchGuides).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const w = await render();
    await w.get('input[type="search"]').setValue('xyzzy');
    const regions = statusRegions(w);
    expect(regions.map((region) => region.textContent)).toEqual(['', '']);

    answer(LIST);
    await flushPromises();
    const empty = w.get('[data-test="no-match"]');
    expect(empty.text()).toContain(GUIDE_MESSAGES.vi.noMatch);
    expect(regions).toContain(statusRegionOf(empty));
  });

  it('marks an out-of-date guide, and a guide written in one language only', async () => {
    const w = await render();
    expect(w.get('[data-test="guide-zz-vi-only"]').text()).toContain(GUIDE_MESSAGES.vi.outOfDateChip);
    expect(w.get('[data-test="guide-register-courses"]').text()).not.toContain(GUIDE_MESSAGES.vi.outOfDateChip);

    useLocale().set('en');
    await nextTick();
    const viOnly = w.get('[data-test="guide-zz-vi-only"]');
    expect(viOnly.text()).toContain(GUIDE_MESSAGES.en.onlyOtherLanguage);
    expect(viOnly.text()).toContain(GUIDE_MESSAGES.en.outOfDateChip);
    expect(viOnly.get('[data-test="title"]').attributes('lang')).toBe('vi');
    expect(w.get('[data-test="guide-register-courses"]').findAll('.chip')).toHaveLength(0);
  });

  it('switches every label to English', async () => {
    const w = await render();
    useLocale().set('en');
    await nextTick();
    expect(w.get('h1').text()).toBe('Guides');
    expect(w.get('label').text()).toBe(GUIDE_MESSAGES.en.searchLabel);
    expect(tasks(w)).toEqual(['All', 'Registration', 'Tuition and fees']);
    expect(titles(w)).toEqual(['Register for courses', 'Hướng dẫn thử zz-vi-only', 'Pay tuition']);
    expect(document.title).toBe('Guides · OmniCourse');
  });

  it('shows a load error in plain words with a way to try again, and keeps the details in the console', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('GET /guides failed: 503');
    vi.mocked(fetchGuides).mockRejectedValueOnce(failure);
    const w = await render();
    expect(w.get('[role="alert"]').text()).toContain(GUIDE_MESSAGES.vi.loadFailed);
    expect(w.get('[role="alert"]').text()).not.toContain('503');
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), failure);
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(titles(w)).toHaveLength(3);
  });

  it('says when no guide is published yet', async () => {
    vi.mocked(fetchGuides).mockResolvedValue([]);
    const w = await render();
    expect(w.text()).toContain(GUIDE_MESSAGES.vi.noGuides);
    expect(titles(w)).toEqual([]);
    expect(w.find('[data-test="no-match"]').exists()).toBe(false);
  });
});
