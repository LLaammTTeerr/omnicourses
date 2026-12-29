import { request } from '../api.js';
import type { ConfirmEmailDto } from '../api-contract.generated.js';
import { requestAsUser } from './store.js';

export const sendVerificationEmail = () => requestAsUser<void>('POST', '/auth/email-verification');
export const confirmEmail = (body: ConfirmEmailDto) => request<void>('POST', '/auth/email-verification/confirm', { body });
