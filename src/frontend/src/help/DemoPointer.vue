<script setup lang="ts">
defineProps<{ pressed?: boolean; away?: boolean }>();
</script>

<template>
  <span :class="['pointer', { pressed, away }]">
    <svg viewBox="0 0 24 24"><path d="M5 3.5 19 11l-6.2 1.8L9.6 19Z" /></svg>
  </span>
</template>

<style scoped>
.pointer {
  position: absolute; z-index: 3; width: 24px; height: 24px; opacity: 1;
  transition: transform var(--dur-scene) var(--ease-move), opacity var(--dur-small) var(--ease-out);
}
.pointer svg { display: block; width: 100%; height: 100%; transform-origin: 20% 15%; transition: transform var(--dur-press) var(--ease-out); fill: var(--ink); stroke: var(--surface); stroke-width: 1.5; stroke-linejoin: round; filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.25)); }
.pressed svg { transform: scale(0.86); }
.away { opacity: 0; transform: translate(56px, 72px); }
@media (pointer: coarse) {
  .pointer { width: 34px; height: 34px; border-radius: var(--r-pill); background: color-mix(in oklab, var(--ink) 22%, transparent); }
  .pointer svg { display: none; }
  .pressed { background: color-mix(in oklab, var(--ink) 36%, transparent); }
}
</style>
