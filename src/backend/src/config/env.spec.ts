import { Logger } from '@nestjs/common';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiConfig, apiDocs, corsOrigin, loadEnvFiles, port, sessionTtlDays, trustProxy } from './env.js';

describe('loadEnvFiles', () => {
  const cwd = process.cwd();
  afterEach(() => {
    process.chdir(cwd);
    vi.unstubAllEnvs();
  });

  it('loads both files, without overriding a variable already set or the first file', () => {
    const root = mkdtempSync(join(tmpdir(), 'env-'));
    const backend = join(root, 'src', 'backend');
    mkdirSync(backend, { recursive: true });
    writeFileSync(join(backend, '.env'), 'ENV_SPEC_A=backend\n');
    writeFileSync(join(root, '.env'), 'ENV_SPEC_A=root\nENV_SPEC_B=root\nENV_SPEC_C=root\n');
    vi.stubEnv('ENV_SPEC_A', undefined);
    vi.stubEnv('ENV_SPEC_B', undefined);
    vi.stubEnv('ENV_SPEC_C', 'shell');
    process.chdir(backend);
    loadEnvFiles();
    expect([process.env.ENV_SPEC_A, process.env.ENV_SPEC_B, process.env.ENV_SPEC_C]).toEqual(['backend', 'root', 'shell']);
  });

  it('skips a missing file', () => {
    process.chdir(mkdtempSync(join(tmpdir(), 'env-')));
    expect(() => loadEnvFiles()).not.toThrow();
  });
});

describe('settings', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reads positive whole numbers from the environment', () => {
    vi.stubEnv('AI_TIMEOUT_MS', '5000');
    vi.stubEnv('AI_DAILY_CALLS_PER_USER', '3');
    vi.stubEnv('PORT', '4000');
    expect(aiConfig()).toMatchObject({ timeoutMs: 5000, dailyCallsPerUser: 3 });
    expect(port()).toBe(4000);
  });

  it('defaults the AI provider to OpenRouter and accepts only allowlisted base URLs', () => {
    expect(aiConfig()).toMatchObject({ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', maxOutputTokens: 8192 });
    vi.stubEnv('AI_BASE_URL', ' https://api.anthropic.com/v1/ ');
    expect(aiConfig()).toMatchObject({ provider: 'anthropic', baseUrl: 'https://api.anthropic.com/v1/' });
    for (const url of ['https://evil.example/v1', 'http://api.anthropic.com/v1/', 'https://api.anthropic.com/v1/../x', 'http://169.254.169.254/']) {
      vi.stubEnv('AI_BASE_URL', url);
      expect(() => aiConfig()).toThrow(/AI_BASE_URL must be one of/);
    }
  });

  it('reads the key from AI_API_KEY, falling back to OPENROUTER_API_KEY', () => {
    vi.stubEnv('AI_API_KEY', '');
    vi.stubEnv('OPENROUTER_API_KEY', 'old-name');
    expect(aiConfig().apiKey).toBe('old-name');
    vi.stubEnv('AI_API_KEY', 'new-name');
    expect(aiConfig().apiKey).toBe('new-name');
  });

  it.each(['', ' '])('falls back to the defaults without a warning when a number is left empty (%j)', (value) => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('AI_TIMEOUT_MS', value);
    vi.stubEnv('AI_DAILY_CALLS_PER_USER', value);
    vi.stubEnv('PORT', value);
    expect(aiConfig()).toMatchObject({ timeoutMs: 30_000, dailyCallsPerUser: 20 });
    expect(port()).toBe(3000);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it.each(['abc7', '-17', '1.57'])('falls back to the defaults when a number is %j, and warns with the setting name but never the value', (value) => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('AI_TIMEOUT_MS', value);
    vi.stubEnv('AI_DAILY_CALLS_PER_USER', value);
    vi.stubEnv('PORT', value);
    expect(aiConfig()).toMatchObject({ timeoutMs: 30_000, dailyCallsPerUser: 20 });
    expect(port()).toBe(3000);
    const warnings = warn.mock.calls.map(([message]) => String(message));
    for (const name of ['AI_TIMEOUT_MS', 'AI_DAILY_CALLS_PER_USER', 'PORT']) expect(warnings.some((message) => message.includes(name))).toBe(true);
    for (const message of warnings) expect(message).not.toContain(value);
    warn.mockRestore();
  });

  it.each(['-0', '0.0', '0x0', '1e3', '0x10', '+5'])('takes only plain digits, so %j is a bad value that warns and keeps the default', (value) => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('AI_DAILY_CALLS_PER_USER', value);
    vi.stubEnv('AI_TIMEOUT_MS', value);
    expect(aiConfig()).toMatchObject({ dailyCallsPerUser: 20, timeoutMs: 30_000 });
    const warnings = warn.mock.calls.map(([message]) => String(message));
    for (const name of ['AI_DAILY_CALLS_PER_USER', 'AI_TIMEOUT_MS']) expect(warnings.some((message) => message.includes(name))).toBe(true);
    warn.mockRestore();
  });

  it('reads AI_DAILY_CALLS_PER_USER=0 as no AI calls, and 0 elsewhere as a bad value', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('AI_DAILY_CALLS_PER_USER', '0');
    vi.stubEnv('AI_TIMEOUT_MS', '0');
    vi.stubEnv('PORT', '0');
    vi.stubEnv('SESSION_TTL_DAYS', '0');
    expect(aiConfig()).toMatchObject({ dailyCallsPerUser: 0, timeoutMs: 30_000 });
    expect(port()).toBe(3000);
    expect(sessionTtlDays()).toBe(7);
    const warnings = warn.mock.calls.map(([message]) => String(message));
    expect(warnings.some((message) => message.includes('AI_DAILY_CALLS_PER_USER'))).toBe(false);
    for (const name of ['AI_TIMEOUT_MS', 'PORT', 'SESSION_TTL_DAYS']) expect(warnings.some((message) => message.includes(name))).toBe(true);
    warn.mockRestore();
  });

  it.each([
    [undefined, undefined, true],
    ['test', '', true],
    ['production', undefined, false],
    ['production', ' ', false],
    ['production', 'true', true],
    ['production', 'TRUE', true],
    ['development', 'false', false],
  ])('API docs with NODE_ENV=%j and API_DOCS=%j: %s', (env, flag, expected) => {
    vi.stubEnv('NODE_ENV', env);
    vi.stubEnv('API_DOCS', flag);
    expect(apiDocs()).toBe(expected);
  });

  it.each([
    [undefined, undefined, false],
    ['', undefined, false],
    ['   ', undefined, false],
    ['true', undefined, true],
    ['TRUE', undefined, true],
    [' true ', undefined, true],
    ['false', undefined, true],
    ['FALSE', undefined, true],
    [' false ', undefined, true],
    ['loopback', 'loopback', false],
    [' 1 ', '1', false],
    ['127.0.0.1', '127.0.0.1', false],
    ['loopback, linklocal', 'loopback, linklocal', false],
  ])('trustProxy with TRUST_PROXY=%j returns %j (warns=%s)', (raw, expected, warns) => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('TRUST_PROXY', raw);
    expect(trustProxy()).toBe(expected);
    expect(warn.mock.calls.length > 0).toBe(warns);
    warn.mockRestore();
  });

  it.each([
    [undefined, 'http://localhost:5173'],
    ['', 'http://localhost:5173'],
    ['   ', 'http://localhost:5173'],
    [' , , ', 'http://localhost:5173'],
    ['https://app.omnicourse.vn', 'https://app.omnicourse.vn'],
    [' https://app.omnicourse.vn , ', 'https://app.omnicourse.vn'],
    ['https://app.omnicourse.vn, https://staging.omnicourse.vn', ['https://app.omnicourse.vn', 'https://staging.omnicourse.vn']],
  ])('corsOrigin with CORS_ORIGIN=%j returns %j', (raw, expected) => {
    vi.stubEnv('CORS_ORIGIN', raw);
    expect(corsOrigin()).toEqual(expected);
  });

  it('reads AI provider credentials and models with null fallbacks when unset', () => {
    vi.stubEnv('AI_BASE_URL', '');
    vi.stubEnv('AI_API_KEY', '');
    vi.stubEnv('OPENROUTER_API_KEY', '');
    vi.stubEnv('AI_MODEL_STRUCTURED', '');
    vi.stubEnv('AI_MODEL_CHAT', '');
    vi.stubEnv('AI_MAX_OUTPUT_TOKENS', '');
    expect(aiConfig()).toEqual({
      provider: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: null,
      structuredModel: null,
      chatModel: null,
      timeoutMs: 30_000,
      maxOutputTokens: 8192,
      dailyCallsPerUser: 20,
    });

    vi.stubEnv('OPENROUTER_API_KEY', 'sk-or-test');
    vi.stubEnv('AI_MODEL_STRUCTURED', 'openai/gpt-4.1-mini');
    vi.stubEnv('AI_MODEL_CHAT', 'openai/gpt-4.1');
    expect(aiConfig()).toMatchObject({
      apiKey: 'sk-or-test',
      structuredModel: 'openai/gpt-4.1-mini',
      chatModel: 'openai/gpt-4.1',
    });
  });

  it('reads SESSION_TTL_DAYS with default 7', () => {
    vi.stubEnv('SESSION_TTL_DAYS', undefined);
    expect(sessionTtlDays()).toBe(7);
    vi.stubEnv('SESSION_TTL_DAYS', '14');
    expect(sessionTtlDays()).toBe(14);
  });
});
