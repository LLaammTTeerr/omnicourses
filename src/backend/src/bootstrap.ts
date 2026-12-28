import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { json, type NextFunction, type Request, type Response } from 'express';
import { STANDARD_RETRY_AFTER } from './auth/rate-limits.js';
import { compressedBodyRefused, validationFailed } from './common/api-errors.js';
import { JSON_BODY_LIMIT_BYTES } from './common/body-limits.js';
import { CodedErrorFilter } from './common/coded-error.filter.js';
import { REQUEST_VALIDATION } from './common/validation.js';
import { apiDocs, corsOrigin, trustProxy } from './config/env.js';
import { FEATURE_SETUPS } from './features.js';

const API_PREFIX = 'api';
const OPENAPI_VERSION = '3.2.0';
const UNENCODED = 'identity';
const MAX_BODY_DEPTH = 32;

export function configureApp(app: INestApplication): OpenAPIObject {
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(new ValidationPipe(REQUEST_VALIDATION));
  app.useGlobalFilters(new CodedErrorFilter(app.getHttpAdapter()));
  app.enableCors({ origin: corsOrigin(), exposedHeaders: [STANDARD_RETRY_AFTER] });
  configureExpress(app);
  for (const setup of FEATURE_SETUPS) setup(app, API_PREFIX);
  app.use(refuseEncodedBody);
  app.use(json({ limit: JSON_BODY_LIMIT_BYTES }));
  app.use(refuseDeepBody);
  return buildDocument(app);
}

function configureExpress(app: INestApplication): void {
  const express = app.getHttpAdapter().getInstance();
  const proxy = trustProxy();
  if (proxy) express.set('trust proxy', proxy);
  express.disable('x-powered-by');
  express.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
}

function refuseEncodedBody(request: Request, _response: Response, next: NextFunction): void {
  const encoding = request.headers['content-encoding']?.trim().toLowerCase();
  next(encoding && encoding !== UNENCODED ? compressedBodyRefused('The server does not accept a compressed request body') : undefined);
}

function refuseDeepBody(request: Request, _response: Response, next: NextFunction): void {
  next(isNestedDeeperThan(request.body, MAX_BODY_DEPTH) ? validationFailed(`The request body is nested more than ${MAX_BODY_DEPTH} levels deep`) : undefined);
}

const isContainer = (value: unknown): value is object => typeof value === 'object' && value !== null;

function isNestedDeeperThan(value: unknown, levels: number): boolean {
  let containers = [value].filter(isContainer);
  for (let level = 0; level < levels && containers.length > 0; level++) containers = containers.flatMap((container) => Object.values(container).filter(isContainer));
  return containers.length > 0;
}

function buildDocument(app: INestApplication): OpenAPIObject {
  const document = SwaggerModule.createDocument(app, buildOpenApiConfig());
  if (apiDocs()) SwaggerModule.setup(`${API_PREFIX}/docs`, app, document);
  return document;
}

export function buildOpenApiConfig(): Omit<OpenAPIObject, 'paths'> {
  return new DocumentBuilder()
    .setOpenAPIVersion(OPENAPI_VERSION)
    .setTitle('OmniCourse API')
    .setDescription('REST API of OmniCourse: degree audit, curriculum and roadmap planning.')
    .setVersion('0.0.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'opaque' })
    .build();
}
