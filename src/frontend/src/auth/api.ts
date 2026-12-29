import type { AuthResultDto, SessionDto, SignInDto, SignUpDto, UserDto } from '../api-contract.generated.js';
import { HttpError, request } from '../api.js';

export type User = UserDto;
export type AuthResult = AuthResultDto;
export type SignUpBody = SignUpDto & { acceptedTerms: true };
export type SignInBody = SignInDto;
export type Session = SessionDto;

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const DISPLAY_NAME_MAX_LENGTH = 100;
export const ACCOUNT_LOCK_MINUTES = 15;
export const DELETION_GRACE_DAYS = 30;

const ACCOUNT_LOCKED_CODE = 'too_many_sign_in_attempts';

export const isAccountLocked = (error: unknown): boolean => error instanceof HttpError && error.code === ACCOUNT_LOCKED_CODE;

const UNAUTHORIZED = 401;

export class SignedOutError extends HttpError {
  constructor() {
    super('', UNAUTHORIZED);
    this.message = 'Not signed in';
  }
}

export const signUp = (body: SignUpBody) => request<AuthResult>('POST', '/auth/sign-up', { body });
export const signIn = (body: SignInBody) => request<AuthResult>('POST', '/auth/sign-in', { body });
export const refresh = (token: string) => request<AuthResult>('POST', '/auth/refresh', { token });
export const signOut = (token: string) => request<void>('POST', '/auth/sign-out', { token });
