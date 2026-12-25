import { ApiProperty, IntersectionType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsIn, IsInt, IsString } from 'class-validator';
import { NAME_MAX_LENGTH } from '../common/column-limits.js';
import { CreditTotalField, ifPresent, ifSet, MaxCodePoints, NestedObject, NoNullCharacter, RequiredTextField, trimString } from '../common/field-validators.js';
import { REQUIREMENT_GROUP_KINDS, type RequirementGroupKind } from '../curriculum/curriculum-rules.js';
import { RegistrationRuleDto } from '../curriculum/curriculum.dto.js';
import { PatchType } from '../common/patch-type.js';
import { TERM_NUMBERS } from '../terms/term.js';

const MAX_PREREQUISITES = 50;
const MAX_GROUP_OPTIONS = 20;
export const MAX_OPTION_COURSES = 50;
export const OFFICIAL_NOTES_MAX_LENGTH = 2000;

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
  @RequiredTextField({ example: 'Toán học', maxLength: NAME_MAX_LENGTH, description: 'The heading as printed; unique within the curriculum' })
  name!: string;

  @ApiProperty({ enum: REQUIREMENT_GROUP_KINDS })
  @IsIn(REQUIREMENT_GROUP_KINDS)
  kind!: RequirementGroupKind;

  @ApiProperty({ type: String, nullable: true, required: false, maxLength: OFFICIAL_NOTES_MAX_LENGTH, description: 'The printed rule text' })
  @ifSet
  @Transform(trimString)
  @IsString()
  @NoNullCharacter
  @MaxCodePoints(OFFICIAL_NOTES_MAX_LENGTH)
  officialNotes?: string | null;

  @CreditTotalField('A compulsory group only: the fixed credit total it prints (ADR 0005). null clears it.')
  creditsTotal?: number | null;

  @CreditTotalField('An elective group only: the minimum credits a student takes from it (ADR 0005). null clears it.')
  creditsTotalMin?: number | null;
}

export class UpdateRequirementGroupDto extends PatchType(CreateRequirementGroupDto) {
  @ApiProperty({ description: 'Refused when the group would then store the other kind\'s credit total; clear it in the same request' })
  declare kind?: RequirementGroupKind;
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

const EXPECTED = 'What the sender read before editing. Sent and different from what is recorded: 409 `list_changed`, nothing is changed. Left out: replaced whatever it is.';

export class ExpectedPrerequisitesDto {
  @ApiProperty({ type: [String], nullable: true, required: false, description: EXPECTED })
  @ifSet
  @IsArray()
  @ArrayMaxSize(MAX_PREREQUISITES)
  @IsString({ each: true })
  expected?: string[] | null;
}

export class SetPrerequisitesDto extends ExpectedPrerequisitesDto {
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

export class ExpectedTermsDto {
  @ApiProperty({ type: [Number], nullable: true, required: false, description: EXPECTED })
  @ifSet
  @IsArray()
  @IsInt({ each: true })
  expected?: number[] | null;
}

export class SetOfferingTermsDto extends ExpectedTermsDto {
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

export class ExpectedRegistrationRuleDto {
  @ApiProperty({ type: RegistrationRuleDto, nullable: true, required: false, description: EXPECTED })
  @ifSet
  @NestedObject(() => RegistrationRuleDto, 'expected must be a registration rule or null')
  expected?: RegistrationRuleDto | null;
}

export class SetRegistrationRuleDto extends IntersectionType(RegistrationRuleDto, ExpectedRegistrationRuleDto) {}

export class CourseRegistrationRuleDto {
  @ApiProperty({ example: 'CS468' })
  courseCode!: string;

  @ApiProperty({ type: RegistrationRuleDto, nullable: true, description: 'The recorded rule; null once cleared (no rule)' })
  registrationRule!: RegistrationRuleDto | null;
}

export class SetGroupOptionsDto {
  @ApiProperty({
    type: 'array',
    items: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: MAX_OPTION_COURSES },
    maxItems: MAX_GROUP_OPTIONS,
    example: [['CS468'], ['CS469', 'CS470']],
    description:
      'Every option of the group, in order, each the courses that together meet it (ADR 0022); replaces the recorded options. [] records none. Codes are trimmed and upper-cased, each once in an option, and must be courses the group links.',
  })
  @IsArray()
  @ArrayMaxSize(MAX_GROUP_OPTIONS)
  @ArrayNotEmpty({ each: true })
  options!: unknown[][];

  @ApiProperty({ type: 'array', items: { type: 'array', items: { type: 'string' } }, required: false, description: EXPECTED })
  @ifPresent
  @IsArray()
  @IsArray({ each: true })
  expected?: string[][];
}

export class GroupOptionsDto {
  @ApiProperty({ format: 'uuid' })
  requirementGroupId!: string;

  @ApiProperty({ type: 'array', items: { type: 'array', items: { type: 'string' } }, example: [['CS468'], ['CS469', 'CS470']], description: 'In order; the codes of each option sorted' })
  options!: string[][];
}
