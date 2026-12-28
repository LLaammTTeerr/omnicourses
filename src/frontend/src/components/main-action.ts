import { onBeforeUnmount, onMounted } from 'vue';

const MAIN_ACTION = '[data-main-action]';
const NEVER_BY_ENTER = '.danger, .leave, .remove';
const ONE_LINE_FIELD = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="file"], [type="image"], [role])';
const TICK_BOX = 'input[type="checkbox"], input[type="radio"]';
const PAGE_OR_DIALOG_ITSELF = 'html, body, main, dialog, h1, h2, [tabindex="-1"]:not([role], a, button, input, textarea, select)';
const SUBMITS_A_FORM = 'button:not([type]), button[type="submit"], input[type="submit"], input[type="image"]';
const COMPOSING_KEY_CODE = 229;

function submitButtonFor(field: Element): Element | undefined {
  const form = field.matches(`${ONE_LINE_FIELD}, ${TICK_BOX}`) ? (field as HTMLInputElement).form : null;
  return [...(form?.elements ?? [])].find((element) => element.matches(SUBMITS_A_FORM));
}

function isPlain(event: KeyboardEvent): boolean {
  const modified = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
  return !modified && !event.repeat && !event.isComposing && event.keyCode !== COMPOSING_KEY_CODE;
}

function canBePressed(action: Element): boolean {
  return !action.matches(`:disabled, [aria-disabled="true"], ${NEVER_BY_ENTER}`) && !action.closest('[inert]') && (action.checkVisibility?.() ?? true);
}

function mainActionAround(target: Element): HTMLElement | null {
  const open = document.querySelectorAll('dialog[open]');
  const dialog = target.closest('dialog[open]') ?? (open.length === 1 ? open[0]! : null);
  if (!dialog && open.length > 0) return null;
  const actions = [...document.querySelectorAll<HTMLElement>(MAIN_ACTION)].filter((action) => action.closest('dialog') === dialog && canBePressed(action));
  return actions.length === 1 ? actions[0]! : null;
}

export function pressMainAction(event: KeyboardEvent): void {
  if (event.key !== 'Enter' || event.defaultPrevented || !(event.target instanceof Element)) return;
  const submit = submitButtonFor(event.target);
  if (submit?.matches(NEVER_BY_ENTER)) event.preventDefault();
  if (event.defaultPrevented || (submit && event.target.matches(ONE_LINE_FIELD))) return;
  if (!isPlain(event) || !event.target.matches(`${ONE_LINE_FIELD}, ${TICK_BOX}, ${PAGE_OR_DIALOG_ITSELF}`)) return;
  const action = mainActionAround(event.target);
  if (!action) return;
  event.preventDefault();
  action.click();
}

export function useMainAction(): void {
  onMounted(() => document.addEventListener('keydown', pressMainAction));
  onBeforeUnmount(() => document.removeEventListener('keydown', pressMainAction));
}

export function focusFirstEmptyField(form: HTMLFormElement | null): void {
  const fields = [...(form?.querySelectorAll<HTMLInputElement>(ONE_LINE_FIELD) ?? [])];
  fields.find((field) => !field.value)?.focus({ preventScroll: true });
}
