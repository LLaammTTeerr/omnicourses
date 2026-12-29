import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { describe, expect, it } from 'vitest';
import { useLocale } from '../locale.js';
import DateField from './DateField.vue';

function render(modelValue = '2026-09-07', props: Record<string, unknown> = {}) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const w = mount(DateField, {
    attachTo: document.body,
    props: { modelValue, 'onUpdate:modelValue': (day: string) => w.setProps({ modelValue: day }), ...props } as never,
    global: { plugins: [pinia] },
  });
  const input = w.get<HTMLInputElement>('input');
  return { w, input, shown: () => input.element.value, said: () => w.emitted('update:modelValue')?.map(([day]) => day) ?? [] };
}

describe('DateField', () => {
  it('shows the day in the language of the reader', async () => {
    const { shown } = render();
    expect(shown()).toBe('07/09/2026');
    useLocale().set('en');
    await nextTick();
    expect(shown()).toBe('7 Sep 2026');
  });

  it('takes a typed day and tidies it when the reader leaves the field', async () => {
    const { input, shown, said } = render('');
    await input.setValue('1/10/2026');
    expect(said()).toEqual(['2026-10-01']);
    expect(shown()).toBe('1/10/2026');
    await input.trigger('blur');
    expect(shown()).toBe('01/10/2026');
  });

  it('does not keep the old day behind text that is not a day, and marks the field', async () => {
    const { input, shown, said } = render();
    await input.setValue('31/02/2026');
    expect(input.attributes('aria-invalid')).toBeUndefined();
    await input.trigger('blur');
    expect(said()).toEqual(['']);
    expect(shown()).toBe('31/02/2026');
    expect(input.attributes('aria-invalid')).toBe('true');
    await input.setValue('28/02/2026');
    expect(said()).toEqual(['', '2026-02-28']);
    expect(input.attributes('aria-invalid')).toBeUndefined();
  });

  it('refuses a typed day outside its limits', async () => {
    const { input, said } = render('', { min: '2026-09-01', max: '2026-09-30' });
    await input.setValue('01/10/2026');
    await input.trigger('blur');
    expect(said()).toEqual([]);
    expect(input.attributes('aria-invalid')).toBe('true');
  });

  it('can be cleared', async () => {
    const { input, said } = render();
    await input.setValue('');
    expect(said()).toEqual(['']);
    expect(input.attributes('aria-invalid')).toBeUndefined();
  });

  it('keeps an invalid mark and other attributes given by the form', () => {
    const { input } = render('', { 'aria-invalid': 'true', 'aria-describedby': 'zz-error', 'data-test': 'zz-day', id: 'zz-id' });
    expect(input.attributes()).toMatchObject({ id: 'zz-id', 'aria-invalid': 'true', 'aria-describedby': 'zz-error', 'data-test': 'zz-day' });
  });

  it('picks a day from the calendar and gives the focus back', async () => {
    const { w, shown, said } = render();
    await w.get('.date-open').trigger('click');
    expect(w.get('.date-month').text()).toBe('Tháng 9 năm 2026');
    expect(w.get('[aria-selected="true"]').text()).toBe('7');
    await w.get('[data-day="2026-09-28"]').trigger('click');
    expect(said()).toEqual(['2026-09-28']);
    expect(shown()).toBe('28/09/2026');
    expect(w.find('.date-pop').exists()).toBe(false);
    expect(document.activeElement).toBe(w.get('.date-open').element);
  });

  it('stops the months and the days at the limits', async () => {
    const { w } = render('2026-09-07', { min: '2026-09-05', max: '2026-10-03' });
    await w.get('.date-open').trigger('click');
    const [previous, next] = w.findAll('.date-head button');
    expect(previous!.attributes('disabled')).toBeDefined();
    expect(w.get('[data-day="2026-09-04"]').attributes('disabled')).toBeDefined();
    await next!.trigger('click');
    expect(w.get('.date-month').text()).toBe('Tháng 10 năm 2026');
    expect(w.findAll('.date-head button')[1]!.attributes('disabled')).toBeDefined();
    expect(w.get('[tabindex="0"]').attributes('data-day')).toBe('2026-10-03');
  });

  it('does not open when it is disabled', async () => {
    const { w, input } = render('', { disabled: true });
    await input.trigger('keydown', { key: 'ArrowDown' });
    expect(w.find('.date-pop').exists()).toBe(false);
  });
});
