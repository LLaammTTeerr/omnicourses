import { applyDecorators, type ArgumentMetadata, createParamDecorator, ExecutionContext, Param, ParseUUIDPipe, type PipeTransform, type Type, ValidationError, ValidationPipe } from '@nestjs/common';
import { ApiBody, ApiParam } from '@nestjs/swagger';
import { getMetadataStorage } from 'class-validator';
import { type FieldErrorDto, type FieldErrorValuesDto, fieldProblem, fieldProblemFailed, fieldValidationFailed } from './api-errors.js';

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class LowerCaseUuidPipe extends ParseUUIDPipe {
  override async transform(value: string, metadata: ArgumentMetadata) {
    const id = await super.transform(value, metadata);
    return typeof id === 'string' ? id.toLowerCase() : id;
  }
}

export const uuidParam = (name: string) => new LowerCaseUuidPipe({ exceptionFactory: () => fieldProblemFailed(fieldProblem(name, 'isUuid', `${name}: must be a UUID`)) });

export function documentHandler(target: object, method: string | symbol | undefined, ...documentation: MethodDecorator[]): void {
  applyDecorators(...documentation)(target, method!, Object.getOwnPropertyDescriptor(target, method!)!);
}

export const UuidParam = (name: string): ParameterDecorator => (target, method, index) => {
  Param(name, uuidParam(name))(target, method, index);
  documentHandler(target, method, ApiParam({ name, format: 'uuid' }));
};

export class UuidOr404Pipe implements PipeTransform<string, string> {
  constructor(private readonly notFound: () => Error) {}

  transform(value: string): string {
    if (!UUID_PATTERN.test(value)) throw this.notFound();
    return value.toLowerCase();
  }
}

const VALUES_OF_RULE: Readonly<Record<string, (constraints: unknown[]) => FieldErrorValuesDto>> = {
  min: ([min]) => ({ min: min as number }),
  max: ([max]) => ({ max: max as number }),
  storableInteger: ([max]) => ({ max: max as number }),
  maxCodePoints: ([max]) => ({ max: max as number }),
  arrayMaxSize: ([max]) => ({ max: max as number }),
  isIn: ([allowed]) => ({ allowed: allowed as (string | number)[] }),
};

function ruleMetadata(error: ValidationError, rule: string) {
  if (!error.target) return undefined;
  return getMetadataStorage()
    .getTargetValidationMetadatas(error.target.constructor, '', true, false)
    .find((metadata) => metadata.propertyName === error.property && metadata.name === rule);
}

function fieldError(error: ValidationError, rule: string, message: string, path: string): FieldErrorDto {
  const metadata = ruleMetadata(error, rule);
  const values = VALUES_OF_RULE[rule]?.(metadata?.constraints ?? []) ?? {};
  return fieldProblem(path, rule, message, values, metadata?.each ?? false);
}

export function fieldErrorsOf(errors: ValidationError[], parent = ''): FieldErrorDto[] {
  return errors.flatMap((e) => {
    const path = parent ? `${parent}.${e.property}` : e.property;
    const own = Object.entries(e.constraints ?? {}).map(([rule, m]) =>
      fieldError(e, rule, m.startsWith(e.property) ? (parent ? `${parent}.${m}` : m) : `${path}: ${m}`, path),
    );
    return [...own, ...fieldErrorsOf(e.children ?? [], path)];
  });
}

export const flattenErrors = (errors: ValidationError[]): string[] => fieldErrorsOf(errors).map((error) => error.message);

const STRICT = { whitelist: true, forbidNonWhitelisted: true, transform: true, validateCustomDecorators: true } as const;

export const strictPipe = new ValidationPipe({ ...STRICT, exceptionFactory: (errors) => fieldValidationFailed(fieldErrorsOf(errors)) });

class StrictValidationErrors extends Error {
  constructor(readonly errors: ValidationError[]) {
    super('strict validation failed');
  }
}

const collectingPipe = new ValidationPipe({ ...STRICT, exceptionFactory: (errors) => new StrictValidationErrors(errors) });

export async function validateStrict<T extends object>(dto: Type<T>, plain: unknown): Promise<{ value: T; errors: null } | { value: null; errors: ValidationError[] }> {
  try {
    return { value: (await collectingPipe.transform(plain, { type: 'custom', metatype: dto })) as T, errors: null };
  } catch (error) {
    if (error instanceof StrictValidationErrors) return { value: null, errors: error.errors };
    throw error;
  }
}

const RawBody = createParamDecorator((_: unknown, ctx: ExecutionContext): unknown => ctx.switchToHttp().getRequest<{ body: unknown }>().body);

export const StrictBody = ({ required = true }: { required?: boolean } = {}): ParameterDecorator => (target, method, index) => {
  RawBody(strictPipe)(target, method, index);
  const parameterTypes = Reflect.getMetadata('design:paramtypes', target, method!) as Type[];
  documentHandler(target, method, ApiBody({ type: parameterTypes[index]!, required }));
};
