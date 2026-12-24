import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import AdminTextField from './AdminTextField.vue';
import type { ProblemView } from './problem.js';

const refused: ProblemView<'name'> = { code: 'validation_failed', tone: 'bad', text: '', items: [], serverText: false, fields: { name: ['Tên không được để trống'] }, english: [], reload: false };
const render = (extra: { problem?: ProblemView<'name'>; hint?: string; hintId?: string } = {}) =>
  mount(AdminTextField, { props: { prefix: 'zz', field: 'name', label: 'Tên', modelValue: 'cũ', problem: null, ...extra }, attrs: { class: 'mono', type: 'url', 'data-test': 'zz-box' } });

describe('AdminTextField: one text box with its label, hint and errors', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('names the box by its label and passes the other attributes to the box', async () => {
    const w = render();
    const box = w.get('input');
    expect(w.get('label').attributes('for')).toBe(box.attributes('id'));
    expect(box.classes()).toEqual(['input', 'mono']);
    expect(box.attributes()).toMatchObject({ id: 'zz-name', type: 'url', 'data-test': 'zz-box' });
    expect(box.attributes('aria-describedby')).toBeUndefined();
    await box.setValue('https://zz.test/');
    expect(w.emitted('update:modelValue')).toEqual([['https://zz.test/']]);
  });

  it('describes the box by its hint, then by its errors', () => {
    const w = render({ hint: 'Gợi ý', problem: refused });
    const box = w.get('input');
    expect(box.attributes('aria-invalid')).toBe('true');
    const described = box.attributes('aria-describedby')!.split(' ').map((id) => w.get(`#${id}`).text());
    expect(described).toEqual(['Gợi ý', 'Tên không được để trống']);
  });

  it('takes a hint that several boxes share by its id', () => {
    expect(render({ hintId: 'zz-shared-hint' }).get('input').attributes('aria-describedby')).toBe('zz-shared-hint');
  });
});
