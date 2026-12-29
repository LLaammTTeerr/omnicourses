import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, expect, it } from 'vitest';
import '../fonts.css';
import '../styles.css';
import CoverageList from './CoverageList.vue';
import PlanBoard from './PlanBoard.vue';

const PANEL_PX = 260;
const LONG_NAMES = ['Khoa học máy tính (A) - Kiến thức bắt buộc', 'Khoa học máy tính (A) - Kiến thức tự chọn'];

let wrapper: VueWrapper | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  wrapper?.unmount();
  host?.remove();
});

function show(component: unknown, props: Record<string, unknown>): VueWrapper {
  host = document.createElement('div');
  host.style.width = `${PANEL_PX}px`;
  document.body.append(host);
  wrapper = mount(component as typeof CoverageList, { attachTo: host, props: props as never, global: { plugins: [createPinia()] } });
  return wrapper;
}

it('shows every group name whole in the plan check, so no two read the same', () => {
  const w = show(CoverageList, { minimums: [], groups: LONG_NAMES.map((name, i) => ({ id: `zz-${i}`, name, nameEn: null, kind: 'compulsory', requiredCredits: 40, credits: 24, remainingCredits: 16, met: false })) });
  const names = w.findAll<HTMLElement>('.nm').map(({ element }) => element);
  expect(names.map((name) => name.innerText)).toEqual(LONG_NAMES);
  for (const name of names) expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
});

it('sets a course of a previewed plan off from the term it is in', () => {
  const tile = { hook: 'zz', code: 'ZZ101', name: 'Nhập môn thử', credits: 4, group: null, vacant: false, state: { kind: 'planned' } };
  const w = show(PlanBoard, { idPrefix: 'zz', terms: [{ key: 'a', hook: 'term', name: 'HK1', when: '', summer: false, load: null, meter: null, cap: 'unknown', issues: [], tiles: [tile] }] });
  const background = (selector: string) => getComputedStyle(w.get(selector).element).backgroundColor;
  expect(background('.course-tile')).not.toBe(background('.term'));
});
