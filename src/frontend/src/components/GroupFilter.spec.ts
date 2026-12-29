import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { expect, it } from 'vitest';
import { optionsOf } from '../testing/select.js';
import GroupFilter, { type FilterExtra, type FilterGroup } from './GroupFilter.vue';

const GROUPS: FilterGroup[] = [
  { id: 'zz-core', name: 'Khoa học máy tính (A)', colour: 'core', earned: 20, needed: 40 },
  { id: 'zz-elec', name: 'Khoa học máy tính (C)', colour: 'elec', earned: 0, needed: 43, sharedWith: 'chung với (B)' },
];
const RETAKE: FilterExtra = { id: 'retake', name: 'Học lại', icon: 'refresh', count: '1 môn' };

function render(props: Record<string, unknown> = {}) {
  const pinia = createPinia();
  setActivePinia(pinia);
  return mount(GroupFilter, { props: { modelValue: null, groups: GROUPS, label: 'Lọc theo nhóm', total: { earned: 50, needed: 163 }, extras: [RETAKE], ...props } as never, attrs: { 'data-test': 'zz-filter' }, global: { plugins: [pinia] }, attachTo: document.body });
}
const words = (text: string) => text.replace(/\s+/g, ' ').trim();

it('shows the chosen group and its count on the closed control', async () => {
  const w = render();
  const trigger = w.get('button[data-test="zz-filter"]');
  expect(trigger.attributes('aria-label')).toContain('Lọc theo nhóm');
  expect(words(trigger.text())).toBe('Mọi nhóm50 / 163 tín chỉ');
  await w.setProps({ modelValue: 'zz-core' });
  expect(words(trigger.text())).toBe('Khoa học máy tính (A)20 / 40 tín chỉ');
  await w.setProps({ modelValue: 'retake' });
  expect(words(trigger.text())).toBe('Học lại1 môn');
});

it('lists every group with its amount, then the extras after a line', () => {
  const w = render();
  expect(optionsOf(w.get('button')).map(words)).toEqual(['Mọi nhóm50 / 163 tín chỉ', 'Khoa học máy tính (A)20 / 40 tín chỉ', 'Khoa học máy tính (C)chung với (B)0 / 43 tín chỉ', 'Học lại1 môn']);
  expect(w.findAll('.first')).toHaveLength(1);
});

it('gives the id of a group, and null for all groups', async () => {
  const w = render();
  await w.get('button').trigger('keydown', { key: 'ArrowDown' });
  await w.get('button').trigger('keydown', { key: 'h' });
  await w.get('button').trigger('keydown', { key: 'Enter' });
  expect(w.emitted('update:modelValue')).toEqual([['retake']]);
  await w.setProps({ modelValue: 'retake' });
  await w.get('button').trigger('keydown', { key: 'Home' });
  await w.get('button').trigger('keydown', { key: 'Enter' });
  expect(w.emitted('update:modelValue')).toEqual([['retake'], [null]]);
});

it('leaves out every amount and bar when there is no progress to show', () => {
  const w = render({ total: null, extras: [], groups: GROUPS.map(({ id, name, colour }) => ({ id, name, colour })) });
  expect(optionsOf(w.get('button'))).toEqual(['Mọi nhóm', 'Khoa học máy tính (A)', 'Khoa học máy tính (C)']);
  expect(w.find('.meter').exists()).toBe(false);
});
