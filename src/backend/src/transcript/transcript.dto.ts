import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDate, IsDefined, IsIn, IsInt, IsString, Matches, Max, Min, MinLength, ValidateBy, ValidateIf, ValidateNested } from 'class-validator';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import { ifSet, IsNumberRoundedTo, MaxCodePoints, NoNullCharacter, trimString } from '../common/field-validators.js';
import { TermDto } from '../terms/term.dto.js';
import { NAME_MAX_LENGTH } from '../common/column-limits.js';
import { TRANSCRIPT_RESULTS, TranscriptEntry, TranscriptResult } from './transcript-entry.js';

export const MAX_TRANSCRIPT_ROWS = 300;
const MAX_ROW_CREDITS = 30;
const MAX_GRADE = 10;
const GRADE_DECIMAL_PLACES = 1;

class TranscriptRowDto implements TranscriptEntry {
  @ApiProperty({ example: 'CSC10001' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Matches(COURSE_CODE_PATTERN, { message: 'courseCode must be 2–20 letters or digits' })
  courseCode!: string;

  @ApiProperty({ example: 'Introduction to Programming', maxLength: NAME_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @NoNullCharacter
  @MinLength(1)
  @MaxCodePoints(NAME_MAX_LENGTH)
  courseName!: string;

  @ApiProperty({ example: 4, minimum: 0, maximum: MAX_ROW_CREDITS })
  @IsInt()
  @Min(0)
  @Max(MAX_ROW_CREDITS)
  credits!: number;

  @ApiProperty({
    enum: TRANSCRIPT_RESULTS,
    example: 'graded',
    description: 'graded: the grade is set. in_progress (UC-02 A3), exempt, pass, fail: no grade.',
  })
  @IsIn(TRANSCRIPT_RESULTS)
  result!: TranscriptResult;

  @ApiProperty({ type: Number, nullable: true, required: false, maximum: MAX_GRADE, example: 8.5, description: '10-point scale, one decimal. Required when result is graded; null otherwise.' })
  @ValidateIf((row: TranscriptRowDto) => row.result === 'graded' || (row.grade !== null && row.grade !== undefined))
  @IsNumberRoundedTo(GRADE_DECIMAL_PLACES)
  @Min(0)
  @Max(MAX_GRADE)
  @ValidateBy({
    name: 'nullUnlessGraded',
    validator: {
      validate: (_grade, args) => {
        const { result } = args?.object as TranscriptRowDto;
        return result === 'graded' || !(TRANSCRIPT_RESULTS as readonly unknown[]).includes(result);
      },
      defaultMessage: () => 'grade must be null unless result is graded',
    },
  })
  grade: number | null = null;

  @ApiProperty({ type: TermDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => TermDto)
  term!: TermDto;
}

export class TranscriptRowsDto {
  @ApiProperty({ type: [TranscriptRowDto], maxItems: MAX_TRANSCRIPT_ROWS, description: `The whole transcript, at most ${MAX_TRANSCRIPT_ROWS} rows. A retaken course has one row per attempt.` })
  @IsArray()
  @ArrayMaxSize(MAX_TRANSCRIPT_ROWS)
  @ValidateNested({ each: true })
  @Type(() => TranscriptRowDto)
  rows!: TranscriptRowDto[];
}

export class TranscriptDto extends TranscriptRowsDto {
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'When these rows were saved; null when none is. Send it back as `expectedUpdatedAt` with the next save.' })
  updatedAt!: Date | null;
}

export class SaveTranscriptDto extends TranscriptRowsDto {
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    required: false,
    description: 'The `updatedAt` of the copy of the transcript these rows were edited from, null for an empty copy. A transcript saved since then is refused with 409 `transcript_changed`. Left out: the rows replace whatever is saved.',
  })
  @ifSet
  @Type(() => Date)
  @IsDate()
  expectedUpdatedAt?: Date | null;
}
