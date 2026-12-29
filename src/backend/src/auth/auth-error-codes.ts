export const AUTH_ERROR_CODES = {
  unauthorized: 'unauthorized',
  invalidCredentials: 'invalid_credentials',
  emailTaken: 'email_taken',
  emailAlreadyVerified: 'email_already_verified',
  emailLinkInvalid: 'email_link_invalid',
  tooManyEmails: 'too_many_emails',
  tooManySignInAttempts: 'too_many_sign_in_attempts',
} as const;
