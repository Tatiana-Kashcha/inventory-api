import { DomainError } from './domain-error.js';

// Reads the named string fields from a request body, or throws
// `400 validation_failed` when the body is not an object or a field is
// missing or not a string.
export function requireStringFields<K extends string>(
  body: unknown,
  fields: readonly K[],
): Record<K, string> {
  const record = requireObject(body);
  const result = {} as Record<K, string>;
  for (const field of fields) {
    const value = record[field];
    if (typeof value !== 'string') {
      throw validationFailed(`The field "${field}" must be a string.`);
    }
    result[field] = value;
  }
  return result;
}

// Reads the named optional string fields from a request body, or throws
// `400 validation_failed` when the body is not an object or a present field
// is not a string. Absent fields are left out of the result.
export function optionalStringFields<K extends string>(
  body: unknown,
  fields: readonly K[],
): Partial<Record<K, string>> {
  const record = requireObject(body);
  const result: Partial<Record<K, string>> = {};
  for (const field of fields) {
    const value = record[field];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== 'string') {
      throw validationFailed(`The field "${field}" must be a string.`);
    }
    result[field] = value;
  }
  return result;
}

// Reads a required number field from a request body, or throws
// `400 validation_failed` when the body is not an object or the field is
// missing or not a number.
export function requireNumberField(body: unknown, field: string): number {
  const value = requireObject(body)[field];
  if (typeof value !== 'number') {
    throw validationFailed(`The field "${field}" must be a number.`);
  }
  return value;
}

// Returns the request body, or throws `400 validation_failed` when it is not
// an object.
export function requireObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw validationFailed('The request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}

export function validationFailed(message: string): DomainError {
  return new DomainError(400, 'validation_failed', message);
}
