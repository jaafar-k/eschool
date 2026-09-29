import { useMemo, useState } from 'react';

export type SortDir = 'asc' | 'desc';

export type ListFilterOption = {
  value: string;
  label: string;
};

type UseListQueryOptions<T> = {
  items: T[];
  searchKeys: (item: T) => Array<string | null | undefined>;
  /** Optional facet filter; return true to keep. */
  filterFn?: (item: T, filter: string) => boolean;
  defaultSortKey?: string;
  defaultSortDir?: SortDir;
  getSortValue: (item: T, key: string) => string | number | null | undefined;
  pageSize?: number;
};

export function useListQuery<T>({
  items,
  searchKeys,
  filterFn,
  defaultSortKey = '',
  defaultSortDir = 'asc',
  getSortValue,
  pageSize = 10,
}: UseListQueryOptions<T>) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [sortKey, setSortKey] = useState(defaultSortKey);
  const [sortDir, setSortDir] = useState<SortDir>(defaultSortDir);
  const [page, setPage] = useState(1);

  function toggleSort(key: string) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter && filterFn && !filterFn(item, filter)) return false;
      if (!q) return true;
      return searchKeys(item).some((v) =>
        (v ?? '').toLowerCase().includes(q),
      );
    });
  }, [items, query, filter, filterFn, searchKeys]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const av = getSortValue(a, sortKey);
      const bv = getSortValue(b, sortKey);
      const an = av == null ? '' : av;
      const bn = bv == null ? '' : bv;
      let cmp = 0;
      if (typeof an === 'number' && typeof bn === 'number') cmp = an - bn;
      else cmp = String(an).localeCompare(String(bn), undefined, { sensitivity: 'base' });
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortKey, sortDir, getSortValue]);

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, safePage, pageSize]);

  return {
    query,
    setQuery: (v: string) => {
      setQuery(v);
      setPage(1);
    },
    filter,
    setFilter: (v: string) => {
      setFilter(v);
      setPage(1);
    },
    sortKey,
    sortDir,
    toggleSort,
    page: safePage,
    setPage,
    pageSize,
    pageCount,
    total,
    pageItems,
  };
}
