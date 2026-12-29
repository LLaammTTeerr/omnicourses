import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { nextTick } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { LANG_STORAGE_KEY, type Lang } from '../locale.js';
import { createAppRouter } from '../router.js';
import '../styles.css';
import { axeFindings } from '../testing/axe.js';
import { askForReducedMotion } from '../testing/motion.js';
import { signedInPinia } from '../testing/signed-in.js';
import CreditRing from '../dashboard/CreditRing.vue';
import DashboardView from '../dashboard/DashboardView.vue';
import FigureTile from '../dashboard/FigureTile.vue';
import GroupTable from '../dashboard/GroupTable.vue';
import ProgressSummary from '../dashboard/ProgressSummary.vue';
import RequirementGroups from '../dashboard/RequirementGroups.vue';
import TermStrip from '../dashboard/TermStrip.vue';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import HomeView from './HomeView.vue';

const DESKTOP_WIDTH = 1280;
const PHONE_WIDTH = 360;
const LANDSCAPE_WIDTH = 844;
const VIEWPORT_HEIGHT = 800;
const AXE_RULES = ['heading-order', 'aria-allowed-role', 'aria-hidden-focus', 'list', 'listitem', 'link-name', 'duplicate-id-aria'] as const;
const MOVED_TILE = '.tile.moved';
const TILES_APART_PX = 40;
const TEXTS = {
  vi: {
    title: 'Biết chính xác còn thiếu gì để tốt nghiệp.',
    signUp: 'Tạo tài khoản',
    guides: 'Hướng dẫn thủ tục',
    chapters: ['Mở từng nhóm, thấy đúng môn còn thiếu.', 'Lộ trình sai quy chế là báo ngay.', 'Hỏi quy chế, nhận lại đúng điều khoản.'],
    promises: ['AI không quyết định thay quy chế.', 'Không bao giờ hỏi mật khẩu cổng trường.', 'Hồ sơ gửi cho AI không có tên và MSSV của bạn.'],
    end: 'Bắt đầu từ bảng điểm của bạn.',
    screens: ['Tổng quan', 'Lộ trình', 'Trợ lý học vụ'],
  },
  en: {
    title: 'Know exactly what you still need to graduate.',
    signUp: 'Create account',
    guides: 'School task guides',
    chapters: ['Open a group to see the courses still missing.', 'A plan that breaks a rule says so at once.', 'Ask about a rule and get the exact clause.'],
    promises: ['AI never decides a rule.', 'We never ask for your portal password.', 'The record we send to the AI has no name or student ID.'],
    end: 'Start with your own transcript.',
    screens: ['Dashboard', 'Plans', 'Advisor chat'],
  },
} as const satisfies Record<Lang, unknown>;
const LANGS = ['vi', 'en'] as const;

const plain = (text: string | null | undefined) => text?.replaceAll('\u00a0', ' ').trim();

describe('the landing page in a real browser', () => {
  let host: HTMLDivElement;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(async () => {
    host.remove();
    localStorage.clear();
    vi.unstubAllGlobals();
    window.scrollTo(0, 0);
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
  });

  async function open(lang: Lang, width = DESKTOP_WIDTH, pinia = createPinia()) {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    await page.viewport(width, VIEWPORT_HEIGHT);
    const router = createAppRouter(createMemoryHistory());
    await router.push('/');
    await nextTick();
    return mount(HomeView, { attachTo: host, global: { plugins: [pinia, router] } });
  }
  const $ = <E extends HTMLElement>(selector: string) => host.querySelector<E>(selector);
  const texts = (selector: string) => [...host.querySelectorAll(selector)].filter((element) => selector !== 'h2' || !element.closest('[inert]')).map((element) => plain(element.textContent));
  function scrollTo(progress: number): void {
    const story = $('.story')!;
    window.scrollTo(0, story.getBoundingClientRect().top + window.scrollY + (story.offsetHeight - window.innerHeight) * progress);
  }
  const issue = () => $('.rail.show .vitem');
  const top = (selector: string) => $(selector)!.getBoundingClientRect().top;

  describe.each(LANGS)('in %s', (lang) => {
    const text = TEXTS[lang];

    it('says what it does, then shows it in three scenes, then makes three promises', async () => {
      await open(lang);
      expect(texts('h1')).toEqual([text.title]);
      await expect.element(page.getByRole('link', { name: text.signUp, exact: true }).first()).toHaveAttribute('href', '/sign-up');
      await expect.element(page.getByRole('link', { name: text.guides, exact: true })).toHaveAttribute('href', '/guides');
      expect(texts('h2')).toEqual([...text.chapters, ...text.promises, text.end]);
      expect(await axeFindings(AXE_RULES)).toEqual([]);
    });

    it.each([DESKTOP_WIDTH, PHONE_WIDTH])('plays the real screens as the reader scrolls, at %i px', async (width) => {
      await open(lang, width);
      const shownScreen = () => plain($('.page-title')?.textContent);
      await expect.poll(shownScreen).toBe(text.screens[0]);

      scrollTo(0.6);
      await expect.poll(shownScreen).toBe(text.screens[1]);
      await expect.poll(() => plain(issue()?.textContent)).toContain('CS470');
      await expect.poll(() => $(MOVED_TILE)?.querySelector('.course-line')?.getAttribute('data-state')).toBe('needs');
      const before = top(MOVED_TILE) - top('.trow');

      scrollTo(0.72);
      await expect.poll(() => issue()?.classList.contains('gone')).toBe(true);
      await expect.poll(() => top(MOVED_TILE) - top('.trow')).toBeGreaterThan(before + TILES_APART_PX);

      scrollTo(1);
      await expect.poll(shownScreen).toBe(text.screens[2]);
      await expect.poll(() => $('.reply.show .answer')?.textContent).toContain('từ 5,0 (năm) trở lên');
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
    });

    it('shows every scene as a still picture to a reader who asked for less motion', async () => {
      askForReducedMotion();
      await open(lang, PHONE_WIDTH);
      expect(texts('h2')).toEqual([...text.chapters, ...text.promises, text.end]);
      await expect.poll(() => texts('.page-title')).toEqual([...text.screens]);
      expect($('.story')).toBeNull();
      expect($('.waits')).toBeNull();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
      expect(await axeFindings(AXE_RULES)).toEqual([]);
    });
  });

  it('shows still pictures on a screen too short for the moving one, and moves again when there is room', async () => {
    await open('en');
    await page.viewport(LANDSCAPE_WIDTH, PHONE_WIDTH);
    await expect.poll(() => $('.story')).toBeNull();
    await expect.poll(() => texts('.page-title')).toEqual([TEXTS.en.screens[0], ...TEXTS.en.screens]);
    await page.viewport(PHONE_WIDTH, VIEWPORT_HEIGHT);
    await expect.poll(() => $('.story')).not.toBeNull();
    await expect.poll(() => $('.window.phone')).not.toBeNull();
  });

  it('keeps the pictured app out of reach of the keyboard and of screen readers', async () => {
    await open('en');
    await expect.poll(() => $('.window')).not.toBeNull();
    const picture = $('.window')!.closest<HTMLElement>('[aria-hidden="true"]')!;
    expect(picture.inert).toBe(true);
    picture.querySelector<HTMLElement>('button')!.focus();
    expect(picture.contains(document.activeElement)).toBe(false);
  });

  it('takes the first buttons out of the tab order once they have scrolled away', async () => {
    await open('en');
    const signUp = $<HTMLAnchorElement>('.hero-copy a')!;
    expect(signUp.checkVisibility({ visibilityProperty: true })).toBe(true);
    scrollTo(0.3);
    await expect.poll(() => signUp.checkVisibility({ visibilityProperty: true })).toBe(false);
    scrollTo(0);
    await expect.poll(() => signUp.checkVisibility({ visibilityProperty: true })).toBe(true);
  });

  it('draws the parts of the dashboard itself, not pictures of them', async () => {
    const parts = { CreditRing, ProgressSummary, FigureTile, RequirementGroups, GroupTable, TermStrip };
    const home = await open('en');
    await expect.poll(() => $('.window')).not.toBeNull();
    mockApi({ 'GET /users/me/audit': degreeAudit(), 'GET /plans': { plans: [] }, 'GET /notifications': { notifications: [], nextBefore: null }, 'GET /academic-calendar': { events: [] } });
    const app = await setup('/dashboard');
    const dashboard = mount(DashboardView, { attachTo: host, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => dashboard.findComponent(TermStrip).exists()).toBe(true);
    for (const [name, part] of Object.entries(parts)) {
      expect({ name, home: home.findComponent(part).exists(), dashboard: dashboard.findComponent(part).exists() }).toEqual({ name, home: true, dashboard: true });
    }
    dashboard.unmount();
  });

  it('asks the server for nothing', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    await open('en');
    await expect.poll(() => $('.window')).not.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('takes a signed-in student to the dashboard instead of sign-up', async () => {
    await open('en', DESKTOP_WIDTH, signedInPinia());
    await expect.element(page.getByRole('link', { name: 'Open your dashboard', exact: true })).toHaveAttribute('href', '/dashboard');
    await expect.element(page.getByRole('link', { name: 'Create account', exact: true })).not.toBeInTheDocument();
  });
});
