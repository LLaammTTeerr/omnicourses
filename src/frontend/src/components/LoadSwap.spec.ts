import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoadSwap from './LoadSwap.vue';
import { SKELETON_DELAY_MS, SKELETON_MIN_MS } from './load-swap.js';
import { COMPONENT_MESSAGES } from './messages.js';

const ONE_MS = 1;

function render(status: 'loading' | 'loaded' | 'failed') {
  const pinia = createPinia();
  setActivePinia(pinia);
  const w = mount(LoadSwap, {
    attachTo: document.body,
    props: { status, failedText: 'zz-failed' },
    slots: { default: '<p>zz-content</p>', skeleton: '<i>zz-skeleton</i>' },
    global: { plugins: [pinia] },
  });
  const skeleton = () => w.find('[data-test="skeleton"]');
  return {
    w,
    seen: () => ({
      skeleton: skeleton().exists() && !skeleton().classes('waiting'),
      content: w.text().includes('zz-content'),
      announced: w.get('[role="status"]').text(),
    }),
  };
}

describe('LoadSwap', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows and announces the skeleton only after the delay, while its space is held from the start', async () => {
    const { w, seen } = render('loading');
    expect(w.find('[data-test="skeleton"]').exists()).toBe(true);
    await vi.advanceTimersByTimeAsync(SKELETON_DELAY_MS - ONE_MS);
    expect(seen()).toEqual({ skeleton: false, content: false, announced: '' });
    await vi.advanceTimersByTimeAsync(ONE_MS);
    expect(seen()).toEqual({ skeleton: true, content: false, announced: COMPONENT_MESSAGES.vi.loading });
    expect(w.attributes('aria-busy')).toBe('true');
  });

  it('goes straight to the content when it arrives before the delay', async () => {
    const { w, seen } = render('loading');
    await vi.advanceTimersByTimeAsync(SKELETON_DELAY_MS - ONE_MS);
    await w.setProps({ status: 'loaded' });
    expect(seen()).toEqual({ skeleton: false, content: true, announced: '' });
    await vi.advanceTimersByTimeAsync(SKELETON_DELAY_MS);
    expect(seen()).toEqual({ skeleton: false, content: true, announced: '' });
  });

  it('keeps a skeleton that was shown for its minimum time', async () => {
    const { w, seen } = render('loading');
    await vi.advanceTimersByTimeAsync(SKELETON_DELAY_MS + ONE_MS);
    await w.setProps({ status: 'loaded' });
    await vi.advanceTimersByTimeAsync(SKELETON_MIN_MS - ONE_MS - ONE_MS);
    expect(seen()).toMatchObject({ skeleton: true, content: false });
    await vi.advanceTimersByTimeAsync(ONE_MS);
    expect(seen()).toEqual({ skeleton: false, content: true, announced: '' });
  });

  it('does not make a slow load wait any longer', async () => {
    const { w, seen } = render('loading');
    await vi.advanceTimersByTimeAsync(SKELETON_DELAY_MS + SKELETON_MIN_MS);
    await w.setProps({ status: 'loaded' });
    expect(seen()).toMatchObject({ skeleton: false, content: true });
  });

  it('shows content that is already there at once', () => {
    expect(render('loaded').seen()).toEqual({ skeleton: false, content: true, announced: '' });
  });

  it('shows the failure, and keeps the focus in the region on a retry', async () => {
    const { w } = render('failed');
    expect(w.get('[role="alert"]').text()).toContain('zz-failed');
    const retry = w.get('button');
    (retry.element as HTMLElement).focus();
    await retry.trigger('click');
    expect(w.emitted('retry')).toHaveLength(1);
    expect(document.activeElement).toBe(w.element);
  });

  it('leaves no timer behind when it goes away', () => {
    const { w } = render('loading');
    w.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
