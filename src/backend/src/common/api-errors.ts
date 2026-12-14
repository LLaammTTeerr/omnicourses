import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, NotFoundException, UnauthorizedException, UnsupportedMediaTypeException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { COMMON_ERROR_CODES } from './error-codes.js';

export class ApiErrorDto {
  @ApiProperty({ example: 409 })
  statusCode!: number;

  @ApiProperty({ example: 'referenced_item' })
  code!: string;

  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], description: 'English text for the developer; the screen words its own message from `code`' })
  message!: string | string[];
}

export class FieldErrorValuesDto {
  @ApiProperty({ required: false, example: 1, description: 'The smallest value allowed (rule `min`)' })
  min?: number;

  @ApiProperty({ required: false, example: 255, description: 'The largest value, number of characters or number of items allowed (rules `max`, `storableInteger`, `maxCodePoints`, `arrayMaxSize`)' })
  max?: number;

  @ApiProperty({ required: false, type: 'array', items: { oneOf: [{ type: 'string' }, { type: 'number' }] }, example: ['compulsory', 'elective'], description: 'The values allowed (rule `isIn`)' })
  allowed?: (string | number)[];

  @ApiProperty({ required: false, example: 'ZZ 101', description: 'The value that was refused, or the date the field holds (rules `isCourseCode`, `endsBeforeStart`, `startsOutsideAcademicYear`, `toBeforeFrom`)' })
  value?: string;

  @ApiProperty({ required: false, example: '2026-09-07', description: 'The date the value is compared with: `startsOn` for `endsBeforeStart`, `from` for `toBeforeFrom`' })
  against?: string;

  @ApiProperty({ required: false, type: [String], example: ['CS101'], description: 'The course codes the rule names (rules `prerequisiteRepeated`, `prerequisiteOutsideCurriculum`)' })
  codes?: string[];

  @ApiProperty({ required: false, example: 2026, description: 'The first calendar year of the academic year (rule `startsOutsideAcademicYear`)' })
  academicYear?: number;

  @ApiProperty({ required: false, example: 2, description: 'The CSV record that already names the same course or link (import rules `duplicateCourse`, `duplicateLink`)' })
  record?: number;

  @ApiProperty({ required: false, example: 7, description: 'The number of fields the CSV record has (import rule `fieldCount`)' })
  count?: number;

  @ApiProperty({ required: false, example: 8, description: 'The number of fields the template has (import rule `fieldCount`)' })
  expected?: number;
}

export class FieldErrorDto {
  @ApiProperty({ example: 'credits', description: 'The path of the field in the body, or the name of the path or query parameter; a nested field or an array item is joined with dots, as `items.0.name`' })
  field!: string;

  @ApiProperty({ example: 'min', description: 'The name of the rule that failed, stable for a screen to word, as `isNotEmpty`, `maxCodePoints`, `isIn` or `whitelistValidation` for a field the body may not have' })
  rule!: string;

  @ApiProperty({ description: 'The rule applies to each item of an array field' })
  each!: boolean;

  @ApiProperty({ type: FieldErrorValuesDto, description: 'The values the rule names; empty for a rule with none' })
  values!: FieldErrorValuesDto;

  @ApiProperty({ example: 'credits must not be less than 1', description: 'The English sentence, the same as the matching entry of `message`' })
  message!: string;
}

export class ValidationFailedDto extends ApiErrorDto {
  @ApiProperty({ type: [FieldErrorDto], required: false, description: 'Present when a field broke a rule: one entry per entry of `message`, in the same order (the one entry of a `message` that is a single sentence)' })
  fieldErrors?: FieldErrorDto[];
}

type Fields = Record<string, unknown>;

export const codedError = <T extends HttpException>(
  Exception: new (body: object) => T,
  statusCode: number,
  code: string,
  message: string | string[],
  { before = {}, after = {} }: { before?: Fields; after?: Fields } = {},
): T => new Exception({ statusCode, code, ...before, message, ...after });

class TooManyRequestsException extends HttpException {
  constructor(body: object) {
    super(body, HttpStatus.TOO_MANY_REQUESTS);
  }
}

const FALLBACK_CLIENT_ERROR_CODE = 'client_error';

export const notFound = (message: string) => codedError(NotFoundException, 404, COMMON_ERROR_CODES.notFound, message);

export const compressedBodyRefused = (message: string) => codedError(UnsupportedMediaTypeException, 415, COMMON_ERROR_CODES.unsupportedContentEncoding, message);

export const validationFailed = (message: string | string[]) => codedError(BadRequestException, 400, COMMON_ERROR_CODES.validationFailed, message);

export const fieldValidationFailed = (fieldErrors: FieldErrorDto[]) =>
  codedError(BadRequestException, 400, COMMON_ERROR_CODES.validationFailed, fieldErrors.map((error) => error.message), { after: { fieldErrors } });

export const fieldProblem = (field: string, rule: string, message: string, values: FieldErrorValuesDto = {}, each = false): FieldErrorDto => ({ field, rule, each, values, message });

export const fieldProblemFailed = (problem: FieldErrorDto) => codedError(BadRequestException, 400, COMMON_ERROR_CODES.validationFailed, problem.message, { after: { fieldErrors: [problem] } });

export const conflict = (code: string, message: string, extra: Fields = {}) => codedError(ConflictException, 409, code, message, { after: extra });

export const forbidden = (code: string, message: string, extra: Fields = {}) => codedError(ForbiddenException, 403, code, message, { before: extra });

export const badRequest = (code: string, message: string | string[]) => codedError(BadRequestException, 400, code, message);

export const unauthorized = (code: string, message: string) => codedError(UnauthorizedException, 401, code, message);

export const tooManyRequests = (code: string, message: string) => codedError(TooManyRequestsException, 429, code, message);

export const serverError = (statusCode: number, message: string) => new HttpException({ statusCode, message }, statusCode);

export const isClientError = (status: number) => status >= HttpStatus.BAD_REQUEST && status < HttpStatus.INTERNAL_SERVER_ERROR;

export const clientErrorCode = (status: number, message: unknown): string =>
  status === HttpStatus.BAD_REQUEST && Array.isArray(message) ? COMMON_ERROR_CODES.validationFailed : ((HttpStatus[status] as string | undefined)?.toLowerCase() ?? FALLBACK_CLIENT_ERROR_CODE);

const hasCode = (body: object) => typeof (body as { code?: unknown }).code === 'string';

export function withClientErrorCode(status: number, response: string | object): HttpException | null {
  if (typeof response === 'object' && hasCode(response)) return null;
  const { error: _error, statusCode: _statusCode, code: _code, message, ...fields } = typeof response === 'string' ? { message: response } : (response as Fields);
  return new HttpException({ statusCode: status, code: clientErrorCode(status, message), ...fields, message }, status);
}
