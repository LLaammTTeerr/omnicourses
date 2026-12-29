<script setup lang="ts">
import { computed } from 'vue';
import { formulaMarkup, passageBlocks } from './passage.js';

const props = defineProps<{ text: string }>();
const blocks = computed(() => passageBlocks(props.text));
</script>

<template>
  <blockquote lang="vi">
    <template v-for="(block, i) in blocks" :key="i">
      <p v-if="block.kind === 'text'">{{ block.text }}</p>
      <div v-else-if="block.kind === 'formula'"><component :is="formulaMarkup(block.tex)" /></div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead><tr><th v-for="(cell, j) in block.head" :key="j" scope="col">{{ cell }}</th></tr></thead>
          <tbody>
            <tr v-for="(row, j) in block.rows" :key="j">
              <td v-for="(cell, k) in row" :key="k"><template v-for="(word, n) in cell.split(' ')" :key="n"><span class="word">{{ word }}</span>{{ ' ' }}</template></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </blockquote>
</template>

<style scoped>
blockquote { margin: 0; padding: 14px; border-radius: var(--r-sm); background: var(--surface); display: grid; gap: 8px; font-size: var(--fs-body); line-height: 1.7; }
blockquote > * { min-width: 0; }
@media (max-width: 620px) { blockquote { padding: 12px 6px; } }
p { white-space: pre-line; overflow-wrap: anywhere; }
math { font-size: 1.3em; }
.table { width: auto; font-size: clamp(var(--fs-sm), 3.6vw, var(--fs-md)); font-variant-numeric: tabular-nums; }
.table th, .table td { padding: 5px clamp(8px, 2.4vw, 18px) 5px 0; }
.table th:last-child, .table td:last-child { padding-right: 0; }
.word { white-space: nowrap; }
</style>
