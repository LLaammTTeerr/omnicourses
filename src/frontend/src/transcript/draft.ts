import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import { mayHaveTakenEffect } from '../api.js';
import type { CurriculumCourse } from '../curriculum/api.js';
import { courseName as nameIn } from '../curriculum/present.js';
import { useLocale } from '../locale.js';
import { fetchTranscript, isTranscriptChanged, saveTranscript, type Transcript } from './api.js';
import type { PastedRow } from './paste.js';
import { blankRow, canonicalRowSignature, diffRows, fromRow, MAX_ROWS, normalizeCode, toRow, type DraftRow } from './rows.js';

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

function asReviewed(saved: DraftRow[], reviewed: readonly DraftRow[]): DraftRow[] {
  const positions = new Map<string, number[]>();
  reviewed.forEach((row, index) => {
    const signature = canonicalRowSignature(row);
    const slots = positions.get(signature) ?? [];
    slots.push(index);
    positions.set(signature, slots);
  });
  return saved.map((row) => ({ row, index: positions.get(canonicalRowSignature(row))?.shift() ?? reviewed.length }))
    .sort((a, b) => a.index - b.index)
    .map(({ row, index }) => ({ ...row, key: reviewed[index]?.key ?? row.key }));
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
  const diff = computed(() => (dirty.value && baseline.value.length > 0 ? diffRows(baseline.value, rows.value) : null));
  watch(dirty, (unsaved) => {
    if (!unsaved) unconfirmed.clear();
  });

  function rebase(saved: Transcript, reviewed: readonly DraftRow[] = []): void {
    baseline.value = asReviewed(saved.rows.map((row) => fromRow(row, nextKey++)), reviewed);
    version = saved.updatedAt;
    unconfirmed.clear();
  }

  function adoptSaved(saved: Transcript, keepReviewOrder = false): void {
    rebase(saved, keepReviewOrder ? rows.value : []);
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

  function remove(index: number): void {
    rows.value.splice(index, 1);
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

  return { rows, dirty, diff, adoptSaved, send, addBlankRow, remove, cancel, appendPasted, replaceWithPasted, syncAutoFill };
}
