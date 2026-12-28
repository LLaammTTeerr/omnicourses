import type { Lang } from '../locale.js';
import type { AdvisorCitation } from './api.js';

interface AdvisorMessages {
  title: string;
  lead: string;
  consentTitle: string;
  sentTitle: string;
  sent: string[];
  neverTitle: string;
  never: string[];
  consentTerms: string;
  agree: string;
  notNow: string;
  consentLoadFailed: string;
  consentSaveFailed: string;
  retry: string;
  usingRecord: string;
  stopSharing: string;
  generalMode: string;
  generalModeText: string;
  shareRecord: string;
  conversations: string;
  conversationNumber: (number: number) => string;
  conversationLimit: string;
  newConversation: string;
  emptyTitle: string;
  emptyText: string;
  examplesTitle: string;
  examples: string[];
  questionLabel: string;
  placeholder: string;
  send: string;
  stop: string;
  caution: string;
  keys: string;
  count: (used: number, max: number) => string;
  tooLong: string;
  youAsked: string;
  checking: string;
  checkingNote: string;
  engineLabel: string;
  passageLabel: string;
  guideLabel: string;
  explanationLabel: string;
  planFallback: (n: number) => string;
  citation: (c: AdvisorCitation) => string;
  partial: string;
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
}

const pages = (word: string, plural: string, list: number[]) => (list.length ? `, ${list.length === 1 ? word : plural} ${list.join(', ')}` : '');

export const ADVISOR_MESSAGES: Record<Lang, AdvisorMessages> = {
  vi: {
    title: 'Trợ lý học vụ',
    lead: 'Hỏi về quy chế, chương trình đào tạo hoặc hồ sơ của bạn. Mỗi câu trả lời cho biết từng ý lấy từ đâu.',
    consentTitle: 'Trước khi hỏi: trợ lý được xem gì?',
    sentTitle: 'Được gửi cho nhà cung cấp AI',
    sent: ['Những gì bạn gõ', 'Chương trình và khóa', 'Mã môn, tín chỉ, kết quả, điểm và học kỳ', 'Kết quả xét tốt nghiệp, lộ trình và các vấn đề trong lộ trình'],
    neverTitle: 'Không bao giờ gửi từ tài khoản của bạn',
    never: ['Tên và email', 'Mã số sinh viên', 'Mật khẩu'],
    consentTerms: 'Nhà cung cấp không dùng dữ liệu này để huấn luyện, và nội dung cuộc trò chuyện không được ghi log. Bạn ngừng chia sẻ ngay trên trang này bất cứ lúc nào.',
    agree: 'Tôi đồng ý',
    notNow: 'Để sau, chỉ hỏi về quy chế',
    consentLoadFailed: 'Không tải được lựa chọn chia sẻ hồ sơ của bạn.',
    consentSaveFailed: 'Chưa lưu được lựa chọn của bạn. Thử lại.',
    retry: 'Thử lại',
    usingRecord: 'Đang dùng hồ sơ ẩn danh của bạn',
    stopSharing: 'Ngừng chia sẻ hồ sơ',
    generalMode: 'Chế độ chung: chỉ trả lời về quy chế',
    generalModeText: 'Trợ lý không xem hồ sơ của bạn, nên không kiểm tra được điểm, tín chỉ hay lộ trình của riêng bạn. Đồng ý chia sẻ hồ sơ để hỏi về những việc đó.',
    shareRecord: 'Đồng ý chia sẻ hồ sơ',
    conversations: 'Cuộc trò chuyện',
    conversationNumber: (number) => `Cuộc trò chuyện ${number}`,
    conversationLimit: 'Mở cuộc trò chuyện mới sẽ xóa cuộc trò chuyện cũ nhất.',
    newConversation: 'Cuộc trò chuyện mới',
    emptyTitle: 'Hỏi về việc học của bạn',
    emptyText: 'Câu trả lời lấy từ chương trình đào tạo và quy chế, kèm điều khoản trích nguyên văn. Việc liên quan đến hồ sơ của bạn do rule engine của OmniCourse kiểm tra.',
    examplesTitle: 'Ví dụ',
    examples: ['Học kỳ sau mình được đăng ký tối đa bao nhiêu tín chỉ?', 'Rớt một môn bắt buộc thì phải làm gì?', 'Lộ trình của mình có lỗi gì không?'],
    questionLabel: 'Câu hỏi của bạn',
    placeholder: 'Hỏi về quy chế, chương trình đào tạo hoặc lộ trình của bạn',
    send: 'Gửi',
    stop: 'Dừng',
    caution: 'Câu trả lời có thể sai: điều khoản được trích mới là căn cứ. Đừng nhập tên hay mã số sinh viên.',
    keys: 'Enter để gửi, Shift+Enter để xuống dòng.',
    count: (used, max) => `${used}/${max} ký tự`,
    tooLong: 'Câu hỏi dài quá.',
    youAsked: 'Bạn hỏi',
    checking: 'Đang kiểm tra câu trả lời…',
    checkingNote: 'Chưa hiện chữ nào cho đến khi mọi phần đã được kiểm tra.',
    engineLabel: 'OmniCourse đã kiểm tra',
    passageLabel: 'Trích nguyên văn văn bản của trường',
    guideLabel: 'Hướng dẫn trên OmniCourse',
    explanationLabel: 'Giải thích của AI',
    planFallback: (n) => `Kế hoạch ${n}`,
    citation: (c) => `${c.document}, ${c.label}${pages('trang', 'trang', c.pages)}`,
    partial: 'Một phần câu trả lời không qua được kiểm tra nên không hiển thị.',
    stopped: 'Đã dừng',
    stoppedNote: 'Bạn đã dừng câu trả lời này. Lượt hỏi có thể vẫn được tính vào giới hạn hôm nay.',
    unavailableTitle: 'Trợ lý tạm thời không dùng được',
    unavailableText: 'Câu hỏi vẫn ở trong ô để bạn gửi lại sau. Trong lúc chờ, hướng dẫn thủ tục và chương trình đào tạo vẫn dùng bình thường.',
    dailyLimitTitle: 'Bạn đã dùng hết lượt hỏi AI hôm nay',
    dailyLimitText: 'Trợ lý dùng lại được trong vòng 24 giờ, khi các lượt cũ hết hạn dần. Câu hỏi vẫn ở trong ô. Trong lúc chờ, hướng dẫn thủ tục và chương trình đào tạo vẫn dùng bình thường.',
    rateLimitedTitle: 'Quá nhiều câu hỏi trong thời gian ngắn',
    rateLimitedText: (seconds) => `Đợi ${seconds} giây rồi gửi lại. Câu hỏi vẫn ở trong ô.`,
    failedTitle: 'Không hoàn tất được câu trả lời',
    failedText: 'Câu hỏi đã được đặt lại vào ô.',
    askAgain: 'Hỏi lại',
    openGuides: 'Xem hướng dẫn thủ tục',
    openExplorer: 'Xem chương trình đào tạo',
  },
  en: {
    title: 'Advisor chat',
    lead: 'Ask about the regulations, your curriculum or your own record. Each answer shows where every part of it comes from.',
    consentTitle: 'Before you ask: what the advisor chat sees',
    sentTitle: 'Sent to the AI provider',
    sent: ['What you type', 'Your program and cohort', 'Your course codes, credits, results, grades and terms', 'Your degree audit, your plans and the problems in them'],
    neverTitle: 'Never sent from your account',
    never: ['Your name and email', 'Your student ID', 'Passwords'],
    consentTerms: 'The provider does not train on it, and what you write is not logged. You can stop sharing on this page at any time.',
    agree: 'I agree',
    notNow: 'Not now, regulations only',
    consentLoadFailed: 'Your record-sharing choice could not be loaded.',
    consentSaveFailed: 'Your choice was not saved. Try again.',
    retry: 'Try again',
    usingRecord: 'Answers use your pseudonymous record',
    stopSharing: 'Stop sharing my record',
    generalMode: 'General mode: answers about the regulations only',
    generalModeText: 'Advisor chat does not see your record, so it cannot check anything about your own grades, credits or plan. Share your record to ask about them.',
    shareRecord: 'Share my record',
    conversations: 'Conversations',
    conversationNumber: (number) => `Conversation ${number}`,
    conversationLimit: 'Starting a new conversation removes the oldest one.',
    newConversation: 'New conversation',
    emptyTitle: 'Ask about your studies',
    emptyText: 'Answers come from the curriculum and the regulations, with the clause quoted word for word. Anything about your own record is checked by OmniCourse’s rule engine.',
    examplesTitle: 'For example',
    examples: ['How many credits can I register for next term?', 'What happens if I fail a required course?', 'Does my plan have any problems?'],
    questionLabel: 'Your question',
    placeholder: 'Ask about the regulations, your curriculum or your plan',
    send: 'Send',
    stop: 'Stop',
    caution: 'Answers can be wrong: the quoted clause is the authority. Leave out names and student IDs.',
    keys: 'Enter sends, Shift+Enter starts a new line.',
    count: (used, max) => `${used}/${max} characters`,
    tooLong: 'The question is too long.',
    youAsked: 'You asked',
    checking: 'Checking the answer…',
    checkingNote: 'Nothing is shown until every part has been checked.',
    engineLabel: 'Checked by OmniCourse',
    passageLabel: 'Quoted from the school’s documents',
    guideLabel: 'OmniCourse guides',
    explanationLabel: 'AI explanation',
    planFallback: (n) => `Plan ${n}`,
    citation: (c) => `${c.document}, ${c.label}${pages('page', 'pages', c.pages)}`,
    partial: 'Part of the answer did not pass the checks, so it is left out.',
    stopped: 'Stopped',
    stoppedNote: 'You stopped this answer. It may still count toward today’s AI questions.',
    unavailableTitle: 'Advisor chat is unavailable right now',
    unavailableText: 'Your question is still in the box, so you can send it later. Meanwhile, the guides and the curriculum explorer work as usual.',
    dailyLimitTitle: 'You have used today’s AI questions',
    dailyLimitText: 'Advisor chat works again within 24 hours, as earlier questions leave the count. Your question is still in the box. Meanwhile, the guides and the curriculum explorer work as usual.',
    rateLimitedTitle: 'Too many questions in a short time',
    rateLimitedText: (seconds) => `Wait ${seconds} ${seconds === 1 ? 'second' : 'seconds'}, then send it again. Your question is still in the box.`,
    failedTitle: 'The answer could not be completed',
    failedText: 'Your question is back in the box.',
    askAgain: 'Ask again',
    openGuides: 'Open the guides',
    openExplorer: 'Open the curriculum explorer',
  },
};
