import { describe, expect, it } from 'vitest';
import contract from '../../../backend/openapi.json';
import { DISPLAY_NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './api.js';

describe('sign-up limits against the contract', () => {
  it('checks the password length the API checks', () => {
    const password = contract.components.schemas.SignUpDto.properties.password;
    expect([password.minLength, password.maxLength]).toEqual([PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH]);
  });

  it('checks the display name length the API checks', () => {
    expect(contract.components.schemas.SignUpDto.properties.displayName.maxLength).toBe(DISPLAY_NAME_MAX_LENGTH);
  });
});
