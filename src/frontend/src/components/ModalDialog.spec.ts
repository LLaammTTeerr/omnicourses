import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { useLocale } from '../locale.js';
import { SHELL_MESSAGES } from '../shell/messages.js';
import ModalDialog from './ModalDialog.vue';

const status = (props: Record<string, unknown>) => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const w = mount(ModalDialog, { props: { open: true, labelledby: 'zz-title', ...props }, global: { plugins: [pinia] } });
  return w.find('[role="status"]');
};

describe('ModalDialog busy text', () => {
  it('says the shell working text while busy, in the screen language', () => {
    expect(status({ busy: true }).text()).toBe(SHELL_MESSAGES.vi.working);
    useLocale().set('en');
    expect(status({ busy: true }).text()).toBe(SHELL_MESSAGES.en.working);
  });

  it('keeps an empty status line in the page while idle, so its place is there before the text is', () => {
    const line = status({ busy: false });
    expect(line.exists()).toBe(true);
    expect(line.text()).toBe('');
  });

  it('says the text it is given instead of the default', () => {
    expect(status({ busy: true, busyText: 'zz-custom' }).text()).toBe('zz-custom');
  });

  it('has no status line for a dialog that is never busy', () => {
    expect(status({}).exists()).toBe(false);
  });
});

describe('ModalDialog head', () => {
  const head = (props: Record<string, unknown>) => {
    const pinia = createPinia();
    setActivePinia(pinia);
    return mount(ModalDialog, { props: { open: true, labelledby: 'zz-title', ...props }, slots: { subtitle: 'zz-subtitle' }, global: { plugins: [pinia] } });
  };

  it('names the dialog by its title and closes from the one close button', async () => {
    const w = head({ title: 'zz-name' });
    expect(w.get('h2#zz-title').text()).toBe('zz-name');
    expect(w.get('.dialog-subtitle').text()).toBe('zz-subtitle');
    await w.get(`button[aria-label="${SHELL_MESSAGES.vi.close}"]`).trigger('click');
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('cannot be closed from the button while busy', () => {
    expect(head({ title: 'zz-name', busy: true }).get('.dialog-close').attributes('aria-disabled')).toBe('true');
  });

  it('has no close button on an alert, which must be answered, and no head without a title', () => {
    expect(head({ title: 'zz-name', role: 'alertdialog' }).find('.dialog-close').exists()).toBe(false);
    expect(head({}).find('.dialog-head').exists()).toBe(false);
  });
});
