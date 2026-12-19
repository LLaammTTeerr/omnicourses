import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h, shallowRef, type ShallowRef, type VNode } from 'vue';
import { TOP_BAR_HEIGHT, useTopBarHeight } from './top-bar.js';

const BAR_HEIGHT = 40;
const TALLER_BAR_HEIGHT = 95;
const BAR_BORDER = 1;

const stillMounted = new Set<() => void>();

afterEach(() => {
  for (const unmount of stillMounted) unmount();
  vi.unstubAllGlobals();
});

const rootBarHeight = () => document.documentElement.style.getPropertyValue(TOP_BAR_HEIGHT);

function mountOwner(render: (bar: ShallowRef<HTMLElement | null>) => VNode) {
  const bar = shallowRef<HTMLElement | null>(null);
  const host = document.body.appendChild(document.createElement('div'));
  const app = createApp(defineComponent({ setup: () => (useTopBarHeight(bar), () => render(bar)) }));
  app.mount(host);
  const unmount = () => {
    stillMounted.delete(unmount);
    app.unmount();
    host.remove();
  };
  stillMounted.add(unmount);
  return { bar, unmount };
}

const mountBar = () => mountOwner((bar) => h('header', { ref: bar, style: { height: `${BAR_HEIGHT}px`, borderBottom: `${BAR_BORDER}px solid` } }));
const mountWithoutBar = () => mountOwner(() => h('nav'));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

function captureObserverCallback(): () => void {
  let report = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        report = () => callback([], this as unknown as ResizeObserver);
      }
      observe() {}
      disconnect() {}
    },
  );
  return () => report();
}

describe('useTopBarHeight', () => {
  it('writes the border-box height of the bar to the root, and follows the bar as it grows', async () => {
    const { bar } = mountBar();
    await expect.poll(rootBarHeight).toBe(`${BAR_HEIGHT + BAR_BORDER}px`);

    bar.value!.style.height = `${TALLER_BAR_HEIGHT}px`;
    await expect.poll(rootBarHeight).toBe(`${TALLER_BAR_HEIGHT + BAR_BORDER}px`);
  });

  it('removes the height from the root when the bar goes away', async () => {
    const { unmount } = mountBar();
    await expect.poll(rootBarHeight).not.toBe('');

    unmount();
    expect(rootBarHeight()).toBe('');
  });

  it('leaves the root alone in a component without a bar', async () => {
    mountBar();
    await expect.poll(rootBarHeight).not.toBe('');
    const measured = rootBarHeight();

    mountWithoutBar().unmount();
    expect(rootBarHeight()).toBe(measured);
  });

  it('writes the height in the frame after the observer reports, so the write never re-enters the observer loop that WebKit reports as an error', async () => {
    const report = captureObserverCallback();
    mountBar();

    report();
    expect(rootBarHeight()).toBe('');

    await nextFrame();
    expect(rootBarHeight()).toBe(`${BAR_HEIGHT + BAR_BORDER}px`);
  });

  it('drops a pending write when the bar goes away before the next frame', async () => {
    const report = captureObserverCallback();
    const { unmount } = mountBar();

    report();
    unmount();
    await nextFrame();
    expect(rootBarHeight()).toBe('');
  });
});
