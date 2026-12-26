// An expected failure with a stable code that clients rely on.
// The exception filter turns it into `{ statusCode, code, message }`.
export class DomainError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly violations?: readonly string[],
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

export interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  violations?: readonly string[];
}

export function toErrorBody(error: DomainError): ErrorBody {
  const body: ErrorBody = {
    statusCode: error.statusCode,
    code: error.code,
    message: error.message,
  };
  if (error.violations) {
    body.violations = error.violations;
  }
  return body;
}
