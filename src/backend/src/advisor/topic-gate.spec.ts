import { describe, expect, it } from 'vitest';
import { HANDBOOK_QUESTIONS, OFF_TOPIC_QUESTIONS, RECORD_QUESTIONS, REGULATION_QUESTIONS } from './retrieval/labelled-questions.js';
import { corpusIndex } from './retrieval/regulation-corpus.js';
import { TEST_CATALOGUE } from './testing/advisor-test-kit.js';
import { gate, hasRecordIntent } from './topic-gate.js';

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
});
