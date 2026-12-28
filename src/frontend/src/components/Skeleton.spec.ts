import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Skeleton from './Skeleton.vue';

const render = (props: Record<string, unknown>) => mount(Skeleton, { props });

describe('Skeleton', () => {
  it('draws as many lines of text as will arrive, the last one shorter', () => {
    const bars = render({ shape: 'text', lines: 3 }).findAll('.sk');
    expect(bars.map((bar) => (bar.element as HTMLElement).style.width)).toEqual(['100%', '100%', '62%']);
  });

  it('draws a block and a circle at the size of the content', () => {
    const block = render({ shape: 'block', width: '50%', height: '120px' }).element as HTMLElement;
    expect([block.style.width, block.style.height]).toEqual(['50%', '120px']);
    const circle = render({ shape: 'circle', width: '40px' }).element as HTMLElement;
    expect([circle.style.width, circle.style.height]).toEqual(['40px', '40px']);
  });

  it('draws the rows of a table with one bar for each column', () => {
    const rows = render({ shape: 'row', count: 4, columns: 5 }).findAll('.sk-row');
    expect(rows.map((row) => row.findAll('.sk').length)).toEqual([5, 5, 5, 5]);
  });

  it.each(['text', 'block', 'circle', 'row'])('hides the %s shape from a screen reader', (shape) => {
    expect(render({ shape }).attributes('aria-hidden')).toBe('true');
  });
});
