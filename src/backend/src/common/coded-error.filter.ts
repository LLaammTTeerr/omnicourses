import { type ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { isClientError, withClientErrorCode } from './api-errors.js';

@Catch()
export class CodedErrorFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost): void {
    super.catch(this.coded(exception), host);
  }

  private coded(exception: unknown): unknown {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return (isClientError(status) && withClientErrorCode(status, exception.getResponse())) || exception;
    }
    if (this.isHttpError(exception) && isClientError(exception.statusCode)) {
      return withClientErrorCode(exception.statusCode, exception.message);
    }
    return exception;
  }
}
