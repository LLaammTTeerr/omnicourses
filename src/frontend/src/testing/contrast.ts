const OPAQUE = 1;
const CHANNEL_MAX = 255;
const LINEAR_KNEE = 0.03928;
const LINEAR_SLOPE = 12.92;
const GAMMA_OFFSET = 0.055;
const GAMMA_SCALE = 1.055;
const GAMMA = 2.4;
const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722] as const;
const FLARE = 0.05;

type Rgba = [number, number, number, number];

const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;

function rgba(css: string): Rgba {
  canvas.clearRect(0, 0, 1, 1);
  canvas.fillStyle = css;
  canvas.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!, a! / CHANNEL_MAX];
}

/** The product of the opacity of an element and its ancestors: what the page multiplies its paint by. */
function opacityOf(el: Element): number {
  let product = 1;
  for (let e: Element | null = el; e; e = e.parentElement) product *= Number(getComputedStyle(e).opacity);
  return product;
}

const faded = ([r, g, b, a]: Rgba, opacity: number): Rgba => [r, g, b, a * opacity];

const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map((i) => top[i]! * top[3] + under[i]! * (1 - top[3])).concat(OPAQUE) as Rgba;

function background(el: Element): Rgba {
  const layers: Rgba[] = [];
  for (let e: Element | null = el; e; e = e.parentElement) {
    const layer = faded(rgba(getComputedStyle(e).backgroundColor), opacityOf(e));
    if (layer[3] > 0) layers.push(layer);
    if (layer[3] >= OPAQUE) break;
  }
  return layers.reverse().reduce((under, layer) => over(layer, under), rgba(getComputedStyle(document.body).backgroundColor));
}

function luminance([r, g, b]: Rgba): number {
  const linear = (v: number) => {
    const c = v / CHANNEL_MAX;
    return c <= LINEAR_KNEE ? c / LINEAR_SLOPE : ((c + GAMMA_OFFSET) / GAMMA_SCALE) ** GAMMA;
  };
  return LUMINANCE_WEIGHTS[0] * linear(r) + LUMINANCE_WEIGHTS[1] * linear(g) + LUMINANCE_WEIGHTS[2] * linear(b);
}

/** The WCAG contrast ratio of an element's text colour against what is painted under it, with every opacity applied. */
export function textContrast(el: Element): number {
  const under = background(el);
  const text = over(faded(rgba(getComputedStyle(el).color), opacityOf(el)), under);
  const [light, dark] = [luminance(text), luminance(under)].sort((x, y) => y - x);
  return (light! + FLARE) / (dark! + FLARE);
}
