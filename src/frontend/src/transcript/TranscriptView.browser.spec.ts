import { mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { RouterView } from 'vue-router';
import { CURRICULUM } from '../plans/testing/fixtures.js';
import '../styles.css';
import { mockApi, status } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { expectStillUnderThePointer } from '../testing/steady.js';
import { setup } from '../testing/signed-in.js';
import type { TranscriptRow } from './api.js';
import { MAX_ROWS } from './rows.js';

const savedRow = (i: number): TranscriptRow => ({
  courseCode: `ZZ${i}`,
  courseName: `Môn thử ${i + 1}`,
  credits: 3,
  result: 'pass',
  grade: null,
  term: { year: 2024, number: 1 },
});
const FULL_TRANSCRIPT = Array.from({ length: MAX_ROWS }, (_unused, i) => savedRow(i));
const FULL_TRANSCRIPT_RENDER_MS = 10_000;
const rendered = { timeout: FULL_TRANSCRIPT_RENDER_MS };
const LONG_TRANSCRIPT_ROWS = 100;
const REMOVED_ROW = 79;
const SHORT_TRANSCRIPT_ROWS = 5;
const DESKTOP = 1280;
const PHONE = 360;
const HEIGHT = 800;

async function holdEnterOn(el: Element): Promise<void> {
  (el as HTMLElement).focus();
  await userEvent.keyboard('{Enter>60/}');
}

describe('TranscriptView in a real browser: where focus goes when the pressed control goes away (APG dialog pattern, note 2)', () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => page.viewport(DESKTOP, HEIGHT));

  async function render(rows: TranscriptRow[], routes: Record<string, unknown> = {}): Promise<VueWrapper> {
    mockApi({ 'GET /users/me/transcript': { rows }, 'GET /programs/APCS/curricula/2024': CURRICULUM, ...routes });
    const app = await setup('/transcript');
    wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.find('#add-row').exists(), rendered).toBe(true);
    return wrapper;
  }

  async function openRow(w: VueWrapper, i: number): Promise<void> {
    const field = () => w.get(`[data-test="row-${i}"] .code-input`).element as HTMLElement;
    if (field().offsetHeight === 0) (w.get(`[data-test="edit-${i}"]`).element as HTMLElement).click();
    await expect.poll(() => field().offsetHeight).toBeGreaterThan(0);
  }

  async function cancelChanges(w: VueWrapper): Promise<void> {
    await expect.poll(() => w.find('[data-test="cancel-edits"]').exists(), rendered).toBe(true);
    await pressEnterOn(w.get('[data-test="cancel-edits"]').element);
    await expect.poll(() => w.find('[data-test="cancel-edits"]').exists(), rendered).toBe(false);
  }

  it.each([PHONE, DESKTOP])('shows one line for each course at %i px, and the whole form only for the course the student opens', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await render(FULL_TRANSCRIPT.slice(0, SHORT_TRANSCRIPT_ROWS));
    const codeShown = (i: number) => w.get(`[data-test="row-${i}"] .code-input`).element.getBoundingClientRect().height > 0;
    const line = w.get('[data-test="edit-0"]').element as HTMLElement;
    expect([codeShown(0), codeShown(1), line.offsetHeight > 0]).toEqual([false, false, true]);
    await pressEnterOn(line);
    await expect.poll(() => codeShown(0)).toBe(true);
    expect(document.activeElement).toBe(w.get('[data-test="row-0"] .code-input').element);
    expect(codeShown(1)).toBe(false);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });

  it('keeps every column of the table on the screen on a desktop', async () => {
    const w = await render(FULL_TRANSCRIPT.slice(0, SHORT_TRANSCRIPT_ROWS));
    const frame = w.get('.table-wrap').element;
    expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
    await openRow(w, 0);
    expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
    const lefts = (selector: string) => new Set(w.findAll(selector).map(({ element }) => element.getBoundingClientRect().left));
    expect(lefts('tr:not(.editing) .line-code').size).toBe(1);
  });

  describe.each([PHONE, DESKTOP])('at %i px', (width) => {
    const attempt = (code: string, over: Partial<TranscriptRow>): TranscriptRow => ({ ...savedRow(1), courseCode: code, result: 'graded', grade: 8.5, ...over });
    const RECORD = [
      attempt('ZZ101', { grade: 3.5 }),
      attempt('ZZ102', { grade: 10 }),
      attempt('ZZ103', { result: 'fail', grade: null }),
      attempt('ZZ101', { term: { year: 2024, number: 2 }, credits: 10 }),
      attempt('ZZ104', { term: { year: 2024, number: 2 }, result: 'in_progress', grade: null }),
    ];

    it('ends every score and every credit figure on one line, and moves nothing under the pointer', async () => {
      await page.viewport(width, HEIGHT);
      const w = await render(RECORD);
      const edges = (selector: string, edge: 'left' | 'right') => new Set(w.findAll(selector).map(({ element }) => Math.round(element.getBoundingClientRect()[edge])));
      expect(edges('.line-result', 'right').size).toBe(1);
      if (width === DESKTOP) {
        expect(edges('.line-credits', 'right').size).toBe(1);
        expect(new Set(w.findAll('.record').map(({ element }) => (element as HTMLElement).offsetHeight)).size).toBe(1);
      }
      await expectStillUnderThePointer(w.get('.review-card').element, w.findAll('.record').map(({ element }) => element));
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    });

    it('keeps the bar above the courses one height when there is something to save', async () => {
      await page.viewport(width, HEIGHT);
      const w = await render(RECORD);
      const height = () => (w.get('.status-strip').element as HTMLElement).offsetHeight;
      const clean = height();
      await openRow(w, 0);
      await userEvent.fill(w.get('[data-test="row-0"] .code-input').element, 'ZZ999');
      await expect.poll(() => w.find('.status-strip.dirty').exists()).toBe(true);
      expect(height()).toBe(clean);
    });
  });

  it('keeps the save bar on the screen while the student edits a row far down', async () => {
    const w = await render(FULL_TRANSCRIPT.slice(0, LONG_TRANSCRIPT_ROWS));
    await openRow(w, REMOVED_ROW);
    await userEvent.fill(w.get(`[data-test="row-${REMOVED_ROW}"] .code-input`).element, 'ZZ999');
    await expect.poll(() => w.find('.status-strip.dirty').exists()).toBe(true);
    const { top, bottom } = w.get('.status-strip').element.getBoundingClientRect();
    expect(window.scrollY).toBeGreaterThan(0);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThan(window.innerHeight);
  });

  it('keeps the page where it is when a row far down is removed, and focuses the row that takes its place', async () => {
    const w = await render(FULL_TRANSCRIPT.slice(0, LONG_TRANSCRIPT_ROWS));
    const removeButton = () => w.get(`[data-test="row-${REMOVED_ROW}"] button.icon-only`).element as HTMLElement;
    await expect.poll(() => w.find(`[data-test="row-${LONG_TRANSCRIPT_ROWS - 1}"]`).exists(), rendered).toBe(true);
    await openRow(w, REMOVED_ROW);
    const line = () => w.get(`[data-test="edit-${REMOVED_ROW}"]`).element;
    removeButton().scrollIntoView({ block: 'center' });
    const scrolledTo = window.scrollY;
    const heightOfButton = removeButton().offsetHeight;
    expect(scrolledTo).toBeGreaterThan(window.innerHeight);
    await pressEnterOn(removeButton());
    await expect.poll(() => w.findAll('[data-test^="row-"]').length, rendered).toBe(LONG_TRANSCRIPT_ROWS - 1);
    await expect.poll(() => document.activeElement === line(), rendered).toBe(true);
    expect(Math.abs(window.scrollY - scrolledTo)).toBeLessThan(heightOfButton);
  });

  it('removes one row while Enter is held down, although focus is then on the next row', async () => {
    const w = await render(FULL_TRANSCRIPT.slice(0, SHORT_TRANSCRIPT_ROWS));
    await openRow(w, 0);
    await holdEnterOn(w.get('[data-test="row-0"] button.icon-only').element);
    await expect.poll(() => w.findAll('[data-test^="row-"]').length).toBe(SHORT_TRANSCRIPT_ROWS - 1);
  });

  it('sends the rows once while Enter is held down on Save, and leaves the refusal unanswered', async () => {
    let saves = 0;
    const w = await render([savedRow(0)], {
      'GET /users/me/transcript': () => Response.json({ rows: FULL_TRANSCRIPT.slice(0, 1 + saves), updatedAt: `2026-12-01T00:00:0${saves}.000Z` }),
      'PUT /users/me/transcript': () => {
        saves++;
        return Response.json({ statusCode: 409, code: 'transcript_changed', message: 'The transcript changed' }, { status: 409 });
      },
    });
    await openRow(w, 0);
    await userEvent.fill(w.get('[data-test="row-0"] .code-input').element, 'ZZ999');
    await holdEnterOn(w.get('.head-actions .btn.primary').element);
    await expect.poll(() => w.find('[data-test="save-error"]').exists()).toBe(true);
    expect(saves).toBe(1);
  });

  it('keeps focus on Save when the save is refused', async () => {
    const w = await render([savedRow(0)], {
      'PUT /users/me/transcript': status(409, { statusCode: 409, code: 'transcript_changed', message: 'The transcript changed' }),
    });
    await openRow(w, 0);
    await userEvent.fill(w.get('[data-test="row-0"] .code-input').element, 'ZZ999');
    const save = page.getByRole('button', { name: 'Lưu bảng điểm' });
    await pressEnterOn(save.element());
    await expect.poll(() => w.find('[data-test="save-error"]').exists()).toBe(true);
    await expect.element(save).toHaveAttribute('aria-disabled', 'true');
    await expect.element(save).not.toHaveAttribute('aria-disabled');
    await expect.element(save).toHaveFocus();
  });

  it('returns focus to Paste grades when closing the transcript dialog (#408)', async () => {
    const w = await render([]);
    const trigger = w.get<HTMLButtonElement>('[data-test="open-paste"]').element;
    expect(document.activeElement).not.toBe(trigger);
    trigger.click();
    await expect.poll(focused).toBe('paste-input');

    await userEvent.keyboard('{Escape}');

    await expect.poll(focused).toBe('open-paste');
  });

  it('keeps focus during Save, sends the transcript once and focuses the saved review (#623)', async () => {
    const original = savedRow(101);
    const edited = { ...original, courseCode: 'ZZ102' };
    let writes = 0;
    let respond!: (response: Response) => void;
    const w = await render([original], {
      'PUT /users/me/transcript': () => {
        writes++;
        return new Promise<Response>((resolve) => (respond = resolve));
      },
    });
    await openRow(w, 0);
    await userEvent.fill(w.get('[data-test="row-0"] .code-input').element, edited.courseCode);
    const trigger = page.getByRole('button', { name: 'Lưu bảng điểm' }).element();
    await pressEnterOn(trigger);
    await expect.element(page.getByRole('button', { name: 'Lưu bảng điểm' })).toHaveAttribute('aria-disabled', 'true');
    await expect.element(page.getByRole('button', { name: 'Lưu bảng điểm' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(writes).toBe(1);

    respond(Response.json({ rows: [edited] }));

    await expect.poll(focused).toBe('review-title');
  });

  it('moves focus from "Cancel changes" to "Add row"', async () => {
    const w = await render([]);
    await pressEnterOn(w.get('#add-row').element);
    await cancelChanges(w);
    await expect.poll(focused).toBe('add-row');
  });

  it('moves focus from "Cancel changes" to the review heading when the restored transcript is full and "Add row" is off', async () => {
    const w = await render(FULL_TRANSCRIPT);
    await openRow(w, 0);
    await userEvent.fill(w.get('[data-test="row-0"] .code-input').element, 'ZZ999');
    await cancelChanges(w);
    expect(w.get('#add-row').attributes('disabled')).toBeDefined();
    await expect.poll(focused, rendered).toBe('review-title');
  });
});
