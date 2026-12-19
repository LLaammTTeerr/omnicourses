import { commands } from 'vitest/browser';

declare module 'vitest/browser' {
  interface BrowserCommands {
    emulatePrintMedia: (printing: boolean) => Promise<void>;
  }
}

export const emulatePrint = (printing: boolean): Promise<void> => commands.emulatePrintMedia(printing);
