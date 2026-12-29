import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'request-official-transcript',
  lang: 'en',
  status: 'published',
  version: 1,
  changeNote: 'First version. Not yet checked by a person.',
  lastChecked: NEVER_CHECKED.en,
  group: 'records-and-certificates',
  title: 'Request an official transcript',
  keywords: ['official transcript', 'certified transcript', 'transcript request', 'records'],
  summary: 'Ask the school for a certified copy of your transcript.',
  when: {
    text: 'When an application or an employer asks for a certified transcript.',
    announcement: { label: 'Academic announcements, Chương trình đề án (in Vietnamese)', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Students of the Advanced Program in Computer Science (APCS).',
  portal: {
    name: 'Chương trình đề án website (special programs)',
    url: 'https://www.ctda.hcmus.edu.vn',
    account: 'No account needed',
  },
  steps: [
    { text: 'Find the current instructions for requesting a transcript in the academic announcements.' },
    { text: 'Prepare what the instructions ask for.' },
    { text: 'Send your request the way the instructions describe.' },
    { text: 'Collect the transcript and check that your courses and grades are right.' },
  ],
  notes: [{ text: 'If anything is unclear, ask the academic office at giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
