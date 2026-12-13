import { contrastRatio } from './wcag.js';

const OPAQUE = 1;
const CHANNEL_MAX = 255;

type Rgba = [number, number, number, number];

const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;

function rgba(css: string): Rgba {
  canvas.clearRect(0, 0, 1, 1);
  canvas.fillStyle = css;
  canvas.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!, a! / CHANNEL_MAX];
}

export const colourAlpha = (css: string): number => rgba(css)[3];

function effectiveOpacity(el: Element): number {
  let product = 1;
  for (let e: Element | null = el; e; e = e.parentElement) product *= Number(getComputedStyle(e).opacity);
  return product;
}

const faded = ([r, g, b, a]: Rgba, opacity: number): Rgba => [r, g, b, a * opacity];

const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map((i) => top[i]! * top[3] + under[i]! * (1 - top[3])).concat(OPAQUE) as Rgba;

function background(el: Element): Rgba {
  const layers: Rgba[] = [];
  for (let e: Element | null = el; e; e = e.parentElement) {
    const layer = faded(rgba(getComputedStyle(e).backgroundColor), effectiveOpacity(e));
    if (layer[3] > 0) layers.push(layer);
    if (layer[3] >= OPAQUE) break;
  }
  return layers.reverse().reduce((under, layer) => over(layer, under), rgba(getComputedStyle(document.body).backgroundColor));
}

const ratio = ([r1, g1, b1]: Rgba, [r2, g2, b2]: Rgba): number => contrastRatio([r1, g1, b1], [r2, g2, b2]);

export function textContrast(el: Element): number {
  const under = background(el);
  return ratio(over(faded(rgba(getComputedStyle(el).color), effectiveOpacity(el)), under), under);
}

export function borderContrast(el: Element): number {
  const under = background(el.parentElement!);
  return ratio(over(faded(rgba(getComputedStyle(el).borderTopColor), effectiveOpacity(el)), under), under);
}
