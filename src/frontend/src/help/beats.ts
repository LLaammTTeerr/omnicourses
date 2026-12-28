import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef, type Ref } from 'vue';
import { prefersReducedMotion } from '../motion.js';

export interface Beats {
  beat: Readonly<Ref<number>>;
  playing: Readonly<Ref<boolean>>;
  ended: ComputedRef<boolean>;
  toggle: () => void;
}

export function useBeats(lengthsMs: readonly number[]): Beats {
  const last = lengthsMs.length;
  const beat = ref(last);
  const playing = ref(false);
  const ended = computed(() => beat.value === last);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function goOn(): void {
    if (ended.value) {
      playing.value = false;
      return;
    }
    timer = setTimeout(() => {
      beat.value += 1;
      goOn();
    }, lengthsMs[beat.value]);
  }

  function play(): void {
    if (ended.value) beat.value = 0;
    playing.value = true;
    goOn();
  }

  function pause(): void {
    clearTimeout(timer);
    playing.value = false;
  }

  onMounted(() => {
    if (!prefersReducedMotion()) play();
  });
  onBeforeUnmount(pause);
  return { beat, playing, ended, toggle: () => (playing.value ? pause() : play()) };
}
