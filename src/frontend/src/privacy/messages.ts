import { DELETION_GRACE_DAYS } from '../account/api.js';
import type { Lang } from '../locale.js';

export const PRIVACY_UPDATED_ON = '2026-12-28';

const DEPLOY_COPIES_KEPT = 14;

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
  backupsTitle: string;
  backups: string[];
}

export const PRIVACY_MESSAGES: Record<Lang, PrivacyMessages> = {
  vi: {
    title: 'Quyền riêng tư',
    updated: (date) => `Cập nhật ngày ${date}, theo Luật 91/2025/QH15.`,
    promisesTitle: 'Cam kết',
    noPortalPassword: 'OmniCourse không bao giờ hỏi hay lưu mật khẩu cổng thông tin của trường.',
    noIdentityToAi: 'OmniCourse không bao giờ gửi tên, email hay mã số sinh viên của bạn cho AI.',
    yourChoice: 'Bạn xuất hoặc xóa dữ liệu của mình lúc nào cũng được.',
    storedTitle: 'OmniCourse lưu gì',
    stored: [
      { name: 'Tài khoản', what: 'Email, tên hiển thị, mã số sinh viên và lớp nếu bạn nhập, thời điểm bạn đồng ý cho xử lý dữ liệu và ngày yêu cầu xóa nếu có. Mật khẩu được mã hóa một chiều, không ai đọc lại được.' },
      { name: 'Mục tiêu', what: 'Chương trình, khóa, học kỳ dự định tốt nghiệp, số tín chỉ mỗi học kỳ, học kỳ thực tập.' },
      { name: 'Bảng điểm', what: 'Mã môn, tên môn, tín chỉ, kết quả, điểm và học kỳ của các dòng bạn lưu.' },
      { name: 'Lộ trình', what: 'Tên lộ trình, các môn trong từng học kỳ và link chia sẻ nếu bạn tạo.' },
      { name: 'Thiết bị', what: 'Trình duyệt, hệ điều hành, giờ đăng nhập, lần dùng gần nhất và giờ hết hạn.' },
      { name: 'Thông báo', what: 'Các thông báo OmniCourse gửi cho bạn và thông báo nào đã đọc.' },
      { name: 'Lượt dùng AI', what: 'Tính năng, mô hình, độ dài, thời gian và có thành công không. Không lưu câu hỏi hay câu trả lời.' },
      { name: 'Quyền quản trị', what: 'Nếu bạn được cấp.' },
    ],
    aiTitle: 'Khi bạn dùng AI',
    ai: [
      'Trợ lý học vụ gửi đi câu bạn hỏi. Chương trình, khóa, mã môn, điểm và học kỳ chỉ được gửi khi bạn đồng ý, và bạn ngừng chia sẻ ngay trên trang trợ lý.',
      'Máy chủ không lưu cuộc trò chuyện. Tải lại trang hoặc đăng xuất là mất. Máy chủ chỉ giữ thời điểm bạn đồng ý, cho tới khi bạn ngừng chia sẻ.',
      'Khi bạn có thể tả mục tiêu lộ trình bằng lời, chỉ câu đó và danh sách môn của chương trình được gửi đi.',
      'Bên xử lý là Anthropic. Anthropic đã xác nhận không dùng câu hỏi để huấn luyện mô hình.',
    ],
    controlTitle: 'Xuất hoặc xóa dữ liệu',
    exportHow: 'Bạn nhận một file gồm mọi thứ ở trên, trừ mật khẩu và mã đăng nhập.',
    deleteHow: `Dữ liệu được giữ đến khi bạn xóa tài khoản. Khi xóa, mọi thiết bị bị đăng xuất ngay, và sau ${DELETION_GRACE_DAYS} ngày mọi thứ ở trên bị xóa hẳn. Đăng nhập lại trước hạn đó sẽ hủy việc xóa.`,
    backupsTitle: 'Bản sao lưu',
    backups: [
      `Trước mỗi lần cập nhật OmniCourse, máy chủ sao lưu dữ liệu và chỉ giữ ${DEPLOY_COPIES_KEPT} bản gần nhất. Dữ liệu của tài khoản đã xóa có thể còn trong đó cho tới khi có thêm ${DEPLOY_COPIES_KEPT} lần cập nhật.`,
      'Sao lưu hằng đêm, giữ 7 ngày, đã có kế hoạch nhưng chưa chạy.',
    ],
  },
  en: {
    title: 'Privacy notice',
    updated: (date) => `Last updated ${date}, under Law 91/2025/QH15.`,
    promisesTitle: 'Promises',
    noPortalPassword: 'OmniCourse never asks for or stores your school portal password.',
    noIdentityToAi: 'OmniCourse never sends your name, email or student ID to an AI.',
    yourChoice: 'You can export or delete your data at any time.',
    storedTitle: 'What OmniCourse stores',
    stored: [
      { name: 'Account', what: 'Email, display name, your student ID and class if you enter them, when you agreed to the processing of your data, and when you asked to delete the account, if you did. Your password is scrambled so that nobody can read it back.' },
      { name: 'Goal', what: 'Program, cohort, target graduation term, credits per term and internship term.' },
      { name: 'Transcript', what: 'Course code, name, credits, result, grade and term of each row you save.' },
      { name: 'Plans', what: 'Each plan’s name, the courses in each term, and the share link if you make one.' },
      { name: 'Devices', what: 'Browser, operating system, when it signed in, when it was last used and when it expires.' },
      { name: 'Notifications', what: 'The notifications OmniCourse sent you and which ones you have read.' },
      { name: 'AI use', what: 'The feature, the model, the length, the time taken and whether it worked. Never what you asked or what the AI answered.' },
      { name: 'Admin rights', what: 'If you are given any.' },
    ],
    aiTitle: 'When you use AI',
    ai: [
      'The advisor chat sends your question. Your program, cohort, course codes, grades and terms are sent only if you agree, and you can stop sharing on the advisor chat page.',
      'The server does not store the chat. Reloading the page or signing out clears it. The server keeps only when you agreed, until you stop sharing.',
      'When you can describe a planning goal in your own words, only that sentence and your curriculum’s course list will be sent.',
      'Anthropic processes the questions. It has confirmed that it does not train its models on them.',
    ],
    controlTitle: 'Export or delete your data',
    exportHow: 'You get one file with everything above, except your password and sign-in keys.',
    deleteHow: `Your data is kept until you delete your account. Every device is then signed out at once. After ${DELETION_GRACE_DAYS} days, everything above is deleted for good. Signing in again before then cancels the deletion.`,
    backupsTitle: 'Backups',
    backups: [
      `Before each update of OmniCourse, the server backs up the data and keeps only the ${DEPLOY_COPIES_KEPT} latest copies. Data from a deleted account can stay in them until ${DEPLOY_COPIES_KEPT} more updates have run.`,
      'Nightly backups, kept for 7 days, are planned but not running yet.',
    ],
  },
};
