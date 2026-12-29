import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import { mayHaveTakenEffect } from '../api.js';
import type { CurriculumCourse } from '../curriculum/api.js';
import { courseName as nameIn } from '../curriculum/present.js';
import { useLocale } from '../locale.js';
import { fetchTranscript, isTranscriptChanged, saveTranscript, type Transcript } from './api.js';
import type { PastedRow } from './paste.js';
import { blankRow, canonicalRowSignature, countChanges, fromRow, MAX_ROWS, normalizeCode, rowChanges, toRow, type DraftRow, type TranscriptDiff } from './rows.js';

export interface AutoFilled {
  name?: string | undefined;
  credits?: string | undefined;
}

export interface AutoFillResult {
  courseName: string;
  credits: string;
  filled: AutoFilled | null;
}

type Typed = Pick<DraftRow, 'courseName' | 'credits'>;
type AutoFillSource = { name: string; credits: number };

const isBlank = (text: string): boolean => text.trim() === '';

function fillField(typed: string, next: string, previous: string | undefined): { text: string; filled: string | undefined } {
  if (isBlank(typed) || (previous !== undefined && typed === previous)) return { text: next, filled: next };
  return { text: typed, filled: previous };
}

function clearField(typed: string, previous: string | undefined): string {
  return previous !== undefined && typed === previous ? '' : typed;
}

export function autoFill(row: Typed, course: AutoFillSource | null, previous: AutoFilled | null): AutoFillResult {
  if (!course) {
    return { courseName: clearField(row.courseName, previous?.name), credits: clearField(row.credits, previous?.credits), filled: null };
  }
  const name = fillField(row.courseName, course.name, previous?.name);
  const credits = fillField(row.credits, String(course.credits), previous?.credits);
  const remembered = name.filled !== undefined || credits.filled !== undefined;
  return { courseName: name.text, credits: credits.text, filled: remembered ? { name: name.filled, credits: credits.filled } : null };
}

const snapshot = (list: readonly DraftRow[]): string => JSON.stringify(list.map(canonicalRowSignature).sort());

const copyRows = (list: readonly DraftRow[]): DraftRow[] => list.map((row) => ({ ...row }));

function withKnownKeys(saved: readonly DraftRow[], known: readonly DraftRow[]): DraftRow[] {
  const keys = new Map<string, number[]>();
  for (const row of known) {
    const signature = canonicalRowSignature(row);
    const sameContent = keys.get(signature) ?? [];
    sameContent.push(row.key);
    keys.set(signature, sameContent);
  }
  return saved.map((row) => ({ ...row, key: keys.get(canonicalRowSignature(row))?.shift() ?? row.key }));
}

function inOrderOf(reviewed: readonly DraftRow[], saved: readonly DraftRow[]): DraftRow[] {
  const places = new Map(reviewed.map((row, index) => [row.key, index]));
  const placeOf = (row: DraftRow) => places.get(row.key) ?? reviewed.length;
  return [...saved].sort((a, b) => placeOf(a) - placeOf(b));
}

export function useTranscriptDraft(curriculumCourses: Ref<ReadonlyMap<string, CurriculumCourse> | null>) {
  const locale = useLocale();
  const rows = ref<DraftRow[]>([]);
  const baseline = shallowRef<readonly DraftRow[]>([]);
  const savedState = computed(() => snapshot(baseline.value));
  const autoFilled = new WeakMap<DraftRow, AutoFilled>();
  let nextKey = 0;
  let version: Transcript['updatedAt'] = null;
  const unconfirmed = new Set<string>();

  const dirty = computed(() => snapshot(rows.value) !== savedState.value);
  const changes = computed(() => (dirty.value && baseline.value.length > 0 ? rowChanges(baseline.value, rows.value) : null));
  const diff = computed<TranscriptDiff | null>(() => changes.value && countChanges(changes.value));
  watch(dirty, (unsaved) => {
    if (!unsaved) unconfirmed.clear();
  });

  function rebase(saved: Transcript, known: readonly DraftRow[]): void {
    baseline.value = withKnownKeys(saved.rows.map((row) => fromRow(row, nextKey++)), known);
    version = saved.updatedAt;
    unconfirmed.clear();
  }

  function adoptSaved(saved: Transcript, keepReviewOrder = false): void {
    const reviewed = keepReviewOrder ? rows.value : [];
    rebase(saved, reviewed);
    baseline.value = inOrderOf(reviewed, baseline.value);
    cancel();
  }

  async function send(): Promise<Transcript | null> {
    try {
      return await saveTranscript(rows.value.map(toRow), version);
    } catch (e) {
      if (!isTranscriptChanged(e)) {
        if (mayHaveTakenEffect(e)) unconfirmed.add(snapshot(rows.value));
        throw e;
      }
    }
    const newest = await fetchTranscript();
    const isKnownHere = newest.updatedAt !== version && [savedState.value, ...unconfirmed].includes(snapshot(newest.rows.map(fromRow)));
    rebase(newest, baseline.value);
    if (!dirty.value) return newest;
    return isKnownHere ? send() : null;
  }

  function addBlankRow(): number {
    const row = blankRow(nextKey++, rows.value);
    rows.value.push(row);
    return row.key;
  }

  function remove(index: number): DraftRow[] {
    return rows.value.splice(index, 1);
  }

  function putBack(index: number, row: DraftRow): void {
    if (rows.value.length < MAX_ROWS) rows.value.splice(index, 0, row);
  }

  function cancel(): void {
    rows.value = copyRows(baseline.value);
  }

  const withKeys = (pasted: readonly PastedRow[]): DraftRow[] => pasted.map((row) => ({ key: nextKey++, ...row }));

  function appendPasted(pasted: readonly PastedRow[]): boolean {
    if (rows.value.length + pasted.length > MAX_ROWS) return false;
    rows.value.push(...withKeys(pasted));
    return true;
  }

  function replaceWithPasted(pasted: readonly PastedRow[]): boolean {
    if (pasted.length > MAX_ROWS) return false;
    rows.value = withKeys(pasted);
    return true;
  }

  function syncAutoFill(row: DraftRow): void {
    if (!curriculumCourses.value) return;
    const found = curriculumCourses.value.get(normalizeCode(row.courseCode));
    const course = found ? { name: nameIn(found, locale.lang), credits: found.credits } : null;
    const result = autoFill(row, course, autoFilled.get(row) ?? null);
    row.courseName = result.courseName;
    row.credits = result.credits;
    if (result.filled) autoFilled.set(row, result.filled);
    else autoFilled.delete(row);
  }

  return { rows, dirty, changes, diff, adoptSaved, send, addBlankRow, remove, putBack, cancel, appendPasted, replaceWithPasted, syncAutoFill };
}
