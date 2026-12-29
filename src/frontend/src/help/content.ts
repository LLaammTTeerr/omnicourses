import { chordHint } from '../components/key-hint.js';
import type { Lang } from '../locale.js';
import type { IconName } from '../shell/icons.js';

type Words = Record<Lang, string>;
export type HelpDemoName = 'planner' | 'transcript' | 'groups';

export interface HelpStep {
  icon: IconName;
  text: Words;
}
export interface HelpKeys {
  chords: readonly string[];
  does: Words;
}
export interface HelpPage {
  name: Words;
  purpose: Words;
  steps: readonly HelpStep[];
  demo?: HelpDemoName;
  keys?: () => readonly HelpKeys[];
}

const step = (icon: IconName, vi: string, en: string): HelpStep => ({ icon, text: { vi, en } });
const press = (chords: readonly string[], vi: string, en: string): HelpKeys => ({ chords, does: { vi, en } });

export const keysEverywhere = (): readonly HelpKeys[] => [
  press([chordHint('K'), '/'], 'Tìm kiếm', 'Search'),
  press(['['], 'Thu gọn hoặc mở menu bên', 'Collapse or open the side menu'),
  press(['?'], 'Mở trợ giúp', 'Open help'),
  press(['Esc'], 'Đóng cửa sổ đang mở', 'Close what is open'),
];

const plannerKeys = (): readonly HelpKeys[] => [
  press(['Space'], 'Nhấc môn đang chọn', 'Lift the focused course'),
  press(['←', '→'], 'Chọn học kỳ', 'Pick a term'),
  press(['Enter'], 'Thả môn', 'Drop the course'),
  press(['Esc'], 'Hủy', 'Cancel'),
  press(['Delete'], 'Bỏ môn khỏi lộ trình', 'Remove the course'),
  press([chordHint('Z')], 'Hoàn tác', 'Undo'),
];

export const HELP_PAGES: Readonly<Record<string, HelpPage>> = {
  dashboard: {
    name: { vi: 'Tổng quan', en: 'Dashboard' },
    purpose: { vi: 'Xem bạn đã học tới đâu và việc cần làm tiếp theo.', en: 'See how far you are and what to do next.' },
    demo: 'groups',
    steps: [
      step('checklist', 'Bắt đầu từ mục "Cần chú ý".', 'Start with "Needs attention".'),
      step('down', 'Mở một nhóm yêu cầu để thấy các môn còn thiếu.', 'Open a requirement group to see the courses you still need.'),
      step('left', 'Chọn học kỳ trước để xem tiến độ lúc đó.', 'Pick an earlier term to see your progress back then.'),
    ],
  },
  calendar: {
    name: { vi: 'Lịch', en: 'Calendar' },
    purpose: { vi: 'Các mốc của trường: đăng ký học phần, thi, nghỉ.', en: "The school's dates: course registration, exams and holidays." },
    steps: [
      step('calendar', 'Đổi giữa tuần và tháng.', 'Switch between week and month.'),
      step('info', 'Chọn một mốc để xem chi tiết.', 'Pick a date to see its details.'),
      step('download', 'Thêm các mốc vào lịch trên điện thoại hoặc máy tính của bạn.', 'Add the dates to the calendar on your phone or computer.'),
    ],
  },
  notifications: {
    name: { vi: 'Thông báo', en: 'Notifications' },
    purpose: { vi: 'Những thay đổi và hạn chót liên quan tới bạn.', en: 'Changes and deadlines that concern you.' },
    steps: [
      step('sliders', 'Lọc theo loại thông báo.', 'Filter by kind.'),
      step('right', 'Mở thông báo để tới đúng trang cần xem.', 'Open one to go to the page it is about.'),
      step('check', 'Đánh dấu tất cả là đã đọc.', 'Mark everything as read.'),
    ],
  },
  audit: {
    name: { vi: 'Xét tốt nghiệp', en: 'Degree audit' },
    purpose: { vi: 'So kết quả của bạn với điều kiện tốt nghiệp của chương trình.', en: "Compare your results with your program's graduation requirements." },
    steps: [
      step('checklist', 'Xem điều kiện nào chưa đạt ở đầu trang.', 'See which conditions are not met at the top.'),
      step('down', 'Mở từng nhóm để thấy môn đã đạt và môn còn thiếu.', 'Open a group for the courses you passed and still need.'),
      step('search', 'Tìm môn theo tên hoặc mã.', 'Find a course by name or code.'),
      step('download', 'In hoặc lưu PDF.', 'Print or save as PDF.'),
    ],
  },
  grades: {
    name: { vi: 'Điểm số', en: 'Grades' },
    purpose: { vi: 'Điểm từng môn và điểm trung bình theo học kỳ.', en: 'Every grade and your average by term.' },
    steps: [
      step('edit', 'Nhập điểm ở "Thử điểm" để xem điểm trung bình dự kiến. Bảng điểm của bạn không đổi.', 'Type a grade in "Try grades" to see the projected average. Your transcript stays as it is.'),
      step('search', 'Tìm môn hoặc chọn một học kỳ.', 'Search for a course or pick a term.'),
    ],
  },
  transcript: {
    name: { vi: 'Bảng điểm', en: 'Transcript' },
    purpose: { vi: 'Các môn và điểm mà mọi trang khác dựa vào.', en: 'The courses and grades every other page is based on.' },
    demo: 'transcript',
    steps: [
      step('external', 'Mở bảng điểm trên cổng sinh viên và chép cả bảng.', 'Open your grades on the student portal and copy the whole table.'),
      step('upload', 'Chọn "Cập nhật bảng điểm" rồi dán vào.', 'Choose "Update transcript" and paste it.'),
      step('check', 'Kiểm tra các dòng đọc được rồi lưu.', 'Check the rows it found, then save.'),
    ],
  },
  explorer: {
    name: { vi: 'Chương trình đào tạo', en: 'Curriculum' },
    purpose: { vi: 'Mọi môn trong chương trình và môn tiên quyết của chúng.', en: 'Every course in the program and its prerequisites.' },
    steps: [
      step('search', 'Tìm theo mã hoặc tên môn.', 'Search by code or name.'),
      step('graph', 'Mở sơ đồ tiên quyết để thấy môn nào mở đường cho môn nào.', 'Open the prerequisite graph to see which course leads to which.'),
      step('info', 'Chọn một môn để xem chi tiết.', 'Pick a course for its details.'),
    ],
  },
  plan: {
    name: { vi: 'Lộ trình', en: 'Plans' },
    purpose: { vi: 'Xếp các môn còn lại vào từng học kỳ. Mỗi thay đổi được kiểm tra ngay.', en: 'Place your remaining courses into terms. Every change is checked at once.' },
    demo: 'planner',
    steps: [
      step('plus', 'Thêm môn từ danh sách "Môn chưa xếp".', 'Add courses from "Courses to place".'),
      step('columns', 'Kéo một môn sang học kỳ khác.', 'Drag a course to another term.'),
      step('audit', 'Mở "Kiểm tra" để xem lỗi và cách sửa.', 'Open "Plan check" for the problems and how to fix them.'),
      step('fork', 'Thử ý tưởng mới trên một bản sao.', 'Try an idea on a copy.'),
      step('lock', 'Khóa lộ trình để không sửa nhầm.', 'Lock the plan so nothing changes by accident.'),
    ],
    keys: plannerKeys,
  },
  'plan-list': {
    name: { vi: 'Các lộ trình', en: 'All plans' },
    purpose: { vi: 'Tất cả lộ trình của bạn ở một chỗ.', en: 'All your plans in one place.' },
    steps: [
      step('right', 'Chọn một lộ trình để mở.', 'Pick a plan to open it.'),
      step('copy', 'Tạo bản sao trước khi thử thay đổi lớn.', 'Copy a plan before a big change.'),
      step('edit', 'Đổi tên để dễ phân biệt.', 'Rename plans to tell them apart.'),
    ],
  },
  'plan-generate': {
    name: { vi: 'Tự xếp môn', en: 'Generate a plan' },
    purpose: { vi: 'OmniCourse xếp thử các môn còn lại theo quy chế.', en: 'OmniCourse places your remaining courses by the regulation.' },
    steps: [
      step('flag', 'Chọn học kỳ muốn tốt nghiệp và số tín chỉ mỗi kỳ.', 'Choose when to graduate and how many credits per term.'),
      step('eye', 'Xem trước kết quả.', 'Look at the preview.'),
      step('check', 'Lưu thành lộ trình mới rồi sửa tiếp.', 'Save it as a new plan, then keep editing.'),
    ],
  },
  advisor: {
    name: { vi: 'Trợ lý học vụ', en: 'Advisor chat' },
    purpose: { vi: 'Hỏi về quy chế và việc học của bạn. Câu trả lời dẫn điều khoản.', en: 'Ask about the regulation and your studies. Answers quote the clause.' },
    steps: [
      step('shield', 'Chọn có chia sẻ hồ sơ học tập hay không.', 'Choose whether to share your record.'),
      step('chat', 'Đặt câu hỏi, từng việc một.', 'Ask one thing at a time.'),
      step('book', 'Mở điều khoản được dẫn để tự kiểm tra.', 'Open the quoted clause to check it yourself.'),
    ],
  },
  guides: {
    name: { vi: 'Hướng dẫn', en: 'Guides' },
    purpose: { vi: 'Từng bước cho các thủ tục của trường.', en: "Step by step through the school's procedures." },
    steps: [
      step('search', 'Tìm thủ tục hoặc chọn một nhóm.', 'Search for a procedure or pick a group.'),
      step('external', 'Mở đúng cổng của trường từ hướng dẫn.', "Open the right school portal from the guide."),
      step('alert', 'Để ý nhãn "chưa kiểm tra": bước có thể đã đổi.', 'Mind the "not checked" label: a step may have changed.'),
    ],
  },
  settings: {
    name: { vi: 'Cài đặt', en: 'Settings' },
    purpose: { vi: 'Hồ sơ, chương trình, giao diện và dữ liệu của bạn.', en: 'Your profile, program, appearance and data.' },
    steps: [
      step('cap', 'Chọn đúng chương trình và khóa: mọi trang tính theo đó.', 'Choose the right program and cohort: every page follows them.'),
      step('sun', 'Đổi giao diện và ngôn ngữ.', 'Change the theme and the language.'),
      step('download', 'Tải về hoặc xóa dữ liệu của bạn.', 'Export or delete your data.'),
    ],
  },
  admin: {
    name: { vi: 'Quản trị', en: 'Administration' },
    purpose: { vi: 'Dữ liệu chương trình và lịch mà sinh viên nhìn thấy.', en: 'The program and calendar data students see.' },
    steps: [
      step('sliders', 'Chọn chương trình trước khi sửa.', 'Choose the program before you edit.'),
      step('alert', 'Thay đổi hiện ngay với sinh viên sau khi lưu.', 'Students see a change as soon as you save it.'),
    ],
  },
  app: {
    name: { vi: 'OmniCourse', en: 'OmniCourse' },
    purpose: { vi: 'Kiểm tra tiến độ tốt nghiệp và lên kế hoạch học kỳ.', en: 'Check your degree progress and plan your semesters.' },
    steps: [
      step('file', 'Dán bảng điểm của bạn.', 'Paste your transcript.'),
      step('audit', 'Xem còn thiếu gì để tốt nghiệp.', 'See what you still need to graduate.'),
      step('columns', 'Xếp các môn còn lại vào từng học kỳ.', 'Place the remaining courses into terms.'),
    ],
  },
};

const SAME_HELP: Readonly<Record<string, string>> = { plans: 'plan', guide: 'guides' };

export function helpFor(routeNames: readonly unknown[]): HelpPage {
  for (const name of [...routeNames].reverse()) {
    const page = typeof name === 'string' ? HELP_PAGES[SAME_HELP[name] ?? name] : undefined;
    if (page) return page;
  }
  return HELP_PAGES.app!;
}
