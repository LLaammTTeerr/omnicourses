import { type ArgumentsHost, BadRequestException, HttpException, Logger, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { conflict, forbidden } from './api-errors.js';
import { CodedErrorFilter } from './coded-error.filter.js';

function replyTo(exception: unknown): { body: unknown; status: number } {
  const reply = vi.fn();
  const adapter = { reply, isHeadersSent: () => false, end: vi.fn() };
  const host = { getArgByIndex: () => ({}) } as unknown as ArgumentsHost;
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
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
});
