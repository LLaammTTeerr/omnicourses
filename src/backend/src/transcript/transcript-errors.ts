import { conflict, notFound } from '../common/api-errors.js';

export const TRANSCRIPT_ERROR_CODES = {
  transcriptChanged: 'transcript_changed',
} as const;

export const transcriptChanged = () => conflict(TRANSCRIPT_ERROR_CODES.transcriptChanged, 'The transcript changed since this copy of it was loaded; load it again before saving');

export const courseAttemptNotFound = () => notFound('The saved transcript has no row for this course in this term');
