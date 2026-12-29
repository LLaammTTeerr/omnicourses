import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { GROUP_IDS, groupClass } from '../groups.js';
import GroupGlyph from './GroupGlyph.vue';

describe('GroupGlyph', () => {
  it.each(GROUP_IDS)('draws %s as a square of its colour, hidden from screen readers and without an icon or typed text', (group) => {
    const tile = mount(GroupGlyph, { props: { group, size: 'xs' } });
    expect(tile.classes()).toEqual(['glyph', 'xs', groupClass(group)]);
    expect(tile.attributes('aria-hidden')).toBe('true');
    expect(tile.text()).toBe('');
    expect(tile.find('svg').exists()).toBe(false);
  });
});
