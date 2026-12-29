async function writeToClipboard(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function copySelection(): boolean {
  try {
    return typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    return false;
  }
}

export async function copyText(text: string, selectForManualCopy: () => unknown): Promise<boolean> {
  if (await writeToClipboard(text)) return true;
  await selectForManualCopy();
  return copySelection();
}
