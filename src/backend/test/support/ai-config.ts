import { AI_BASE_URLS, type AiConfig } from '../../src/config/env.js';

export const aiTestConfig = (overrides: Partial<AiConfig> = {}): AiConfig => ({
  provider: 'openrouter',
  baseUrl: AI_BASE_URLS.openrouter,
  apiKey: 'zz-e2e-key-never-sent',
  structuredModel: 'any-model',
  chatModel: 'any-model',
  timeoutMs: 1000,
  maxOutputTokens: 1000,
  dailyCallsPerUser: 50,
  ...overrides,
});
