import type { Logger } from '@nestjs/common';
import { failureKind } from '../common/failure-kind.js';
import { AI_REASONS, AiUnavailableError } from './ai-unavailable.error.js';

export const SDK_RETRIES_PER_REQUEST = 1;

type ErrorClass<E = Error> = abstract new (...args: never[]) => E;

interface SdkErrors<ApiError> {
  APIUserAbortError: ErrorClass;
  APIConnectionTimeoutError: ErrorClass;
  APIConnectionError: ErrorClass;
  APIError: ErrorClass<ApiError>;
}

export function failureMapper<ApiError>(sdk: SdkErrors<ApiError>, logger: Logger, fromApiError: (error: ApiError) => AiUnavailableError) {
  return (error: unknown, signal?: AbortSignal): AiUnavailableError => {
    if (error instanceof AiUnavailableError) return error;
    if (signal?.aborted || error instanceof sdk.APIUserAbortError) return new AiUnavailableError(AI_REASONS.streamEndedEarly);
    if (error instanceof sdk.APIConnectionTimeoutError) {
      logger.warn('Model provider error: timeout');
      return new AiUnavailableError(AI_REASONS.timedOut);
    }
    if (error instanceof sdk.APIConnectionError) {
      logger.warn('Model provider error: connection');
      return new AiUnavailableError(AI_REASONS.providerFailed);
    }
    if (error instanceof sdk.APIError) return fromApiError(error);
    logger.warn(`Model provider error: ${failureKind(error)}`);
    return new AiUnavailableError(AI_REASONS.providerFailed);
  };
}
