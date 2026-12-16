import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { createMemoryHistory } from 'vue-router';
import { API_URL } from '../api.js';
import { LANG_STORAGE_KEY } from '../locale.js';
import { createAppRouter } from '../router.js';
import '../styles.css';
import { axeFindings } from '../testing/axe.js';
import { HEALTHY } from '../testing/health.js';
import HomeView from './HomeView.vue';
import { restoreMocksAfterCheckingCalls } from '../testing/fetch.js';

const DESKTOP_WIDTH = 1280;
const PHONE_WIDTH = 360;
const VIEWPORT_HEIGHT = 800;
const WALKTHROUGH_AXE_RULES = ['heading-order', 'aria-allowed-role', 'list', 'listitem'] as const;
const WALKTHROUGH = [
  {
    lang: 'vi',
    featuresHeading: 'Mọi thứ về việc học, xếp gọn trong một màn hình.',
    heading: 'Bắt đầu với ba bước',
    promiseHeading: 'Ba điều không bao giờ làm.',
    steps: [
      ['Thiết lập hồ sơ', 'Chọn chương trình, khóa tuyển và mục tiêu học tập.'],
      ['Nhập bảng điểm', 'Dán bảng điểm hoặc nhập từng môn. Kiểm tra từng dòng trước khi lưu.'],
      ['Xếp lộ trình', 'Kéo thả môn vào học kỳ hoặc điền mục tiêu để tạo lộ trình.'],
    ],
  },
  {
    lang: 'en',
    featuresHeading: 'Everything about your studies, on one screen.',
    heading: 'Get started in three steps',
    promiseHeading: 'Three things we never do.',
    steps: [
      ['Set up your profile', 'Choose your program, cohort and study goals.'],
      ['Add your transcript', 'Paste your grades table or enter courses by hand. Review each row before saving.'],
      ['Build your roadmap', 'Drag courses into terms or fill in the goal form to generate a plan.'],
    ],
  },
] as const;

describe('HomeView in a real browser', () => {
  let host: HTMLDivElement;
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
  });

  const plugins = () => [createPinia(), createAppRouter(createMemoryHistory())];

  afterEach(async () => {
    wrapper?.unmount();
    wrapper = undefined;
    host.remove();
    localStorage.clear();
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
    restoreMocksAfterCheckingCalls();
  });

  it('shows the home page while loading, then the server and database status, in Vietnamese', async () => {
    let respond!: (response: Response) => void;
    const response = new Promise<Response>((resolve) => { respond = resolve; });
    const fetch = vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(response);
    wrapper = mount(HomeView, { attachTo: host, global: { plugins: plugins() } });

    await expect.element(page.getByRole('heading', { level: 1, name: 'Biết chính xác còn thiếu gì để tốt nghiệp.' })).toBeVisible();
    await expect.element(page.getByText('Đang kiểm tra máy chủ…')).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(`${API_URL}/health`, expect.objectContaining({ method: 'GET', headers: {} }));

    respond(Response.json(HEALTHY));

    await expect.element(page.getByText('Máy chủ và cơ sở dữ liệu đang hoạt động.')).toBeVisible();
    await expect.element(page.getByText('Đang kiểm tra máy chủ…')).not.toBeInTheDocument();
  });

  it('offers the roadmap planner and the advisor as available, with nothing marked coming soon', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(HEALTHY));
    wrapper = mount(HomeView, { attachTo: host, global: { plugins: plugins() } });

    await expect.element(page.getByRole('heading', { level: 3, name: 'Lộ trình kéo thả', exact: true })).toBeVisible();
    await expect.element(page.getByRole('heading', { level: 3, name: 'Trợ lý có trích dẫn', exact: true })).toBeVisible();
    expect(host.textContent).not.toContain('Sắp có');
  });

  describe.each(WALKTHROUGH)('the public walkthrough in $lang', ({ lang, featuresHeading, heading, promiseHeading, steps }) => {
    it.each([DESKTOP_WIDTH, PHONE_WIDTH])('shows all three steps in order at %i px', async (width) => {
      await page.viewport(width, VIEWPORT_HEIGHT);
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(HEALTHY));
      wrapper = mount(HomeView, { attachTo: host, global: { plugins: plugins() } });

      const features = page.getByRole('region', { name: featuresHeading }).element();
      const walkthrough = page.getByRole('region', { name: heading });
      const promises = page.getByRole('region', { name: promiseHeading }).element();
      await expect.element(walkthrough).toBeVisible();
      const walkthroughElement = walkthrough.element();
      expect(features.compareDocumentPosition(walkthroughElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(walkthroughElement.compareDocumentPosition(promises) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

      expect(walkthrough.getByRole('list').element().tagName).toBe('OL');
      const items = walkthrough.getByRole('listitem').elements();
      expect(items.map((item) => [item.querySelector('h3')?.textContent, item.querySelector('p')?.textContent])).toEqual(steps);
      expect(
        items.map((item) => [item.querySelector('.glyph')?.textContent, item.querySelector('.glyph')?.getAttribute('aria-hidden')]),
      ).toEqual(steps.map((_, index) => [String(index + 1), 'true']));

      const bounds = items.map((item) => item.getBoundingClientRect());
      const rowCount = new Set(bounds.map(({ top }) => top)).size;
      expect(rowCount).toBe(width === PHONE_WIDTH ? steps.length : 1);
      expect(bounds.every(({ left, right }) => left >= 0 && right <= window.innerWidth)).toBe(true);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
      for (let index = 1; index < bounds.length; index++) {
        const previous = bounds[index - 1]!;
        const current = bounds[index]!;
        if (width === PHONE_WIDTH) expect(previous.bottom).toBeLessThanOrEqual(current.top);
        else expect(previous.right).toBeLessThanOrEqual(current.left);
      }

      expect(await axeFindings(WALKTHROUGH_AXE_RULES)).toEqual([]);
    });
  });

  it('shows a degraded database response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({ status: 'degraded', database: 'down' }),
    );
    wrapper = mount(HomeView, { attachTo: host, global: { plugins: plugins() } });

    await expect.element(page.getByText('Máy chủ đang hoạt động nhưng chưa kết nối được cơ sở dữ liệu.')).toBeVisible();
  });

  it('shows an unsuccessful HTTP response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 503 }));
    wrapper = mount(HomeView, { attachTo: host, global: { plugins: plugins() } });

    await expect.element(page.getByText('Chưa kết nối được máy chủ.')).toBeVisible();
    expect(host.textContent).not.toContain('GET /health failed');
  });

  it('shows a network failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    wrapper = mount(HomeView, { attachTo: host, global: { plugins: plugins() } });

    await expect.element(page.getByText('Chưa kết nối được máy chủ.')).toBeVisible();
    expect(host.textContent).not.toContain('Failed to fetch');
  });

  it.each([
    ['while it checks', () => new Promise<Response>(() => {}), 'Checking the server…'],
    ['when the server and the database are up', async () => Response.json(HEALTHY), 'The server and the database are up.'],
    ['when the database is down', async () => Response.json({ status: 'degraded', database: 'down' }, { status: 503 }), 'The server is up but cannot reach the database.'],
    ['when the server cannot be reached', async () => { throw new TypeError('Failed to fetch'); }, 'Could not reach the server.'],
  ])('says the status in English %s, when the page is in English', async (_when, answer, text) => {
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(answer);
    wrapper = mount(HomeView, { attachTo: host, global: { plugins: plugins() } });

    await expect.element(page.getByText(text, { exact: true })).toBeVisible();
  });
});
