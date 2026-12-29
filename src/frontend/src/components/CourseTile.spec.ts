import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import CourseTile from './CourseTile.vue';

function render(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
  const pinia = createPinia();
  setActivePinia(pinia);
  return mount(CourseTile, { props: { code: 'ZZ101', name: 'Môn thử', credits: 4, group: 'math', ...props } as never, slots, global: { plugins: [pinia] } });
}

describe('CourseTile', () => {
  it('shows the group only through the code badge', () => {
    const w = render();
    expect(w.get('.code').classes()).toEqual(expect.arrayContaining(['c', 'g-math']));
    expect(w.classes().some((name) => name.startsWith('g-'))).toBe(false);
    expect(w.get('.code').text()).toBe('ZZ101');
    expect(w.get('.course-credits').text()).toBe('4 tín chỉ');
    expect(w.get('.course-name').attributes('title')).toBe('Môn thử');
  });

  it('is a real button or link when it can be pressed', () => {
    const button = render({ as: 'button', 'aria-pressed': 'true' });
    expect(button.element.tagName).toBe('BUTTON');
    expect(button.attributes()).toMatchObject({ type: 'button', 'aria-pressed': 'true' });
    expect(button.classes()).toContain('pressable');
    expect(render({ as: 'a', href: '/zz' }).attributes('href')).toBe('/zz');
    expect(render().classes()).not.toContain('pressable');
  });

  it('lifts the limit on the lines of a name only when asked', () => {
    expect(render().classes()).not.toContain('whole-name');
    expect(render({ wholeName: true }).classes()).toContain('whole-name');
  });

  it('draws the foot only when a status or an action is given', () => {
    expect(render().find('.course-foot').exists()).toBe(false);
    const w = render({}, { status: '<b>zz-status</b>', trailing: '<button>zz-action</button>' });
    expect(w.get('.course-status').text()).toBe('zz-status');
    expect(w.get('.course-trailing button').text()).toBe('zz-action');
  });

  it('puts the action beside the name when compact, so the tile grows no extra row', () => {
    const w = render({ density: 'compact' }, { trailing: '<button>zz-action</button>' });
    expect(w.get('.course-main button').text()).toBe('zz-action');
    expect(w.findAll('button')).toHaveLength(1);
    expect(w.find('.course-foot').exists()).toBe(false);
  });

  it('draws a slot with no course yet without a group badge or unknown credits', () => {
    const w = render({ vacant: true, credits: null, name: '' });
    expect(w.classes()).toContain('vacant');
    expect(w.get('.code').classes()).not.toContain('c');
    expect(w.find('.course-credits').exists()).toBe(false);
    expect(w.find('.course-name').exists()).toBe(false);
  });

  it('ends in one line with the state in words, its icon and the grade', () => {
    const w = render({ state: { kind: 'failed', grade: 3.5 } });
    expect(w.get('[data-state="failed"]').text()).toBe('Chưa đạt3,5');
    expect(w.find('.course-line .icon').exists()).toBe(true);
    expect(w.get('.course-credits').text()).toBe('4 tín chỉ');
    expect(w.findAll('.course-line')).toHaveLength(1);
  });

  it('keeps the grade beside the words when the controls take the right end', () => {
    const w = render({ state: { kind: 'retake', grade: 3.5 }, context: 'board' }, { trailing: '<button>zz-action</button>' });
    expect(w.get('.course-word').text()).toBe('Học lại 3,5');
    expect(w.find('.course-grade').exists()).toBe(false);
    expect(w.get('.course-controls button').text()).toBe('zz-action');
  });

  it('draws a taken course as one small row with its result, and says the state to a screen reader', () => {
    const w = render({ as: 'button', density: 'mini', state: { kind: 'failed', grade: 3.5 } });
    expect(w.element.tagName).toBe('BUTTON');
    expect(w.text()).toBe('ZZ101Chưa đạt 3,5');
    expect(w.get('.sr-only').text()).toBe('Chưa đạt');
    expect(render({ density: 'mini', state: { kind: 'exempt' } }).find('.sr-only').exists()).toBe(false);
  });

  it('draws each kind of state in its own look, with the group colour set for the stripes', () => {
    const looks = { passed: 'is-done', inProgress: 'is-now', planned: 'is-quiet', locked: 'is-locked', needs: 'is-bad', failed: 'is-bad' };
    for (const [kind, look] of Object.entries(looks)) {
      const w = render({ state: { kind } });
      expect(w.classes(), kind).toContain(look);
      expect(w.attributes('style')).toContain('--c: var(--math)');
    }
    expect(render({ density: 'mini', state: { kind: 'passed' } }).classes()).toContain('is-done');
  });
});
