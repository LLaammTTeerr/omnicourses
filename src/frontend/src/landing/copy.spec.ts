import { expect, it } from 'vitest';
import { LANDING_COPY } from './copy.js';

it.each([
  ['vi', ['chương trình', 'khóa', 'môn học', 'học kỳ', 'điểm', 'kết quả xét tốt nghiệp', 'lộ trình', 'chỉ sau khi bạn đồng ý']],
  ['en', ['program', 'cohort', 'courses', 'terms', 'grades', 'audit', 'plans', 'only after you agree']],
] as const)('names everything the advisor gets from a student, in %s', (lang, parts) => {
  const promise = LANDING_COPY[lang].promises.find(({ icon }) => icon === 'lock')?.text;
  for (const part of parts) expect(promise).toContain(part);
});
