import { Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';

const ENV_FILES = ['.env', '../../.env'];
const envLogger = new Logger('Env');

export function loadEnvFiles(): void {
  for (const file of ENV_FILES) if (existsSync(file)) process.loadEnvFile(file);
}

const SMALLEST_POSITIVE = 1;
const PLAIN_DIGITS = /^\d+$/;
export const NO_AI_CALLS = 0;

function wholeNumber(name: string, fallback: number, smallest = SMALLEST_POSITIVE): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = PLAIN_DIGITS.test(raw) ? Number(raw) : NaN;
  if (Number.isSafeInteger(parsed) && parsed >= smallest) return parsed;
  throw new Error(`${name} must be a whole number of at least ${smallest}, written in plain digits, or left empty for the default ${fallback}`);
}

export const port = (): number => wholeNumber('PORT', 3000);

export function trustProxy(): string | undefined {
  const raw = process.env.TRUST_PROXY?.trim();
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower === 'true' || lower === 'false') {
    envLogger.warn(`Ignoring boolean TRUST_PROXY=${raw}; set an explicit hop count or subnet such as loopback`);
    return undefined;
  }
  return raw;
}

export const listenHost = (): string | undefined => process.env.LISTEN_HOST?.trim() || undefined;

const DEFAULT_CORS_ORIGIN = 'http://localhost:5173';

export function corsOrigin(): string | string[] {
  const origins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (origins.length === 0) return DEFAULT_CORS_ORIGIN;
  return origins.length === 1 ? origins[0]! : origins;
}

export const databaseUrl = (): string | undefined => process.env.DATABASE_URL;

export function databasePassword(): string {
  const url = databaseUrl();
  const password = url && URL.canParse(url) ? decodeURIComponent(new URL(url).password) : '';
  if (!password && nodeEnv() === 'production') {
    throw new Error('DATABASE_URL must be a valid address with the password in it, in production: the password keys the sign-in attempt hashes (ADR 0002)');
  }
  return password;
}

const SMTP_SECURITIES = ['starttls', 'tls', 'none'] as const;
type SmtpSecurity = (typeof SMTP_SECURITIES)[number];
const SENDER = /^(?:[^<>\r\n]*<[^\s@<>]+@[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+)$/;

function smtpSecurity(value: string | undefined): SmtpSecurity {
  const mode = value?.trim().toLowerCase() || 'starttls';
  const known = SMTP_SECURITIES.find((security) => security === mode);
  if (!known) throw new Error(`SMTP_SECURITY must be one of ${SMTP_SECURITIES.join(', ')}`);
  if (known === 'none' && nodeEnv() === 'production') throw new Error('SMTP_SECURITY must not be none in production: it sends the password and the links unencrypted');
  return known;
}

function linkOrigin(): string {
  const origin = [corsOrigin()].flat()[0]!;
  if (!URL.canParse(origin)) throw new Error('The first CORS_ORIGIN must be the address of the website when SMTP_HOST is set: the links in emails open there');
  return origin;
}

export function mailConfig() {
  const env = process.env;
  const host = env.SMTP_HOST?.trim();
  if (!host) return null;
  const user = env.SMTP_USER?.trim() || null;
  const password = env.SMTP_PASSWORD || null;
  if ((user === null) !== (password === null)) throw new Error('SMTP_USER and SMTP_PASSWORD must be set together, or both left empty');
  const from = env.MAIL_FROM?.trim() ?? '';
  if (!SENDER.test(from)) throw new Error('MAIL_FROM must be an address, or a name and an address as Name <name@example.com>, when SMTP_HOST is set');
  return {
    host,
    port: wholeNumber('SMTP_PORT', 587),
    security: smtpSecurity(env.SMTP_SECURITY),
    credentials: user && password ? { user, pass: password } : null,
    from,
    linkOrigin: linkOrigin(),
  };
}

export const MAIL_CONFIG = Symbol('MAIL_CONFIG');
export type MailConfig = NonNullable<ReturnType<typeof mailConfig>>;

export const nodeEnv = (): string | undefined => process.env.NODE_ENV;

export function apiDocs(): boolean {
  const flag = process.env.API_DOCS?.trim().toLowerCase();
  if (flag === 'true' || flag === 'false') return flag === 'true';
  return nodeEnv() !== 'production';
}

export const sessionTtlDays = (): number => wholeNumber('SESSION_TTL_DAYS', 7);

export const AI_BASE_URLS = {
  openrouter: 'https://openrouter.ai/api/v1',
  anthropic: 'https://api.anthropic.com/v1/',
} as const;
export type AiProvider = keyof typeof AI_BASE_URLS;

export function aiProvider(value: string | undefined): AiProvider {
  const url = value?.trim();
  if (!url) return 'openrouter';
  const provider = (Object.keys(AI_BASE_URLS) as AiProvider[]).find((p) => AI_BASE_URLS[p] === url);
  if (!provider) throw new Error(`AI_BASE_URL must be one of ${Object.values(AI_BASE_URLS).join(', ')}`);
  return provider;
}

export const DEFAULT_MAX_OUTPUT_TOKENS = 8192;

export function aiConfig() {
  const env = process.env;
  const provider = aiProvider(env.AI_BASE_URL);
  return {
    provider,
    baseUrl: AI_BASE_URLS[provider],
    apiKey: env.AI_API_KEY || env.OPENROUTER_API_KEY || null,
    structuredModel: env.AI_MODEL_STRUCTURED || null,
    chatModel: env.AI_MODEL_CHAT || null,
    timeoutMs: wholeNumber('AI_TIMEOUT_MS', 30_000),
    maxOutputTokens: wholeNumber('AI_MAX_OUTPUT_TOKENS', DEFAULT_MAX_OUTPUT_TOKENS),
    dailyCallsPerUser: wholeNumber('AI_DAILY_CALLS_PER_USER', 20, NO_AI_CALLS),
  };
}

export const AI_CONFIG = Symbol('AI_CONFIG');
export type AiConfig = ReturnType<typeof aiConfig>;
