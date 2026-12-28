<script setup lang="ts">
import { computed } from 'vue';
import CourseTile from '../components/CourseTile.vue';
import type { CourseState } from '../components/course-state.js';
import { useLocale } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termName, type Term } from '../terms.js';
import DemoPointer from './DemoPointer.vue';
import HelpDemo from './HelpDemo.vue';

const BEATS_MS = [1100, 900, 450, 1000, 500];
const REACHED = 1;
const LIFTED = 2;
const CARRIED = 3;
const DROPPED = 4;
const DONE = 5;
const FIRST = { code: 'CS469', name: { vi: 'Đồ án tốt nghiệp thực tế I', en: 'Capstone Project I' } };
const SECOND = { code: 'CS470', name: { vi: 'Đồ án tốt nghiệp thực tế II', en: 'Capstone Project II' } };
const CREDITS = 5;
const EARLIER: Term = { year: 2028, number: 1 };
const LATER: Term = { year: 2028, number: 2 };
const PLANNED: CourseState = { kind: 'planned' };
const BROKEN: CourseState = { kind: 'needs', courseCode: FIRST.code };

const locale = useLocale();
const WORDS = {
  vi: { problem: '1 lỗi', fine: 'Không có lỗi' },
  en: { problem: '1 problem', fine: 'No problems' },
};
const words = computed(() => WORDS[locale.lang]);
const isHeld = (beat: number): boolean => beat === LIFTED || beat === CARRIED;
</script>

<template>
  <HelpDemo v-slot="{ beat }" :lengths="BEATS_MS">
    <div class="check">
      <Transition name="swap-blur"><span v-if="beat < DROPPED" key="problem" class="chip bad"><Icon name="alert" size="sm" />{{ words.problem }}</span><span v-else key="fine" class="chip ok"><Icon name="check" size="sm" class="drawn" />{{ words.fine }}</span></Transition>
    </div>
    <div class="terms">
      <section class="term">
        <h4>{{ termName(EARLIER, locale.lang) }}</h4>
        <div class="slots">
          <CourseTile :code="FIRST.code" :name="FIRST.name[locale.lang]" :credits="CREDITS" group="thesis" context="board" :state="PLANNED" />
          <span class="slot"></span>
        </div>
      </section>
      <section :class="['term', { over: beat === CARRIED }]">
        <h4>{{ termName(LATER, locale.lang) }}</h4>
        <div class="slots"><span class="slot"></span></div>
      </section>
      <div :class="['mover', { moved: beat >= CARRIED }]">
        <CourseTile :code="SECOND.code" :name="SECOND.name[locale.lang]" :credits="CREDITS" group="thesis" context="board" :state="beat >= DROPPED ? PLANNED : BROKEN" :drag="isHeld(beat) ? 'lifted' : null" />
        <DemoPointer class="hand" :pressed="isHeld(beat)" :away="beat < REACHED || beat === DONE" />
      </div>
    </div>
  </HelpDemo>
</template>

<style scoped>
.check { display: grid; justify-items: start; margin-bottom: 10px; }
.check > * { grid-area: 1 / 1; }
.terms { --tile: 8.25rem; --gap: 10px; --head: 1.75rem; --pad: 10px; --side: calc((100% - 2 * var(--pad) - var(--gap)) / 2); position: relative; display: grid; gap: var(--gap); }
.term { padding: 0 var(--pad) var(--pad); border-radius: var(--r-sm); background: var(--surface-3); transition: box-shadow var(--dur-small) var(--ease-out); }
.term.over { box-shadow: inset 0 0 0 2px var(--info); }
h4 { display: flex; align-items: center; height: var(--head); font-size: var(--fs-sm); font-weight: 600; }
.slots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--gap); }
.slots > * { height: var(--tile); }
.slot { border: 1px dashed var(--edge-strong); border-radius: var(--r-sm); }
.mover {
  position: absolute; top: var(--head); left: calc(var(--pad) + var(--side) + var(--gap)); width: var(--side); height: var(--tile);
  transition: transform var(--dur-scene) var(--ease-move);
}
.mover.moved { transform: translate(calc(-100% - var(--gap)), calc(100% + var(--pad) + var(--gap) + var(--head))); }
.hand { left: 58%; top: 56%; }
</style>
