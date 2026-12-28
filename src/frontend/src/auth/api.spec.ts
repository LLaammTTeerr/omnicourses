import { describe, expect, it } from 'vitest';
import contract from '../../../backend/openapi.json';
import { AUTH_ERROR_CODES } from '../../../backend/src/auth/auth-error-codes.js';
import { ACCOUNT_LOCKOUT } from '../../../backend/src/auth/rate-limits.js';
import { MINUTE_MS } from '../../../backend/src/config/time.js';
import { HttpError } from '../api.js';
import { ACCOUNT_LOCK_MINUTES, DISPLAY_NAME_MAX_LENGTH, isAccountLocked, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './api.js';

describe('sign-up limits against the contract', () => {
  it('checks the password length the API checks', () => {
    const password = contract.components.schemas.SignUpDto.properties.password;
    expect([password.minLength, password.maxLength]).toEqual([PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH]);
  });

  it('checks the display name length the API checks', () => {
    expect(contract.components.schemas.SignUpDto.properties.displayName.maxLength).toBe(DISPLAY_NAME_MAX_LENGTH);
  });
});

describe('the account lock against the server', () => {
  it('lasts the minutes the server locks an account for', () => {
    expect(ACCOUNT_LOCK_MINUTES * MINUTE_MS).toBe(ACCOUNT_LOCKOUT.lockMs);
  });

  it('is known by the code the server answers', () => {
    expect(isAccountLocked(new HttpError('/auth/sign-in', 429, 'POST', [], AUTH_ERROR_CODES.tooManySignInAttempts))).toBe(true);
  });
});
