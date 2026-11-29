import { forbidden } from '../common/api-errors.js';

export const ACCOUNT_ERROR_CODES = {
  wrongPassword: 'wrong_password',
} as const;

export const wrongPassword = () => forbidden(ACCOUNT_ERROR_CODES.wrongPassword, 'Wrong password');
