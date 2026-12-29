import { DAY_MS, MINUTE_MS, SECOND_MS } from '../config/time.js';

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

export const EMAIL_LINK_LIMIT = { cooldownMs: MINUTE_MS, windowMs: DAY_MS, perWindow: 5 };

export const ADVISOR_ASK_WINDOW_SECONDS = 15;

export const ADVISOR_ASK_LIMIT = { ttl: ADVISOR_ASK_WINDOW_SECONDS * SECOND_MS, limit: 5 };

export const ADVISOR_ASK_THROTTLE = { [REQUESTER_THROTTLER]: ADVISOR_ASK_LIMIT };
