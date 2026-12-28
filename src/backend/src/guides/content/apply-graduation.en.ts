import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'apply-graduation',
  lang: 'en',
  status: 'published',
  version: 1,
  changeNote: 'First version. Not yet checked by a person.',
  lastChecked: NEVER_CHECKED.en,
  group: 'graduation',
  title: 'Apply for graduation',
  keywords: ['graduation', 'apply for graduation', 'graduate', 'degree'],
  summary: 'Ask the school to consider you for graduation.',
  when: {
    text: 'When you are about to finish your program.',
    announcement: { label: 'Academic announcements, Chương trình đề án (in Vietnamese)', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Students of the Advanced Program in Computer Science (APCS).',
  portal: {
    name: 'Chương trình đề án website (special programs)',
    url: 'https://www.ctda.hcmus.edu.vn',
    account: 'No account needed',
  },
  steps: [
    { text: 'Read the graduation announcement for the current round.' },
    { text: 'Check your courses and certificates against the conditions it lists.' },
    { text: 'Prepare the documents it asks for.' },
    { text: 'Apply the way the announcement describes, then check the published result.' },
  ],
  notes: [{ text: 'If anything is unclear, ask the academic office at giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
