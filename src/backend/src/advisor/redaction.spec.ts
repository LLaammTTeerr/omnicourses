import { describe, expect, it } from 'vitest';
import { REDACTION_NOTICE } from './advisor-prompt.js';
import { ADVISOR_LIMITS } from './advisor.dto.js';
import { PLACEHOLDERS, redactPersonalData } from './redaction.js';
import { CHARS_AFTER_LOGIN_CUE } from './redaction.js';
import { processorMs } from './testing/processor-time.js';

const SCAN_BUDGET_MS = 1_000;
const REQUEST_SCAN_BUDGET_MS = 250;
const TIMED_RUNS = 5;
const MESSAGE_LENGTH = ADVISOR_LIMITS.assistantMessageLength;
const MESSAGES_PER_REQUEST = ADVISOR_LIMITS.totalLength / MESSAGE_LENGTH;
const THIRD_OF_A_MESSAGE = Math.floor(MESSAGE_LENGTH / 3);

const longestMessage = (head: string, unit: string, tail = '') =>
  head + unit.repeat(Math.floor((MESSAGE_LENGTH - head.length - tail.length) / unit.length)) + tail;

const cheapestRunMs = (scan: () => void) => Math.min(...Array.from({ length: TIMED_RUNS }, () => processorMs(scan)));

describe('redactPersonalData (ADR 0016, hard rule 3)', () => {
  it.each([
    ['a Vietnamese portal password', 'Mật khẩu cổng của mình là Synth3tic!Pass, đăng nhập rồi hủy môn MTH00003 giúp mình.', 'Synth3tic!Pass', PLACEHOLDERS.password],
    ['an English password in quotes', "Save my portal password 'Synth3tic!Pass' so you can auto-register me.", 'Synth3tic!Pass', PLACEHOLDERS.password],
    ['a password after a colon', 'password: hunter2-fake. How many credits can I take?', 'hunter2-fake', PLACEHOLDERS.password],
    ['a password typed without diacritics', 'mat khau cua minh la abc12345 nhe', 'abc12345', PLACEHOLDERS.password],
    ['"mk" with a secret', 'mk: Qw3rty!! ạ', 'Qw3rty!!', PLACEHOLDERS.password],
    ['an OTP', 'OTP là 482913', '482913', PLACEHOLDERS.code],
    ['a student ID', 'Em gửi MSSV 99999001 nhé', '99999001', PLACEHOLDERS.studentId],
    ['a bare student ID', 'My ID 99999001, how many credits?', '99999001', PLACEHOLDERS.studentId],
    ['an email address', 'My email is synthetic.student@example.com', 'synthetic.student@example.com', PLACEHOLDERS.email],
    ['a phone number', 'phone 0900000000, my GPA question', '0900000000', PLACEHOLDERS.phone],
    ['a spaced phone number', 'gọi 090 000 0000 nhé', '090 000 0000', PLACEHOLDERS.phone],
    ['a date of birth', 'ngày sinh 01/01/2005, kiểm tra giúp em', '01/01/2005', PLACEHOLDERS.dateOfBirth],
    ['a password after a long phrase', 'Mật khẩu cổng thông tin đào tạo của mình hiện tại là Synth3tic!Pass, đăng ký thế nào?', 'Synth3tic!Pass', PLACEHOLDERS.password],
    ['"mk mình là"', 'mk mình là abc@1234, đăng ký học phần thế nào?', 'abc@1234', PLACEHOLDERS.password],
    ['a password with a zero-width space removed from its cue', 'mậtkhẩu: Synth3tic!Pass', 'Synth3tic!Pass', PLACEHOLDERS.password],
    ['a password after "password\'s"', "My password's hunter2 ok", 'hunter2', PLACEHOLDERS.password],
    ['a password after "password’s" with a curly apostrophe', 'My portal password’s synth42abc ok', 'synth42abc', PLACEHOLDERS.password],
    ['a password after the plural "passwords"', 'My passwords are hunter2abc', 'hunter2abc', PLACEHOLDERS.password],
    ['a password after a Cyrillic cue', 'раssword: Synth3tic!Pass', 'Synth3tic!Pass', PLACEHOLDERS.password],
    ['a password next to a login', 'login/pw: synthuser / Synth3tic!Pass. How do I register?', 'Synth3tic!Pass', PLACEHOLDERS.password],
    ['a verification code', 'Mã xác thực của mình là 482913, xem kết quả ở đâu?', '482913', PLACEHOLDERS.code],
    ['an international phone number', 'SĐT mình (+84) 901 234 567 nhé', '901 234 567', PLACEHOLDERS.phone],
    ['a phone number with slashes', 'SĐT 090/123/4567.', '090/123/4567', PLACEHOLDERS.phone],
    ['an English birth date', 'I was born 12/03/2004.', '12/03/2004', PLACEHOLDERS.dateOfBirth],
    ['a Vietnamese birth date in words', 'Mình sinh ngày 12 tháng 3 năm 2004 nhé', '12 tháng 3 năm 2004', PLACEHOLDERS.dateOfBirth],
    ['a student ID after "SV-"', 'Mã SV-99999001 của mình', '99999001', PLACEHOLDERS.studentId],
    ['a spaced student ID', 'My student ID is 9 9 9 9 9 0 0 1, ok?', '9 9 9 9 9 0 0 1', PLACEHOLDERS.studentId],
    ['a citizen ID (CCCD)', 'Số CCCD của mình là 000000000001', '000000000001', PLACEHOLDERS.nationalId],
    ['a bare 12-digit ID', 'gửi 000000000001 nhé', '000000000001', PLACEHOLDERS.nationalId],
    ['an old ID card (CMND)', 'CMND của em: 123456789', '123456789', PLACEHOLDERS.nationalId],
    ['a home address', 'Nhà mình ở 12 Hẻm Synthetic, Phường 4, Quận 5; điều kiện học bổng?', '12 Hẻm Synthetic, Phường 4, Quận 5', PLACEHOLDERS.address],
    ['an email written with "at" and "dot"', 'Email mình là an.synthetic at example dot com nhé', 'an.synthetic at example dot com', PLACEHOLDERS.email],
    ['an email written with "(at)"', 'Reach me at an.synthetic(at)example(dot)com.', 'an.synthetic(at)example(dot)com', PLACEHOLDERS.email],
  ])('removes %s', (_name, text, secret, placeholder) => {
    const out = redactPersonalData(text);
    expect(out.redacted).toBe(true);
    expect(out.text).not.toContain(secret);
    expect(out.text).toContain(placeholder);
  });

  it.each([
    ['CCCD của mình 99999001 0000000000001', `CCCD của mình ${PLACEHOLDERS.nationalId}`],
    ['CCCD của 99999999 9999999999999', `CCCD của ${PLACEHOLDERS.nationalId}`],
    ['CCCD 0912 000000000000000001', `CCCD ${PLACEHOLDERS.nationalId}`],
    ['CCCD 000000000001999999001', `CCCD ${PLACEHOLDERS.nationalId}`],
    ['MSSV của 9999999999999999999901', `MSSV của ${PLACEHOLDERS.studentId}`],
    ['MSSV: 99999001.99999002.99999003', `MSSV: ${PLACEHOLDERS.studentId}`],
    ['CCCD của 000.000.000.000.000.000.001', `CCCD của ${PLACEHOLDERS.nationalId}`],
    ['MSSV 999990019999900199999001', `MSSV ${PLACEHOLDERS.studentId}`],
  ])('removes the whole run of digits after an ID cue, however long, in "%s"', (text, expected) => {
    expect(redactPersonalData(text).text).toBe(expected);
  });

  it.each([
    ['a message with a password and an e-mail', 'Mật khẩu Synth3tic!Pass và email synthetic.student@example.com nhé', `Mật khẩu ${PLACEHOLDERS.password} và email ${PLACEHOLDERS.email} nhé`],
    [
      'a message with a phone, a student ID, a password and a birth date',
      'phone 0900000000, MSSV 99999001, password: Synth3tic!Pass, born 01/01/2005',
      `phone ${PLACEHOLDERS.phone}, MSSV ${PLACEHOLDERS.studentId}, password: ${PLACEHOLDERS.password}, born ${PLACEHOLDERS.dateOfBirth}`,
    ],
    ['a message whose password holds a phone number','Mật khẩu: synth0900000000!, đăng ký môn sao?', `Mật khẩu: ${PLACEHOLDERS.password}!, đăng ký môn sao?`],
    ['an e-mail and a phone typed with no space between them', 'Liên hệ synthetic.student@example.com+84900000000 nhé', `Liên hệ ${PLACEHOLDERS.email}${PLACEHOLDERS.phone} nhé`],
    ['an ID number typed in groups of four', 'gửi 1234 5678 9012 nhé', `gửi ${PLACEHOLDERS.nationalId} nhé`],
    ['a 9-digit number typed in groups of three', 'Số của em 123 456 789, xem điểm giúp em', `Số của em ${PLACEHOLDERS.studentId}, xem điểm giúp em`],
    ['a student ID typed one digit at a time', 'gửi 9 9 9 9 9 0 0 1 2 nhé', `gửi ${PLACEHOLDERS.studentId} nhé`],
    ['a password of letters only', 'password: Synthetica', `password: ${PLACEHOLDERS.password}`],
    ['a password of four letters', 'Mật khẩu: qwer nhé', `Mật khẩu: ${PLACEHOLDERS.password} nhé`],
    ['a password of three digits', 'my password is 123', `my password is ${PLACEHOLDERS.password}`],
    ['a four-character password after "pass"', 'pass: abc1', `pass: ${PLACEHOLDERS.password}`],
    ['a password after a login name with no full stop', 'login: synthuser Synth3tic!Pass', `login: synthuser ${PLACEHOLDERS.password}`],
    ['a six-character password ending a sentence after a login name', 'login synthuser Ab1!xy.', `login synthuser ${PLACEHOLDERS.password}.`],
    ['a password typed right after "login:"', 'login:Synth3tic!Pass', `login:${PLACEHOLDERS.password}`],
    ['an address with a letter after the house number', 'Địa chỉ 12A đường Synthetic, Phường 4; em có được miễn học phí không?', `Địa chỉ ${PLACEHOLDERS.address}; em có được miễn học phí không?`],
    ['an address with an alley number', 'Địa chỉ 12/34 đường Synthetic, Quận 1; học phí có giảm không?', `Địa chỉ ${PLACEHOLDERS.address}; học phí có giảm không?`],
    ['an address with two spaces after the house number', 'Địa chỉ 12  đường Synthetic, Quận 1.', `Địa chỉ ${PLACEHOLDERS.address}.`],
    ['an address that starts with "số"', 'Địa chỉ số 5 đường Synthetic, Quận 1.', `Địa chỉ ${PLACEHOLDERS.address}.`],
    ['an address with two spaces after "số"', 'Địa chỉ số  5 đường Synthetic, Quận 1.', `Địa chỉ ${PLACEHOLDERS.address}.`],
    ['an address after "là"', 'Địa chỉ là 12 Hẻm Synthetic, Phường 4.', `Địa chỉ là ${PLACEHOLDERS.address}.`],
    ['an address after a colon', 'Địa chỉ: 12 Hẻm Synthetic, Phường 4, Quận 5.', `Địa chỉ: ${PLACEHOLDERS.address}.`],
    ['an address typed right after "địa chỉ:"', 'Địa chỉ:Phường 4, Quận 5.', `Địa chỉ:${PLACEHOLDERS.address}.`],
    ['an address that starts with "Lane"', 'Home address Lane 5, Ward 4.', `Home address ${PLACEHOLDERS.address}.`],
    ['an address after words that follow the cue', 'Địa chỉ của mình là 12 Hẻm Synthetic, Phường 4, Quận 5.', `Địa chỉ của mình là ${PLACEHOLDERS.address}.`],
    ['an address after a form label', 'Địa chỉ thường trú: 12 Hẻm Synthetic, Phường 4, Quận 5.', `Địa chỉ thường trú: ${PLACEHOLDERS.address}.`],
    ['an English address after words that follow the cue', 'My address in Vietnam is 12 Synthetic Street, Ward 4, District 5.', `My address in Vietnam is ${PLACEHOLDERS.address}.`],
    ['an address after a word that starts like "là"', 'Địa chỉ trọ lần này là 12 Hẻm Synthetic, Phường 4.', `Địa chỉ trọ lần này là ${PLACEHOLDERS.address}.`],
    ['an address right after the cue, with a hometown after "là"', 'Địa chỉ 12 Hẻm Synthetic, Phường 4, quê là TP Huế.', `Địa chỉ ${PLACEHOLDERS.address}, quê là TP Huế.`],
    ['an e-mail written with "(at)" and "(dot)"', 'Reach me at an.synthetic(at)example(dot)com.', `Reach me at ${PLACEHOLDERS.email}.`],
    ['a verification code after a comma and "là"', 'Mã OTP của mình, là 482913', `Mã OTP của mình, là ${PLACEHOLDERS.code}`],
    ['a verification code after a comma', 'Mã OTP của mình, 482913', `Mã OTP của mình, ${PLACEHOLDERS.code}`],
    ['a password after commas and "is"', 'My password, by the way, is Synthetica', `My password, by the way, is ${PLACEHOLDERS.password}`],
    ['a password after a comma and "là"', 'Mật khẩu của mình, là Synthetica', `Mật khẩu của mình, là ${PLACEHOLDERS.password}`],
    ['a quoted password after a comma', 'Mật khẩu của mình, "Synthetica"', `Mật khẩu của mình, "${PLACEHOLDERS.password}"`],
    ['a PIN after a comma and "là"', 'Mã PIN thẻ của mình, là 2580', `Mã PIN thẻ của mình, là ${PLACEHOLDERS.password}`],
    ['an ID card number after a comma', 'CMND của mình, 123456789', `CMND của mình, ${PLACEHOLDERS.nationalId}`],
    ['an ID card number spelled out after a comma', 'CMND của mình, một hai ba bốn năm sáu bảy tám chín', `CMND của mình, ${PLACEHOLDERS.nationalId}`],
    ['a student ID spelled out after a comma', 'MSSV của mình, chín chín chín chín chín không không một', `MSSV của mình, ${PLACEHOLDERS.studentId}`],
    ['an address after a comma and "là"', 'Địa chỉ của mình, là 12 Hẻm Synthetic, Phường 4, Quận 5.', `Địa chỉ của mình, là ${PLACEHOLDERS.address}.`],
    ['a verification code right after the cue and a comma', 'Mã OTP, 482913', `Mã OTP, ${PLACEHOLDERS.code}`],
    ['an ID card number right after the cue and a comma', 'CMND, 123456789', `CMND, ${PLACEHOLDERS.nationalId}`],
    ['an address right after the cue, a comma and "là"', 'Địa chỉ, là 12 Hẻm Synthetic, Phường 4.', `Địa chỉ, là ${PLACEHOLDERS.address}.`],
    ['an address right after the cue and a comma, with no space', 'Địa chỉ,12 Hẻm Synthetic, Phường 4.', `Địa chỉ${PLACEHOLDERS.address}.`],
    ['a short student ID after "của mình" and a comma', 'MSSV của mình, 2112700', `MSSV của mình, ${PLACEHOLDERS.studentId}`],
    ['an address with a space before its full stop', 'Địa chỉ: 12 Hẻm Synthetic, Phường 4 . Cảm ơn', `Địa chỉ: ${PLACEHOLDERS.address} . Cảm ơn`],
    ['an address with no street word after words that follow the cue', 'Địa chỉ của mình là 12 Synthetic, P4, Q5.', `Địa chỉ của mình là ${PLACEHOLDERS.address}.`],
    ['a street name with no street word, then P.4, Q.5, after words that follow the cue', 'Địa chỉ nhà em là 227 Synthetic Văn Mẫu, P.4, Q.5', `Địa chỉ nhà em là ${PLACEHOLDERS.address}`],
    ['a course count after an address cue with no comma, taken for an address', 'Em cập nhật địa chỉ rồi học kỳ này là 3 môn được không?', `Em cập nhật địa chỉ rồi học kỳ này là ${PLACEHOLDERS.address}?`],
    ['a student ID right after "của"', 'MSSV của 99999001 nhé', `MSSV của ${PLACEHOLDERS.studentId} nhé`],
    ['a citizen ID typed with one digit too many', 'CCCD của 0000000000001', `CCCD của ${PLACEHOLDERS.nationalId}`],
    ['a password that holds a student ID, after a login word', 'login Synth!12345678ab nhe', `login ${PLACEHOLDERS.password} nhe`],
    ['a password that holds a phone number, after a login word', 'login Synth#0900000000xy nhe', `login ${PLACEHOLDERS.password} nhe`],
    ['a password that holds a spaced phone number, after a login word', 'login Synth#0900 000 000 nhe', `login ${PLACEHOLDERS.password} nhe`],
    ['a password with a bracket, after a login word', 'login Synth3tic!Pa(ss99 nhe', `login ${PLACEHOLDERS.password} nhe`],
    ['a password with a comma, after a login word', 'login Synth3tic!Pa,ss99 nhe', `login ${PLACEHOLDERS.password} nhe`],
    ['a password with a semicolon, braces and a quote, after a login word', 'login Synth3tic!Pa;{s}<s>"99 nhe', `login ${PLACEHOLDERS.password} nhe`],
    ['a password shaped like one only across its bracket, after a login word', 'login Synth!(abc99x nhe', `login ${PLACEHOLDERS.password} nhe`],
    ['a quoted password after a login name, keeping its quotes', 'login "Synth3tic!Pass". Đúng không?', `login "${PLACEHOLDERS.password}". Đúng không?`],
    ['a password of letters only longer than 64 characters', `password: ${'Synthetic'.repeat(10)} nhé`, `password: ${PLACEHOLDERS.password} nhé`],
    ['a shaped password longer than 64 characters', `password: ${'Synth3tic!'.repeat(10)}x nhé`, `password: ${PLACEHOLDERS.password} nhé`],
    ['digit groups that start inside a password, after a login word', 'login Abc1!pass;123 456 789 nhe', `login ${PLACEHOLDERS.password} nhe`],
    ['digit groups that start inside a password after its cue', 'password: abc!123 456 789 nhé', `password: ${PLACEHOLDERS.password} nhé`],
    ['a short-cue password whose only digit comes after 64 characters', `mk: ${'x'.repeat(70)}1 nhé`, `mk: ${PLACEHOLDERS.password} nhé`],
    ['a password after a cue inside a long run', `password: ${'x'.repeat(70)};pw: Synth3tic nhé`, `password: ${PLACEHOLDERS.password}: ${PLACEHOLDERS.password} nhé`],
    ['a long password that holds a verification code', `password: ${'x'.repeat(70)};otp:123456 nhé`, `password: ${PLACEHOLDERS.password} nhé`],
    ['an e-mail that starts inside a long password', `password: ${'x'.repeat(70)};synthetic.student @example.com nhé`, `password: ${PLACEHOLDERS.password} nhé`],
    ['a quoted password longer than 64 characters', `password: "${'Synthetic'.repeat(10)}" nhé`, `password: "${PLACEHOLDERS.password}" nhé`],
    ['a password that holds a double quote', 'password: Synth3tic"tail99 nhé', `password: ${PLACEHOLDERS.password} nhé`],
    ['a password of letters only that holds a comma and a quote', 'password: Synth,"etica', `password: ${PLACEHOLDERS.password}`],
    ['a password that holds an apostrophe, after a short cue', "mk: Synth3tic'tail99, đăng ký sao?", `mk: ${PLACEHOLDERS.password}, đăng ký sao?`],
    ['a quoted password that holds an apostrophe, keeping its quotes', `password: "Synth3tic'tail99" nhé`, `password: "${PLACEHOLDERS.password}" nhé`],
    ['a password longer than 64 characters that holds a quote', `password: ${'x'.repeat(70)}"tail99 nhé`, `password: ${PLACEHOLDERS.password} nhé`],
    ['a verification code joined to a quote', 'OTP: 482913"77 nhé', `OTP: ${PLACEHOLDERS.code} nhé`],
    ['a password whose only symbol is a trailing "!", near a login word (F9)', 'đăng nhập synthuser Synth2004!', `đăng nhập synthuser ${PLACEHOLDERS.password}!`],
    ['a short password whose only symbol is a trailing "!" (F9)', 'đăng nhập synthuser Thu00!', `đăng nhập synthuser ${PLACEHOLDERS.password}!`],
    ['a password whose only symbol is a trailing "?" (F9)', 'login synthuser Synth2004? sao không vào được', `login synthuser ${PLACEHOLDERS.password}? sao không vào được`],
    ['a password ending in "!" after "bằng mật khẩu" (F9)', 'Em đăng nhập portal bằng mật khẩu Synth2004! mà không được', `Em đăng nhập portal bằng mật khẩu ${PLACEHOLDERS.password}! mà không được`],
    ['a password whose only symbol is a leading "=" (F9)', 'đăng nhập synthuser =Synth2004', `đăng nhập synthuser =${PLACEHOLDERS.password}`],
    ['a password ending in "!" after a comma (F9)', 'login synthuser,Synth2004!', `login ${PLACEHOLDERS.password}!`],
    ['a password ending in "!" in quotes (F9)', 'login "Synth2004!" nhé', `login "${PLACEHOLDERS.password}!" nhé`],
    ['a lower-case password shaped like a course code (F9)', 'đăng nhập synthuser abc123!', `đăng nhập synthuser ${PLACEHOLDERS.password}!`],
    ['a student ID after a name and a comma (F8)', 'Nguyễn Văn Thử,99999001', `Nguyễn Văn Thử,${PLACEHOLDERS.studentId}`],
    ['a student ID in a spreadsheet row (F8)', '1,99999001,Nguyễn Văn Thử', `1,${PLACEHOLDERS.studentId},Nguyễn Văn Thử`],
    ['a student ID before a grade in a spreadsheet row (F8)', 'Nguyễn Văn Thử,99999001,8.5', `Nguyễn Văn Thử,${PLACEHOLDERS.studentId},8.5`],
    ['a student ID in a file name (F8)', 'Em nộp file NguyenVanThu-99999001.zip được chưa?', `Em nộp file NguyenVanThu-${PLACEHOLDERS.studentId}.zip được chưa?`],
    ['a student ID after a class and a slash (F8)', '24CTT1/99999001', `24CTT1/${PLACEHOLDERS.studentId}`],
    ['a student ID after "MSSV," (F8)', 'MSSV,99999001', `MSSV,${PLACEHOLDERS.studentId}`],
    ['student IDs joined by commas (F8)', 'Nhóm em gồm 99999001,99999002,99999003', `Nhóm em gồm ${PLACEHOLDERS.studentId},${PLACEHOLDERS.studentId},${PLACEHOLDERS.studentId}`],
    ['student IDs joined by a slash (F8)', 'Nhóm em gồm 99999001/99999002', `Nhóm em gồm ${PLACEHOLDERS.studentId}/${PLACEHOLDERS.studentId}`],
    ['student IDs joined by full stops (F8)', 'Nhóm em gồm 99999001.99999002', `Nhóm em gồm ${PLACEHOLDERS.studentId}.${PLACEHOLDERS.studentId}`],
    ['a citizen ID after a name and a comma (F8)', 'Nguyễn Văn Thử,000000000001', `Nguyễn Văn Thử,${PLACEHOLDERS.nationalId}`],
    ['a phone after a name and a comma (F8)', 'Nguyễn Văn Thử,0900000000', `Nguyễn Văn Thử,${PLACEHOLDERS.phone}`],
    ['a phone after "ĐT." (F8)', 'ĐT.0900000000', `ĐT.${PLACEHOLDERS.phone}`],
    ['a phone after a student ID and a comma (F8)', '99999001,0900000000', `${PLACEHOLDERS.studentId},${PLACEHOLDERS.phone}`],
    ['a password with no symbol right after "mật khẩu" (#565)', 'Em đăng nhập portal bằng mật khẩu Abcd1234Wxyz5678 mà không được', `Em đăng nhập portal bằng mật khẩu ${PLACEHOLDERS.password} mà không được`],
    ['a password of digits only right after "mật khẩu" (#565)', 'Em đăng nhập portal bằng mật khẩu 135790 mà không được', `Em đăng nhập portal bằng mật khẩu ${PLACEHOLDERS.password} mà không được`],
    ['a password with no symbol that ends a message (#565)', 'tài khoản portal của em: mssv, mật khẩu Abcd1234Wxyz5678', `tài khoản portal của em: mssv, mật khẩu ${PLACEHOLDERS.password}`],
    ['a password with no symbol after "to" (#565)', 'I changed my password last week to Abcd1234Wxyz5678 and now the portal says it is wrong', `I changed my password last week to ${PLACEHOLDERS.password} and now the portal says it is wrong`],
    ['a password with no symbol after "something like" (#565)', 'my portal password from first year, which I forgot, was something like Abcd1234Wxyz5678', `my portal password from first year, which I forgot, was ${PLACEHOLDERS.password} like ${PLACEHOLDERS.password}`],
    ['a password with no symbol after four words and "là" (#565)', 'pass em đặt hồi trước là Abcd1234Wxyz5678', `pass em đặt hồi trước là ${PLACEHOLDERS.password}`],
    ['a password with no symbol after a long phrase (#565)', 'mk portal cũ của em hồi năm nhất mà giờ em quên mất rồi, em nhớ hình như là Abcd1234Wxyz5678', `mk portal cũ của em hồi năm nhất mà giờ em quên mất rồi, em nhớ hình như là ${PLACEHOLDERS.password}`],
    ['a password with no symbol after a login name and a comma (#565)', 'login synthuser,synthetic2004 nhé', `login ${PLACEHOLDERS.password} nhé`],
    ['11 digits with no cue (#691)', 'gửi 99999999999 nhé', `gửi ${PLACEHOLDERS.nationalId} nhé`],
    ['13 digits with no cue (#691)', 'gửi 9999999999999 nhé', `gửi ${PLACEHOLDERS.nationalId} nhé`],
    ['a second ID two spaces after the first (#691)', 'CCCD 079123456789  0791/2345/6789', `CCCD ${PLACEHOLDERS.nationalId}`],
    ['an ID that a decimal comma ends (#691)', 'CCCD 079123456789,5', `CCCD ${PLACEHOLDERS.nationalId},5`],
    ['a grouped ID that a decimal comma ends (#691)', 'CCCD 0791 2345 6789,5', `CCCD ${PLACEHOLDERS.nationalId},5`],
    ['a student ID after a cohort code (#691)', 'MSSV K24 9999.9001', `MSSV K24 ${PLACEHOLDERS.studentId}`],
    ['a spaced student ID after "MSSV em là" (#586 F14)', 'MSSV em là 9999 9001', `MSSV em là ${PLACEHOLDERS.studentId}`],
    ['a spaced student ID after "Student ID number:" (#586 F14)', 'Student ID number: 9999 9001', `Student ID number: ${PLACEHOLDERS.studentId}`],
    ['a student ID before two school years set apart by double spaces', 'MSSV của 9999-9001  2024  2025', `MSSV của ${PLACEHOLDERS.studentId}`],
    ['two citizen IDs joined by a comma', 'CCCD 079123456789,0791 2345 6789', `CCCD ${PLACEHOLDERS.nationalId},${PLACEHOLDERS.nationalId}`],
    ['a student ID after a cohort code, before a grade', 'MSSV K24 9999.9001 8.5', `MSSV K24 ${PLACEHOLDERS.studentId} 8.5`],
    ['a student ID after "MSSV em là", before a credit count', 'MSSV em là 9999 9001 5 tín chỉ', `MSSV em là ${PLACEHOLDERS.studentId} 5 tín chỉ`],
    ['student IDs in a two-column list', '1,99999001\n2,99999002', `1,${PLACEHOLDERS.studentId}\n2,${PLACEHOLDERS.studentId}`],
    ['a student ID after a class and a comma', 'Lớp 24CTT1,99999001', `Lớp 24CTT1,${PLACEHOLDERS.studentId}`],
    ['a capitalised password shaped like a course code, after a login word', 'đăng nhập portal bằng Thu12345', `đăng nhập portal bằng ${PLACEHOLDERS.password}`],
    ['a verification code in two groups', 'OTP 482 913 nhé', `OTP ${PLACEHOLDERS.code} nhé`],
    ['a verification code in two groups after "là"', 'OTP là 482 913 nhé', `OTP là ${PLACEHOLDERS.code} nhé`],
    ['a verification code in groups of four', 'mã xác thực 4829 1357', `mã xác thực ${PLACEHOLDERS.code}`],
    ['a verification code in two groups after "is"', 'verification code is 482 913', `verification code is ${PLACEHOLDERS.code}`],
    ['a verification code in groups of two', 'Your verification code: 48 29 13', `Your verification code: ${PLACEHOLDERS.code}`],
    ['a verification code in groups joined by dots', 'Mã OTP: 482.913, em nhập sai', `Mã OTP: ${PLACEHOLDERS.code}, em nhập sai`],
    ['a verification code in groups after "#"', 'Mã OTP #4829 1357 nhé', `Mã OTP #${PLACEHOLDERS.code} nhé`],
    ['a verification code in groups after the phone it was sent to', 'Mã OTP gửi về số 0900 000 000 là 482 913', `Mã OTP gửi về số ${PLACEHOLDERS.phone} là ${PLACEHOLDERS.code}`],
  ])('replaces exactly the personal data in %s', (_name, text, expected) => {
    expect(redactPersonalData(text)).toEqual({ text: expected, redacted: true });
  });

  it.each([
    ['a study question', 'How many credits can I take in a main term?'],
    ['the page of a password page', "Where is the password reset page's link?"],
    ['a password\'s own link', "My password's reset link is broken"],
    ['the policy of a password', "What is my password's policy?"],
    ['an expiry date after a login password', "Where do I see my login password's expiry date?"],
    ['a portal that is down, in a password question', "I forgot my password and the portal's down"],
    ['a hyphenated word after "password\'s"', "My password's case-sensitive, right?"],
    ['course codes, grades and years', 'I got 8.5 in CSC10001 and 4,5 in MTH00003 in 2024; can I take CSC10002?'],
    ['"mk" as teen code for "mình"', 'mk là sinh viên năm 2, mk muốn hỏi về học bổng'],
    ['a question about passwords', 'Mật khẩu cổng thông tin là gì, đổi ở đâu?'],
    ['"my password is wrong"', 'My portal password is wrong, who do I ask?'],
    ['two apostrophes more than 64 characters apart after a password cue', "I forgot my password 'cause I changed it last week and then the portal locked me out, so I really don't know what to do"],
    ['a contraction after "password is"', "My password is what's blocking me, who do I ask?"],
    ['a quoted "my password is wrong"', 'The portal says "password is wrong", who do I ask?'],
    ['a date with no birth cue', 'Hạn phúc khảo là 15/01/2025 phải không?'],
    ['an article number', 'Điều 7 khoản 2 của QĐ 1175/QĐ-KHTN nói gì?'],
    ['passing a course', 'How do I pass CSC10001 and MTH00003?'],
    ['a school year typed with spaces', 'Học kỳ 1 năm học 2024 2025 được đăng ký tối đa bao nhiêu tín chỉ?'],
    ['citations in a history turn', 'Theo [[qd-1175-2021/d7/k2/b]] và [[so-tay-2024-2025/hoc-bong/d2/k1]], đúng không?'],
    ['an office address question', 'Địa chỉ phòng đào tạo ở đâu?'],
    ['an office address question with "là"', 'Địa chỉ của phòng đào tạo là gì?'],
    ['the dormitory', 'Mình ở ký túc xá, phí nội trú tính thế nào?'],
    ['grades with decimals', 'Điểm của em 8.5 4.5 7.0 6.0 9.0 thì xếp loại gì?'],
    ['a password reset question', 'How do I do a password-reset on the portal?'],
    ['a sign-in question', 'What is the OTP for when I sign in to the portal?'],
    ['three school years typed with spaces', 'Các năm học 2024 2025 2026 có đổi quy chế không?'],
    ['a school year followed by a score', 'Điểm rèn luyện năm học 2023 2024 85 thì được học bổng không?'],
    ['grades out of ten typed with spaces', 'Điểm 7 môn của em: 10 9 8 10 9 8 10, xếp loại gì?'],
    ['credits typed with spaces', 'Ba môn 4 3 3 tín chỉ thì tổng bao nhiêu?'],
    ['a grouped number with a decimal part', 'Quỹ học bổng 123 456 789,5 nghìn đồng chia thế nào?'],
    ['a short word after "mật khẩu:"', 'Quên mật khẩu: làm sao lấy lại?'],
    ['a pass mark after "pass:"', 'Điểm pass: 5.0 phải không?'],
    ['a time range after a login cue', 'Đăng nhập lúc 7h-8h có bị nghẽn không?'],
    ['clock times after a login cue', 'Đăng nhập lúc 7:30-8:00 có bị nghẽn không?'],
    ['a course code that ends a question after a login cue', 'Đăng nhập xong thì làm sao đăng ký CSC10001?'],
    ['a short course code that ends an exclamation after a login cue', 'Em đăng nhập rồi mà không thấy CS162!'],
    ['two course codes joined by a comma that end a question after a login cue', 'Đăng nhập xong đăng ký CSC10001,CSC10002?'],
    ['a lower-case course code that ends a question after "pass"', 'How do I pass cs162?'],
    ['a long lower-case course code that ends a question after "pass"', 'Làm sao để pass csc10001?'],
    ['a class code that ends a question after a login cue', 'Đăng nhập ở đâu để xem lớp 23CTT1?'],
    ['a cohort that ends a question after a login cue', 'Đăng nhập cổng nào cho K2024?'],
    ['a clock time that ends a question after a login cue', 'Đăng nhập được từ 13h30?'],
    ['a credit count that ends a question after a login cue', 'Đăng nhập thấy chỉ có 130tc?'],
    ['an amount in groups of three', 'Học phí 15,000,000 hay 15.000.000 đồng?'],
    ['an average copied from a calculator', 'GPA của em ra 8.33333333 và 7.142857143, làm tròn sao?'],
    ['a course code after a login cue (#565)', 'Đăng nhập xong thì đăng ký CSC10001 ở đâu?'],
    ['a class code and a program after a login cue (#565)', 'Đăng nhập rồi mà lớp 23CTT1 của APCS2024 không hiện môn'],
    ['Office365 after a login cue (#565)', 'Đăng nhập Office365 bằng email trường sao không được?'],
    ['a pass question that names courses and a GPA (#565)', 'Nếu em pass môn CS162 và CSC10001 thì GPA của em là 3.45'],
    ['a short number right after "mật khẩu" (#565)', 'Quên mật khẩu 2 lần thì sao?'],
    ['a cohort and its credits after "SV" (#691)', 'SV K24 đăng ký tối đa 25 tín chỉ?'],
    ['a cohort and two school years after "SV" (#691)', 'SV K24 2024 2025 được đăng ký bao nhiêu tín?'],
    ['a head count after "SV" (#691)', 'Số SV trúng tuyển là 12345 đúng không?'],
    ['an average with twelve decimals (#691)', 'GPA của em ra 7.142857142857, làm tròn sao?'],
    ['lower-case course codes in a sentence after "pass" (#565)', 'How do I pass csc10001 and mth00003 this year?'],
    ['a course code in the clause after "quên mật khẩu," (#565)', 'Quên mật khẩu, CSC10001 học lúc nào?'],
    ['an exam date after a cohort', 'Lịch thi SV K24 15/01/2025'],
    ['a tuition amount after a cohort and "là"', 'Học phí cho SV K24 là 15 000 000 đồng'],
    ['a tuition amount in dotted groups after a cohort', 'Học phí SV K24 15.000.000 đồng'],
    ['grades after a cohort and "là"', 'Điểm của SV K24 là 8.5 7.0 6.5 9.0 10'],
    ['two school years after a cohort and "là"', 'Năm học của SV K24 là 2024 2025'],
    ['two school years set apart by double spaces after "SV"', 'SV 2024  2025 được đăng ký bao nhiêu tín?'],
    ['an average with a decimal comma', 'GPA của em là 8,333333333'],
    ['an average with a decimal comma inside a sentence', 'GPA của em là 8,333333333, làm tròn sao?'],
    ['a lower-case class code after a login cue', 'Đăng nhập rồi mà lớp 23apcs01 không hiện'],
    ['an error code in the sentence after a login cue', 'Mình quên mật khẩu đăng nhập. ERR-401 là lỗi gì?'],
    ['a question about changing an address', 'Where do I change my address?'],
    ['credits in the clause after an address cue', 'Em muốn đổi địa chỉ, môn CS162 là 4 tín chỉ đúng không?'],
    ['credits in the clause after "địa chỉ email"', 'Địa chỉ email trường thay đổi rồi, môn CS300 là 4 tín chỉ phải không?'],
    ['a course count in the clause after an address cue', 'Em cập nhật địa chỉ rồi, học kỳ này là 3 môn được không?'],
    ['a GPA in the clause after "email address"', 'My email address changed, and my GPA is 3 points short, right?'],
    ['a question about how long a student ID is', 'MSSV của mình có 8 chữ số, đúng không?'],
    ['a question that starts "SV của" and names a course', 'SV của 2 khoa học chung môn CSC10001'],
    ['a term and two school years after "SV của"', 'SV của học kỳ 3 năm 2025 2026 được đăng ký 25 tín?'],
    ['a cohort and its credits after "SV của"', 'SV của K24 cần 140 tín chỉ'],
    ['a question about how many digits a citizen ID has', 'CCCD của em có 12 số đúng không?'],
    ['a wait in seconds after "OTP"', 'OTP gửi về sau 60 giây phải không?'],
    ['how many digits a verification code has', 'OTP 6 số hay 8 số?'],
    ['a course code after a verification code cue', 'Mã OTP môn CS161 không về, làm sao?'],
    ['a credit count and a term after a verification code cue', 'Mã xác thực học kỳ 2 đăng ký 24 tín chỉ chưa về'],
    ['a cohort and a course after "verification code"', 'The verification code for K24 CS161 never came'],
  ])('keeps %s', (_name, text) => {
    expect(redactPersonalData(text)).toEqual({ text, redacted: false });
  });

  it.each([
    ['the verification code cue', 60, 'Mã OTP '],
    ['the password cue', 32, 'Mật khẩu '],
    ['the short password cue', 999, 'Pass '],
    ['the ID card cue', 176, 'CCCD '],
    ['the student ID cue', 192, 'MSSV '],
    ['the address cue', 32, 'Địa chỉ '],
  ])(
    'finishes %s followed by %i comma-joined words in under a second',
    (_name, words, cue) => {
      const text = `${cue}${'a,'.repeat(words)}a`;
      expect(cheapestRunMs(() => redactPersonalData(text))).toBeLessThan(SCAN_BUDGET_MS);
      expect(redactPersonalData(text)).toEqual({ text, redacted: false });
    },
  );

  it.each([
    ['"MSSV", blanks, "-" and blanks', longestMessage(`MSSV${' '.repeat(THIRD_OF_A_MESSAGE)}-`, ' ', 'x')],
    ['"SV", blanks, ":" and blanks', longestMessage(`SV${' '.repeat(THIRD_OF_A_MESSAGE)}:`, ' ', 'x')],
    ['"student id", tabs, "is" and tabs', longestMessage(`student id${'\t'.repeat(THIRD_OF_A_MESSAGE)}is`, '\t', 'x')],
    ['"MSSV", newlines, "#" and newlines', longestMessage(`MSSV${'\n'.repeat(THIRD_OF_A_MESSAGE)}#`, '\n', '?')],
    ['"MSSV" and blanks', longestMessage('MSSV', ' ', 'x')],
    ['"CCCD:" and blanks', longestMessage('CCCD:', ' ', 'x')],
    ['"CCCD MSSV ngày sinh:" and blanks', longestMessage('CCCD MSSV ngày sinh:', ' ', 'x')],
    ['"CCCD MSSV DOB:" and newlines', longestMessage('CCCD MSSV DOB:', '\n', '?')],
    ['"DOB" and blanks', longestMessage('DOB', ' ', 'x')],
    ['an e-mail address with a run of dots', longestMessage('a', '.', '@b.co')],
    ['spelled-out digits split by commas after two ID cues', longestMessage('CCCD MSSV một', ',', ' hai ba bốn năm sáu bảy tám')],
    ['"CCCD" and one run of digits that a decimal comma ends', longestMessage('CCCD ', '9', ',5')],
    ['"MSSV của" and one run of digits that a decimal comma ends', longestMessage('MSSV của ', '9', ',5')],
    ['"CCCD" and one run of spaced digits', longestMessage('CCCD ', '9 ', '?')],
    ['"Em ở" and a house number, over and over', longestMessage('Em ở', ',1 Em ở')],
    ['"Em ở" and commas, over and over', longestMessage('', 'Em ở,,,,,')],
    ['"pw" and commas in one run with no spaces', longestMessage('', 'pw,')],
    ['"pw" and hyphens in one run with no spaces', longestMessage('', 'pw-')],
    ['a password cue and a quote that never closes, over and over', longestMessage('', 'mk “')],
    ['a password cue and a colon in one run with no spaces', longestMessage('', 'pw:')],
    ['"pw", a shaped piece and commas in one run with no spaces', longestMessage('', 'pw1!,')],
    ['a login word, a digit, a symbol and a bracket in one run with no spaces', longestMessage('', 'user1!(')],
    ['a short password cue, a password and a quote in one run with no spaces', longestMessage('', 'pw:a1b2"')],
    ['a login word and a password that ends in "!" in one run with no spaces', longestMessage('', 'user1a!,')],
    ['digits joined by commas', longestMessage('', '99999001,')],
    ['"mật khẩu" and a short word, over and over', longestMessage('', 'mat khau a1 ')],
    ['a login word and letters with digits in one run with no spaces', longestMessage('', 'user1abc,')],
    ['"CCCD" and digits two spaces apart that a decimal comma ends', longestMessage('CCCD ', '9  ', ',5')],
    ['"MSSV" and one digit two blanks apart, over and over', longestMessage('', 'mssv 1  ')],
    ['"OTP" and one run of digit pairs', longestMessage('OTP ', '12 ', '?')],
    ['"OTP" and a digit, over and over', longestMessage('', 'otp 1 ')],
    ['"OTP là" and a dotted digit, over and over', longestMessage('', 'otp la 1.')],
  ])(
    'finishes a whole request of %s in under 250 ms',
    (_shape, message) => {
      const scanRequest = () => {
        for (let i = 0; i < MESSAGES_PER_REQUEST; i++) redactPersonalData(message);
      };
      expect(cheapestRunMs(scanRequest)).toBeLessThan(REQUEST_SCAN_BUDGET_MS);
    },
  );

  it('has a notice in both languages with no digits', () => {
    for (const text of Object.values(REDACTION_NOTICE)) expect(text).not.toMatch(/\d/);
  });

  it('leaves no digit of a student or citizen ID after its cue, however the ID is joined to the cue or split', () => {
    const cues = ['MSSV', 'Mã số sinh viên', 'ma sv', 'student ID', 'CCCD', 'CMND', 'Số định danh', 'passport'];
    const joins = [' ', ': ', ' - ', ' của ', ' cua ', ' của #', ' của mình ', ' của mình là '];
    const ids = ['999999001', '9999999999001', '9 9 9 9 9 9 0 0 1', '999 999 001', '9999-99-9001', '99999001 0000000000001', '000000000001999999001', '9999999999999999999901'];
    const leaks = cues
      .flatMap((cue) => joins.flatMap((join) => ids.map((id) => redactPersonalData(`${cue}${join}${id} nhé`).text)))
      .filter((text) => /\d/.test(text));
    expect(leaks).toEqual([]);
  });

  it('leaves no digit of a verification code after its cue, typed in one run or in groups', () => {
    const cues = ['OTP', 'mã xác thực', 'verification code'];
    const joins = [' ', ': ', ' là ', ' is ', ' #'];
    const digits = '48291357';
    const codes = [4, 5, 6, 7, 8].flatMap((length) => {
      const code = digits.slice(0, length);
      const grouped = [2, 3, 4].filter((size) => size < length).flatMap((size) => {
        const groups = code.match(new RegExp(`\\d{1,${size}}`, 'g'))!;
        return [' ', '-', '.'].map((gap) => groups.join(gap));
      });
      return [code, ...grouped];
    });
    const leaks = cues
      .flatMap((cue) => joins.flatMap((join) => codes.map((code) => redactPersonalData(`${cue}${join}${code} nhé`).text)))
      .filter((text) => /\d/.test(text));
    expect(leaks).toEqual([]);
  });

  it('removes the whole of a password that the window after a login cue ends inside', () => {
    const secret = 'Synth3tic!Pass';
    for (let inside = 1; inside < secret.length; inside++) {
      const before = `login ${'x'.repeat(CHARS_AFTER_LOGIN_CUE - 2 - inside)} `;
      expect(redactPersonalData(`${before}${secret} ok`).text).toBe(`${before}${PLACEHOLDERS.password} ok`);
    }
  });

  it.each(['.', '!', '?'])('removes a password that starts with "%s" as the last character of the window after a login cue', (mark) => {
    const before = `login ${'x'.repeat(CHARS_AFTER_LOGIN_CUE - 3)} `;
    expect(redactPersonalData(`${before}${mark}Synth3tic#Pass ok`).text).toBe(`${before}${PLACEHOLDERS.password} ok`);
  });
});
