import { buildPage, cursorFilter, escapeRegex, parseListQuery } from './pagination.js';

export async function listModelPage({
  model,
  baseFilter,
  query,
  secret,
  scopeKey,
  allowedSorts,
  allowedFilters = [],
  searchFields = ['name'],
  mapItem = (item) => item,
}) {
  const parsed = parseListQuery(query, { allowedSorts, allowedFilters });
  const cursor = cursorFilter({
    cursor: parsed.cursor,
    secret,
    sortField: parsed.sortField,
    sortDirection: parsed.sortDirection,
    scopeKey,
  });
  const search = parsed.search
    ? {
        $or: searchFields.map((field) => ({
          [field]: { $regex: escapeRegex(parsed.search), $options: 'i' },
        })),
      }
    : {};

  const filter = {
    ...baseFilter,
    ...parsed.filters,
    ...(cursor.$or || search.$or ? { $and: [cursor, search].filter((part) => Object.keys(part).length) } : {}),
  };

  const rows = await model
    .find(filter)
    .sort({ [parsed.sortField]: parsed.sortDirection, _id: parsed.sortDirection })
    .limit(parsed.limit + 1)
    .lean();

  const page = buildPage({
    items: rows,
    limit: parsed.limit,
    sortField: parsed.sortField,
    secret,
    scopeKey,
  });

  return {
    items: page.items.map(mapItem),
    meta: page.meta,
  };
}
