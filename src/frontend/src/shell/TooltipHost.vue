<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

const ID = 'app-tooltip';
const DELAY = 350;
const GAP_PX = 8;
const EDGE_MARGIN_PX = 8;
const FLIP_CLEARANCE_PX = 10;

const text = ref('');
const shown = ref(false);
const place = ref({ top: 0, left: 0, below: false });
const el = ref<HTMLElement | null>(null);
let owner: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

const removal = new MutationObserver(() => {
  if (owner && !owner.isConnected) release();
});

const busy = () => document.body.classList.contains('dragging');

function release(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (owner) {
    const kept = owner.dataset.tipTitle;
    if (kept !== undefined && !owner.hasAttribute('title')) owner.setAttribute('title', kept);
    delete owner.dataset.tipTitle;
    if (owner.getAttribute('aria-describedby') === ID) owner.removeAttribute('aria-describedby');
  }
  owner = null;
  removal.disconnect();
  shown.value = false;
}

async function reveal(): Promise<void> {
  if (!owner || busy() || owner.closest('dialog[open]')) {
    if (owner?.closest('dialog[open]')) release();
    return;
  }
  shown.value = true;
  const shownFor = owner;
  if (!shownFor.hasAttribute('aria-describedby')) shownFor.setAttribute('aria-describedby', ID);
  await nextTick();
  if (owner !== shownFor) return;
  const r = shownFor.getBoundingClientRect();
  const tip = el.value?.getBoundingClientRect();
  const w = tip?.width ?? 0;
  const h = tip?.height ?? 0;
  const below = r.top - h - FLIP_CLEARANCE_PX < EDGE_MARGIN_PX;
  const left = Math.max(EDGE_MARGIN_PX + w / 2, Math.min(window.innerWidth - EDGE_MARGIN_PX - w / 2, r.left + r.width / 2));
  place.value = { top: below ? r.bottom + GAP_PX : r.top - GAP_PX, left, below };
}

function take(target: EventTarget | null, now: boolean): void {
  const found = (target as Element | null)?.closest?.<HTMLElement>('[title], [data-tip-title]');
  if (!found || found === owner) return;
  release();
  if (busy() || found.closest('dialog[open]')) return;
  const title = found.getAttribute('title') ?? found.dataset.tipTitle ?? '';
  if (!title.trim()) return;
  owner = found;
  removal.observe(document.body, { childList: true, subtree: true });
  found.dataset.tipTitle = title;
  found.removeAttribute('title');
  text.value = title;
  if (now) void reveal();
  else timer = setTimeout(() => void reveal(), DELAY);
}

function leave(event: Event): void {
  if (!owner) return;
  const to = (event as PointerEvent | FocusEvent).relatedTarget as Node | null;
  if (to && owner.contains(to)) return;
  release();
}
const onOver = (e: Event) => take(e.target, false);
const onFocus = (e: Event) => {
  const t = e.target as Element | null;
  if (t?.matches?.(':focus-visible') !== false) take(t, true);
};
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') release();
};
const onAway = () => release();

onMounted(() => {
  document.addEventListener('pointerover', onOver);
  document.addEventListener('pointerout', leave);
  document.addEventListener('focusin', onFocus);
  document.addEventListener('focusout', leave);
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onAway, true);
  window.addEventListener('scroll', onAway, true);
});
onBeforeUnmount(() => {
  release();
  document.removeEventListener('pointerover', onOver);
  document.removeEventListener('pointerout', leave);
  document.removeEventListener('focusin', onFocus);
  document.removeEventListener('focusout', leave);
  document.removeEventListener('keydown', onKey);
  document.removeEventListener('pointerdown', onAway, true);
  window.removeEventListener('scroll', onAway, true);
});
</script>

<template>
  <div
    :id="ID"
    ref="el"
    class="app-tooltip"
    :class="{ below: place.below }"
    role="tooltip"
    :hidden="!shown"
    :style="{ top: `${place.top}px`, left: `${place.left}px` }"
  >{{ text }}</div>
</template>

<style scoped>
.app-tooltip {
  position: fixed; z-index: 130; pointer-events: none; width: max-content; max-width: min(320px, calc(100vw - 16px));
  padding: 7px 10px; border-radius: var(--r-sm); background: #fff; color: #14161c; border: 1px solid rgba(16, 24, 40, 0.22);
  font: 600 var(--fs-sm)/1.4 var(--font); letter-spacing: 0; white-space: pre-line; text-align: left;
  box-shadow: var(--shadow-lg); transform: translate(-50%, -100%); animation: tip-in var(--dur-small) var(--ease-out);
}
.app-tooltip.below { transform: translate(-50%, 0); animation-name: tip-in-below; }
.app-tooltip::after {
  content: ''; position: absolute; left: 50%; bottom: -4px; width: 8px; height: 8px; margin-left: -4px;
  background: inherit; transform: rotate(45deg); border-radius: 1px;
  border: solid rgba(16, 24, 40, 0.22); border-width: 0 1px 1px 0;
}
.app-tooltip.below::after { bottom: auto; top: -5px; border-width: 1px 0 0 1px; }
.app-tooltip:not(.below)::after { bottom: -5px; }
@keyframes tip-in { from { opacity: 0; transform: translate(-50%, calc(-100% + 4px)) scale(0.96); } }
@keyframes tip-in-below { from { opacity: 0; transform: translate(-50%, -4px) scale(0.96); } }
</style>
