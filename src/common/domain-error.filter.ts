import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import { DomainError, toErrorBody } from './domain-error.js';
import { validationFailed } from './validation.js';

// Keys of the body Nest builds for its own HTTP exceptions.
const NEST_DEFAULT_KEYS = new Set(['statusCode', 'message', 'error']);

// Sends errors in the API error shape `{ statusCode, code, message }`:
// - DomainError as it is;
// - Nest's own 400 (for example, a body that is not valid JSON) as
//   `validation_failed`, other Nest HTTP errors with a code from the status
//   name (404 → `not_found`);
// - any unexpected error as `500 internal_error`.
// An HttpException with a custom body (GET /health's 503) keeps that body.
@Catch()
export class DomainErrorFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(DomainErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const error = this.toDomainError(exception);
    if (!error) {
      super.catch(exception, host);
      return;
    }
    const response = host.switchToHttp().getResponse<Response>();
    response.status(error.statusCode).json(toErrorBody(error));
  }

  private toDomainError(exception: unknown): DomainError | undefined {
    if (exception instanceof DomainError) {
      return exception;
    }
    if (exception instanceof HttpException) {
      if (!hasNestDefaultBody(exception)) {
        return undefined;
      }
      const status = exception.getStatus();
      if (status === 400) {
        return validationFailed(exception.message);
      }
      const name = HttpStatus[status] as string | undefined;
      const code = name ? name.toLowerCase() : `http_${status}`;
      return new DomainError(status, code, exception.message);
    }
    this.logger.error(
      exception instanceof Error ? exception.stack : String(exception),
    );
    return new DomainError(500, 'internal_error', 'Internal server error.');
  }
}

function hasNestDefaultBody(exception: HttpException): boolean {
  const body = exception.getResponse();
  return (
    typeof body === 'string' ||
    Object.keys(body).every((key) => NEST_DEFAULT_KEYS.has(key))
  );
}
