import { ACCOUNT_STORAGE_KEYS } from '../account-storage.js';
import { readStored, writeStored } from '../browser-storage.js';

const KEY = ACCOUNT_STORAGE_KEYS.lastPlan;

export const readLastPlan = (): string | null => readStored(KEY);

export function rememberLastPlan(id: string): void {
  writeStored(KEY, id);
}
