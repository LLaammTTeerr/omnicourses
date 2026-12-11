import { MINUTE_MS } from '../config/time.js';

export const ADDRESS_THROTTLER = 'address';
export const REQUESTER_THROTTLER = 'default';

export const STANDARD_RETRY_AFTER = 'Retry-After';

export const ADDRESS_FLOOD_CEILING = { name: ADDRESS_THROTTLER, ttl: MINUTE_MS, limit: 600 };

export const REQUESTER_LIMIT = { name: REQUESTER_THROTTLER, ttl: MINUTE_MS, limit: 120 };

export const THROTTLERS = [ADDRESS_FLOOD_CEILING, REQUESTER_LIMIT];

export const DROP_PREVIEW_LIMIT = { ttl: MINUTE_MS, limit: 30 };

export const DROP_PREVIEW_THROTTLE = { [REQUESTER_THROTTLER]: DROP_PREVIEW_LIMIT };

export const PASSWORD_ATTEMPTS = { ttl: MINUTE_MS, limit: 10 };

export const PASSWORD_LIMIT = { [ADDRESS_THROTTLER]: PASSWORD_ATTEMPTS };

export const ACCOUNT_LOCKOUT = { failedAttempts: 10, windowMs: 15 * MINUTE_MS, lockMs: 15 * MINUTE_MS };
