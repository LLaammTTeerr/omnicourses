import type { ComponentScoreDto, SaveComponentScoresDto, SavedComponentScoreDto, SavedComponentScoresDto, SaveTranscriptDto, TranscriptDto, TranscriptRowDto } from '../api-contract.generated.js';
import { HttpError, segment } from '../api.js';
import { requestAsUser } from '../auth/store.js';

import type { Term } from '../terms.js';

export { TERM_NUMBERS, type Term } from '../terms.js';

export type Transcript = TranscriptDto;
export type TranscriptRow = TranscriptRowDto;
export type TranscriptResult = TranscriptRow['result'];
export const TRANSCRIPT_RESULTS = ['graded', 'in_progress', 'exempt', 'pass', 'fail'] as const satisfies readonly TranscriptResult[];

export const fetchTranscript = () => requestAsUser<Transcript>('GET', '/users/me/transcript');

export const saveTranscript = (rows: TranscriptRow[], expectedUpdatedAt: Transcript['updatedAt']) =>
  requestAsUser<Transcript>('PUT', '/users/me/transcript', { body: { rows, expectedUpdatedAt } satisfies SaveTranscriptDto });

const TRANSCRIPT_CHANGED = 'transcript_changed';

export const isTranscriptChanged = (error: unknown): boolean => error instanceof HttpError && error.code === TRANSCRIPT_CHANGED;

export type ScoreComponent = ComponentScoreDto;
export type SavedScoreComponent = SavedComponentScoreDto;

export const fetchScoreComponents = () => requestAsUser<SavedComponentScoresDto>('GET', '/transcript/components');

export const saveScoreComponents = (courseCode: string, { year, number }: Term, components: ScoreComponent[]) =>
  requestAsUser<SavedComponentScoresDto>('PUT', `/transcript/components/${segment(courseCode)}/${year}/${number}`, { body: { components } satisfies SaveComponentScoresDto });
