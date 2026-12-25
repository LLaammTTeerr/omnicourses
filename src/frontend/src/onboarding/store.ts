import { defineStore } from 'pinia';
import { computed } from 'vue';
import { useAccountCache, useAuth } from '../auth/store.js';
import { fetchOnboarding, saveOnboarding, type Onboarding } from './api.js';

export const useOnboarding = defineStore('onboarding', () => {
  const auth = useAuth();
  const cache = useAccountCache(fetchOnboarding);
  const answers = cache.value;
  const finished = computed(() => answers.value?.finished ?? false);

  const load = (options?: { fresh?: boolean }): Promise<Onboarding> => cache.load(options);

  async function save(next: Onboarding): Promise<Onboarding> {
    const userId = auth.user?.id;
    const token = auth.token;
    const saved = await saveOnboarding(next);
    if (userId && token === auth.token) cache.replace(userId, saved);
    return saved;
  }

  return { seed: cache.seed, answers, finished, load, save };
});
