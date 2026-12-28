import { byField, type HttpError } from '../api.js';
import type { Lang } from '../locale.js';
import { ACCOUNT_LOCK_MINUTES, DELETION_GRACE_DAYS, DISPLAY_NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './api.js';

interface AuthMessages {
  email: string;
  password: string;
  emailInvalid: string;
  rateLimited: string;
  accountLocked: string;
  unreachable: string;
  signIn: string;
  wrongCredentials: string;
  passwordRequired: string;
  restored: string;
  restoredSharing: string;
  choosePlanToShare: string;
  dismissRestored: string;
  noAccount: string;
  createAccount: string;
  displayName: string;
  displayNameRequired: string;
  displayNameTooLong: string;
  passwordRule: string;
  passwordRuleMet: string;
  passwordNeeded: string;
  passwordShort: (missing: number) => string;
  passwordTooLong: string;
  consent: string;
  consentDetail: string;
  consentRequired: string;
  privacyLink: string;
  signUp: string;
  emailTaken: string;
  checkFields: string;
  haveAccount: string;
}

export const AUTH_MESSAGES: Record<Lang, AuthMessages> = {
  vi: {
    email: 'Email',
    password: 'Mật khẩu',
    emailInvalid: 'Nhập email dạng ten@example.com.',
    rateLimited: 'Thử quá nhiều lần. Đợi một phút.',
    accountLocked: `Tài khoản tạm khóa. Thử lại sau ${ACCOUNT_LOCK_MINUTES} phút.`,
    unreachable: 'Không kết nối được. Kiểm tra mạng.',
    signIn: 'Đăng nhập',
    wrongCredentials: 'Email hoặc mật khẩu không đúng.',
    passwordRequired: 'Nhập mật khẩu.',
    restored: 'Việc xóa tài khoản đã được hủy.',
    restoredSharing: 'Các liên kết chia sẻ lộ trình trước đây đã bị tắt.',
    choosePlanToShare: 'Chọn lộ trình để chia sẻ lại',
    dismissRestored: 'Đóng thông báo',
    noAccount: 'Chưa có tài khoản?',
    createAccount: 'Tạo tài khoản',
    displayName: 'Tên hiển thị',
    displayNameRequired: 'Nhập tên hiển thị.',
    displayNameTooLong: `Tên hiển thị tối đa ${DISPLAY_NAME_MAX_LENGTH} ký tự.`,
    passwordRule: `Từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự`,
    passwordRuleMet: 'đạt',
    passwordNeeded: `Nhập ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`,
    passwordShort: (missing) => `Cần thêm ${missing} ký tự.`,
    passwordTooLong: `Mật khẩu tối đa ${PASSWORD_MAX_LENGTH} ký tự.`,
    consent: 'Tôi đồng ý để OmniCourse xử lý dữ liệu học tập',
    consentDetail: `Dữ liệu bị xóa ${DELETION_GRACE_DAYS} ngày sau khi bạn xóa tài khoản. Bản sao lưu bị xóa muộn hơn.`,
    consentRequired: 'Đánh dấu ô đồng ý để tạo tài khoản.',
    privacyLink: 'Đọc thông báo quyền riêng tư',
    signUp: 'Tạo tài khoản',
    emailTaken: 'Email này đã có tài khoản.',
    checkFields: 'Có ô chưa đúng. Kiểm tra lại.',
    haveAccount: 'Đã có tài khoản?',
  },
  en: {
    email: 'Email',
    password: 'Password',
    emailInvalid: 'Enter an email like name@example.com.',
    rateLimited: 'Too many attempts. Wait one minute.',
    accountLocked: `Account locked. Wait ${ACCOUNT_LOCK_MINUTES} minutes.`,
    unreachable: 'Could not connect. Check your network.',
    signIn: 'Sign in',
    wrongCredentials: 'Wrong email or password.',
    passwordRequired: 'Enter your password.',
    restored: 'Your account deletion was cancelled.',
    restoredSharing: 'Your previous plan share links were turned off.',
    choosePlanToShare: 'Choose a plan to share again',
    dismissRestored: 'Dismiss notice',
    noAccount: 'No account yet?',
    createAccount: 'Create account',
    displayName: 'Display name',
    displayNameRequired: 'Enter a display name.',
    displayNameTooLong: `A display name has at most ${DISPLAY_NAME_MAX_LENGTH} characters.`,
    passwordRule: `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`,
    passwordRuleMet: 'met',
    passwordNeeded: `Enter at least ${PASSWORD_MIN_LENGTH} characters.`,
    passwordShort: (missing) => `${missing} more character${missing === 1 ? '' : 's'} needed.`,
    passwordTooLong: `A password has at most ${PASSWORD_MAX_LENGTH} characters.`,
    consent: 'I agree to let OmniCourse process my study data',
    consentDetail: `Your data is deleted ${DELETION_GRACE_DAYS} days after you delete your account. Backup copies are deleted later.`,
    consentRequired: 'Tick the box to create an account.',
    privacyLink: 'Read the privacy notice',
    signUp: 'Create account',
    emailTaken: 'This email already has an account.',
    checkFields: 'A field is not valid. Check them all.',
    haveAccount: 'Already have an account?',
  },
};

export const looksLikeEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const refusedEmail = (error: unknown): boolean => byField((error as HttpError).details, ['email']).fields.email !== undefined;
