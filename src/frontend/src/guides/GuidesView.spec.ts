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
const portalDirectory = (w: VueWrapper) => w.find('#school-portal-directory');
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

  it.each([
    [1, true],
    [2, false],
  ])('puts the portal guide beside a lone card, and above more than one: %i', async (count, paired) => {
    const accounts: GuideListItem = { id: 'accounts-and-portals', group: 'accounts-and-portals', texts: { vi: text('Tài khoản và cổng', []) } };
    const others = LIST.filter((guide) => guide.id !== 'register-courses').slice(0, count);
    vi.mocked(fetchGuides).mockResolvedValue([accounts, ...others]);
    const w = await render();
    expect(w.get('.shelf').classes('pair')).toBe(paired);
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
    const link = portalDirectory(w).get('a[href="https://example.com/portal?x=1"]');
    expect(link.text()).toBe('Cổng thử (mở ở tab mới)');
    expect(link.attributes('target')).toBe('_blank');
    expect(link.attributes('rel')).toContain('noopener');
  });

  it('lists each checked portal address once for guests and prefers the current language', async () => {
    const home = { ...PORTAL, url: 'https://example.com' };
    const grades = { ...PORTAL, url: 'https://example.com/grades' };
    const portalGuide = (id: string, texts: GuideListItem['texts']): GuideListItem => ({ id, group: 'accounts-and-portals', texts });
    vi.mocked(fetchGuides).mockResolvedValue([
      portalGuide('fallback', { en: text('Fallback', [], { portal: { ...home, name: 'English portal' } }) }),
      portalGuide('localized', { vi: text('Local', [], { portal: { ...PORTAL, url: home.url + '/' } }) }),
      portalGuide('grades', { vi: text('Grades', [], { portal: grades }) }),
      portalGuide('stale', { vi: text('Stale', [], { portal: { ...PORTAL, url: 'https://example.com/stale' }, outOfDate: true }) }),
      portalGuide('insecure', { vi: text('Insecure', [], { portal: { ...PORTAL, url: 'http://example.com/insecure' } }) }),
      portalGuide('placeholder', { vi: text('Placeholder', [], { portal: { ...PORTAL, url: '#' } }) }),
      portalGuide('invalid', { vi: text('Invalid', [], { portal: { ...PORTAL, url: 'https://:' } }) }),
    ]);

    const w = await render();
    const directory = portalDirectory(w);
    expect(directory.get('h2').text()).toBe(GUIDE_MESSAGES.vi.board);
    const links = directory.findAll('a');
    expect(links.map((a) => a.attributes('href')).sort()).toEqual([home.url + '/', grades.url]);
    expect(links.map((a) => a.get('[lang]').text())).toEqual([PORTAL.name, PORTAL.name]);
    expect(links.map((a) => a.text())).toEqual([`${PORTAL.name} (mở ở tab mới)`, `${PORTAL.name} (mở ở tab mới)`]);
    expect(directory.findAll('.portal-address').map((el) => el.text()).sort()).toEqual(['example.com/', 'example.com/grades']);
    expect(links.map((link) => {
      const descriptionId = link.attributes('aria-describedby') ?? '';
      return document.getElementById(descriptionId)?.textContent?.trim();
    })).toEqual(['example.com/', 'example.com/grades']);
    expect(links[0]!.attributes('target')).toBe('_blank');
    expect(links[0]!.attributes('rel')).toBe('noopener noreferrer');

    await w.get('input[type="search"]').setValue('xyzzy');
    expect(w.find('[data-test="no-match"]').exists()).toBe(true);
    expect(portalDirectory(w).findAll('a')).toHaveLength(2);

    useLocale().set('en');
    await nextTick();
    expect(directory.get('h2').text()).toBe(GUIDE_MESSAGES.en.board);
    expect(directory.get('a[href="https://example.com/"] [lang="en"]').text()).toBe('English portal');
    expect(directory.get('a[href="https://example.com/grades"] [lang="vi"]').text()).toBe(PORTAL.name);
  });

  it.each([
    ['vi', 'Vi portal'],
    ['en', 'English portal'],
  ] as const)('shows the canonical address in the %s directory entry', async (lang, name) => {
    vi.mocked(fetchGuides).mockResolvedValue([
      {
        id: 'vi-portal',
        group: 'accounts-and-portals',
        texts: { vi: text('Vietnamese guide', [], { portal: { ...PORTAL, name: 'Vi portal', url: 'https://Portal.Example.edu/' } }) },
      },
      {
        id: 'en-portal',
        group: 'accounts-and-portals',
        texts: { en: text('English guide', [], { portal: { ...PORTAL, name: 'English portal', url: 'https://portal.example.edu' } }) },
      },
    ]);
    const w = await render();
    useLocale().set(lang);
    await nextTick();
    const directory = portalDirectory(w);
    expect(directory.findAll('a')).toHaveLength(1);
    expect(directory.get('a [lang]').text()).toBe(name);
    expect(directory.get('a').attributes('href')).toBe('https://portal.example.edu/');
    expect(directory.get('.portal-address').text()).toBe('portal.example.edu/');
  });

  it('keeps the directory hidden when published guides have no usable portal address', async () => {
    vi.mocked(fetchGuides).mockResolvedValue([
      {
        id: 'portal',
        group: 'accounts-and-portals',
        texts: { vi: text('Guide with an invalid address', [], { portal: { ...PORTAL, url: '#' } }) },
      },
    ]);
    const w = await render();
    expect(portalDirectory(w).exists()).toBe(false);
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
    expect(w.get('h1').text()).toBe('School task guides');
    expect(w.get('label').text()).toBe(GUIDE_MESSAGES.en.searchLabel);
    expect(tasks(w)).toEqual(['All', 'Registration', 'Tuition and fees']);
    expect(titles(w)).toEqual(['Register for courses', 'Hướng dẫn thử zz-vi-only', 'Pay tuition']);
    expect(document.title).toBe('School task guides · OmniCourse');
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
    expect(portalDirectory(w).exists()).toBe(false);
    expect(w.find('[data-test="no-match"]').exists()).toBe(false);
  });
});
