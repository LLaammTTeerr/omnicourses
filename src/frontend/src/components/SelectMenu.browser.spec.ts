import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { createApp, h, ref, type App } from 'vue';
import '../styles.css';
import { browserForcesColours, drawsRing, forceColours, outlineOf } from '../testing/forced-colours.js';
import SelectMenu from './SelectMenu.vue';

const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Bravo' },
  { value: 'c', label: 'Charlie' },
];

describe('SelectMenu in a real browser', () => {
  let app: App;
  let host: HTMLDivElement;

  function render(container: 'label' | 'div') {
    const value = ref<string | number>('a');
    host = document.createElement('div');
    document.body.append(host);
    app = createApp(() =>
      h(container, [
        h('span', 'Pick one'),
        h(SelectMenu, {
          modelValue: value.value,
          options: OPTIONS,
          'onUpdate:modelValue': (selected: string | number) => {
            value.value = selected;
          },
        }),
      ]),
    );
    app.mount(host);
  }

  afterEach(() => {
    app.unmount();
    host.remove();
  });

  it.each(['label', 'div'] as const)('closes after a mouse pick inside a %s and keeps focus on the trigger', async (container) => {
    render(container);
    const trigger = page.getByRole('combobox');
    await userEvent.click(trigger);
    await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(page.getByRole('option', { name: 'Charlie' }));

    await expect.element(trigger).toHaveTextContent('Charlie');
    await expect.poll(() => trigger.element().getAttribute('aria-expanded')).toBe('false');
    await expect.element(trigger).toHaveFocus();
  });

  it('opens when the wrapping label text is clicked', async () => {
    render('label');

    await userEvent.click(page.getByText('Pick one', { exact: true }));

    await expect.element(page.getByRole('combobox')).toHaveAttribute('aria-expanded', 'true');
  });

  it('adds no visible outline to a focused trigger in normal colours', () => {
    render('div');
    const trigger = page.getByRole('combobox').element() as HTMLElement;

    trigger.focus();

    expect(outlineOf(trigger)).not.toSatisfy(drawsRing);
  });

  describe.runIf(browserForcesColours)('under forced colours, which drop the glow and the highlight', () => {
    afterEach(() => forceColours(false));

    it('rings the trigger while it has the focus, closed and open', async () => {
      await forceColours(true);
      render('div');
      const trigger = page.getByRole('combobox');
      expect(outlineOf(trigger.element())).not.toSatisfy(drawsRing);

      (trigger.element() as HTMLElement).focus();
      expect(outlineOf(trigger.element())).toSatisfy(drawsRing);

      await userEvent.keyboard('{ArrowDown}');
      await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(outlineOf(trigger.element())).toSatisfy(drawsRing);
    });

    it('rings the trigger while its list is open from a click', async () => {
      await forceColours(true);
      render('div');
      const trigger = page.getByRole('combobox');

      await userEvent.click(trigger);

      await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(outlineOf(trigger.element())).toSatisfy(drawsRing);
    });

    it('rings the active option and no other', async () => {
      await forceColours(true);
      render('div');
      const trigger = page.getByRole('combobox');
      (trigger.element() as HTMLElement).focus();

      await userEvent.keyboard('{ArrowDown}');
      await userEvent.keyboard('{ArrowDown}');

      const options = page.getByRole('option').elements();
      await expect.element(trigger).toHaveAttribute('aria-activedescendant', options[1]!.id);
      expect(options.map((option) => drawsRing(outlineOf(option)))).toEqual([false, true, false]);
    });
  });
});
