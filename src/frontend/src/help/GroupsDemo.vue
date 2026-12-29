<script setup lang="ts">
import { useLocale } from '../locale.js';
import Icon from '../shell/Icon.vue';
import DemoPointer from './DemoPointer.vue';
import HelpDemo from './HelpDemo.vue';

const BEATS_MS = [1100, 900, 300, 1500];
const REACHED = 1;
const PRESSED = 2;
const OPENED = 3;
const DONE = 4;
const FULL_PERCENT = 100;
const GROUPS = [
  { key: 'core', name: { vi: 'Khoa học máy tính', en: 'Computer Science' }, passed: 24, total: 40 },
  { key: 'phys', name: { vi: 'Vật lý', en: 'Physics' }, passed: 8, total: 12 },
  { key: 'math', name: { vi: 'Toán học', en: 'Mathematics' }, passed: 16, total: 16 },
] as const;
const OPENS = 'phys';
const MISSING = { code: 'PH213', name: { vi: 'Vật lý đại cương III', en: 'General Physics III' } };
const WORDS = { vi: { missing: 'Chưa học' }, en: { missing: 'Not taken' } };

const locale = useLocale();
</script>

<template>
  <HelpDemo v-slot="{ beat }" :lengths="BEATS_MS">
    <ul>
      <li v-for="group in GROUPS" :key="group.key" :style="{ '--c': `var(--${group.key})` }">
        <div :class="['row', { pressed: group.key === OPENS && beat === PRESSED }]">
          <span class="mark"></span><span class="name">{{ group.name[locale.lang] }}</span>
          <span class="count"><b>{{ group.passed }}</b>/{{ group.total }}</span>
          <Icon name="down" size="sm" :class="['chevron', { turned: group.key === OPENS && beat >= OPENED }]" />
          <span class="meter"><i :style="{ width: `${(group.passed / group.total) * FULL_PERCENT}%` }"></i></span>
          <DemoPointer v-if="group.key === OPENS" class="hand" :pressed="beat === PRESSED" :away="beat < REACHED || beat === DONE" />
        </div>
        <div v-if="group.key === OPENS" :class="['collapse', { open: beat >= OPENED }]">
          <div><p class="course"><span class="code c hollow">{{ MISSING.code }}</span><span class="name">{{ MISSING.name[locale.lang] }}</span><span class="t2">{{ WORDS[locale.lang].missing }}</span></p></div>
        </div>
      </li>
    </ul>
  </HelpDemo>
</template>

<style scoped>
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; min-height: 14rem; align-content: start; }
li { border-radius: var(--r-sm); background: var(--surface); }
.row {
  position: relative; display: grid; grid-template-columns: 10px minmax(0, 1fr) auto 16px; align-items: center; gap: 8px 10px; padding: 12px;
  border-radius: var(--r-sm); font-size: var(--fs-md); transition: background-color var(--dur-press) var(--ease-out);
}
.row.pressed { background: var(--surface-3); }
.mark { width: 10px; height: 10px; border-radius: var(--r-pill); background: var(--c); }
.name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.count { color: var(--ink-3); font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
.count b { font-size: var(--fs-body); color: var(--ink); }
.chevron { color: var(--ink-3); transition: transform var(--dur-small) var(--ease-move); }
.chevron.turned { transform: rotate(180deg); }
.meter { grid-column: 2 / -1; height: 6px; }
.meter i { background: var(--c); }
.course { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; margin: 0 12px; padding: 10px 0 12px; border-top: 1px solid var(--line); font-size: var(--fs-sm); }
.hand { right: 0; top: 34%; }
</style>
