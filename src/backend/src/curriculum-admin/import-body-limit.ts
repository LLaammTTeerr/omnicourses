import { type INestApplication, Injectable, Logger } from '@nestjs/common';
import { json, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { DataSource } from 'typeorm';
import { AuthService } from '../auth/auth.service.js';
import { JSON_BODY_LIMIT_BYTES } from '../common/body-limits.js';
import { logFailure } from '../common/failure-kind.js';
import { compressedBody, payloadTooLarge } from './admin-errors.js';
import { inMiB, MIB } from './csv-file.js';
import { COHORT_PATH } from '../admin-access/admin-paths.js';
import { grantsOf, missingPermission, type Need } from '../admin-access/grants.js';

export const CATALOG_IMPORTS = 'admin/catalog/imports';
export const COHORT_IMPORTS = `${COHORT_PATH}/imports`;
const IMPORT_STEPS = ['preview', 'confirm'] as const;

export const IMPORT_JSON_LIMIT_BYTES = 7 * MIB;

const logger = new Logger('ImportBodyGate');

const fitsTheAppParser = (request: Request): boolean =>
  request.headers['transfer-encoding'] === undefined && Number(request.headers['content-length'] ?? 0) <= JSON_BODY_LIMIT_BYTES;

type LargeBodyGate = (authorization: string | undefined, need: Need) => Promise<boolean>;

function importJsonBody(globalPrefix: string, mayUseLargeParser: LargeBodyGate): RequestHandler {
  const parseLargeJson = json({ limit: IMPORT_JSON_LIMIT_BYTES, inflate: false });
  const cohort = COHORT_IMPORTS.replace(':programId', '(?<programId>[^/]+)').replace(':curriculumId', '[^/]+');
  const importRoute = new RegExp(`^/${globalPrefix}/(?:${CATALOG_IMPORTS}|${cohort})/(?:${IMPORT_STEPS.join('|')})$`);
  return function importJsonBodyLimit(request: Request, response: Response, next: NextFunction): void {
    const route = request.method === 'POST' ? importRoute.exec(request.path) : null;
    if (!route) return next();
    const encoding = request.headers['content-encoding']?.trim().toLowerCase();
    if (encoding && encoding !== 'identity') return next(compressedBody());
    if (fitsTheAppParser(request)) return next();

    const programId = route.groups?.programId;
    const need: Need = programId ? { program: programId.toLowerCase() } : { permission: 'catalog_maintainer' };
    void mayUseLargeParser(request.headers.authorization, need)
      .catch((error: unknown) => {
        logFailure(logger, 'Import body gate failed', error);
        return false;
      })
      .then((allowed) => {
        if (!allowed) return next();
        parseLargeJson(request, response, (error?: unknown) => {
          const tooLarge = (error as { type?: string } | undefined)?.type === 'entity.too.large';
          next(tooLarge ? payloadTooLarge(`The request body is larger than ${inMiB(IMPORT_JSON_LIMIT_BYTES)}`) : error);
        });
      });
  };
}

@Injectable()
export class ImportBodyGate {
  constructor(
    private readonly auth: AuthService,
    private readonly db: DataSource,
  ) {}

  async allows(authorization: string | string[] | undefined, need: Need): Promise<boolean> {
    const found = await this.auth.authenticateHeader(authorization);
    if (!found) return false;
    return missingPermission(await grantsOf(this.db.manager, found.user.id), need) === null;
  }
}

export function installImportBodyLimit(app: INestApplication, globalPrefix: string): void {
  app.use(importJsonBody(globalPrefix, async (authorization, need) => app.get(ImportBodyGate, { strict: false }).allows(authorization, need)));
}
