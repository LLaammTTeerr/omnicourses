import { ApiProperty, IntersectionType, OmitType } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import { MAX_INTEGER, NAME_MAX_LENGTH } from '../common/column-limits.js';
import { PatchType } from '../common/patch-type.js';
import { fieldsOf, ifPresent, MaxCodePoints, NullableTextField, RequiredTextField, StorableInteger, WholeNumberFieldFromZero } from '../common/field-validators.js';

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

  @WholeNumberFieldFromZero('Theory periods ("LT")')
  theoryPeriods?: number | null;

  @WholeNumberFieldFromZero('Lab periods ("TH")')
  labPeriods?: number | null;

  @WholeNumberFieldFromZero('Exercise periods ("BT")')
  exercisePeriods?: number | null;

  @WholeNumberFieldFromZero('Project periods ("ĐT")')
  projectPeriods?: number | null;
}

export const COURSE_FIELDS = fieldsOf<Omit<CreateCourseDto, 'code'>>({ nameVi: true, nameEn: true, credits: true, theoryPeriods: true, labPeriods: true, exercisePeriods: true, projectPeriods: true });
export type CourseField = (typeof COURSE_FIELDS)[number];

class ConfirmImpactDto {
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

export class UpdateCourseDto extends IntersectionType(PatchType(OmitType(CreateCourseDto, ['code'] as const)), ConfirmImpactDto) {}
