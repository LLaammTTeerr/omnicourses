import { badRequest, conflict, notFound, serverError, tooManyRequests, unauthorized } from '../common/api-errors.js';
import { DAY_MS, MINUTE_MS } from '../config/time.js';
import { AUTH_ERROR_CODES } from './auth-error-codes.js';
import { ACCOUNT_LOCKOUT, EMAIL_LINK_LIMIT } from './rate-limits.js';

export const signInRequired = () => unauthorized(AUTH_ERROR_CODES.unauthorized, 'Unauthorized');

export const invalidCredentials = () => unauthorized(AUTH_ERROR_CODES.invalidCredentials, 'Invalid email or password');

export const emailTaken = () => conflict(AUTH_ERROR_CODES.emailTaken, 'An account with this email already exists');

export const sessionNotFound = () => notFound('Session not found');

const LOCK_MINUTES = ACCOUNT_LOCKOUT.lockMs / MINUTE_MS;

export const PASSWORD_REFUSALS = `\`too_many_requests\`: rate limit exceeded. \`too_many_sign_in_attempts\`: ${ACCOUNT_LOCKOUT.failedAttempts} wrong passwords within ${ACCOUNT_LOCKOUT.windowMs / MINUTE_MS} minutes, from any address, lock the account for ${LOCK_MINUTES} minutes`;

export const tooManySignInAttempts = () => tooManyRequests(AUTH_ERROR_CODES.tooManySignInAttempts, `Too many wrong passwords for this account; it is locked for up to ${LOCK_MINUTES} minutes`);

export const emailAlreadyVerified = () => conflict(AUTH_ERROR_CODES.emailAlreadyVerified, 'This email is already verified');

export const emailLinkInvalid = () => badRequest(AUTH_ERROR_CODES.emailLinkInvalid, 'This link was already used, was replaced by a newer one or has expired');

export const EMAIL_LIMIT_TEXT = `one email every ${EMAIL_LINK_LIMIT.cooldownMs / MINUTE_MS} minute and ${EMAIL_LINK_LIMIT.perWindow} every ${EMAIL_LINK_LIMIT.windowMs / DAY_MS} day for each account`;

export const tooManyEmails = () => tooManyRequests(AUTH_ERROR_CODES.tooManyEmails, `The limit is ${EMAIL_LIMIT_TEXT}`);

const SERVICE_UNAVAILABLE = 503;

export const mailUnavailable = () => serverError(SERVICE_UNAVAILABLE, 'The email could not be sent');
