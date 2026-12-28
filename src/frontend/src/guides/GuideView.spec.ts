import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createMemoryHistory, type Router } from 'vue-router';
import { useLocale } from '../locale.js';
import { createAppRouter } from '../router.js';
import { fetchGuide, type Guide, type GuideText } from './api.js';
import GuideView from './GuideView.vue';
import { guideText } from './testing/guide-fixtures.js';
import { GUIDE_MESSAGES } from './messages.js';

const { mockedFetchGuide } = vi.hoisted(() => ({ mockedFetchGuide: vi.fn() }));
vi.mock('./api.js', async (importOriginal) => ({ ...(await importOriginal<typeof import('./api.js')>()), fetchGuide: mockedFetchGuide }));

const text = (lang: 'vi' | 'en', extra: Partial<GuideText> = {}): GuideText =>
  guideText({
    title: lang === 'vi' ? 'Hướng dẫn thử' : 'Test guide',
    keywords: ['zz-fresh'],
    portal: { name: lang === 'vi' ? 'Cổng thử' : 'Test portal', url: 'https://example.com/portal/register', account: 'Test account' },
    version: 3,
    lastCheckedOn: '2026-11-01',
    changeNote: lang === 'vi' ? 'Sửa bước 2.' : 'Fixed step 2.',
    lastCheckedBy: 'Test team',
    summary: lang === 'vi' ? 'Việc này để làm gì.' : 'What the task is for.',
    when: { text: lang === 'vi' ? 'Mỗi học kỳ.' : 'Each term.', announcement: { label: 'Announcement', url: 'https://example.com/news' } },
    appliesTo: lang === 'vi' ? 'Mọi chương trình' : 'All programs',
    prepare: [{ text: 'A test account.', link: { label: 'Your transcript', url: '/transcript' } }],
    steps: [{ text: 'Open the test portal.' }, { text: 'Press “Gửi”.', link: { label: 'Help page', url: 'https://example.com/help' } }],
    notes: [
      { text: 'A regulation note.', source: { kind: 'regulation', document: 'Test regulation', clause: 'Article 1', url: 'https://example.com/reg.pdf' } },
      { text: 'A team note.', source: { kind: 'team' } },
    ],
    citations: [{ document: 'Test regulation', clause: 'Article 2', url: 'https://example.com/reg.pdf' }],
    ifPortalDown: 'Go to the test office.',
    related: [{ label: 'Pay tuition', url: '/guides/pay-tuition' }],
    ...extra,
  });

const GUIDE: Guide = { id: 'zz-fresh', group: 'registration', texts: { vi: text('vi'), en: text('en') } };

let wrapper: VueWrapper | undefined;
let router: Router;

async function render(guide: Guide | null = GUIDE, lang: 'vi' | 'en' = 'en') {
  vi.mocked(fetchGuide).mockResolvedValue(guide);
  const pinia = createPinia();
  setActivePinia(pinia);
  useLocale().set(lang);
  router = createAppRouter(createMemoryHistory());
  await router.push('/guides/zz-fresh');
  await router.isReady();
  wrapper = mount(GuideView, { props: { id: 'zz-fresh' }, global: { plugins: [pinia, router] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

describe('GuideView (UC-10 steps 4–6)', () => {
  it('shows every part of UC-10 step 5', async () => {
    const w = await render();
    expect(w.get('h1').text()).toBe('Test guide');
    expect(w.text()).toContain('What the task is for.');
    expect(w.text()).toContain('Each term.');
    expect(w.get('a[href="https://example.com/news"]').text()).toContain('Announcement');
    expect(w.text()).toContain('All programs');
    expect(w.text()).toContain('A test account.');
    expect(w.findAll('[data-test="steps"] > li').map((li) => li.text())).toEqual(['Open the test portal.', 'Press “Gửi”. Help page (opens in a new tab)']);
    expect(w.text()).toContain('A regulation note.');
    expect(w.get('a[href="https://example.com/reg.pdf"]').text()).toContain('Test regulation, Article 1');
    expect(w.text()).toContain("The OmniCourse team's experience");
    expect(w.text()).toContain('Go to the test office.');
    expect(w.findAll('.head .chip').map((chip) => chip.text())).toEqual(['Registration', 'Version 3', 'Last checked 1 Nov 2026']);
    expect(w.get('[data-test="version-number"]').text()).toBe('Version 3');
    expect(w.get('[data-test="last-checked"]').text()).toBe('Last checked 1 Nov 2026');
    const history = w.get('[data-test="version"] button');
    expect(history.attributes('aria-expanded')).toBe('false');
    await history.trigger('click');
    expect(history.attributes('aria-expanded')).toBe('true');
    expect(w.get('#guide-history').classes()).toContain('open');
    expect(w.get('#guide-history').text()).toBe('Checked by Test teamFixed step 2.');
    expect(document.title).toBe('Test guide · OmniCourse');
  });

  it('opens the portal in a new tab at the address of the content file (step 6)', async () => {
    const w = await render();
    const open = w.get('[data-test="open-portal"]');
    expect(open.text()).toContain('Open Test portal');
    expect(open.attributes('href')).toBe('https://example.com/portal/register');
    expect(open.attributes('target')).toBe('_blank');
    expect(open.attributes('rel')).toContain('noopener');
    expect([w.get('[data-test="account"] dt').text(), w.get('[data-test="account"] dd').text()]).toEqual(['Account', 'Test account']);
  });

  it('keeps OmniCourse links in the app', async () => {
    const w = await render();
    expect(w.get('a[href="/guides/pay-tuition"]').attributes('target')).toBeUndefined();
    expect(w.get('a[href="/transcript"]').attributes('target')).toBeUndefined();
  });

  it('warns when the guide is out of date, and stays readable (A5)', async () => {
    const fresh = await render();
    expect(fresh.find('[data-test="out-of-date"]').exists()).toBe(false);
    fresh.unmount();

    const stale = await render({ ...GUIDE, texts: { en: text('en', { outOfDate: true, lastCheckedOn: '2026-05-12' }) } });
    expect(stale.get('[data-test="out-of-date"]').text()).toContain('Last checked on 12 May 2026');
    expect(stale.findAll('[data-test="steps"] > li')).toHaveLength(2);
  });

  it('shows the one language a guide has, with a note (A8)', async () => {
    const w = await render({ ...GUIDE, texts: { vi: text('vi') } }, 'en');
    expect(w.get('h1').text()).toBe('Hướng dẫn thử');
    expect(w.get('h1').attributes('lang')).toBe('vi');
    expect(w.text()).toContain(GUIDE_MESSAGES.en.fallbackNote);
  });

  it.each([
    ['register-courses', true],
    ['zz-fresh', false],
  ])('offers the course codes of the next term on the registration guide only: %s', async (id, offered) => {
    const w = await render({ ...GUIDE, id });
    expect(w.find('[data-test="term-codes"]').exists()).toBe(offered);
  });

  it('switches language without changing the address', async () => {
    const w = await render();
    useLocale().set('vi');
    await nextTick();
    expect(w.get('h1').text()).toBe('Hướng dẫn thử');
    expect(w.text()).toContain('Kiểm tra lần cuối 01/11/2026');
    expect(router.currentRoute.value.fullPath).toBe('/guides/zz-fresh');
  });

  it('shows "guide not found" with a link back to Guides', async () => {
    const w = await render(null, 'vi');
    const notFound = w.get('[data-test="not-found"]');
    expect(notFound.get('h1').text()).toBe(GUIDE_MESSAGES.vi.notFoundTitle);
    expect(notFound.get('a').attributes('href')).toBe('/guides');
    expect(document.title).toBe('Không tìm thấy hướng dẫn · OmniCourse');
  });

  it('treats a guide with no text as not found', async () => {
    const w = await render({ ...GUIDE, texts: {} });
    expect(w.find('[data-test="not-found"]').exists()).toBe(true);
  });

  it('loads the new guide when the address changes to another one', async () => {
    const w = await render();
    vi.mocked(fetchGuide).mockResolvedValue({ ...GUIDE, id: 'zz-other', texts: { en: text('en', { title: 'Other guide' }) } });
    await w.setProps({ id: 'zz-other' });
    await flushPromises();
    expect(fetchGuide).toHaveBeenLastCalledWith('zz-other');
    expect(w.get('h1').text()).toBe('Other guide');
  });

  it('shows a load error in plain words with a way to try again, and keeps the details in the console', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('GET /guides/zz-fresh failed: 500');
    vi.mocked(fetchGuide).mockRejectedValueOnce(failure);
    const w = await render();
    expect(w.get('[role="alert"]').text()).toContain(GUIDE_MESSAGES.en.loadFailed);
    expect(w.get('[role="alert"]').text()).not.toContain('500');
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), failure);
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(w.get('h1').text()).toBe('Test guide');
  });

  it('shows the portal board of G01', async () => {
    const board = [{ name: 'Board portal', url: 'https://portal.example.com', account: 'Student account', purpose: 'Registration and grades' }];
    const w = await render({ ...GUIDE, texts: { en: text('en', { portals: board }) } });
    const entry = w.get('[data-test="board"] > li');
    expect(entry.text()).toContain('Board portal');
    expect(entry.text()).toContain('Registration and grades');
    expect(entry.get('a').attributes('target')).toBe('_blank');
  });

  it('falls back to the raw address string when a portal URL is not a valid URL', async () => {
    const w = await render({
      ...GUIDE,
      texts: {
        en: text('en', {
          portal: { name: 'Relative portal', url: 'not-a-valid-url', account: 'Student account' },
          portals: [{ name: 'Board relative', url: 'also-not-a-url', account: 'Student account', purpose: 'Testing' }],
        }),
      },
    });
    expect(w.findAll('.host').map((el) => el.text())).toEqual(['also-not-a-url', 'not-a-valid-url']);
  });
});
