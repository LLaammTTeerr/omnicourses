<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import StatusRegion from '../components/StatusRegion.vue';
import type { CourseDetail } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import AdminTextField from './AdminTextField.vue';
import { courseValues, EDITABLE_COURSE_FIELDS, useDirty, type CourseField, type CourseValues, type ImpactReview } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

const props = defineProps<{
  open: boolean;
  course: CourseDetail | null;
  startCode: string;
  busy: boolean;
  problem: ProblemView<CourseField> | null;
  review: ImpactReview | null;
}>();
const emit = defineEmits<{ close: []; save: [values: CourseValues]; confirm: []; back: []; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.catalog);

const values = reactive<CourseValues>(courseValues(null));
const rebased = ref(false);
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    Object.assign(values, courseValues(props.course), props.course ? {} : { code: props.startCode });
    rebased.value = false;
  },
  { immediate: true },
);

const title = computed(() => (props.review ? text.value.reviewTitle : props.course ? text.value.dialogEdit(props.course.code) : text.value.dialogNew));
const dirty = useDirty(() => props.open, values);
const reviewed = ref<HTMLElement | null>(null);
watch(
  () => props.review,
  async (review, before) => {
    if (!props.open) return;
    if (review?.changed && props.course) {
      const current = courseValues(props.course);
      for (const field of EDITABLE_COURSE_FIELDS) if (!Object.hasOwn(review.body, field)) values[field] = current[field];
      rebased.value = true;
    }
    await nextTick();
    if (review) reviewed.value?.focus();
    else if (before) document.getElementById('course-nameVi')?.focus();
  },
);

const NUMBERS = ['credits', 'theoryPeriods', 'labPeriods', 'exercisePeriods', 'projectPeriods'] as const;
const PERIODS_HINT_ID = 'course-periods-hint';
const usedIn = computed(() => [...new Set((props.course?.memberships ?? []).map((item) => item.curriculumCode))]);

const shown = (value: unknown) => (value === null || value === undefined || value === '' ? text.value.blank : String(value));
const changes = computed(() =>
  EDITABLE_COURSE_FIELDS.filter((field) => props.review && Object.hasOwn(props.review.body, field)).map((field) => ({
    field,
    from: shown(props.course?.[field]),
    to: shown((props.review!.body as Record<string, unknown>)[field]),
  })),
);
</script>

<template>
  <ModalDialog :open="open" class="course-dialog" :title="title" labelledby="course-dialog-title" :busy="busy" :busy-text="m.saving" :dirty="dirty" data-test="course-dialog" @close="emit('close')">

    <StatusRegion>
      <p v-if="rebased && !(review && course)" class="callout info small" data-test="course-rebased"><Icon name="info" size="sm" /><span>{{ text.rebased }}</span></p>
    </StatusRegion>
    <div v-if="review && course" ref="reviewed" class="admin-form" tabindex="-1" role="group" aria-labelledby="course-dialog-title" data-test="impact-review">
      <p v-if="review.changed" class="callout bad small" role="alert" data-test="impact-changed"><Icon name="alert" size="sm" /><span>{{ text.reviewChanged }}</span></p>
      <div class="table-wrap">
        <table class="table impact-changes">
          <caption class="sr-only">{{ text.reviewChanges }}</caption>
          <thead>
            <tr><th scope="col">{{ text.reviewField }}</th><th scope="col">{{ text.reviewOld }}</th><th scope="col">{{ text.reviewNew }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="change in changes" :key="change.field" data-test="impact-change" :data-field="change.field">
              <th scope="row">{{ text.fields[change.field] }}</th>
              <td>{{ change.from }}</td>
              <td class="b">{{ change.to }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div>
        <h3 id="impact-affected-title" data-test="impact-count">{{ text.reviewAffected(review.affected.length) }}</h3>
        <ul class="impact-list" aria-labelledby="impact-affected-title">
          <li v-for="item in review.affected" :key="item.curriculumId" data-test="impact-curriculum" :data-curriculum="item.curriculumCode">
            {{ text.affected(item.programCode, item.cohortYear, item.curriculumCode) }}
          </li>
        </ul>
      </div>
      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn" type="button" :disabled="busy" data-test="impact-back" @click="emit('back')">{{ text.reviewBack }}</button>
        <button class="btn primary" type="button" :disabled="busy || problem?.reload" data-test="impact-confirm" @click="emit('confirm')">{{ busy ? m.saving : text.reviewConfirm }}</button>
      </div>
    </div>

    <form v-else class="admin-form" novalidate @submit.prevent="emit('save', { ...values })">
      <div v-if="usedIn.length" class="callout warn small" data-test="shared-warning">
        <Icon name="alert" size="sm" />
        <div><b>{{ text.sharedWarningTitle }}</b><p>{{ text.sharedWarningText(usedIn.join(', ')) }}</p></div>
      </div>
      <AdminTextField
        v-model="values.code"
        prefix="course"
        field="code"
        :label="text.fields.code"
        :hint="course ? undefined : text.codeHint"
        :problem="problem"
        class="mono"
        autocomplete="off"
        spellcheck="false"
        :readonly="course !== null"
        :autofocus="course === null"
        data-test="course-code"
      />
      <AdminTextField v-model="values.nameVi" prefix="course" field="nameVi" :label="text.fields.nameVi" :problem="problem" autocomplete="off" :autofocus="course !== null" data-test="course-nameVi" />
      <AdminTextField v-model="values.nameEn" prefix="course" field="nameEn" :label="text.fields.nameEn" optional :problem="problem" autocomplete="off" lang="en" data-test="course-nameEn" />
      <div class="course-numbers">
        <AdminTextField
          v-for="field in NUMBERS"
          :key="field"
          v-model="values[field]"
          prefix="course"
          :field="field"
          :label="text.fields[field]"
          :hint-id="field === 'credits' ? undefined : PERIODS_HINT_ID"
          :problem="problem"
          inputmode="numeric"
          autocomplete="off"
          :data-test="`course-${field}`"
        />
      </div>
      <p :id="PERIODS_HINT_ID" class="hint">{{ course ? text.periodsHintEdit : text.periodsHintNew }}</p>
      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy || problem?.reload" data-test="dialog-save">{{ busy ? m.saving : course ? text.courseSave : text.add }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
dialog.modal.course-dialog { width: min(560px, calc(100vw - 24px)); }
[data-test='impact-review']:focus { outline: none; }
.course-numbers { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; align-items: start; }
.impact-changes th[scope='row'] { text-align: left; font-size: var(--fs-md); color: var(--ink-2); padding: 12px 14px; border-bottom: 1px solid var(--line); white-space: normal; font-weight: 600; }
.impact-changes td { overflow-wrap: anywhere; }
.impact-list { margin: 8px 0 0; padding-left: 18px; display: grid; gap: 2px; font-size: var(--fs-md); }
</style>
