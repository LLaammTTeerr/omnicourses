import type { Lang } from '../locale.js';

export interface SharingMessages {
  dialogTitle: string;
  loadFailed: string;
  actionFailed: string;
  retry: string;
  cancel: string;
  showName: string;
  showNameWith: (name: string) => string;
  showTranscriptChecks: string;
  withheldFromLink: string;
  transcriptPrivacyWarning: string;
  linkAnyoneNote: string;
  liveLinkLabel: string;
  createLink: string;
  creatingLink: string;
  saveChoices: string;
  savingChoices: string;
  savedToast: string;
  copyLink: string;
  copiedLink: string;
  copiedToast: string;
  copyFallback: string;
  openShared: string;
  stopSharing: string;
  stoppingSharing: string;
  createdToast: string;
  stoppedToast: string;
  sharedPlanTitle: string;
  readonlyBanner: string;
  updatedAt: (when: string) => string;
  sharedBy: (name: string) => string;
  cohort: (year: string | number) => string;
  curriculumCode: (code: string) => string;
  printPdf: string;
  viewLoadFailed: string;
  rateLimited: string;
  notSharedTitle: string;
  notSharedBody: string;
  backHome: string;
  withheldTitle: string;
  requirementProgress: string;
  emptyTerms: string;
  noIssuesPartialTitle: string;
  privacyFooter: string;
}

export const SHARING_MESSAGES: Record<Lang, SharingMessages> = {
  vi: {
    dialogTitle: 'Chia sẻ lộ trình',
    loadFailed: 'Chưa tải được phần chia sẻ.',
    actionFailed: 'Chưa cập nhật được liên kết. Thử lại.',
    retry: 'Thử lại',
    cancel: 'Hủy',
    showName: 'Hiện tên của tôi',
    showNameWith: (name) => `Hiện tên của tôi (${name})`,
    showTranscriptChecks: 'Hiện kết quả kiểm tra theo bảng điểm',
    withheldFromLink: 'Người xem sẽ không thấy lỗi thiếu môn tiên quyết và tiến độ từng nhóm môn.',
    transcriptPrivacyWarning: 'Người xem có thể đoán được môn nào đã đạt, trượt hoặc đang học. Điểm số không hiển thị.',
    linkAnyoneNote: 'Ai có liên kết cũng xem được lộ trình này, không cần đăng nhập.',
    liveLinkLabel: 'Liên kết',
    createLink: 'Tạo liên kết',
    creatingLink: 'Đang tạo…',
    saveChoices: 'Lưu thay đổi',
    savingChoices: 'Đang lưu…',
    savedToast: 'Đã lưu tùy chọn chia sẻ.',
    copyLink: 'Sao chép liên kết',
    copiedLink: 'Đã sao chép',
    copiedToast: 'Đã sao chép liên kết.',
    copyFallback: 'Đã chọn liên kết. Nhấn Ctrl+C (Cmd+C trên máy Mac) để sao chép.',
    openShared: 'Xem trang chia sẻ',
    stopSharing: 'Ngừng chia sẻ',
    stoppingSharing: 'Đang ngừng…',
    createdToast: 'Đã tạo liên kết.',
    stoppedToast: 'Đã ngừng chia sẻ. Liên kết cũ không mở được nữa.',
    sharedPlanTitle: 'Lộ trình được chia sẻ',
    readonlyBanner: 'Lộ trình được chia sẻ, chỉ xem',
    updatedAt: (when) => `Sửa ${when}`,
    sharedBy: (name) => `${name} chia sẻ`,
    cohort: (year) => `Khóa ${year}`,
    curriculumCode: (code) => `CTĐT ${code}`,
    printPdf: 'In / Lưu PDF',
    viewLoadFailed: 'Chưa tải được lộ trình này.',
    rateLimited: 'Có quá nhiều lượt mở. Đợi một chút rồi thử lại.',
    notSharedTitle: 'Lộ trình này không được chia sẻ',
    notSharedBody: 'Liên kết đã ngừng hoạt động hoặc bị gõ sai. Hỏi người gửi để lấy liên kết mới.',
    backHome: 'Về trang chủ',
    withheldTitle: 'Sinh viên chưa chia sẻ các mục kiểm tra này',
    requirementProgress: 'Tiến độ từng nhóm môn',
    emptyTerms: 'Lộ trình này chưa có môn nào.',
    noIssuesPartialTitle: 'Không có gì cần sửa trong các mục được chia sẻ',
    privacyFooter: 'Trang này không hiển thị điểm số hay thông tin liên lạc của sinh viên.',
  },
  en: {
    dialogTitle: 'Share plan',
    loadFailed: 'Sharing did not load.',
    actionFailed: 'The link was not updated. Try again.',
    retry: 'Try again',
    cancel: 'Cancel',
    showName: 'Show my name',
    showNameWith: (name) => `Show my name (${name})`,
    showTranscriptChecks: 'Show checks based on my transcript',
    withheldFromLink: 'Viewers will not see missing prerequisites or progress by group.',
    transcriptPrivacyWarning: 'Viewers could work out which courses you passed, failed or are taking now. Grades stay hidden.',
    linkAnyoneNote: 'Anyone with the link can view this plan without signing in.',
    liveLinkLabel: 'Link',
    createLink: 'Create link',
    creatingLink: 'Creating…',
    saveChoices: 'Save changes',
    savingChoices: 'Saving…',
    savedToast: 'Saved sharing options.',
    copyLink: 'Copy link',
    copiedLink: 'Copied',
    copiedToast: 'Copied the link.',
    copyFallback: 'Link selected. Press Ctrl+C (Cmd+C on a Mac) to copy.',
    openShared: 'View shared page',
    stopSharing: 'Stop sharing',
    stoppingSharing: 'Stopping…',
    createdToast: 'Created the link.',
    stoppedToast: 'Stopped sharing. The old link no longer opens.',
    sharedPlanTitle: 'Shared plan',
    readonlyBanner: 'Shared plan, view only',
    updatedAt: (when) => `Changed ${when}`,
    sharedBy: (name) => `Shared by ${name}`,
    cohort: (year) => `Cohort ${year}`,
    curriculumCode: (code) => `Curriculum ${code}`,
    printPdf: 'Print / Save as PDF',
    viewLoadFailed: 'This plan did not load.',
    rateLimited: 'Too many visits right now. Wait a moment and try again.',
    notSharedTitle: 'This plan is not shared',
    notSharedBody: 'The link was stopped or mistyped. Ask the sender for a new one.',
    backHome: 'Go to the home page',
    withheldTitle: 'The student has not shared these checks',
    requirementProgress: 'Progress by group',
    emptyTerms: 'This plan has no courses yet.',
    noIssuesPartialTitle: 'Nothing to fix in the shared checks',
    privacyFooter: 'This page shows no grades and no contact details.',
  },
};
