import { computed, ref, type Ref } from 'vue';
import { reportFailure } from '../async-load.js';
import { fetchPrograms } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { createCohort, fetchCohort, fetchCohorts, updateCohort, updateProgram, type CohortDetails, type CohortRef } from './api.js';
import type { Scope } from './course-links.js';
import { CURRICULUM_ADMIN_ERROR_CODES } from './error-codes.js';
import {
  COHORT_FIELDS,
  cohortChanges,
  cohortMatches,
  newCohortBody,
  PROGRAM_FIELDS,
  programChanges,
  programMatches,
  type CohortValues,
  type ProgramValues,
  type SavedProgram,
} from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import { describeProblem, type ProblemView } from './problem.js';
import type { useProgramPicker } from './store.js';
import { useAdminDialog, type WriteOutcome } from './write.js';

type ProgramAsk =
  | { type: 'program'; programId: string; saved: SavedProgram }
  | { type: 'add-cohort'; programId: string; programCode: string }
  | { type: 'edit-cohort'; ref: CohortRef; programCode: string; saved: CohortDetails };

interface ProgramDialogOptions {
  picker: Pick<ReturnType<typeof useProgramPicker>, 'program' | 'picked' | 'loadPrograms'>;
  scope: Readonly<Ref<Scope | null>>;
  notice: Ref<boolean>;
  showSaved: () => Promise<void>;
}

export function useProgramDialogs(options: ProgramDialogOptions) {
  const { picker, scope, notice, showSaved } = options;
  const { program, picked, loadPrograms } = picker;
  const toast = useToast();
  const m = useMessages(ADMIN_MESSAGES);
  const programForm = useAdminDialog<ProgramAsk>({ fallback: 'cohort-add', notice });
  const { dialog: programDialog, writes: programWrites, busy: programBusy } = programForm;
  const detailsFailed = ref<string | null>(null);
  const opening = ref(false);

  async function readProgram(code: string): Promise<SavedProgram | null> {
    const { programs } = await fetchPrograms();
    return programs.find((item) => item.code === code) ?? null;
  }

  async function openProgramDialog(load: () => Promise<ProgramAsk | null>, from: Event, failed: string): Promise<void> {
    if (opening.value || programBusy.value) return;
    programForm.rememberOpener(from);
    detailsFailed.value = null;
    notice.value = false;
    opening.value = true;
    try {
      const next = await load();
      programWrites.clear();
      if (next) programForm.open(next);
      else detailsFailed.value = failed;
    } catch (e) {
      if (!reportFailure('Loading the details to edit', e)) return;
      detailsFailed.value = failed;
    } finally {
      opening.value = false;
    }
  }

  function editProgram(from: Event): void {
    const of = program.value;
    if (!of) return;
    void openProgramDialog(
      async () => {
        const saved = await readProgram(of.code);
        return saved && { type: 'program', programId: of.id, saved };
      },
      from,
      m.value.programs.programLoadFailed,
    );
  }

  function addCohort(from: Event): void {
    const of = program.value;
    if (!of) return;
    void openProgramDialog(async () => ({ type: 'add-cohort', programId: of.id, programCode: of.code }), from, '');
  }

  function editCohort(from: Event): void {
    const of = scope.value;
    if (!of) return;
    void openProgramDialog(
      async () => ({ type: 'edit-cohort', ref: of.ref, programCode: of.programCode, saved: await fetchCohort(of.ref) }),
      from,
      m.value.programs.cohortLoadFailed,
    );
  }

  const closeProgramDialog = programForm.close;
  const cancelProgramDialog = programForm.cancel;

  async function finishProgram(result: WriteOutcome<unknown>, saved: string, after?: () => void): Promise<void> {
    await programForm.finish(result, saved, {
      before: async () => {
        await loadPrograms(true);
        after?.();
      },
    });
  }

  async function saveProgramDetails(values: ProgramValues): Promise<void> {
    const current = programDialog.value;
    if (current?.type !== 'program') return;
    const { programId, saved } = current;
    const body = programChanges(saved, values);
    if (Object.keys(body).length === 0) {
      await closeProgramDialog();
      toast.show(m.value.programs.noChange);
      return;
    }
    const result = await programWrites.send(
      () => updateProgram(programId, body),
      async () => {
        const found = await readProgram(saved.code);
        return found !== null && programMatches(found, values);
      },
      body,
    );
    await finishProgram(result, m.value.programs.programSaved(saved.code));
  }

  async function saveCohort(values: CohortValues): Promise<void> {
    const current = programDialog.value;
    if (current?.type === 'edit-cohort') {
      const { ref: at, saved } = current;
      const body = cohortChanges(saved, values);
      if (Object.keys(body).length === 0) {
        await closeProgramDialog();
        toast.show(m.value.programs.noChange);
        return;
      }
      const result = await programWrites.send(
        () => updateCohort(at, body),
        async () => cohortMatches(await fetchCohort(at), values),
        body,
      );
      if (result.outcome === 'saved' || result.outcome === 'confirmed') await showSaved();
      await finishProgram(result, m.value.programs.cohortSaved(saved.cohortYear));
      return;
    }
    if (current?.type !== 'add-cohort') return;
    const { programId } = current;
    let created: string | null = null;
    const body = newCohortBody(values);
    const result = await programWrites.send(
      () => createCohort(programId, body),
      async () => {
        const { cohorts } = await fetchCohorts(programId);
        created = cohorts.find((item) => cohortMatches(item, values, true))?.id ?? null;
        return created !== null;
      },
      body,
    );
    if (result.outcome === 'saved') created = result.value.id;
    await finishProgram(result, m.value.programs.cohortCreated(values.cohortYear.trim()), () => {
      if (created) picked.value = { programId, curriculumId: created };
    });
  }

  async function recheckProgram(): Promise<void> {
    const result = await programWrites.recheck();
    if (result?.outcome === 'confirmed') await finishProgram(result, '');
  }

  const programProblem = computed<ProblemView<(typeof PROGRAM_FIELDS)[number]> | null>(() => {
    if (programDialog.value?.type !== 'program' || !programWrites.problem.value) return null;
    return describeProblem(programWrites.problem.value, m.value, PROGRAM_FIELDS, m.value.programs.fields);
  });
  const cohortProblem = computed<ProblemView<(typeof COHORT_FIELDS)[number]> | null>(() => {
    if (!programDialog.value || programDialog.value.type === 'program' || !programWrites.problem.value) return null;
    const problem = describeProblem(programWrites.problem.value, m.value, COHORT_FIELDS, m.value.programs.cohortFields);
    return problem.code === CURRICULUM_ADMIN_ERROR_CODES.duplicateCode ? { ...problem, text: m.value.programs.duplicateCohortCode } : problem;
  });

  return {
    programDialog,
    programBusy,
    detailsFailed,
    opening,
    editProgram,
    addCohort,
    editCohort,
    cancelProgramDialog,
    saveProgramDetails,
    saveCohort,
    recheckProgram,
    programProblem,
    cohortProblem,
  };
}
