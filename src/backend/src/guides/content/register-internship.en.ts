import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'register-internship',
  lang: 'en',
  status: 'published',
  version: 1,
  changeNote: 'First version. Not yet checked by a person.',
  lastChecked: NEVER_CHECKED.en,
  group: 'internship-and-thesis',
  title: 'Register for an internship',
  keywords: ['internship', 'register for internship', 'intern', 'thesis'],
  summary: 'Register your internship so that it counts in your program.',
  when: {
    text: 'Before the term in which you plan to do your internship.',
    announcement: { label: 'Academic announcements, Chương trình đề án (in Vietnamese)', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Students of the Advanced Program in Computer Science (APCS).',
  portal: {
    name: 'Chương trình đề án website (special programs)',
    url: 'https://www.ctda.hcmus.edu.vn',
    account: 'No account needed',
  },
  steps: [
    { text: 'Read the internship announcement for the term.' },
    { text: 'Check the conditions it lists and confirm that you meet them.' },
    { text: 'Prepare the documents it asks for.' },
    { text: 'Register the way the announcement describes, then check that your registration is accepted.' },
  ],
  notes: [{ text: 'If anything is unclear, ask the academic office at giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
