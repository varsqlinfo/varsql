import type { Pagination } from '@/http/api-result';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface PageQuery {
  page: number;
  pageSize: number;
  searchValue: string;
}

export interface PageResult<T> {
  list: T[];
  pagination: Pagination | null;
}

/**
 * 검색 + 페이지 목록 상태. 검색어는 입력(keyword)과 실제 검색 값(searchValue)을 나눠
 * 검색 버튼 / Enter 때만 조회한다. deps 가 바뀌면 1페이지부터 다시 조회한다.
 */
export function usePagedList<T>(load: (query: PageQuery) => Promise<PageResult<T>>, deps: unknown[] = [], pageSize = 10) {
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState<PageQuery>({ page: 1, pageSize, searchValue: '' });
  const [items, setItems] = useState<T[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  // 조건(deps)이 바뀌면 1페이지로
  const depsKey = JSON.stringify(deps);
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    // 새 객체로 바꿔 아래 조회 effect 가 한 번 실행되게 한다
    setQuery((prev) => ({ ...prev, page: 1 }));
  }, [depsKey]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loadRef.current(query)
      .then((result) => {
        if (!active) return;
        setItems(result.list);
        setPagination(result.pagination);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, reloadKey]);

  const search = useCallback(() => setQuery((prev) => ({ ...prev, page: 1, searchValue: keyword.trim() })), [keyword]);
  const goPage = useCallback((page: number) => setQuery((prev) => ({ ...prev, page })), []);
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  return { keyword, setKeyword, query, items, pagination, loading, error, search, goPage, reload };
}
