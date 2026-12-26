import { limits } from '../../config/limits.js';
import { validationError } from '../errors/AppError.js';
import { readCursor, signCursor } from '../../utils/hash.js';

const UNSAFE_KEY = /^\$|__proto__|constructor|prototype/;

function encodeSortValue(value) {
  if (value instanceof Date) {
    return { type: 'date', value: value.toISOString() };
  }
  return { type: 'raw', value };
}

function decodeSortValue(payload) {
  if (payload?.type === 'date') {
    return new Date(payload.value);
  }
  if (payload && typeof payload === 'object' && 'value' in payload) {
    return payload.value;
  }
  return payload;
}

export function parseListQuery(query = {}, { allowedSorts, allowedFilters = [] }) {
  const limitRaw = query.limit === undefined ? limits.defaultPageSize : Number(query.limit);
  if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > limits.maxPageSize) {
    throw validationError([{ field: 'limit', message: `limit must be between 1 and ${limits.maxPageSize}` }]);
  }

  const normalizedSorts = allowedSorts.map((field) => String(field).replace(/^-/, ''));
  const sortRaw = query.sort || allowedSorts[0];
  const descending = String(sortRaw).startsWith('-');
  const sortField = String(sortRaw).replace(/^-/, '');
  if (!normalizedSorts.includes(sortField)) {
    throw validationError([{ field: 'sort', message: 'Sort field is not allowed' }]);
  }

  const filters = {};
  for (const field of allowedFilters) {
    if (query[field] !== undefined) {
      if (typeof query[field] === 'object') {
        throw validationError([{ field, message: 'Unsafe filter value' }]);
      }
      filters[field] = query[field];
    }
  }

  for (const key of Object.keys(query)) {
    if (UNSAFE_KEY.test(key)) {
      throw validationError([{ field: key, message: 'Unsafe query operator' }]);
    }
  }

  return {
    limit: limitRaw,
    sortField,
    sortDirection: descending ? -1 : 1,
    filters,
    search: typeof query.search === 'string' ? query.search.trim() : '',
    cursor: query.cursor,
  };
}

export function cursorFilter({ cursor, secret, sortField, sortDirection, scopeKey }) {
  if (!cursor) {
    return {};
  }

  const payload = readCursor(cursor, secret);
  if (!payload || payload.scopeKey !== scopeKey || payload.sortField !== sortField) {
    throw validationError([{ field: 'cursor', message: 'Cursor is invalid' }]);
  }

  const sortValue = decodeSortValue(payload.sortValue);
  const comparator = sortDirection === 1 ? '$gt' : '$lt';
  return {
    $or: [
      { [sortField]: { [comparator]: sortValue } },
      { [sortField]: sortValue, _id: { [comparator]: payload.id } },
    ],
  };
}

export function buildPage({ items, limit, sortField, secret, scopeKey }) {
  const hasNextPage = items.length > limit;
  const page = hasNextPage ? items.slice(0, limit) : items;
  const last = page[page.length - 1];

  return {
    items: page,
    meta: {
      limit,
      hasNextPage,
      nextCursor:
        hasNextPage && last
          ? signCursor(
              {
                scopeKey,
                sortField,
                sortValue: encodeSortValue(last[sortField]),
                id: String(last._id),
              },
              secret,
            )
          : null,
    },
  };
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
