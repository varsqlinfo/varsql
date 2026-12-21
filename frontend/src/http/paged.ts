import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { request } from './axios';

/** 목록 조회 파라미터(HttpUtils.getSearchParameter: searchValue, page, pageSize, search_category) */
export function pageParams(query: PageQuery, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { page: query.page, pageSize: query.pageSize, searchValue: query.searchValue || undefined, ...extra };
}

/** GET 목록(list + pagination) */
export async function pageRequest<T>(url: string, params: Record<string, unknown>): Promise<PageResult<T>> {
  const result = await request({ url, method: 'get', params });
  return { list: (result.list ?? []) as T[], pagination: result.pagination ?? null };
}

/** GET 목록(페이지 없이 list) */
export async function listRequest<T>(url: string, params?: Record<string, unknown>): Promise<T[]> {
  return ((await request({ url, method: 'get', params })).list ?? []) as T[];
}

/** GET 단건(item) */
export async function itemRequest<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  return (await request({ url, method: 'get', params })).item as T;
}
