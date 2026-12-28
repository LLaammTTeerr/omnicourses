import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { GROUP_IDS, groupClass, groupIcon } from '../groups.js';
import { ICONS } from '../shell/icons.js';
import GroupGlyph from './GroupGlyph.vue';

describe('GroupGlyph', () => {
  it.each(GROUP_IDS)('draws %s with its icon and its colour, hidden from screen readers and without typed text', (group) => {
    const tile = mount(GroupGlyph, { props: { group, size: 'xs' } });
    expect(tile.classes()).toEqual(['glyph', 'xs', groupClass(group)]);
    expect(tile.attributes('aria-hidden')).toBe('true');
    expect(tile.text()).toBe('');
    expect(tile.get('svg').element.childElementCount).toBe(ICONS[groupIcon(group)].split('/>').length - 1);
  });
});
