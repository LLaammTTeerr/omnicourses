import Anthropic from '@anthropic-ai/sdk';
import { transformJSONSchema } from '@anthropic-ai/sdk/lib/transform-json-schema';
import { Logger } from '@nestjs/common';
import { failureKind } from '../common/failure-kind.js';
import { AI_REASONS, AiUnavailableError } from './ai-unavailable.error.js';
import { type CompleteRequest, ModelClient, ModelMessage, ModelStreamEvent, ModelTool, ModelToolCall, ModelUsage, StreamRequest } from './model-client.js';

export const ANTHROPIC_API_ORIGIN = 'https://api.anthropic.com';
const SDK_RETRIES_PER_REQUEST = 1;
const CLIENT_CLOSED_REQUEST = 499;
const SPEND_CAP_REACHED = 'enforced_spend_limit_reached';
const CONSOLE_LIMIT_REACHED = /You have reached your specified (?:workspace )?API usage limits/;
export const TOOLS_CLOSED_NOTE = 'Tools are closed for this reply. Give your final answer now, in the format your instructions require, from the tool results above.';
const logger = new Logger('AnthropicModelClient');

type MessagesApi = Pick<Anthropic, 'messages'>;

export function anthropicSdkOptions(apiKey: string, timeoutMs: number): ConstructorParameters<typeof Anthropic>[0] {
  return { apiKey, authToken: null, baseURL: ANTHROPIC_API_ORIGIN, timeout: timeoutMs, maxRetries: SDK_RETRIES_PER_REQUEST, logLevel: 'off', openTelemetry: false };
}

const isProviderTurn = (value: unknown): value is Anthropic.ContentBlockParam[] => Array.isArray(value);

function assistantBlocks(message: Extract<ModelMessage, { role: 'assistant' }>): Anthropic.ContentBlockParam[] {
  if (isProviderTurn(message.providerTurn)) return message.providerTurn;
  const text: Anthropic.ContentBlockParam[] = message.content ? [{ type: 'text', text: message.content }] : [];
  const calls = (message.toolCalls ?? []).map((c): Anthropic.ToolUseBlockParam => ({ type: 'tool_use', id: c.id, name: c.name, input: JSON.parse(c.arguments || '{}') }));
  return [...text, ...calls];
}

function appendToolResult(messages: Anthropic.MessageParam[], toolUseId: string, content: string): void {
  const result: Anthropic.ToolResultBlockParam = { type: 'tool_result', tool_use_id: toolUseId, content };
  const last = messages.at(-1);
  if (last?.role === 'user' && Array.isArray(last.content) && last.content.every((block) => block.type === 'tool_result')) last.content.push(result);
  else messages.push({ role: 'user', content: [result] });
}

export function toSdkMessages(messages: ModelMessage[]): { system?: string; messages: Anthropic.MessageParam[] } {
  const [first, ...rest] = messages;
  const leadingSystem = first?.role === 'system' ? first.content : undefined;
  const sdkMessages: Anthropic.MessageParam[] = [];
  for (const message of leadingSystem === undefined ? messages : rest) {
    if (message.role === 'tool') appendToolResult(sdkMessages, message.toolCallId, message.content);
    else if (message.role === 'assistant') {
      const blocks = assistantBlocks(message);
      if (blocks.length) sdkMessages.push({ role: 'assistant', content: blocks });
    } else if (message.content) sdkMessages.push({ role: message.role, content: message.content });
  }
  return { ...(leadingSystem === undefined ? {} : { system: leadingSystem }), messages: sdkMessages };
}

const toSdkTools = (tools: ModelTool[]): Anthropic.Tool[] =>
  tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters as Anthropic.Tool.InputSchema }));

function toolResultTurn(messages: Anthropic.MessageParam[]): Anthropic.ContentBlockParam[] | null {
  const last = messages.at(-1);
  return last?.role === 'user' && Array.isArray(last.content) && last.content.some((block) => block.type === 'tool_result') ? last.content : null;
}

function closingTools(messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  const results = toolResultTurn(messages);
  if (!results) return messages;
  return [...messages.slice(0, -1), { role: 'user', content: [...results, { type: 'text', text: TOOLS_CLOSED_NOTE }] }];
}

export function toStreamParams(request: StreamRequest, maxOutputTokens: number): Anthropic.MessageStreamParams {
  const { system, messages } = toSdkMessages(request.messages);
  return {
    model: request.model,
    max_tokens: maxOutputTokens,
    ...(system === undefined ? {} : { system }),
    messages: request.toolChoice === 'none' ? closingTools(messages) : messages,
    ...(request.tools.length ? { tools: toSdkTools(request.tools), ...(request.toolChoice ? { tool_choice: { type: request.toolChoice } } : {}) } : {}),
  };
}

class OpenRecordSchemaError extends Error {}

function allowsExtraKeys(node: Record<string, unknown>): boolean {
  const extra = node.additionalProperties;
  return node.type === 'object' && (extra === true || (typeof extra === 'object' && extra !== null));
}

function refuseOpenRecords(schema: unknown): void {
  if (typeof schema !== 'object' || schema === null) return;
  const node = schema as Record<string, unknown>;
  if (allowsExtraKeys(node)) throw new OpenRecordSchemaError();
  Object.values(node).forEach(refuseOpenRecords);
}

export function toCompleteParams(request: CompleteRequest, maxOutputTokens: number): Anthropic.MessageCreateParamsNonStreaming {
  refuseOpenRecords(request.jsonSchema.schema);
  const { system, messages } = toSdkMessages(request.messages);
  return {
    model: request.model,
    max_tokens: maxOutputTokens,
    ...(system === undefined ? {} : { system }),
    messages,
    output_config: { format: { type: 'json_schema', schema: transformJSONSchema(request.jsonSchema.schema) } },
  };
}

function toUsage(usage: Anthropic.Usage): ModelUsage {
  const inputTokens = usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  return { inputTokens, outputTokens: usage.output_tokens };
}

const textOf = (message: Anthropic.Message): string =>
  message.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('');

const toolCallsOf = (message: Anthropic.Message): ModelToolCall[] =>
  message.content
    .filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use')
    .map((block) => ({ id: block.id, name: block.name, arguments: JSON.stringify(block.input ?? {}) }));

function refuseDeclined(message: Anthropic.Message): void {
  if (message.stop_reason !== 'refusal') return;
  logger.warn(`Model declined: category=${message.stop_details?.category ?? '-'}`);
  throw new AiUnavailableError(AI_REASONS.unusableReply, { usage: toUsage(message.usage) });
}

function logEmptyReply(message: Anthropic.Message): void {
  if (textOf(message).trim() || toolCallsOf(message).length) return;
  logger.warn(`Model reply has no text: stop_reason=${message.stop_reason ?? '-'} blocks=${message.content.map((b) => b.type).join(',') || '-'}`);
}

const refusedBeforeTheModel = (status: number | undefined): boolean => status !== undefined && status >= 400 && status < 500 && status !== CLIENT_CLOSED_REQUEST;

function refusalReason(error: InstanceType<typeof Anthropic.APIError>): string {
  if (error.status === 401 || error.status === 403 || error.status === 404) return AI_REASONS.notConfigured;
  if (CONSOLE_LIMIT_REACHED.test(error.message)) {
    logger.warn('The spend limit set in the Anthropic Console is reached');
    return AI_REASONS.creditUsedUp;
  }
  if (error.status === 402 || error.errorCode === SPEND_CAP_REACHED) return AI_REASONS.creditUsedUp;
  if (error.status === 429) return AI_REASONS.busy;
  return AI_REASONS.providerFailed;
}

export function toAiUnavailable(error: unknown, signal?: AbortSignal): AiUnavailableError {
  if (error instanceof AiUnavailableError) return error;
  if (signal?.aborted || error instanceof Anthropic.APIUserAbortError) return new AiUnavailableError(AI_REASONS.streamEndedEarly);
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    logger.warn('Model provider error: timeout');
    return new AiUnavailableError(AI_REASONS.timedOut);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    logger.warn('Model provider error: connection');
    return new AiUnavailableError(AI_REASONS.providerFailed);
  }
  if (error instanceof Anthropic.APIError) {
    logger.warn(`Model provider error: status=${error.status ?? '-'} code=${error.errorCode ?? '-'} type=${error.type ?? '-'}`);
    if (refusedBeforeTheModel(error.status)) return new AiUnavailableError(refusalReason(error), { billed: false });
    return new AiUnavailableError(error.type === 'overloaded_error' ? AI_REASONS.busy : AI_REASONS.providerFailed);
  }
  logger.warn(`Model provider error: ${failureKind(error)}`);
  return new AiUnavailableError(AI_REASONS.providerFailed);
}

function builtBeforeTheModel<T>(build: () => T): T {
  try {
    return build();
  } catch (error) {
    logger.warn(`Request could not be built: ${failureKind(error)}`);
    throw new AiUnavailableError(AI_REASONS.unavailable, { billed: false });
  }
}

export class AnthropicModelClient extends ModelClient {
  constructor(
    private readonly sdk: MessagesApi,
    private readonly maxOutputTokens: number,
  ) {
    super();
  }

  async complete(request: CompleteRequest): Promise<{ content: string; usage: ModelUsage }> {
    const params = builtBeforeTheModel(() => toCompleteParams(request, this.maxOutputTokens));
    try {
      const message = await this.sdk.messages.create(params, { signal: request.signal });
      refuseDeclined(message);
      return { content: textOf(message), usage: toUsage(message.usage) };
    } catch (error) {
      throw toAiUnavailable(error, request.signal);
    }
  }

  async *stream(request: StreamRequest): AsyncIterable<ModelStreamEvent> {
    const params = builtBeforeTheModel(() => toStreamParams(request, this.maxOutputTokens));
    try {
      const stream = this.sdk.messages.stream(params, { signal: request.signal });
      let finished = false;
      try {
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta' && event.delta.text) yield { type: 'text', delta: event.delta.text };
        }
        finished = true;
      } finally {
        if (!finished) stream.abort();
      }
      const message = await stream.finalMessage();
      refuseDeclined(message);
      logEmptyReply(message);
      yield { type: 'end', content: textOf(message), toolCalls: toolCallsOf(message), usage: toUsage(message.usage), providerTurn: message.content };
    } catch (error) {
      throw toAiUnavailable(error, request.signal);
    }
  }
}
