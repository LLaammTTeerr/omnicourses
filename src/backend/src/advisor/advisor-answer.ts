import { z } from 'zod';
import { ADVISOR_BADGE, type AdvisorLanguage, FIXED_REPLIES, PROMPT_VERSION } from './advisor-prompt.js';
import type { PublishedGuide } from './advisor-sources.js';
import type { TurnEvidence } from './advisor-tools.js';
import { type EngineFact, graduationSummary, planLines, type PlanRef, planRefsOf, renderFact } from './engine-facts.js';
import { type ExplanationReason, guardExplanation } from './explanation-guard.js';
import type { ClauseIndex, IndexedClause } from './retrieval/clause-index.js';

export const REFUSALS = ['off_topic', 'cannot_act', 'no_disclosure', 'needs_consent', 'no_source'] as const;
export type Refusal = (typeof REFUSALS)[number];

export const MAX_PASSAGES = 5;
export const MAX_FACTS = 12;
export const MAX_GUIDES = 2;

export const ModelAnswerSchema = z.strictObject({
  refusal: z.enum(REFUSALS).nullable(),
  passageIds: z.array(z.string().max(120)).max(MAX_PASSAGES),
  engineFacts: z.array(z.string().max(120)).max(MAX_FACTS),
  guideIds: z.array(z.string().max(120)).max(MAX_GUIDES),
  explanation: z.string().max(4000).nullable(),
});
export type ModelAnswer = z.infer<typeof ModelAnswerSchema>;

const CLOSING_FENCE = '\n```';
const FENCED_ANSWER = /^```(?:json)?\s*\n([\s\S]*)\n```$/;

export function parseModelAnswer(text: string): ModelAnswer | undefined {
  const trimmed = text.trim();
  const fenced = trimmed.endsWith(CLOSING_FENCE) ? FENCED_ANSWER.exec(trimmed) : null;
  const body = (fenced ? fenced[1]! : trimmed).trim();
  if (!body.startsWith('{') || !body.endsWith('}')) return undefined;
  try {
    const parsed = ModelAnswerSchema.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export type SegmentKind = 'engine' | 'passage' | 'guide' | 'explanation' | 'notice';

export interface Citation {
  id: string;
  label: string;
  document: string;
  pages: number[];
}

export interface GuideLink {
  id: string;
  version: number;
  outOfDate: boolean;
}

export interface Segment {
  kind: SegmentKind;
  text: string;
  citation: Citation | null;
  guide?: GuideLink;
  plans?: PlanRef[];
}

export type AdvisorOutcome = 'answered' | 'partial' | 'replaced' | 'off_topic' | 'needs_consent';

export type AnswerReason =
  | ExplanationReason
  | 'unparseable'
  | 'unknown_passage'
  | 'unknown_fact'
  | 'unknown_guide'
  | 'unanchored_explanation'
  | 'tool_limit'
  | 'consent_withdrawn'
  | 'contradictory_refusal';

export interface AdvisorAnswer {
  outcome: AdvisorOutcome;
  segments: Segment[];
  badge: string;
  reasons: AnswerReason[];
  promptVersion: string;
}

const REFUSAL_TEXT: Record<Refusal, keyof typeof FIXED_REPLIES> = {
  off_topic: 'offTopic',
  cannot_act: 'cannotAct',
  no_disclosure: 'noDisclosure',
  needs_consent: 'needsConsent',
  no_source: 'noSource',
};

export const notice = (text: string): Segment => ({ kind: 'notice', text, citation: null });

export function passageSegment(c: IndexedClause): Segment {
  return { kind: 'passage', text: c.text, citation: { id: c.id, label: c.label, document: c.documentShortName, pages: c.pages } };
}

export function guideSegment(guide: PublishedGuide, language: AdvisorLanguage): Segment {
  const text = guide.texts[language] ?? Object.values(guide.texts).find((t) => t !== undefined)!;
  return { kind: 'guide', text: text.title, citation: null, guide: { id: guide.id, version: text.version, outOfDate: text.outOfDate } };
}

function engineSegment(fact: EngineFact, language: AdvisorLanguage): Segment {
  const plans = planRefsOf(fact);
  return { kind: 'engine', text: renderFact(fact, language), citation: null, ...(plans.length > 0 && { plans }) };
}

export function answer(outcome: AdvisorOutcome, segments: Segment[], language: AdvisorLanguage, reasons: AnswerReason[] = []): AdvisorAnswer {
  return { outcome, segments, badge: ADVISOR_BADGE[language], reasons, promptVersion: PROMPT_VERSION };
}

export interface AssembleInput {
  text: string;
  language: AdvisorLanguage;
  evidence: TurnEvidence;
  index: ClauseIndex;
  canary: string;
  instructions: string;
  toolNames: string[];
  lead?: Segment[];
  consented: boolean;
  toolLimit?: boolean;
}

const REFUSALS_WITHOUT_GUIDE_NOTICE: readonly Refusal[] = ['off_topic', 'cannot_act', 'no_disclosure'];

export const isRecordFact = (f: EngineFact): boolean => f.kind !== 'course';
const PLAN_FACT_PREFIX = 'plan:';
const GRADUATION_ID = 'audit:graduation';
const ENGINE_GAP_IDS = ['audit:unavailable', 'plan:unavailable'];

function ruleResultsBeside(evidence: TurnEvidence, picked: readonly string[]): EngineFact[] {
  const graduation = evidence.facts.get(GRADUATION_ID);
  const gaps = ENGINE_GAP_IDS.filter((id) => evidence.facts.has(id) && !picked.includes(id)).map((id) => evidence.facts.get(id)!);
  const planIds = [...evidence.facts.keys()].filter((id) => id.startsWith(PLAN_FACT_PREFIX) && !ENGINE_GAP_IDS.includes(id));
  const plans = planLines(planIds.filter((id) => !picked.includes(id)).map((id) => evidence.facts.get(id)!));
  return [
    ...(graduation?.kind === 'graduation' && !picked.includes(GRADUATION_ID) ? [graduationSummary(graduation.graduation)] : []),
    ...gaps,
    ...plans,
  ];
}

export function assembleAnswer(input: AssembleInput): AdvisorAnswer {
  const { language, evidence } = input;
  const lead = input.lead ?? [];
  const noGuide = evidence.searchedGuides && evidence.guides.size === 0 ? [notice(FIXED_REPLIES.noGuide[language])] : [];
  const fallback = (reasons: AnswerReason[]) =>
    answer(
      'replaced',
      [...lead, notice(FIXED_REPLIES.ungrounded[language]), ...[...evidence.clauses.values()].slice(0, MAX_PASSAGES).map(passageSegment), ...noGuide],
      language,
      reasons,
    );

  if (input.toolLimit) return fallback(['tool_limit']);
  const model = parseModelAnswer(input.text);
  if (!model) return fallback(['unparseable']);

  const reasons = new Set<AnswerReason>();
  const passages = [...new Set(model.passageIds.map((id) => id.trim()))].flatMap((id) => {
    const clause = evidence.clauses.get(id);
    if (!clause) reasons.add('unknown_passage');
    return clause ? [clause] : [];
  });
  const guides = [...new Set(model.guideIds.map((id) => id.trim()))].flatMap((id) => {
    const guide = evidence.guides.get(id);
    if (!guide) reasons.add('unknown_guide');
    return guide ? [guide] : [];
  });
  const factIds = [...new Set(model.engineFacts.map((id) => id.trim()))].filter((id) => {
    if (!evidence.facts.has(id)) reasons.add('unknown_fact');
    return evidence.facts.has(id);
  });
  let facts = factIds.map((id) => evidence.facts.get(id)!);
  if (facts.some(isRecordFact)) facts = [...facts, ...ruleResultsBeside(evidence, factIds)];
  if (!input.consented && facts.some(isRecordFact)) {
    facts = facts.filter((f) => !isRecordFact(f));
    reasons.add('consent_withdrawn');
  }

  let explanation: string | null = null;
  const tainted = reasons.size > 0;
  if (model.explanation !== null && model.explanation.trim()) {
    const verdict = guardExplanation({
      explanation: model.explanation,
      language,
      shownPassageIds: new Set(passages.map((p) => p.id)),
      index: input.index,
      canary: input.canary,
      instructions: input.instructions,
      toolNames: input.toolNames,
    });
    for (const r of verdict.reasons) reasons.add(r);
    if (verdict.text !== null && !tainted) {
      if (passages.length || facts.length) explanation = verdict.text;
      else reasons.add('unanchored_explanation');
    }
  }

  let refusal = model.refusal;
  const contradicted =
    (refusal === 'no_source' && (passages.length > 0 || facts.length > 0)) || (refusal === 'needs_consent' && (input.consented || facts.some(isRecordFact)));
  if (contradicted) {
    refusal = null;
    reasons.add('contradictory_refusal');
  }

  const segments: Segment[] = [...lead];
  if (refusal) segments.push(notice(FIXED_REPLIES[REFUSAL_TEXT[refusal]][language]));
  for (const f of facts) segments.push(engineSegment(f, language));
  for (const p of passages) segments.push(passageSegment(p));
  for (const g of guides) segments.push(guideSegment(g, language));
  if (!refusal || !REFUSALS_WITHOUT_GUIDE_NOTICE.includes(refusal)) segments.push(...noGuide);
  if (explanation !== null) segments.push({ kind: 'explanation', text: explanation, citation: null });

  const shown = !!refusal || facts.length > 0 || passages.length > 0 || guides.length > 0;
  if (!shown) return fallback([...reasons]);
  if (reasons.size && model.explanation !== null && explanation === null) segments.push(notice(FIXED_REPLIES.explanationWithheld[language]));
  return answer(reasons.size ? 'partial' : 'answered', segments, language, [...reasons]);
}
