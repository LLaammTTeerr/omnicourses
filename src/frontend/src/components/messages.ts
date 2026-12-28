import type { Lang } from '../locale.js';

interface ComponentMessages {
  loading: string;
  showPassword: string;
  openCalendar: string;
  chooseDate: string;
  previousMonth: string;
  nextMonth: string;
  removeFile: (name: string) => string;
  credits: (n: number) => string;
  amount: (value: number, max: number) => string;
  target: (amount: number) => string;
}

export const COMPONENT_MESSAGES: Record<Lang, ComponentMessages> = {
  vi: {
    loading: 'Đang tải…',
    showPassword: 'Hiện mật khẩu',
    openCalendar: 'Mở lịch',
    chooseDate: 'Chọn ngày',
    previousMonth: 'Tháng trước',
    nextMonth: 'Tháng sau',
    removeFile: (name) => `Bỏ tệp ${name}`,
    credits: (n) => `${n} tín chỉ`,
    amount: (value, max) => `${value} trên ${max}`,
    target: (amount) => `Mốc ${amount}`,
  },
  en: {
    loading: 'Loading…',
    showPassword: 'Show password',
    openCalendar: 'Open calendar',
    chooseDate: 'Choose a date',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    removeFile: (name) => `Remove ${name}`,
    credits: (n) => (n === 1 ? '1 credit' : `${n} credits`),
    amount: (value, max) => `${value} of ${max}`,
    target: (amount) => `Target ${amount}`,
  },
};
