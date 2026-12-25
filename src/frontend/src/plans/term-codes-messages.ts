import type { Lang } from '../locale.js';

interface TermCodesMessages {
  heading: (term: string) => string;
  signIn: string;
  copyCodes: string;
  close: string;
  plan: string;
  loading: string;
  loadFailed: string;
  retry: string;
  makePlan: string;
  emptyTerm: string;
  openPlan: string;
  notChosen: string;
  credits: (n: number) => string;
  copy: (code: string) => string;
  copyAll: string;
  copied: (text: string) => string;
  copySelected: string;
}

export const TERM_CODES_MESSAGES: Record<Lang, TermCodesMessages> = {
  vi: {
    heading: (term) => `Mã học phần · ${term}`,
    signIn: 'Đăng nhập để xem mã học phần của bạn',
    copyCodes: 'Chép mã học phần',
    close: 'Đóng',
    plan: 'Lộ trình',
    loading: 'Đang tải…',
    loadFailed: 'Chưa tải được lộ trình.',
    retry: 'Thử lại',
    makePlan: 'Tạo lộ trình',
    emptyTerm: 'Học kỳ này chưa có môn.',
    openPlan: 'Mở lộ trình',
    notChosen: 'Chưa chọn',
    credits: (n) => `${n} tín chỉ`,
    copy: (code) => `Chép ${code}`,
    copyAll: 'Chép tất cả',
    copied: (text) => `Đã chép ${text}`,
    copySelected: 'Chép đoạn đã chọn',
  },
  en: {
    heading: (term) => `Course codes · ${term}`,
    signIn: 'Sign in to see your course codes',
    copyCodes: 'Copy codes',
    close: 'Close',
    plan: 'Plan',
    loading: 'Loading…',
    loadFailed: 'Could not load your plan.',
    retry: 'Try again',
    makePlan: 'Make a plan',
    emptyTerm: 'Nothing planned in this term.',
    openPlan: 'Open the plan',
    notChosen: 'Not chosen yet',
    credits: (n) => (n === 1 ? '1 credit' : `${n} credits`),
    copy: (code) => `Copy ${code}`,
    copyAll: 'Copy all',
    copied: (text) => `Copied ${text}`,
    copySelected: 'Copy the selected text',
  },
};
