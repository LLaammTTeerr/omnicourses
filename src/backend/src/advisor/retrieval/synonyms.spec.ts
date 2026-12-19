import { describe, expect, it } from 'vitest';
import { expandSynonyms } from './synonyms.js';
import { tokens } from './text.js';

const WORDING: [wording: string, phrases: string[]][] = [
  ['sinh viên', ['student', 'students']],
  ['được tính bao gồm', ['count toward', 'count towards', 'counts toward', 'counts towards', 'counted toward', 'counted towards', 'count in', 'counts in', 'counted in', 'count for']],
  ['tổng số', ['total']],
  ['tín chỉ', ['credit', 'credits', 'credit hours', 'tc', 'tchi']],
  ['khối lượng tín chỉ', ['course load', 'study load', 'workload', 'load']],
  ['tối đa', ['maximum', 'max', 'at most', 'upper limit', 'cap', 'limit', 'how many']],
  ['tối thiểu', ['minimum', 'min', 'at least', 'lower limit', 'fewest']],
  ['đăng ký học phần', ['register', 'registered', 'registering', 'registration', 'enrol', 'enroll', 'enrollment', 'enrolment', 'sign up', 'dkhp', 'take']],
  ['học kỳ', ['term', 'terms', 'semester', 'semesters', 'hk']],
  ['học kỳ hè', ['summer', 'summer term', 'ky he', 'hoc ky he']],
  ['học kỳ chính', ['main term', 'regular term', 'regular semester']],
  ['học cùng lúc hai chương trình ngành thứ hai', ['double major', 'two programs', 'two programmes', 'second degree', 'second major', 'song nganh', 'hai nganh', 'bang kep']],
  ['chương trình tiên tiến', ['advanced program', 'apcs', 'tien tien']],
  ['chất lượng cao', ['high quality', 'clc']],
  ['học phần', ['course', 'courses', 'subject', 'subjects', 'mon', 'mon hoc', 'class', 'module']],
  ['học phần tự chọn', ['elective', 'electives', 'optional course']],
  ['học phần bắt buộc', ['compulsory', 'mandatory', 'required course', 'core course']],
  ['học phần tiên quyết', ['prerequisite', 'prerequisites', 'prereq', 'prereqs', 'mon tien quyet']],
  ['đề cương chi tiết học phần', ['syllabus', 'course outline']],
  ['tiết học', ['period', 'class period', 'lesson']],
  ['thời khoá biểu phân bố giờ học', ['timetable', 'schedule', 'class times', 'lich hoc']],
  ['trực tuyến', ['online', 'online class', 'online classes', 'hoc online']],
  ['điểm học phần', ['grade', 'grades', 'score', 'scores', 'mark', 'marks']],
  ['điểm trung bình tích lũy', ['gpa', 'grade point average', 'cumulative gpa', 'cgpa', 'average grade', 'average', 'dtb', 'diem tb']],
  ['học phần đạt', ['pass', 'passed', 'passing', 'qua mon']],
  ['không đạt học lại', ['fail', 'failed', 'failing', 'rot', 'rot mon', 'truot', 'truot mon', 'tach mon']],
  ['học lại', ['retake', 'retaking', 'repeat a course', 'repeat', 'take again', 'hoc lai']],
  ['học cải thiện điểm', ['improve', 'improve my grade', 'grade improvement', 'raise my grade', 'hoc cai thien']],
  ['thi kết thúc học phần', ['exam', 'exams', 'final exam', 'final', 'test']],
  ['hoãn thi điểm I', ['postpone', 'defer', 'missed exam', 'miss the exam', 'miss an exam', 'miss the final exam', 'miss']],
  ['ốm đau tai nạn', ['sick', 'ill', 'illness', 'injured', 'accident', 'bi om', 'om']],
  ['vắng mặt', ['absent', 'absence', 'skip the exam']],
  ['điểm quá trình tỉ trọng', ['weight', 'weighting', 'coursework', 'midterm', 'diem qua trinh']],
  ['xếp loại hạng tốt nghiệp', ['ranking', 'rank', 'classification', 'honors', 'honours', 'distinction', 'xep loai', 'loai gioi', 'loai kha']],
  ['trình độ năm học', ['year level', 'year standing', 'class standing', 'sophomore', 'junior', 'senior', 'freshman', 'nam may']],
  ['tốt nghiệp xét tốt nghiệp', ['graduate', 'graduation', 'graduating', 'ra truong', 'xet tot nghiep']],
  ['điều kiện', ['requirements', 'requirement', 'conditions', 'condition', 'eligible', 'eligibility', 'qualify']],
  ['bằng tốt nghiệp', ['degree', 'diploma', 'certificate']],
  ['khóa luận tốt nghiệp đồ án tốt nghiệp', ['thesis', 'capstone', 'final project', 'graduation project', 'kltn']],
  ['thực tập tốt nghiệp', ['internship', 'thuc tap']],
  ['cảnh báo học tập', ['warning', 'warnings', 'warned', 'academic warning', 'academic warnings', 'probation', 'academic probation']],
  ['buộc thôi học', ['expelled', 'expulsion', 'dismissed', 'dismissal', 'kicked out', 'get kicked out', 'duoi hoc', 'bi duoi']],
  ['kết quả học tập', ['academic reasons', 'academic grounds', 'poor grades', 'low grades', 'bad grades']],
  ['thôi học', ['drop out', 'dropout', 'quit', 'withdraw from school', 'leave school']],
  ['nghỉ học tạm thời bảo lưu', ['leave of absence', 'take a break', 'gap', 'gap year', 'pause my studies', 'defer my studies', 'nghi hoc', 'nghi tam thoi']],
  ['rút ngắn thời gian học học vượt', ['hoc vuot', 'ra truong som', 'tot nghiep som', 'graduate early', 'graduating early', 'early graduation']],
  ['thời gian tối đa hoàn thành khoá học', ['how long', 'time limit', 'maximum time', 'deadline to finish', 'years to finish', 'finish early', 'extend', 'extension', 'study duration']],
  ['chuyển chương trình chuyển trường', ['transfer', 'switch program', 'change program', 'change major', 'chuyen nganh']],
  ['trao đổi sinh viên', ['exchange', 'exchange student']],
  ['công nhận chuyển đổi tín chỉ miễn học', ['credit transfer', 'recognition', 'recognised', 'recognized', 'exemption', 'exemptions', 'exempt', 'waive', 'mien mon']],
  ['gian lận kỷ luật vi phạm', ['cheating', 'cheat', 'plagiarism', 'misconduct', 'discipline', 'thi ho']],
  ['học phí', ['tuition', 'fee', 'fees']],
  ['đóng', ['pay', 'pays', 'paying', 'paid', 'payment']],
  ['đóng học phí', ['pay tuition', 'pay my tuition', 'pay the tuition', 'pay tuition fees', 'paying tuition', 'tuition payment', 'tuition payments']],
  ['hạn', ['deadline', 'deadlines', 'due date']],
  ['trễ', ['late', 'overdue']],
  ['trả góp', ['installment', 'installments', 'instalment', 'instalments']],
  ['chuẩn trình độ ngoại ngữ', ['foreign language', 'english requirement', 'language requirement', 'ielts', 'toeic']],
  ['giáo dục quốc phòng giáo dục thể chất', ['physical education', 'military education', 'gdqp', 'gdtc']],
  ['quy chế', ['regulation', 'regulations', 'rules', 'policy', 'quy che']],
  ['học bổng khuyến khích học tập', ['scholarship', 'scholarships', 'merit scholarship', 'hb', 'hbkk']],
  ['điểm rèn luyện kết quả rèn luyện', ['conduct score', 'conduct scores', 'conduct', 'training score', 'behaviour score', 'behavior score', 'drl', 'diem ren luyen']],
  ['phúc khảo', ['appeal', 'appeal my grade', 're-mark', 'remark', 'remarking', 're-marking', 'regrade', 're-grade', 'recheck', 'review my exam', 'phuc khao']],
  ['khiếu nại', ['complaint', 'complain']],
  ['ký túc xá nội trú', ['dormitory', 'dormitories', 'dorm', 'dorms', 'residence hall', 'student housing', 'ktx']],
  ['ngoại trú', ['off campus', 'rent a room', 'renting']],
  ['tạm trú địa chỉ', ['temporary residence', 'register my address', 'report my address', 'address']],
  ['ưu tiên', ['priority', 'prioritised', 'prioritized']],
  ['kế hoạch năm học', ['academic calendar', 'school calendar', 'calendar', 'school year plan']],
  ['bắt đầu', ['start', 'starts', 'begin', 'begins', 'beginning']],
  ['thư viện', ['library', 'tv']],
  ['mượn', ['borrow', 'borrowing']],
  ['sách', ['book', 'books']],
  ['khiển trách', ['reprimand', 'reprimanded']],
  ['cảnh cáo', ['disciplinary warning', 'formal warning']],
  ['đình chỉ', ['suspension', 'suspended']],
  ['khen thưởng', ['award', 'awards', 'reward', 'commendation', 'prize']],
  ['miễn giảm học phí', ['tuition waiver', 'tuition waivers', 'fee waiver', 'fee waivers', 'tuition exemption', 'tuition exemptions', 'fee exemption', 'fee exemptions', 'tuition reduction', 'tuition reductions', 'fee reduction', 'fee reductions', 'mien giam hoc phi', 'mghp']],
  ['trợ cấp xã hội', ['social allowance', 'social subsidy', 'tcxh', 'tro cap']],
  ['dân tộc thiểu số', ['ethnic minority', 'ethnic minorities']],
  ['khuyết tật', ['disability', 'disabled', 'disabilities']],
  ['nhìn bài', ['copy from', 'copying', 'copied', 'look at another', "look at someone else's"]],
  ['thời gian thi', ['exam duration', 'exam length', 'how long is the exam', 'how long is the final exam', 'how long is a final exam']],
  ['phân loại kết quả rèn luyện', ['xep loai tot', 'xep loai ren luyen', 'xep loai ket qua ren luyen', 'loai tot', 'conduct classification', 'conduct score classified', 'conduct score classification', 'conduct rating']],
  ['trong giờ thi phòng thi người học vi phạm', ['during an exam', 'during the exam', 'in the exam room', 'exam room', 'trong gio thi']],
  ['vi phạm xử lý', ['caught', 'get caught']],
  ['kỷ luật', ['disciplinary', 'discipline record']],
  ['chấm dứt hiệu lực', ['stay in effect', 'in effect', 'expire', 'expires', 'lifted', 'cleared', 'removed from my record']],
  ['khen thưởng tốt nghiệp', ['graduation award', 'graduation awards', 'graduation prize', 'award at graduation']],
  ['mượn sách thời hạn', ['how long can i borrow', 'loan period', 'borrowing period', 'borrowing time']],
];

describe('expandSynonyms', () => {
  it.each(WORDING)('turns each phrase for %j into that regulation wording, as one group', (wording, phrases) => {
    for (const phrase of phrases) {
      const expanded = expandSynonyms(tokens(phrase));
      expect(expanded.map((t) => t.raw).join(' '), phrase).toBe(wording.toLowerCase());
      expect(new Set(expanded.map((t) => t.group)).size, phrase).toBe(1);
      expect(expanded[0]!.group, phrase).toBeDefined();
    }
  });

  it('gives each expanded phrase its own group and leaves other words without one', () => {
    const groups = expandSynonyms(tokens('retake zzword credit')).map((t) => t.group);
    expect(groups).toHaveLength(5);
    expect(groups[0]).toBeDefined();
    expect(groups[1]).toBe(groups[0]);
    expect(groups[2]).toBeUndefined();
    expect(groups[3]).toBeDefined();
    expect(groups[4]).toBe(groups[3]);
    expect(groups[3]).not.toBe(groups[0]);
  });
});
