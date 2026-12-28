import { onScopeDispose, ref, type Ref } from 'vue';

const ONE_PANE = '(max-width: 1099px)';

export function useOnePane(): Ref<boolean> {
  const query = typeof matchMedia === 'function' ? matchMedia(ONE_PANE) : null;
  const onePane = ref(query?.matches ?? false);
  const follow = (event: MediaQueryListEvent): void => {
    onePane.value = event.matches;
  };
  query?.addEventListener?.('change', follow);
  onScopeDispose(() => query?.removeEventListener?.('change', follow));
  return onePane;
}
