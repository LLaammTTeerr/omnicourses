const CHANNEL_MAX = 255;
const LINEAR_KNEE = 0.03928;
const LINEAR_SLOPE = 12.92;
const GAMMA_OFFSET = 0.055;
const GAMMA_SCALE = 1.055;
const GAMMA = 2.4;
const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722] as const;
const FLARE = 0.05;

export type Rgb = readonly [number, number, number];

function linearChannel(value: number): number {
  const c = value / CHANNEL_MAX;
  return c <= LINEAR_KNEE ? c / LINEAR_SLOPE : ((c + GAMMA_OFFSET) / GAMMA_SCALE) ** GAMMA;
}

function luminance([r, g, b]: Rgb): number {
  return LUMINANCE_WEIGHTS[0] * linearChannel(r) + LUMINANCE_WEIGHTS[1] * linearChannel(g) + LUMINANCE_WEIGHTS[2] * linearChannel(b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + FLARE) / (dark! + FLARE);
}
