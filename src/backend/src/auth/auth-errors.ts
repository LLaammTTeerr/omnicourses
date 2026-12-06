import { conflict, notFound, tooManyRequests, unauthorized } from '../common/api-errors.js';
import { MINUTE_MS } from '../config/time.js';
import { ACCOUNT_LOCKOUT } from './rate-limits.js';

export const AUTH_ERROR_CODES = {
  unauthorized: 'unauthorized',
  invalidCredentials: 'invalid_credentials',
  emailTaken: 'email_taken',
  tooManySignInAttempts: 'too_many_sign_in_attempts',
} as const;

export const signInRequired = () => unauthorized(AUTH_ERROR_CODES.unauthorized, 'Unauthorized');

export const invalidCredentials = () => unauthorized(AUTH_ERROR_CODES.invalidCredentials, 'Invalid email or password');

export const emailTaken = () => conflict(AUTH_ERROR_CODES.emailTaken, 'An account with this email already exists');

export const sessionNotFound = () => notFound('Session not found');

const LOCK_MINUTES = ACCOUNT_LOCKOUT.lockMs / MINUTE_MS;

export const PASSWORD_REFUSALS = `\`too_many_requests\`: rate limit exceeded. \`too_many_sign_in_attempts\`: ${ACCOUNT_LOCKOUT.failedAttempts} wrong passwords within ${ACCOUNT_LOCKOUT.windowMs / MINUTE_MS} minutes, from any address, lock the account for ${LOCK_MINUTES} minutes`;

export const tooManySignInAttempts = () => tooManyRequests(AUTH_ERROR_CODES.tooManySignInAttempts, `Too many wrong passwords for this account; it is locked for up to ${LOCK_MINUTES} minutes`);
