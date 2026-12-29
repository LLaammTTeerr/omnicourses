import { DELETION_GRACE_DAYS } from '../auth/api.js';
import type { Lang } from '../locale.js';

export const PRIVACY_UPDATED_ON = '2026-12-29';

const DEPLOY_COPIES_KEPT = 14;
const NIGHTLY_COPIES_KEPT = 14;

interface SettingsPath {
  settings: string;
  section: string;
  button: string;
}

interface PrivacyMessages {
  title: string;
  lead: string;
  updated: (date: string) => string;
  storedTitle: string;
  storedIntro: string;
  stored: string[];
  notExported: string;
  noPortalPassword: string;
  keptTitle: string;
  kept: string;
  controlTitle: string;
  exportHow: (path: SettingsPath) => string;
  deleteHow: (path: SettingsPath) => string;
  deleteGrace: string;
  openData: (section: string) => string;
  backupsTitle: string;
  backups: string[];
  mailTitle: string;
  mail: string;
  networkTitle: string;
  network: string;
  aiTitle: string;
  ai: string[];
}

export const PRIVACY_MESSAGES: Record<Lang, PrivacyMessages> = {
  vi: {
    title: 'Quyền riêng tư',
    lead: 'OmniCourse lưu gì về bạn, lưu bao lâu, và cách xuất hoặc xóa dữ liệu. Căn cứ Luật 91/2025/QH15.',
    updated: (date) => `Cập nhật ngày ${date}.`,
    storedTitle: 'Chúng tôi lưu gì',
    storedIntro: 'Gắn với tài khoản của bạn, OmniCourse lưu các mục sau, kèm thời điểm lưu và thay đổi:',
    stored: [
      'Tài khoản: email, tên hiển thị, mã số sinh viên và lớp nếu bạn đã nhập, mật khẩu (chỉ ở dạng băm một chiều, không ai đọc lại được), thời điểm bạn đồng ý cho xử lý dữ liệu, thời điểm bạn xác nhận email nếu có, và ngày bạn yêu cầu xóa tài khoản nếu có.',
      'Câu trả lời khi bắt đầu: chương trình, khóa, học kỳ dự định tốt nghiệp, số tín chỉ mỗi học kỳ, học kỳ thực tập.',
      'Bảng điểm: các dòng bạn lưu (mã môn, tên môn, tín chỉ, kết quả, điểm, học kỳ), và điểm thành phần bạn nhập cho một môn (tên, trọng số, điểm).',
      'Lộ trình: tên lộ trình và các môn bạn xếp vào từng học kỳ.',
      'Phiên đăng nhập: trình duyệt và hệ điều hành của mỗi thiết bị, giờ đăng nhập, lần dùng gần nhất và giờ hết hạn.',
      'Liên kết qua email: liên kết dùng để làm gì, lúc gửi, lúc hết hạn và số lần gửi trong ngày. Bản thân liên kết chỉ được lưu ở dạng băm một chiều, và bị xóa khi bạn dùng.',
      'Số lần dùng AI: mỗi lần gọi AI ghi tính năng, mô hình, số token, thời gian và kết quả thành công hay không. Không bao giờ ghi nội dung bạn hỏi hay câu trả lời.',
      'Liên kết chia sẻ: với mỗi lộ trình bạn chia sẻ, liên kết của lộ trình và lựa chọn của bạn về việc hiện tên và các kiểm tra từ bảng điểm. Khi bạn ngừng chia sẻ, liên kết bị xóa.',
      'Thông báo: mỗi ngày của trường hoặc thay đổi bảng điểm mà ứng dụng đã báo cho bạn, và lúc bạn đọc.',
      'Quyền quản trị chương trình học, nếu bạn được cấp.',
    ],
    notExported: 'Không có trong file xuất: khi đăng nhập sai, một mã tạo từ email và thời điểm thử, giữ ít nhất 30 phút để chặn dò mật khẩu; nếu bạn là quản trị viên, bạn đã nhập hoặc sửa ngày nào của trường và đã cấp quyền cho ai.',
    noPortalPassword: 'OmniCourse không bao giờ hỏi hay lưu mật khẩu cổng thông tin của trường.',
    keptTitle: 'Lưu bao lâu',
    kept: 'Nhiều nhất là đến khi bạn xóa tài khoản.',
    controlTitle: 'Xuất hoặc xóa dữ liệu',
    exportHow: (p) => `Xuất: vào ${p.settings} → ${p.section} → ${p.button}. Bạn nhận một file JSON gồm mọi thứ trong danh sách trên, không có mật khẩu, mã phiên hay liên kết chia sẻ.`,
    deleteHow: (p) => `Xóa: vào ${p.settings} → ${p.section} → ${p.button}, rồi nhập mật khẩu để xác nhận. Mọi thiết bị bị đăng xuất và mọi liên kết chia sẻ bị xóa ngay.`,
    deleteGrace: `Sau ${DELETION_GRACE_DAYS} ngày, tài khoản và mọi dữ liệu ở trên bị xóa vĩnh viễn. Đăng nhập lại trước hạn đó sẽ hủy việc xóa.`,
    openData: (section) => `Mở mục ${section} trong Cài đặt`,
    backupsTitle: 'Bản sao lưu',
    backups: [
      `Trước mỗi lần cập nhật OmniCourse, máy chủ lưu một bản sao cơ sở dữ liệu để có thể quay lại nếu cập nhật lỗi. Chỉ giữ ${DEPLOY_COPIES_KEPT} bản gần nhất, nên dữ liệu của tài khoản đã xóa có thể còn trong các bản này cho tới khi thêm ${DEPLOY_COPIES_KEPT} lần cập nhật nữa.`,
      `Mỗi đêm, máy chủ cũng lưu một bản sao và giữ ${NIGHTLY_COPIES_KEPT} bản gần nhất, nên dữ liệu của tài khoản đã xóa còn trong các bản này thêm khoảng ${NIGHTLY_COPIES_KEPT} ngày.`,
    ],
    mailTitle: 'Email',
    mail: 'Khi OmniCourse gửi email cho bạn, dịch vụ gửi email nhận địa chỉ của bạn và nội dung email. Email không chứa tên hay dữ liệu học tập của bạn.',
    networkTitle: 'Cloudflare',
    network: 'OmniCourse chạy sau Cloudflare, một dịch vụ bảo vệ trang web. Mọi yêu cầu giữa trình duyệt của bạn và OmniCourse đi qua Cloudflare, nên Cloudflare xử lý địa chỉ IP của bạn và nội dung được gửi.',
    aiTitle: 'AI',
    ai: [
      'Trợ lý học vụ xin bạn đồng ý trước khi dùng hồ sơ của bạn. Khi bạn đồng ý, trợ lý gửi: những gì bạn gõ; chương trình và khóa; mã môn, tín chỉ, kết quả, điểm và học kỳ; kết quả xét tốt nghiệp, lộ trình và các vấn đề trong lộ trình. Khi bạn chưa đồng ý, trợ lý chỉ gửi những gì bạn gõ và chỉ trả lời về quy chế. Bạn ngừng chia sẻ ngay trên trang trợ lý bất cứ lúc nào.',
      'Không bao giờ gửi tên, email hay mã số sinh viên từ tài khoản của bạn. Trong những gì bạn gõ, OmniCourse xóa email, mã số, số điện thoại và mật khẩu khi nhận ra, nhưng không xóa tên. Vì vậy, đừng gõ thông tin cá nhân.',
      'Cuộc trò chuyện với trợ lý chỉ nằm trong trang đang mở: máy chủ không lưu. Chuyển sang trang khác của OmniCourse rồi quay lại vẫn giữ các cuộc trò chuyện, nhiều nhất 5; tải lại trang, đăng xuất hoặc ngừng chia sẻ hồ sơ sẽ xóa chúng. Máy chủ chỉ lưu thời điểm bạn đồng ý, cho tới khi bạn ngừng chia sẻ.',
      'AI được gọi qua Anthropic. OmniCourse đã xác nhận với Anthropic rằng câu hỏi không được dùng để huấn luyện mô hình.',
    ],
  },
  en: {
    title: 'Privacy notice',
    lead: 'What OmniCourse keeps about you, for how long, and how to export or delete it. Under Law 91/2025/QH15.',
    updated: (date) => `Last updated ${date}.`,
    storedTitle: 'What we store',
    storedIntro: 'Tied to your account, OmniCourse stores the following, with the times it was saved and changed:',
    stored: [
      'Your account: email, display name, your student ID and class if you entered them, your password (only as a one-way hash nobody can read back), when you agreed to the processing of your data, when you confirmed your email address, if you did, and when you asked to delete the account, if you did.',
      'Your onboarding answers: program, cohort, target graduation term, credits per term, internship term.',
      'Your transcript: the rows you save (course code, name, credits, result, grade, term), and the component scores you enter for a course (name, weight, score).',
      'Your plans: each plan’s name and the courses you place in each term.',
      'Your sessions: the browser and operating system of each device, when it signed in, when it was last used and when the session expires.',
      'Email links: what the link is for, when we sent it, when it expires and how many we sent that day. The link itself is kept only as a one-way hash, and is deleted when you use it.',
      'AI usage counts: for each AI call, the feature, the model, the number of tokens, how long it took and whether it worked. Never what you asked or what the AI answered.',
      'Share links: for each plan you share, its link and whether it shows your name and the checks that use your transcript. The link is deleted when you stop sharing.',
      'Notifications: each school date or transcript change the app told you about, and when you read it.',
      'Curriculum administration rights, if you are given any.',
    ],
    notExported: 'Not in the export: after a failed sign-in, a code made from the email and the time, kept for at least 30 minutes to stop password guessing; and, if you are an administrator, which school dates you entered or changed and whom you gave rights.',
    noPortalPassword: 'OmniCourse never asks for or stores your school portal password.',
    keptTitle: 'How long we keep it',
    kept: 'Until you delete your account at the latest.',
    controlTitle: 'Export or delete your data',
    exportHow: (p) => `Export: go to ${p.settings} → ${p.section} → ${p.button}. You get one JSON file with everything in the list above, without passwords, session keys or share links.`,
    deleteHow: (p) => `Delete: go to ${p.settings} → ${p.section} → ${p.button}, then enter your password to confirm. Every device is signed out and every share link is deleted at once.`,
    deleteGrace: `After ${DELETION_GRACE_DAYS} days, the account and everything above are deleted for good. Signing in again before then cancels the deletion.`,
    openData: (section) => `Open ${section} in Settings`,
    backupsTitle: 'Backups',
    backups: [
      `Before each update of OmniCourse, the server saves a copy of the database so a failed update can be undone. Only the ${DEPLOY_COPIES_KEPT} latest copies are kept, so data from a deleted account can stay in them until ${DEPLOY_COPIES_KEPT} more updates have run.`,
      `Every night the server also saves a copy and keeps the ${NIGHTLY_COPIES_KEPT} latest, so data from a deleted account stays in them for about ${NIGHTLY_COPIES_KEPT} more days.`,
    ],
    mailTitle: 'Email',
    mail: 'When OmniCourse sends you an email, the mail service that delivers it receives your address and the text of the email. The email never holds your name or your study data.',
    networkTitle: 'Cloudflare',
    network: 'OmniCourse runs behind Cloudflare, a service that protects websites. Every request between your browser and OmniCourse goes through Cloudflare, so it handles your IP address and what is sent.',
    aiTitle: 'AI',
    ai: [
      'The advisor chat asks for your consent before it uses your record. With your consent it sends: what you type; your program and cohort; your course codes, credits, results, grades and terms; your degree audit, your plans and the problems in them. Without your consent it sends only what you type, and it answers about the regulations only. You can stop sharing on the advisor chat page at any time.',
      'It never sends your name, email or student ID from your account. From what you type, OmniCourse removes emails, ID numbers, phone numbers and passwords when it recognizes them, but not names. So do not type personal details.',
      'An advisor chat conversation lives only in the open page: the server does not store it. Moving to another page of OmniCourse and back keeps your conversations, at most 5; reloading the page, signing out or stopping sharing clears them. The server keeps only when you consented, until you stop sharing.',
      'AI is reached through Anthropic. OmniCourse has confirmed with Anthropic that prompts are not used to train its models.',
    ],
  },
};
