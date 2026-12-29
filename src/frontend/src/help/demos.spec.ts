import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick, type Component } from 'vue';
import { askForReducedMotion } from '../testing/motion.js';
import { signedInPinia } from '../testing/signed-in.js';
import GroupsDemo from './GroupsDemo.vue';
import PlannerDemo from './PlannerDemo.vue';
import TranscriptDemo from './TranscriptDemo.vue';

const RESULTS: [string, Component, string][] = [
  ['planner', PlannerDemo, 'Không có lỗi'],
  ['transcript', TranscriptDemo, 'Đọc được 3 môn'],
  ['groups', GroupsDemo, 'Vật lý đại cương III'],
];

describe('the examples in Help', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it.each(RESULTS)('rests on the result without motion, silent to a screen reader: %s', async (_name, demo, result) => {
    askForReducedMotion();
    const w = mount(demo, { global: { plugins: [signedInPinia()] } });
    await nextTick();
    const scene = w.get('.scene');
    expect(scene.attributes('aria-hidden')).toBe('true');
    expect(scene.text()).toContain(result);
    expect(w.get('[data-test="help-demo-control"]').attributes('aria-label')).toBe('Xem lại ví dụ');
  });

  it('can be paused while it plays', async () => {
    const w = mount(PlannerDemo, { global: { plugins: [signedInPinia()] } });
    await nextTick();
    const control = w.get('[data-test="help-demo-control"]');
    expect(control.attributes('aria-label')).toBe('Dừng ví dụ');
    await control.trigger('click');
    expect(control.attributes('aria-label')).toBe('Chạy ví dụ');
  });
});
