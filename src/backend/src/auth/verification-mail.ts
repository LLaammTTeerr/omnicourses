import type { Mail } from '../mail/mail.service.js';

export function verificationMail(link: string, hours: number): Pick<Mail, 'subject' | 'text'> {
  return {
    subject: 'Xác nhận email / Confirm your email - OmniCourse',
    text: [
      'Mở liên kết này rồi bấm nút để xác nhận email cho tài khoản OmniCourse:',
      link,
      `Liên kết dùng được một lần, trong ${hours} giờ. Nếu bạn không tạo tài khoản, hãy bỏ qua email này.`,
      '---',
      'Open this link and press the button to confirm the email of your OmniCourse account:',
      link,
      `The link works once, for ${hours} hours. If you did not create an account, ignore this email.`,
      '',
    ].join('\n\n'),
  };
}
