// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GROUP_IDS, GROUPS, groupClass, groupIcon, groupShort } from './groups.js';
import { ICONS } from './shell/icons.js';

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

describe('requirement groups', () => {
  it('lists each group once, in the design order', () => {
    expect(GROUPS.map((g) => g.id)).toEqual([...GROUP_IDS]);
  });

  it('gives every group its own drawn icon, so colour is never the only cue', () => {
    expect(new Set(GROUPS.map((g) => ICONS[g.icon])).size).toBe(GROUPS.length);
  });

  it.each([
    ['core', 'code', 'Cốt lõi', 'Core'],
    ['math', 'sigma', 'Toán', 'Maths'],
    ['phys', 'atom', 'Vật lý', 'Physics'],
    ['eng', 'letters', 'Anh văn', 'English'],
    ['pol', 'scales', 'Chính trị', 'Politics'],
    ['gen', 'bulb', 'Ngoài KHMT', 'Non-CS'],
    ['elec', 'checklist', 'Tự chọn', 'Electives'],
    ['thesis', 'cap', 'Tốt nghiệp', 'Graduation'],
  ] as const)('looks up the icon and the short name of %s', (id, icon, vi, en) => {
    expect(groupIcon(id)).toBe(icon);
    expect(groupShort(id, 'vi')).toBe(vi);
    expect(groupShort(id, 'en')).toBe(en);
  });

  it.each(GROUP_IDS)('has colour tokens for %s in the stylesheet', (id) => {
    expect(css).toContain(`--${id}: #`);
    expect(css).toContain(`.${groupClass(id)} { --c:`);
  });
});
