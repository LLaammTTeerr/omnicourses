import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import ScoreBar from './ScoreBar.vue';

const part = (props: { grade: number | null; studying: boolean }) =>
  mount(ScoreBar, { props: { label: 'zz-course', colour: 'core', ...props }, global: { plugins: [createPinia()] } }).get('.progress-part');

describe('ScoreBar', () => {
  it('stripes the bar of a course being studied', () => {
    expect(part({ grade: null, studying: true }).classes()).toContain('tone-planned');
  });

  it('draws a graded course as a solid bar', () => {
    expect(part({ grade: 8.8, studying: false }).classes()).not.toContain('tone-planned');
  });
});
