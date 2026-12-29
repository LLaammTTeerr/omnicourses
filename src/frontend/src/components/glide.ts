import type { Directive } from 'vue';

const CHOSEN_STATES = ['aria-pressed', 'aria-selected', 'aria-current'];
const CHOSEN = ':is([aria-pressed="true"], [aria-selected="true"], [aria-current="page"])';

type Glide = 'still' | 'moves' | 'gone';
interface Track {
  chosen: HTMLElement | null;
  place: string;
  stop: () => void;
}
const tracks = new WeakMap<HTMLElement, Track>();

const placeOf = ({ offsetLeft, offsetTop, offsetWidth, offsetHeight }: HTMLElement): readonly number[] => [offsetLeft, offsetTop, offsetWidth, offsetHeight];

function follow(element: HTMLElement, track: Track): void {
  const chosen = element.querySelector<HTMLElement>(CHOSEN);
  const before = track.chosen;
  track.chosen = chosen;
  if (!chosen) {
    setGlide(element, 'gone');
    return;
  }
  const place = placeOf(chosen);
  if (chosen === before && place.join() === track.place) return;
  track.place = place.join();
  setGlide(element, before && before !== chosen ? 'moves' : 'still');
  ['--glide-x', '--glide-y', '--glide-w', '--glide-h'].forEach((name, i) => element.style.setProperty(name, `${place[i]}px`));
}

function setGlide(element: HTMLElement, glide: Glide): void {
  element.dataset.glide = glide;
}

export const vGlide: Directive<HTMLElement, void> = {
  mounted(element) {
    if (typeof ResizeObserver !== 'function') return;
    const track: Track = { chosen: null, place: '', stop: () => undefined };
    const update = (): void => follow(element, track);
    const sizes = new ResizeObserver(update);
    const changes = new MutationObserver(update);
    track.stop = () => {
      sizes.disconnect();
      changes.disconnect();
    };
    tracks.set(element, track);
    setGlide(element, 'still');
    update();
    sizes.observe(element);
    for (const child of element.children) sizes.observe(child);
    changes.observe(element, { subtree: true, childList: true, attributeFilter: CHOSEN_STATES });
  },
  unmounted: (element) => tracks.get(element)?.stop(),
};
