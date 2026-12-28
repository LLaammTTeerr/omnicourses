import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CopyButton from './CopyButton.vue';

const RETURNS_AFTER_MS = 1600;
const writeText = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function render() {
  const pinia = createPinia();
  setActivePinia(pinia);
  return mount(CopyButton, { props: { text: 'zz-text', label: 'Chép link' }, attrs: { 'data-test': 'zz-copy' }, global: { plugins: [pinia] } });
}
const press = async (w: ReturnType<typeof render>) => {
  await w.get('[data-test="zz-copy"]').trigger('click');
  await flushPromises();
};
const face = (w: ReturnType<typeof render>) => w.get('button').text();

it('copies the text, says so on the button and to a screen reader, then goes back', async () => {
  const w = render();
  expect(face(w)).toBe('Chép link');
  await press(w);
  expect(writeText).toHaveBeenCalledExactlyOnceWith('zz-text');
  expect([face(w), w.get('[role="status"]').text()]).toEqual(['Đã chép', 'Đã chép']);
  expect(w.emitted('copied')).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(RETURNS_AFTER_MS);
  expect([face(w), w.get('[role="status"]').text()]).toEqual(['Chép link', '']);
});

it('starts the wait again on a second press', async () => {
  const w = render();
  await press(w);
  await vi.advanceTimersByTimeAsync(RETURNS_AFTER_MS - 1);
  await press(w);
  await vi.advanceTimersByTimeAsync(RETURNS_AFTER_MS - 1);
  expect(face(w)).toBe('Đã chép');
  await vi.advanceTimersByTimeAsync(1);
  expect(face(w)).toBe('Chép link');
});

it('says a refused copy failed and hands over the error', async () => {
  const refused = new Error('zz-refused');
  writeText.mockRejectedValue(refused);
  const w = render();
  await press(w);
  expect(face(w)).toBe('Chưa chép');
  expect(w.emitted('failed')).toEqual([[refused]]);
  expect(w.emitted('copied')).toBeUndefined();
});

it('keeps the name of the button while its label changes', async () => {
  const w = render();
  await press(w);
  expect(w.get('button').attributes('aria-label')).toBe('Chép link');
});
