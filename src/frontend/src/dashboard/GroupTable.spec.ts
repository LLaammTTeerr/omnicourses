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
  unplaced: 4,
  fail: [line('ZZ301')],
  cur: [line('ZZ302')],
  todo: [{ term: { year: 2027, number: 1 }, credits: 4, lines: [line('ZZ303')] }],
  missing: [line('ZZ304')],
  done: [line('ZZ305')],
  options: null,
};

it('gives a course code and the head of its band one look for each state, in the colour of the group', async () => {
  const { pinia, router } = await setup('/dashboard');
  const w = mount(GroupTable, { props: { state, kindOf: () => 'main', plannerTo: { name: 'plans' } }, global: { plugins: [pinia, router] } });
  const looks = w.findAll('[data-test="band"]').map((band) => [
    band.get('.code').text(),
    band.get('.code').classes().filter((name) => name !== 'code' && name !== 'c'),
    band.find('.band-mark').exists() ? band.get('.band-mark').classes().slice(1) : 'icon',
  ]);
  expect(looks).toEqual([
    ['ZZ301', ['g-core', 'hollow', 'failed'], 'icon'],
    ['ZZ302', ['g-core', 'tinted'], ['tinted']],
    ['ZZ303', ['g-core', 'hollow'], ['hollow']],
    ['ZZ304', ['g-core', 'hollow'], ['hollow']],
    ['ZZ305', ['g-core', 'solid'], ['solid']],
  ]);
});
