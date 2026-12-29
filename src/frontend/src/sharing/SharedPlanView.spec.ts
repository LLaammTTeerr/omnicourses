import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterView } from 'vue-router';
import App from '../App.vue';
import { useLocale } from '../locale.js';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import type { SharedPlan } from './api.js';
import { SHARING_MESSAGES } from './messages.js';

const TOKEN = 'q3T0c6mJm0mB1bqT8mWl2k0E1e8b6Zb1K3w1r5yX9aA';

function sharedFixture(overrides: Partial<SharedPlan> = {}): SharedPlan {
  return {
    name: 'Kế hoạch tốt nghiệp đúng hạn',
    ownerName: null,
    curriculum: {
      code: 'APCS2024',
      cohortYear: 2024,
      nameVi: 'Cử nhân KHMT chương trình Tiên tiến khóa 2024',
      nameEn: 'BSc Computer Science (APCS) Cohort 2024',
      program: {
        code: 'APCS',
        nameVi: 'Chương trình Tiên tiến Khoa học máy tính',
        nameEn: 'Advanced Program in Computer Science',
      },
    },
    updatedAt: '2026-11-25T14:20:00.000Z',
    terms: [
      {
        term: { year: 2026, number: 1 },
        kind: 'main',
        credits: 8,
        caps: { min: 10, max: 22 },
        placements: [
          {
            kind: 'course',
            courseCode: 'CS161',
            nameVi: 'Nhập môn lập trình',
            nameEn: 'Introduction to Programming',
            credits: 4,
            requirementGroupName: null,
            requirementGroupNameEn: null,
          },
          {
            kind: 'slot',
            courseCode: null,
            nameVi: null,
            nameEn: null,
            credits: 4,
            requirementGroupName: 'Tự chọn Computer Science (C)',
            requirementGroupNameEn: null,
          },
        ],
      },
    ],
    issues: [
      {
        code: 'load_below_minimum',
        kind: 'flag',
        term: { year: 2026, number: 1 },
        position: null,
        courseCode: null,
        offeredTermNumbers: [],
        credits: 8,
        limit: 10,
        requiredTerm: null,
        afterCourseCode: null,
        citation: 'QĐ 1175/QĐ-KHTN Điều 7.2',
        message: '8 credits, below the minimum of 10.',
      },
      {
        code: 'not_offered',
        kind: 'violation',
        term: { year: 2026, number: 1 },
        position: 0,
        courseCode: 'CS161',
        offeredTermNumbers: [2],
        credits: null,
        limit: null,
        requiredTerm: null,
        afterCourseCode: null,
        citation: 'QĐ 1175/QĐ-KHTN Điều 10.1',
        message: 'CS161 is not taught in term 1.',
      },
      {
        code: 'prerequisites_not_recorded',
        kind: 'unknown',
        term: { year: 2026, number: 1 },
        position: 0,
        courseCode: 'CS161',
        offeredTermNumbers: [],
        credits: null,
        limit: null,
        requiredTerm: null,
        afterCourseCode: null,
        citation: 'QĐ 1175/QĐ-KHTN Điều 3.1',
        message: 'CS161: prerequisites not recorded yet.',
      },
    ],
    issueCodesNotShown: ['prerequisite_not_met', 'already_passed', 'already_in_progress', 'requirement_not_covered', 'past_term_no_attempt'],
    ...overrides,
  };
}

let wrapper: VueWrapper | undefined;

async function renderShared(path = `/shared/${TOKEN}`, signedIn = false, withShell = false) {
  const app = await setup(path, { signedIn });
  wrapper = mount(withShell ? App : RouterView, {
    global: { plugins: [app.pinia, app.router] },
    attachTo: document.body,
  });
  await flushPromises();
  return { w: wrapper, router: app.router };
}

describe('SharedPlanView (F9, UC-09 & UC-16, ADR 0010)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.head.querySelectorAll('meta[name="robots"]').forEach((el) => el.remove());
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.head.querySelectorAll('meta[name="robots"]').forEach((el) => el.remove());
    vi.restoreAllMocks();
  });

  it('sets <meta name="robots" content="noindex, nofollow"> on mount and removes it on unmount', async () => {
    mockApi({ [`GET /shared-plans/${TOKEN}`]: sharedFixture() });
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();

    const { w } = await renderShared();
    const meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    expect(meta).not.toBeNull();
    expect(meta!.content).toBe('noindex, nofollow');

    w.unmount();
    wrapper = undefined;
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it('renders publicly when signed out, showing terms, placements, caps, issues, and the withheld-checks callout', async () => {
    mockApi({ [`GET /shared-plans/${TOKEN}`]: sharedFixture() });
    const { w } = await renderShared(`/shared/${TOKEN}`, false, true);

    expect(w.find('.frame-public').exists()).toBe(true);
    expect(w.get('[data-test="readonly-banner"]').text()).toBe('Chỉ xem');
    expect(w.find('[data-test="owner-name"]').exists()).toBe(false);
    expect(w.get('h1').text()).toBe('Kế hoạch tốt nghiệp đúng hạn');
    expect(w.get('[data-test="curriculum-meta"]').text()).toContain('APCS');
    expect(w.get('[data-test="curriculum-meta"]').text()).toContain('2024');

    const notice = w.get('[data-test="withheld-checks-notice"]');
    expect(notice.text()).toBe(SHARING_MESSAGES.vi.checksWithheld);
    for (const fault of ['Thiếu môn tiên quyết', 'Nhóm còn thiếu', 'Học kỳ đã qua, chưa có kết quả']) expect(w.text()).not.toContain(fault);
    expect(w.find('[data-test="shared-coverage"]').exists()).toBe(false);

    const term = w.get('[data-test="term-2026-1"]');
    expect(term.get('[data-test="term-load"]').text()).toContain('8 / 22 tín chỉ');
    expect(term.get('[data-test="term-load"]').text()).toContain('từ 10 đến 22 tín chỉ');
    expect(term.get('[data-test="placement-CS161"]').text()).toContain('Nhập môn lập trình');
    expect(term.get('[data-test="placement-CS161"]').get('[data-state="notOffered"]').text()).toBe('Mở HK2');
    expect(term.get('[data-test="placement-CS161"] .course-code').classes()).not.toContain('g-core');
    expect(term.get('[data-test="placement-slot"]').text()).toContain('Tự chọn Computer Science (C)');

    expect(term.get('[data-test="placement-CS161"]').html()).not.toMatch(/\bg-[a-z]/);

    const rail = w.get('[data-test="shared-issues"]');
    expect(rail.get('[data-test="issue-counts"]').text()).toContain('1 cần sửa');
    expect(rail.get('[data-test="issue-violation"]').text()).toContain('CS161 không mở ở HK1; chỉ mở HK2.');
    expect(rail.get('[data-test="issue-flag"]').text()).toContain('8 tín chỉ, dưới mức tối thiểu 10 tín chỉ.');
    expect(rail.get('[data-test="shared-unknowns"]').text()).toMatch(/Chưa rõ môn tiên quyết.*HK1 2026–2027.*CS161/);
  });

  it('works signed-in with app layout and renders ownerName, transcript issues, and requirement coverage when enabled', async () => {
    mockApi({
      'GET /admin/grants': { programs: [], permissions: [] },
      'GET /notifications/unread-count': { unread: 0 },
      [`GET /shared-plans/${TOKEN}`]: sharedFixture({
        ownerName: 'Nguyễn Minh An',
        issueCodesNotShown: [],
        issues: [
          {
            code: 'prerequisite_not_met',
            kind: 'violation',
            term: { year: 2026, number: 1 },
            position: 0,
            courseCode: 'CS162',
            missingCourseCodes: ['CS161'],
            offeredTermNumbers: [],
            credits: null,
            limit: null,
            requiredTerm: null,
            afterCourseCode: null,
            citation: 'QĐ 1175/QĐ-KHTN Điều 3.1.c',
            message: 'CS162 needs CS161.',
          },
          {
            code: 'requirement_not_covered',
            kind: 'violation',
            term: null,
            position: null,
            courseCode: null,
            missingCourseCodes: ['CS499'],
            requirementGroupName: 'Khóa luận tốt nghiệp',
            requirementGroupNameEn: null,
            combinedMinimumName: null,
            offeredTermNumbers: [],
            credits: 0,
            limit: 10,
            requiredTerm: null,
            afterCourseCode: null,
            citation: 'QĐ 1175/QĐ-KHTN Điều 17.3',
            message: 'Thesis short.',
          },
        ],
        coverage: {
          groups: [
            { name: 'Kiến thức Computer Science: bắt buộc', nameEn: null, kind: 'compulsory', requiredCredits: 48, credits: 48, remainingCredits: 0, met: true },
            { name: 'Khóa luận tốt nghiệp', nameEn: null, kind: 'elective', requiredCredits: 10, credits: 10, remainingCredits: 10, met: false, missingOptions: [['ZZT1'], ['ZZT2', 'ZZT3']] },
          ],
          combinedMinimums: [
            { name: 'Tự chọn Toán và KHMT', creditsMin: 43, credits: 40, remainingCredits: 3, met: false },
          ],
          totalRequired: 138,
          totalCredits: 125,
          totalRemaining: 13,
          graduation: 'not_yet',
        },
      }),
    });

    const { w } = await renderShared(`/shared/${TOKEN}`, true, true);
    useLocale().set('en');
    await flushPromises();

    expect(w.find('.frame-app').exists()).toBe(true);
    expect(w.get('[data-test="owner-name"]').text()).toBe('Shared by Nguyễn Minh An');
    expect(w.find('[data-test="withheld-checks-notice"]').exists()).toBe(false);

    const cov = w.get('[data-test="shared-coverage"]');
    expect(w.get('[data-test="shared-total"]').text()).toContain('125 earned or planned13 missing');
    expect(w.get('[data-test="graduation-verdict"]').text()).toBe('Not enough to graduate yet');
    const groups = cov.findAll('[data-test="coverage-group"]');
    expect(groups).toHaveLength(2);
    const graduation = groups.find((group) => group.text().includes('Khóa luận tốt nghiệp'))!;
    expect(graduation.text()).toContain('Credits count once one option is complete: ZZT1 or ZZT2 + ZZT3');
    expect(graduation.text()).not.toContain('10 cr short');
    expect(cov.get('[data-test="coverage-combined"]').text()).toContain('40/43 credits');

    const rail = w.get('[data-test="shared-issues"]');
    expect(rail.get('[data-test="issue-counts"]').text()).toContain('1 to fix');
    const issues = w.findAll('[data-test="issue-violation"]');
    expect(issues).toHaveLength(1);
    expect(issues[0]!.text()).toContain('CS162 needs CS161 passed or placed in an earlier term.');
  });

  it('keeps whole-plan requirement shortfalls out of term violation counts and omits redundant curriculum names', async () => {
    mockApi({
      [`GET /shared-plans/${TOKEN}`]: sharedFixture({
        issueCodesNotShown: [],
        curriculum: {
          code: 'APCS2025',
          cohortYear: 2025,
          nameVi: 'Chương trình đào tạo - Chương trình Tiên tiến ngành Khoa học máy tính - Khóa tuyển 2025',
          nameEn: 'Curriculum - Advanced Program in Computer Science - Cohort 2025',
          program: {
            code: 'APCS',
            nameVi: 'Chương trình Tiên tiến ngành Khoa học máy tính',
            nameEn: 'Advanced Program in Computer Science',
          },
        },
        issues: [
          {
            code: 'requirement_not_covered',
            kind: 'violation',
            term: null,
            position: null,
            courseCode: null,
            missingCourseCodes: ['CS499'],
            requirementGroupName: 'Khóa luận tốt nghiệp',
            requirementGroupNameEn: null,
            combinedMinimumName: null,
            offeredTermNumbers: [],
            credits: 0,
            limit: 10,
            requiredTerm: null,
            afterCourseCode: null,
            citation: 'QĐ 1175/QĐ-KHTN Điều 17.3',
            message: 'Thesis short.',
          },
        ],
        coverage: {
          groups: [
            { name: 'Khóa luận tốt nghiệp', nameEn: null, kind: 'compulsory', requiredCredits: 10, credits: 0, remainingCredits: 10, met: false },
          ],
          combinedMinimums: [],
          totalRequired: 138,
          totalCredits: 8,
          totalRemaining: 130,
          graduation: 'not_yet',
        },
      }),
    });

    const { w } = await renderShared(`/shared/${TOKEN}`, false, true);
    expect(w.get('[data-test="curriculum-meta"]').text()).toBe(
      'Chương trình Tiên tiến ngành Khoa học máy tính (APCS)\u00a0· Khóa 2025',
    );
    expect(w.find('[data-test="issue-counts"]').exists()).toBe(false);
    expect(w.get('[data-test="no-issues"]').text()).toBe('Không có gì cần sửa');
    expect(w.get('[data-test="no-issues"] .icon').classes()).not.toContain('ok');
    expect(w.get('[data-test="coverage-group"]').text()).toBe('Khóa luận tốt nghiệp0/10 tín chỉ');
  });

  it('calls window.print() when Print / Save as PDF is clicked', async () => {
    mockApi({ [`GET /shared-plans/${TOKEN}`]: sharedFixture() });
    const printSpy = vi.fn();
    Object.defineProperty(window, 'print', { configurable: true, writable: true, value: printSpy });

    const { w } = await renderShared();
    await w.get('[data-test="print-pdf"]').trigger('click');
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('shows the not-shared empty card on 404 and retryable error state on 503', async () => {
    mockApi({
      'GET /shared-plans/stopped-token': status(404, { statusCode: 404, code: 'not_found', message: 'This plan is not shared' }),
    });
    const { w } = await renderShared('/shared/stopped-token');
    useLocale().set('en');
    await flushPromises();

    expect(w.get('[data-test="not-shared"]').text()).toContain('This plan is not shared');
    expect(w.find('[data-test="print-pdf"]').exists()).toBe(false);

    w.unmount();
    wrapper = undefined;

    vi.spyOn(console, 'error').mockImplementation(() => {});
    let calls = 0;
    mockApi({
      [`GET /shared-plans/${TOKEN}`]: () => (++calls === 1 ? new Response(null, { status: 503 }) : Response.json(sharedFixture())),
    });
    const second = await renderShared(`/shared/${TOKEN}`);
    expect(second.w.find('[data-test="shared-failed"]').exists()).toBe(true);
    expect(second.w.get('[data-test="shared-failed"]').classes()).toContain('load-failed');
    await second.w.get('[data-test="shared-failed"] button').trigger('click');
    await flushPromises();
    expect(second.w.get('h1').text()).toBe('Kế hoạch tốt nghiệp đúng hạn');
  });
});
