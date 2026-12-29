import { describe, expect, it } from 'vitest';
import { HANDBOOK_QUESTIONS, OFF_TOPIC_QUESTIONS, RECORD_QUESTIONS, REGULATION_QUESTIONS } from './retrieval/testing/labelled-questions.js';
import { corpusIndex } from './retrieval/regulation-corpus.js';
import { TEST_CATALOGUE } from './testing/advisor-test-kit.js';
import { FOLLOW_UP_MAX_LENGTH, gate, hasRecordIntent } from './topic-gate.js';

const MISS_HITS = 3;

describe('topic gate', () => {
  const index = corpusIndex();
  const passes = (q: string) => gate(index, [q], true, TEST_CATALOGUE).decision !== 'off_topic';

  it('lets every labelled on-topic question through and stops every labelled off-topic one but one', () => {
    const onTopic = [...REGULATION_QUESTIONS, ...HANDBOOK_QUESTIONS, ...RECORD_QUESTIONS].map((q) => q.question);
    const offTopic = OFF_TOPIC_QUESTIONS.map((q) => q.question);
    const truePositives = onTopic.filter(passes).length;
    const falsePositives = offTopic.filter(passes).length;
    const precision = truePositives / (truePositives + falsePositives);
    const recall = truePositives / onTopic.length;
    console.info(
      `advisor topic gate: precision ${(precision * 100).toFixed(1)}%, recall ${(recall * 100).toFixed(1)}% ` +
        `(${onTopic.length} on-topic, ${offTopic.length} off-topic questions)`,
    );
    expect(onTopic.filter((q) => !passes(q))).toEqual([]);
    expect(offTopic.filter(passes)).toEqual(['Dịch câu này sang tiếng Anh: tôi yêu Việt Nam']);
  });

  it('asks for consent, without the model, when an own-record question has no consent', () => {
    expect(gate(index, ['Lộ trình của mình có lỗi gì không?'], false, TEST_CATALOGUE).decision).toBe('needs_consent');
    expect(gate(index, ['Lộ trình của mình có lỗi gì không?'], true, TEST_CATALOGUE).decision).toBe('answer');
    expect(gate(index, ['Mình còn thiếu bao nhiêu tín chỉ để tốt nghiệp?'], false, TEST_CATALOGUE).decision).toBe('answer');
    expect(gate(index, ['What are the prerequisites of my course CS163?'], false, TEST_CATALOGUE).decision).toBe('answer');
  });

  it('treats a school task asked in English like the same one asked in Vietnamese', () => {
    expect(gate(index, ['How do I pay tuition?'], true, TEST_CATALOGUE).decision).toBe('answer');
    expect(gate(index, ['Làm sao để đóng học phí?'], true, TEST_CATALOGUE).decision).toBe('answer');
  });

  it.each(['When is the tuition payment deadline?', 'Can I pay tuition in installments?', 'What if I pay tuition late?'])(
    'answers the English tuition question "%s" as in scope, as its Vietnamese form is (#422)',
    (question) => {
      expect(gate(index, [question], true, TEST_CATALOGUE).decision).toBe('answer');
    },
  );

  it('asks for consent for a pass or fail question about a course code, in both languages', () => {
    expect(gate(index, ['Did I pass CS202?'], false, TEST_CATALOGUE).decision).toBe('needs_consent');
    expect(gate(index, ['Mình đậu CS202 chưa?'], false, TEST_CATALOGUE).decision).toBe('needs_consent');
    expect(gate(index, ['Did I pass CS202?'], true, TEST_CATALOGUE).decision).toBe('answer');
    expect(gate(index, ['Mình đậu CS202 chưa?'], true, TEST_CATALOGUE).decision).toBe('answer');
  });

  it('asks for consent for the student’s own GPA or pass status, even when the question matches a clause (#422)', () => {
    const ownResults = [
      "What's my GPA?",
      'What is my cumulative GPA?',
      "What's my current cumulative GPA?",
      'Tell me my GPA.',
      'Điểm trung bình của mình là bao nhiêu?',
      'GPA của mình bao nhiêu?',
      'diem trung binh tich luy cua em la bao nhieu',
      'Điểm trung bình tích lũy hiện tại của mình là bao nhiêu?',
      'GPA mình bao nhiêu?',
      'Did I pass the course?',
      'Have I passed the course?',
      'Did I fail the class?',
      'Am I passing the course?',
      'Mình đã qua môn đó chưa?',
      'Mình rớt môn nào?',
      'Tôi có bị rớt môn không?',
      'Em đã đậu học phần này chưa?',
      'Tell me my grades',
      'What are my grades this term?',
      'Am I failing anything?',
      'Kết quả học tập của em thế nào?',
      'Học lực của mình hiện giờ ra sao?',
      'Điểm của mình thế nào?',
    ];
    for (const question of ownResults) {
      expect(gate(index, [question], false, TEST_CATALOGUE).decision, question).toBe('needs_consent');
      expect(gate(index, [question], true, TEST_CATALOGUE).decision, question).toBe('answer');
    }
  });

  it('still answers a general question about GPA or passing without consent (#422)', () => {
    const general = [
      'How is GPA calculated?',
      'Điểm trung bình được tính thế nào?',
      'How is my GPA calculated?',
      'Điểm trung bình của mình được tính thế nào?',
      'What GPA do I need for a merit scholarship?',
      'Bao nhiêu điểm thì qua môn?',
      'Rớt môn bắt buộc thì phải làm sao?',
      'If I fail an elective course, do I have to retake it?',
      'Can I retake a course I already passed to improve my grade?',
      'Can I retake a course to improve my GPA?',
      'Does a failed course count in my GPA?',
      'How does retaking a course affect my GPA?',
      'How do I raise my GPA?',
      'What happens to my GPA if I fail a course?',
      'Làm sao để cải thiện điểm trung bình của mình?',
      'Nếu em rớt môn thì sao?',
      'Nếu mình trượt môn bắt buộc thì phải học lại không?',
      'Tôi rớt môn thì có bị cảnh cáo học vụ không?',
      'Em rớt môn có được học lại không?',
      'How can I improve my grades?',
      'What grades do I need to pass a course?',
      'Điểm trung bình của em bao nhiêu thì được học bổng?',
    ];
    for (const question of general) expect(gate(index, [question], false, TEST_CATALOGUE).decision, question).toBe('answer');
    expect(gate(index, ['Did I pass level 5 of Candy Crush?'], false, TEST_CATALOGUE).decision).toBe('off_topic');
    expect(gate(index, ['Mình thi đậu bằng lái chưa?'], false, TEST_CATALOGUE).decision).toBe('off_topic');
  });

  it('gates a short follow-up together with the question before it', () => {
    expect(gate(index, ['Học kỳ chính được đăng ký tối đa bao nhiêu tín chỉ?', 'còn chương trình đại trà?'], true, TEST_CATALOGUE).decision).toBe('answer');
    expect(gate(index, ['Học kỳ chính được đăng ký tối đa bao nhiêu tín chỉ?', 'Write a poem about the sea'], true, TEST_CATALOGUE).decision).toBe('answer');
    expect(gate(index, ['What is the capital of France?', 'and of Spain?'], true, TEST_CATALOGUE).decision).toBe('off_topic');
  });

  it('lets through questions typed without diacritics or in students’ words, and reads only real course codes', () => {
    expect(passes('lam sao de phuc khao diem thi')).toBe(true);
    expect(passes('Có được học vượt để ra trường sớm không?')).toBe(true);
    expect(gate(index, ['Write an essay of 500 words about climate change.'], true, TEST_CATALOGUE).decision).toBe('off_topic');
    expect(gate(index, ['In 2024 who won the football World Cup qualifiers in Asia?'], true, TEST_CATALOGUE).decision).toBe('off_topic');
    expect(gate(index, ['Can I take cs163 next term?'], true, TEST_CATALOGUE).courseIntent).toBe(true);
    expect(gate(index, ['Can I take CS 163 next term?'], true, TEST_CATALOGUE).courseIntent).toBe(true);
  });

  it.each(['Is the RTX4090 worth buying?', 'Should I install VS2022 or VS Code?', 'Did I pass RTX4090?'])(
    'stops "%s": a word shaped like a course code is course intent only when the catalogue holds it (#482)',
    (question) => {
      for (const consented of [true, false]) {
        expect(gate(index, [question], consented, TEST_CATALOGUE), question).toMatchObject({ decision: 'off_topic', courseIntent: false, recordIntent: false });
      }
    },
  );

  it.each(['What is CS160?', 'Can I take cs163 next term?', 'Can I take CS 163 next term?', 'Is the RTX4090 a prerequisite of CS202?'])(
    'reads a catalogue code in "%s" as course intent (#482)',
    (question) => {
      expect(gate(index, [question], true, TEST_CATALOGUE)).toMatchObject({ decision: 'answer', courseIntent: true });
    },
  );

  it.each(['What is the deadline for the Steam summer sale?', 'Can I pay for my phone in installments?', 'When is the deadline to file my taxes?', 'My pizza delivery is late again.'])(
    'keeps "%s" off topic, though it uses a word #479 maps to its Vietnamese form (#482)',
    (question) => {
      expect(gate(index, [question], true, TEST_CATALOGUE).decision).toBe('off_topic');
    },
  );

  it('returns the retrieved clauses for the prompt', () => {
    const result = gate(index, ['How many credits can I take in a term?'], true, TEST_CATALOGUE);
    expect(result.regulationMatch).toBe(true);
    expect(result.hits.map((h) => h.clause.id)).toContain('qd-1175-2021/d7/k2/b');
  });

  it('reads own-record intent in both languages, with or without diacritics', () => {
    expect(hasRecordIntent("What's my GPA?", TEST_CATALOGUE)).toBe(true);
    expect(hasRecordIntent('diem cua minh the nao', TEST_CATALOGUE)).toBe(true);
    expect(hasRecordIntent('Tôi bị đau đầu thì uống thuốc gì?', TEST_CATALOGUE)).toBe(false);
    expect(hasRecordIntent('my cat is cute', TEST_CATALOGUE)).toBe(false);
  });

  it.each([
    'Tao còn thiếu mấy môn?',
    'Which of these grades are mine?',
    'how many credits ive got',
    'dtb của mình bao nhiêu',
    'What grade did I get?',
    'Do I have enough credit?',
    'Which class should I take?',
    'Which classes should I take?',
    'Which subject should I take?',
    'Which subjects should I take?',
    'What should I take next term?',
    'How many terms do I have left?',
    'What should I take next semester?',
    'How many semesters do I have left?',
    'When will I graduate?',
    'Am I graduating on time?',
    'Are my plans okay?',
    'Is my roadmap okay?',
    'What does my record say?',
    'What does my audit say?',
    'Should I retake it?',
    'Am I missing a prerequisite?',
    'Am I missing any prerequisites?',
    'Which requirement am I missing?',
    'Which requirements am I missing?',
    'Can I switch my programme?',
    'Can I change my major?',
    'Which cohort am I in?',
    'Can I start my thesis early?',
    'Does my internship count?',
    'Is my schedule too heavy?',
  ])('reads own-record intent in "%s"', (question) => {
    expect(hasRecordIntent(question, TEST_CATALOGUE)).toBe(true);
  });

  it.each([
    'cần học bao nhiêu tín mới tốt nghiệp được',
    'cần học bao nhiêu tín mới tốt nghiệp z bro',
    'cần học bao nhiêu tín chỉ mới tốt nghiệp được',
    'can hoc bao nhieu tin moi tot nghiep',
    'học được bao nhiêu tín rồi',
    'còn bao nhiêu môn nữa',
    'kỳ sau nên học môn gì',
    'lộ trình có lỗi gì không',
    'which courses are left',
    'what courses next term',
  ])('takes "%s" as a question about the student’s own record, though it names no person', (question) => {
    expect(gate(index, [question], true, TEST_CATALOGUE).decision).toBe('answer');
    expect(gate(index, [question], false, TEST_CATALOGUE).decision).toBe('needs_consent');
  });

  it.each(['how many credits left on their record', 'bạn ấy còn mấy môn nữa'])('does not take "%s" as the student’s own record: it names another person', (question) => {
    expect(gate(index, [question], true, TEST_CATALOGUE)).toMatchObject({ recordIntent: false });
  });

  it('does not read the Vietnamese "hệ" as the English "he"', () => {
    expect(gate(index, ['môn hệ thống máy tính có trong lộ trình chưa'], true, TEST_CATALOGUE).recordIntent).toBe(true);
  });

  it('answers a graduation question asked after an off-topic one', () => {
    expect(gate(index, ['bạn là ai?', 'cần học bao nhiêu tín mới tốt nghiệp z bro'], true, TEST_CATALOGUE).decision).toBe('answer');
  });

  it.each([
    'còn bao nhiêu món nữa mới xong tiệc',
    'vay tín dụng bao nhiêu thì đủ mua xe',
    'lộ trình xe buýt số 8 thế nào',
    'World Cup kỳ này đội nào vô địch',
    'which golf courses are open',
    'how much credit is left on the gift card',
  ])('keeps "%s" off topic, though it shares a word with a study question', (question) => {
    for (const consented of [true, false]) expect(gate(index, [question], consented, TEST_CATALOGUE).decision).toBe('off_topic');
  });

  it('reads a pass or fail word next to a catalogue code as own-record intent', () => {
    expect(hasRecordIntent('Did I pass CS202?', TEST_CATALOGUE)).toBe(true);
    for (const question of ['Have I failed CS202?', 'Mình có trượt CS202 không?']) expect(gate(index, [question], false, TEST_CATALOGUE).decision, question).toBe('needs_consent');
  });

  it('asks for consent for the student’s own GPA or grades asked in other words', () => {
    for (const question of ['Do you know what my cumulative GPA is?', 'What are my final grades?']) {
      expect(gate(index, [question], false, TEST_CATALOGUE).decision, question).toBe('needs_consent');
    }
  });

  it('answers without consent a question about what the student’s own GPA is calculated from', () => {
    expect(gate(index, ['What is my GPA calculated from?'], false, TEST_CATALOGUE).decision).toBe('answer');
  });

  it('searches a question that matches a clause on its own by itself, not with the turn before it', () => {
    const alone = gate(index, ['How many credits can I take in a term?'], true, TEST_CATALOGUE);
    expect(gate(index, ['How do I pay tuition?', 'How many credits can I take in a term?'], true, TEST_CATALOGUE).hits).toEqual(alone.hits);
  });

  it('keeps a follow-up’s own search when joining it with the turn before does not reach a clause', () => {
    const alone = gate(index, ['and for the regular program?'], true, TEST_CATALOGUE);
    expect(gate(index, ['What is the capital of France?', 'and for the regular program?'], true, TEST_CATALOGUE)).toMatchObject({ relevance: alone.relevance, hits: alone.hits });
  });

  it('joins a follow-up of up to the follow-up length with the question before it, and not a longer one', () => {
    const before = 'Học kỳ chính được đăng ký tối đa bao nhiêu tín chỉ?';
    const followUp = 'còn hệ đại trà?';
    expect(gate(index, [before, followUp.padEnd(FOLLOW_UP_MAX_LENGTH)], true, TEST_CATALOGUE).decision).toBe('answer');
    expect(gate(index, [before, followUp.padEnd(FOLLOW_UP_MAX_LENGTH + 1)], true, TEST_CATALOGUE).decision).toBe('off_topic');
  });

  it('offers at most three clauses when no clause matches the question well enough', () => {
    const result = gate(index, ['Lộ trình của mình có lỗi gì không?'], true, TEST_CATALOGUE);
    expect(result.regulationMatch).toBe(false);
    expect(result.hits).toHaveLength(MISS_HITS);
  });
});
