import type {
  AdvisorAnswerDto,
  AdvisorCitationDto,
  AdvisorConsentDto,
  AdvisorGuideLinkDto,
  AdvisorMessageDto,
  AdvisorPlanRefDto,
  AdvisorSegmentDto,
  AiUnavailableDto,
  AskDto,
} from '../api-contract.generated.js';
import { failureKind, HttpError, retryAfterOf, SECOND_MS, type FailureKind } from '../api.js';
import { requestAsUser } from '../auth/store.js';
import { spokenPassage } from './passage.js';

export const SEGMENT_KINDS = ['engine', 'passage', 'guide', 'explanation', 'notice'] as const satisfies readonly SegmentKind[];
export type SegmentKind = AdvisorSegment['kind'];

export const ADVISOR_OUTCOMES = ['answered', 'partial', 'replaced', 'off_topic', 'needs_consent'] as const satisfies readonly AdvisorOutcome[];
export type AdvisorOutcome = AdvisorAnswer['outcome'];

export const MESSAGE_ROLES = ['user', 'assistant'] as const satisfies readonly AdvisorMessageDto['role'][];

export type AdvisorCitation = AdvisorCitationDto;
export type AdvisorGuideLink = AdvisorGuideLinkDto;
export type AdvisorPlanRef = AdvisorPlanRefDto;
export type AdvisorSegment = AdvisorSegmentDto;
export type AdvisorAnswer = AdvisorAnswerDto;
export type AdvisorMessage = AdvisorMessageDto;
export type AskBody = AskDto;
export type AdvisorConsent = AdvisorConsentDto;

export const AI_UNAVAILABLE_REASONS = ['daily_limit'] as const satisfies readonly AiUnavailableReason[];
export type AiUnavailableReason = NonNullable<AiUnavailable['reason']>;
export type AiUnavailable = AiUnavailableDto;

export const ADVISOR_LIMITS = {
  messages: 20,
  questionLength: 2000,
  answerLength: 4000,
  totalLength: 24_000,
} as const;

export const ANSWER_TIMEOUT_MS = 180_000;

const ASK_LIMIT_WINDOW_MS = 15 * SECOND_MS;
const AI_UNAVAILABLE_STATUS = 503;
const DAILY_LIMIT = 'daily_limit' satisfies AiUnavailableReason;
const RATE_LIMITED = 'rate_limited' satisfies FailureKind;

export type AskFailure = typeof DAILY_LIMIT | typeof RATE_LIMITED | 'unavailable' | 'failed';

export function askFailure(error: unknown): AskFailure {
  if (failureKind(error) === RATE_LIMITED) return RATE_LIMITED;
  if (!(error instanceof HttpError) || error.status !== AI_UNAVAILABLE_STATUS) return 'failed';
  return error.body?.reason === DAILY_LIMIT ? DAILY_LIMIT : 'unavailable';
}

export function secondsToWait(error: unknown): number {
  const waitMs = retryAfterOf(error) ?? ASK_LIMIT_WINDOW_MS;
  return Math.ceil(Math.max(waitMs, SECOND_MS) / SECOND_MS);
}

export const knownSegments = (answer: AdvisorAnswer): AdvisorSegment[] => answer.segments.filter((s) => SEGMENT_KINDS.includes(s.kind));

export const answerText = (answer: AdvisorAnswer): string => knownSegments(answer).map((s) => s.text).join('\n\n');

export const spokenText = (answer: AdvisorAnswer, planNumber: (n: number) => string): string =>
  knownSegments(answer)
    .map((s) => {
      const text = s.kind === 'passage' ? spokenPassage(s.text) : s.text;
      return s.plans?.length ? `${s.plans.map((p) => planNumber(p.number)).join(', ')}: ${text}` : text;
    })
    .join('\n\n');

export const refersToPlans = (answer: AdvisorAnswer): boolean => answer.segments.some((s) => (s.plans?.length ?? 0) > 0);

export const shownBadge = (answer: AdvisorAnswer): string | null => (knownSegments(answer).some((s) => s.kind === 'explanation') ? answer.badge : null);

export interface AnsweredTurn {
  question: string;
  answer: AdvisorAnswer;
}

const asTheServerCounts = (text: string) => text.normalize('NFKC');
const cutBetweenCharacters = (text: string, length: number) => text.slice(0, length).replace(/[\uD800-\uDBFF]$/u, '');
export const countedLength = (text: string): number => asTheServerCounts(text).length;
const size = (messages: readonly AdvisorMessage[]) => messages.reduce((sum, m) => sum + countedLength(m.content), 0);

export function conversation(earlier: readonly AnsweredTurn[], question: string): AdvisorMessage[] {
  const pairs = earlier.map((turn): AdvisorMessage[] => [
    { role: 'user', content: turn.question },
    { role: 'assistant', content: cutBetweenCharacters(asTheServerCounts(answerText(turn.answer)), ADVISOR_LIMITS.answerLength) },
  ]);
  const last: AdvisorMessage = { role: 'user', content: question };
  while (pairs.length && (pairs.length * 2 + 1 > ADVISOR_LIMITS.messages || size([...pairs.flat(), last]) > ADVISOR_LIMITS.totalLength)) pairs.shift();
  return [...pairs.flat(), last];
}

export const ask = (body: AskBody, signal: AbortSignal): Promise<AdvisorAnswer> =>
  requestAsUser<AdvisorAnswer>('POST', '/advisor/ask', { body, signal, timeout: ANSWER_TIMEOUT_MS });

export const fetchConsent = (): Promise<AdvisorConsent> => requestAsUser<AdvisorConsent>('GET', '/advisor/consent');
export const grantConsent = (): Promise<AdvisorConsent> => requestAsUser<AdvisorConsent>('PUT', '/advisor/consent');
export const withdrawConsent = (): Promise<AdvisorConsent> => requestAsUser<AdvisorConsent>('DELETE', '/advisor/consent');
