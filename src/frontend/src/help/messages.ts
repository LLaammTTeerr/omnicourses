import type { Lang } from '../locale.js';

interface HelpMessages {
  open: string;
  titleFor: (page: string) => string;
  steps: string;
  keys: string;
  play: string;
  pause: string;
  replay: string;
  or: string;
}

export const HELP_MESSAGES: Record<Lang, HelpMessages> = {
  vi: {
    open: 'Trợ giúp',
    titleFor: (page) => `Cách dùng: ${page}`,
    steps: 'Các bước',
    keys: 'Phím tắt',
    play: 'Chạy ví dụ',
    pause: 'Dừng ví dụ',
    replay: 'Xem lại ví dụ',
    or: 'hoặc',
  },
  en: {
    open: 'Help',
    titleFor: (page) => `How to use: ${page}`,
    steps: 'Steps',
    keys: 'Keyboard shortcuts',
    play: 'Play the example',
    pause: 'Pause the example',
    replay: 'Play the example again',
    or: 'or',
  },
};
