import type { DOMWrapper } from '@vue/test-utils';

const STATUS = '[role="status"]';

export function statusRegions(within: Pick<DOMWrapper<Element>, 'findAll'>): Element[] {
  return within.findAll(STATUS).map((region) => region.element);
}

export function statusRegionOf(message: Pick<DOMWrapper<Element>, 'element'>): Element | null {
  return message.element.closest(STATUS);
}
