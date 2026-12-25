import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BadRequestException, HttpStatus, ParseUUIDPipe, type Type } from '@nestjs/common';
import { MODULE_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum.js';
import { describe, expect, it } from 'vitest';
import { fieldProblem, fieldProblemFailed, withClientErrorCode } from './common/api-errors.js';
import { strictPipe, UuidOr404Pipe } from './common/api-requests.js';
import { prerequisiteCycle } from './curriculum-admin/admin-errors.js';
import { FEATURE_MODULES } from './features.js';
import { buildOpenApiDocument, serializeOpenApi } from './openapi-document.js';

interface ContractSchema {
  type?: string;
  format?: string;
  $ref?: string;
  properties?: Record<string, ContractSchema>;
  required?: string[];
  enum?: unknown[];
  oneOf?: ContractSchema[];
  allOf?: ContractSchema[];
}
interface ContractOperation {
  operationId?: string;
  parameters?: { in: string; name: string; required?: boolean; schema?: ContractSchema }[];
  requestBody?: { required?: boolean; content?: Record<string, { schema?: ContractSchema }> };
  responses?: Record<string, { content?: Record<string, { schema?: ContractSchema }> }>;
}
interface Contract {
  paths: Record<string, Record<string, ContractOperation>>;
  components: { schemas: Record<string, ContractSchema> };
}

const committedContract = () => JSON.parse(readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8')) as Contract;
const operations = (contract: Contract) =>
  Object.entries(contract.paths).flatMap(([path, item]) => Object.entries(item).map(([method, operation]) => [`${method.toUpperCase()} ${path}`, operation] as const));

const resolveIn = (contract: Contract) => (schema: ContractSchema) => (schema.$ref ? (contract.components.schemas[schema.$ref.split('/').pop() ?? ''] ?? {}) : schema);
const matchesIn =
  (contract: Contract) =>
  (schema: ContractSchema, body: Record<string, unknown>): boolean => {
    const resolved = resolveIn(contract)(schema);
    const hasRequired = (resolved.required ?? []).every((field) => field in body);
    const fitsEnums = Object.entries(resolved.properties ?? {}).every(([field, property]) => !(field in body) || !property.enum || property.enum.includes(body[field]));
    return hasRequired && fitsEnums && (resolved.allOf ?? []).every((member) => matchesIn(contract)(member, body));
  };

interface RouteArgument {
  data?: unknown;
  pipes?: unknown[];
}

const controllersOf = (module: Type<unknown>) => (Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, module) ?? []) as Type<unknown>[];
const argumentsOf = (controller: Type<unknown>, method: string) =>
  Object.entries((Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, method) ?? {}) as Record<string, RouteArgument>);
const readsBody = ([key, argument]: [string, RouteArgument]) => key.startsWith(`${RouteParamtypes.BODY}:`) || (argument.pipes?.includes(strictPipe) ?? false);
const methodsThatReadABody = (controller: Type<unknown>) => Object.getOwnPropertyNames(controller.prototype).filter((method) => argumentsOf(controller, method).some(readsBody));
const handlersThatReadABody = (controller: Type<unknown>) => methodsThatReadABody(controller).map((method) => `${controller.name}_${method}`);
const SWAGGER_PARAMETERS_KEY = 'swagger/apiParameters';
const bodiesDocumentedOn = (controller: Type<unknown>, method: string) =>
  ((Reflect.getMetadata(SWAGGER_PARAMETERS_KEY, (controller.prototype as Record<string, object>)[method]!) ?? []) as { in?: string }[]).filter((parameter) => parameter.in === 'body').length;
const parsesUuid = (argument: RouteArgument) => argument.pipes?.some((pipe) => pipe instanceof ParseUUIDPipe || pipe instanceof UuidOr404Pipe) ?? false;
const uuidPathParameters = (controller: Type<unknown>) =>
  Object.getOwnPropertyNames(controller.prototype).flatMap((method) =>
    argumentsOf(controller, method)
      .filter(([key, argument]) => key.startsWith(`${RouteParamtypes.PARAM}:`) && parsesUuid(argument))
      .map(([, argument]) => `${controller.name}_${method} ${String(argument.data)}`),
  );

describe('openapi.json', () => {
  it('matches the contract the code builds (run `npm run build && npm run openapi -w src/backend` after an API change)', async () => {
    const committed = readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8');
    expect(serializeOpenApi(await buildOpenApiDocument())).toBe(committed);
  });

  it('does not depend on the order of the feature modules', async () => {
    const committed = readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8');
    expect(serializeOpenApi(await buildOpenApiDocument([...FEATURE_MODULES].reverse()))).toBe(committed);
  });

  it('lists the paths and the component schemas sorted by name', async () => {
    const document = await buildOpenApiDocument();
    const sorted = (keys: string[]) => [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    expect(Object.keys(document.paths)).toEqual(sorted(Object.keys(document.paths)));
    const schemas = Object.keys(document.components?.schemas ?? {});
    expect(schemas).toEqual(sorted(schemas));
    expect(Object.keys(document.paths['/api/users/me'] ?? {})).toEqual(['get', 'delete', 'patch']);
  });

  it('gives every 4xx response of the committed contract a JSON body schema', () => {
    const document = JSON.parse(readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8')) as { paths: Record<string, object> };
    const without = Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item ?? {}).flatMap(([method, operation]) =>
        Object.entries((operation as { responses?: Record<string, { content?: Record<string, { schema?: object }> }> }).responses ?? {})
          .filter(([status, response]) => status.startsWith('4') && !response.content?.['application/json']?.schema)
          .map(([status]) => `${method.toUpperCase()} ${path} ${status}`),
      ),
    );
    expect(without).toEqual([]);
  });

  it('promises refresh only the 401 `unauthorized` that the guard sends', async () => {
    const committed = JSON.parse(readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8')) as Awaited<ReturnType<typeof buildOpenApiDocument>>;
    const refreshRefusal = (document: typeof committed) => document.paths['/api/auth/refresh']?.post?.responses?.['401'] as { description?: string };
    for (const document of [await buildOpenApiDocument(), committed]) {
      expect(refreshRefusal(document).description).toBe('`unauthorized`: missing, expired or revoked token');
    }
  });

  it('documents only 200 and 401 for the two administration reads every signed-in user may call (#160)', async () => {
    const document = await buildOpenApiDocument();
    const answers = (path: string) => Object.keys(document.paths[path]?.get?.responses ?? {}).sort();
    expect(answers('/api/admin/grants')).toEqual(['200', '401']);
    expect(answers('/api/admin/programs')).toEqual(['200', '401']);
  });

  it('types every property more precisely than a bare object, which is what swagger writes for a TypeScript union', () => {
    const SHAPE_KEYS = ['properties', 'additionalProperties', '$ref', 'oneOf', 'anyOf', 'allOf', 'items'];
    const bare = Object.entries(committedContract().components.schemas).flatMap(([name, schema]) =>
      Object.entries(schema.properties ?? {})
        .filter(([, property]) => property.type === 'object' && !SHAPE_KEYS.some((key) => key in property))
        .map(([property]) => `${name}.${property}`),
    );
    expect(bare).toEqual([]);
  });

  it('requires no request header: a signed-in call proves itself with the bearer token', () => {
    const required = operations(committedContract()).flatMap(([operation, { parameters = [] }]) =>
      parameters.filter((parameter) => parameter.in === 'header' && parameter.required).map((parameter) => `${operation} ${parameter.name}`),
    );
    expect(required).toEqual([]);
  });

  it('documents, for every operation that takes a body, a 400 that the `validation_failed` body fits', () => {
    const contract = committedContract();
    const validationFailedFields = Object.keys(contract.components.schemas['ValidationFailedDto']?.properties ?? {});
    const resolve = (schema: ContractSchema) => (schema.$ref ? (contract.components.schemas[schema.$ref.split('/').pop() ?? ''] ?? {}) : schema);
    const fits = (schema?: ContractSchema) =>
      !!schema && (schema.oneOf ?? [schema]).some((member) => (resolve(member).required ?? []).every((field) => validationFailedFields.includes(field)));
    const without = operations(contract)
      .filter(([, operation]) => operation.requestBody && !fits(operation.responses?.['400']?.content?.['application/json']?.schema))
      .map(([operation]) => operation);
    expect(without).toEqual([]);
  });

  it('documents as a UUID every path parameter that the server parses as one', () => {
    const documented = new Set(
      operations(committedContract()).flatMap(([, operation]) =>
        (operation.parameters ?? []).filter((parameter) => parameter.in === 'path' && parameter.schema?.format === 'uuid').map((parameter) => `${operation.operationId} ${parameter.name}`),
      ),
    );
    const parsed = FEATURE_MODULES.flatMap((module) => controllersOf(module)).flatMap(uuidPathParameters);
    expect(parsed.length).toBeGreaterThan(0);
    expect(parsed.filter((parameter) => !documented.has(parameter))).toEqual([]);
  });

  it('documents the body of every route that reads one', async () => {
    const contract = (await buildOpenApiDocument()) as unknown as Contract;
    const documented = operations(contract).filter(([, operation]) => operation.requestBody).map(([, operation]) => operation.operationId);
    const read = FEATURE_MODULES.flatMap((module) => controllersOf(module)).flatMap(handlersThatReadABody);
    expect(read.length).toBeGreaterThan(0);
    expect(read.filter((handler) => !documented.includes(handler))).toEqual([]);
  });

  it('documents each body once, because the contract silently drops a second `@ApiBody`', () => {
    const documented = FEATURE_MODULES.flatMap((module) => controllersOf(module)).flatMap((controller) =>
      methodsThatReadABody(controller).map((method) => ({ route: `${controller.name}_${method}`, bodies: bodiesDocumentedOn(controller, method) })),
    );
    expect(documented.some(({ bodies }) => bodies === 1)).toBe(true);
    expect(documented.filter(({ bodies }) => bodies > 1)).toEqual([]);
  });

  it('documents a body that only carries `expected` as one the caller may leave out', () => {
    const contract = committedContract();
    const onlyExpected = operations(contract).flatMap(([operation, { requestBody }]) => {
      const schema = requestBody?.content?.['application/json']?.schema;
      const fields = schema ? Object.keys(resolveIn(contract)(schema).properties ?? {}) : [];
      return fields.join() === 'expected' ? [[operation.split('/').pop(), requestBody?.required]] : [];
    });
    expect(onlyExpected.sort()).toEqual([
      ['offering-terms', false],
      ['prerequisites', false],
      ['registration-rule', false],
    ]);
  });

  it('describes each 400 body of PUT …/prerequisites by exactly one branch of its oneOf', () => {
    const contract = committedContract();
    const schema =
      contract.paths['/api/admin/programs/{programId}/cohorts/{curriculumId}/courses/{courseCode}/prerequisites']?.['put']?.responses?.['400']?.content?.['application/json']?.schema;
    const cycle = prerequisiteCycle(['ZZ101', 'ZZ201', 'ZZ101']).getResponse() as Record<string, unknown>;
    const outside = fieldProblemFailed(fieldProblem('prerequisites', 'prerequisiteOutsideCurriculum', 'prerequisites: ZZ999 not a course of this curriculum', { codes: ['ZZ999'] })).getResponse() as Record<
      string,
      unknown
    >;
    const notJson = withClientErrorCode(HttpStatus.BAD_REQUEST, new BadRequestException('Unexpected end of JSON input').getResponse())?.getResponse() as Record<string, unknown>;
    const branchesMatching = (body: Record<string, unknown>) => (schema?.oneOf ?? []).filter((member) => matchesIn(contract)(member, body)).length;
    expect([branchesMatching(cycle), branchesMatching(outside), branchesMatching(notJson)]).toEqual([1, 1, 1]);
  });
});
