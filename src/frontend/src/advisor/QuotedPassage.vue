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
      <component :is="formulaMarkup(block.tex)" v-else-if="block.kind === 'formula'" />
      <div v-else class="table-wrap">
        <table class="table">
          <thead><tr><th v-for="(cell, j) in block.head" :key="j" scope="col">{{ cell }}</th></tr></thead>
          <tbody>
            <tr v-for="(row, j) in block.rows" :key="j"><td v-for="(cell, k) in row" :key="k">{{ cell }}</td></tr>
          </tbody>
        </table>
      </div>
    </template>
  </blockquote>
</template>

<style scoped>
blockquote { margin: 0; display: grid; gap: 8px; font-size: 15.5px; line-height: 1.7; }
blockquote > * { min-width: 0; }
p { white-space: pre-line; overflow-wrap: anywhere; }
math { justify-self: start; font-size: 1.15em; }
.table { width: auto; font-variant-numeric: tabular-nums; }
.table th, .table td { padding: 5px 18px 5px 0; }
</style>
