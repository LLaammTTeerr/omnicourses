import { BadRequestException, PayloadTooLargeException, UnsupportedMediaTypeException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { ApiErrorDto, codedError, conflict, type FieldErrorDto, FieldErrorValuesDto, ValidationFailedDto } from '../common/api-errors.js';
import { COMMON_ERROR_CODES } from '../common/error-codes.js';
import { CURRICULUM_ADMIN_ERROR_CODES } from './admin-error-codes.js';
import type { ImportColumnRule, ImportRowRule } from './import-row-rules.js';
import { REFERENCES } from './references.js';

export class PrerequisiteCycleDto extends ValidationFailedDto {
  @ApiProperty({ enum: [CURRICULUM_ADMIN_ERROR_CODES.prerequisiteCycle], example: CURRICULUM_ADMIN_ERROR_CODES.prerequisiteCycle })
  declare code: string;

  @ApiProperty({ type: [String], example: ['ZZ101', 'ZZ201', 'ZZ101'], description: 'The cycle, from the edited course back to it: each code requires the next' })
  cycle!: string[];
}

export class ReferencedItemDto extends ApiErrorDto {
  @ApiProperty({ type: [String], description: 'What still needs the item, in words' })
  references!: string[];
}

export class AffectedCurriculumDto {
  @ApiProperty({ format: 'uuid' })
  curriculumId!: string;

  @ApiProperty({ example: 'APCS2024' })
  curriculumCode!: string;

  @ApiProperty({ example: 'APCS' })
  programCode!: string;

  @ApiProperty({ example: 2024 })
  cohortYear!: number;
}

export class ImpactConfirmationDto extends ApiErrorDto {
  @ApiProperty({ type: [AffectedCurriculumDto], description: 'Every curriculum that links the course and will read the new values' })
  affectedCurricula!: AffectedCurriculumDto[];

  @ApiProperty({ description: 'Send it back as `confirmImpact` to apply exactly this change to exactly these curricula' })
  reviewVersion!: string;
}

export class ImportRowErrorDto {
  @ApiProperty({ example: 3, description: 'The logical CSV record, counting the header as record 1: the row number in a spreadsheet. A blank line is not a record. For malformed quoting: the record where reading stopped.' })
  record!: number;

  @ApiProperty({ type: String, nullable: true, example: 'credits', description: 'The CSV column, or null when the whole record is wrong' })
  field!: string | null;

  @ApiProperty({
    example: 'min',
    description:
      'The name of the rule that failed, stable for a screen to word: a field rule of `fieldErrors` (`isNotEmpty`, `isInt`, `min`, `storableInteger`, `maxCodePoints`, `isCourseCode`…) or one only the import has: ' +
      '`csvHeader`, `csvClosingQuote`, `csvOpeningQuote`, `csvQuoteNotClosed`, `csvMalformed`, `fieldCount`, `duplicateCourse`, `duplicateLink`, `unknownGroup`, `notInCatalog`',
  })
  rule!: string;

  @ApiProperty({ type: FieldErrorValuesDto, description: 'The values the rule names; empty for a rule with none' })
  values!: FieldErrorValuesDto;

  @ApiProperty({ example: 'must be an integer number', description: 'The English sentence, for a client that does not word the rule' })
  message!: string;
}

export const rowError = (record: number, field: string | null, rule: ImportRowRule | ImportColumnRule, message: string, values: FieldErrorValuesDto = {}): ImportRowErrorDto => ({
  record,
  field,
  rule,
  values,
  message,
});

export const columnError = (record: number, field: string, failed: FieldErrorDto, message: string): ImportRowErrorDto => ({ record, field, rule: failed.rule, values: failed.values, message });

export class ImportRejectedDto extends ValidationFailedDto {
  @ApiProperty({ type: [ImportRowErrorDto], required: false, description: 'Present when a CSV file is refused: where it is wrong. Absent for a malformed request body.' })
  errors?: ImportRowErrorDto[];
}

export const prerequisiteCycle = (cycle: string[]) =>
  codedError(BadRequestException, 400, CURRICULUM_ADMIN_ERROR_CODES.prerequisiteCycle, `Prerequisite cycle: ${cycle.join(' → ')}`, { before: { cycle } });

export const importRejected = (message: string, errors: ImportRowErrorDto[]) => codedError(BadRequestException, 400, COMMON_ERROR_CODES.validationFailed, message, { after: { errors } });

export const payloadTooLarge = (message: string) => codedError(PayloadTooLargeException, 413, COMMON_ERROR_CODES.payloadTooLarge, message);

export const compressedBody = () =>
  codedError(UnsupportedMediaTypeException, 415, CURRICULUM_ADMIN_ERROR_CODES.unsupportedContentEncoding, 'The import routes do not accept a compressed request body');

export const referencedItem = (message: string, references: string[]) => conflict(CURRICULUM_ADMIN_ERROR_CODES.referencedItem, message, { references });

export const duplicateInternship = (internship: string) =>
  conflict(CURRICULUM_ADMIN_ERROR_CODES.duplicateInternship, `${internship} is already the internship of this curriculum; clear that first`, {
    references: [REFERENCES.internship(internship)],
  });

