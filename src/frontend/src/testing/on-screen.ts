import { vi } from 'vitest';
import { SCREEN_STUCK_AFTER_MS } from './time-limits.js';

export const onScreen = <T>(check: () => T | Promise<T>): Promise<T> => vi.waitFor(check, { timeout: SCREEN_STUCK_AFTER_MS });
