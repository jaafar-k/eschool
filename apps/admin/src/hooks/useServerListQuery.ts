import { useCallback, useEffect, useRef, useState } from 'react';
import type { SortDir } from './useListQuery';

export type ServerListPage<T> = {
  items: T[];
  total: number;
};

type Options<T> = {
  pageSize?: number;
  defaultSortKey?: string;
  defaultSortDir?: SortDir;
  defaultFilter?: string;
  /** Extra deps that force a refetch (e.g. after mutations). */
  reloadToken?: number;
  load: (args: {
    page: number;
    pageSize: number;
    query: string;
    filter: string;
    sortKey: string;
    sortDir: SortDir;
  }) => Promise<ServerListPage<T>>;
  onError?: (message: string) => void;
};

/** Server-backed search / filter / sort / page state for admin list screens. */
export function useServerListQuery<T>({
  pageSize = 10,
  defaultSortKey = '',
  defaultSortDir = 'asc',
  defaultFilter = '',
  reloadToken = 0,
  load,
  onError,
}: Options<T>) {
  const [query, setQueryState] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filter, setFilterState] = useState(defaultFilter);
  const [sortKey, setSortKey] = useState(defaultSortKey);
  const [sortDir, setSortDir] = useState<SortDir>(defaultSortDir);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadRef
      .current({
        page,
        pageSize,
        query: debouncedQuery,
        filter,
        sortKey,
        sortDir,
      })
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((e) => {
        if (cancelled) return;
        setItems([]);
        setTotal(0);
        onErrorRef.current?.(
          e instanceof Error ? e.message : 'Failed to load',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, pageSize, debouncedQuery, filter, sortKey, sortDir, reloadToken]);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const setQuery = useCallback((v: string) => {
    setQueryState(v);
    setPage(1);
  }, []);

  const setFilter = useCallback((v: string) => {
    setFilterState(v);
    setPage(1);
  }, []);

  const toggleSort = useCallback((key: string) => {
    setSortKey((prev) => {
      if (prev === key) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        return prev;
      }
      setSortDir('asc');
      return key;
    });
    setPage(1);
  }, []);

  return {
    query,
    setQuery,
    filter,
    setFilter,
    sortKey,
    sortDir,
    toggleSort,
    page: safePage,
    setPage,
    pageSize,
    pageCount,
    total,
    pageItems: items,
    loading,
  };
}
