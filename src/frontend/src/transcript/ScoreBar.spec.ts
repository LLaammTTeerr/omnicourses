import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import ScoreBar from './ScoreBar.vue';

const part = (props: { grade: number | null; studying: boolean }) =>
  mount(ScoreBar, { props: { label: 'zz-course', colour: 'core', ...props }, global: { plugins: [createPinia()] } }).get('.progress-part');

describe('ScoreBar', () => {
  it('stripes the bar of a course being studied, as far as the points it has', () => {
    const bar = part({ grade: 5, studying: true });
    expect(bar.classes()).toContain('tone-planned');
    expect(bar.attributes('style')).toContain('width: 50%');
  });

  it('leaves the bar empty while a course being studied has no score', () => {
    const bar = mount(ScoreBar, { props: { label: 'zz-course', colour: 'core', grade: null, studying: true }, global: { plugins: [createPinia()] } });
    expect(bar.find('.progress-track').exists()).toBe(true);
    expect(bar.find('.progress-part').exists()).toBe(false);
  });

  it('draws a graded course as a solid bar', () => {
    expect(part({ grade: 8.8, studying: false }).classes()).not.toContain('tone-planned');
  });
});
