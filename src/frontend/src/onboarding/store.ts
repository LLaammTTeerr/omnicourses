import { defineStore } from 'pinia';
import { computed } from 'vue';
import { useAccountCache, useAuth } from '../auth/store.js';
import { fetchOnboarding, saveOnboarding, type Onboarding } from './api.js';

export const useOnboarding = defineStore('onboarding', () => {
  const auth = useAuth();
  const cache = useAccountCache(fetchOnboarding, { read: (carried) => carried.onboarding, write: (onboarding) => ({ onboarding }) });
  const answers = cache.value;
  const finished = computed(() => answers.value?.finished ?? false);

  const load = (options?: { fresh?: boolean; confirmed?: boolean }): Promise<Onboarding> => cache.load(options);

  async function save(next: Onboarding): Promise<Onboarding> {
    const userId = auth.user?.id;
    const endedBefore = auth.sessionsEnded;
    const saved = await saveOnboarding(next);
    if (userId && endedBefore === auth.sessionsEnded) cache.replace(userId, saved);
    return saved;
  }

  return { seed: cache.seed, answers, finished, load, save };
});
