import OpenAI from 'openai';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MAX_OUTPUT_TOKENS } from '../config/env.js';
import { AI_REASONS, AiUnavailableError } from './ai-unavailable.error.js';
import { OpenAiCompatibleModelClient, sdkOptions, toAiUnavailable, toSdkMessages, toStreamParams } from './openai-compatible-model.client.js';

const apiError = (status: number, body?: Record<string, unknown>) =>
  new OpenAI.APIError(status, body, 'provider said something with the prompt in it', new Headers());

describe('OpenAiCompatibleModelClient', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [apiError(400), 'The AI provider failed', true],
    [apiError(401), 'AI is not configured', false],
    [apiError(403), 'AI is not configured', false],
    [apiError(402), 'AI credit is used up', false],
    [apiError(404), 'The AI provider failed', true],
    [apiError(429), 'The AI provider is busy, try again shortly', false],
    [apiError(500), 'The AI provider failed', true],
    [new OpenAI.APIConnectionTimeoutError(), 'The AI provider timed out', true],
    [new OpenAI.APIConnectionError({ message: 'connection reset mid-stream with prompt' }), 'The AI provider failed', true],
    [new Error('anything'), 'The AI provider failed', true],
  ])('maps %s to a safe reason that drops the provider message, and says whether it may be billed', (error, reason, billed) => {
    const mapped = toAiUnavailable(error);
    expect(mapped.reason).toBe(reason);
    expect(mapped.billed).toBe(billed);
    expect(JSON.stringify(mapped.getResponse())).not.toContain('prompt');
  });

  it('logs status, code and type of a provider error, never its message', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    toAiUnavailable(apiError(400, { code: 'model_not_found', type: 'invalid_request_error', message: 'the prompt was: graduate by 2028' }));
    expect(warn).toHaveBeenCalledWith('Model provider error: status=400 code=model_not_found type=invalid_request_error');
    toAiUnavailable(apiError(500));
    expect(warn).toHaveBeenLastCalledWith('Model provider error: status=500 code=- type=-');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('prompt');
  });

  it('logs timeout, connection and unexpected errors by kind only', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    toAiUnavailable(new OpenAI.APIConnectionTimeoutError());
    expect(warn).toHaveBeenLastCalledWith('Model provider error: timeout');
    toAiUnavailable(new OpenAI.APIConnectionError({ message: 'ECONNREFUSED prompt' }));
    expect(warn).toHaveBeenLastCalledWith('Model provider error: connection');
    toAiUnavailable(new TypeError('prompt text could be in here'));
    expect(warn).toHaveBeenLastCalledWith('Model provider error: TypeError');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('prompt');
  });

  it('maps aborted requests to streamEndedEarly', () => {
    const controller = new AbortController();
    controller.abort();
    expect(toAiUnavailable(new Error('aborted'), controller.signal)).toEqual(new AiUnavailableError(AI_REASONS.streamEndedEarly));
    expect(toAiUnavailable(new OpenAI.APIUserAbortError())).toEqual(new AiUnavailableError(AI_REASONS.streamEndedEarly));
  });

  it('forwards AbortSignal to SDK complete and stream calls and maps abort errors to streamEndedEarly', async () => {
    const client = new OpenAiCompatibleModelClient('test-key', { provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', timeoutMs: 5000, maxOutputTokens: 100 });
    const sdk = (client as unknown as { sdk: OpenAI }).sdk;
    const controller = new AbortController();

    const createSpy = vi.spyOn(sdk.chat.completions, 'create').mockResolvedValueOnce({
      choices: [{ message: { content: '{"ok":true}' } }],
      usage: { prompt_tokens: 4, completion_tokens: 2 },
    } as never);

    const completed = await client.complete({
      model: 'test-model',
      messages: [{ role: 'user', content: 'hi' }],
      jsonSchema: { name: 'reply', schema: { type: 'object' } },
      signal: controller.signal,
    });
    expect(completed).toEqual({ content: '{"ok":true}', usage: { inputTokens: 4, outputTokens: 2 } });
    expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({ model: 'test-model' }), { signal: controller.signal });

    const abortMock = vi.fn();
    const streamSpy = vi.spyOn(sdk.chat.completions, 'stream').mockReturnValueOnce({
      async *[Symbol.asyncIterator]() {
        yield { choices: [{ delta: { content: 'Hello' } }] };
      },
      abort: abortMock,
      finalChatCompletion: async () => ({
        choices: [{ message: { content: 'Hello', tool_calls: [] } }],
        usage: { prompt_tokens: 3, completion_tokens: 1 },
      }),
    } as never);

    const events = [];
    for await (const event of client.stream({ model: 'test-model', messages: [{ role: 'user', content: 'hi' }], tools: [], signal: controller.signal })) {
      events.push(event);
    }
    expect(events).toEqual([
      { type: 'text', delta: 'Hello' },
      { type: 'end', content: 'Hello', toolCalls: [], usage: { inputTokens: 3, outputTokens: 1 } },
    ]);
    expect(streamSpy).toHaveBeenCalledWith(expect.objectContaining({ model: 'test-model' }), { signal: controller.signal });

    controller.abort();
    createSpy.mockRejectedValueOnce(new Error('This operation was aborted'));
    await expect(
      client.complete({
        model: 'test-model',
        messages: [{ role: 'user', content: 'hi' }],
        jsonSchema: { name: 'reply', schema: { type: 'object' } },
        signal: controller.signal,
      }),
    ).rejects.toEqual(new AiUnavailableError(AI_REASONS.streamEndedEarly));

    streamSpy.mockReturnValueOnce({
      async *[Symbol.asyncIterator]() {
        yield* [];
        throw new Error('This operation was aborted');
      },
      abort: abortMock,
      finalChatCompletion: vi.fn(),
    } as never);
    await expect(async () => {
      for await (const _event of client.stream({ model: 'test-model', messages: [{ role: 'user', content: 'hi' }], tools: [], signal: controller.signal })) {
        void _event;
      }
    }).rejects.toEqual(new AiUnavailableError(AI_REASONS.streamEndedEarly));
  });

  it('keeps sending the tools with tool_choice none when the gateway forces an answer', () => {
    const tools = [{ name: 'search', description: 'Find', parameters: { type: 'object' } }];
    const params = toStreamParams({ model: 'm', messages: [], tools, toolChoice: 'none' }, DEFAULT_MAX_OUTPUT_TOKENS);
    expect(params.tools).toEqual([{ type: 'function', function: { name: 'search', description: 'Find', parameters: { type: 'object' } } }]);
    expect(params.tool_choice).toBe('none');
    expect(toStreamParams({ model: 'm', messages: [], tools, toolChoice: 'auto' }, DEFAULT_MAX_OUTPUT_TOKENS).tool_choice).toBe('auto');
  });

  it('sends neither tools nor tool_choice when there are no tools, since some providers reject an empty list', () => {
    const params = toStreamParams({ model: 'm', messages: [], tools: [], toolChoice: 'none' }, DEFAULT_MAX_OUTPUT_TOKENS);
    expect(params).not.toHaveProperty('tools');
    expect(params).not.toHaveProperty('tool_choice');
    expect(params.stream_options).toEqual({ include_usage: true });
  });

  it('sends an explicit output cap, which Anthropic requires', () => {
    expect(toStreamParams({ model: 'm', messages: [], tools: [] }, 2048).max_tokens).toBe(2048);
  });

  it('points the SDK at the configured provider and sends the OpenRouter header only to OpenRouter', () => {
    const settings = { timeoutMs: 1000, maxOutputTokens: 100 };
    expect(sdkOptions('k', { ...settings, provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1' })).toMatchObject({
      baseURL: 'https://openrouter.ai/api/v1',
      defaultHeaders: { 'X-Title': 'OmniCourse' },
    });
    const anthropic = sdkOptions('k', { ...settings, provider: 'anthropic', baseUrl: 'https://api.anthropic.com/v1/' });
    expect(anthropic).toMatchObject({ baseURL: 'https://api.anthropic.com/v1/', timeout: 1000, maxRetries: 1 });
    expect(anthropic).not.toHaveProperty('defaultHeaders');
  });

  it('converts tool calls and tool results to the OpenAI wire format', () => {
    expect(
      toSdkMessages([
        { role: 'system', content: 'sys' },
        { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'search', arguments: '{"q":"x"}' }] },
        { role: 'tool', toolCallId: 'c1', content: '{"hit":1}' },
      ]),
    ).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'search', arguments: '{"q":"x"}' } }] },
      { role: 'tool', tool_call_id: 'c1', content: '{"hit":1}' },
    ]);
  });
});

describe('OpenAiCompatibleModelClient requests and replies', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const REQUEST = { model: 'test-model', messages: [{ role: 'user' as const, content: 'hi' }], tools: [], signal: new AbortController().signal };
  const REPLY = { choices: [{ message: { content: 'Hello', tool_calls: [] } }], usage: { prompt_tokens: 3, completion_tokens: 1 } };
  const FIRST_CHUNK = { id: 'r', object: 'chat.completion.chunk', created: 1, model: 'test-model', choices: [{ index: 0, delta: { role: 'assistant', content: 'Hel' }, finish_reason: null }] };

  function openRouter() {
    const client = new OpenAiCompatibleModelClient('test-key', { provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', timeoutMs: 5000, maxOutputTokens: 100 });
    return { client, sdk: (client as unknown as { sdk: OpenAI }).sdk };
  }

  const streamEndingWith = (finalReply: unknown) =>
    ({
      async *[Symbol.asyncIterator]() {},
      abort: vi.fn(),
      finalChatCompletion: async () => finalReply,
    }) as never;

  function providerStillStreaming(): AbortSignal[] {
    const requests: AbortSignal[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init: RequestInit) => {
      const signal = init.signal!;
      requests.push(signal);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(FIRST_CHUNK)}\n\n`));
          signal.addEventListener('abort', () => controller.error(signal.reason), { once: true });
        },
      });
      return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
    });
    return requests;
  }

  async function eventsOf(stream: AsyncIterable<unknown>): Promise<unknown[]> {
    const events: unknown[] = [];
    for await (const event of stream) events.push(event);
    return events;
  }

  it('ends a streamed reply with its function tool calls, and only those', async () => {
    const { client, sdk } = openRouter();
    const toolTurn = {
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              { id: 'call-1', type: 'function', function: { name: 'search_regulations', arguments: '{"query":"credits"}' } },
              { id: 'call-2', type: 'custom', custom: { name: 'other', input: 'x' } },
            ],
          },
        },
      ],
      usage: { prompt_tokens: 5, completion_tokens: 3 },
    };
    vi.spyOn(sdk.chat.completions, 'stream').mockReturnValueOnce(streamEndingWith(toolTurn));
    await expect(eventsOf(client.stream(REQUEST))).resolves.toEqual([
      { type: 'end', content: '', toolCalls: [{ id: 'call-1', name: 'search_regulations', arguments: '{"query":"credits"}' }], usage: { inputTokens: 5, outputTokens: 3 } },
    ]);
  });

  it('aborts the provider request when the caller stops reading', async () => {
    const requests = providerStillStreaming();
    for await (const _event of openRouter().client.stream(REQUEST)) break;
    expect(requests).toHaveLength(1);
    expect(requests[0]!.aborted).toBe(true);
  });

  it('asks for a structured reply as a strict JSON schema under its name', async () => {
    const { client, sdk } = openRouter();
    const create = vi.spyOn(sdk.chat.completions, 'create').mockResolvedValueOnce(REPLY as never);
    const schema = { type: 'object', properties: { ok: { type: 'boolean' } } };
    await client.complete({ ...REQUEST, jsonSchema: { name: 'reply', schema } });
    expect(create.mock.calls[0]![0]).toMatchObject({ response_format: { type: 'json_schema', json_schema: { name: 'reply', schema, strict: true } } });
  });
});
