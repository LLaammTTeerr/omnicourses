import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { createApp, h, ref, type App } from 'vue';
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
});
