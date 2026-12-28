import { AI_REASONS, AiUnavailableError } from '../ai-unavailable.error.js';
import { type CompleteRequest, ModelClient, type ModelMessage, type ModelStreamEvent, type ModelToolCall, type ModelUsage, type StreamRequest } from '../model-client.js';

export interface ScriptedTurn {
  text?: string;
  toolCalls?: ModelToolCall[];
  failure?: Error;
}

const ONE_TOKEN_EACH_WAY: ModelUsage = { inputTokens: 1, outputTokens: 1 };

export class ScriptedModelClient extends ModelClient {
  turns: ScriptedTurn[] = [];
  completions: (string | Error)[] = [];
  readonly completeCalls: CompleteRequest[] = [];
  readonly streamCalls: StreamRequest[] = [];
  exhaustion: Error | undefined;

  constructor(private readonly usage = ONE_TOKEN_EACH_WAY) {
    super();
  }

  get calls(): ModelMessage[][] {
    return this.streamCalls.map((request) => request.messages);
  }

  async complete(request: CompleteRequest): Promise<{ content: string; usage: ModelUsage }> {
    this.completeCalls.push(request);
    refuseIfAborted(request.signal);
    const reply = this.completions.shift() ?? this.exhausted('completion');
    if (reply instanceof Error) throw reply;
    return { content: reply, usage: this.usage };
  }

  async *stream(request: StreamRequest): AsyncIterable<ModelStreamEvent> {
    this.streamCalls.push({ ...request, messages: [...request.messages] });
    refuseIfAborted(request.signal);
    const { text = '', toolCalls = [], failure } = this.turns.shift() ?? this.exhausted('turn');
    if (text) yield { type: 'text', delta: text };
    if (failure) throw failure;
    yield { type: 'end', content: text, toolCalls, usage: this.usage };
  }

  private exhausted(kind: 'completion' | 'turn'): never {
    this.exhaustion = new Error(`ScriptedModelClient: no scripted ${kind} left`);
    throw this.exhaustion;
  }
}

function refuseIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new AiUnavailableError(AI_REASONS.streamEndedEarly);
}
