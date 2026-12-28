import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import ProgressBar from './ProgressBar.vue';

function render(props: Record<string, unknown>) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const w = mount(ProgressBar, { props: { label: 'zz-label', max: 163, ...props } as never, global: { plugins: [pinia] } });
  const bar = w.get('[role="progressbar"]');
  return { w, bar, widths: w.findAll('.progress-part').map((part) => Number.parseFloat((part.element as HTMLElement).style.width)) };
}

describe('ProgressBar', () => {
  it('shows the raw amount and tells it to a screen reader once', () => {
    const { w, bar } = render({ value: 48 });
    expect(w.get('.progress-amount').text()).toBe('48 / 163');
    expect(w.get('.progress-amount').attributes('aria-hidden')).toBe('true');
    expect(bar.attributes()).toMatchObject({ 'aria-label': 'zz-label', 'aria-valuemin': '0', 'aria-valuemax': '163', 'aria-valuenow': '48', 'aria-valuetext': '48 trên 163' });
  });

  it('draws one part for each segment, in its own tone, and adds them up', () => {
    const { w, bar, widths } = render({ max: 100, segments: [{ key: 'a', value: 40, tone: 'core' }, { key: 'b', value: 10, tone: 'ok' }, { key: 'c', value: 0, tone: 'bad' }] });
    expect(widths).toEqual([40, 10]);
    expect(w.findAll('.progress-part').map((part) => part.classes()[1])).toEqual(['g-core', 'tone-ok']);
    expect(bar.attributes('aria-valuenow')).toBe('50');
  });

  it('never draws past the end of the track, and still says the true amount', () => {
    const over = render({ value: 180 });
    expect(over.widths).toEqual([100]);
    expect(over.bar.attributes('aria-valuenow')).toBe('163');
    expect(over.w.get('.progress-amount').text()).toBe('180 / 163');
    const parts = render({ max: 10, segments: [{ key: 'a', value: 15, tone: 'ok' }, { key: 'b', value: 5, tone: 'bad' }] });
    expect(parts.widths).toEqual([75, 25]);
  });

  it('marks the target at its place and names it', () => {
    const { w, bar } = render({ value: 48, max: 160, target: 80, targetLabel: 'zz-target' });
    expect((w.get('.progress-target').element as HTMLElement).style.left).toBe('50%');
    expect(bar.attributes('aria-valuetext')).toBe('48 trên 160, zz-target');
  });

  it('stays empty when nothing is required', () => {
    expect(render({ value: 0, max: 0 }).widths).toEqual([]);
  });

  it('can leave out the amount and take its own spoken text', () => {
    const { w, bar } = render({ value: 48, amount: 'none', valueText: '48 tín chỉ' });
    expect(w.find('.progress-amount').exists()).toBe(false);
    expect(bar.attributes('aria-valuetext')).toBe('48 tín chỉ');
  });

  it('tells what each part is under the pointer, and all of them on a large bar that takes focus', () => {
    const { w, bar } = render({ max: 100, size: 'large', segments: [{ key: 'a', value: 40, tone: 'core', text: 'zz-a' }, { key: 'b', value: 10, tone: 'ok' }] });
    expect(w.findAll('.progress-part').map((part) => part.attributes('title'))).toEqual(['zz-a', 'zz-label · 10 trên 100']);
    expect([bar.attributes('tabindex'), bar.attributes('title')]).toEqual(['0', 'zz-a\nzz-label · 10 trên 100']);
    expect(render({ value: 48 }).bar.attributes('tabindex')).toBeUndefined();
  });

  it('names the part under the pointer, and nothing once the pointer leaves', async () => {
    const { w } = render({ segments: [{ key: 'zz-a', value: 10, tone: 'core' }, { key: 'zz-b', value: 5, tone: 'math' }] });
    const second = w.findAll('.progress-part')[1]!;
    await second.trigger('pointerenter');
    await second.trigger('pointerleave');
    expect(w.emitted('part')).toEqual([['zz-b'], [null]]);
  });
  it('draws the planned part in the colour of the only other tone, and in no tone when the others differ', () => {
    const planned = { key: 'p', value: 10, tone: 'planned' as const };
    const one = render({ max: 100, segments: [{ key: 'a', value: 40, tone: 'core' }, planned] });
    expect(one.w.findAll('.progress-part')[1]!.classes()).toEqual(expect.arrayContaining(['tone-planned', 'led', 'g-core']));
    const two = render({ max: 100, segments: [{ key: 'a', value: 40, tone: 'core' }, { key: 'b', value: 10, tone: 'math' }, planned] });
    expect(two.w.findAll('.progress-part')[2]!.classes()).toEqual(['progress-part', 'tone-planned']);
  });
});
