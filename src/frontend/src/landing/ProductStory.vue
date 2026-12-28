<script setup lang="ts">
import { computed, ref } from 'vue';
import { useMessages } from '../locale.js';
import AppWindow from './AppWindow.vue';
import { LANDING_COPY } from './copy.js';
import HeroCopy from './HeroCopy.vue';
import { clamp, eased, mix, useCalm, useScrollProgress, useSize } from './scroll.js';

const m = useMessages(LANDING_COPY);
const story = ref<HTMLElement | null>(null);
const pin = ref<HTMLElement | null>(null);
const hero = ref<HTMLElement | null>(null);
const at = useScrollProgress(story);
const { height: heroHeight } = useSize(hero);
const { width, height } = useSize(pin);
const calm = useCalm();

const PHONE = 720;
const FADE = 0.035;
const TRAVEL_PX = 16;
const HERO_LEAVES = 0.02;
const WINDOW_CENTRED = 0.15;
const BEFORE_START = -1;
const AFTER_END = 2;
const CHAPTERS = [
  { id: 'groups', from: 0.14, to: 0.38, rest: 0.3 },
  { id: 'rule', from: 0.42, to: 0.71, rest: 0.59 },
  { id: 'ask', from: 0.75, to: AFTER_END, rest: 1 },
] as const;
const CLOSE_UP = 1.04;
const HERO_LEFT = 0.48;
const BELOW_PX = 24;
const BELOW_HERO_PX = 48;
const SPARE_ABOVE = 0.5;
const CAPTION_REACH_PX = 24;
const phone = computed(() => width.value > 0 && width.value <= PHONE);
const design = computed(() => (phone.value ? { width: 372, lowest: 480, tallest: 680, caption: 92, side: 16 } : { width: 1180, lowest: 680, tallest: 680, caption: 118, side: 48 }));
const room = computed(() => ({ width: width.value - 2 * design.value.side, height: height.value - design.value.caption - BELOW_PX }));
const tall = computed(() => clamp(Math.round((room.value.height * design.value.width) / room.value.width), design.value.lowest, design.value.tallest));
const fit = computed(() => Math.min(room.value.width / design.value.width, room.value.height / tall.value));
const spare = computed(() => Math.max(0, room.value.height - tall.value * fit.value));
const captionDrop = computed(() => Math.max(spare.value / 4, spare.value * SPARE_ABOVE - CAPTION_REACH_PX));
const rise = computed(() => eased(at.value, HERO_LEAVES, WINDOW_CENTRED));
const windowAt = computed(() => {
  const scale = mix(phone.value ? fit.value : fit.value * CLOSE_UP, fit.value, rise.value);
  const centred = (width.value - design.value.width * fit.value) / 2;
  const x = phone.value ? centred : mix(width.value * HERO_LEFT, centred, rise.value);
  const y = mix(phone.value ? heroHeight.value + BELOW_HERO_PX : BELOW_HERO_PX, design.value.caption + spare.value * SPARE_ABOVE, rise.value);
  return { transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(4)})` };
});
const openingSize = computed(() => (phone.value ? {} : { minHeight: `${tall.value * fit.value + 2 * BELOW_HERO_PX}px` }));
const chapters = computed(() => CHAPTERS.map((chapter) => ({ ...chapter, text: m.value[chapter.id] })));
const motion = (from: number, to: number) => {
  const shown = eased(at.value, from, from + FADE);
  const gone = eased(at.value, to, to + FADE);
  return { opacity: shown * (1 - gone), transform: `translate3d(0, ${(1 - shown) * TRAVEL_PX - gone * TRAVEL_PX}px, 0)` };
};
const heroMotion = computed(() => {
  const style = motion(BEFORE_START, HERO_LEAVES);
  return { ...style, visibility: style.opacity > 0 ? ('visible' as const) : ('hidden' as const) };
});
</script>

<template>
  <section v-if="!calm" ref="story" class="story" aria-labelledby="l-title">
    <div ref="pin" class="pin">
      <div v-if="width" class="holder" :style="windowAt" inert aria-hidden="true"><AppWindow class="arrives" :at="at" :phone="phone" :height="tall" /></div>
      <div ref="hero" class="words hero" :style="heroMotion"><HeroCopy /></div>
      <h2 v-for="chapter in chapters" :key="chapter.id" class="words caption" :style="{ ...motion(chapter.from, chapter.to), marginTop: `${captionDrop}px` }">{{ chapter.text }}</h2>
    </div>
  </section>
  <div v-else ref="pin" class="calm">
    <section class="opening" aria-labelledby="l-title" :style="openingSize"><div ref="hero"><HeroCopy /></div><div v-if="width && !phone" class="holder" :style="{ transform: `scale(${fit})`, left: `${HERO_LEFT * 100}%`, top: `${BELOW_HERO_PX}px` }" inert aria-hidden="true"><AppWindow :at="0" :phone="false" :height="tall" /></div></section>
    <section v-for="chapter in chapters" :key="chapter.id">
      <h2 class="caption">{{ chapter.text }}</h2>
      <div v-if="width" class="frame" :style="{ height: `${tall * fit}px` }"><div class="holder" :style="{ transform: `scale(${fit})`, left: `${(width - design.width * fit) / 2}px` }" inert aria-hidden="true"><AppWindow :at="chapter.rest" :phone="phone" :height="tall" /></div></div>
    </section>
  </div>
</template>

<style scoped>
:global(html:has(.story, .calm)) { overflow-x: clip; }
.story { height: 560svh; }
.story, .calm { width: 100vw; margin: -32px calc(50% - 50vw) 0; }
.pin { position: sticky; top: var(--topbar-height, 63px); height: calc(100svh - var(--topbar-height, 63px)); overflow: clip; }
.holder { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform; }
.arrives { animation: arrive var(--dur-scene) var(--ease-out) backwards; }
@keyframes arrive { from { transform: translateX(120px); opacity: 0; } }
.words { position: absolute; left: 16px; right: 16px; top: clamp(20px, 4.4vh, 48px); text-align: center; }
.words.hero { left: clamp(16px, 4vw, 48px); right: auto; top: clamp(40px, 19vh, 190px); text-align: left; }
.caption { text-align: center; font-size: clamp(var(--fs-2xl), 3.6vw, var(--fs-caption)); font-weight: 700; letter-spacing: -0.04em; line-height: 1.05; text-wrap: balance; pointer-events: none; }
.calm section { padding: 48px clamp(16px, 4vw, 48px); }
.calm .opening { position: relative; overflow-x: clip; }
@media (min-width: 721px) { .calm .opening { display: grid; align-items: center; justify-items: start; } }
.calm .caption { margin-bottom: 28px; }
.calm .frame { position: relative; margin: 0 calc(-1 * clamp(16px, 4vw, 48px)); }
@media (max-width: 720px) {
  .story { height: 500svh; }
  .words, .words.hero { top: 24px; }
  .words.hero { right: 16px; }
}
</style>
