import { nextTick, type Ref } from 'vue';

type FocusTarget = Readonly<Ref<HTMLElement | null | undefined>>;

export async function focusOnceRendered(target: FocusTarget): Promise<void> {
  await nextTick();
  target.value?.focus();
}

export function runThenFocus(action: () => unknown, target: FocusTarget): () => void {
  return () => {
    void action();
    void focusOnceRendered(target);
  };
}
