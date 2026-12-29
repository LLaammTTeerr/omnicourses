<script setup lang="ts">
const LAST_LINE_WIDTH = '62%';
const ROW_CELL_WIDTHS = ['72%', '48%', '56%', '40%'];

withDefaults(
  defineProps<{
    shape?: 'text' | 'block' | 'circle' | 'row';
    lines?: number;
    width?: string;
    height?: string;
    count?: number;
    columns?: number;
  }>(),
  { shape: 'text', lines: 1, width: '100%', count: 1, columns: 3 },
);

const lineWidth = (line: number, lines: number, width: string) => (lines > 1 && line === lines ? LAST_LINE_WIDTH : width);
const cellWidth = (cell: number) => ROW_CELL_WIDTHS[(cell - 1) % ROW_CELL_WIDTHS.length];
</script>

<template>
  <span v-if="shape === 'text'" class="sk-lines" aria-hidden="true">
    <span v-for="line in lines" :key="line" class="sk-line"><span class="sk sk-bar" :style="{ width: lineWidth(line, lines, width), height }"></span></span>
  </span>
  <span v-else-if="shape === 'row'" class="sk-rows" aria-hidden="true">
    <span v-for="row in count" :key="row" class="sk-row" :style="{ '--sk-columns': columns, height }">
      <span v-for="cell in columns" :key="cell" class="sk sk-bar" :style="{ width: cellWidth(cell) }"></span>
    </span>
  </span>
  <span v-else-if="shape === 'circle'" class="sk sk-circle" aria-hidden="true" :style="{ width, height: width }"></span>
  <span v-else class="sk sk-block" aria-hidden="true" :style="{ width, height }"></span>
</template>

<style scoped>
.sk-lines, .sk-rows { display: grid; min-width: 0; }
.sk-line { display: flex; align-items: center; min-height: 1lh; }
.sk-bar { display: block; height: 0.8em; max-width: 100%; border-radius: var(--r-xs); }
.sk-row {
  display: grid; grid-template-columns: repeat(var(--sk-columns), minmax(0, 1fr)); align-items: center; gap: 16px;
  height: 48px; padding: 0 16px; border-bottom: 1px solid var(--line);
}
.sk-row:last-child { border-bottom: 0; }
.sk-block { display: block; max-width: 100%; min-height: 1lh; border-radius: var(--r); }
.sk-circle { display: block; flex: none; border-radius: var(--r-pill); }
</style>
