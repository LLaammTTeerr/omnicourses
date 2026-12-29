<script lang="ts">
let playedThisVisit = false;
</script>

<script setup lang="ts">
import { onMounted } from 'vue';
import type { GroupId } from '../groups.js';

type Tone = GroupId | 'white';
interface Square {
  key: number;
  x: number;
  y: number;
  tone: Tone;
  turn: number;
}

const COLUMNS = 17;
const ROWS = 40;
const PITCH = 39;
const SIDE = 34;
const CORNER = 7;
const MARGIN = 18;
const TONES: readonly Tone[] = ['white', 'eng', 'white', 'phys', 'white', 'pol', 'white', 'white'];
const PATTERN_LENGTH = 37;
const WIDTH = COLUMNS * PITCH - (PITCH - SIDE) + 2 * MARGIN;
const HEIGHT = ROWS * PITCH;

const slotOf = (index: number) => (index * 7 + (index % 11) * 13) % PATTERN_LENGTH;

const squares: Square[] = Array.from({ length: COLUMNS * ROWS }, (_, index) => index).flatMap((index) => {
  const tone = TONES[slotOf(index)];
  const column = index % COLUMNS;
  const row = Math.floor(index / COLUMNS);
  return tone ? [{ key: index, x: MARGIN + column * PITCH, y: MARGIN + row * PITCH, tone, turn: column + row }] : [];
});

const enters = !playedThisVisit;
onMounted(() => {
  playedThisVisit = true;
});
</script>

<template>
  <svg :class="['entry-squares', { enters }]" :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" preserveAspectRatio="xMidYMin slice" focusable="false">
    <defs>
      <pattern id="entry-quiet" :x="MARGIN" :y="MARGIN" :width="PITCH" :height="PITCH" patternUnits="userSpaceOnUse">
        <rect class="quiet" :width="SIDE" :height="SIDE" :rx="CORNER" />
      </pattern>
    </defs>
    <rect :x="MARGIN" :y="MARGIN" :width="COLUMNS * PITCH" :height="HEIGHT" fill="url(#entry-quiet)" />
    <rect v-for="square in squares" :key="square.key" :class="['square', square.tone === 'white' ? 'white' : `g-${square.tone}`]" :x="square.x" :y="square.y" :width="SIDE" :height="SIDE" :rx="CORNER" :style="{ '--turn': square.turn }" />
  </svg>
</template>

<style scoped>
.entry-squares { display: block; width: 100%; height: 100%; }
.quiet { fill: var(--acc-ink); opacity: 0.12; }
.square { fill: var(--c); transform-box: fill-box; transform-origin: center; }
.white { fill: var(--acc-ink); opacity: 0.92; }
.enters .square { animation: square-in var(--dur-large) var(--ease-out) backwards; animation-delay: calc(var(--turn) * 16ms); }
@keyframes square-in { from { opacity: 0; transform: scale(0.7); } }
</style>
