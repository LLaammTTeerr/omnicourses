import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { onTestFinished } from 'vitest';
import { createMemoryHistory, type Router } from 'vue-router';
import { user } from '../auth/testing/fixtures.js';
import { SESSION_ACCOUNT_KEY, SESSION_STORAGE_KEY, useAuth } from '../auth/store.js';
import type { Onboarding } from '../onboarding/api.js';
import { useOnboarding } from '../onboarding/store.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { createAppRouter } from '../router.js';

interface Options {
  signedIn?: boolean;
  onboarded?: Onboarding | null;
  reloaded?: boolean;
}

export function signedInPinia(): Pinia {
  const pinia = createPinia();
  setActivePinia(pinia);
  const auth = useAuth();
  auth.token = 'zz-token';
  auth.user = user();
  return pinia;
}

export async function reloadedPinia(savedAnswers: Onboarding = onboarding()): Promise<Pinia> {
  sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-token');
  sessionStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ user: user(), onboarding: savedAnswers }));
  const pinia = createPinia();
  setActivePinia(pinia);
  const auth = useAuth();
  onTestFinished(() => auth.clear());
  await auth.start();
  return pinia;
}

async function piniaFor({ signedIn = true, onboarded = onboarding(), reloaded = false }: Options): Promise<Pinia> {
  if (reloaded && onboarded) return reloadedPinia(onboarded);
  const pinia = signedIn ? signedInPinia() : createPinia();
  if (!signedIn) setActivePinia(pinia);
  if (onboarded) useOnboarding().seed(user().id, onboarded);
  return pinia;
}

export async function setup(path: string, options: Options = {}): Promise<{ pinia: Pinia; router: Router }> {
  const pinia = await piniaFor(options);
  const router = createAppRouter(createMemoryHistory());
  await router.push(path);
  await router.isReady();
  return { pinia, router };
}
