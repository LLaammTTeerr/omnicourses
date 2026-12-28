import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';

export const TOAST_MS = 6000;

export interface ToastAction {
  label: string;
  run: () => void;
}

export const useToast = defineStore('toast', () => {
  const message = ref('');
  const action = shallowRef<ToastAction | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function dismiss(): void {
    clearTimeout(timer);
    message.value = '';
    action.value = null;
  }

  function hold(): void {
    clearTimeout(timer);
  }

  function letGo(): void {
    clearTimeout(timer);
    if (message.value) timer = setTimeout(dismiss, TOAST_MS);
  }

  function show(text: string, offered: ToastAction | null = null): void {
    message.value = text;
    action.value = offered;
    letGo();
  }

  function act(): void {
    const chosen = action.value;
    dismiss();
    chosen?.run();
  }

  return { message, action, show, dismiss, hold, letGo, act };
});
