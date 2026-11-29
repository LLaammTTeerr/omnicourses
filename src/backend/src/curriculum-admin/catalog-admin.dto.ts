import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import { MAX_INTEGER, NAME_MAX_LENGTH } from '../common/column-limits.js';
import { ifPresent, MaxCodePoints, NullableTextField, RequiredTextField, StorableInteger, WholeNumberFieldFromZero } from '../common/field-validators.js';

const CONFIRM_IMPACT_MAX_LENGTH = 128;

export const wholeNumberOrText = (text: string): number | string => (/^[0-9]+$/.test(text) ? Number(text) : text);

export class CreateCourseDto {
  @ApiProperty({ example: 'CSC10001', description: 'Trimmed and upper-cased, then ^[A-Z0-9]{2,20}$. Cannot change later.' })
  @IsString()
  code!: string;

  @RequiredTextField({ maxLength: NAME_MAX_LENGTH })
  nameVi!: string;

  @NullableTextField({ maxLength: NAME_MAX_LENGTH })
  nameEn?: string | null;

  @ApiProperty({ minimum: 1, maximum: MAX_INTEGER })
  @IsInt()
  @Min(1)
  @StorableInteger()
  credits!: number;

  @WholeNumberFieldFromZero({ description: 'Theory periods ("LT")' })
  theoryPeriods?: number | null;

  @WholeNumberFieldFromZero({ description: 'Lab periods ("TH")' })
  labPeriods?: number | null;

  @WholeNumberFieldFromZero({ description: 'Exercise periods ("BT")' })
  exercisePeriods?: number | null;

  @WholeNumberFieldFromZero({ description: 'Project periods ("ĐT")' })
  projectPeriods?: number | null;
}

export const COURSE_FIELDS = ['nameVi', 'nameEn', 'credits', 'theoryPeriods', 'labPeriods', 'exercisePeriods', 'projectPeriods'] as const;
export type CourseField = (typeof COURSE_FIELDS)[number];

export class UpdateCourseDto {
  @ifPresent
  @RequiredTextField({ required: false, maxLength: NAME_MAX_LENGTH })
  nameVi?: string;

  @NullableTextField({ maxLength: NAME_MAX_LENGTH })
  nameEn?: string | null;

  @ApiProperty({ required: false, minimum: 1, maximum: MAX_INTEGER })
  @ifPresent
  @IsInt()
  @Min(1)
  @StorableInteger()
  credits?: number;

  @WholeNumberFieldFromZero()
  theoryPeriods?: number | null;

  @WholeNumberFieldFromZero()
  labPeriods?: number | null;

  @WholeNumberFieldFromZero()
  exercisePeriods?: number | null;

  @WholeNumberFieldFromZero()
  projectPeriods?: number | null;

  @ApiProperty({
    required: false,
    maxLength: CONFIRM_IMPACT_MAX_LENGTH,
    description:
      'The reviewVersion of a 409 impact_confirmation_required answer: confirms the change for exactly the curricula it listed. Needed whenever the course is linked to a curriculum.',
  })
  @ifPresent
  @IsString()
  @IsNotEmpty()
  @MaxCodePoints(CONFIRM_IMPACT_MAX_LENGTH)
  confirmImpact?: string;
}
