import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'submit-language-certificate',
  lang: 'en',
  status: 'published',
  version: 1,
  changeNote: 'First version. Not yet checked by a person.',
  lastChecked: NEVER_CHECKED.en,
  group: 'graduation',
  title: 'Submit a language certificate',
  keywords: ['language certificate', 'english certificate', 'foreign language', 'ielts', 'toeic'],
  summary: 'Hand in your foreign language certificate so that the school records it.',
  when: {
    text: 'When you have a certificate, and before you apply for graduation.',
    announcement: { label: 'Academic announcements, Chương trình đề án (in Vietnamese)', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Students of the Advanced Program in Computer Science (APCS).',
  portal: {
    name: 'Chương trình đề án website (special programs)',
    url: 'https://www.ctda.hcmus.edu.vn',
    account: 'No account needed',
  },
  steps: [
    { text: 'Read the announcement about language certificates.' },
    { text: 'Check that your certificate is one it accepts and is still valid.' },
    { text: 'Prepare the copies it asks for.' },
    { text: 'Submit them the way the announcement describes, then check that the certificate is recorded.' },
  ],
  notes: [{ text: 'If anything is unclear, ask the academic office at giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
