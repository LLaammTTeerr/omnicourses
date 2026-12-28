import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { setup } from '../testing/signed-in.js';
import type { CourseLine, RowState } from './dashboard.js';
import GroupTable from './GroupTable.vue';

const line = (code: string): CourseLine => ({ code, name: `Học phần thử ${code}`, credits: 4, grade: null, retaken: false });
const state: RowState = {
  row: { kind: 'group', key: 'zz', hash: '#group-zz', name: 'Nhóm thử', nameEn: null, colour: 'core', required: 20, block: 'zz' } as RowState['row'],
  d: 4,
  c: 4,
  left: 12,
  fail: [line('ZZ301')],
  cur: [line('ZZ302')],
  done: [line('ZZ305')],
};

const render = async (shown: RowState) => {
  const { pinia, router } = await setup('/dashboard');
  return mount(GroupTable, { props: { state: shown }, global: { plugins: [pinia, router] } });
};

it('lists only the failed, in-progress and passed courses, each marked by its state in the colour of the group', async () => {
  const w = await render(state);
  const looks = w.findAll('[data-test="band"]').map((band) => [
    band.findAll('.code').map((code) => code.text()),
    band.get('.code').classes().filter((name) => name !== 'code' && name !== 'c'),
    band.get('.band-mark').classes().slice(1),
  ]);
  expect(looks).toEqual([
    [['ZZ301'], ['g-core', 'hollow', 'failed'], ['hollow', 'failed']],
    [['ZZ302'], ['g-core', 'tinted'], ['tinted']],
    [['ZZ305'], ['g-core', 'solid'], ['solid']],
  ]);
});

it('shows only the way to the audit for a group with nothing studied', async () => {
  const w = await render({ ...state, fail: [], cur: [], done: [] });
  expect([w.find('table').exists(), w.get('.panel-foot a').attributes('href')]).toEqual([false, '/audit#group-zz']);
});
