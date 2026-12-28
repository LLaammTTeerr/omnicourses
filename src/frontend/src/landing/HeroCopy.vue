<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { HOME_SIGNED_IN } from '../auth/redirect.js';
import { useAuth } from '../auth/store.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { LANDING_COPY } from './copy.js';

const auth = useAuth();
const m = useMessages(LANDING_COPY);
</script>

<template>
  <div class="hero-copy">
    <h1 id="l-title">{{ m.title }}</h1>
    <p>{{ m.lead }}</p>
    <div class="cta">
      <RouterLink v-if="auth.signedIn" class="btn primary" :to="HOME_SIGNED_IN">{{ m.open }}<Icon name="right" size="sm" /></RouterLink>
      <RouterLink v-else class="btn primary" :to="{ name: 'sign-up' }">{{ m.start }}<Icon name="right" size="sm" /></RouterLink>
      <RouterLink class="btn" :to="{ name: 'guides' }"><Icon name="book" size="sm" />{{ m.guides }}</RouterLink>
    </div>
  </div>
</template>

<style scoped>
.hero-copy { display: grid; gap: 18px; justify-items: start; }
h1 { font-size: clamp(var(--fs-3xl), 4.7vw, var(--fs-display)); line-height: 1.03; letter-spacing: -0.045em; max-width: 21ch; text-wrap: balance; }
p { font-size: var(--fs-lg); line-height: 1.5; color: var(--ink-2); max-width: 46ch; text-wrap: pretty; }
.cta { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
.cta .btn { min-height: 50px; padding: 0 22px; font-size: var(--fs-lg); border-radius: var(--r); }
@media (min-width: 721px) { .hero-copy { width: 42vw; max-width: 620px; } }
@media (max-width: 720px) {
  .hero-copy { gap: 14px; }
  h1 { font-size: clamp(var(--fs-3xl), 8.8vw, var(--fs-hero)); }
  .cta { flex-wrap: nowrap; width: 100%; gap: 8px; }
  .cta .btn { flex: 1 1 auto; padding: 0 12px; font-size: var(--fs-body); min-height: 48px; }
}
@media (max-width: 400px) {
  .cta .icon { display: none; }
  .cta .btn { padding: 0 8px; }
}
</style>
