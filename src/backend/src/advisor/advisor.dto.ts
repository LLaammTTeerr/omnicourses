import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsNotEmpty, IsString, MaxLength, ValidateNested } from 'class-validator';
import { validationFailed } from '../common/api-errors.js';
import { type AdvisorOutcome, type AnswerReason, type SegmentKind } from './advisor-answer.js';
import { PROMPT_VERSION, type AdvisorLanguage } from './advisor-prompt.js';
import { cleanInput } from './retrieval/text.js';

export const ADVISOR_LIMITS = {
  messages: 20,
  userMessageLength: 2000,
  assistantMessageLength: 4000,
  totalLength: 24_000,
} as const;

export class AdvisorMessageDto {
  @ApiProperty({ enum: ['user', 'assistant'] })
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @ApiProperty({ maxLength: ADVISOR_LIMITS.assistantMessageLength, description: `At most ${ADVISOR_LIMITS.userMessageLength} characters in a user message` })
  @IsString()
  @IsNotEmpty()
  @MaxLength(ADVISOR_LIMITS.assistantMessageLength)
  content!: string;
}

export class AskDto {
  @ApiProperty({ enum: ['vi', 'en'], description: 'The UI language; the answer is in it. Clause text stays Vietnamese.' })
  @IsIn(['vi', 'en'])
  language!: AdvisorLanguage;

  @ApiProperty({
    type: [AdvisorMessageDto],
    minItems: 1,
    maxItems: ADVISOR_LIMITS.messages,
    description: 'The conversation so far, oldest first, ending with the student’s question. The server stores none of it.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ADVISOR_LIMITS.messages)
  @ValidateNested({ each: true })
  @Type(() => AdvisorMessageDto)
  messages!: AdvisorMessageDto[];
}

export function checkConversation(dto: AskDto): void {
  if (dto.messages.at(-1)?.role !== 'user') throw validationFailed('The last message must be the student’s question');
  const cleaned = dto.messages.map((m) => ({ role: m.role, content: cleanInput(m.content) }));
  if (cleaned.some((m) => !m.content.trim())) throw validationFailed('A message has no visible text');
  if (cleaned.some((m) => m.role === 'user' && m.content.length > ADVISOR_LIMITS.userMessageLength)) {
    throw validationFailed(`A question has at most ${ADVISOR_LIMITS.userMessageLength} characters`);
  }
  if (cleaned.some((m) => m.role === 'assistant' && m.content.length > ADVISOR_LIMITS.assistantMessageLength)) {
    throw validationFailed(`An earlier answer has at most ${ADVISOR_LIMITS.assistantMessageLength} characters`);
  }
  if (cleaned.reduce((sum, m) => sum + m.content.length, 0) > ADVISOR_LIMITS.totalLength) {
    throw validationFailed('The conversation is too long; start a new one');
  }
}

export class AdvisorConsentDto {
  @ApiProperty()
  consented!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'When the student consented; null without consent' })
  consentedAt!: string | null;
}

export class AdvisorCitationDto {
  @ApiProperty({ example: 'qd-1175-2021/d7/k2/b', description: 'The passage id' })
  id!: string;

  @ApiProperty({ example: 'Điều 7.2.b', description: 'The citation as a student reads it' })
  label!: string;

  @ApiProperty({ example: 'QĐ 1175/QĐ-KHTN', description: 'The document' })
  document!: string;

  @ApiProperty({ type: [Number], description: 'Printed page numbers' })
  pages!: number[];
}

export class AdvisorGuideLinkDto {
  @ApiProperty({ example: 'grades-and-transcript', description: 'The published guide; the screen links `/guides/{id}`' })
  id!: string;

  @ApiProperty({ example: 1, description: 'The published version the title comes from' })
  version!: number;

  @ApiProperty({ description: 'The guide was last checked on the portal more than six months ago; show the same warning the guide page shows' })
  outOfDate!: boolean;
}

export class AdvisorPlanRefDto {
  @ApiProperty({ example: 1, description: 'The plan’s place among the student’s plans, oldest first: the screen shows “Plan 1” when the plan is gone' })
  number!: number;

  @ApiProperty({ format: 'uuid', description: 'The plan (`GET /plans`); the screen shows the name the student gave it' })
  planId!: string;
}

export class AdvisorSegmentDto {
  @ApiProperty({
    enum: ['engine', 'passage', 'guide', 'explanation', 'notice'],
    description:
      '`engine`: a fact about a course, the student’s record or the rule engine’s result, written by the server in fixed wording. ' +
      '`passage`: a regulation or handbook passage, word for word (Vietnamese); render it as plain text, never as HTML or auto-linked, since the handbook prints some non-HCMUS links. ' +
      '`guide`: a published OmniCourse guide the model found with `find_guide`; `text` is the guide’s own title, and `guide` says which guide to link. ' +
      '`explanation`: the only model-written text; render it next to `badge`. `notice`: a fixed server text (refusal, redaction, “could not check”).',
  })
  kind!: SegmentKind;

  @ApiProperty({
    description:
      'Plain text, for every kind: render it as text (a text node, `{{ }}` in Vue), never as HTML or Markdown, and never auto-linked. ' +
      'An `engine` segment carries catalogue and engine strings (course and group names, condition descriptions, plan messages) as one line with ' +
      'control, bidi and zero-width characters removed; `<`, `>` and `&` are kept as typed, not escaped. A `passage` keeps its line breaks.',
  })
  text!: string;

  @ApiProperty({ type: AdvisorCitationDto, nullable: true, description: 'The passage a `passage` segment shows; null for the other kinds' })
  citation!: AdvisorCitationDto | null;

  @ApiProperty({ type: AdvisorGuideLinkDto, required: false, description: 'Present on a `guide` segment only' })
  guide?: AdvisorGuideLinkDto;

  @ApiProperty({
    type: [AdvisorPlanRefDto],
    required: false,
    description:
      'Present on an `engine` segment about plans: the plans it is about. `text` never names a plan, because a plan name is free text the student typed ' +
      'and the text goes back to the model as history; the screen shows each plan’s name beside the text.',
  })
  plans?: AdvisorPlanRefDto[];
}

export class AdvisorAnswerDto {
  @ApiProperty({
    enum: ['answered', 'partial', 'replaced', 'off_topic', 'needs_consent'],
    description:
      '`answered`: everything the model picked was checked and is shown. `partial`: something was dropped (an unknown id, the explanation, a refusal notice that ' +
      'contradicted what is shown, or facts from the record after consent was withdrawn), the rest is shown. ' +
      '`replaced`: nothing could be checked, or the model called too many tools; a fixed notice and the passages retrieved for the question are shown. ' +
      '`off_topic`, `needs_consent`: a fixed reply without a model call.',
  })
  outcome!: AdvisorOutcome;

  @ApiProperty({ type: [AdvisorSegmentDto], description: 'The answer, in order: notices (redaction, refusal), engine facts, passages, guides, a notice when no published guide matched, then the explanation, or a last notice that it was withheld' })
  segments!: AdvisorSegmentDto[];

  @ApiProperty({
    example: 'AI explanation, not an official decision; your audit is the source',
    description: 'Always present, in the request language. The screen must show it with every answer (ADR 0016).',
  })
  badge!: string;

  @ApiProperty({ type: [String], description: 'Fixed codes for what was dropped and why; never content' })
  reasons!: AnswerReason[];

  @ApiProperty({ example: PROMPT_VERSION, description: 'The system prompt the answer ran against' })
  promptVersion!: string;
}
