const FONT = "'Be Vietnam Pro'";
const LATIN_AND_VIETNAMESE = 'Hưã';
const WEIGHTS = [400, 500, 600, 700];
const MEASURED_AT_PX = 1000;

export const loadLabelFont = () => Promise.all(WEIGHTS.map((weight) => document.fonts.load(`${weight} 14px ${FONT}`, LATIN_AND_VIETNAMESE)));

export function capitalsCentre(label: HTMLElement): number {
  const { fontSize, fontWeight } = getComputedStyle(label);
  const canvas = document.createElement('canvas').getContext('2d')!;
  canvas.font = `${fontWeight} ${MEASURED_AT_PX}px ${FONT}`;
  const capHeight = (canvas.measureText('H').actualBoundingBoxAscent / MEASURED_AT_PX) * Number.parseFloat(fontSize);
  const baseline = document.createElement('i');
  baseline.style.cssText = 'display:inline-block;width:1px;height:0';
  label.append(baseline);
  const { bottom } = baseline.getBoundingClientRect();
  baseline.remove();
  return bottom - capHeight / 2;
}

export function centre(el: Element): number {
  const { top, height } = el.getBoundingClientRect();
  return top + height / 2;
}
