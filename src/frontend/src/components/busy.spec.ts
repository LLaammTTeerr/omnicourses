import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, withDirectives } from 'vue';
import { vBusy } from './busy.js';

function drawn(busy: boolean) {
  const pressed = vi.fn();
  const sent = vi.fn((event: Event) => event.preventDefault());
  const Form = defineComponent({
    props: { busy: { type: Boolean, required: true } },
    setup: (props) => () => h('form', { onSubmit: sent }, [withDirectives(h('button', { type: 'submit', onClick: pressed }, 'Save'), [[vBusy, props.busy]])]),
  });
  const w = mount(Form, { props: { busy }, attachTo: document.body });
  return { w, button: w.get('button'), pressed, sent };
}

describe('v-busy (#623)', () => {
  it('ignores a press while busy, and neither calls the handler nor sends the form', () => {
    const { button, pressed, sent } = drawn(true);
    button.element.click();
    expect(pressed).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
    expect(button.attributes('aria-disabled')).toBe('true');
  });

  it('keeps focus on the pressed button while it is busy and after', async () => {
    const { w, button, pressed } = drawn(false);
    button.element.focus();
    await w.setProps({ busy: true });
    expect(document.activeElement).toBe(button.element);
    expect(button.attributes('disabled')).toBeUndefined();
    await w.setProps({ busy: false });
    expect(document.activeElement).toBe(button.element);
    expect(button.attributes('aria-disabled')).toBeUndefined();
    button.element.click();
    expect(pressed).toHaveBeenCalledOnce();
  });
});
