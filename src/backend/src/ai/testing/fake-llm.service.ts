import { Clock } from '../../config/clock.js';
import { AI_REASONS, AiUnavailableError } from '../ai-unavailable.error.js';
import { type CostGuard, GatewayLlmService } from '../gateway-llm.service.js';
import type { ChatEvent, ChatRequest } from '../llm.service.js';
import type { CompleteRequest, ModelToolCall } from '../model-client.js';
import { ScriptedModelClient, type ScriptedTurn } from './scripted-model-client.js';

export type ToolStep = { tool: string; args: unknown };
type FakeChatStep = { text: string; failure?: Error } | ToolStep;

export const noGuard: CostGuard = { reserve: async () => 'not-counted', finish: async () => undefined, release: async () => undefined };
const FAKE_CONFIG = { structuredModel: 'fake-structured', chatModel: 'fake-chat', dailyCallsPerUser: 1 };

export class FakeLlmService extends GatewayLlmService {
  readonly chatCalls: ChatRequest[] = [];
  private readonly chatScripts: ScriptedTurn[][] = [];
  private failure?: Error;

  constructor(private readonly model = new ScriptedModelClient()) {
    super(model, noGuard, FAKE_CONFIG, new Clock());
  }

  get structuredCalls(): CompleteRequest[] {
    return this.model.completeCalls;
  }

  replyChat(...steps: FakeChatStep[]): this {
    this.chatScripts.push(turnsOf(steps));
    return this;
  }

  failWith(reason: string = AI_REASONS.unavailable): this {
    this.failure = new AiUnavailableError(reason);
    return this;
  }

  override async *chat(request: ChatRequest): AsyncIterable<ChatEvent> {
    this.chatCalls.push(request);
    this.model.turns = this.failure ? [{ failure: this.failure }] : (this.chatScripts.shift() ?? []);
    try {
      yield* super.chat(request);
    } catch (error) {
      throw this.model.exhaustion ?? error;
    }
  }
}

function turnsOf(steps: FakeChatStep[]): ScriptedTurn[] {
  const turns: (ScriptedTurn & { toolCalls: ModelToolCall[] })[] = [];
  steps.forEach((step, index) => {
    if ('text' in step) {
      turns.push({ ...step, toolCalls: [] });
      return;
    }
    if (turns.length === 0) turns.push({ toolCalls: [] });
    turns.at(-1)!.toolCalls.push({ id: `call-${index}`, name: step.tool, arguments: JSON.stringify(step.args) });
  });
  return turns;
}
