import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'find-timetable',
  lang: 'en',
  status: 'published',
  version: 1,
  changeNote: 'First version. Not yet checked by a person.',
  lastChecked: NEVER_CHECKED.en,
  group: 'timetable-and-exams',
  title: 'Find your timetable and exam schedule',
  keywords: ['timetable', 'class schedule', 'exam schedule', 'exams'],
  summary: 'See when your classes meet and where to look for the exam schedule.',
  when: {
    text: 'After course registration, and again before exams.',
    announcement: { label: 'Academic announcements, Chương trình đề án (in Vietnamese)', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Students of the Advanced Program in Computer Science (APCS).',
  portal: {
    name: 'Portal Chương trình đề án (special programs portal)',
    url: 'https://portal.ctdb.hcmus.edu.vn',
    account: 'Your student ID and your special programs portal password',
  },
  steps: [
    { text: 'Open the special programs portal and sign in.' },
    { text: 'In the menu, choose “SINH VIÊN” (Student) → “Đăng Ký Học Phần” (Course registration) → “Kết Quả ĐKHP” (Registration results), and pick the term.' },
    { text: 'Read your lecture and lab times in “Lịch LT” and “Lịch TH”.' },
    { text: 'For exams, find the term’s exam schedule in the academic announcements.' },
  ],
  notes: [{ text: 'If anything is unclear, ask the academic office at giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
