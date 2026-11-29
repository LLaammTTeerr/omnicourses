import { type ArgumentsHost, BadRequestException, HttpException, Logger, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { conflict, forbidden } from './api-errors.js';
import { CodedErrorFilter } from './coded-error.filter.js';

const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

function replyTo(exception: unknown, request: object = {}): { body: unknown; status: number } {
  const reply = vi.fn();
  const adapter = { reply, isHeadersSent: () => false, end: vi.fn() };
  const host = { getArgByIndex: (index: number) => (index === 0 ? request : {}) } as unknown as ArgumentsHost;
  new CodedErrorFilter(adapter as never).catch(exception, host);
  const [, body, status] = reply.mock.calls[0]!;
  return { body, status };
}

const httpError = (statusCode: number, message: string, type: string) => Object.assign(new Error(message), { expose: true, statusCode, status: statusCode, type });

describe('CodedErrorFilter', () => {
  it('gives a bare 4xx a code from its status, keeps the message and drops Nest\'s error field', () => {
    expect(replyTo(new NotFoundException('Cannot GET /api/x'))).toEqual({ status: 404, body: { statusCode: 404, code: 'not_found', message: 'Cannot GET /api/x' } });
    expect(replyTo(new UnauthorizedException())).toEqual({ status: 401, body: { statusCode: 401, code: 'unauthorized', message: 'Unauthorized' } });
    expect(replyTo(new HttpException('Slow down', 429))).toEqual({ status: 429, body: { statusCode: 429, code: 'too_many_requests', message: 'Slow down' } });
    expect(replyTo(new BadRequestException('Unexpected end of JSON input'))).toEqual({ status: 400, body: { statusCode: 400, code: 'bad_request', message: 'Unexpected end of JSON input' } });
  });

  it('gives the validation pipe\'s list of messages validation_failed and keeps the list', () => {
    expect(replyTo(new BadRequestException(['email must be an email', 'password should not be empty']))).toEqual({
      status: 400,
      body: { statusCode: 400, code: 'validation_failed', message: ['email must be an email', 'password should not be empty'] },
    });
  });

  it('keeps any other field of a bare body', () => {
    expect(replyTo(new HttpException({ statusCode: 418, message: 'm', error: 'e', extra: 1 }, 418))).toEqual({ status: 418, body: { statusCode: 418, code: 'i_am_a_teapot', extra: 1, message: 'm' } });
  });

  it('falls back to client_error for a 4xx status with no name', () => {
    expect(replyTo(new HttpException('m', 499)).body).toEqual({ statusCode: 499, code: 'client_error', message: 'm' });
  });

  it('gives an http-errors 4xx from the body parser a code', () => {
    expect(replyTo(httpError(415, 'unsupported charset "X"', 'charset.unsupported'))).toEqual({ status: 415, body: { statusCode: 415, code: 'unsupported_media_type', message: 'unsupported charset "X"' } });
  });

  it('gives the body parser\'s over-limit refusal payload_too_large and keeps its message', () => {
    expect(replyTo(httpError(413, 'request entity too large', 'entity.too.large'))).toEqual({ status: 413, body: { statusCode: 413, code: 'payload_too_large', message: 'request entity too large' } });
  });

  it('leaves a coded body exactly as it is, extra fields and their order included', () => {
    const before = forbidden('permission_required', 'No access', { permission: 'catalog_maintainer' });
    const after = conflict('referenced_item', 'In use', { references: ['one'] });
    expect(JSON.stringify(replyTo(before).body)).toBe('{"statusCode":403,"code":"permission_required","permission":"catalog_maintainer","message":"No access"}');
    expect(JSON.stringify(replyTo(after).body)).toBe('{"statusCode":409,"code":"referenced_item","message":"In use","references":["one"]}');
  });

  it('never touches a 5xx or an unknown error', () => {
    expect(replyTo(new ServiceUnavailableException({ status: 'degraded', database: 'down' }))).toEqual({ status: 503, body: { status: 'degraded', database: 'down' } });
    expect(replyTo(new HttpException({ statusCode: 500, message: 'Internal server error' }, 500)).body).toEqual({ statusCode: 500, message: 'Internal server error' });
    expect(replyTo(new Error('secret detail'))).toEqual({ status: 500, body: { statusCode: 500, message: 'Internal server error' } });
  });

  describe('an unexpected error', () => {
    const request = { method: 'POST', url: '/api/plans/7?token=abc', route: { path: '/api/plans/:id' }, headers: { authorization: 'Bearer abc' }, body: { note: 'abc' } };
    const answer = { status: 500, body: { statusCode: 500, message: 'Internal server error' } };
    const loggedText = () => JSON.stringify(logged.mock.calls);

    it('is logged once by its kind and route, with no message, and the client still gets the plain 500', () => {
      logged.mockClear();
      expect(replyTo(new Error('duplicate key value "student-8841"'), request)).toEqual(answer);
      expect(logged).toHaveBeenCalledTimes(1);
      expect(logged.mock.calls[0]![0]).toBe('Unhandled error in POST /api/plans/:id: Error');
      expect(loggedText()).not.toMatch(/student-8841|token=abc|Bearer|plans\/7/);
    });

    it('logs a query error by its class and SQLSTATE, never its statement, parameters, message or detail', () => {
      logged.mockClear();
      const driver = Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505', detail: 'Key (email)=(a@b.c) already exists.' });
      expect(replyTo(new QueryFailedError('INSERT INTO users VALUES ($1)', ['a@b.c'], driver), request)).toEqual(answer);
      expect(logged).toHaveBeenCalledTimes(1);
      expect(logged.mock.calls[0]![0]).toBe('Unhandled error in POST /api/plans/:id: QueryFailedError, SQLSTATE 23505');
      expect(loggedText()).not.toMatch(/INSERT|a@b\.c|duplicate key|already exists|users/);
    });

    it('keeps the status and message of a shaped 5xx and logs each once by its kind', () => {
      logged.mockClear();
      expect(replyTo(httpError(503, 'svc secret', 'x'), request)).toEqual({ status: 503, body: { statusCode: 503, message: 'svc secret' } });
      expect(replyTo({ statusCode: 502, message: 'objmsg' }, request)).toEqual({ status: 502, body: { statusCode: 502, message: 'objmsg' } });
      expect(logged).toHaveBeenCalledTimes(2);
      expect(loggedText()).not.toMatch(/svc secret|objmsg/);
    });

    it('names a request with no route pattern without its url', () => {
      logged.mockClear();
      replyTo(new Error('x'), { method: 'GET', url: '/secret?q=1' });
      expect(logged.mock.calls[0]![0]).toBe('Unhandled error in GET no route: Error');
    });

    it('is not logged for a 4xx', () => {
      logged.mockClear();
      replyTo(new NotFoundException('Cannot GET /api/x'), request);
      replyTo(httpError(413, 'request entity too large', 'entity.too.large'), request);
      expect(logged).not.toHaveBeenCalled();
    });
  });
});
