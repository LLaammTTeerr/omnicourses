<script setup lang="ts">
import { computed } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import type { CurriculumCourse } from '../curriculum/api.js';
import { courseName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { ruleChips } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';

const props = defineProps<{ course: CurriculumCourse | null; stale: boolean }>();
const emit = defineEmits<{ close: []; prerequisites: [course: CurriculumCourse, from: Event]; terms: [course: CurriculumCourse, from: Event]; registration: [course: CurriculumCourse, from: Event] }>();
const locale = useLocale();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);

const name = computed(() => (props.course ? courseName(props.course, locale.lang) : ''));
const otherName = computed(() => {
  const names = props.course ? [props.course.nameVi, props.course.nameEn] : [];
  return names.find((item) => item && item !== name.value) ?? null;
});
const credits = computed(() => (props.course ? text.value.creditsTotal(props.course.credits) : ''));

const rules = computed(() => {
  const { course } = props;
  if (!course) return [];
  const { courseColumns, editPrerequisitesLabel, editTermsLabel, editRegistrationLabel } = text.value;
  return [
    { id: 'prerequisites' as const, label: courseColumns.prerequisites, edit: editPrerequisitesLabel(course.code), values: course.prerequisites, none: text.value.noPrerequisite },
    { id: 'terms' as const, label: courseColumns.terms, edit: editTermsLabel(course.code), values: course.offeringTerms?.map(text.value.term) ?? null, none: '' },
    { id: 'registration' as const, label: courseColumns.registration, edit: editRegistrationLabel(course.code), values: ruleChips(course.registrationRule, text.value), none: text.value.noRegistrationRule },
  ];
});

function edit(rule: 'prerequisites' | 'terms' | 'registration', from: Event): void {
  if (!props.course) return;
  if (rule === 'prerequisites') emit('prerequisites', props.course, from);
  else if (rule === 'terms') emit('terms', props.course, from);
  else emit('registration', props.course, from);
}
</script>

<template>
  <ModalDialog :open="course !== null" variant="drawer" :title="name" labelledby="course-drawer-title" data-test="course-drawer" @close="emit('close')">
    <template #subtitle><span v-if="course" class="code">{{ course.code }}</span> {{ credits }}</template>
    <p v-if="otherName" class="t2" :lang="locale.lang === 'en' ? 'vi' : 'en'" data-test="course-other-name">{{ otherName }}</p>
    <dl class="rules">
      <div v-for="rule in rules" :key="rule.id" class="rule" :data-test="`detail-${rule.id}`">
        <dt>{{ rule.label }}</dt>
        <dd>
          <span v-if="rule.values === null" class="chip warn"><Icon name="alert" size="sm" />{{ m.notRecorded }}</span>
          <span v-else-if="rule.values.length === 0" class="t2">{{ rule.none }}</span>
          <template v-else><span v-for="value in rule.values" :key="value" class="chip">{{ value }}</span></template>
        </dd>
        <dd><button class="btn sm" type="button" :disabled="stale" :aria-label="rule.edit" :data-test="`edit-${rule.id}`" @click="edit(rule.id, $event)">{{ text.edit }}</button></dd>
      </div>
    </dl>
  </ModalDialog>
</template>

<style scoped>
.rules { display: grid; margin: 12px 0 0; }
.rule { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; padding: 12px 0; border-top: 1px solid var(--line); }
.rule dt { font-size: var(--fs-sm); font-weight: 600; color: var(--ink-3); grid-column: 1; }
.rule dd { margin: 0; display: flex; flex-wrap: wrap; gap: 4px; grid-column: 1; }
.rule dd:last-child { grid-column: 2; grid-row: 1 / span 2; }
</style>
