import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { AI_REASONS, AiUnavailableError } from '../ai/ai-unavailable.error.js';
import type { ChatMessage } from '../ai/llm.service.js';
import { LlmService } from '../ai/llm.service.js';
import { AdvisorConsentService } from './advisor-consent.service.js';
import { type AdvisorAnswer, answer, assembleAnswer, notice, parseModelAnswer, type Segment } from './advisor-answer.js';
import { type AdvisorLanguage, buildInstructions, FIXED_REPLIES, REDACTION_NOTICE } from './advisor-prompt.js';
import { AuditSource, CourseSource, GuideSource, PlanIssuesSource, RecordSource } from './advisor-sources.js';
import { advisorTools, TurnEvidence } from './advisor-tools.js';
import { redactPersonalData } from './redaction.js';
import type { ClauseIndex } from './retrieval/clause-index.js';
import { cleanInput } from './retrieval/text.js';
import { courseCodesAsked, gate } from './topic-gate.js';

export const CLAUSE_INDEX = Symbol('CLAUSE_INDEX');
export const ADVISOR_CANARY = Symbol('ADVISOR_CANARY');
export const ADVISOR_MAX_TOOL_CALLS = 8;
const CANARY_BYTES = 8;

export interface AskInput {
  language: AdvisorLanguage;
  messages: ChatMessage[];
}

@Injectable()
export class AdvisorService {
  private readonly logger = new Logger(AdvisorService.name);

  constructor(
    private readonly llm: LlmService,
    private readonly consent: AdvisorConsentService,
    @Inject(CLAUSE_INDEX) private readonly index: ClauseIndex,
    private readonly records: RecordSource,
    private readonly audits: AuditSource,
    private readonly planIssues: PlanIssuesSource,
    private readonly courses: CourseSource,
    private readonly guides: GuideSource,
    @Optional() @Inject(ADVISOR_CANARY) private readonly makeCanary: () => string = () => `OC-${randomBytes(CANARY_BYTES).toString('hex')}`,
  ) {}

  async ask(userId: string, input: AskInput, signal?: AbortSignal): Promise<AdvisorAnswer> {
    const { language } = input;
    const redacted = input.messages.map((m) => redactPersonalData(cleanInput(m.content)));
    const lead: Segment[] = redacted.some((r) => r.redacted) ? [notice(REDACTION_NOTICE[language])] : [];
    const consented = await this.consent.hasConsented(userId);
    const messages: ChatMessage[] = input.messages
      .map((m, i) => ({ role: m.role, content: redacted[i]!.text }))
      .filter((m) => consented || m.role === 'user');
    const userTurns = messages.filter((m) => m.role === 'user').map((m) => m.content);
    const decision = gate(this.index, userTurns, consented, await this.knownCourseCodes(userId, courseCodesAsked(userTurns), consented));
    if (decision.decision === 'off_topic') return answer('off_topic', [...lead, notice(FIXED_REPLIES.offTopic[language])], language);
    if (decision.decision === 'needs_consent') return answer('needs_consent', [...lead, notice(FIXED_REPLIES.needsConsent[language])], language);

    const evidence = new TurnEvidence();
    evidence.addClauses(decision.hits.map((h) => h.clause));
    const canary = this.makeCanary();
    const instructions = buildInstructions({ language, consented, clauses: [...evidence.clauses.values()], canary });
    const stillConsented = () => this.consent.hasConsented(userId);
    const tools = advisorTools(
      { index: this.index, records: this.records, audits: this.audits, planIssues: this.planIssues, courses: this.courses, guides: this.guides },
      userId,
      consented,
      evidence,
      stillConsented,
    );

    let text = '';
    const isUsable = (reply: string) => parseModelAnswer(reply) !== undefined;
    const events = this.llm.chat({ context: { userId, feature: 'advisor' }, instructions, messages, tools, maxToolCalls: ADVISOR_MAX_TOOL_CALLS, isUsable })[Symbol.asyncIterator]();
    const stop = () => void events.return?.()?.catch(() => undefined);
    signal?.addEventListener('abort', stop, { once: true });
    let toolLimit = false;
    try {
      if (signal?.aborted) stop();
      for (let r = await events.next(); !r.done && !signal?.aborted; r = await events.next()) if (r.value.type === 'done') text = r.value.text;
    } catch (error) {
      if (!(error instanceof AiUnavailableError && error.reason === AI_REASONS.toolLimit)) throw error;
      toolLimit = true;
    } finally {
      signal?.removeEventListener('abort', stop);
    }
    if (signal?.aborted) text = '';
    const stillConsentedNow = consented && (await stillConsented());
    const result = assembleAnswer({
      text,
      language,
      evidence,
      index: this.index,
      canary,
      instructions,
      toolNames: tools.map((t) => t.name),
      lead,
      consented: stillConsentedNow,
      toolLimit,
    });
    if (result.reasons.length) this.logger.warn(`Advisor answer ${result.outcome}: ${result.reasons.join(',')}`);
    return result;
  }

  private async knownCourseCodes(userId: string, asked: readonly string[], consented: boolean): Promise<ReadonlySet<string>> {
    const catalogued = await this.courses.inCatalogue(asked);
    const unknown = asked.filter((code) => !catalogued.has(code));
    if (!consented || !unknown.length) return catalogued;
    const own = new Set((await this.records.recordFor(userId)).courses.map((c) => c.code));
    return new Set([...catalogued, ...unknown.filter((code) => own.has(code))]);
  }
}
