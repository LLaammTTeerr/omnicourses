import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterView, type Router } from 'vue-router';
import { course as auditCourse, degreeAudit, emptyAudit, group as auditGroup } from '../audit/testing/fixtures.js';
import { useAuth } from '../auth/store.js';
import type { Curriculum, CurriculumCourse } from '../curriculum/api.js';
import { useLocale } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { callsOf, lost, mockApi, pathOf, sentBody, status } from '../testing/fetch.js';
import { chooseOption } from '../testing/select.js';
import { setup } from '../testing/signed-in.js';
import type { Transcript, TranscriptRow } from './api.js';
import { TRANSCRIPT_MESSAGES } from './messages.js';

const SAVED: TranscriptRow[] = [
  { courseCode: 'ZZ101', courseName: 'Môn thử một', credits: 4, result: 'graded', grade: 8.5, term: { year: 2024, number: 1 } },
  { courseCode: 'ZZ102', courseName: 'Môn thử hai', credits: 3, result: 'in_progress', grade: null, term: { year: 2025, number: 1 } },
];

const catalogCourse = (code: string, nameVi: string, credits: number): CurriculumCourse => ({
  code,
  nameVi,
  nameEn: null,
  credits,
  theoryPeriods: 45,
  labPeriods: 30,
  exercisePeriods: null,
  projectPeriods: null,
  prerequisites: null,
  offeringTerms: null,
  registrationRule: null,
});

const CURRICULUM: Curriculum = {
  id: '00000000-0000-4000-8000-0000000000c1',
  code: 'APCS2024',
  program: { code: 'APCS', nameVi: 'Chương trình Tiên tiến thử', nameEn: null, faculty: null, trainingType: 'advanced' },
  cohortYear: 2024,
  nameVi: 'CTĐT thử khóa 2024',
  nameEn: null,
  language: 'en',
  totalCreditsMin: 140,
  requirementGroups: [
    {
      id: '00000000-0000-4000-8000-000000000a01',
      name: 'Nhóm bắt buộc thử',
      nameEn: null,
      kind: 'compulsory',
      creditsTotal: 11,
      creditsTotalMin: null,
      officialNotes: null,
      officialNotesEn: null,
      options: [],
      courses: [catalogCourse('ZZ101', 'Môn thử một', 4), catalogCourse('ZZ102', 'Môn thử hai', 3), catalogCourse('ZZ104', 'Môn tự động điền', 4)],
    },
  ],
};

let wrapper: VueWrapper | undefined;
let router: Router;

async function openEditing(w: VueWrapper): Promise<void> {
  const update = w.find('[data-test="update-transcript"]');
  if (!update.exists()) return;
  await update.trigger('click');
  await flushPromises();
}

async function renderReading(routes: Record<string, unknown> = {}) {
  const fetch = mockApi({
    'GET /users/me/transcript': { rows: SAVED },
    'GET /programs/APCS/curricula/2024': CURRICULUM,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
    'GET /users/me/audit': emptyAudit(),
    'GET /transcript/components': { components: [] },
    ...routes,
  });
  const app = await setup('/transcript');
  router = app.router;
  wrapper = mount(RouterView, { global: { plugins: [app.pinia, router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch };
}

async function render(routes: Record<string, unknown> = {}) {
  const opened = await renderReading(routes);
  await openEditing(opened.w);
  return opened;
}

const summary = (w: VueWrapper) => w.get('[data-test="summary"] b').text();
const saveButton = (w: VueWrapper) => w.findAll('button').find((b) => b.text().includes('Lưu bảng điểm'))!;
const row = (w: VueWrapper, i: number) => w.get(`[data-test="row-${i}"]`);
const shownRows = (w: VueWrapper) => w.findAll('[data-test^="row-"]');
const removeButton = (w: VueWrapper, i: number) => row(w, i).get('button.icon-only').element;

describe('TranscriptView (F2, UC-02)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  it('says once, beside Save and only when there is something to save, that saving replaces the transcript', async () => {
    const { w } = await render();
    expect(w.find('[data-test="replaces"]').exists()).toBe(false);
    await row(w, 0).get('input.code-input').setValue('ZZ103');
    for (const lang of ['vi', 'en'] as const) {
      useLocale().set(lang);
      await flushPromises();
      expect(w.findAll('[data-test="replaces"]').map((line) => line.text())).toEqual([TRANSCRIPT_MESSAGES[lang].replaceText]);
    }
  });

  it('keeps the rows in review order when the server returns them in another order', async () => {
    const { w } = await render({
      'PUT /users/me/transcript': (init: RequestInit) => {
        const submitted = sentBody(init) as { rows: TranscriptRow[] };
        return Response.json({ rows: [...submitted.rows].reverse() });
      },
    });
    await row(w, 0).get('input.code-input').setValue('ZZ103');
    const displayedCodes = () => w.findAll('input.code-input').map((input) => (input.element as HTMLInputElement).value);
    const reviewed = displayedCodes();
    expect(reviewed).toEqual(['ZZ103', 'ZZ102']);
    await saveButton(w).trigger('click');
    await flushPromises();
    await openEditing(w);
    expect(displayedCodes()).toEqual(reviewed);
    expect(saveButton(w)).toBeUndefined();
  });

  it('shows the saved rows for review, and nothing to save until something changes', async () => {
    const { w } = await render();
    expect(shownRows(w)).toHaveLength(2);
    expect((row(w, 0).get('input.code-input').element as HTMLInputElement).value).toBe('ZZ101');
    expect((row(w, 0).get('input[inputmode="decimal"]').element as HTMLInputElement).value).toBe('8.5');
    expect(row(w, 1).text()).toContain(TRANSCRIPT_MESSAGES.vi.noGrade);
    expect(w.find('[data-test^="problems-"]').exists()).toBe(false);
    expect(summary(w)).toBe('2 môn · chưa có thay đổi');
    expect(saveButton(w)).toBeUndefined();
  });

  it('lets a course name be typed past 255 UTF-16 units, since the API counts characters (#179)', async () => {
    const { w } = await render();
    const name = row(w, 0).get(`input[aria-label^="Tên môn"]`);
    expect(name.attributes('maxlength')).toBeUndefined();
    await name.setValue('😀'.repeat(255));
    await flushPromises();
    expect(w.find('[data-test="problems-0"]').exists()).toBe(false);
  });

  it('blocks the save on an incomplete row and says what to fix in words (A2)', async () => {
    const { w } = await render();
    await w.get('#add-row').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(row(w, 2).get('input.code-input').element);
    expect(summary(w)).toBe('3 môn · 1 môn cần sửa');
    expect(row(w, 2).classes()).toContain('err');
    expect(w.get('[data-test="problems-2"]').text()).toBe('Cần sửa: mã môn (2–20 chữ hoặc số), tên môn (tối đa 255 ký tự), số tín chỉ (0–30), kết quả');
    const code = row(w, 2).get('input.code-input');
    expect(code.attributes('aria-invalid')).toBe('true');
    expect(document.getElementById(code.attributes('aria-describedby')!)?.textContent?.trim()).toBe(w.get('[data-test="problems-2"]').text());
    expect(row(w, 2).find('.term-cell [role="combobox"]').attributes('aria-describedby')).toBeUndefined();
    expect(saveButton(w).attributes('disabled')).toBeDefined();

    await row(w, 2).get('input.code-input').setValue('zz103');
    await row(w, 2).findAll('input')[1]!.setValue('Môn thử ba');
    await row(w, 2).get('input[inputmode="numeric"]').setValue('2');
    await chooseOption(row(w, 2).get('.result-cell [role="combobox"]'), 'Có điểm');
    expect(w.get('[data-test="problems-2"]').text()).toBe('Cần sửa: điểm (0–10, tối đa một chữ số thập phân)');
    await row(w, 2).get('input[inputmode="decimal"]').setValue('7,5');
    expect(summary(w)).toBe('3 môn · chưa lưu');
    expect(w.find('[data-test="problems-2"]').exists()).toBe(false);
    expect(saveButton(w).attributes('disabled')).toBeUndefined();
  });

  it('saves the whole set, as the API stores it, and shows what was saved (step 7, A5)', async () => {
    const { w, fetch } = await render({
      'PUT /users/me/transcript': (init: RequestInit) => Response.json(sentBody(init)),
    });
    await chooseOption(row(w, 1).get('.result-cell [role="combobox"]'), 'Đạt');
    await row(w, 0).get('input.code-input').setValue(' zz101 ');
    await saveButton(w).trigger('click');
    await flushPromises();
    const put = fetch.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(sentBody(put[1])).toEqual({
      rows: [
        { ...SAVED[0], courseCode: 'ZZ101' },
        { ...SAVED[1], result: 'pass', grade: null },
      ],
    });
    expect(useToast().message).toBe('Đã lưu 2 môn.');
    expect(summary(w)).toBe('2 môn · chưa có thay đổi');
  });

  it('picks the term and academic year in one choice', async () => {
    const { w, fetch } = await render({ 'PUT /users/me/transcript': (init: RequestInit) => Response.json(sentBody(init)) });
    const term = row(w, 0).get('.term-cell [role="combobox"]');
    expect(term.attributes('aria-label')).toBe('Học kỳ, dòng 1 (ZZ101)');
    expect(term.text()).toBe('HK1 2024–2025');
    await chooseOption(term, 'HK3 2023–2024');
    expect(term.text()).toBe('HK3 2023–2024');
    await saveButton(w).trigger('click');
    await flushPromises();
    const put = fetch.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect((sentBody(put[1]) as { rows: TranscriptRow[] }).rows[0]!.term).toEqual({ year: 2023, number: 3 });
  });

  it('removes a row from the draft only, and puts it back where it was on Undo', async () => {
    const { w, fetch } = await render();
    const initialCalls = fetch.mock.calls.length;
    await row(w, 0).get('button[aria-label="Xóa dòng 1 (ZZ101)"]').trigger('click');
    await flushPromises();
    expect(shownRows(w)).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(initialCalls);
    expect(fetch).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'PUT' }));
    expect(useToast().message).toBe('Đã xóa ZZ101');
    expect(document.activeElement).toBe(removeButton(w, 0));
    expect(saveButton(w).attributes('disabled')).toBeUndefined();
    useToast().action?.run();
    await flushPromises();
    expect(w.findAll<HTMLInputElement>('input.code-input').map((input) => input.element.value)).toEqual(['ZZ101', 'ZZ102']);
    expect(saveButton(w)).toBeUndefined();
  });

  it('moves focus to the row above when the last row is removed', async () => {
    const { w } = await render();
    await row(w, 1).get('button.icon-only').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(removeButton(w, 0));
  });

  it('moves focus to "Add row" when the only row is removed', async () => {
    const { w } = await render({ 'GET /users/me/transcript': { rows: SAVED.slice(0, 1) } });
    await row(w, 0).get('button.icon-only').trigger('click');
    await flushPromises();
    expect(document.activeElement?.id).toBe('add-row');
  });

  it('takes the second tap of a double tap, which a phone can report as another single click, for the same row', async () => {
    const { w } = await render();
    const tapFirstBin = async (timeStamp: number) => {
      const tap = new MouseEvent('click', { bubbles: true, detail: 1 });
      Object.defineProperty(tap, 'timeStamp', { value: timeStamp });
      removeButton(w, 0).dispatchEvent(tap);
      await flushPromises();
    };
    const rowsLeft = () => w.findAll('[data-test^="row-"]').length;
    await tapFirstBin(10_000);
    await tapFirstBin(10_300);
    expect(rowsLeft()).toBe(1);
    await tapFirstBin(10_600);
    expect(rowsLeft()).toBe(0);
  });

  it('says nothing was saved when the API refuses a row (400), and keeps the rows', async () => {
    const { w } = await render({ 'PUT /users/me/transcript': status(400, { statusCode: 400, code: 'validation_failed', message: ['rows.0.courseCode must be 2–20 letters or digits'] }) });
    await row(w, 0).findAll('input')[1]!.setValue('Môn thử một (sửa)');
    await saveButton(w).trigger('click');
    await flushPromises();
    expect(w.get('[data-test="save-error"]').text()).toBe(TRANSCRIPT_MESSAGES.vi.saveRefused);
    expect(shownRows(w)).toHaveLength(2);
  });

  it('says what to shorten, not to try again, when the API refuses the size of the transcript (413), and keeps the rows', async () => {
    const { w } = await render({ 'PUT /users/me/transcript': status(413, { statusCode: 413, code: 'payload_too_large', message: 'request entity too large' }) });
    await row(w, 0).findAll('input')[1]!.setValue('Môn thử một (sửa)');
    await saveButton(w).trigger('click');
    await flushPromises();
    expect(w.get('[data-test="save-error"]').text()).toBe(TRANSCRIPT_MESSAGES.vi.saveTooLarge);
    expect(shownRows(w)).toHaveLength(2);
  });

  it('keeps the rows when saving fails for another reason', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'PUT /users/me/transcript': status(503) });
    await row(w, 0).findAll('input')[1]!.setValue('Môn thử một (sửa)');
    await saveButton(w).trigger('click');
    await flushPromises();
    expect(w.get('[data-test="save-error"]').text()).toContain('Các dòng vẫn còn ở đây');
    expect((row(w, 0).findAll('input')[1]!.element as HTMLInputElement).value).toBe('Môn thử một (sửa)');
    useLocale().set('en');
    await flushPromises();
    expect(w.get('[data-test="save-error"]').text()).toBe(TRANSCRIPT_MESSAGES.en.saveFailed);
  });

  describe('when the transcript is saved somewhere else since it was opened', () => {
    const ADDED_ELSEWHERE: TranscriptRow = { courseCode: 'ZZ103', courseName: 'Môn thử ba', credits: 2, result: 'pass', grade: null, term: { year: 2025, number: 1 } };
    const versionAfter = (saves: number) => `2026-12-01T00:00:0${saves}.000Z`;
    const gradeOf = (w: VueWrapper) => row(w, 0).get('input[inputmode="decimal"]');
    const gradeShown = (w: VueWrapper) => (gradeOf(w).element as HTMLInputElement).value;
    const alertText = (w: VueWrapper) => w.get('[data-test="save-error"][role="alert"]').text();
    const strip = (w: VueWrapper) => w.get('[data-test="diff-summary"]').text();
    const SLOW_DOUBLE_CLICK_MS = 900;
    const doubleClickOver = () => vi.runOnlyPendingTimersAsync();

    beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => vi.useRealTimers());

    async function renderOnServer(saved: Transcript = { rows: SAVED, updatedAt: versionAfter(0) }) {
      const server = { ...saved, saves: 0, versionsSent: [] as unknown[], loses: null as 'load' | 'save' | 'answer to a save' | null, refuses: null as number | null };
      const store = (rows: TranscriptRow[]) => Object.assign(server, { rows, updatedAt: versionAfter(++server.saves) });
      const answer = () => Response.json({ rows: server.rows, updatedAt: server.updatedAt });
      const { w } = await render({
        'GET /users/me/transcript': () => (server.loses === 'load' ? lost() : answer()),
        'PUT /users/me/transcript': (init: RequestInit) => {
          if (server.loses === 'save') return lost();
          if (server.refuses) return status(server.refuses)();
          const { rows, expectedUpdatedAt } = sentBody(init) as { rows: TranscriptRow[]; expectedUpdatedAt?: unknown };
          server.versionsSent.push(expectedUpdatedAt);
          if (expectedUpdatedAt !== server.updatedAt) return Response.json({ statusCode: 409, code: 'transcript_changed', message: 'The transcript changed' }, { status: 409 });
          store(rows);
          return server.loses === 'answer to a save' ? lost() : answer();
        },
      });
      const save = async () => {
        await saveButton(w).trigger('click');
        await flushPromises();
      };
      return { w, server, store, save };
    }

    async function renderAfterFailedSave(failure: { loses: 'save' | 'answer to a save' } | { refuses: number }) {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const app = await renderOnServer();
      await gradeOf(app.w).setValue('9.0');
      Object.assign(app.server, failure);
      await app.save();
      expect(alertText(app.w)).toBe(TRANSCRIPT_MESSAGES.vi.saveFailed);
      Object.assign(app.server, { loses: null, refuses: null });
      return app;
    }

    it('keeps the edits, counts them against the newest saved rows, says nothing was saved, and saves over them only when asked again', async () => {
      const { w, server, store, save } = await renderOnServer();
      await gradeOf(w).setValue('9.0');
      expect(strip(w)).toBe('+0 thêm / ~1 sửa / -0 xóa');
      store([...SAVED, ADDED_ELSEWHERE]);
      await save();
      expect(server.rows).toEqual([...SAVED, ADDED_ELSEWHERE]);
      expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);
      expect(gradeShown(w)).toBe('9.0');
      expect(strip(w)).toBe('+0 thêm / ~1 sửa / -1 xóa');

      await doubleClickOver();
      await save();
      expect(server.versionsSent).toEqual([versionAfter(0), versionAfter(1)]);
      expect(server.rows).toEqual([{ ...SAVED[0], grade: 9 }, SAVED[1]]);
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      expect(useToast().message).toBe('Đã lưu 2 môn.');
      expect(summary(w)).toBe('2 môn · chưa có thay đổi');
    });

    it('does not take the second press of a double click for an answer to the refusal', async () => {
      const { w, server, store, save } = await renderOnServer();
      await gradeOf(w).setValue('9.0');
      store([...SAVED, ADDED_ELSEWHERE]);
      await save();
      await vi.advanceTimersByTimeAsync(SLOW_DOUBLE_CLICK_MS);
      await save();
      expect(server.rows).toEqual([...SAVED, ADDED_ELSEWHERE]);
      expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);
    });

    it.each([
      ['vi', /Lưu lại .+ hủy thay đổi/],
      ['en', /Save again .+ cancel your changes/],
    ] as const)('names both ways on: to replace the newest saved rows or to see them (%s)', (lang, bothWays) => {
      expect(TRANSCRIPT_MESSAGES[lang].changedElsewhere).toMatch(bothWays);
    });

    it('counts a corrected code as one changed row against the newest rows too', async () => {
      const { w, store, save } = await renderOnServer();
      await row(w, 0).get('input.code-input').setValue('ZZ109');
      expect(strip(w)).toBe('+0 thêm / ~1 sửa / -0 xóa');
      store([...SAVED, ADDED_ELSEWHERE]);
      await save();
      expect(strip(w)).toBe('+0 thêm / ~1 sửa / -1 xóa');
    });

    it('saves without a word when the other device put the rows back as they were', async () => {
      const { w, server, store, save } = await renderOnServer();
      await gradeOf(w).setValue('9.0');
      store([...SAVED, ADDED_ELSEWHERE]);
      store(SAVED);
      await save();
      expect(server.rows).toEqual([{ ...SAVED[0], grade: 9 }, SAVED[1]]);
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
    });

    it('leaves the answer to the student when the reload still brings the copy that was refused', async () => {
      const refusedOnce = vi.fn((init: RequestInit) => Response.json(sentBody(init))).mockImplementationOnce(status(409, { statusCode: 409, code: 'transcript_changed', message: 'The transcript changed' }));
      const { w } = await render({ 'GET /users/me/transcript': { rows: SAVED, updatedAt: versionAfter(0) }, 'PUT /users/me/transcript': refusedOnce });
      await gradeOf(w).setValue('9.0');
      await saveButton(w).trigger('click');
      await flushPromises();
      expect(refusedOnce).toHaveBeenCalledOnce();
      expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);
    });

    it('keeps saying so while the student edits, and "Cancel changes" then shows the newest saved rows', async () => {
      const { w, store, save } = await renderOnServer();
      await gradeOf(w).setValue('9.0');
      store([...SAVED, ADDED_ELSEWHERE]);
      await save();
      await gradeOf(w).setValue('9.5');
      expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);

      await w.get('[data-test="cancel-edits"]').trigger('click');
      await flushPromises();
      await openEditing(w);
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      expect(shownRows(w)).toHaveLength(3);
      expect(summary(w)).toBe('3 môn · chưa có thay đổi');
    });

    it('leaves a row the other device changed in its place after "Cancel changes", as a reload would', async () => {
      const { w, store, save } = await renderOnServer();
      const codesShown = () => w.findAll<HTMLInputElement>('input.code-input').map((input) => input.element.value);
      const saved = codesShown();
      await row(w, 1).get('input.code-input').setValue('ZZ109');
      store([{ ...SAVED[0]!, grade: 9 }, SAVED[1]!]);
      await save();
      await w.get('[data-test="cancel-edits"]').trigger('click');
      await openEditing(w);
      expect(codesShown()).toEqual(saved);
      expect(gradeShown(w)).toBe('9.0');
    });

    it('stops saying so once the rows on screen are the newest saved ones and nothing is left to save', async () => {
      const { w, store, save } = await renderOnServer();
      await gradeOf(w).setValue('9.0');
      store([{ ...SAVED[0]!, grade: 7 }, SAVED[1]!]);
      await save();
      expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);
      await gradeOf(w).setValue('7.0');
      expect(saveButton(w)).toBeUndefined();
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
    });

    it('sends null as the version of an empty copy', async () => {
      const { w, server, store, save } = await renderOnServer({ rows: [], updatedAt: null });
      await w.get('[data-test="open-paste"]').trigger('click');
      await w.get('[data-test="paste-input"]').setValue('2025-1\tZZ102\tMôn thử hai\t3\t8,0');
      await w.get('[data-test="paste-append"]').trigger('click');
      store(SAVED);
      await save();
      expect(server.versionsSent).toEqual([null]);
      expect(server.rows).toEqual(SAVED);
      expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);
    });

    it('takes the rows on screen as saved when the other device saved the same ones', async () => {
      const { w, server, store, save } = await renderOnServer();
      await gradeOf(w).setValue('9.0');
      store([SAVED[1]!, { ...SAVED[0]!, grade: 9 }]);
      await save();
      expect(server.saves).toBe(1);
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      expect(useToast().message).toBe('Đã lưu 2 môn.');
      expect(summary(w)).toBe('2 môn · chưa có thay đổi');
    });

    it('keeps the edits and the old version when the newest saved rows cannot be loaded', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { w, server, store, save } = await renderOnServer();
      await gradeOf(w).setValue('9.0');
      store([...SAVED, ADDED_ELSEWHERE]);
      server.loses = 'load';
      await save();
      expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.saveFailed);
      expect(gradeShown(w)).toBe('9.0');
      expect(strip(w)).toBe('+0 thêm / ~1 sửa / -0 xóa');

      server.loses = null;
      await save();
      expect(server.versionsSent).toEqual([versionAfter(0), versionAfter(0)]);
      expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);
      expect(strip(w)).toBe('+0 thêm / ~1 sửa / -1 xóa');
    });

    describe('when the other device saves the edit that failed to save here', () => {
      const SAME_EDIT: TranscriptRow[] = [{ ...SAVED[0]!, grade: 9 }, SAVED[1]!];

      async function expectWarningBeforeReplacingIt({ w, server, store, save }: Awaited<ReturnType<typeof renderAfterFailedSave>>) {
        store(SAME_EDIT);
        await row(w, 1).findAll('input')[1]!.setValue('Môn thử hai (sửa)');
        await save();
        expect(server.rows).toEqual(SAME_EDIT);
        expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);
      }

      it('warns after "Cancel changes" took it back here', async () => {
        const app = await renderAfterFailedSave({ loses: 'save' });
        await app.w.get('[data-test="cancel-edits"]').trigger('click');
        await openEditing(app.w);
        await expectWarningBeforeReplacingIt(app);
      });

      it('warns after the old grade was typed again here', async () => {
        const app = await renderAfterFailedSave({ loses: 'save' });
        await gradeOf(app.w).setValue('8.5');
        await expectWarningBeforeReplacingIt(app);
      });

      it('warns when the API refused the save here, which cannot be the student’s own then', async () => {
        await expectWarningBeforeReplacingIt(await renderAfterFailedSave({ refuses: 429 }));
      });
    });

    describe('after a save that reached the server but whose answer was lost', () => {
      async function renderAfterLostAnswer() {
        const app = await renderAfterFailedSave({ loses: 'answer to a save' });
        expect(app.server.saves).toBe(1);
        return app;
      }

      it('takes that save for the student’s own and saves the later edit without a word', async () => {
        const { w, server, save } = await renderAfterLostAnswer();
        await gradeOf(w).setValue('9.5');
        await save();
        expect(server.versionsSent).toEqual([versionAfter(0), versionAfter(0), versionAfter(1)]);
        expect(server.rows).toEqual([{ ...SAVED[0], grade: 9.5 }, SAVED[1]]);
        expect(w.find('[data-test="save-error"]').exists()).toBe(false);
        expect(useToast().message).toBe('Đã lưu 2 môn.');
      });

      it('takes it for the student’s own even after a later save that never reached the server', async () => {
        const { w, server, save } = await renderAfterLostAnswer();
        server.loses = 'save';
        await gradeOf(w).setValue('9.3');
        await save();
        expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.saveFailed);
        server.loses = null;
        await gradeOf(w).setValue('9.5');
        await save();
        expect(server.rows).toEqual([{ ...SAVED[0], grade: 9.5 }, SAVED[1]]);
        expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      });

      it('still warns when another device saved after it', async () => {
        const { w, server, store, save } = await renderAfterLostAnswer();
        store([...SAVED, ADDED_ELSEWHERE]);
        await gradeOf(w).setValue('9.5');
        await save();
        expect(server.rows).toEqual([...SAVED, ADDED_ELSEWHERE]);
        expect(alertText(w)).toBe(TRANSCRIPT_MESSAGES.vi.changedElsewhere);
        expect(gradeShown(w)).toBe('9.5');
      });
    });
  });

  it('starts empty with one main thing to do and no counters', async () => {
    const { w } = await render({ 'GET /users/me/transcript': { rows: [] } });
    expect(w.text()).toContain(TRANSCRIPT_MESSAGES.vi.empty);
    expect(w.find('[data-test="summary"]').exists()).toBe(false);
    expect(w.findAll('[data-main-action]').filter((button) => !button.element.closest('dialog')).map((button) => button.text())).toEqual([`${TRANSCRIPT_MESSAGES.vi.openPaste} ${TRANSCRIPT_MESSAGES.vi.empty}`]);
  });

  it('says plainly that no PDF reader exists yet, so rows are entered by hand', async () => {
    const { w } = await render();
    await w.get('[data-test="open-paste"]').trigger('click');
    expect(w.get('#paste-transcript-hint').text()).toContain('Chưa đọc được file PDF');
    expect(w.find('input[type="file"]').exists()).toBe(false);
    await w.get('[data-test="paste-input"]').setValue('2025-1\tZZ102\tMôn thử hai\t3\t8,0');
    expect(w.find('#paste-transcript-hint').exists()).toBe(false);
  });

  it('shows the credits, result and grade of each course in its row, and which one the student has failed', async () => {
    const failing: TranscriptRow = { ...SAVED[0]!, courseCode: 'ZZ104', grade: 3.5, term: SAVED[1]!.term };
    const { w } = await render({
      'GET /users/me/transcript': { rows: [...SAVED, failing, { ...SAVED[1]!, courseCode: 'ZZ105', result: 'fail' }] },
      'GET /programs/APCS/curricula/2024/standing': { courses: [{ code: 'ZZ104', transcriptStatus: 'failed', readiness: 'available', missingPrerequisites: [] }] },
    });
    const valueOf = (i: number, field: string) => (row(w, i).get(field).element as HTMLInputElement).value;
    const all = [0, 1, 2, 3];
    expect(valueOf(0, 'input[inputmode="numeric"]')).toBe('4');
    expect(all.map((i) => row(w, i).get('.result-cell [role="combobox"]').text())).toEqual(['Có điểm', 'Đang học', 'Có điểm', 'Chưa đạt']);
    expect([0, 2].map((i) => valueOf(i, 'input[inputmode="decimal"]'))).toEqual(['8.5', '3.5']);
    const failed = () => all.map((i) => row(w, i).find('[data-test="failed"]').exists());
    expect(failed()).toEqual([false, false, true, true]);

    await row(w, 0).get('input.code-input').setValue('ZZ103');
    expect(failed()).toEqual([false, false, false, true]);
  });

  it('keeps the columns in the order code, course, credits, result, grade, term', async () => {
    const { w } = await render();
    expect(w.findAll('[data-test="rows"] thead th').map((head) => head.text())).toEqual(['Mã môn', 'Tên môn', 'Tín chỉ', 'Kết quả', 'Điểm', 'Học kỳ', 'Xóa']);
    expect(row(w, 0).findAll('td').map((cell) => cell.classes()[0])).toEqual(['code-cell', 'name-cell', 'credits-cell', 'result-cell', 'grade-cell', 'term-cell', 'remove-cell']);
  });

  it('marks each added and each changed row, and says what the changed value was', async () => {
    const { w } = await render();
    const marks = (i: number) => row(w, i).findAll('[data-test="added-mark"], [data-test="changed-mark"]').map((mark) => mark.text());
    expect([marks(0), marks(1)]).toEqual([[], []]);
    await row(w, 0).get('input[inputmode="decimal"]').setValue('9.0');
    await w.get('#add-row').trigger('click');
    await flushPromises();
    expect([marks(0), marks(1), marks(2)]).toEqual([['Đã đổi: trước là 8,5'], [], ['Mới']]);
    expect(row(w, 0).classes()).toContain('changed');
    await row(w, 0).get('input[inputmode="decimal"]').setValue('8.5');
    await row(w, 0).get('input[inputmode="numeric"]').setValue('5');
    expect(marks(0)).toEqual(['Đã đổi: trước là 4 tín chỉ']);
  });

  it('counts up the courses, the rows to fix and each figure of the changes', async () => {
    const { w } = await render();
    const settled = (selector: string) => w.get(selector).findAll('[data-settled]').map((figure) => figure.attributes('data-settled'));
    expect(settled('[data-test="summary"]')).toEqual(['2']);
    await w.get('#add-row').trigger('click');
    await flushPromises();
    expect(settled('[data-test="summary"]')).toEqual(['3', '1']);
    expect(settled('[data-test="diff-summary"]')).toEqual(['1', '0', '0']);
  });

  describe('as the record of each term', () => {
    const attempt = (code: string, grade: number, term: TranscriptRow['term']): TranscriptRow => ({ courseCode: code, courseName: 'Môn thử một', credits: 4, result: 'graded', grade, term });
    const FIRST = { year: 2024, number: 1 } as const;
    const SECOND = { year: 2024, number: 2 } as const;
    const SUMMARY = degreeAudit().terms[0]!;
    const recorded = (grade: number, passed: boolean): (typeof SUMMARY.attempts)[number] => ({ ...SUMMARY.attempts[0]!, code: 'ZZ101', result: 'graded', grade, passed, inProgress: false });
    const RETAKEN = {
      'GET /users/me/transcript': { rows: [attempt('ZZ101', 7, SECOND), attempt('ZZ101', 3.5, FIRST), attempt('ZZ999', 6, FIRST)] },
      'GET /users/me/audit': degreeAudit({ terms: [{ ...SUMMARY, term: FIRST, average: 4.75, attempts: [recorded(3.5, false)] }, { ...SUMMARY, term: SECOND, average: 7, attempts: [recorded(7, true)] }] }),
    };
    const termsShown = (w: VueWrapper) => w.findAll('.term-cell [role="combobox"]').map((term) => term.text());
    const averages = (w: VueWrapper) => w.findAll('[data-test="term-average"]').map((cell) => cell.attributes('title'));
    const codesIn = (w: VueWrapper) => w.findAll<HTMLInputElement>('input.code-input').map((input) => input.element.value);

    it('lists the courses oldest term first, each term in its own column with the average the API gives', async () => {
      const { w } = await render(RETAKEN);
      expect(termsShown(w)).toEqual(['HK1 2024–2025', 'HK1 2024–2025', 'HK2 2024–2025']);
      expect(averages(w)).toEqual(['ĐTB 4,75', 'ĐTB 4,75', 'ĐTB 7,00']);
      expect(codesIn(w)).toEqual(['ZZ101', 'ZZ999', 'ZZ101']);
      expect([0, 1, 2].map((i) => row(w, i).find('[data-test="not-in-curriculum"]').exists())).toEqual([false, true, false]);
    });

    it('ties a failed attempt to its retake, and marks only the attempt that failed', async () => {
      const { w } = await render(RETAKEN);
      const other = (i: number) => row(w, i).get('[data-test="other-attempt"]');
      expect([other(0).text(), other(2).text()]).toEqual(['HK2 2024–2025', 'HK1 2024–2025']);
      expect(other(2).attributes('title')).toBe('Lần học khác: HK1 2024–2025 · 3,5');
      expect(row(w, 1).find('[data-test="other-attempt"]').exists()).toBe(false);
      expect([0, 1, 2].map((i) => row(w, i).find('[data-test="failed"]').exists())).toEqual([true, false, false]);
      await row(w, 0).trigger('pointerenter');
      expect([0, 1, 2].map((i) => row(w, i).classes('tied'))).toEqual([true, false, true]);
    });

    it('shows no average for rows that are not saved yet', async () => {
      const { w } = await render(RETAKEN);
      await row(w, 0).get('input[inputmode="decimal"]').setValue('5');
      expect(w.find('[data-test="term-average"]').exists()).toBe(false);
    });

    it('keeps a row in its place while its term is edited, and moves it once saved', async () => {
      const { w } = await render({ ...RETAKEN, 'PUT /users/me/transcript': (init: RequestInit) => Response.json(sentBody(init)) });
      await chooseOption(row(w, 1).get('.term-cell [role="combobox"]'), 'HK2 2024–2025');
      expect(codesIn(w)).toEqual(['ZZ101', 'ZZ999', 'ZZ101']);
      expect(termsShown(w)[1]).toBe('HK2 2024–2025');
      await saveButton(w).trigger('click');
      await flushPromises();
      await openEditing(w);
      expect(codesIn(w)).toEqual(['ZZ101', 'ZZ101', 'ZZ999']);
    });

    it('removes the row that was pressed when the rows were saved in another order', async () => {
      const { w } = await render(RETAKEN);
      await row(w, 0).get('button.icon-only').trigger('click');
      await flushPromises();
      expect(codesIn(w)).toEqual(['ZZ999', 'ZZ101']);
      expect(document.activeElement).toBe(removeButton(w, 0));
    });

    it('keeps the transcript when its averages cannot be loaded', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { w } = await render({ ...RETAKEN, 'GET /users/me/audit': status(503) });
      expect(termsShown(w)).toEqual(['HK1 2024–2025', 'HK1 2024–2025', 'HK2 2024–2025']);
      expect(averages(w)).toEqual([]);
    });
  });

  it('keeps the name of Save while it saves, and says so to a screen reader', async () => {
    const { w } = await render({ 'PUT /users/me/transcript': () => new Promise<Response>(() => {}) });
    await row(w, 0).get('input.code-input').setValue('ZZ103');
    await saveButton(w).trigger('click');
    await flushPromises();
    expect(saveButton(w).text()).toBe('Lưu bảng điểm');
    expect(saveButton(w).find('.spin').exists()).toBe(true);
    expect(w.get('[data-test="saving"]').text()).toBe('Đang lưu…');
  });

  it('shows a load error with a way to try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let calls = 0;
    const { w } = await render({ 'GET /users/me/transcript': () => (calls++ === 0 ? new Response(null, { status: 500 }) : Response.json({ rows: SAVED })) });
    expect(w.get('[role="alert"]').text()).toContain('Chưa tải được bảng điểm.');
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    await openEditing(w);
    expect(shownRows(w)).toHaveLength(2);
  });

  it('asks before leaving with unsaved rows, with each answer named by what it does', async () => {
    const { w } = await render();
    await w.get('#add-row').trigger('click');
    const leave = async () => {
      const left = router.push('/settings').catch(() => {});
      await flushPromises();
      expect(w.get('dialog[role="alertdialog"][open] h2').text()).toBe('Bỏ các thay đổi chưa lưu?');
      return left;
    };
    const first = leave();
    await flushPromises();
    await w.get('[data-test="leave-stay"]').trigger('click');
    await first;
    expect(router.currentRoute.value.name).toBe('transcript');
    expect(w.find('dialog[role="alertdialog"][open]').exists()).toBe(false);
    const second = leave();
    await flushPromises();
    await w.get('[data-test="leave-discard"]').trigger('click');
    await second;
    expect(router.currentRoute.value.name).toBe('settings');
  });

  it('keeps every field of every row open to edit, with no step before it', async () => {
    const { w } = await render();
    for (const i of [0, 1]) {
      expect(row(w, i).findAll('input:not(:disabled)').length).toBeGreaterThanOrEqual(3);
      expect(row(w, i).findAll('[role="combobox"]:not(:disabled)')).toHaveLength(2);
      expect(row(w, i).find('.record').exists()).toBe(false);
    }
  });

  it('offers to replace the current courses only when there are some', async () => {
    const { w } = await render({ 'GET /users/me/transcript': { rows: [] } });
    await w.get('[data-test="open-paste"]').trigger('click');
    expect(w.find('[data-test="paste-replace"]').exists()).toBe(false);
    await w.get('[data-test="paste-input"]').setValue('2025-1\tZZ102\tMôn thử hai\t3\t8,0');
    expect(w.get('[data-test="paste-append"]').text()).toBe('Thêm 1 môn');
    expect(w.get('[data-test="paste-preview-row"]').text()).toContain('8');
  });

  it('keeps every row control disabled while a save is in flight, so no edit is lost to the saved copy', async () => {
    let answer!: (response: Response) => void;
    const { w } = await render({
      'PUT /users/me/transcript': (init: RequestInit) => new Promise<Response>((resolve) => (answer = () => resolve(Response.json(sentBody(init))))),
    });
    const rowControls = () => w.findAll('[data-test="rows"] input, [data-test="rows"] button');
    await row(w, 0).get('input.code-input').setValue('ZZ103');
    expect(rowControls().length).toBeGreaterThan(0);
    expect(rowControls().some((control) => control.element.matches(':disabled'))).toBe(false);

    await saveButton(w).trigger('click');
    await flushPromises();
    expect(rowControls().every((control) => control.element.matches(':disabled'))).toBe(true);

    answer(new Response());
    await flushPromises();
    await openEditing(w);
    expect(rowControls().length).toBeGreaterThan(0);
    expect(rowControls().some((control) => control.element.matches(':disabled'))).toBe(false);
  });

  it('warns on reload or tab close only while the draft has unsaved changes', async () => {
    const { w } = await render();
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    await w.get('#add-row').trigger('click');
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);

    wrapper?.unmount();
    wrapper = undefined;
    const gone = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(gone);
    expect(gone.defaultPrevented).toBe(false);
  });

  it('lets a student whose session ended leave without asking', async () => {
    const { w } = await render();
    await w.get('#add-row').trigger('click');
    useAuth().clear();
    await router.push('/sign-in');
    expect(router.currentRoute.value.name).not.toBe('transcript');
  });

  it('pastes a grades table with live preview and per-line error checking, loading rows into draft review only until saved', async () => {
    const { w, fetch } = await render({
      'PUT /users/me/transcript': (init: RequestInit) => Response.json(sentBody(init)),
    });
    await w.get('[data-test="open-paste"]').trigger('click');
    await flushPromises();

    const dialog = w.get('[data-test="paste-dialog"]');
    const input = dialog.get('[data-test="paste-input"]');

    await input.setValue(['Học kỳ\tMã MH\tTên môn\tTín chỉ\tĐiểm', '2024-2\tZZ104\tMôn tự động điền\t4\t9,0', 'bad-line'].join('\n'));
    await flushPromises();
    expect(dialog.findAll('[data-test="paste-preview-row"]')).toHaveLength(1);
    expect(dialog.findAll('[data-test="paste-error"]')).toHaveLength(1);
    expect(dialog.get('[data-test="paste-error"]').text()).toContain('Dòng 3');
    expect(dialog.get('[data-test="paste-append"]').attributes('disabled')).toBeDefined();
    expect(dialog.get('[data-test="paste-replace"]').attributes('disabled')).toBeDefined();

    await input.setValue(['Học kỳ\tMã MH\tTên môn\tTín chỉ\tĐiểm', '2024-2\tZZ104\tMôn tự động điền\t4\t9,0', '2025-2\tZZ105\tMôn miễn thử\t2\tMiễn'].join('\n'));
    await flushPromises();
    expect(dialog.find('[data-test="paste-errors"]').exists()).toBe(false);
    expect(dialog.findAll('[data-test="paste-preview-row"]')).toHaveLength(2);

    await dialog.get('[data-test="paste-append"]').trigger('click');
    await flushPromises();
    expect(shownRows(w)).toHaveLength(4);
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
    expect(w.get('[data-test="diff-summary"]').text()).toBe('+2 thêm / ~0 sửa / -0 xóa');

    await w.get('[data-test="open-paste"]').trigger('click');
    await flushPromises();
    await w.get('[data-test="paste-input"]').setValue('2025-1\tZZ102\tMôn thử hai\t3\t8,0\n2025-2\tZZ104\tMôn tự động điền\t4\tĐang học');
    await flushPromises();
    await w.get('[data-test="paste-replace"]').trigger('click');
    await flushPromises();

    expect(shownRows(w)).toHaveLength(2);
    expect(w.get('[data-test="diff-summary"]').text()).toBe('+1 thêm / ~1 sửa / -1 xóa');
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);

    await saveButton(w).trigger('click');
    await flushPromises();
    const put = fetch.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(sentBody(put[1])).toEqual({
      rows: [
        { courseCode: 'ZZ102', courseName: 'Môn thử hai', credits: 3, result: 'graded', grade: 8, term: { year: 2025, number: 1 } },
        { courseCode: 'ZZ104', courseName: 'Môn tự động điền', credits: 4, result: 'in_progress', grade: null, term: { year: 2025, number: 2 } },
      ],
    });
    expect(w.find('[data-test="diff-summary"]').exists()).toBe(false);
  });

  it('cancels unsaved edits and restores the last saved snapshot (UC-02, TC-B2-TRN-01)', async () => {
    const { w } = await render();
    expect(w.find('[data-test="cancel-edits"]').exists()).toBe(false);

    await row(w, 0).get('button[aria-label="Xóa dòng 1 (ZZ101)"]').trigger('click');
    await w.get('#add-row').trigger('click');
    await flushPromises();
    expect(summary(w)).toBe('2 môn · 1 môn cần sửa');
    expect(w.get('[data-test="diff-summary"]').text()).toBe('+1 thêm / ~0 sửa / -1 xóa');

    await w.get('[data-test="cancel-edits"]').trigger('click');
    await flushPromises();
    await openEditing(w);
    expect(shownRows(w)).toHaveLength(2);
    expect((row(w, 0).get('input.code-input').element as HTMLInputElement).value).toBe('ZZ101');
    expect((row(w, 1).get('input.code-input').element as HTMLInputElement).value).toBe('ZZ102');
    expect(summary(w)).toBe('2 môn · chưa có thay đổi');
    expect(w.find('[data-test="cancel-edits"]').exists()).toBe(false);
    expect(w.find('[data-test="diff-summary"]').exists()).toBe(false);
    expect(saveButton(w)).toBeUndefined();
  });

  it('auto-fills course name and credits on a blank row and flags valid codes outside the curriculum without blocking save (UC-02 step 5, A4)', async () => {
    const { w } = await render();
    expect(row(w, 0).find('[data-test="not-in-curriculum"]').exists()).toBe(false);

    await w.get('#add-row').trigger('click');
    await flushPromises();
    const added = row(w, 2);
    await added.get('input.code-input').setValue('zz104');
    await flushPromises();

    expect((added.get(`input[aria-label^="Tên môn"]`).element as HTMLInputElement).value).toBe('Môn tự động điền');
    expect((added.get('input[inputmode="numeric"]').element as HTMLInputElement).value).toBe('4');
    expect(added.find('[data-test="not-in-curriculum"]').exists()).toBe(false);

    await added.get('input.code-input').setValue('ZZ999');
    await added.get(`input[aria-label^="Tên môn"]`).setValue('Môn tự do ngoài CTĐT');
    await added.get('input[inputmode="numeric"]').setValue('3');
    await chooseOption(added.get('.result-cell [role="combobox"]'), 'Đạt');
    await flushPromises();

    expect(added.get('[data-test="not-in-curriculum"]').text()).toBe(TRANSCRIPT_MESSAGES.vi.notInCurriculum);
    expect(w.find('[data-test="problems-2"]').exists()).toBe(false);
    expect(saveButton(w).attributes('disabled')).toBeUndefined();
  });

  describe('grouped by the requirement groups of the curriculum', () => {
    const course = (code: string, credits: number): CurriculumCourse => ({
      code, nameVi: `Môn ${code}`, nameEn: null, credits, theoryPeriods: null, labPeriods: null, exercisePeriods: null, projectPeriods: null, prerequisites: null, offeringTerms: null, registrationRule: null,
    });
    const requirementGroup = (id: string, name: string, nameEn: string, courses: CurriculumCourse[]): Curriculum['requirementGroups'][number] => ({
      id, name, nameEn, kind: 'compulsory', creditsTotal: null, creditsTotalMin: null, officialNotes: null, officialNotesEn: null, options: [], courses,
    });
    const GROUPED: Curriculum = {
      id: '00000000-0000-4000-8000-0000000000c1',
      code: 'APCS2024',
      program: { code: 'APCS', nameVi: 'Chương trình thử', nameEn: null, faculty: null, trainingType: 'advanced' },
      cohortYear: 2024,
      nameVi: 'CTĐT thử',
      nameEn: null,
      language: null,
      totalCreditsMin: 20,
      requirementGroups: [
        requirementGroup('g-math', 'Toán thử', 'Test maths', [course('ZZ102', 3)]),
        requirementGroup('g-core', 'Tin học thử', 'Test computing', [course('ZZ101', 4), course('ZZ103', 2)]),
        requirementGroup('g-phys', 'Vật lý thử', 'Test physics', [course('ZZ104', 2)]),
      ],
    };
    const RECORD: TranscriptRow[] = [...SAVED, { ...SAVED[0]!, courseCode: 'ZZ900', credits: 2 }, { ...SAVED[0]!, courseCode: 'ZZ103', credits: 2 }];
    const renderGrouped = () => render({ 'GET /programs/APCS/curricula/2024': GROUPED, 'GET /users/me/transcript': { rows: RECORD } });
    const codesIn = (part: Pick<VueWrapper, 'findAll'>) => part.findAll<HTMLInputElement>('input.code-input').map((input) => input.element.value);
    const colourless = (w: VueWrapper) => w.findAll('[data-test="group"]').filter((section) => !section.find('.glyph').exists()).map((section) => section.get('.group-name').text());

    it('starts by term, and switches to one section for each group, with the rest last', async () => {
      const { w } = await renderGrouped();
      expect(w.get('[data-test="tab-term"]').attributes('aria-pressed')).toBe('true');
      expect(w.findAll('[data-test="group"]')).toHaveLength(0);
      const byTerm = codesIn(w);

      await w.get('[data-test="tab-group"]').trigger('click');
      expect(w.get('[data-test="tab-group"]').attributes('aria-pressed')).toBe('true');
      expect(colourless(w)).toEqual(['Môn khác']);
      expect(w.findAll('[data-test="group"]').map((section) => [section.get('.group-name').text(), section.get('.group-sum').text(), codesIn(section)])).toEqual([
        ['Tin học thử', '2 môn · 6 tín chỉ', ['ZZ101', 'ZZ103']],
        ['Toán thử', '1 môn · 3 tín chỉ', ['ZZ102']],
        ['Môn khác', '1 môn · 2 tín chỉ', ['ZZ900']],
      ]);

      useLocale().set('en');
      await flushPromises();
      expect(w.findAll('.group-name').map((name) => name.text())).toEqual(['Test computing', 'Test maths', 'Other courses']);
      await w.get('[data-test="tab-term"]').trigger('click');
      expect(codesIn(w)).toEqual(byTerm);
    });

    it('keeps a row in its section while its code is edited, and moves it once the view is chosen again', async () => {
      const { w } = await renderGrouped();
      await w.get('[data-test="tab-group"]').trigger('click');
      const code = row(w, 0).get('input.code-input');
      await code.trigger('focusin');
      await code.setValue('ZZ104');
      expect(codesIn(w)).toEqual(['ZZ104', 'ZZ103', 'ZZ102', 'ZZ900']);
      await w.get('[data-test="tab-group"]').trigger('click');
      expect(codesIn(w)).toEqual(['ZZ103', 'ZZ102', 'ZZ104', 'ZZ900']);
    });

    it('removes the row that was pressed, not the one in that place by term', async () => {
      const { w } = await renderGrouped();
      await w.get('[data-test="tab-group"]').trigger('click');
      await row(w, 1).get('button.icon-only').trigger('click');
      expect(codesIn(w)).toEqual(['ZZ101', 'ZZ102', 'ZZ900']);
    });

    it('shows the reading layout by group too, newest term first, and keeps the choice through the editing table', async () => {
      const rows: TranscriptRow[] = [...RECORD.filter(({ courseCode }) => courseCode !== 'ZZ103'), { ...SAVED[0]!, courseCode: 'ZZ103', courseName: 'Môn mới hơn', credits: 2, term: { year: 2025, number: 2 } }];
      const { w } = await renderReading({ 'GET /programs/APCS/curricula/2024': GROUPED, 'GET /users/me/transcript': { rows }, 'GET /users/me/audit': degreeAudit() });
      const pressed = () => w.get('[data-test="tab-group"]').attributes('aria-pressed');
      expect(pressed()).toBe('false');
      expect(w.findAll('[data-test="score-term"]').length).toBeGreaterThan(0);
      await w.get('[data-test="tab-group"]').trigger('click');
      const shown = () => w.findAll('[data-test="score-group-section"]').map((section) => [section.get('h2').text(), section.get('.sums').text(), section.findAll('.code').map((code) => code.text()), section.find('h2 .glyph').exists()]);
      const byGroup = [
        ['Tin học thử', '6 tín chỉ', ['ZZ103', 'ZZ101'], true],
        ['Toán thử', '3 tín chỉ', ['ZZ102'], true],
        ['Môn khác', '2 tín chỉ', ['ZZ900'], false],
      ];
      expect(shown()).toEqual(byGroup);
      expect(w.findAll('[data-test="score-term"]')).toHaveLength(0);
      expect(w.get('[data-test="score-row-term"]').text()).toContain('HK2 2025–2026');

      await w.get('[data-test="update-transcript"]').trigger('click');
      expect(pressed()).toBe('true');
      await w.get('[data-test="done-editing"]').trigger('click');
      expect(shown()).toEqual(byGroup);
    });

    it('offers no groups when the curriculum could not be loaded', async () => {
      const { w } = await render({ 'GET /programs/APCS/curricula/2024': status(503) });
      expect(w.find('[data-test="tab-group"]').exists()).toBe(false);
    });
  });

  describe('the reading layout of the saved transcript', () => {
    const SUMMARY = degreeAudit().terms[0]!;
    const AUDIT = degreeAudit({
      credits: { ...degreeAudit().credits, towardTotal: 61, totalRequired: 157 },
      gpa: { ...degreeAudit().gpa, accumulatedAverage: 6.12 },
      groups: [auditGroup('g-math', 'Toán thử', { courses: [auditCourse('ZZ101')] })],
      terms: [
        { ...SUMMARY, term: { year: 2023, number: 1 }, average: 9.31, credits: 21, attempts: [] },
        { ...SUMMARY, term: { year: 2024, number: 1 }, average: 7.42, credits: 17, attempts: [] },
        { ...SUMMARY, term: { year: 2025, number: 1 }, average: null, credits: 13, attempts: [] },
      ],
    });
    const settled = (w: VueWrapper, figure: string) => w.get(`[data-test="score-${figure}"] [data-settled]`).attributes('data-settled');
    const reading = (w: VueWrapper) => w.find('[data-test="scores"]').exists();
    const PUT_BACK = { 'PUT /users/me/transcript': (init: RequestInit) => Response.json(sentBody(init)) };

    it('opens with the saved rows by term, newest first, and no field to edit', async () => {
      const { w } = await renderReading({ 'GET /users/me/audit': AUDIT });
      expect(reading(w)).toBe(true);
      expect(w.find('[data-test="rows"]').exists()).toBe(false);
      expect(w.findAll('[data-test="score-term"]').map((term) => [term.get('h2').text(), term.get('.sums').text(), term.findAll('h3').map((name) => name.text())])).toEqual([
        ['HK1 2025–2026', '13 tín chỉ', ['Môn thử hai']],
        ['HK1 2024–2025', 'GPA 7,42 · 17 tín chỉ', ['Môn thử một']],
      ]);
      expect(w.findAll('[data-test="score-row"] .outcome').map((outcome) => outcome.text())).toEqual(['Đang học', '8,5']);
    });

    it('takes the three figures and the points of the chart from the audit, not from the rows', async () => {
      const { w } = await renderReading({ 'GET /users/me/audit': AUDIT });
      expect(['gpa', 'credits', 'best'].map((figure) => settled(w, figure))).toEqual(['6,12', '61', '9,31']);
      expect(w.get('[data-test="score-credits"] small').text()).toBe('/157');
      expect(w.get('[data-test="score-best"]').text()).toContain('HK1 23–24');
      expect(w.findAll('[data-test="score-point"]').map((point) => point.attributes('aria-label'))).toEqual(['HK1 2023–2024, GPA 9,31, Tín chỉ 21, GPA tích lũy 8,00', 'HK1 2024–2025, GPA 7,42, Tín chỉ 17, GPA tích lũy 8,00']);
    });

    it('leaves out the best term and the chart when the audit has no term average', async () => {
      const { w } = await renderReading();
      expect(w.find('[data-test="score-gpa"]').exists()).toBe(true);
      expect(w.find('[data-test="score-best"]').exists()).toBe(false);
      expect(w.find('[data-test="score-trend"]').exists()).toBe(false);
    });

    it('still lists the courses, with no figure, when the audit cannot be loaded', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { w } = await renderReading({ 'GET /users/me/audit': status(503) });
      expect(w.findAll('[data-test="score-row"]')).toHaveLength(2);
      expect(w.find('[data-test="score-gpa"]').exists()).toBe(false);
      expect(w.find('.sums').exists()).toBe(false);
    });

    it('switches to the editing table and back', async () => {
      const { w } = await renderReading();
      await w.get('[data-test="update-transcript"]').trigger('click');
      expect(reading(w)).toBe(false);
      expect(shownRows(w)).toHaveLength(2);
      await w.get('[data-test="done-editing"]').trigger('click');
      expect(reading(w)).toBe(true);
    });

    it.each(['save', 'cancel'])('returns after %s, with the summary still there', async (way) => {
      const { w } = await render(PUT_BACK);
      await row(w, 0).get('input[inputmode="decimal"]').setValue('9.0');
      expect(w.find('[data-test="done-editing"]').exists()).toBe(false);
      await (way === 'save' ? saveButton(w) : w.get('[data-test="cancel-edits"]')).trigger('click');
      await flushPromises();
      expect(reading(w)).toBe(true);
      expect(summary(w)).toBe('2 môn · chưa có thay đổi');
      expect(w.findAll('[data-test="score-row"] .outcome').at(-1)!.text()).toBe(way === 'save' ? '9,0' : '8,5');
    });

    describe('the detail of a course', () => {
      const GRADED = { ...SAVED[0]!, courseCode: 'ZZ101', courseName: 'Môn thử một', credits: 4, result: 'graded', grade: 8.5, term: { year: 2024, number: 1 } } as TranscriptRow;
      const STUDYING = { ...GRADED, courseCode: 'ZZ102', courseName: 'Môn thử hai', result: 'in_progress', grade: null, term: { year: 2025, number: 1 } } as TranscriptRow;
      const TERM_OF_GRADED = { courseCode: 'ZZ101', termYear: 2024, termNumber: 1 };
      const COMPONENTS = [
        { ...TERM_OF_GRADED, name: 'Cuối kỳ', weight: 60, score: 8.25, position: 1 },
        { ...TERM_OF_GRADED, name: 'Giữa kỳ', weight: 40, score: 7.5, position: 0 },
        { courseCode: 'ZZ102', termYear: 2025, termNumber: 1, name: 'Đồ án', weight: 100, score: null, position: 0 },
      ];
      const PUT_COMPONENTS = 'PUT /transcript/components/ZZ101/2024/1';
      const COURSE_AUDIT = degreeAudit({
        groups: [auditGroup('g-math', 'Toán thử', { courses: [auditCourse('ZZ101', { status: 'passed', result: 'graded', grade: 8.5 })] })],
        terms: [
          { ...SUMMARY, term: { year: 2023, number: 2 } },
          { ...SUMMARY, term: { year: 2024, number: 1 } },
          { ...SUMMARY, term: { year: 2025, number: 1 } },
        ],
      });
      const renderCourses = (routes: Record<string, unknown> = {}) =>
        renderReading({ 'GET /users/me/transcript': { rows: [GRADED, STUDYING] }, 'GET /users/me/audit': COURSE_AUDIT, 'GET /transcript/components': { components: COMPONENTS }, ...routes });
      const rowOf = (w: VueWrapper, code: string) => w.findAll('[data-test="score-row"]').find((item) => item.get('.code').text() === code)!;
      async function openCourse(w: VueWrapper, code: string) {
        await rowOf(w, code).get('[data-test="score-toggle"]').trigger('click');
        return rowOf(w, code).get('[data-test="components"]');
      }
      const cells = (line: { findAll: VueWrapper['findAll'] }) => line.findAll('th, td').map((cell) => cell.text());
      const save = (panel: { get: VueWrapper['get'] }) => panel.get<HTMLButtonElement>('[data-test="save-components"]');
      async function fill(line: { findAll: VueWrapper['findAll'] }, ...values: string[]) {
        for (const [i, input] of line.findAll('input').entries()) await input.setValue(values[i]);
      }

      it('opens and closes on its button', async () => {
        const { w } = await renderCourses();
        const button = rowOf(w, 'ZZ101').get('[data-test="score-toggle"]');
        const panel = w.get(`[id="${button.attributes('aria-controls')}"]`);
        expect(button.attributes('aria-expanded')).toBe('false');
        await button.trigger('click');
        expect(button.attributes('aria-expanded')).toBe('true');
        expect(panel.classes()).toContain('open');
        await button.trigger('click');
        expect(button.attributes('aria-expanded')).toBe('false');
        expect(panel.classes()).not.toContain('open');
      });

      it('lists the components in order with their points, and ends with the grade of the transcript', async () => {
        const { w } = await renderCourses();
        const panel = await openCourse(w, 'ZZ101');
        expect(panel.findAll('[data-test="component"]').map(cells)).toEqual([
          ['Giữa kỳ', '40%', '', '7,5', '3,00'],
          ['Cuối kỳ', '60%', '', '8,25', '4,95'],
        ]);
        expect(cells(panel.get('[data-test="final-grade"]'))).toEqual(['Tổng kết', '100%', '', '8,5', '7,95']);
      });

      it('shows a course in progress with an empty score', async () => {
        const { w } = await renderCourses();
        const panel = await openCourse(w, 'ZZ102');
        expect(cells(panel.get('[data-test="component"]'))).toEqual(['Đồ án', '100%', '', '–', '–']);
        expect(cells(panel.get('[data-test="final-grade"]'))).toEqual(['Tổng kết', '100%', '', '–', '–']);
      });

      it('names the group and links to the course in the curriculum', async () => {
        const { w } = await renderCourses();
        const panel = await openCourse(w, 'ZZ101');
        expect(panel.get('[data-test="score-group"]').text()).toBe('Toán thử');
        expect(router.resolve(panel.get('[data-test="score-curriculum"]').attributes('href')!)).toMatchObject({ name: 'explorer', query: { course: 'ZZ101' } });
        expect((await openCourse(w, 'ZZ102')).find('[data-test="score-curriculum"]').exists()).toBe(false);
      });

      it('offers one button without components, and saves only when the weights make 100', async () => {
        const saved = [
          { ...TERM_OF_GRADED, name: 'Giữa kỳ', weight: 40, score: 7.25, position: 0 },
          { ...TERM_OF_GRADED, name: 'Vấn đáp', weight: 60, score: null, position: 1 },
        ];
        const { w, fetch } = await renderCourses({ 'GET /transcript/components': { components: [] }, [PUT_COMPONENTS]: { components: saved } });
        const panel = await openCourse(w, 'ZZ101');
        expect(panel.find('table').exists()).toBe(false);
        expect(panel.findAll('button').map((button) => button.text())).toEqual(['Thêm điểm thành phần']);
        await panel.get('[data-test="edit-components"]').trigger('click');
        await fill(panel.get('[data-test="component"]'), 'Giữa kỳ', '40', '7,25');
        expect(panel.get('[data-test="weight-sum"]').text()).toBe('40 / 100');
        expect(save(panel).element.disabled).toBe(true);
        await panel.get('[data-test="add-component"]').trigger('click');
        await fill(panel.findAll('[data-test="component"]')[1]!, 'Vấn đáp', '60', '');
        expect(panel.get('[data-test="weight-sum"]').text()).toBe('100 / 100');
        expect(save(panel).element.disabled).toBe(false);
        await panel.trigger('submit');
        await flushPromises();
        const [call] = callsOf(fetch, 'PUT');
        expect(pathOf(call!)).toBe('/transcript/components/ZZ101/2024/1');
        expect(sentBody(call![1])).toEqual({
          components: [
            { name: 'Giữa kỳ', weight: 40, score: 7.25 },
            { name: 'Vấn đáp', weight: 60, score: null },
          ],
        });
        expect(panel.findAll('[data-test="component"]').map(cells)).toEqual([
          ['Giữa kỳ', '40%', '', '7,25', '2,90'],
          ['Vấn đáp', '60%', '', '–', '–'],
        ]);
      });

      it('suggests the usual names that are still free, and puts the picked one in the field', async () => {
        const { w } = await renderCourses();
        const panel = await openCourse(w, 'ZZ101');
        await panel.get('[data-test="edit-components"]').trigger('click');
        await panel.get('[data-test="add-component"]').trigger('click');
        const line = panel.findAll('[data-test="component"]')[2]!;
        await line.get('input').trigger('click');
        expect(line.findAll('[role="option"]').map((option) => option.text())).toEqual(['Thực hành', 'Đồ án', 'Bài tập', 'Kiểm tra nhanh']);
        await line.get('[role="option"]').trigger('click');
        expect(line.get<HTMLInputElement>('input').element.value).toBe('Thực hành');
      });

      it('refuses a repeated name and a score above 10, clears every component on request, and cancel puts them back', async () => {
        const { w } = await renderCourses();
        const panel = await openCourse(w, 'ZZ101');
        await panel.get('[data-test="edit-components"]').trigger('click');
        const line = panel.findAll('[data-test="component"]')[1]!;
        await fill(line, 'giữa kỳ', '60', '8');
        expect(save(panel).element.disabled).toBe(true);
        await fill(line, 'Cuối kỳ', '60', '10,5');
        expect(save(panel).element.disabled).toBe(true);
        await panel.get('[data-test="remove-component"]').trigger('click');
        await panel.get('[data-test="remove-component"]').trigger('click');
        expect(save(panel).element.disabled).toBe(false);
        await panel.get('[data-test="cancel-components"]').trigger('click');
        expect(panel.findAll('[data-test="component"]')).toHaveLength(2);
      });

      it.each([
        [400, 'Chưa lưu được: có điểm thành phần chưa hợp lệ.'],
        [404, 'Chưa lưu được: môn này không còn trong bảng điểm.'],
        [503, 'Chưa lưu được. Điểm vẫn còn ở đây; hãy thử lại.'],
      ])('keeps what was typed when the save answers %i', async (code, text) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { w } = await renderCourses({ [PUT_COMPONENTS]: status(code) });
        const panel = await openCourse(w, 'ZZ101');
        await panel.get('[data-test="edit-components"]').trigger('click');
        await panel.trigger('submit');
        await flushPromises();
        expect(panel.get('[data-test="components-error"]').text()).toBe(text);
        expect(panel.findAll('[data-test="component"] input')).toHaveLength(6);
      });

      it('shows only the final grade when the components could not be loaded', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { w } = await renderCourses({ 'GET /transcript/components': status(503) });
        const panel = await openCourse(w, 'ZZ101');
        expect(panel.findAll('[data-test="component"]')).toHaveLength(0);
        expect(cells(panel.get('[data-test="final-grade"]'))).toEqual(['Tổng kết', '100%', '', '8,5', '–']);
        expect(panel.find('[data-test="edit-components"]').exists()).toBe(false);
      });

      it('shows the name, score and weight beside the bar of a component, in English too', async () => {
        const { w } = await renderCourses();
        useLocale().set('en');
        const panel = await openCourse(w, 'ZZ101');
        expect(panel.findAll('thead th').map((head) => head.text())).toEqual(['Component', 'Weight', 'Score bar', 'Score', 'Points']);
        await panel.findAll('.score-bar')[1]!.trigger('pointermove');
        expect(document.querySelector('[data-test="score-tip"]')!.textContent).toBe('Cuối kỳScore8.25 / 10Weight60%');
      });

      it('shows the course, grade, credits and group beside a bar the pointer is on', async () => {
        const { w } = await renderCourses();
        const bar = rowOf(w, 'ZZ101').get('.score-bar');
        await bar.trigger('pointermove');
        expect(document.querySelector('[data-test="score-tip"]')!.textContent).toBe('Môn thử mộtĐiểm8,5 / 10Tín chỉ4Nhóm mônToán thử');
        await bar.trigger('pointerleave');
        expect(document.querySelector('[data-test="score-tip"]')).toBeNull();
      });

      it('lights the term of a chart point and dims the other points', async () => {
        const { w } = await renderCourses();
        const points = w.findAll('[data-test="score-point"]');
        await points[1]!.trigger('pointermove');
        expect(w.findAll('[data-test="score-term"].lit h2').map((term) => term.text())).toEqual(['HK1 2024–2025']);
        expect(points.map((point) => point.classes('dim'))).toEqual([true, false, true]);
        await points[1]!.trigger('pointerleave');
        expect(w.find('[data-test="score-term"].lit').exists()).toBe(false);
      });
    });

    it('loads the figures again after a save', async () => {
      let saved = false;
      const { w } = await render({
        'GET /users/me/audit': () => Response.json(saved ? degreeAudit({ ...AUDIT, gpa: { ...AUDIT.gpa, accumulatedAverage: 6.55 } }) : AUDIT),
        'PUT /users/me/transcript': (init: RequestInit) => {
          saved = true;
          return Response.json(sentBody(init));
        },
      });
      await row(w, 0).get('input[inputmode="decimal"]').setValue('9.0');
      await saveButton(w).trigger('click');
      await flushPromises();
      expect(settled(w, 'gpa')).toBe('6,55');
    });

    it.each(['vi', 'en'] as const)('names the figures, the chart and the button in %s', async (lang) => {
      const { w } = await renderReading({ 'GET /users/me/audit': AUDIT });
      useLocale().set(lang);
      await flushPromises();
      const m = TRANSCRIPT_MESSAGES[lang];
      expect(w.get('[data-test="update-transcript"]').text()).toBe(m.updateTranscript);
      expect(w.findAll('[data-test="scores"] dt').map((name) => name.text())).toEqual([m.gpa, m.creditsPassed, m.bestTerm]);
      expect(w.get('[data-test="score-trend"] figcaption').text()).toBe(m.gpaByTerm);
      expect(w.findAll('[data-test="score-trend"] .tick').map((tick) => tick.findAll('span').map((part) => part.text()).join(' '))).toEqual(lang === 'vi' ? ['HK1 23–24', 'HK1 24–25'] : ['T1 23–24', 'T1 24–25']);
    });
  });

  it('fails silently when the curriculum endpoint is unavailable', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'GET /programs/APCS/curricula/2024': status(503) });
    expect(consoleError).not.toHaveBeenCalled();
    expect(shownRows(w)).toHaveLength(2);
    expect(row(w, 0).find('[data-test="not-in-curriculum"]').exists()).toBe(false);
  });
});
