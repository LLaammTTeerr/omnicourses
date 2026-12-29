export const SKELETON_DELAY_MS = 200;
export const SKELETON_MIN_MS = 300;
export const SKELETON_HANDOVER_MS = 100;

let skeletonLeftAt = Number.NEGATIVE_INFINITY;

export function skeletonLeftTheScreen(): void {
  skeletonLeftAt = Date.now();
}

export function skeletonHasOnlyNowLeft(): boolean {
  return Date.now() - skeletonLeftAt < SKELETON_HANDOVER_MS;
}
