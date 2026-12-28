<script setup lang="ts">
import { computed } from 'vue';
import { chordHint } from '../components/key-hint.js';
import { useLocale } from '../locale.js';
import Icon from '../shell/Icon.vue';
import HelpDemo from './HelpDemo.vue';

const BEATS_MS = [1000, 350, 900, 900];
const PRESSED = 1;
const PASTED = 2;
const READ = 3;
const ROWS = [
  { code: 'CS160', name: { vi: 'Nhập môn Tin học', en: 'Introduction to Computer Science' }, credits: 4, grade: 9.1, group: 'core' },
  { code: 'MTH251', name: { vi: 'Vi tích phân I', en: 'Calculus I' }, credits: 4, grade: 8.2, group: 'math' },
  { code: 'PH211', name: { vi: 'Vật lý đại cương I', en: 'General Physics I' }, credits: 4, grade: 7.6, group: 'phys' },
] as const;

const locale = useLocale();
const written = computed(() => new Intl.NumberFormat(locale.lang === 'vi' ? 'vi-VN' : 'en-GB', { minimumFractionDigits: 1 }));
const found = computed(() => (locale.lang === 'vi' ? `Đọc được ${ROWS.length} môn` : `${ROWS.length} courses found`));
</script>

<template>
  <HelpDemo v-slot="{ beat }" :lengths="BEATS_MS">
    <div class="paste">
      <kbd :class="['paste-key', { pressed: beat === PRESSED, used: beat >= PASTED }]">{{ chordHint('V') }}</kbd>
      <Transition name="swap"><pre v-if="beat >= PASTED"><template v-for="row in ROWS" :key="row.code">{{ `${row.code.padEnd(8)}${row.credits}  ${written.format(row.grade)}\n` }}</template></pre></Transition>
    </div>
    <p :class="['found', { shown: beat >= READ }]"><Icon name="check" size="sm" :class="{ drawn: beat >= READ }" />{{ found }}</p>
    <ul>
      <li v-for="(row, i) in ROWS" :key="row.code" :class="{ shown: beat >= READ }" :style="{ '--c': `var(--${row.group})`, '--turn': i }">
        <span class="name">{{ row.name[locale.lang] }}</span><b>{{ written.format(row.grade) }}</b>
        <span class="code c">{{ row.code }}</span>
      </li>
    </ul>
  </HelpDemo>
</template>

<style scoped>
.paste { position: relative; height: 5.75rem; padding: 12px; border: 1px solid var(--field-edge); border-radius: var(--r-sm); background: var(--surface); overflow: hidden; }
pre { margin: 0; font-family: var(--mono); font-size: var(--fs-xs); line-height: 1.75; color: var(--ink-2); }
.paste-key {
  position: absolute; left: 50%; top: 50%; padding: 6px 12px; border: 1px solid var(--edge-strong); border-radius: var(--r-sm); background: var(--surface); box-shadow: 0 2px 0 var(--edge-strong);
  font-family: var(--font); font-size: var(--fs-md); font-weight: 600; transform: translate(-50%, -50%);
  transition: transform var(--dur-press) var(--ease-out), box-shadow var(--dur-press) var(--ease-out), opacity var(--dur-small) var(--ease-out);
}
.paste-key.pressed { transform: translate(-50%, calc(-50% + 2px)); box-shadow: 0 0 0 var(--edge-strong); }
.paste-key.used { opacity: 0; }
.found { display: flex; align-items: center; gap: 6px; margin: 10px 0; font-size: var(--fs-sm); font-weight: 600; color: color-mix(in oklab, var(--ok) 75%, var(--ink)); opacity: 0; transition: opacity var(--dur-small) var(--ease-out); }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
li {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 12px; padding: 8px 12px; border-radius: var(--r-sm); background: var(--surface); font-size: var(--fs-md);
  opacity: 0; transform: translateY(8px);
  transition: opacity var(--dur-medium) var(--ease-out) calc(var(--turn) * var(--stagger-step)), transform var(--dur-medium) var(--ease-spring) calc(var(--turn) * var(--stagger-step));
}
li b { grid-row: span 2; align-self: center; font-variant-numeric: tabular-nums; }
.name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shown { opacity: 1; transform: none; }
</style>
