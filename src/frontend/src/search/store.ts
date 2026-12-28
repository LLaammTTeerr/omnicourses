import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { useAuth } from '../auth/store.js';

export const useSearch = defineStore('search', () => {
  const auth = useAuth();
  const open = ref(false);

  function show(): void {
    open.value = auth.signedIn;
  }

  function hide(): void {
    open.value = false;
  }

  watch(() => auth.user?.id, hide, { flush: 'sync' });

  return { open, show, hide };
});
