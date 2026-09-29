import { Search, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import type { SortDir } from '../hooks/useListQuery';

type FilterOption = { value: string; label: string };

type Props = {
  query: string;
  onQueryChange: (v: string) => void;
  searchPlaceholder?: string;
  filter?: string;
  onFilterChange?: (v: string) => void;
  filterLabel?: string;
  filterOptions?: FilterOption[];
  page: number;
  pageCount: number;
  total: number;
  onPageChange: (p: number) => void;
  pageSize: number;
};

export function ListToolbar({
  query,
  onQueryChange,
  searchPlaceholder = 'Search…',
  filter,
  onFilterChange,
  filterLabel,
  filterOptions,
  page,
  pageCount,
  total,
  onPageChange,
  pageSize,
}: Props) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center gap-3 mb-4">
      <label className="relative flex-1 min-w-[12rem] max-w-sm">
        <Search
          size={15}
          className="absolute start-3 top-1/2 -translate-y-1/2 es-muted pointer-events-none"
        />
        <input
          className="es-input es-input--search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={searchPlaceholder}
          type="search"
        />
      </label>
      {filterOptions && onFilterChange ? (
        <label className="inline-flex items-center gap-2 text-sm">
          {filterLabel ? (
            <span className="es-muted whitespace-nowrap">{filterLabel}</span>
          ) : null}
          <select
            className="es-input w-auto min-w-[8rem]"
            value={filter ?? ''}
            onChange={(e) => onFilterChange(e.target.value)}
          >
            {filterOptions.map((o) => (
              <option key={o.value || 'all'} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="ms-auto flex items-center gap-2 text-xs es-muted">
        <span>
          {from}–{to} / {total}
        </span>
        <button
          type="button"
          className="es-btn--ghost inline-flex h-8 w-8 items-center justify-center p-0 rounded-[var(--radius-sm)] border border-[var(--line)] disabled:opacity-40"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="tabular-nums">
          {page}/{pageCount}
        </span>
        <button
          type="button"
          className="es-btn--ghost inline-flex h-8 w-8 items-center justify-center p-0 rounded-[var(--radius-sm)] border border-[var(--line)] disabled:opacity-40"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export function SortableTh({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
}: {
  label: string;
  sortKey: string;
  activeKey: string;
  dir: SortDir;
  onSort: (key: string) => void;
}) {
  const active = activeKey === sortKey;
  const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className="px-4 py-3">
      <button
        type="button"
        className="inline-flex items-center gap-1 font-semibold hover:text-[var(--page-fg)]"
        onClick={() => onSort(sortKey)}
      >
        {label}
        <Icon size={13} className={active ? 'text-[var(--brand-primary)]' : ''} />
      </button>
    </th>
  );
}
