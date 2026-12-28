const APPLE_PLATFORM = /Mac|iPhone|iPad/;

export const onApple = (): boolean => APPLE_PLATFORM.test(navigator.platform);
export const chordHint = (key: string): string => (onApple() ? `⌘${key}` : `Ctrl+${key}`);
