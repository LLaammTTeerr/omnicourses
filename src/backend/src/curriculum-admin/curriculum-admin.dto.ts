import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsIn, IsInt, IsString, Min } from 'class-validator';
import { NAME_MAX_LENGTH } from '../common/column-limits.js';
import { ifPresent, ifSet, MaxCodePoints, NoNullCharacter, RequiredTextField } from '../common/field-validators.js';
import { REQUIREMENT_GROUP_KINDS, type RequirementGroupKind } from '../curriculum/curriculum-rules.js';
import { TERM_NUMBERS } from '../terms/term.js';
import { MAX_INTEGER, StorableInteger } from './catalog-admin.dto.js';

const MAX_PREREQUISITES = 50;
export const OFFICIAL_NOTES_MAX_LENGTH = 2000;

export const CreditTotalField = (description: string) =>
  applyDecorators(
    ApiProperty({ type: 'integer', nullable: true, required: false, minimum: 0, maximum: MAX_INTEGER, description }),
    ifSet,
    IsInt(),
    Min(0),
    StorableInteger(),
  );

class AdminCurriculumDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'APCS2024' })
  code!: string;

  @ApiProperty({ example: 2024 })
  cohortYear!: number;
}

export class AdminProgramDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'APCS' })
  code!: string;

  @ApiProperty()
  nameVi!: string;

  @ApiProperty({ type: [AdminCurriculumDto], description: 'Its cohorts, oldest first' })
  curricula!: AdminCurriculumDto[];
}

export class AdminProgramListDto {
  @ApiProperty({ type: [AdminProgramDto], description: 'The programs the caller holds a program-administrator grant for, by code' })
  programs!: AdminProgramDto[];
}

export class CreateRequirementGroupDto {
  @RequiredTextField({ example: 'Kiến thức Math', maxLength: NAME_MAX_LENGTH, description: 'The heading as printed; unique within the curriculum' })
  name!: string;

  @ApiProperty({ enum: REQUIREMENT_GROUP_KINDS })
  @IsIn(REQUIREMENT_GROUP_KINDS)
  kind!: RequirementGroupKind;

  @ApiProperty({ type: String, nullable: true, required: false, maxLength: OFFICIAL_NOTES_MAX_LENGTH, description: 'The printed rule text' })
  @ifSet
  @IsString()
  @NoNullCharacter
  @MaxCodePoints(OFFICIAL_NOTES_MAX_LENGTH)
  officialNotes?: string | null;

  @CreditTotalField('A compulsory group only: the fixed credit total it prints (ADR 0005). null clears it.')
  creditsTotal?: number | null;

  @CreditTotalField('An elective group only: the minimum credits a student takes from it (ADR 0005). null clears it.')
  creditsTotalMin?: number | null;
}

export class UpdateRequirementGroupDto {
  @ifPresent
  @RequiredTextField({ required: false, maxLength: NAME_MAX_LENGTH })
  name?: string;

  @ApiProperty({ enum: REQUIREMENT_GROUP_KINDS, required: false, description: 'Refused when the group would then store the other kind\'s credit total; clear it in the same request' })
  @ifPresent
  @IsIn(REQUIREMENT_GROUP_KINDS)
  kind?: RequirementGroupKind;

  @ApiProperty({ type: String, nullable: true, required: false, maxLength: OFFICIAL_NOTES_MAX_LENGTH })
  @ifSet
  @IsString()
  @NoNullCharacter
  @MaxCodePoints(OFFICIAL_NOTES_MAX_LENGTH)
  officialNotes?: string | null;

  @CreditTotalField('A compulsory group only: the fixed credit total it prints (ADR 0005). null clears it.')
  creditsTotal?: number | null;

  @CreditTotalField('An elective group only: the minimum credits a student takes from it (ADR 0005). null clears it.')
  creditsTotalMin?: number | null;
}

export class RequirementGroupAdminDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  curriculumId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: REQUIREMENT_GROUP_KINDS })
  kind!: RequirementGroupKind;

  @ApiProperty({ type: String, nullable: true })
  officialNotes!: string | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Set on a compulsory group only; null: not recorded' })
  creditsTotal!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Set on an elective group only; null: no minimum recorded' })
  creditsTotalMin!: number | null;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}

export class SetPrerequisitesDto {
  @ApiProperty({
    type: [String],
    example: ['CSC10001'],
    description: 'Every course that must be passed first; [] records "none". Codes are trimmed and upper-cased, then must be courses of this curriculum.',
  })
  @IsArray()
  @ArrayMaxSize(MAX_PREREQUISITES)
  @IsString({ each: true })
  prerequisites!: string[];
}

export class PrerequisitesDto {
  @ApiProperty({ example: 'CSC10002' })
  courseCode!: string;

  @ApiProperty({ type: [String], nullable: true, description: 'Sorted; null once cleared (not recorded)' })
  prerequisites!: string[] | null;
}

export class SetOfferingTermsDto {
  @ApiProperty({ type: [Number], example: [1, 3], description: 'Term numbers 1, 2 or 3 (ADR 0009, ADR 0012); at least one, no repeats' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsInt({ each: true })
  @IsIn(TERM_NUMBERS, { each: true })
  terms!: number[];
}

export class OfferingTermsDto {
  @ApiProperty({ example: 'CSC10002' })
  courseCode!: string;

  @ApiProperty({ type: [Number], nullable: true, description: 'Ascending; null once cleared (not recorded)' })
  terms!: number[] | null;
}
