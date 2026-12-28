import { shallowRef } from 'vue';
import { codePoints } from '../api.js';
import { reportFailure } from '../async-load.js';
import { termKey, type Term } from '../terms.js';
import { fetchScoreComponents, saveScoreComponents, type SavedScoreComponent, type ScoreComponent } from './api.js';
import { groupedBy, MAX_GRADE, normalizeCode } from './rows.js';

export const MAX_COMPONENTS = 8;
export const MAX_COMPONENT_NAME = 40;
export const WHOLE_WEIGHT = 100;
const SCORE_STEPS = 100;

export interface ComponentDraft {
  key: number;
  name: string;
  weight: string;
  score: string;
}
export type ComponentField = 'name' | 'weight' | 'score';

export const componentKey = (courseCode: string, term: Term): string => `${normalizeCode(courseCode)} ${termKey(term)}`;

export function parseWeight(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const weight = Number(trimmed);
  return weight >= 1 && weight <= WHOLE_WEIGHT ? weight : null;
}

export function parseScore(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,2}(?:[.,]\d{1,2})?$/.test(trimmed)) return null;
  const score = Number(trimmed.replace(',', '.'));
  return score <= MAX_GRADE ? score : null;
}

export const pointsOf = ({ weight, score }: Pick<ScoreComponent, 'weight' | 'score'>): number | null => (score === null ? null : (weight * Math.round(score * SCORE_STEPS)) / (WHOLE_WEIGHT * SCORE_STEPS));

export function sumOfPoints(components: readonly Pick<ScoreComponent, 'weight' | 'score'>[]): number | null {
  const scored = components.filter(({ score }) => score !== null);
  return scored.length === 0 ? null : scored.reduce((sum, { weight, score }) => sum + weight * Math.round(score! * SCORE_STEPS), 0) / (WHOLE_WEIGHT * SCORE_STEPS);
}

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export function wrongFields(draft: ComponentDraft, drafts: readonly ComponentDraft[]): ComponentField[] {
  const wrong: ComponentField[] = [];
  const name = draft.name.trim();
  if (name === '' || codePoints(name) > MAX_COMPONENT_NAME || drafts.some((other) => other.key !== draft.key && sameName(other.name, name))) wrong.push('name');
  if (parseWeight(draft.weight) === null) wrong.push('weight');
  if (draft.score.trim() !== '' && parseScore(draft.score) === null) wrong.push('score');
  return wrong;
}

export const weightSum = (drafts: readonly ComponentDraft[]): number => drafts.reduce((sum, { weight }) => sum + (parseWeight(weight) ?? 0), 0);

export const canSend = (drafts: readonly ComponentDraft[]): boolean => drafts.length === 0 || (weightSum(drafts) === WHOLE_WEIGHT && drafts.every((draft) => wrongFields(draft, drafts).length === 0));

export const toComponent = ({ name, weight, score }: ComponentDraft): ScoreComponent => ({ name: name.trim(), weight: parseWeight(weight) ?? 0, score: parseScore(score) });

export type ComponentsByCourse = ReadonlyMap<string, readonly ScoreComponent[]>;
export type SaveComponents = (courseCode: string, term: Term, components: ScoreComponent[]) => Promise<void>;

const inOrder = (components: readonly SavedScoreComponent[]): SavedScoreComponent[] => [...components].sort((a, b) => a.position - b.position);

export function useScoreComponents() {
  const byCourse = shallowRef<ComponentsByCourse | null>(null);

  async function load(): Promise<void> {
    try {
      const { components } = await fetchScoreComponents();
      byCourse.value = groupedBy(inOrder(components), ({ courseCode, termYear, termNumber }) => componentKey(courseCode, { year: termYear, number: termNumber }));
    } catch (e) {
      byCourse.value = null;
      reportFailure('Loading the component scores', e);
    }
  }

  const save: SaveComponents = async (courseCode, term, components) => {
    const saved = await saveScoreComponents(courseCode, term, components);
    byCourse.value = new Map(byCourse.value).set(componentKey(courseCode, term), inOrder(saved.components));
  };

  return { byCourse, load, save };
}
