const PHONE = '(max-width: 620px)';
const CLOSE_AT_SHARE = 0.3;
const FLICK_PX_PER_MS = 0.6;
const FLICK_ENDS_WITHIN_MS = 80;
const HELD_BACK_PX = 24;
const CONTROLS = 'button, a, input, select, textarea';

interface Drag {
  pointer: number;
  from: number;
  height: number;
  lastY: number;
  lastAt: number;
  speed: number;
}

export interface SheetDragOptions {
  sheet: () => HTMLElement | undefined;
  canClose: () => boolean;
  close: () => void;
}

export interface SheetDrag {
  start: (event: PointerEvent) => void;
  move: (event: PointerEvent) => void;
  end: (event: PointerEvent) => void;
  cancel: () => void;
}

const heldBack = (distance: number): number => HELD_BACK_PX * (1 - Math.exp(-distance / (2 * HELD_BACK_PX)));

export function useSheetDrag({ sheet, canClose, close }: SheetDragOptions): SheetDrag {
  let drag: Drag | null = null;

  function place(distance: number, height: number): void {
    const el = sheet();
    if (!el) return;
    el.dataset.dragging = '';
    el.style.setProperty('--sheet-drag', `${canClose() ? distance : heldBack(distance)}px`);
    el.style.setProperty('--sheet-gone', String(canClose() ? Math.min(1, distance / height) : 0));
  }

  function letGo(): void {
    const el = sheet();
    drag = null;
    if (!el) return;
    delete el.dataset.dragging;
    el.style.removeProperty('--sheet-drag');
    el.style.removeProperty('--sheet-gone');
  }

  function start(event: PointerEvent): void {
    const el = sheet();
    if (!el || !event.isPrimary || event.button !== 0 || !matchMedia(PHONE).matches || (event.target as Element).closest(CONTROLS)) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, from: event.clientY, height: el.offsetHeight, lastY: event.clientY, lastAt: event.timeStamp, speed: 0 };
  }

  function move(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointer) return;
    const since = event.timeStamp - drag.lastAt;
    if (since > 0) drag.speed = (event.clientY - drag.lastY) / since;
    drag.lastY = event.clientY;
    drag.lastAt = event.timeStamp;
    place(Math.max(0, event.clientY - drag.from), drag.height);
  }

  function end(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointer) return;
    const distance = event.clientY - drag.from;
    const far = distance > drag.height * CLOSE_AT_SHARE;
    const stillMoving = event.timeStamp - drag.lastAt < FLICK_ENDS_WITHIN_MS;
    const flicked = distance > 0 && stillMoving && drag.speed > FLICK_PX_PER_MS;
    const closes = canClose() && (far || flicked);
    letGo();
    if (closes) close();
  }

  return { start, move, end, cancel: letGo };
}
