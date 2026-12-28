import type { Lang } from '../locale.js';
import type { AdvisorCitation } from './api.js';

interface AdvisorMessages {
  title: string;
  consentTitle: string;
  consentReason: string;
  sentTitle: string;
  sent: string[];
  neverTitle: string;
  never: string[];
  consentTerms: string[];
  shareRecord: string;
  notNow: string;
  consentLoadFailed: string;
  consentSaveFailed: string;
  usingRecord: string;
  stopSharing: string;
  generalMode: string;
  conversations: string;
  conversationNumber: (number: number) => string;
  conversationLimit: string;
  newConversation: string;
  newShort: string;
  history: string;
  scopeWithRecord: string;
  scopeInGeneral: string;
  examplesWithRecord: string[];
  examplesInGeneral: string[];
  questionLabel: string;
  placeholder: string;
  send: string;
  stop: string;
  caution: string;
  count: (used: number, max: number) => string;
  tooLong: string;
  youAsked: string;
  checking: string;
  engineLabel: string;
  passageLabel: (document: string | undefined) => string;
  guideLabel: string;
  explanationLabel: string;
  planFallback: (n: number) => string;
  citation: (c: AdvisorCitation) => string;
  partial: string;
  closestRule: string;
  noCheckedAnswer: string;
  stopped: string;
  stoppedNote: string;
  unavailableTitle: string;
  unavailableText: string;
  dailyLimitTitle: string;
  dailyLimitText: string;
  rateLimitedTitle: string;
  rateLimitedText: (seconds: number) => string;
  failedTitle: string;
  failedText: string;
  askAgain: string;
  openGuides: string;
  openExplorer: string;
  openCourse: (code: string) => string;
  answerChecked: string;
  recordTag: string;
  rulesTag: string;
  quotedClause: string;
  closeClause: string;
}

const ARTICLE = /^Điều (\d+)(?:, khoản (\w+))?(?:, điểm ([\wđ]+))?$/;
export function englishClause(label: string): string | null {
  const parts = ARTICLE.exec(label)?.slice(1).filter(Boolean);
  return parts ? `Article ${parts.join('.')}` : null;
}

const pages = (word: string, plural: string, list: number[]) => (list.length ? `, ${list.length === 1 ? word : plural} ${list.join(', ')}` : '');

export const ADVISOR_MESSAGES: Record<Lang, AdvisorMessages> = {
  vi: {
    title: 'Trợ lý học vụ',
    consentTitle: 'Trước khi hỏi: trợ lý được xem gì?',
    consentReason: 'Để hỏi về điểm, tín chỉ và lộ trình của riêng bạn.',
    sentTitle: 'Được gửi cho nhà cung cấp AI',
    sent: ['Những gì bạn gõ', 'Chương trình và khóa', 'Mã môn, tín chỉ, kết quả, điểm và học kỳ', 'Kết quả xét tốt nghiệp, lộ trình và các vấn đề trong lộ trình'],
    neverTitle: 'Không bao giờ gửi từ tài khoản của bạn',
    never: ['Tên và email', 'Mã số sinh viên', 'Mật khẩu'],
    consentTerms: ['Nhà cung cấp không dùng dữ liệu này để huấn luyện, và nội dung cuộc trò chuyện không được ghi log.', 'Bạn ngừng chia sẻ ngay trên trang này bất cứ lúc nào.'],
    shareRecord: 'Chia sẻ hồ sơ',
    notNow: 'Hỏi mà không chia sẻ',
    consentLoadFailed: 'Không tải được lựa chọn chia sẻ hồ sơ của bạn.',
    consentSaveFailed: 'Chưa lưu được lựa chọn của bạn. Thử lại.',
    usingRecord: 'Đang dùng hồ sơ của bạn, không kèm tên',
    stopSharing: 'Ngừng chia sẻ hồ sơ',
    generalMode: 'Không xem hồ sơ của bạn',
    conversations: 'Các cuộc trò chuyện',
    conversationNumber: (number) => `Cuộc trò chuyện ${number}`,
    conversationLimit: 'Mở cuộc trò chuyện mới sẽ xóa cuộc cũ nhất.',
    newConversation: 'Cuộc trò chuyện mới',
    newShort: 'Mới',
    history: 'Câu đã hỏi',
    scopeWithRecord: 'Hỏi về quy chế, môn học hoặc hồ sơ của bạn',
    scopeInGeneral: 'Hỏi về quy chế và môn học',
    examplesWithRecord: [
      'Mình còn thiếu những môn nào để tốt nghiệp?',
      'Học kỳ sau mình được đăng ký tối đa bao nhiêu tín chỉ?',
      'Lộ trình của mình có lỗi gì không?',
      'Rớt một môn bắt buộc thì phải làm gì?',
    ],
    examplesInGeneral: [
      'Rớt một môn bắt buộc thì phải làm gì?',
      'Một học kỳ được đăng ký tối đa bao nhiêu tín chỉ?',
      'Khi nào bị cảnh báo học vụ?',
      'Điểm trung bình tích lũy tính thế nào?',
    ],
    questionLabel: 'Câu hỏi của bạn',
    placeholder: 'Nhập câu hỏi',
    send: 'Gửi',
    stop: 'Dừng',
    caution: 'Có thể sai, nên theo điều khoản được trích. Đừng nhập tên hay mã số sinh viên.',
    count: (used, max) => `${used}/${max} ký tự`,
    tooLong: 'Câu hỏi dài quá. Rút ngắn lại rồi gửi.',
    youAsked: 'Bạn hỏi',
    checking: 'Đang kiểm tra câu trả lời',
    engineLabel: 'OmniCourse đã kiểm tra',
    passageLabel: (document) => (document ? `Trích nguyên văn ${document}` : 'Trích nguyên văn'),
    guideLabel: 'Hướng dẫn',
    explanationLabel: 'AI giải thích',
    planFallback: (n) => `Lộ trình ${n}`,
    citation: (c) => `${c.label}${pages('trang', 'trang', c.pages)}`,
    partial: 'Chưa có câu trả lời đầy đủ. Bên dưới là phần đã kiểm tra được.',
    closestRule: 'Chưa có câu trả lời đầy đủ. Đây là quy định gần nhất tìm được.',
    noCheckedAnswer: 'Chưa có câu trả lời nào kiểm tra được.',
    stopped: 'Đã dừng',
    stoppedNote: 'Câu này vẫn có thể bị tính vào lượt hỏi hôm nay.',
    unavailableTitle: 'Trợ lý đang không dùng được',
    unavailableText: 'Hỏi lại sau ít phút, hoặc tự tra cứu.',
    dailyLimitTitle: 'Hết lượt hỏi hôm nay',
    dailyLimitText: 'Bạn hỏi lại được trong vòng 24 giờ tới. Trong lúc chờ, bạn có thể tự tra cứu.',
    rateLimitedTitle: 'Quá nhiều câu hỏi cùng lúc',
    rateLimitedText: (seconds) => `Đợi ${seconds} giây rồi hỏi lại.`,
    failedTitle: 'Chưa trả lời được câu này',
    failedText: 'Hỏi lại, hoặc tự tra cứu.',
    askAgain: 'Hỏi lại',
    openGuides: 'Xem hướng dẫn',
    openExplorer: 'Xem chương trình đào tạo',
    openCourse: (code) => `Xem môn ${code}`,
    answerChecked: 'Đã kiểm tra xong',
    recordTag: 'Hồ sơ của bạn',
    rulesTag: 'Quy chế',
    quotedClause: 'Điều khoản được trích',
    closeClause: 'Đóng điều khoản',
  },
  en: {
    title: 'Advisor chat',
    consentTitle: 'Before you ask: what the advisor chat sees',
    consentReason: 'So you can ask about your own grades, credits and plans.',
    sentTitle: 'Sent to the AI provider',
    sent: ['What you type', 'Your program and cohort', 'Your course codes, credits, results, grades and terms', 'Your degree audit, your plans and the problems in them'],
    neverTitle: 'Never sent from your account',
    never: ['Your name and email', 'Your student ID', 'Passwords'],
    consentTerms: ['The provider does not train on it, and what you write is not logged.', 'You can stop sharing on this page at any time.'],
    shareRecord: 'Share my record',
    notNow: 'Ask without sharing',
    consentLoadFailed: 'Your record-sharing choice could not be loaded.',
    consentSaveFailed: 'Your choice was not saved. Try again.',
    usingRecord: 'Using your record, without your name',
    stopSharing: 'Stop sharing my record',
    generalMode: 'Your record is not used',
    conversations: 'Conversations',
    conversationNumber: (number) => `Conversation ${number}`,
    conversationLimit: 'A new conversation removes the oldest one.',
    newConversation: 'New conversation',
    newShort: 'New',
    history: 'History',
    scopeWithRecord: 'Ask about the regulations, courses or your own record',
    scopeInGeneral: 'Ask about the regulations and courses',
    examplesWithRecord: [
      'Which courses do I still need to graduate?',
      'How many credits can I register for next term?',
      'Does my plan have any problems?',
      'What happens if I fail a required course?',
    ],
    examplesInGeneral: [
      'What happens if I fail a required course?',
      'What is the maximum number of credits in a term?',
      'When does a student get an academic warning?',
      'How is the cumulative GPA calculated?',
    ],
    questionLabel: 'Your question',
    placeholder: 'Type a question',
    send: 'Send',
    stop: 'Stop',
    caution: 'Can be wrong, so go by the quoted regulation. Leave out names and student IDs.',
    count: (used, max) => `${used}/${max} characters`,
    tooLong: 'The question is too long. Shorten it, then send.',
    youAsked: 'You asked',
    checking: 'Checking the answer',
    engineLabel: 'Checked by OmniCourse',
    passageLabel: (document) => (document ? `Quoted from ${document}, in Vietnamese` : 'Quoted from the school’s documents, in Vietnamese'),
    guideLabel: 'Guides',
    explanationLabel: 'AI explanation',
    planFallback: (n) => `Plan ${n}`,
    citation: (c) => `${englishClause(c.label) ?? c.label}${pages('page', 'pages', c.pages)}`,
    partial: 'No full answer. Below is the part that could be checked.',
    closestRule: 'No full answer. This is the closest rule found.',
    noCheckedAnswer: 'No answer could be checked.',
    stopped: 'Stopped',
    stoppedNote: 'This question may still count toward today’s limit.',
    unavailableTitle: 'Advisor chat is not working right now',
    unavailableText: 'Ask again in a few minutes, or look it up yourself.',
    dailyLimitTitle: 'No questions left today',
    dailyLimitText: 'You can ask again within 24 hours. Until then, you can look it up yourself.',
    rateLimitedTitle: 'Too many questions at once',
    rateLimitedText: (seconds) => `Wait ${seconds} ${seconds === 1 ? 'second' : 'seconds'}, then ask again.`,
    failedTitle: 'This question was not answered',
    failedText: 'Ask again, or look it up yourself.',
    askAgain: 'Ask again',
    openGuides: 'Open guides',
    openExplorer: 'Open curriculum',
    openCourse: (code) => `Open ${code}`,
    answerChecked: 'Answer checked',
    recordTag: 'Your record',
    rulesTag: 'Regulations',
    quotedClause: 'Quoted clause',
    closeClause: 'Close the clause',
  },
};
