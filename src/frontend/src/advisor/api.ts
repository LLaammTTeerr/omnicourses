import { HttpError } from '../api.js';
import { requestAsUser } from '../auth/store.js';
import type { Lang } from '../locale.js';

export const SEGMENT_KINDS = ['engine', 'passage', 'explanation', 'notice'] as const;
export type SegmentKind = (typeof SEGMENT_KINDS)[number];

export const ADVISOR_OUTCOMES = ['answered', 'partial', 'replaced', 'off_topic', 'needs_consent'] as const;
export type AdvisorOutcome = (typeof ADVISOR_OUTCOMES)[number];

export const MESSAGE_ROLES = ['user', 'assistant'] as const;

export interface AdvisorCitation {
  id: string;
  label: string;
  document: string;
  pages: number[];
}

export interface AdvisorSegment {
  kind: SegmentKind;
  text: string;
  citation: AdvisorCitation | null;
}

export interface AdvisorAnswer {
  outcome: AdvisorOutcome;
  segments: AdvisorSegment[];
  badge: string;
  reasons: string[];
  promptVersion: string;
}

export interface AdvisorMessage {
  role: (typeof MESSAGE_ROLES)[number];
  content: string;
}

export interface AskBody {
  language: Lang;
  messages: AdvisorMessage[];
}

export interface AdvisorConsent {
  consented: boolean;
  consentedAt: string | null;
}

export interface AiUnavailable {
  statusCode: number;
  code: string;
  message: string;
  reason?: 'daily_limit';
}

export const ADVISOR_LIMITS = {
  messages: 20,
  questionLength: 2000,
  answerLength: 4000,
  totalLength: 24_000,
} as const;

export const ANSWER_TIMEOUT_MS = 180_000;

const AI_UNAVAILABLE_STATUS = 503;
export const DAILY_LIMIT_REASON = 'Daily AI limit reached, try again tomorrow';

export type AskFailure = 'daily_limit' | 'unavailable' | 'failed';

export function askFailure(error: unknown): AskFailure {
  if (!(error instanceof HttpError) || error.status !== AI_UNAVAILABLE_STATUS) return 'failed';
  return error.details.includes(DAILY_LIMIT_REASON) ? 'daily_limit' : 'unavailable';
}

export const knownSegments = (answer: AdvisorAnswer): AdvisorSegment[] => answer.segments.filter((s) => SEGMENT_KINDS.includes(s.kind));

export const answerText = (answer: AdvisorAnswer): string => knownSegments(answer).map((s) => s.text).join('\n\n');

export interface AnsweredTurn {
  question: string;
  answer: AdvisorAnswer;
}

const size = (messages: readonly AdvisorMessage[]) => messages.reduce((sum, m) => sum + m.content.length, 0);

export function conversation(earlier: readonly AnsweredTurn[], question: string): AdvisorMessage[] {
  const pairs = earlier.map((turn): AdvisorMessage[] => [
    { role: 'user', content: turn.question },
    { role: 'assistant', content: answerText(turn.answer).slice(0, ADVISOR_LIMITS.answerLength) },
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
