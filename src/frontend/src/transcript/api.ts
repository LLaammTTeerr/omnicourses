import type { DegreeAuditDto, SaveTranscriptDto, TranscriptDto, TranscriptRowDto } from '../api-contract.generated.js';
import { HttpError } from '../api.js';
import { requestAsUser } from '../auth/store.js';

export { TERM_NUMBERS, type Term } from '../terms.js';

export type Transcript = TranscriptDto;
export type TranscriptRow = TranscriptRowDto;
export type TranscriptResult = TranscriptRow['result'];
export const TRANSCRIPT_RESULTS = ['graded', 'in_progress', 'exempt', 'pass', 'fail'] as const satisfies readonly TranscriptResult[];

export const fetchTranscript = () => requestAsUser<Transcript>('GET', '/users/me/transcript');

export const saveTranscript = (rows: TranscriptRow[], expectedUpdatedAt: Transcript['updatedAt']) =>
  requestAsUser<Transcript>('PUT', '/users/me/transcript', { body: { rows, expectedUpdatedAt } satisfies SaveTranscriptDto });

export const fetchRecordedTerms = async (): Promise<DegreeAuditDto['terms']> => (await requestAsUser<DegreeAuditDto>('GET', '/users/me/audit')).terms;

const TRANSCRIPT_CHANGED = 'transcript_changed';

export const isTranscriptChanged = (error: unknown): boolean => error instanceof HttpError && error.code === TRANSCRIPT_CHANGED;
