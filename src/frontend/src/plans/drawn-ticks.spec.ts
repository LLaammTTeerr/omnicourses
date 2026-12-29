import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { expect, it } from 'vitest';
import CoverageList from './CoverageList.vue';
import StatusStrip from './StatusStrip.vue';

const global = { plugins: [createPinia()] };
const group = (name: string, credits: number) => ({ id: name, name, nameEn: null, kind: 'compulsory' as const, requiredCredits: 8, credits, remainingCredits: 8 - credits, met: credits >= 8 });

it('draws the tick of a save that has just ended, not of a plan opened as saved', async () => {
  const w = mount(StatusStrip, { props: { attached: null, checkStatus: 'idle', earned: null, saveState: 'saved' }, global });
  const drawn = () => w.find('[data-test="save-state"] .drawn').exists();
  expect(drawn()).toBe(false);
  await w.setProps({ saveState: 'saving' });
  expect(drawn()).toBe(false);
  await w.setProps({ saveState: 'saved' });
  expect(drawn()).toBe(true);
});

it('draws the tick of the group a change has just completed, and no other', async () => {
  const w = mount(CoverageList, { props: { minimums: [], groups: [group('ZZ A', 8), group('ZZ B', 4)] }, global });
  const drawn = () => w.findAll('[data-test="coverage-group"]').map((row) => row.find('.drawn').exists());
  expect(drawn()).toEqual([false, false]);
  await w.setProps({ groups: [group('ZZ A', 8), group('ZZ B', 8)] });
  expect(drawn()).toEqual([false, true]);
});
