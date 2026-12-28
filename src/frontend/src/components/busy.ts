import type { Directive } from 'vue';

const busyButtons = new WeakSet<HTMLElement>();

function ignoreWhileBusy(event: Event): void {
  if (!busyButtons.has(event.currentTarget as HTMLElement)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

function show(button: HTMLElement, busy: boolean): void {
  if (busy) busyButtons.add(button);
  else busyButtons.delete(button);
  if (busy) button.setAttribute('aria-disabled', 'true');
  else button.removeAttribute('aria-disabled');
}

export const vBusy: Directive<HTMLElement, boolean | undefined> = {
  created(button, { value }) {
    button.addEventListener('click', ignoreWhileBusy);
    show(button, value === true);
  },
  updated: (button, { value }) => show(button, value === true),
};
