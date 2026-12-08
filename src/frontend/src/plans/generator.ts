import { onScopeDispose, reactive, ref, shallowRef } from 'vue';
import { byField, failureKind, HttpError } from '../api.js';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { creditsProblem, goalAnswers, goalDraft } from '../onboarding/answers.js';
import { NO_INTERNSHIP, NOT_STARTED, type Onboarding } from '../onboarding/api.js';
import { useOnboarding } from '../onboarding/store.js';
import { goalTerms, termKey, type Term } from '../terms.js';
import { GENERATOR_UNAVAILABLE_CODES, generatePlan, type CreatePlanBody, type GeneratedPlan, type GeneratePlanBody, type GeneratorUnavailableCode } from './api.js';
import { compareTerms, termsBetween } from './board.js';

const GOAL_FIELDS = {
  targetGraduationTerm: 'graduation',
  creditsPerTerm: 'credits',
  internshipTerm: 'internship',
} as const;

type GoalField = keyof typeof GOAL_FIELDS;
type GoalInput = (typeof GOAL_FIELDS)[GoalField];
type ErrorText = { invalid: string; termWindow: string; overlappingCourses: string; unknownCourse: string };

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

export function generatedPlanBody(plan: GeneratedPlan, name: string): CreatePlanBody {
  const { programCode, cohortYear, terms } = plan;
  return {
    name,
    programCode,
    cohortYear,
    terms: terms.map(({ term, placements }) => ({ term, placements: placements.map(({ reason: _reason, ...placement }) => placement) })),
  };
}

const goalField = (key: string): GoalInput | undefined => (Object.hasOwn(GOAL_FIELDS, key) ? GOAL_FIELDS[key as GoalField] : undefined);

function validationErrors(error: HttpError, text: ErrorText): GenerateFailure {
  const fields: Partial<Record<GoalInput, string[]>> = {};
  const other: string[] = [];
  if (error.code === 'unknown_course') return { kind: 'validation', fields, other: [text.unknownCourse] };

  const fieldErrors = error.body?.fieldErrors;
  if (Array.isArray(fieldErrors) && fieldErrors.length) {
    for (const entry of fieldErrors) {
      if (typeof entry?.field !== 'string' || typeof entry.message !== 'string') continue;
      const field = goalField(entry.field.split('.')[0]!);
      const message = entry.rule === 'inGoalTermWindow' ? text.termWindow : entry.rule === 'notInCoursesToTake' ? text.overlappingCourses : entry.message;
      if (field) (fields[field] ??= []).push(message);
      else other.push(message);
    }
  } else {
    const fallback = byField(error.details, Object.keys(GOAL_FIELDS) as GoalField[]);
    for (const [field, messages] of Object.entries(fallback.fields)) fields[goalField(field)!] = messages;
    other.push(...fallback.other);
  }
  if (!Object.keys(fields).length && !other.length) other.push(text.invalid);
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
    Object.assign(draft, generatorDraft(await onboarding.load()));
  });
  const submitted = shallowRef<GeneratePlanBody | null>(null);
  const preview = shallowRef<GeneratedPlan | null>(null);
  const failure = shallowRef<GenerateFailure | null>(null);
  const planning = ref(false);
  let active: AbortController | null = null;

  async function run(body: GeneratePlanBody): Promise<void> {
    if (active) return;
    const controller = new AbortController();
    active = controller;
    planning.value = true;
    failure.value = null;
    submitted.value = body;
    try {
      const result = await generatePlan(body, controller.signal);
      if (active === controller) preview.value = result;
    } catch (error) {
      if (active !== controller) return;
      failure.value = classifyGeneration(error, errorText());
      if (failure.value?.kind === 'retry') reportFailure('Generating a plan', error);
    } finally {
      if (active === controller) {
        active = null;
        planning.value = false;
      }
    }
  }

  function submit(): Promise<void> | undefined {
    if (creditsProblem(draft.credits)) return;
    return run({ ...goalAnswers(draft), coursesToTake: [], coursesToAvoid: [] });
  }

  function retry(): Promise<void> | undefined {
    if (submitted.value) return run(submitted.value);
  }

  function cancel(): void {
    const controller = active;
    active = null;
    planning.value = false;
    controller?.abort();
  }

  onScopeDispose(cancel);
  return { answers, draft, failure, planning, preview, submitted, submit, retry, cancel };
}
