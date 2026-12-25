const characters = new Intl.Segmenter();

export const firstCharacter = (text: string): string => characters.segment(text).containing(0)?.segment ?? '';
