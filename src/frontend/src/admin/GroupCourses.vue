<script setup lang="ts">
import { computed } from 'vue';
import type { CurriculumCourse, RequirementGroup } from '../curriculum/api.js';
import { courseName, groupColour } from '../curriculum/present.js';
import { groupClass } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import FieldErrors from './FieldErrors.vue';
import type { LINK_FIELDS } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

defineProps<{ group: RequirementGroup; stale: boolean; linkBusy: boolean; linkProblem: ProblemView<(typeof LINK_FIELDS)[number]> | null }>();
const emit = defineEmits<{
  link: [];
  'code-input': [];
  reload: [];
  'edit-prerequisites': [course: CurriculumCourse, from: Event];
  'edit-terms': [course: CurriculumCourse, from: Event];
  'edit-registration': [course: CurriculumCourse, from: Event];
  'edit-options': [group: RequirementGroup, from: Event];
  unlink: [group: RequirementGroup, course: CurriculumCourse, from: Event];
}>();
const linkCode = defineModel<string>('linkCode', { required: true });
const locale = useLocale();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);

const prerequisiteState = (course: CurriculumCourse) => (course.prerequisites === null ? 'not-recorded' : course.prerequisites.length === 0 ? 'none' : 'recorded');

function ruleChips({ registrationRule: rule }: CurriculumCourse): string[] {
  if (!rule) return [];
  return [
    ...(rule.earliest ? [text.value.earliestChip(rule.earliest.yearOfStudy, rule.earliest.number)] : []),
    ...(rule.creditMinimum ? [text.value.creditMinimumChip(rule.creditMinimum.credits, rule.creditMinimum.from.year, rule.creditMinimum.from.number)] : []),
    ...(rule.isInternship ? [text.value.internshipChip] : []),
    ...(rule.directlyAfter ? [text.value.directlyAfterChip(rule.directlyAfter)] : []),
  ];
}
</script>

<template>
  <div id="group-panel" :class="['group-panel', groupClass(groupColour(group))]" role="region" aria-labelledby="group-panel-title" data-test="group-panel" :data-group-id="group.id">
    <h3 id="group-panel-title">{{ text.coursesIn(group.name, group.courses.length) }}</h3>
    <div class="options" data-test="group-options" :data-state="group.options.length ? 'recorded' : 'none'">
      <span class="options-label">{{ text.optionsLabel }}</span>
      <span v-if="group.options.length === 0" class="t2">{{ text.noOptions }}</span>
      <template v-else>
        <span v-for="(codes, i) in group.options" :key="i" class="chip mono" data-test="group-option">{{ text.option(i + 1, codes) }}</span>
      </template>
      <button
        class="btn sm ghost icon-only"
        type="button"
        :disabled="stale"
        :aria-label="text.editOptionsLabel(group.name)"
        :title="text.editOptionsLabel(group.name)"
        data-test="edit-options"
        @click="emit('edit-options', group, $event)"
      >
        <Icon name="edit" size="sm" />
      </button>
    </div>
    <form class="link-form" novalidate @submit.prevent="emit('link')">
      <div class="field">
        <label for="link-code">{{ text.linkLabel }}</label>
        <input
          id="link-code"
          v-model="linkCode"
          class="input mono"
          autocomplete="off"
          spellcheck="false"
          data-test="link-code"
          :aria-invalid="linkProblem?.fields.courseCode ? 'true' : undefined"
          :aria-describedby="linkProblem?.fields.courseCode ? 'link-hint link-error' : 'link-hint'"
          @input="emit('code-input')"
        />
      </div>
      <button class="btn" type="submit" :disabled="!linkCode.trim() || linkBusy || stale" data-test="link-submit"><Icon name="plus" size="sm" />{{ text.linkSubmit }}</button>
    </form>
    <p id="link-hint" class="hint">{{ text.linkHint }}</p>
    <FieldErrors id="link-error" :problem="linkProblem && { fields: linkProblem.fields }" field="courseCode" />
    <ProblemNote :problem="linkProblem" @reload="emit('reload')" />

    <p v-if="group.courses.length === 0" class="t2" data-test="no-courses">{{ text.noCourses }}</p>
    <div v-else class="table-wrap">
      <table class="table admin-cards admin-courses">
        <thead>
          <tr>
            <th scope="col">{{ text.courseColumns.code }}</th>
            <th scope="col">{{ text.courseColumns.name }}</th>
            <th scope="col" class="r">{{ text.courseColumns.credits }}</th>
            <th scope="col">{{ text.courseColumns.prerequisites }}</th>
            <th scope="col">{{ text.courseColumns.terms }}</th>
            <th scope="col">{{ text.courseColumns.registration }}</th>
            <th scope="col"><span class="sr-only">{{ text.courseColumns.actions }}</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="course in group.courses" :key="course.code" data-test="course-row" :data-course="course.code">
            <th scope="row"><span class="code c">{{ course.code }}</span></th>
            <td class="name">{{ courseName(course, locale.lang) }}</td>
            <td class="r" :data-label="text.courseColumns.credits">{{ course.credits }}</td>
            <td data-test="prerequisites" :data-state="prerequisiteState(course)" :data-label="text.courseColumns.prerequisites">
              <div class="rule">
                <span v-if="course.prerequisites === null" class="chip warn"><Icon name="info" size="sm" />{{ m.notRecorded }}</span>
                <span v-else-if="course.prerequisites.length === 0" class="chip ok"><Icon name="check" size="sm" />{{ text.noPrerequisite }}</span>
                <span v-else class="codes"><span v-for="code in course.prerequisites" :key="code" class="code">{{ code }}</span></span>
                <button
                  class="btn sm ghost icon-only"
                  type="button"
                  :disabled="stale"
                  :aria-label="text.editPrerequisitesLabel(course.code)"
                  :title="text.editPrerequisitesLabel(course.code)"
                  data-test="edit-prerequisites"
                  @click="emit('edit-prerequisites', course, $event)"
                >
                  <Icon name="edit" size="sm" />
                </button>
              </div>
            </td>
            <td data-test="offering-terms" :data-state="course.offeringTerms === null ? 'not-recorded' : 'recorded'" :data-label="text.courseColumns.terms">
              <div class="rule">
                <span v-if="course.offeringTerms === null" class="chip warn"><Icon name="info" size="sm" />{{ m.notRecorded }}</span>
                <span v-else>{{ course.offeringTerms.map((term) => text.term(term)).join(', ') }}</span>
                <button
                  class="btn sm ghost icon-only"
                  type="button"
                  :disabled="stale"
                  :aria-label="text.editTermsLabel(course.code)"
                  :title="text.editTermsLabel(course.code)"
                  data-test="edit-terms"
                  @click="emit('edit-terms', course, $event)"
                >
                  <Icon name="edit" size="sm" />
                </button>
              </div>
            </td>
            <td data-test="registration-rule" :data-state="course.registrationRule === null ? 'none' : 'recorded'" :data-label="text.courseColumns.registration">
              <div class="rule">
                <span v-if="course.registrationRule === null" class="t2">{{ text.noRegistrationRule }}</span>
                <span v-else class="codes"><span v-for="chip in ruleChips(course)" :key="chip" class="chip">{{ chip }}</span></span>
                <button
                  class="btn sm ghost icon-only"
                  type="button"
                  :disabled="stale"
                  :aria-label="text.editRegistrationLabel(course.code)"
                  :title="text.editRegistrationLabel(course.code)"
                  data-test="edit-registration"
                  @click="emit('edit-registration', course, $event)"
                >
                  <Icon name="edit" size="sm" />
                </button>
              </div>
            </td>
            <td class="r acts">
              <button
                class="btn sm ghost icon-only"
                type="button"
                :disabled="stale"
                :aria-label="text.unlinkLabel(course.code)"
                :title="text.unlinkLabel(course.code)"
                data-test="unlink-course"
                @click="emit('unlink', group, course, $event)"
              >
                <Icon name="trash" size="sm" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.group-panel { border-top: 2px solid var(--edge); padding: 18px 22px 22px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; background: var(--c-soft); border-radius: 0 0 var(--r) var(--r); }
.group-panel .table-wrap { background: var(--surface); border: 1px solid var(--edge); border-radius: 12px; }
.admin-courses td.name { min-width: 180px; overflow-wrap: anywhere; }
.admin-courses .rule { display: flex; align-items: center; gap: 6px; }
.admin-courses .codes { display: flex; flex-wrap: wrap; gap: 4px; }
.group-panel .options { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 14px; }
.group-panel .options-label { font-size: 12px; font-weight: 650; color: var(--ink-3); }
@media (max-width: 620px) {
  .group-panel { padding: 16px; }
}
@media (max-width: 760px) {
  .admin-cards.admin-courses tr { grid-template-columns: minmax(0, 1fr) auto; }
  .admin-cards.admin-courses th[scope='row'] { grid-column: 1; grid-row: 1; align-self: center; }
  .admin-cards.admin-courses td.acts { grid-column: 2; grid-row: 1; }
  .admin-cards.admin-courses td.name, .admin-cards.admin-courses td[data-label] { grid-column: 1 / -1; }
  .admin-cards.admin-courses td.name { font-weight: 650; min-width: 0; }
}
</style>
