import { DELETION_GRACE_DAYS } from '../auth/api.js';
import type { Lang } from '../locale.js';

export const PRIVACY_UPDATED_ON = '2026-12-28';

const DEPLOY_COPIES_KEPT = 14;
const NIGHTLY_COPIES_KEPT = 14;

interface StoredItem {
  name: string;
  what: string;
}

interface PrivacyMessages {
  title: string;
  updated: (date: string) => string;
  promisesTitle: string;
  noPortalPassword: string;
  noIdentityToAi: string;
  yourChoice: string;
  storedTitle: string;
  stored: StoredItem[];
  aiTitle: string;
  ai: string[];
  controlTitle: string;
  exportHow: string;
  deleteHow: string;
  openData: (section: string) => string;
  backupsTitle: string;
  backups: string[];
}

export const PRIVACY_MESSAGES: Record<Lang, PrivacyMessages> = {
  vi: {
    title: 'Quyền riêng tư',
    updated: (date) => `Cập nhật ngày ${date}, theo Luật 91/2025/QH15.`,
    promisesTitle: 'Cam kết',
    noPortalPassword: 'OmniCourse không bao giờ hỏi hay lưu mật khẩu cổng thông tin của trường.',
    noIdentityToAi: 'OmniCourse không bao giờ gửi tên, email, mã số sinh viên hay lớp của bạn cho AI.',
    yourChoice: 'Bạn xuất hoặc xóa dữ liệu của mình lúc nào cũng được.',
    storedTitle: 'OmniCourse lưu gì',
    stored: [
      { name: 'Tài khoản', what: 'Email, tên hiển thị, mã số sinh viên và lớp nếu bạn nhập, thời điểm bạn đồng ý cho xử lý dữ liệu, ngày yêu cầu xóa nếu có và quyền quản trị nếu bạn được cấp. Chỉ bạn thấy mã số sinh viên và lớp. Mật khẩu được mã hóa một chiều, không ai đọc lại được.' },
      { name: 'Mục tiêu', what: 'Chương trình, năm nhập học, học kỳ dự định tốt nghiệp, số tín chỉ mỗi học kỳ, học kỳ thực tập.' },
      { name: 'Bảng điểm', what: 'Mã môn, tên môn, tín chỉ, kết quả, điểm và học kỳ của các dòng bạn lưu.' },
      { name: 'Lộ trình', what: 'Tên lộ trình, các môn trong từng học kỳ và link chia sẻ nếu bạn tạo.' },
      { name: 'Thiết bị', what: 'Trình duyệt, hệ điều hành, giờ đăng nhập, lần dùng gần nhất và giờ hết hạn. Thiết bị không dùng trong 7 ngày sẽ tự đăng xuất.' },
      { name: 'Thông báo', what: 'Các thông báo OmniCourse gửi cho bạn và thông báo nào đã đọc.' },
      { name: 'Lượt dùng AI', what: 'Tính năng đã dùng, mô hình AI, độ dài, thời gian chạy, thành công hay lỗi. Không lưu câu hỏi hay câu trả lời.' },
    ],
    aiTitle: 'Khi bạn dùng AI',
    ai: [
      'Trợ lý học vụ gửi đi câu bạn hỏi. Chương trình, khóa, mã môn, điểm và học kỳ chỉ được gửi khi bạn đồng ý. Bạn có thể ngừng chia sẻ ở trang Trợ lý học vụ.',
      'Máy chủ không lưu cuộc trò chuyện. Tải lại trang hoặc đăng xuất thì cuộc trò chuyện bị xóa. Chỉ thời điểm bạn đồng ý được giữ, đến khi bạn ngừng chia sẻ.',
      'Bên xử lý là Anthropic. Anthropic đã xác nhận không dùng câu hỏi để huấn luyện mô hình.',
    ],
    controlTitle: 'Xuất hoặc xóa dữ liệu',
    exportHow: 'File xuất gồm mọi thứ ở trên, trừ mật khẩu và mã đăng nhập.',
    deleteHow: `Dữ liệu được giữ đến khi bạn xóa tài khoản. Khi đó tài khoản bị đăng xuất khỏi mọi thiết bị và link chia sẻ lộ trình ngừng hoạt động ngay. Sau ${DELETION_GRACE_DAYS} ngày, mọi thứ ở trên bị xóa. Đăng nhập lại trước hạn đó sẽ hủy việc xóa. Bản sao lưu bị xóa muộn hơn, xem mục Bản sao lưu.`,
    openData: (section) => `Mở mục ${section} trong Cài đặt`,
    backupsTitle: 'Bản sao lưu',
    backups: [
      `Trước mỗi lần cập nhật OmniCourse, máy chủ sao lưu dữ liệu và chỉ giữ ${DEPLOY_COPIES_KEPT} bản gần nhất. Dữ liệu của tài khoản đã xóa có thể còn trong đó cho tới khi có thêm ${DEPLOY_COPIES_KEPT} lần cập nhật.`,
      `Mỗi đêm máy chủ cũng sao lưu và giữ ${NIGHTLY_COPIES_KEPT} bản gần nhất, nên dữ liệu của tài khoản đã xóa còn trong đó thêm khoảng ${NIGHTLY_COPIES_KEPT} ngày.`,
    ],
  },
  en: {
    title: 'Privacy notice',
    updated: (date) => `Last updated ${date}, under Law 91/2025/QH15.`,
    promisesTitle: 'Promises',
    noPortalPassword: 'OmniCourse never asks for or stores your school portal password.',
    noIdentityToAi: 'OmniCourse never sends your name, email, student ID or class to an AI.',
    yourChoice: 'You can export or delete your data at any time.',
    storedTitle: 'What OmniCourse stores',
    stored: [
      { name: 'Account', what: 'Email, display name, your student ID and class if you enter them, when you agreed to the processing of your data, when you asked to delete the account, if you did, and admin rights if you are given any. Only you see your student ID and class. Your password is scrambled so that nobody can read it back.' },
      { name: 'Goal', what: 'Program, the year you started, target graduation term, credits per term and internship term.' },
      { name: 'Transcript', what: 'Course code, name, credits, result, grade and term of each row you save.' },
      { name: 'Plans', what: 'Each plan’s name, the courses in each term, and the share link if you make one.' },
      { name: 'Devices', what: 'Browser, operating system, when it signed in, when it was last used and when it expires. A device you do not use for 7 days is signed out.' },
      { name: 'Notifications', what: 'The notifications OmniCourse sent you and which ones you have read.' },
      { name: 'AI use', what: 'The feature, the model, the length, the time taken and whether it worked. Never what you asked or what the AI answered.' },
    ],
    aiTitle: 'When you use AI',
    ai: [
      'The advisor chat sends your question. Your program, cohort, course codes, grades and terms are sent only if you agree, and you can stop sharing on the advisor chat page.',
      'The server does not store the chat. Reloading the page or signing out clears it. Only the time you agreed is kept, until you stop sharing.',
      'Anthropic processes the questions. It has confirmed that it does not train its models on them.',
    ],
    controlTitle: 'Export or delete your data',
    exportHow: 'An export is one file with everything above, except your password and sign-in keys.',
    deleteHow: `Your data is kept until you delete your account. Every device is then signed out and shared plan links stop working right away. After ${DELETION_GRACE_DAYS} days, everything above is deleted. Signing in again before then cancels the deletion. Backup copies are deleted later, see Backups.`,
    openData: (section) => `Open ${section} in Settings`,
    backupsTitle: 'Backups',
    backups: [
      `Before each update of OmniCourse, the server backs up the data and keeps only the ${DEPLOY_COPIES_KEPT} latest copies. Data from a deleted account can stay in them until ${DEPLOY_COPIES_KEPT} more updates have run.`,
      `Every night the server also makes a copy and keeps the ${NIGHTLY_COPIES_KEPT} latest, so data from a deleted account stays in them for about ${NIGHTLY_COPIES_KEPT} more days.`,
    ],
  },
};
