<script setup lang="ts">
import { computed, type Component } from 'vue';
import { useRoute } from 'vue-router';
import ModalDialog from '../components/ModalDialog.vue';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { helpFor, keysEverywhere, type HelpDemoName } from './content.js';
import GroupsDemo from './GroupsDemo.vue';
import { HELP_MESSAGES } from './messages.js';
import PlannerDemo from './PlannerDemo.vue';
import { useHelp } from './store.js';
import TranscriptDemo from './TranscriptDemo.vue';

const DEMOS: Record<HelpDemoName, Component> = { planner: PlannerDemo, transcript: TranscriptDemo, groups: GroupsDemo };

const help = useHelp();
const route = useRoute();
const locale = useLocale();
const m = useMessages(HELP_MESSAGES);
const page = computed(() => helpFor(route.matched.map((record) => record.name)));
const keys = computed(() => [...(page.value.keys?.() ?? []), ...keysEverywhere()]);
</script>

<template>
  <ModalDialog :open="help.open" variant="drawer" labelledby="help-title" describedby="help-purpose" :title="m.titleFor(page.name[locale.lang])" data-test="help" @close="help.hide()">
    <p id="help-purpose" class="t2">{{ page.purpose[locale.lang] }}</p>
    <component :is="DEMOS[page.demo]" v-if="page.demo" />
    <ol class="steps" :aria-label="m.steps">
      <li v-for="step in page.steps" :key="step.text.en"><span class="mark"><Icon :name="step.icon" size="sm" /></span>{{ step.text[locale.lang] }}</li>
    </ol>
    <section class="keys" aria-labelledby="help-keys">
      <h3 id="help-keys">{{ m.keys }}</h3>
      <dl>
        <div v-for="{ chords, does } in keys" :key="does.en">
          <dt>{{ does[locale.lang] }}</dt>
          <dd><template v-for="(chord, i) in chords" :key="chord"><span v-if="i > 0" class="sr-only">{{ m.or }}</span><kbd>{{ chord }}</kbd></template></dd>
        </div>
      </dl>
    </section>
  </ModalDialog>
</template>

<style scoped>
.steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.steps li { display: grid; grid-template-columns: 32px minmax(0, 1fr); align-items: center; gap: 12px; line-height: 1.45; }
.mark { display: grid; place-items: center; width: 32px; height: 32px; border-radius: var(--r-sm); background: var(--surface-3); color: var(--acc-text); }
.keys { display: grid; gap: 4px; padding-top: 16px; border-top: 1px solid var(--line); }
dl { margin: 0; }
dl div { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 36px; font-size: var(--fs-md); }
dt { color: var(--ink-2); }
dd { display: flex; gap: 6px; margin: 0; }
kbd {
  display: inline-grid; place-items: center; min-width: 26px; min-height: 26px; padding: 0 7px; border: 1px solid var(--edge-strong); border-radius: var(--r-xs);
  background: var(--surface); font-family: var(--font); font-size: var(--fs-xs); font-weight: 600; line-height: 1; white-space: nowrap;
}
@media (hover: none) and (pointer: coarse) { .keys { display: none; } }
</style>
