import type { Lang } from '../locale.js';

export interface SharingMessages {
  dialogTitle: string;
  loadFailed: string;
  actionFailed: string;
  retry: string;
  cancel: string;
  close: string;
  showName: string;
  showNameWith: (name: string) => string;
  showTranscriptChecks: string;
  transcriptPrivacyWarning: string;
  linkAnyoneNote: string;
  liveLinkLabel: string;
  createLink: string;
  saveChoices: string;
  savedToast: string;
  saveToUseLink: string;
  discardChoices: string;
  keepEditing: string;
  discard: string;
  planGone: string;
  copyLink: string;
  copyFallback: string;
  openShared: string;
  stopSharing: string;
  createdToast: string;
  stoppedToast: string;
  sharedPlanTitle: string;
  readonlyBanner: string;
  updatedAt: (when: string) => string;
  sharedBy: (name: string) => string;
  cohort: (year: string | number) => string;
  viewLoadFailed: string;
  rateLimited: string;
  notSharedTitle: string;
  notSharedBody: string;
  backHome: string;
  checksWithheld: string;
  emptyTerms: string;
}

export const SHARING_MESSAGES: Record<Lang, SharingMessages> = {
  vi: {
    dialogTitle: 'Chia sẻ lộ trình',
    loadFailed: 'Chưa tải được phần chia sẻ.',
    actionFailed: 'Chưa cập nhật được liên kết. Thử lại.',
    retry: 'Thử lại',
    cancel: 'Hủy',
    close: 'Đóng',
    showName: 'Hiện tên của tôi',
    showNameWith: (name) => `Hiện tên của tôi (${name})`,
    showTranscriptChecks: 'Hiện lỗi môn tiên quyết và tiến độ từng nhóm môn',
    transcriptPrivacyWarning: 'Người xem có thể đoán được môn nào đã đạt, trượt hoặc đang học.',
    linkAnyoneNote: 'Ai có liên kết cũng xem được lộ trình này, không cần đăng nhập. Điểm số và thông tin liên lạc luôn được ẩn.',
    liveLinkLabel: 'Liên kết',
    createLink: 'Tạo liên kết',
    saveChoices: 'Lưu thay đổi',
    savedToast: 'Đã lưu tùy chọn chia sẻ.',
    saveToUseLink: 'Lưu thay đổi để dùng liên kết.',
    discardChoices: 'Bỏ các thay đổi chưa lưu?',
    keepEditing: 'Sửa tiếp',
    discard: 'Bỏ thay đổi',
    planGone: 'Lộ trình này không còn tồn tại.',
    copyLink: 'Sao chép liên kết',
    copyFallback: 'Đã chọn liên kết. Nhấn Ctrl+C (Cmd+C trên máy Mac) để sao chép.',
    openShared: 'Xem trang chia sẻ',
    stopSharing: 'Ngừng chia sẻ',
    createdToast: 'Đã tạo liên kết.',
    stoppedToast: 'Đã ngừng chia sẻ. Liên kết cũ không mở được nữa.',
    sharedPlanTitle: 'Lộ trình được chia sẻ',
    readonlyBanner: 'Chỉ xem',
    updatedAt: (when) => `Sửa ${when}`,
    sharedBy: (name) => `${name} chia sẻ`,
    cohort: (year) => `Khóa ${year}`,
    viewLoadFailed: 'Chưa tải được lộ trình này.',
    rateLimited: 'Có quá nhiều lượt mở. Đợi một chút rồi thử lại.',
    notSharedTitle: 'Lộ trình này không được chia sẻ',
    notSharedBody: 'Liên kết đã ngừng hoạt động hoặc bị gõ sai. Hỏi người gửi để lấy liên kết mới.',
    backHome: 'Về trang chủ',
    checksWithheld: 'Sinh viên này không chia sẻ các mục kiểm tra dựa trên bảng điểm.',
    emptyTerms: 'Lộ trình này chưa có môn nào.',
  },
  en: {
    dialogTitle: 'Share plan',
    loadFailed: 'Could not load sharing.',
    actionFailed: 'The link was not updated. Try again.',
    retry: 'Try again',
    cancel: 'Cancel',
    close: 'Close',
    showName: 'Show my name',
    showNameWith: (name) => `Show my name (${name})`,
    showTranscriptChecks: 'Show missing prerequisites and progress by group',
    transcriptPrivacyWarning: 'Viewers could work out which courses you passed, failed or are taking now.',
    linkAnyoneNote: 'Anyone with the link can view this plan without signing in. Grades and contact details stay hidden.',
    liveLinkLabel: 'Link',
    createLink: 'Create link',
    saveChoices: 'Save changes',
    savedToast: 'Saved sharing options.',
    saveToUseLink: 'Save changes to use the link.',
    discardChoices: 'Discard your unsaved changes?',
    keepEditing: 'Keep editing',
    discard: 'Discard',
    planGone: 'This plan no longer exists.',
    copyLink: 'Copy link',
    copyFallback: 'Link selected. Press Ctrl+C (Cmd+C on a Mac) to copy.',
    openShared: 'View shared page',
    stopSharing: 'Stop sharing',
    createdToast: 'Created the link.',
    stoppedToast: 'Stopped sharing. The old link no longer opens.',
    sharedPlanTitle: 'Shared plan',
    readonlyBanner: 'View only',
    updatedAt: (when) => `Changed ${when}`,
    sharedBy: (name) => `Shared by ${name}`,
    cohort: (year) => `Cohort ${year}`,
    viewLoadFailed: 'Could not load this plan.',
    rateLimited: 'Too many visits right now. Wait a moment and try again.',
    notSharedTitle: 'This plan is not shared',
    notSharedBody: 'The link was stopped or mistyped. Ask the sender for a new one.',
    backHome: 'Go to the home page',
    checksWithheld: 'This student did not share the checks that use their transcript.',
    emptyTerms: 'This plan has no courses yet.',
  },
};
