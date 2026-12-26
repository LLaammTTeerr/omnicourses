const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;

export const firstCharacter = (text: string): string => (segmenter ? segmenter.segment(text).containing(0)?.segment : [...text][0]) ?? '';
