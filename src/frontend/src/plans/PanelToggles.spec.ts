import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { attachIssues } from './board.js';
import PanelToggles from './PanelToggles.vue';
import { issue, report } from './testing/fixtures.js';

const TERM = { year: 2026, number: 1 } as const;
const props = { panel: 'courses' as const, attached: null, checking: true };
const checked = (overrides: Parameters<typeof report>[0]) => attachIssues([], report(overrides));

describe('PanelToggles (#458)', () => {
  it('replaces the checking spinner with a plain count of 0: no status role, no alarm', async () => {
    const w = mount(PanelToggles, { props, global: { plugins: [createPinia()] } });
    expect(w.get('[data-test="checking"]').attributes('role')).toBe('status');
    await w.setProps({ attached: checked({ issues: [] }), checking: false });
    const count = w.get('[data-test="issues-mini-count"]');
    expect(count.text()).toBe('0');
    expect(count.classes()).not.toContain('bad');
    expect(count.find('.icon').exists()).toBe(false);
    expect(w.find('[role="status"]').exists()).toBe(false);
  });

  it('counts what to fix in the terms, with an icon, and leaves out what is only worth a look', () => {
    const issues = [
      issue({ code: 'not_offered', kind: 'violation', term: TERM }),
      issue({ code: 'placed_twice', kind: 'flag', term: TERM }),
      issue({ code: 'requirement_not_covered', kind: 'violation', term: null }),
    ];
    const w = mount(PanelToggles, { props: { ...props, attached: checked({ issues }) }, global: { plugins: [createPinia()] } });
    expect(w.get('[data-test="issues-mini-count"]').text()).toBe('1');
    expect(w.find('[data-test="issues-mini-count"] .icon').exists()).toBe(true);
  });
});
