import type { PaginationMeta, PaginationQuery } from '@medrelay/shared';

export function buildPaginationMeta(
  query: Pick<PaginationQuery, 'page' | 'limit'>,
  totalItems: number
): PaginationMeta {
  return {
    page: query.page,
    limit: query.limit,
    totalItems,
    totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
  };
}

export function buildSortOption(
  sortBy: string | undefined,
  sortOrder: 'asc' | 'desc',
  allowedFields: readonly string[],
  defaultField = 'createdAt'
): Record<string, 1 | -1> {
  const field = sortBy && allowedFields.includes(sortBy) ? sortBy : defaultField;
  return { [field]: sortOrder === 'asc' ? 1 : -1 };
}
