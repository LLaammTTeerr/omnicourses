export function isSafeLink(href: string): boolean {
  return !/[\u0000-\u0020\u007f]/.test(href) && /^(?:https?:\/\/.+|\/(?![/\\]).*)/i.test(href);
}
