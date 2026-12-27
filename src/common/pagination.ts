import { validationFailed } from './validation.js';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export interface PageRequest {
  page: number;
  limit: number;
}

// A part of a list as the API returns it. `total` counts the whole list.
export interface Page<T> extends PageRequest {
  items: T[];
  total: number;
}

// Reads `page` and `limit` from the query parameters, or throws
// `400 validation_failed` when one of them is not a whole number in its range.
export function readPageRequest(query: Record<string, unknown>): PageRequest {
  return {
    // A larger page could not be returned exactly as a JSON number.
    page: readWholeNumber(query, 'page', 1, Number.MAX_SAFE_INTEGER),
    limit: readWholeNumber(query, 'limit', DEFAULT_LIMIT, MAX_LIMIT),
  };
}

// How many items of the list come before the page. BigInt: the result can be
// too large for an exact number.
export function itemsBefore({ page, limit }: PageRequest): bigint {
  return BigInt(page - 1) * BigInt(limit);
}

function readWholeNumber(
  query: Record<string, unknown>,
  name: string,
  defaultValue: number,
  max: number,
): number {
  const value = query[name];
  if (value === undefined) {
    return defaultValue;
  }
  const number = Number(value);
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || number > max) {
    throw validationFailed(
      `The parameter "${name}" must be a whole number from 1 to ${max}.`,
    );
  }
  return number;
}
