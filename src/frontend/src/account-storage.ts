import { writeStored } from './browser-storage.js';

export const ACCOUNT_STORAGE_KEYS = {
  lastPlan: 'oc-last-plan',
  planLocks: 'oc-plan-locks',
  verifyEmailDismissed: 'oc-verify-email-dismissed',
} as const;

export function forgetAccountStorage(): void {
  for (const key of Object.values(ACCOUNT_STORAGE_KEYS)) writeStored(key, null);
}
