import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import FileDrop from './FileDrop.vue';

const CSV = new File(['zz,1'], 'zz.csv', { type: 'text/csv' });
const PDF = new File(['zz'], 'zz.pdf', { type: 'application/pdf' });

function render() {
  const pinia = createPinia();
  setActivePinia(pinia);
  const w = mount(FileDrop, {
    attachTo: document.body,
    props: { label: 'zz-label', accept: '.csv', id: 'zz-file', modelValue: null as File | null, 'onUpdate:modelValue': (file: File | null) => w.setProps({ modelValue: file }) },
    attrs: { 'data-test': 'zz-input' },
    global: { plugins: [pinia] },
  });
  const choose = async (file: File) => {
    const input = w.get('input');
    Object.defineProperty(input.element, 'files', { configurable: true, value: [file] });
    await input.trigger('change');
  };
  return { w, choose };
}

describe('FileDrop', () => {
  it('names the native input with its one label', () => {
    const { w } = render();
    expect(w.get('label').attributes('for')).toBe('zz-file');
    expect(w.get('input').attributes()).toMatchObject({ id: 'zz-file', accept: '.csv', 'data-test': 'zz-input' });
    expect(w.find('.file-remove').exists()).toBe(false);
  });

  it('shows the name and size of the chosen file in a status region, and removes it', async () => {
    const { w, choose } = render();
    await choose(CSV);
    expect(w.emitted('update:modelValue')).toEqual([[CSV]]);
    expect(w.get('[role="status"]').text()).toMatch(/^zz\.csv\s*0 KB$/);
    await w.get('.file-remove').trigger('click');
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([null]);
    expect(document.activeElement).toBe(w.get('input').element);
  });

  it('turns away a dropped file of another kind and keeps the one it had', async () => {
    const { w, choose } = render();
    await choose(CSV);
    await choose(PDF);
    expect(w.emitted('reject')).toEqual([[PDF]]);
    expect(w.emitted('update:modelValue')).toEqual([[CSV]]);
  });

  it('shows that a file is over the area', async () => {
    const { w } = render();
    await w.get('input').trigger('dragenter');
    expect(w.classes()).toContain('over');
    await w.get('input').trigger('dragleave');
    expect(w.classes()).not.toContain('over');
  });
});
