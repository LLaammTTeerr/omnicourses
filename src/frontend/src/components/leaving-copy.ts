const LIVE_ONLY_ATTRIBUTES = ['id', 'for', 'name', 'autofocus', 'data-test'];

function copyTypedValues(from: HTMLElement, to: HTMLElement): void {
  const copies = to.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  from.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea').forEach((field, i) => {
    const copy = copies[i]!;
    if (field instanceof HTMLInputElement && field.type === 'file') return;
    copy.value = field.value;
    if (copy instanceof HTMLInputElement) copy.checked = (field as HTMLInputElement).checked;
  });
}

export function leavingCopy(source: HTMLElement): Node[] {
  const copy = source.cloneNode(true) as HTMLElement;
  for (const element of copy.querySelectorAll('*')) for (const name of LIVE_ONLY_ATTRIBUTES) element.removeAttribute(name);
  copyTypedValues(source, copy);
  return [...copy.childNodes];
}
