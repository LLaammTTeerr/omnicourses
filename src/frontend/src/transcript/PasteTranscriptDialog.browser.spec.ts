import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { useLocale } from '../locale.js';
import '../styles.css';
import PasteTranscriptDialog from './PasteTranscriptDialog.vue';

const PHONE = 360;
const DESKTOP = 1280;
const HEIGHT = 800;
const VALID_LINES = 20;
const BAD_LINES = 15;

const valid = (i: number) => `2024-1\tCS${String(100 + i)}\tHọc phần thử ${i}\t4\t8.5`;
const bad = (i: number) => `2024-2\tbad_code_${i}!\tDòng lỗi ${i}\t4\t8.0`;
const PASTE = [...Array.from({ length: VALID_LINES }, (_, i) => valid(i)), ...Array.from({ length: BAD_LINES }, (_, i) => bad(i))].join('\n');

describe('PasteTranscriptDialog scroll regions in a real browser', () => {
  let host: HTMLDivElement;
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(async () => {
    await page.viewport(DESKTOP, HEIGHT);
    host.remove();
  });

  async function renderWithOverflow() {
    await page.viewport(PHONE, HEIGHT);
    wrapper = mount(PasteTranscriptDialog, { attachTo: host, props: { open: true, currentCount: 0 }, global: { plugins: [createPinia()] } });
    await wrapper.find('[data-test="paste-input"]').setValue(PASTE);
    const errors = host.querySelector<HTMLElement>('[data-test="paste-errors"]')!;
    const preview = host.querySelector<HTMLElement>('[data-test="paste-preview"]')!;
    expect(errors.scrollHeight).toBeGreaterThan(errors.clientHeight);
    expect(preview.scrollHeight).toBeGreaterThan(preview.clientHeight);
    return { errors, preview };
  }

  it('lets the keyboard reach and scroll the error list at 360 px', async () => {
    const { errors } = await renderWithOverflow();
    host.querySelector<HTMLElement>('[data-test="paste-input"]')!.focus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(errors);
    expect(errors.matches(':focus-visible')).toBe(true);
    expect(getComputedStyle(errors).outlineStyle).not.toBe('none');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    await expect.poll(() => errors.scrollTop).toBeGreaterThan(0);
  });

  it('lets the keyboard reach and scroll the preview table at 360 px', async () => {
    const { errors, preview } = await renderWithOverflow();
    errors.focus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(preview);
    expect(preview.matches(':focus-visible')).toBe(true);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    await expect.poll(() => preview.scrollTop).toBeGreaterThan(0);
  });

  it('names both scroll regions, so a screen reader says what the focus is on', async () => {
    const { errors, preview } = await renderWithOverflow();
    await expect.element(page.getByRole('alert', { name: 'Sửa hoặc xóa các dòng này' })).toBeInTheDocument();
    await expect.element(page.getByRole('region', { name: 'Các môn đọc được' })).toBeInTheDocument();
    expect(errors.tabIndex).toBe(0);
    expect(preview.tabIndex).toBe(0);
  });

  it('shows whole lines of the pasted text and a term on one line on a desktop', async () => {
    const readLines = 4;
    await page.viewport(DESKTOP, HEIGHT);
    wrapper = mount(PasteTranscriptDialog, { attachTo: host, props: { open: true, currentCount: 0 }, global: { plugins: [createPinia()] } });
    useLocale().set('en');
    await wrapper.find('[data-test="paste-input"]').setValue(Array.from({ length: VALID_LINES }, (_, i) => valid(i)).join('\n'));
    const box = host.querySelector<HTMLElement>('[data-test="paste-input"]')!;
    const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(box);
    expect((box.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)) / parseFloat(lineHeight)).toBeGreaterThanOrEqual(readLines);
    const term = document.createRange();
    term.selectNodeContents(host.querySelector('[data-test="paste-preview-row"] .term-cell')!);
    expect(term.getClientRects()).toHaveLength(1);
  });
});
