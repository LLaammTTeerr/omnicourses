import type { HealthDto } from './api-contract.generated.js';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export class HttpError extends Error {
  constructor(
    path: string,
    readonly status: number,
    method = 'GET',
    readonly details: string[] = [],
    readonly code: string | null = null,
    readonly body: Readonly<Record<string, unknown>> | null = null,
    readonly retryAfterMs: number | null = null,
  ) {
    super(`${method} ${path} failed: ${status}`);
    this.name = 'HttpError';
  }
}

export const SECOND_MS = 1000;
const RETRY_AFTER = 'Retry-After';
const DELAY_SECONDS = /^\d+$/;
const HTTP_DATES = [
  /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), (?<day>\d\d) (?<month>\w{3}) (?<year>\d{4}) (?<hour>\d\d):(?<minute>\d\d):(?<second>\d\d) GMT$/,
  /^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, (?<day>\d\d)-(?<month>\w{3})-(?<year>\d\d) (?<hour>\d\d):(?<minute>\d\d):(?<second>\d\d) GMT$/,
  /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (?<month>\w{3}) (?<day>\d\d| \d) (?<hour>\d\d):(?<minute>\d\d):(?<second>\d\d) (?<year>\d{4})$/,
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YEARS_PER_CENTURY = 100;
const MOST_YEARS_AHEAD_OF_A_TWO_DIGIT_YEAR = 50;

function fullYear(digits: string, now: number): number {
  if (digits.length > 2) return Number(digits);
  const thisYear = new Date(now).getUTCFullYear();
  const year = thisYear - (thisYear % YEARS_PER_CENTURY) + Number(digits);
  return year - thisYear > MOST_YEARS_AHEAD_OF_A_TWO_DIGIT_YEAR ? year - YEARS_PER_CENTURY : year;
}

function httpDate(value: string, now: number): number | null {
  const parts = HTTP_DATES.map((format) => format.exec(value)?.groups).find((groups) => groups !== undefined);
  const month = MONTHS.indexOf(parts?.month ?? '');
  if (!parts || month < 0) return null;
  const { year = '', day, hour, minute, second } = parts;
  return Date.UTC(fullYear(year, now), month, Number(day), Number(hour), Number(minute), Number(second));
}

function retryAfterMs(value: string | null, now: number): number | null {
  if (value === null) return null;
  if (DELAY_SECONDS.test(value)) return Number(value) * SECOND_MS;
  const until = httpDate(value, now);
  return until === null ? null : Math.max(0, until - now);
}

export interface RequestOptions {
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal | undefined;
  timeout?: number | null;
}

export const REQUEST_TIMEOUT_MS = 30_000;

async function errorBody(res: Response): Promise<{ details: string[]; code: string | null; body: Record<string, unknown> | null }> {
  try {
    const parsed: unknown = await res.json();
    const body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    const { message, code } = body ?? {};
    const details = Array.isArray(message) ? message.filter((m): m is string => typeof m === 'string') : typeof message === 'string' ? [message] : [];
    return { details, code: typeof code === 'string' ? code : null, body };
  } catch {
    return { details: [], code: null, body: null };
  }
}

export async function send(method: string, path: string, { body, token, signal, timeout }: RequestOptions = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const signals = [signal, timeout == null ? undefined : AbortSignal.timeout(timeout)].filter((s) => s !== undefined);
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(signals.length > 0 && { signal: signals.length === 1 ? signals[0] : AbortSignal.any(signals) }),
  });
  if (!res.ok) {
    const wait = retryAfterMs(res.headers.get(RETRY_AFTER), Date.now());
    const { details, code, body } = await errorBody(res);
    throw new HttpError(path, res.status, method, details, code, body, wait);
  }
  return res;
}

export async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const res = await send(method, path, { ...options, timeout: options.timeout === undefined ? REQUEST_TIMEOUT_MS : options.timeout });
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export async function fetchHealth(): Promise<HealthDto> {
  try {
    return await request<HealthDto>('GET', '/health');
  } catch (error) {
    if (
      error instanceof HttpError &&
      error.status === 503 &&
      error.body?.status === 'degraded' &&
      error.body?.database === 'down'
    ) {
      return { status: 'degraded', database: 'down' };
    }
    throw error;
  }
}

export const statusOf = (e: unknown): number | null => (e instanceof HttpError ? e.status : null);

export const retryAfterOf = (e: unknown): number | null => (e instanceof HttpError ? e.retryAfterMs : null);

export type FailureKind =
  | 'unauthorized'
  | 'invalid'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'server_error'
  | 'timed_out'
  | 'aborted'
  | 'unreachable'
  | 'other';

const FAILURE_BY_STATUS: Readonly<Record<number, FailureKind>> = { 400: 'invalid', 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 429: 'rate_limited' };
const FIRST_SERVER_ERROR = 500;

export function failureKind(error: unknown): FailureKind {
  if (!(error instanceof HttpError)) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'aborted';
    if (error instanceof DOMException && error.name === 'TimeoutError') return 'timed_out';
    return 'unreachable';
  }
  if (error.status >= FIRST_SERVER_ERROR) return 'server_error';
  return FAILURE_BY_STATUS[error.status] ?? 'other';
}

export function mayHaveTakenEffect(error: unknown): boolean {
  const status = statusOf(error);
  return status === null || status >= FIRST_SERVER_ERROR;
}

export function byField<F extends string>(details: readonly string[], fields: readonly F[]): { fields: Partial<Record<F, string[]>>; other: string[] } {
  const found: Partial<Record<F, string[]>> = {};
  const other: string[] = [];
  for (const detail of details) {
    const field = fields.find((name) => detail.startsWith(name) && !/^[A-Za-z0-9_]/.test(detail.slice(name.length)));
    if (field) (found[field] ??= []).push(detail);
    else other.push(detail);
  }
  return { fields: found, other };
}

export const segment = (value: string): string => {
  const encoded = encodeURIComponent(value);
  return /^\.+$/.test(encoded) ? `${encoded}%20` : encoded;
};

export const codePoints = (text: string): number => [...text].length;
