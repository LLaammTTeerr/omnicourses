import { mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { defineComponent, h, ref } from 'vue';
import { useFocusOnPress } from './pressed-focus.js';

it('keeps a popup open while a button inside it is pressed, so the press counts', async () => {
  const chosen = vi.fn();
  const Page = defineComponent({
    setup: () => {
      useFocusOnPress();
      const open = ref(false);
      const root = ref<HTMLElement>();
      const closeWhenFocusLeaves = (event: FocusEvent) => {
        if (event.relatedTarget && !root.value!.contains(event.relatedTarget as Node)) open.value = false;
      };
      return () =>
        h('main', { tabindex: -1 }, [
          h('div', { ref: root, onFocusout: closeWhenFocusLeaves }, [
            h('button', { type: 'button', onClick: () => (open.value = true) }, 'Plans'),
            open.value ? h('button', { type: 'button', onClick: chosen }, 'New plan') : null,
          ]),
        ]);
    },
  });
  mount(Page, { attachTo: document.body });
  await page.getByRole('button', { name: 'Plans' }).click();
  await page.getByRole('button', { name: 'New plan' }).click();
  expect(chosen).toHaveBeenCalledOnce();
  await expect.element(page.getByRole('button', { name: 'New plan' })).toHaveFocus();
});
