import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { attachIssues } from './board.js';
import IssuesPanel from './IssuesPanel.vue';
import { report } from './testing/fixtures.js';

const NO_VIOLATIONS = attachIssues([], report({ issues: [] }));
const props = { attached: null, status: 'loading' as const, fresh: false, ctx: { requirementName: () => null }, collapsed: true, preview: null };

describe('IssuesPanel rail head (#458)', () => {
  it('replaces the checking chip with a plain count of 0: no status role, no checking hook', async () => {
    const w = mount(IssuesPanel, { props, global: { plugins: [createPinia()] } });
    expect(w.get('.rail-head [data-test="checking"]').attributes('role')).toBe('status');
    await w.setProps({ attached: NO_VIOLATIONS, status: 'idle' });
    const count = w.get('[data-test="issues-mini-count"]');
    expect(count.text()).toBe('0');
    expect(count.attributes('role')).toBeUndefined();
    expect(count.attributes('data-test')).toBe('issues-mini-count');
    expect(w.find('.rail-head [data-test="checking"]').exists()).toBe(false);
    expect(w.find('.rail-head [role="status"]').exists()).toBe(false);
  });
});
