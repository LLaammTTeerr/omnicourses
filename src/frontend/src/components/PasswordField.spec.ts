import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import PasswordField from './PasswordField.vue';

function render(attrs: Record<string, unknown> = {}) {
  const pinia = createPinia();
  setActivePinia(pinia);
  return mount(PasswordField, {
    props: { label: 'zz-label', autocomplete: 'new-password', id: 'zz-password', modelValue: '' },
    attrs,
    slots: { default: '<p class="field-msg">zz-message</p>' },
    global: { plugins: [pinia] },
  });
}

describe('PasswordField', () => {
  it('hides the password until the reader asks to see it', async () => {
    const w = render();
    const toggle = w.get('button');
    expect([w.get('input').attributes('type'), toggle.attributes('aria-pressed')]).toEqual(['password', 'false']);
    await toggle.trigger('click');
    expect([w.get('input').attributes('type'), toggle.attributes('aria-pressed')]).toEqual(['text', 'true']);
    await toggle.trigger('click');
    expect(w.get('input').attributes('type')).toBe('password');
  });

  it('joins the label, sets no length limit and passes the rest to the input', async () => {
    const w = render({ 'aria-invalid': 'true', 'aria-describedby': 'zz-error', 'data-test': 'zz-test', required: true, class: 'zz-class' });
    const input = w.get('input');
    expect(w.get('label').attributes('for')).toBe('zz-password');
    expect(input.attributes()).toMatchObject({ id: 'zz-password', autocomplete: 'new-password', 'aria-invalid': 'true', 'aria-describedby': 'zz-error', 'data-test': 'zz-test' });
    expect(input.attributes('maxlength')).toBeUndefined();
    expect(w.classes()).toContain('zz-class');
    await input.setValue('zz-secret');
    expect(w.emitted('update:modelValue')).toEqual([['zz-secret']]);
    expect(w.get('.field-msg').text()).toBe('zz-message');
  });
});
