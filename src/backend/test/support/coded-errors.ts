import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { isClientError } from '../../src/common/api-errors.js';

export const UNCODED_BODY_PARSER_REFUSAL = { statusCode: 413, message: 'request entity too large' };

const uncoded: string[] = [];

const parsed = (chunk: unknown): unknown => {
  try {
    return JSON.parse(String(chunk));
  } catch {
    return null;
  }
};

const isUncodedBodyParserRefusal = (body: unknown) => JSON.stringify(body) === JSON.stringify(UNCODED_BODY_PARSER_REFUSAL);

const isCoded = (chunk: unknown): boolean => {
  const body = parsed(chunk);
  return typeof (body as { code?: unknown } | null)?.code === 'string' || isUncodedBodyParserRefusal(body);
};

export function watchClientErrors(app: INestApplication): void {
  app.getHttpAdapter().getInstance().use((req: Request, res: Response, next: NextFunction) => {
    const end = res.end.bind(res) as (...args: unknown[]) => Response;
    res.end = ((...args: unknown[]) => {
      if (isClientError(res.statusCode) && req.method !== 'HEAD' && !isCoded(args[0])) uncoded.push(`${req.method} ${req.path} ${res.statusCode}`);
      return end(...args);
    }) as Response['end'];
    next();
  });
}

export const takeUncodedClientErrors = (): string[] => uncoded.splice(0);
