<script setup lang="ts">
import { computed } from 'vue';
import SelectMenu from '../components/SelectMenu.vue';
import { useLocale, useMessages, type Lang } from '../locale.js';
import { parseTermKey, termKey, termName } from '../terms.js';
import { NO_INTERNSHIP } from './api.js';
import { creditsProblem, goalTermChoices } from './answers.js';
import { GOAL_MESSAGES } from './messages.js';

type Field = 'graduation' | 'credits' | 'internship';

const props = withDefaults(
  defineProps<{ fields?: Field[]; idPrefix: string; errors?: Partial<Record<Field, string[] | undefined>> | undefined; errorsLang?: Lang; labelledByHeading?: boolean }>(),
  { fields: () => ['graduation', 'credits', 'internship'], errors: () => ({}) },
);
const graduation = defineModel<string>('graduation', { required: true });
const credits = defineModel<string>('credits', { required: true });
const internship = defineModel<string>('internship', { required: true });

const locale = useLocale();
const m = useMessages(GOAL_MESSAGES);
const terms = computed(() => goalTermChoices([parseTermKey(graduation.value), parseTermKey(internship.value)]));
const termOptions = computed(() => terms.value.map((term) => ({ value: termKey(term), label: termName(term, locale.lang) })));
const creditsCheck = computed(() => creditsProblem(credits.value));
const shows = (field: Field) => props.fields.includes(field);
const id = (field: Field) => `${props.idPrefix}-${field}`;
const errorsOf = (field: Field) => props.errors[field] ?? [];
const creditsErrors = computed(() => (creditsCheck.value ? [m.value.creditsProblems[creditsCheck.value]] : errorsOf('credits')));
const describedBy = (field: Field, errors: string[]) => (errors.length ? `${id(field)}-error` : undefined);
</script>

<template>
  <div :class="['goal-fields', { alone: labelledByHeading }]">
    <div v-if="shows('graduation')" class="field">
      <span class="label">{{ m.graduation }}</span>
      <SelectMenu
        :id="id('graduation')"
        v-model="graduation"
        :aria-label="m.graduation"
        :options="[{ value: '', label: m.notSure }, ...termOptions]"
        :aria-invalid="errorsOf('graduation').length > 0 || undefined"
        :aria-describedby="describedBy('graduation', errorsOf('graduation'))"
      />
      <p class="field-msg"><span v-if="errorsOf('graduation').length" :id="`${id('graduation')}-error`" role="alert" :lang="errorsLang">{{ errorsOf('graduation').join(' ') }}</span></p>
    </div>

    <div v-if="shows('credits')" class="field">
      <label :class="['label', { 'sr-only': labelledByHeading }]" :for="id('credits')">{{ m.credits }}</label>
      <div class="credits-row">
        <input
          :id="id('credits')"
          v-model="credits"
          class="input"
          inputmode="numeric"
          autocomplete="off"
          :placeholder="m.notSure"
          :aria-invalid="creditsErrors.length > 0 || undefined"
          :aria-describedby="describedBy('credits', creditsErrors)"
        />
        <span class="t2">{{ m.creditsUnit }}</span>
      </div>
      <p class="field-msg"><span v-if="creditsErrors.length" :id="`${id('credits')}-error`" role="alert" :lang="creditsCheck ? undefined : errorsLang" data-test="credits-error">{{ creditsErrors.join(' ') }}</span></p>
    </div>

    <div v-if="shows('internship')" class="field">
      <span class="label">{{ m.internship }}</span>
      <SelectMenu
        :id="id('internship')"
        v-model="internship"
        :aria-label="m.internship"
        :options="[{ value: '', label: m.notSure }, { value: NO_INTERNSHIP, label: m.noInternship }, ...termOptions]"
        :aria-invalid="errorsOf('internship').length > 0 || undefined"
        :aria-describedby="describedBy('internship', errorsOf('internship'))"
      />
      <p class="field-msg"><span v-if="errorsOf('internship').length" :id="`${id('internship')}-error`" role="alert" :lang="errorsLang">{{ errorsOf('internship').join(' ') }}</span></p>
    </div>
  </div>
</template>

<style scoped>
.goal-fields { display: grid; gap: 8px; }
.credits-row { display: flex; align-items: center; gap: 12px; }
.credits-row .input { width: 140px; }
.credits-row .t2 { font-size: var(--fs-md); }
.alone { align-content: center; justify-items: center; }
.alone .field { justify-items: center; text-align: center; }
.alone .credits-row { flex-direction: column; gap: 8px; }
.alone .credits-row .input { width: 200px; height: 72px; text-align: center; font-size: var(--fs-2xl); font-weight: 600; }
.alone .credits-row .input::placeholder { font-size: var(--fs-lg); font-weight: 400; }
</style>
