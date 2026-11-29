import { type ArgumentsHost, Catch, HttpException, HttpStatus, IntrinsicException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { isClientError, withClientErrorCode } from './api-errors.js';
import { logFailure } from './failure-kind.js';

const UNKNOWN_ERROR_MESSAGE = 'Internal server error';
const UNMATCHED_ROUTE = 'no route';

class LoggedFailure extends IntrinsicException {
  readonly expose = false;
  readonly status: number;

  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.status = statusCode;
  }
}

interface LoggedRequest {
  method?: string;
  route?: { path?: unknown };
}

@Catch()
export class CodedErrorFilter extends BaseExceptionFilter {
  private readonly failures = new Logger('ExceptionsHandler');

  override catch(exception: unknown, host: ArgumentsHost): void {
    super.catch(this.coded(exception, host), host);
  }

  private coded(exception: unknown, host: ArgumentsHost): unknown {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return (isClientError(status) && withClientErrorCode(status, exception.getResponse())) || exception;
    }
    if (this.isHttpError(exception) && isClientError(exception.statusCode)) {
      return withClientErrorCode(exception.statusCode, exception.message);
    }
    return this.loggedAndAnswered(exception, host);
  }

  private loggedAndAnswered(exception: unknown, host: ArgumentsHost): LoggedFailure {
    logFailure(this.failures, `Unhandled error in ${this.routeOf(host)}`, exception);
    const shaped = this.isHttpError(exception);
    return shaped ? new LoggedFailure(exception.statusCode, exception.message) : new LoggedFailure(HttpStatus.INTERNAL_SERVER_ERROR, UNKNOWN_ERROR_MESSAGE);
  }

  private routeOf(host: ArgumentsHost): string {
    const request = host.getArgByIndex<LoggedRequest | undefined>(0);
    const pattern = typeof request?.route?.path === 'string' ? request.route.path : UNMATCHED_ROUTE;
    return `${request?.method ?? 'unknown method'} ${pattern}`;
  }
}
