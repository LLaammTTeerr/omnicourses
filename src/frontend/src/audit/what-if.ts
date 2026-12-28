import { computed, onScopeDispose, reactive, shallowRef } from 'vue';
import { useAsyncLoad } from '../async-load.js';
import { termKey, type Term } from '../terms.js';
import { fetchTranscript, type Transcript, type TranscriptRow } from '../transcript/api.js';
import { parseGrade } from '../transcript/rows.js';
import { previewAudit } from './api.js';

export const TYPING_PAUSE_MS = 400;

type ExpectedGrades = ReadonlyMap<string, number | null>;

export const courseKey = (term: Term, code: string): string => `${termKey(term)}-${code}`;

function withExpectedGrade(row: TranscriptRow, expected: ExpectedGrades): TranscriptRow {
  const grade = row.result === 'in_progress' ? expected.get(courseKey(row.term, row.courseCode)) : undefined;
  return grade === undefined ? row : { ...row, result: 'graded', grade };
}

export function useWhatIf() {
  const typed = reactive<Record<string, string>>({});
  const grades = computed<ExpectedGrades>(() => new Map(Object.entries(typed).filter(([, text]) => text.trim() !== '').map(([course, text]) => [course, parseGrade(text)])));
  const refused = shallowRef<string[]>([]);
  let transcript: Transcript | null = null;
  let typingPause: ReturnType<typeof setTimeout> | undefined;

  const { status, data: projected, reload: retry } = useAsyncLoad(
    'the projected averages',
    async () => {
      const expected = grades.value;
      clearTimeout(typingPause);
      if (!expected.size) return null;
      await new Promise<void>((resolve) => (typingPause = setTimeout(resolve, TYPING_PAUSE_MS)));
      refused.value = [...expected.keys()].filter((course) => expected.get(course) === null);
      if (refused.value.length) return null;
      transcript ??= await fetchTranscript();
      return previewAudit(transcript.rows.map((row) => withExpectedGrade(row, expected)));
    },
    grades,
    { oldData: 'dropped with its key' },
  );
  onScopeDispose(() => clearTimeout(typingPause));

  const isRefused = (course: string): boolean => refused.value.includes(course) && grades.value.get(course) === null;

  return { typed, status, projected, retry, isRefused };
}
