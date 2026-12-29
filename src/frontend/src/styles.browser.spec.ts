import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import './fonts.css';
import './styles.css';

const DIGITS = [...'0123456789'];
const WEIGHTS = [400, 500, 600, 700];
const DIGITS_IN_A_ROW = 20;
const WIDTH_TOLERANCE_PX = 0.1;
const PHONE = [360, 740] as const;

let host: HTMLDivElement | undefined;

function draw(html: string): HTMLElement {
  host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host;
}
const finish = (el: Element) => Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished));

afterEach(() => {
  host?.remove();
  host = undefined;
});

it.each(WEIGHTS)('draws every digit equally wide at weight %i, in the self-hosted font', async (weight) => {
  await document.fonts.load(`${weight} 15px 'Be Vietnam Pro'`, DIGITS.join(''));
  expect(document.fonts.check(`${weight} 15px 'Be Vietnam Pro'`, DIGITS.join(''))).toBe(true);
  const rows = draw(DIGITS.map((digit) => `<div><span style="font-weight: ${weight}">${digit.repeat(DIGITS_IN_A_ROW)}</span></div>`).join(''));
  const widths = [...rows.querySelectorAll('span')].map((row) => row.getBoundingClientRect().width);
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(WIDTH_TOLERANCE_PX);
});

describe('space kept for messages', () => {
  it('shows a field message and a form failure without moving what follows', async () => {
    const form = draw('<input class="input"><p class="field-msg"></p><div class="form-msg"></div><button class="btn" type="button">Lưu</button>');
    const button = form.querySelector('button')!;
    const before = button.getBoundingClientRect().top;
    form.querySelector('.field-msg')!.textContent = 'Nhập email.';
    form.querySelector('.form-msg')!.innerHTML = '<p class="callout bad">Sai email hoặc mật khẩu.</p>';
    expect(button.getBoundingClientRect().top).toBe(before);
    await finish(form);
    expect(getComputedStyle(form.querySelector('.callout')!).opacity).toBe('1');
  });

  it('keeps the room for a failed save under the form on a phone', async () => {
    await page.viewport(...PHONE);
    const form = draw('<div class="form-foot"><div class="form-msg"></div><button class="btn" type="button">Lưu</button></div>');
    const before = form.getBoundingClientRect().height;
    form.querySelector('.form-msg')!.innerHTML = '<p class="callout bad">Chưa lưu được.</p>';
    expect(form.getBoundingClientRect().height).toBe(before);
  });
});

describe('the choice controls', () => {
  it.each([
    ['check', 'checkbox', 20],
    ['radio', 'radio', 20],
    ['switch', 'checkbox', 36],
  ])('draws .%s the same on the input and through its label', async (name, type, width) => {
    const drawn = draw(`<input class="${name}" type="${type}"><label class="${name}"><input type="${type}">Nhãn</label>`);
    for (const input of drawn.querySelectorAll('input')) {
      const { width: w, height } = input.getBoundingClientRect();
      expect([w, height]).toEqual([width, 20]);
      const unchecked = getComputedStyle(input).backgroundColor;
      input.checked = true;
      expect(getComputedStyle(input).appearance).toBe('none');
      await finish(input);
      expect(getComputedStyle(input).backgroundColor).not.toBe(unchecked);
      expect(getComputedStyle(input, '::before').opacity).toBe('1');
    }
  });
});
