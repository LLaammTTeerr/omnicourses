<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useAuth } from '../auth/store.js';
import { useMessages } from '../locale.js';
import { prefersReducedMotion } from '../motion.js';
import Icon from '../shell/Icon.vue';
import { LANDING_COPY } from './copy.js';

const auth = useAuth();
const m = useMessages(LANDING_COPY);
const root = ref<HTMLElement | null>(null);
const REVEAL_AT = 0.3;
let watcher: IntersectionObserver | undefined;

onMounted(() => {
  if (prefersReducedMotion() || !root.value || typeof IntersectionObserver === 'undefined') return;
  root.value.classList.add('waits');
  watcher = new IntersectionObserver(
    (entries) => entries.filter((e) => e.isIntersecting).forEach((e) => { e.target.classList.add('seen'); watcher?.unobserve(e.target); }),
    { threshold: REVEAL_AT },
  );
  root.value.querySelectorAll('[data-reveal]').forEach((el) => watcher!.observe(el));
});
onBeforeUnmount(() => watcher?.disconnect());
</script>

<template>
  <div ref="root" class="landing-end">
    <ul class="promises">
      <li v-for="promise in m.promises" :key="promise.title" data-reveal>
        <Icon :name="promise.icon" size="lg" />
        <div><h2>{{ promise.title }}</h2><p v-if="promise.text">{{ promise.text }}</p></div>
      </li>
    </ul>
    <div data-reveal>
      <div v-if="!auth.signedIn" class="last">
        <h2>{{ m.end }}</h2>
        <RouterLink class="btn primary" :to="{ name: 'sign-up' }">{{ m.start }}<Icon name="right" size="sm" /></RouterLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.landing-end { padding-top: clamp(64px, 10vh, 120px); }
.promises { list-style: none; margin: 0; padding: 0; }
.promises li { display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 24px; padding: clamp(24px, 3.4vw, 40px) 0; border-top: 1px solid var(--edge); align-items: start; }
.promises .icon { margin-top: 0.35em; color: var(--ink-3); }
.promises li > div { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 8px 48px; align-items: baseline; }
h2 { font-size: clamp(var(--fs-xl), 2.6vw, var(--fs-3xl)); font-weight: 600; letter-spacing: -0.03em; line-height: 1.15; text-wrap: balance; }
.promises p { font-size: var(--fs-lg); color: var(--ink-2); text-wrap: pretty; }
.last { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 20px; padding: clamp(36px, 5vw, 64px) 0 clamp(16px, 3vw, 40px); border-top: 1px solid var(--edge); }
.last h2 { font-size: clamp(var(--fs-3xl), 4vw, var(--fs-caption)); font-weight: 700; letter-spacing: -0.04em; }
.last .btn { min-height: 52px; padding: 0 24px; font-size: var(--fs-lg); border-radius: var(--r); }
.waits [data-reveal] { opacity: 0; transform: translateY(36px); transition: opacity var(--dur-scene) var(--ease-out), transform var(--dur-scene) var(--ease-out); }
.waits [data-reveal].seen { opacity: 1; transform: none; }
@media (max-width: 760px) {
  .promises li { gap: 16px; }
  .promises li > div { grid-template-columns: minmax(0, 1fr); }
}
</style>
