import { mount, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { chooseOption, optionsOf } from '../testing/select.js';
import SelectMenu from './SelectMenu.vue';

const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Bravo', disabled: true },
  { value: 'c', label: 'Charlie' },
];

let wrapper: VueWrapper | undefined;

function render(start: string | null = 'a', attrs: Record<string, unknown> = {}) {
  const value = ref<string | null>(start);
  const changes: string[] = [];
  const Host = defineComponent(() => () =>
    h('label', [
      h('span', 'Pick one'),
      h(SelectMenu, {
        modelValue: value.value,
        options: OPTIONS,
        placeholder: 'Choose',
        'onUpdate:modelValue': (v: string | number) => {
          value.value = String(v);
          changes.push(String(v));
        },
        ...attrs,
      }),
    ]),
  );
  wrapper = mount(Host, { attachTo: document.body });
  return { w: wrapper, value, changes, trigger: () => wrapper!.get('[role="combobox"]') };
}

describe('SelectMenu', () => {
  it('shows the chosen option on a combobox and keeps its list closed', () => {
    const { trigger, w } = render('c', { 'data-test': 'pick', 'aria-invalid': true });
    expect(trigger().text()).toBe('Charlie');
    expect(trigger().attributes('aria-expanded')).toBe('false');
    expect(trigger().attributes('data-test')).toBe('pick');
    expect(trigger().attributes('aria-invalid')).toBe('true');
    expect(w.find('[role="listbox"]').isVisible()).toBe(false);
  });

  it('shows the placeholder when nothing is chosen', () => {
    const { trigger } = render(null);
    expect(trigger().text()).toBe('Choose');
  });

  it('opens on click, marks the chosen option, and picks another with a click', async () => {
    const { trigger, w, changes } = render('a');
    await trigger().trigger('click');
    expect(trigger().attributes('aria-expanded')).toBe('true');
    const options = w.findAll('[role="option"]');
    expect(options.map((o) => [o.text(), o.attributes('aria-selected')])).toEqual([
      ['Alpha', 'true'],
      ['Bravo', 'false'],
      ['Charlie', 'false'],
    ]);
    await options[2]!.trigger('click');
    expect(changes).toEqual(['c']);
    expect(trigger().attributes('aria-expanded')).toBe('false');
    expect(trigger().text()).toBe('Charlie');
  });

  it('ignores a disabled option', async () => {
    const { trigger, w, changes } = render('a');
    await trigger().trigger('click');
    await w.findAll('[role="option"]')[1]!.trigger('click');
    expect(changes).toEqual([]);
    expect(trigger().attributes('aria-expanded')).toBe('true');
  });

  it('works from the keyboard: arrows skip disabled options, Enter picks, Escape closes', async () => {
    const { trigger, changes } = render('a');
    await trigger().trigger('keydown', { key: 'ArrowDown' });
    expect(trigger().attributes('aria-expanded')).toBe('true');
    const active = () => document.getElementById(trigger().attributes('aria-activedescendant')!)?.textContent;
    expect(active()).toBe('Alpha');
    await trigger().trigger('keydown', { key: 'ArrowDown' });
    expect(active()).toBe('Charlie');
    await trigger().trigger('keydown', { key: 'Enter' });
    expect(changes).toEqual(['c']);
    await trigger().trigger('keydown', { key: 'ArrowDown' });
    await trigger().trigger('keydown', { key: 'Escape' });
    expect(trigger().attributes('aria-expanded')).toBe('false');
    expect(changes).toEqual(['c']);
  });

  it('jumps to an option by its first letter', async () => {
    const { trigger, changes } = render('a');
    await trigger().trigger('keydown', { key: 'ArrowDown' });
    await trigger().trigger('keydown', { key: 'c' });
    await trigger().trigger('keydown', { key: ' ' });
    expect(changes).toEqual(['c']);
  });

  it('closes when the pointer goes down outside it', async () => {
    const { trigger } = render('a');
    await trigger().trigger('click');
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await wrapper!.vm.$nextTick();
    expect(trigger().attributes('aria-expanded')).toBe('false');
  });

  it('is driven by the testing helpers the other screens use', async () => {
    const { w, changes } = render('a', { 'data-test': 'pick' });
    expect(optionsOf(w.get('[data-test="pick"]'))).toEqual(['Alpha', 'Bravo', 'Charlie']);
    await chooseOption(w.get('[data-test="pick"]'), 'Charlie');
    expect(changes).toEqual(['c']);
  });

  it('forwards id, ariaDescribedby and disabled onto the combobox button', async () => {
    const { trigger } = render('a', { id: 'goal-term', ariaDescribedby: 'goal-hint goal-err', disabled: true });
    expect(trigger().attributes('id')).toBe('goal-term');
    expect(trigger().attributes('aria-describedby')).toBe('goal-hint goal-err');
    expect(trigger().attributes('disabled')).toBeDefined();
    await trigger().trigger('click');
    await trigger().trigger('keydown', { key: 'ArrowDown' });
    expect(trigger().attributes('aria-expanded')).toBe('false');
  });

  it('clamps the menu position inside the viewport so right-aligned menus do not clip', async () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(360);
    const { trigger, w } = render('a');
    vi.spyOn(w.get('.ui-select').element, 'getBoundingClientRect').mockReturnValue({
      x: 300,
      y: 40,
      top: 40,
      bottom: 80,
      left: 300,
      right: 350,
      width: 50,
      height: 40,
      toJSON: () => ({}),
    });
    await trigger().trigger('click');
    expect((w.get('[role="listbox"]').element as HTMLElement).style.left).toBe('172px');
  });

  it('stands in for a native select: a label by id, an empty value, a placeholder and numbers', async () => {
    const w = mount(
      defineComponent(() => {
        const kind = ref('');
        const term = ref(1);
        const terms = [1, 2, 3].map((value) => ({ value, label: `Học kỳ ${value}` }));
        return () => [
          h('label', { for: 'zz-kind' }, 'Loại'),
          h(SelectMenu<string>, { id: 'zz-kind', modelValue: kind.value, options: OPTIONS, placeholder: 'Chọn loại', 'aria-invalid': 'true', 'onUpdate:modelValue': (value: string) => (kind.value = value) }),
          h(SelectMenu<number>, { modelValue: term.value, options: terms, 'aria-label': 'Học kỳ', 'onUpdate:modelValue': (value: number) => (term.value = value) }),
          h(SelectMenu<string>, { modelValue: '', options: [{ value: '', label: 'Mọi học kỳ' }, ...OPTIONS], 'aria-label': 'Lọc' }),
        ];
      }),
      { attachTo: document.body },
    );
    const [kind, term, filter] = w.findAll<HTMLButtonElement>('[role="combobox"]');
    expect(kind!.element.labels[0]!.textContent).toBe('Loại');
    expect(kind!.attributes('aria-invalid')).toBe('true');
    expect(kind!.text()).toBe('Chọn loại');
    await chooseOption(kind!, 'Charlie');
    expect(kind!.text()).toBe('Charlie');
    await chooseOption(term!, 'Học kỳ 3');
    expect(term!.text()).toBe('Học kỳ 3');
    expect(filter!.text()).toBe('Mọi học kỳ');
  });

  it('finds a Vietnamese option by its unaccented letters', async () => {
    const w = mount(SelectMenu, { props: { modelValue: 'a', options: [{ value: 'a', label: 'Toán' }, { value: 'b', label: 'Đại cương' }, { value: 'c', label: 'Đồ án' }] } });
    const trigger = w.get('[role="combobox"]');
    for (const key of ['d', 'o']) await trigger.trigger('keydown', { key });
    await trigger.trigger('keydown', { key: 'Enter' });
    expect(w.emitted('update:modelValue')).toEqual([['c']]);
  });
});
