<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { fetchCurriculum, type Curriculum, type CurriculumCourse, type RequirementGroup } from '../curriculum/api.js';
import { localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import Icon from '../shell/Icon.vue';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { useToast } from '../shell/toast.js';
import {
  clearOfferingTerms,
  clearPrerequisites,
  clearRegistrationRule,
  createGroup,
  deleteGroup,
  setGroupOptions,
  setOfferingTerms,
  setPrerequisites,
  setRegistrationRule,
  unlinkCourse,
  updateGroup,
  type RegistrationRuleBody,
} from './api.js';
import CohortDialog from './CohortDialog.vue';
import ConfirmDialog from './ConfirmDialog.vue';
import { useCourseLinks, type Scope } from './course-links.js';
import CurriculumBanner from './CurriculumBanner.vue';
import { CURRICULUM_ADMIN_ERROR_CODES as ADMIN } from './error-codes.js';
import {
  courseIn,
  GROUP_FIELDS,
  groupChanges,
  groupHas,
  groupMatches,
  newGroupBody,
  OPTION_FIELDS,
  PREREQUISITE_FIELDS,
  REGISTRATION_FIELDS,
  sameList,
  sameOptions,
  sameRule,
  ruleChips,
  storedPrerequisites,
  TERM_FIELDS,
  type GroupValues,
  type PrerequisiteChoice,
} from './forms.js';
import GroupCourses from './GroupCourses.vue';
import GroupDialog from './GroupDialog.vue';
import GroupOptionsDialog from './GroupOptionsDialog.vue';
import { ADMIN_MESSAGES } from './messages.js';
import OfferingTermsDialog from './OfferingTermsDialog.vue';
import { useOnePane } from './panes.js';
import PrerequisitesDialog from './PrerequisitesDialog.vue';
import { describeProblem, type ProblemView } from './problem.js';
import { useProgramDialogs } from './program-dialogs.js';
import ProgramDialog from './ProgramDialog.vue';
import RegistrationRuleDialog from './RegistrationRuleDialog.vue';
import RequirementGroups from './RequirementGroups.vue';
import { useSavedDocument } from './saved-document.js';
import { askedScope, reloadProgramsOnGrantChange, useProgramPicker } from './store.js';
import { useAdminDialog, type WriteOutcome } from './write.js';

const route = useRoute();
const toast = useToast();
const locale = useLocale();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);

const picker = useProgramPicker('the programs to administer', askedScope(route.query));
const { programList, programsStatus, loadPrograms, picked, program, cohort } = picker;
const heading = ref<HTMLHeadingElement | null>(null);
const retryPrograms = runThenFocus(loadPrograms, heading);
reloadProgramsOnGrantChange(picker);
void loadPrograms();

const scope = computed<Scope | null>(() =>
  program.value && cohort.value ? { ref: { programId: program.value.id, curriculumId: cohort.value.id }, programCode: program.value.code, cohortYear: cohort.value.cohortYear } : null,
);
const { document: curriculum, status, stale, staleness, onScreen, readSaved, load, showSaved } = useSavedDocument({
  scope,
  scopeKey: (of: Scope) => of.ref.curriculumId,
  read: (of: Scope) => fetchCurriculum(of.programCode, of.cohortYear),
  what: 'the curriculum',
  reloadId: 'curriculum-reload',
  failedAs: (failure) => (failure.kind === 'not_found' ? 'missing' : null),
});
const retryCurriculum = runThenFocus(load, heading);

async function reloadStale(): Promise<void> {
  await showSaved();
  if (!stale.value) await focusOnceRendered(heading);
}

const groups = computed(() => curriculum.value?.requirementGroups ?? []);
const openId = ref<string | null>(null);
const openGroup = computed(() => groups.value.find((group) => group.id === openId.value) ?? null);
let askedGroup = route.query.group;
watch(groups, (list) => {
  if (list.some((group) => group.id === openId.value)) return;
  openId.value = (list.find((group) => group.id === askedGroup) ?? list[0])?.id ?? null;
  askedGroup = undefined;
});

type Ask =
  | { type: 'group'; group: RequirementGroup | null }
  | { type: 'delete-group'; group: RequirementGroup }
  | { type: 'unlink'; group: RequirementGroup; course: CurriculumCourse }
  | { type: 'prerequisites'; course: CurriculumCourse }
  | { type: 'terms'; course: CurriculumCourse }
  | { type: 'terms-of'; courses: CurriculumCourse[] }
  | { type: 'registration'; course: CurriculumCourse }
  | { type: 'options'; group: RequirementGroup };
const notice = ref(false);
const asking = useAdminDialog<Ask & { at: Scope }>({
  fallback: 'add-group',
  notice,
  stale: staleness,
});
const { dialog, writes: dialogWrites, busy, close, cancel, recheck: recheckDialog } = asking;
const onePane = useOnePane();
const panelShown = ref(false);
const openCourse = ref<string | null>(null);
const drawer = computed(() => ({
  open: panelShown.value && openGroup.value !== null,
  variant: 'drawer' as const,
  title: openGroup.value ? localGroupName(openGroup.value, locale.lang) : '',
  labelledby: 'group-drawer-title',
  onClose: () => (panelShown.value = false),
}));
function showGroup(groupId: string): void {
  openId.value = groupId;
  panelShown.value = true;
}
const { linkWrites, late, dropLinkProblem, recheckLink, linkCode, link, linkProblem } = useCourseLinks({ scope, openGroup, openId, stale, notice, readSaved, onScreen, showSaved });

function open(next: Ask, from: Event): void {
  const at = scope.value;
  if (!at) return;
  dropLinkProblem();
  if (stale.value) return;
  notice.value = false;
  late.value = null;
  asking.open({ ...next, at }, from);
}

const savedByOthers = shallowRef<string | null>(null);

function savedValue(of: Ask): string {
  const words = text.value;
  if (of.type === 'prerequisites') {
    const codes = of.course.prerequisites;
    return codes === null ? words.stateNotRecorded : codes.join(', ') || words.stateNone;
  }
  if (of.type === 'terms') return of.course.offeringTerms?.map(words.term).join(', ') ?? words.stateNotRecorded;
  if (of.type === 'registration') return ruleChips(of.course.registrationRule, words).join(' · ') || words.noRegistrationRule;
  if (of.type === 'options') return of.group.options.map((codes, i) => words.option(i + 1, codes)).join(' · ') || words.noOptions;
  return '';
}

function freshAsk<A extends Ask>(asked: A, fresh: Curriculum): A | null {
  if (asked.type === 'options') {
    const group = fresh.requirementGroups.find((saved) => saved.id === asked.group.id);
    return group ? { ...asked, group } : null;
  }
  const course = 'course' in asked ? courseIn(fresh, asked.course.code) : null;
  return course ? { ...asked, course } : null;
}

async function showOthersChange(result: WriteOutcome<unknown>): Promise<void> {
  savedByOthers.value = null;
  const asked = dialog.value;
  if (!asked || result.outcome !== 'refused' || result.failure.kind !== 'conflict' || result.failure.code !== ADMIN.listChanged) return;
  await showSaved();
  if (dialog.value !== asked || stale.value || !curriculum.value) return;
  const next = freshAsk(asked, curriculum.value);
  if (!next) return;
  dialog.value = next;
  savedByOthers.value = savedValue(next);
}

async function finish(result: WriteOutcome<unknown>, saved: string, fallback?: string): Promise<boolean> {
  await showOthersChange(result);
  return asking.finish(result, saved, { before: () => (result.outcome === 'saved' ? showSaved() : undefined), fallback });
}

async function saveGroup(entered: GroupValues): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'group') return;
  const { at } = current;
  const name = entered.name.trim();
  if (current.group) {
    const { id } = current.group;
    const body = groupChanges(current.group, entered);
    if (Object.keys(body).length === 0) {
      await close();
      toast.show(text.value.noChange);
      return;
    }
    const result = await dialogWrites.send(
      () => updateGroup(at.ref, id, body),
      async () => {
        const saved = (await readSaved(at)).requirementGroups.find((group) => group.id === id);
        return saved !== undefined && groupMatches(saved, entered);
      },
      body,
    );
    await finish(result, text.value.groupSaved(name));
    return;
  }
  const before = new Set(onScreen(at) ? groups.value.map((group) => group.id) : []);
  const isNew = (group: RequirementGroup) => !before.has(group.id) && groupMatches(group, entered);
  const body = newGroupBody(entered);
  const result = await dialogWrites.send(
    () => createGroup(at.ref, body),
    async () => (await readSaved(at)).requirementGroups.some(isNew),
    body,
  );
  if (await finish(result, text.value.groupCreated(name))) {
    const created = result.outcome === 'saved' ? result.value.id : groups.value.find(isNew)?.id;
    if (created) openId.value = created;
    panelShown.value = result.outcome === 'saved';
  }
}

async function removeGroup(): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'delete-group') return;
  const { at } = current;
  const { id } = current.group;
  const name = localGroupName(current.group, locale.lang);
  const result = await dialogWrites.send(
    () => deleteGroup(at.ref, id),
    async () => !(await readSaved(at)).requirementGroups.some((group) => group.id === id),
  );
  if (await finish(result, text.value.groupDeleted(name))) panelShown.value = false;
}

async function unlink(): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'unlink') return;
  const { at, group, course } = current;
  const result = await dialogWrites.send(
    () => unlinkCourse(at.ref, group.id, course.code),
    async () => !groupHas(await readSaved(at), group.id, course.code),
  );
  await finish(result, text.value.unlinked(course.code), 'link-code');
}

async function savePrerequisites(choice: PrerequisiteChoice): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'prerequisites') return;
  const { at } = current;
  const { code } = current.course;
  const seen = current.course.prerequisites;
  const want = storedPrerequisites(choice);
  const result = await dialogWrites.send(
    () => (choice.state === 'not_recorded' ? clearPrerequisites(at.ref, code, seen) : setPrerequisites(at.ref, code, choice.state === 'none' ? [] : choice.codes, seen)),
    async () => {
      const saved = courseIn(await readSaved(at), code);
      return saved !== null && sameList(saved.prerequisites, want);
    },
  );
  await finish(result, choice.state === 'not_recorded' ? text.value.prerequisitesCleared(code) : text.value.prerequisitesSaved(code));
}

async function saveTerms(terms: number[]): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'terms') return;
  const { at } = current;
  const { code } = current.course;
  const seen = current.course.offeringTerms;
  const want = terms.length ? [...terms].sort((a, b) => a - b) : null;
  const result = await dialogWrites.send(
    () => (terms.length ? setOfferingTerms(at.ref, code, terms, seen) : clearOfferingTerms(at.ref, code, seen)),
    async () => {
      const saved = courseIn(await readSaved(at), code);
      return saved !== null && sameList(saved.offeringTerms, want);
    },
  );
  await finish(result, terms.length ? text.value.termsSaved(code) : text.value.termsCleared(code));
}

async function saveTermsOfMany(terms: number[]): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'terms-of') return;
  const { at, courses } = current;
  const want = [...terms].sort((a, b) => a - b);
  for (const [done, { code, offeringTerms: seen }] of courses.entries()) {
    const result = await dialogWrites.send(
      () => setOfferingTerms(at.ref, code, terms, seen),
      async () => sameList(courseIn(await readSaved(at), code)?.offeringTerms, want),
    );
    if (result.outcome === 'saved' || result.outcome === 'confirmed') {
      if (done === courses.length - 1) await finish(result, text.value.termsSavedMany(courses.length));
      continue;
    }
    await showSaved();
    if (dialog.value !== current) return;
    const left = courses.slice(done).map((course) => (curriculum.value && courseIn(curriculum.value, course.code)) ?? course);
    dialog.value = { ...current, courses: left };
    savedByOthers.value = `${code}: ${savedValue({ type: 'terms', course: left[0]! })}`;
    return;
  }
}

async function saveRegistration(rule: RegistrationRuleBody | null): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'registration') return;
  const { at } = current;
  const { code, registrationRule: seen } = current.course;
  const result = await dialogWrites.send(
    () => (rule ? setRegistrationRule(at.ref, code, rule, seen) : clearRegistrationRule(at.ref, code, seen)),
    async () => {
      const saved = courseIn(await readSaved(at), code);
      return saved !== null && sameRule(saved.registrationRule, rule);
    },
    rule ?? {},
  );
  await finish(result, rule ? text.value.registrationSaved(code) : text.value.registrationCleared(code));
}

async function saveOptions(options: string[][]): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'options') return;
  const { at, group } = current;
  const name = localGroupName(group, locale.lang);
  const result = await dialogWrites.send(
    () => setGroupOptions(at.ref, group.id, options, group.options),
    async () => sameOptions((await readSaved(at)).requirementGroups.find((saved) => saved.id === group.id)?.options, options),
  );
  await finish(result, options.length ? text.value.optionsSaved(name) : text.value.optionsCleared(name));
}

const {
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
} = useProgramDialogs({ picker, scope, notice, showSaved });

const groupProblem = computed(() => describeProblem(dialogWrites.problem.value, m.value, GROUP_FIELDS, { name: text.value.groupName, kind: text.value.groupKind, officialNotes: text.value.groupNotes }));
function withSavedByOthers<F extends string>(view: ProblemView<F> | null): ProblemView<F> | null {
  if (view?.code !== ADMIN.listChanged) return view;
  if (stale.value) return { ...view, text: m.value.stale };
  if (savedByOthers.value === null) return view;
  return { ...view, items: [m.value.problem.savedNow(savedByOthers.value)] };
}

const prerequisitesProblem = computed(() => withSavedByOthers(describeProblem(dialogWrites.problem.value, m.value, PREREQUISITE_FIELDS, { prerequisites: text.value.courseColumns.prerequisites })));
const termsProblem = computed(() => withSavedByOthers(describeProblem(dialogWrites.problem.value, m.value, TERM_FIELDS, { terms: text.value.courseColumns.terms })));
const registrationProblem = computed(() =>
  withSavedByOthers(describeProblem(dialogWrites.problem.value, m.value, REGISTRATION_FIELDS, { earliest: text.value.earliestLabel, creditMinimum: text.value.creditMinimumLabel, isInternship: text.value.isInternship, directlyAfter: text.value.directlyAfterLabel })),
);
const optionsProblem = computed(() => withSavedByOthers(describeProblem(dialogWrites.problem.value, m.value, OPTION_FIELDS, { options: text.value.optionsLabel })));
const confirmProblem = computed(() => describeProblem(dialogWrites.problem.value, m.value));
const confirmText = computed(() => {
  const current = dialog.value;
  if (current?.type !== 'delete-group' && current?.type !== 'unlink') return { title: '', body: '', confirm: null };
  const name = localGroupName(current.group, locale.lang);
  if (current.type === 'unlink') return { title: text.value.unlinkTitle(current.course.code), body: text.value.unlinkBody(current.course.code, name), confirm: text.value.unlink };
  const left = current.group.courses.length;
  if (left > 0) return { title: text.value.emptyGroupFirst(left), body: text.value.emptyGroupFirstBody(name), confirm: null };
  return { title: text.value.deleteGroupTitle(name), body: text.value.deleteGroupBody, confirm: text.value.deleteGroupConfirm };
});

function pickProgram(programId: string): void {
  picked.value = { programId, curriculumId: null };
}
function pickCohort(curriculumId: string): void {
  if (program.value) picked.value = { programId: program.value.id, curriculumId };
}
watch(
  () => cohort.value?.id,
  () => {
    openId.value = null;
    linkCode.value = '';
    notice.value = false;
    late.value = null;
    linkWrites.clear();
    void load();
  },
  { immediate: true },
);
watch(openId, () => {
  openCourse.value = null;
  linkCode.value = '';
  dropLinkProblem();
});
watch([stale, notice, late], (notes) => {
  if (!notes.some(Boolean)) return;
  panelShown.value = false;
  openCourse.value = null;
});
</script>

<template>
  <section class="admin-section" aria-labelledby="curriculum-admin-title">
    <h2 id="curriculum-admin-title" ref="heading" class="sr-only" tabindex="-1">{{ text.heading }}</h2>

    <LoadSwap :status="programsStatus === 'idle' ? 'loading' : programsStatus" :failed-text="text.programsFailed" :data-test="programsStatus === 'failed' ? 'programs-failed' : undefined" @retry="retryPrograms">
      <template #skeleton><Skeleton shape="block" height="64px" /></template>
    <EmptyState v-if="!program" icon="lock" :title="text.noPrograms" data-test="no-programs" />
    <div v-else class="admin-section">
      <CurriculumBanner
        :programs="programList ?? []"
        :program="program"
        :cohort="cohort"
        :busy="opening || programBusy"
        @pick-program="pickProgram"
        @pick-cohort="pickCohort"
        @edit-program="editProgram"
        @edit-cohort="editCohort"
        @add-cohort="addCohort"
      />
      <p v-if="detailsFailed" class="callout bad" role="alert" data-test="details-failed"><Icon name="alert" /><span>{{ detailsFailed }}</span></p>

      <div v-if="late" class="callout admin-late" :class="late.tone" :role="late.tone === 'ok' ? 'status' : 'alert'" data-test="admin-late">
        <Icon :name="late.tone === 'ok' ? 'check' : 'alert'" />
        <div>
          <p>{{ late.text }}</p>
          <ul v-if="late.items.length">
            <li v-for="item in late.items" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>

      <StatusRegion>
        <p v-if="notice" class="callout ok" data-test="admin-notice"><Icon name="check" /><span>{{ m.problem.confirmed }}</span></p>
      </StatusRegion>
      <EmptyState v-if="!cohort" icon="calendar" :title="text.noCohorts" data-test="no-cohorts" />
      <LoadSwap v-else :status="status === 'missing' ? 'loaded' : status" :failed-text="text.loadFailed" :data-test="status === 'failed' ? 'curriculum-failed' : undefined" @retry="retryCurriculum">
        <template #skeleton><div class="panes"><Skeleton shape="row" :count="8" :columns="3" /><Skeleton shape="row" :count="8" :columns="5" /></div></template>
        <EmptyState v-if="status === 'missing'" icon="book" :title="text.noCurriculum" data-test="no-curriculum" />
        <div v-else-if="curriculum" class="admin-section">
        <p v-if="stale" class="callout warn" role="alert" data-test="curriculum-stale">
          <Icon name="alert" /><span>{{ m.stale }} <button id="curriculum-reload" class="btn sm" type="button" data-test="curriculum-reload" @click="reloadStale">{{ m.reload }}</button></span>
        </p>

        <div class="panes">
          <RequirementGroups :groups="groups" :open-id="onePane && !panelShown ? null : openId" :cohort-ref="scope?.ref ?? null" :stale="stale" @open="showGroup" @add="(from) => open({ type: 'group', group: null }, from)" />
          <component :is="onePane ? ModalDialog : 'div'" class="pane" v-bind="onePane ? drawer : {}">
            <GroupCourses
              v-if="openGroup"
              :key="openGroup.id"
              v-model:link-code="linkCode"
              v-model:open-code="openCourse"
              :group="openGroup"
              :in-drawer="onePane"
              :stale="stale"
              :link-busy="linkWrites.busy.value"
              :link-problem="linkProblem"
              @link="link"
              @code-input="dropLinkProblem"
              @reload="recheckLink"
              @edit-group="(group, from) => open({ type: 'group', group }, from)"
              @delete-group="(group, from) => open({ type: 'delete-group', group }, from)"
              @edit-prerequisites="(course, from) => open({ type: 'prerequisites', course }, from)"
              @edit-terms="(course, from) => open({ type: 'terms', course }, from)"
              @edit-terms-of="(courses, from) => open({ type: 'terms-of', courses }, from)"
              @edit-registration="(course, from) => open({ type: 'registration', course }, from)"
              @edit-options="(group, from) => open({ type: 'options', group }, from)"
              @unlink="(group, course, from) => open({ type: 'unlink', group, course }, from)"
            />
          </component>
        </div>
        </div>
      </LoadSwap>
    </div>
    </LoadSwap>

    <GroupDialog :open="dialog?.type === 'group'" :group="dialog?.type === 'group' ? dialog.group : null" :busy="busy" :problem="groupProblem" @close="cancel" @save="saveGroup" @reload="recheckDialog" />
    <PrerequisitesDialog
      :open="dialog?.type === 'prerequisites'"
      :course="dialog?.type === 'prerequisites' ? dialog.course : null"
      :busy="busy"
      :problem="prerequisitesProblem"
      @close="cancel"
      @save="savePrerequisites"
      @reload="recheckDialog"
    />
    <ProgramDialog
      :open="programDialog?.type === 'program'"
      :program="programDialog?.type === 'program' ? programDialog.saved : null"
      :busy="programBusy"
      :problem="programProblem"
      @close="cancelProgramDialog"
      @save="saveProgramDetails"
      @reload="recheckProgram"
    />
    <CohortDialog
      :open="programDialog?.type === 'add-cohort' || programDialog?.type === 'edit-cohort'"
      :program-code="programDialog && programDialog.type !== 'program' ? programDialog.programCode : ''"
      :cohort="programDialog?.type === 'edit-cohort' ? programDialog.saved : null"
      :busy="programBusy"
      :problem="cohortProblem"
      @close="cancelProgramDialog"
      @save="saveCohort"
      @reload="recheckProgram"
    />
    <OfferingTermsDialog
      :open="dialog?.type === 'terms' || dialog?.type === 'terms-of'"
      :course="dialog?.type === 'terms' ? dialog.course : null"
      :count="dialog?.type === 'terms-of' ? dialog.courses.length : 0"
      :busy="busy"
      :problem="termsProblem"
      @close="cancel"
      @save="(terms) => (dialog?.type === 'terms-of' ? saveTermsOfMany(terms) : saveTerms(terms))"
      @reload="recheckDialog"
    />
    <RegistrationRuleDialog
      :open="dialog?.type === 'registration'"
      :course="dialog?.type === 'registration' ? dialog.course : null"
      :busy="busy"
      :problem="registrationProblem"
      @close="cancel"
      @save="saveRegistration"
      @reload="recheckDialog"
    />
    <GroupOptionsDialog :open="dialog?.type === 'options'" :group="dialog?.type === 'options' ? dialog.group : null" :busy="busy" :problem="optionsProblem" @close="cancel" @save="saveOptions" @reload="recheckDialog" />
    <ConfirmDialog
      :open="dialog?.type === 'delete-group' || dialog?.type === 'unlink'"
      :title="confirmText.title"
      :body="confirmText.body"
      :confirm="confirmText.confirm"
      :icon="dialog?.type === 'unlink' ? 'x' : 'trash'"
      :busy="busy"
      :problem="confirmProblem"
      @close="cancel"
      @confirm="dialog?.type === 'unlink' ? unlink() : removeGroup()"
      @reload="recheckDialog"
    />
  </section>
</template>

<style scoped>
.panes { display: grid; grid-template-columns: minmax(272px, 3fr) minmax(0, 8fr); gap: 16px; align-items: start; }
@media (max-width: 1099px) { .panes { grid-template-columns: minmax(0, 1fr); } }
.admin-late > div { display: grid; gap: 4px; min-width: 0; }
.admin-late ul { margin: 0; padding-left: 18px; font-size: var(--fs-md); }
</style>
