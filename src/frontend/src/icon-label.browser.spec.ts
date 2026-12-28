import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import './fonts.css';
import './styles.css';
import { capitalsCentre, centre, loadLabelFont } from './testing/alignment.js';
import { ICONS, type IconName } from './shell/icons.js';

const OFF_AXIS_MAX_PX = 0.5;
const GLYPH_OFF_CENTRE_MAX = 0.55;
const GLYPH_CENTRE = 12;
const svg = (name: IconName = 'check', size = '') => `<svg class="icon ${size}" viewBox="0 0 24 24">${ICONS[name]}</svg>`;

let host: HTMLDivElement | undefined;

function draw(html: string): HTMLElement {
  host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host.firstElementChild as HTMLElement;
}

beforeAll(loadLabelFont);

afterEach(() => {
  host?.remove();
  host = undefined;
});

describe('an icon and its label', () => {
  it.each([
    ['a button', `<button class="btn">${svg()}<span>Hủy</span></button>`, 40],
    ['a small button', `<button class="btn sm">${svg('check', 'sm')}<span>Hủy</span></button>`, 32],
    ['a chip', `<span class="chip">${svg('check', 'sm')}<span>Hủy</span></span>`, 26],
    ['a segment', `<div class="seg"><button>${svg('check', 'sm')}<span>Hủy</span></button></div>`, 40],
    ['a link', `<a class="link">${svg('check', 'sm')}<span>Hủy</span></a>`, 23],
    ['an extra small label', `<span class="icon-label xs">${svg('check', 'sm')}<span>Hủy</span></span>`, 19],
    ['a small label', `<span class="icon-label small">${svg('check', 'sm')}<span>Hủy</span></span>`, 20],
    ['a large label', `<span class="icon-label" style="font-size: var(--fs-lg)">${svg()}<span>Hủy</span></span>`, 26],
    ['a field', `<label class="search-field">${svg('search', 'sm')}<div class="input"><span>Hủy</span></div></label>`, 40],
  ])('%s: the capitals sit on the middle of the icon and the height is as designed', (_name, html, height) => {
    const pair = draw(html);
    expect(Math.abs(centre(pair.querySelector('.icon')!) - capitalsCentre(pair.querySelector('span')!))).toBeLessThanOrEqual(OFF_AXIS_MAX_PX);
    expect(pair.getBoundingClientRect().height).toBeCloseTo(height, 0);
  });
});

it.each(Object.keys(ICONS) as IconName[])('draws the %s glyph in the middle of its box', (name) => {
  const drawn = draw(`<svg class="icon" viewBox="0 0 24 24"><g>${ICONS[name]}</g></svg>`);
  const { x, y, width, height } = drawn.querySelector('g')!.getBBox();
  expect(Math.abs(x + width / 2 - GLYPH_CENTRE), 'across').toBeLessThanOrEqual(GLYPH_OFF_CENTRE_MAX);
  expect(Math.abs(y + height / 2 - GLYPH_CENTRE), 'down').toBeLessThanOrEqual(GLYPH_OFF_CENTRE_MAX);
});
