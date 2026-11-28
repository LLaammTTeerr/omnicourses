import { ApiProperty } from '@nestjs/swagger';
import { buildMessage, IsInt, IsNotEmpty, IsString, Min, ValidateBy } from 'class-validator';
import { NAME_MAX_LENGTH } from '../common/column-limits.js';
import { ifPresent, ifSet, MaxCodePoints, NullableTextField, RequiredTextField } from '../common/field-validators.js';

export const CONFIRM_IMPACT_MAX_LENGTH = 128;

export const MAX_INTEGER = 2_147_483_647;

export const StorableInteger = () =>
  ValidateBy({
    name: 'storableInteger',
    validator: {
      validate: (value: unknown) => !Number.isInteger(value) || (value as number) <= MAX_INTEGER,
      defaultMessage: buildMessage((eachPrefix) => `${eachPrefix}$property must not be greater than ${MAX_INTEGER}`),
    },
  });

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

  @ApiProperty({ type: Number, nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER, description: 'Theory periods ("LT")' })
  @ifSet
  @IsInt()
  @Min(0)
  @StorableInteger()
  theoryPeriods?: number | null;

  @ApiProperty({ type: Number, nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER, description: 'Lab periods ("TH")' })
  @ifSet
  @IsInt()
  @Min(0)
  @StorableInteger()
  labPeriods?: number | null;

  @ApiProperty({ type: Number, nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER, description: 'Exercise periods ("BT")' })
  @ifSet
  @IsInt()
  @Min(0)
  @StorableInteger()
  exercisePeriods?: number | null;

  @ApiProperty({ type: Number, nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER, description: 'Project periods ("ĐT")' })
  @ifSet
  @IsInt()
  @Min(0)
  @StorableInteger()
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

  @ApiProperty({ type: Number, nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER })
  @ifSet
  @IsInt()
  @Min(0)
  @StorableInteger()
  theoryPeriods?: number | null;

  @ApiProperty({ type: Number, nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER })
  @ifSet
  @IsInt()
  @Min(0)
  @StorableInteger()
  labPeriods?: number | null;

  @ApiProperty({ type: Number, nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER })
  @ifSet
  @IsInt()
  @Min(0)
  @StorableInteger()
  exercisePeriods?: number | null;

  @ApiProperty({ type: Number, nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER })
  @ifSet
  @IsInt()
  @Min(0)
  @StorableInteger()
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
