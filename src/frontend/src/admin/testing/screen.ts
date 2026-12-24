import type { DOMWrapper, VueWrapper } from '@vue/test-utils';

export type Scope = Pick<DOMWrapper<Element>, 'get'>;

export const get = (w: Scope, test: string) => w.get(`[data-test="${test}"]`);

export const has = (w: VueWrapper, test: string) => w.find(`[data-test="${test}"]`).exists();
