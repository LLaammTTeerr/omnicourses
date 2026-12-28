import { defineStore, storeToRefs } from 'pinia';
import { computed, ref, shallowRef, watch } from 'vue';
import type { LocationQuery } from 'vue-router';
import { newestOnly, reportFailure } from '../async-load.js';
import { useAdminAccess } from './access.js';
import { fetchAdminPrograms, type AdminProgram } from './api.js';

interface ProgramPick {
  programId: string | null;
  curriculumId: string | null;
}

const useAdminScope = defineStore('admin-scope', () => ({ picked: ref<ProgramPick | null>(null) }));

export function askedScope(query: LocationQuery): ProgramPick {
  const idIn = (value: LocationQuery[string] | undefined) => (typeof value === 'string' ? value : null);
  return { programId: idIn(query.program), curriculumId: idIn(query.cohort) };
}

export function useProgramPicker(what: string, initial: ProgramPick | null = null) {
  const programList = shallowRef<AdminProgram[] | null>(null);
  const programsStatus = ref<'idle' | 'loading' | 'loaded' | 'failed'>('idle');
  const newest = newestOnly();

  async function loadPrograms(quiet = false): Promise<void> {
    const isNewest = newest.start();
    if (!quiet) {
      programList.value = null;
      programsStatus.value = 'loading';
    }
    try {
      const { programs } = await fetchAdminPrograms();
      if (!isNewest()) return;
      programList.value = programs;
      programsStatus.value = 'loaded';
    } catch (e) {
      if (!isNewest() || !reportFailure(`Loading ${what}`, e)) return;
      if (!quiet) programsStatus.value = 'failed';
    }
  }

  const { picked } = storeToRefs(useAdminScope());
  if (initial?.programId) picked.value = initial;
  const program = computed(() => {
    const list = programList.value ?? [];
    return list.find((item) => item.id === picked.value?.programId) ?? list[0] ?? null;
  });
  const cohort = computed(() => program.value?.curricula.find((item) => item.id === picked.value?.curriculumId) ?? program.value?.curricula[0] ?? null);
  return { programList, programsStatus, loadPrograms, picked, program, cohort };
}

export function reloadProgramsOnGrantChange(picker: Pick<ReturnType<typeof useProgramPicker>, 'programList' | 'programsStatus' | 'loadPrograms'>) {
  const access = useAdminAccess();
  const grantedIds = computed(() => (access.grants?.programs ?? []).map((grant) => grant.programId).sort().join());
  const listedIds = computed(() => (picker.programList.value ?? []).map((item) => item.id).sort().join());
  watch([grantedIds, () => access.refusal], () => {
    if (!access.refusal && access.grants && picker.programsStatus.value === 'loaded' && grantedIds.value !== listedIds.value) void picker.loadPrograms(true);
  });
}
