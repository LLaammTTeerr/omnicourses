import { conflict, notFound, tooManyRequests, unauthorized } from '../common/api-errors.js';

export const AUTH_ERROR_CODES = {
  unauthorized: 'unauthorized',
  invalidCredentials: 'invalid_credentials',
  emailTaken: 'email_taken',
  sessionExpired: 'session_expired',
  tooManySignInAttempts: 'too_many_sign_in_attempts',
} as const;

export const signInRequired = () => unauthorized(AUTH_ERROR_CODES.unauthorized, 'Unauthorized');

export const invalidCredentials = () => unauthorized(AUTH_ERROR_CODES.invalidCredentials, 'Invalid email or password');

export const emailTaken = () => conflict(AUTH_ERROR_CODES.emailTaken, 'An account with this email already exists');

export const sessionExpired = () => unauthorized(AUTH_ERROR_CODES.sessionExpired, 'Session expired');

export const sessionNotFound = () => notFound('Session not found');

export const tooManySignInAttempts = () => tooManyRequests(AUTH_ERROR_CODES.tooManySignInAttempts, 'Too many sign-in attempts for this account; try again in a minute');
