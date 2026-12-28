import { computed, onScopeDispose, reactive, shallowRef } from 'vue';
import { byField, failureKind, HttpError } from '../api.js';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { creditsProblem, goalAnswers, goalDraft } from '../onboarding/answers.js';
import { NO_INTERNSHIP, NOT_STARTED, type Onboarding } from '../onboarding/api.js';
import { useOnboarding } from '../onboarding/store.js';
import { goalTerms, termKey, type Term } from '../terms.js';
import { GENERATOR_UNAVAILABLE_CODES, generatePlan, type CreatePlanBody, type GeneratedPlan, type GeneratePlanBody, type GeneratorUnavailableCode, type PlanTerm } from './api.js';
import { compareTerms, termsBetween } from './board.js';
import type { GeneratorMessages } from './generator-messages.js';

const GOAL_FIELDS = {
  targetGraduationTerm: 'graduation',
  creditsPerTerm: 'credits',
  internshipTerm: 'internship',
} as const;

type GoalField = keyof typeof GOAL_FIELDS;
type GoalInput = (typeof GOAL_FIELDS)[GoalField];
type ErrorText = Pick<GeneratorMessages, 'invalid' | 'invalidTerm' | 'creditsProblems' | 'termWindow' | 'overlappingCourses' | 'unknownCourse'>;

export type GenerateFailure =
  | { kind: 'validation'; fields: Partial<Record<GoalInput, string[]>>; other: string[] }
  | { kind: 'unavailable'; code: GeneratorUnavailableCode }
  | { kind: 'retry' };

export function generatorDraft(answers: Onboarding, now = new Date()) {
  const draft = goalDraft(answers);
  const allowed = new Set(goalTerms(now).map(termKey));
  return {
    ...draft,
    graduation: allowed.has(draft.graduation) ? draft.graduation : '',
    internship: draft.internship === NO_INTERNSHIP || allowed.has(draft.internship) ? draft.internship : '',
  };
}

export function termsAfterTarget(target: Term | null, estimate: Term | null): number {
  return target && estimate && compareTerms(estimate, target) > 0 ? termsBetween(target, estimate).length - 1 : 0;
}

export const generatedTerms = ({ terms }: GeneratedPlan): PlanTerm[] =>
  terms.map(({ term, placements }) => ({ term, placements: placements.map(({ reason: _reason, ...placement }) => placement) }));

export function generatedPlanBody(plan: GeneratedPlan, name: string): CreatePlanBody {
  const { programCode, cohortYear } = plan;
  return { name, programCode, cohortYear, terms: generatedTerms(plan) };
}

const goalField = (key: string): GoalInput | undefined => (Object.hasOwn(GOAL_FIELDS, key) ? GOAL_FIELDS[key as GoalField] : undefined);

function validationMessage(field: GoalInput | undefined, rule: unknown, text: ErrorText): string {
  if (rule === 'inGoalTermWindow') return text.termWindow;
  if (rule === 'notInCoursesToTake') return text.overlappingCourses;
  if (field === 'credits') return rule === 'max' ? text.creditsProblems.tooLarge : text.creditsProblems.whole;
  return field ? text.invalidTerm[field] : text.invalid;
}

interface Refusal {
  field: GoalInput | undefined;
  rule: unknown;
}

const REFUSED_WITHOUT_FIELD: Refusal = { field: undefined, rule: null };

function refusalsIn(error: HttpError): Refusal[] {
  const fieldErrors = error.body?.fieldErrors;
  if (Array.isArray(fieldErrors) && fieldErrors.length)
    return fieldErrors.filter((entry) => typeof entry?.field === 'string').map(({ field, rule }) => ({ field: goalField(field.split('.')[0]!), rule }));
  const { fields, other } = byField(error.details, Object.keys(GOAL_FIELDS) as GoalField[]);
  return [...Object.keys(fields).map((name) => ({ field: goalField(name), rule: null })), ...other.map(() => REFUSED_WITHOUT_FIELD)];
}

function validationErrors(error: HttpError, text: ErrorText): GenerateFailure {
  if (error.code === 'unknown_course') return { kind: 'validation', fields: {}, other: [text.unknownCourse] };
  const fields: Partial<Record<GoalInput, string[]>> = {};
  const other: string[] = [];
  const refusals = refusalsIn(error);
  for (const { field, rule } of refusals.length ? refusals : [REFUSED_WITHOUT_FIELD]) {
    const message = validationMessage(field, rule, text);
    const messages = field ? (fields[field] ??= []) : other;
    if (!messages.includes(message)) messages.push(message);
  }
  return { kind: 'validation', fields, other };
}

export function classifyGeneration(error: unknown, text: ErrorText): GenerateFailure | null {
  const kind = failureKind(error);
  if (kind === 'unauthorized' || kind === 'aborted') return null;
  if (error instanceof HttpError) {
    if (kind === 'invalid') return validationErrors(error, text);
    if (kind === 'conflict') {
      const code = GENERATOR_UNAVAILABLE_CODES.find((value) => value === error.code);
      if (code) return { kind: 'unavailable', code };
    }
  }
  return { kind: 'retry' };
}

export function useGenerator(errorText: () => ErrorText) {
  const onboarding = useOnboarding();
  const draft = reactive(goalDraft(NOT_STARTED));
  const answers = useAsyncLoad('the onboarding answers for the plan generator', async () => {
    const saved = await onboarding.load({ confirmed: true });
    const prefilled = generatorDraft(saved);
    Object.assign(draft, prefilled);
    return { clearedTarget: prefilled.graduation ? null : saved.targetGraduationTerm };
  });
  const submitted = shallowRef<GeneratePlanBody | null>(null);
  const preview = shallowRef<GeneratedPlan | null>(null);
  const requestError = shallowRef<unknown>(null);
  const failure = computed(() => requestError.value === null ? null : classifyGeneration(requestError.value, errorText()));
  const active = shallowRef<AbortController | null>(null);
  const planning = computed(() => active.value !== null);

  async function run(body: GeneratePlanBody): Promise<void> {
    if (active.value) return;
    const controller = new AbortController();
    active.value = controller;
    requestError.value = null;
    submitted.value = body;
    try {
      const result = await generatePlan(body, controller.signal);
      if (active.value === controller) preview.value = result;
    } catch (error) {
      if (active.value !== controller) return;
      requestError.value = error;
      if (failure.value?.kind === 'retry') reportFailure('Generating a plan', error);
    } finally {
      if (active.value === controller) active.value = null;
    }
  }

  function submit(): Promise<void> | undefined {
    if (creditsProblem(draft.credits)) return;
    return run({ ...goalAnswers(draft), coursesToTake: [], coursesToAvoid: [] });
  }

  function cancel(): void {
    const controller = active.value;
    active.value = null;
    controller?.abort();
  }

  onScopeDispose(cancel);
  return { answers, draft, failure, planning, preview, submitted, submit, cancel };
}
