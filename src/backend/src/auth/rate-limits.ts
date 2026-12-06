import { MINUTE_MS } from '../config/time.js';

const THROTTLER = 'default';

export const THROTTLERS = [{ name: THROTTLER, ttl: MINUTE_MS, limit: 120 }];

export const PASSWORD_ATTEMPTS = { ttl: MINUTE_MS, limit: 10 };

export const PASSWORD_LIMIT = { [THROTTLER]: PASSWORD_ATTEMPTS };

export const ACCOUNT_LOCKOUT = { failedAttempts: 10, windowMs: 15 * MINUTE_MS, lockMs: 15 * MINUTE_MS };
