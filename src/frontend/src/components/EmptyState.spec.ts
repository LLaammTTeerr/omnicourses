import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import EmptyState from './EmptyState.vue';

it('is compact only when asked', () => {
  const look = (props: object) => mount(EmptyState, { props: { icon: 'columns', title: 'zz-title', ...props } }).classes();
  expect(look({})).not.toContain('compact');
  expect(look({ density: 'compact' })).toContain('compact');
});

it('shows an icon, one title and the action it is given', () => {
  const w = mount(EmptyState, { props: { icon: 'columns', title: 'zz-title' }, slots: { default: '<button>zz-action</button>' } });
  expect(w.get('svg').attributes('aria-hidden')).toBe('true');
  expect(w.get('p').text()).toBe('zz-title');
  expect(w.get('button').text()).toBe('zz-action');
});

it('takes a heading level and draws no empty action area', () => {
  const w = mount(EmptyState, { props: { icon: 'columns', title: 'zz-title', as: 'h2' } });
  expect(w.get('h2').text()).toBe('zz-title');
  expect(w.find('.empty-action').exists()).toBe(false);
});
