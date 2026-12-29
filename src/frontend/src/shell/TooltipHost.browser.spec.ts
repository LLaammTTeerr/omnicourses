import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../styles.css';
import TooltipHost from './TooltipHost.vue';

it('keeps a short title on one line beside the right edge of the screen', async () => {
  await page.viewport(1280, 800);
  const button = document.createElement('button');
  button.title = 'Add ZZ320 to Term 1 2026–2027';
  Object.assign(button.style, { position: 'fixed', top: '300px', right: '40px', width: '32px', height: '32px' });
  document.body.append(button);
  const view = mount(TooltipHost, { attachTo: document.body });
  await userEvent.hover(button);
  const tip = view.get<HTMLElement>('[role="tooltip"]').element;
  await expect.poll(() => tip.hidden).toBe(false);
  const words = document.createRange();
  words.selectNodeContents(tip);
  expect(words.getClientRects()).toHaveLength(1);
  view.unmount();
  button.remove();
});
