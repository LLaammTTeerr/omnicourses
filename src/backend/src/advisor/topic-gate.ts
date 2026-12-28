import type { ClauseHit, ClauseIndex } from './retrieval/clause-index.js';
import { type Token, tokens } from './retrieval/text.js';

export const RELEVANCE_THRESHOLD = 10.4;

export const FOLLOW_UP_MAX_LENGTH = 120;

const TOPIC_SEARCH_HITS = 5;
const HITS_KEPT_WITHOUT_MATCH = 3;

const SELF = new Set(['toi', 'minh', 'em', 'to', 'tao', 'i', 'me', 'my', 'mine', 'im', 'ive']);
const RECORD_PHRASES = /\b(diem|tin chi|mon|hoc phan|hoc ky|ky (nay|sau|toi|truoc|he)|tot nghiep|ra truong|lo trinh|ke hoach|chuong trinh|bang diem|tich luy|tien quyet|hoc lai|cai thien|khoa luan|thuc tap|nganh|khoa hoc|hoc luc|ket qua hoc tap)\b/;
const RECORD_WORDS = new Set([
  'gpa', 'dtb',
  'grade', 'grades', 'gpa', 'credit', 'credits', 'course', 'courses', 'class', 'classes', 'subject', 'subjects', 'term', 'terms', 'semester', 'semesters',
  'graduate', 'graduation', 'graduating', 'plan', 'plans', 'roadmap', 'transcript', 'record', 'audit', 'retake', 'prerequisite', 'prerequisites',
  'requirement', 'requirements', 'program', 'programme', 'major', 'cohort', 'thesis', 'internship', 'schedule',
]);
const STUDY_TOPICS = [
  /\b(?:tin|credits)\b(?! (?:dung|hieu|nhiem|nguong|do|nhan|tuc)\b)/,
  /\b(?:mon|hoc phan|courses|classes|subjects)\b/,
  /\b(?:hoc k[yi]|hk|k[yi] (?:nay|sau|toi|truoc|he)|semesters?|terms|(?:this|next|last) term)\b/,
  /\b(?:tot nghiep|ra truong|graduate|graduating|graduation)\b/,
  /\b(?:gpa|dtb|diem trung binh|tich luy)\b/,
  /\b(?:lo trinh|tien do|study plan|roadmap)\b/,
];
const STUDY_PROGRESS = /\b(?:bao nhieu|bn|may|con|thieu|du|no|rot|truot|hoc|loi|left|remaining|missing|failed|so far)\b/;
const STUDY_WORDS_AS_WRITTEN = new Map([['mon', 'môn'], ['tin', 'tín'], ['con', 'còn'], ['no', 'nợ'], ['du', 'đủ'], ['may', 'mấy']]);
const TOPICS_THAT_NEED_NO_PROGRESS_WORD = 2;
const ANOTHER_PERSON = /\b(?:his|her|their|(?:ban|anh|chi|co) ay)\b/;
const PASS_FAIL_WORDS = new Set(['pass', 'passed', 'passing', 'fail', 'failed', 'failing', 'rot', 'truot']);
const PASS_WORDS_AS_WRITTEN = new Set(['đậu', 'qua']);
export const COURSE_CODE = /(?<![A-Za-z0-9])(?:[A-Za-z]{2,4}\d{3,5}|[A-Z]{2,4}\s\d{3,5})(?![A-Za-z0-9])/;
const COURSE_CODES = new RegExp(COURSE_CODE.source, 'g');
const PASS_OR_FAIL = 'passorfail';
const OWN_GPA_EN = /\b(?:what(?: is| s| was)?|(?:tell|show|give) me) my(?: \w+){0,3} gpa\b/;
const OWN_GRADES_EN = /\b(?:what are|(?:tell|show|give) me|list) my(?: \w+){0,2} (?:grades|marks|results|scores)\b/;
const OWN_RESULT_VI = /\b(?:gpa|dtb|diem trung binh|diem|hoc luc|ket qua hoc tap)(?: \w+){0,4} (?:cua (?:toi|minh|em|to)|toi|minh|em)(?: (?:la|hien tai|hien nay|bay gio|hien gio)){0,2} (?:bao nhieu|the nao|ra sao)(?: (?:vay|a|nhi))?$/;
const GPA_CHANGE_WORDS = /\b(?:improve|improving|raise|raising|increase|increasing|boost|affect|affects|count|counts|retake|retaking|cai thien|nang|anh huong|tang)\b/;
const OWN_PASS_OR_FAIL_EN = new RegExp(String.raw`\b(?:did|have|has|am|was) i(?: (?:already|ever|really)){0,2} ${PASS_OR_FAIL}\b`);
const OWN_PASS_OR_FAIL_VI = new RegExp(String.raw`\b(?:toi|minh|em)(?: (?:da|co|bi)){0,2} ${PASS_OR_FAIL}(?: (?:mon|hoc phan|nay|do|kia|[a-z]{2,4} \d{3,5})){0,3} (?:chua|nao|khong)$`);
const COURSE_WORDS = /\b(?:course|courses|class|classes|subject|subjects|mon|hoc phan)\b/;
const ANY_COURSE_WORDS = /\b(?:anything|something|any)\b/;
const CALCULATION_WORDS = /\b(?:calculate|calculated|calculation|compute|computed|tinh)\b/;

export type GateDecision =
  | 'answer'
  | 'off_topic'
  | 'needs_consent';

export interface GateResult {
  decision: GateDecision;
  regulationMatch: boolean;
  recordIntent: boolean;
  courseIntent: boolean;
  relevance: number;
  hits: ClauseHit[];
}

const isPassOrFail = (t: Token): boolean => PASS_FAIL_WORDS.has(t.folded) || PASS_WORDS_AS_WRITTEN.has(t.raw);

export const courseCodesIn = (text: string): string[] => [...new Set((text.match(COURSE_CODES) ?? []).map((code) => code.replace(/\s/g, '').toUpperCase()))];

export const courseCodesAsked = (userTurns: readonly string[]): string[] => courseCodesIn(userTurns.at(-1) ?? '');

const namesCataloguedCourse = (question: string, catalogued: ReadonlySet<string>): boolean => courseCodesIn(question).some((code) => catalogued.has(code));

function studyWord({ raw, folded }: Token): string {
  const asWritten = STUDY_WORDS_AS_WRITTEN.get(folded) ?? raw;
  return raw === folded || raw === asWritten ? folded : raw;
}

function asksOwnStudies(question: string): boolean {
  const text = tokens(question).map(studyWord).join(' ');
  if (ANOTHER_PERSON.test(text)) return false;
  const topics = STUDY_TOPICS.filter((topic) => topic.test(text)).length;
  return topics >= TOPICS_THAT_NEED_NO_PROGRESS_WORD || (topics > 0 && STUDY_PROGRESS.test(text));
}

export function hasRecordIntent(question: string, catalogued: ReadonlySet<string>): boolean {
  const toks = tokens(question);
  const ws = toks.map((t) => t.folded);
  const passOrFailCourse = namesCataloguedCourse(question, catalogued) && toks.some(isPassOrFail);
  return ws.some((w) => SELF.has(w)) && (passOrFailCourse || ws.some((w) => RECORD_WORDS.has(w)) || RECORD_PHRASES.test(ws.join(' ')));
}

function asksOwnResult(question: string, catalogued: ReadonlySet<string>): boolean {
  const text = tokens(question).map((t) => (isPassOrFail(t) ? PASS_OR_FAIL : t.folded)).join(' ');
  if (CALCULATION_WORDS.test(text)) return false;
  const namesCourse = namesCataloguedCourse(question, catalogued) || COURSE_WORDS.test(text) || ANY_COURSE_WORDS.test(text);
  const asksGpa = (OWN_GPA_EN.test(text) || OWN_GRADES_EN.test(text) || OWN_RESULT_VI.test(text)) && !GPA_CHANGE_WORDS.test(text);
  return asksGpa || (OWN_PASS_OR_FAIL_EN.test(text) && namesCourse) || OWN_PASS_OR_FAIL_VI.test(text);
}

export function gate(index: ClauseIndex, userTurns: string[], consented: boolean, catalogued: ReadonlySet<string>): GateResult {
  const last = userTurns.at(-1) ?? '';
  const previous = userTurns.at(-2);
  let search = index.search(last, TOPIC_SEARCH_HITS);
  let relevance = search.coverage * (search.hits[0]?.score ?? 0);
  if (relevance < RELEVANCE_THRESHOLD && previous !== undefined && last.length <= FOLLOW_UP_MAX_LENGTH) {
    const joined = index.search(`${previous}\n${last}`, TOPIC_SEARCH_HITS);
    const joinedRelevance = joined.coverage * (joined.hits[0]?.score ?? 0);
    if (joinedRelevance >= RELEVANCE_THRESHOLD) {
      search = joined;
      relevance = joinedRelevance;
    }
  }
  const regulationMatch = relevance >= RELEVANCE_THRESHOLD;
  const ownResult = asksOwnResult(last, catalogued);
  const recordIntent = ownResult || hasRecordIntent(last, catalogued) || asksOwnStudies(last);
  const courseIntent = namesCataloguedCourse(last, catalogued);
  const needsRecord = ownResult || (!regulationMatch && recordIntent);
  let decision: GateDecision = 'answer';
  if (!regulationMatch && !recordIntent && !courseIntent) decision = 'off_topic';
  else if (needsRecord && !consented) decision = 'needs_consent';
  return { decision, regulationMatch, recordIntent, courseIntent, relevance, hits: regulationMatch ? search.hits : search.hits.slice(0, HITS_KEPT_WITHOUT_MATCH) };
}
