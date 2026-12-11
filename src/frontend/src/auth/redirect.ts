import type { LocationQueryValue } from 'vue-router';

export const HOME_SIGNED_IN = '/dashboard';

export function isSameSitePath(path: string): boolean {
  if (!path.startsWith('/')) return false;
  try {
    return new URL(path, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

export function afterSignIn(redirect: LocationQueryValue | LocationQueryValue[] | undefined): string {
  return typeof redirect === 'string' && isSameSitePath(redirect) ? redirect : HOME_SIGNED_IN;
}
