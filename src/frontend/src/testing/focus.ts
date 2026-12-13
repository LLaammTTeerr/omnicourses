import { expect } from 'vitest';
import { userEvent } from 'vitest/browser';

export function nameOf(control: Element): string | undefined {
  return control.getAttribute('aria-label') ?? control.getAttribute('data-test') ?? control.textContent?.trim();
}

export function onTopAtItsCentre(control: Element): boolean {
  const box = control.getBoundingClientRect();
  return control.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
}

const rendered = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function shiftTab(): Promise<void> {
  await userEvent.tab({ shift: true });
  await rendered();
}

export async function shiftTabBackThrough(region: Element, bar: Element): Promise<Set<Element>> {
  const visited = new Set<Element>();
  await shiftTab();
  expect(region.contains(document.activeElement), 'Shift+Tab enters the region from the control after it').toBe(true);
  while (region.contains(document.activeElement)) {
    const focused = document.activeElement!;
    expect(visited.has(focused), 'Shift+Tab reaches each control once').toBe(false);
    visited.add(focused);
    const label = nameOf(focused);
    expect.soft(focused.getBoundingClientRect().top, label).toBeGreaterThanOrEqual(bar.getBoundingClientRect().bottom);
    expect.soft(onTopAtItsCentre(focused), label).toBe(true);
    await shiftTab();
  }
  expect(bar.contains(document.activeElement), 'Shift+Tab leaves the first control for the bar above it').toBe(true);
  return visited;
}
