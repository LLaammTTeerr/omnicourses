import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LANGUAGES, type Lang } from '../locale.js';
import { setup } from '../testing/signed-in.js';
import LangButton from './LangButton.vue';

let wrapper: VueWrapper | undefined;

async function mountButton(short: boolean) {
  const { pinia, router } = await setup('/', { signedIn: false });
  wrapper = mount(LangButton, { props: { short }, global: { plugins: [pinia, router] } });
  await flushPromises();
  return wrapper.get('button');
}

describe('LangButton', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
  });

  it.each([true, false])('is named by the words it shows, so a speech user can say them (short: %s)', async (short) => {
    const button = await mountButton(short);
    expect(button.attributes('aria-label') ?? button.text()).toBe(button.text());
  });

  it('shows the full name of the language it switches to as the tooltip of the short button', async () => {
    const button = await mountButton(true);
    expect(button.attributes('title')).toBe(LANGUAGES[button.attributes('lang') as Lang].name);
  });
});
