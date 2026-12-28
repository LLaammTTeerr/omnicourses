import { ACCOUNT_LOCK_MINUTES, DELETION_GRACE_DAYS } from '../auth/api.js';
import type { Lang } from '../locale.js';
import { CLASS_NAME_MAX_LENGTH } from './api.js';

interface SettingsMessages {
  title: string;
  sections: string;
  profile: string;
  study: string;
  look: string;
  data: string;
  displayName: string;
  email: string;
  staff: string;
  userId: string;
  userIdNote: string;
  copy: string;
  userIdCopied: string;
  userIdNotCopied: string;
  studentId: string;
  profileNote: string;
  studentIdInvalid: string;
  className: string;
  classNameTooLong: string;
  classNameRefused: string;
  saveProfile: string;
  profileSaved: string;
  profileSaveFailed: string;
  language: string;
  sessions: string;
  sessionsNote: string;
  device: string;
  signedInAt: string;
  lastUsedAt: string;
  signOutOthers: string;
  signOutOthersBody: string;
  signOutOthersFailed: string;
  signedOutOthers: string;
  unknownDevice: string;
  thisDevice: string;
  revoke: string;
  revokeLabel: (device: string) => string;
  revokeTitle: string;
  revokeBody: (device: string) => string;
  revoked: string;
  revokeFailed: string;
  sessionsFailed: string;
  cancel: string;
  theme: string;
  light: string;
  dark: string;
  exportNote: string;
  export: string;
  exported: (file: string) => string;
  exportFailed: string;
  deleteNote: string;
  delete: string;
  deleteDialogTitle: string;
  deleteConsequences: string[];
  deletePassword: string;
  keep: string;
  wrongPassword: string;
  rateLimited: string;
  accountLocked: string;
  unreachable: string;
  noAnswer: string;
  deleted: (date: string) => string;
  signOut: string;
  signedOut: string;
}

export const SETTINGS_MESSAGES: Record<Lang, SettingsMessages> = {
  vi: {
    title: 'Cài đặt',
    sections: 'Mục cài đặt',
    profile: 'Hồ sơ',
    study: 'Chương trình và mục tiêu',
    look: 'Hiển thị',
    data: 'Dữ liệu của bạn',
    displayName: 'Tên hiển thị',
    email: 'Email',
    staff: 'Dành cho quản trị',
    userId: 'Mã người dùng',
    userIdNote: 'Gửi mã này cho nhóm OmniCourse để được cấp quyền quản trị. Đây không phải mật khẩu.',
    copy: 'Sao chép',
    userIdCopied: 'Đã sao chép mã người dùng.',
    userIdNotCopied: 'Chưa sao chép được. Mã đã được chọn sẵn, bấm Ctrl+C để chép.',
    studentId: 'Mã số sinh viên (MSSV)',
    profileNote: 'Chỉ bạn thấy MSSV và lớp. OmniCourse không bao giờ gửi cho AI.',
    studentIdInvalid: 'MSSV gồm đúng 8 chữ số, ví dụ 24120000.',
    className: 'Lớp',
    classNameTooLong: `Tên lớp dài tối đa ${CLASS_NAME_MAX_LENGTH} ký tự.`,
    classNameRefused: 'Tên lớp có ký tự không dùng được.',
    saveProfile: 'Lưu MSSV và lớp',
    profileSaved: 'Đã lưu MSSV và lớp.',
    profileSaveFailed: 'Chưa lưu được. Thử lại sau ít phút.',
    language: 'Ngôn ngữ',
    sessions: 'Thiết bị đang đăng nhập',
    sessionsNote: 'Thiết bị không dùng trong 7 ngày sẽ tự đăng xuất.',
    device: 'Thiết bị',
    signedInAt: 'Đăng nhập lúc',
    lastUsedAt: 'Dùng gần nhất',
    signOutOthers: 'Đăng xuất các thiết bị khác',
    signOutOthersBody: 'Các thiết bị khác phải đăng nhập lại. Thiết bị này vẫn đăng nhập.',
    signOutOthersFailed: 'Chưa đăng xuất được, các thiết bị khác có thể vẫn đang đăng nhập. Thử lại sau ít phút.',
    signedOutOthers: 'Đã đăng xuất các thiết bị khác.',
    unknownDevice: 'Thiết bị không rõ',
    thisDevice: 'Thiết bị này',
    revoke: 'Đăng xuất',
    revokeLabel: (device) => `Đăng xuất ${device}`,
    revokeTitle: 'Đăng xuất thiết bị này?',
    revokeBody: (device) => `${device} phải đăng nhập lại.`,
    revoked: 'Đã đăng xuất thiết bị.',
    revokeFailed: 'Chưa đăng xuất được thiết bị. Thử lại sau ít phút.',
    sessionsFailed: 'Không tải được danh sách thiết bị.',
    cancel: 'Hủy',
    theme: 'Giao diện',
    light: 'Sáng',
    dark: 'Tối',
    exportNote: 'Một file gồm tài khoản, bảng điểm, lộ trình và mọi thứ khác OmniCourse lưu về bạn, trừ mật khẩu.',
    export: 'Xuất dữ liệu',
    exported: (file) => `Đã tải về ${file}.`,
    exportFailed: 'Chưa xuất được dữ liệu. Thử lại sau ít phút.',
    deleteNote: `Bảng điểm, lộ trình và tài khoản bị xóa sau ${DELETION_GRACE_DAYS} ngày. Bản sao lưu bị xóa muộn hơn.`,
    delete: 'Xóa tài khoản',
    deleteDialogTitle: 'Xóa tài khoản?',
    deleteConsequences: [
      `Bảng điểm, lộ trình và tài khoản bị xóa sau ${DELETION_GRACE_DAYS} ngày. Bản sao lưu bị xóa muộn hơn.`,
      'Mọi thiết bị bị đăng xuất và link chia sẻ lộ trình ngừng hoạt động ngay.',
      `Đăng nhập lại trong ${DELETION_GRACE_DAYS} ngày đó để giữ tài khoản.`,
    ],
    deletePassword: 'Nhập mật khẩu để xác nhận',
    keep: 'Giữ tài khoản',
    wrongPassword: 'Mật khẩu không đúng. Nhập lại.',
    rateLimited: 'Quá nhiều lần thử. Đợi một phút rồi thử lại.',
    accountLocked: `Nhập sai mật khẩu quá nhiều lần nên tài khoản bị tạm khóa tối đa ${ACCOUNT_LOCK_MINUTES} phút. Đợi rồi thử lại.`,
    unreachable: 'Không kết nối được OmniCourse. Thử lại sau ít phút.',
    noAnswer:
      'OmniCourse chưa trả lời, có thể việc xóa đã xong. Nếu thử lại mà bị đăng xuất thì tài khoản đã được hẹn xóa, và đăng nhập lại sẽ hủy việc xóa.',
    deleted: (date) => `Tài khoản sẽ bị xóa sau ${date}. Đăng nhập lại trước đó để giữ tài khoản.`,
    signOut: 'Đăng xuất',
    signedOut: 'Đã đăng xuất.',
  },
  en: {
    title: 'Settings',
    sections: 'Settings sections',
    profile: 'Profile',
    study: 'Program and goal',
    look: 'Appearance',
    data: 'Your data',
    displayName: 'Display name',
    email: 'Email',
    staff: 'For staff access',
    userId: 'User ID',
    userIdNote: 'Send this to the OmniCourse team to get staff access. It is not a password.',
    copy: 'Copy',
    userIdCopied: 'User ID copied.',
    userIdNotCopied: 'Could not copy. The ID is selected: press Ctrl+C to copy it.',
    studentId: 'Student ID (MSSV)',
    profileNote: 'Only you see your student ID and class. They are never sent to an AI.',
    studentIdInvalid: 'A student ID is exactly 8 digits, for example 24120000.',
    className: 'Class',
    classNameTooLong: `A class name is at most ${CLASS_NAME_MAX_LENGTH} characters.`,
    classNameRefused: 'The class name has a character that cannot be used.',
    saveProfile: 'Save ID and class',
    profileSaved: 'Student ID and class saved.',
    profileSaveFailed: 'Could not save. Try again in a moment.',
    language: 'Language',
    sessions: 'Devices signed in',
    sessionsNote: 'A device you do not use for 7 days is signed out.',
    device: 'Device',
    signedInAt: 'Signed in',
    lastUsedAt: 'Last used',
    signOutOthers: 'Sign out other devices',
    signOutOthersBody: 'The other devices have to sign in again. This one stays signed in.',
    signOutOthersFailed: 'Could not sign out the other devices. They may still be signed in. Try again in a moment.',
    signedOutOthers: 'Signed out the other devices.',
    unknownDevice: 'Unknown device',
    thisDevice: 'This device',
    revoke: 'Sign out',
    revokeLabel: (device) => `Sign out ${device}`,
    revokeTitle: 'Sign out this device?',
    revokeBody: (device) => `${device} has to sign in again.`,
    revoked: 'Device signed out.',
    revokeFailed: 'Could not sign the device out. Try again in a moment.',
    sessionsFailed: 'Could not load your devices.',
    cancel: 'Cancel',
    theme: 'Theme',
    light: 'Light',
    dark: 'Dark',
    exportNote: 'One file with your account, transcript, plans and everything else OmniCourse holds about you, except your password.',
    export: 'Export data',
    exported: (file) => `Downloaded ${file}.`,
    exportFailed: 'Could not export your data. Try again in a moment.',
    deleteNote: `Your transcript, plans and account are deleted after ${DELETION_GRACE_DAYS} days. Backup copies are deleted later.`,
    delete: 'Delete account',
    deleteDialogTitle: 'Delete your account?',
    deleteConsequences: [
      `Your transcript, plans and account are deleted after ${DELETION_GRACE_DAYS} days. Backup copies are deleted later.`,
      'Every device is signed out and shared plan links stop working right away.',
      `Sign in within those ${DELETION_GRACE_DAYS} days to keep your account.`,
    ],
    deletePassword: 'Enter your password to confirm',
    keep: 'Keep my account',
    wrongPassword: 'Wrong password. Enter it again.',
    rateLimited: 'Too many attempts. Wait a minute, then try again.',
    accountLocked: `Too many wrong passwords, so this account is locked for up to ${ACCOUNT_LOCK_MINUTES} minutes. Wait, then try again.`,
    unreachable: 'Could not reach OmniCourse. Try again in a moment.',
    noAnswer: 'OmniCourse did not answer, so the deletion may have gone through. If trying again signs you out, it did, and signing in again cancels it.',
    deleted: (date) => `Your account will be deleted after ${date}. Sign in before then to keep it.`,
    signOut: 'Sign out',
    signedOut: 'Signed out.',
  },
};
