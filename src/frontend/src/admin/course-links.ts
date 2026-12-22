import { computed, nextTick, ref, shallowRef, type Ref } from 'vue';
import type { Curriculum, RequirementGroup } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { COMMON_ERROR_CODES } from './error-codes.js';
import { linkCourse, type CohortRef } from './api.js';
import { groupHas, LINK_FIELDS, storedCode } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import { describeProblem } from './problem.js';
import { stayWhileBusy, useWrites, type WriteOutcome } from './write.js';

export interface Scope {
  ref: CohortRef;
  programCode: string;
  cohortYear: number;
}

interface LateNote {
  tone: 'ok' | 'bad' | 'warn';
  text: string;
  items: string[];
}

interface CourseLinkOptions {
  scope: Readonly<Ref<Scope | null>>;
  openGroup: Readonly<Ref<RequirementGroup | null>>;
  openId: Readonly<Ref<string | null>>;
  stale: Ref<boolean>;
  notice: Ref<boolean>;
  readSaved: (of: Scope) => Promise<Curriculum>;
  onScreen: (of: Scope) => boolean;
  showSaved: () => Promise<void>;
}

export function useCourseLinks(options: CourseLinkOptions) {
  const { scope, openGroup, openId, stale, notice, readSaved, onScreen, showSaved } = options;
  const toast = useToast();
  const m = useMessages(ADMIN_MESSAGES);
  const text = computed(() => m.value.curriculum);
  const linkLabels = computed(() => ({ courseCode: text.value.linkLabel }));
  const linkWrites = useWrites();
  const late = shallowRef<LateNote | null>(null);

  stayWhileBusy(() => linkWrites.busy.value);

  function dropLinkProblem(): void {
    if (linkWrites.problem.value?.outcome === 'unknown') stale.value = true;
    linkWrites.clear();
  }

  async function focusCodeBox(): Promise<void> {
    await nextTick();
    document.getElementById('link-code')?.focus();
  }

  async function recheckLink(): Promise<void> {
    if ((await linkWrites.recheck())?.outcome !== 'confirmed') return;
    linkCode.value = '';
    notice.value = true;
    await focusCodeBox();
  }

  function lateNote(where: string, outcome: WriteOutcome<unknown>['outcome'], linked: string): LateNote | null {
    const problem = linkProblem.value;
    if (problem) return { tone: problem.tone, text: m.value.earlier(where, problem.text), items: [...(problem.fields.courseCode ?? []), ...problem.items] };
    if (outcome === 'saved') return { tone: 'ok', text: m.value.earlier(where, linked), items: [] };
    if (outcome === 'confirmed') return { tone: 'ok', text: m.value.earlier(where, m.value.problem.confirmed), items: [] };
    return null;
  }

  const linkCode = ref('');
  async function link(): Promise<void> {
    const [at, group, typed] = [scope.value, openGroup.value, linkCode.value];
    if (!at || !group || !typed.trim() || linkWrites.busy.value || stale.value) return;
    notice.value = false;
    late.value = null;
    const code = storedCode(typed);
    const result = await linkWrites.send(
      () => linkCourse(at.ref, group.id, typed),
      async () => groupHas(await readSaved(at), group.id, code),
    );
    if (!onScreen(at) || openId.value !== group.id) {
      const where = onScreen(at) ? text.value.groupLabel(at.programCode, at.cohortYear, group.name) : text.value.cohortLabel(at.programCode, at.cohortYear);
      late.value = lateNote(where, result.outcome, text.value.linked(code, group.name));
      linkWrites.clear();
      return;
    }
    if (result.outcome !== 'saved' && result.outcome !== 'confirmed') return;
    linkCode.value = '';
    if (result.outcome === 'saved') {
      await showSaved();
      toast.show(text.value.linked(code, group.name));
    } else notice.value = true;
    await focusCodeBox();
  }

  const linkProblem = computed(() => {
    const problem = describeProblem(linkWrites.problem.value, m.value, LINK_FIELDS, linkLabels.value);
    return problem?.code === COMMON_ERROR_CODES.notFound ? { ...problem, text: text.value.linkNotFound } : problem;
  });

  return { linkWrites, late, dropLinkProblem, recheckLink, linkCode, link, linkProblem };
}
