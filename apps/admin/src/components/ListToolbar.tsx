import { Search, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import type { SortDir } from '../hooks/useListQuery';
import { Select } from './Select';

type FilterOption = { value: string; label: string };

type Props = {
  query: string;
  onQueryChange: (v: string) => void;
  searchPlaceholder?: string;
  /** Primary filter (e.g. role, visibility) - sits in the dense toolbar end. */
  filter?: string;
  onFilterChange?: (v: string) => void;
  filterLabel?: string;
  filterOptions?: FilterOption[];
  /** Optional second filter (e.g. target type) - same chrome, not a free-floating row. */
  secondaryFilter?: string;
  onSecondaryFilterChange?: (v: string) => void;
  secondaryFilterLabel?: string;
  secondaryFilterOptions?: FilterOption[];
  page: number;
  pageCount: number;
  total: number;
  onPageChange: (p: number) => void;
  pageSize: number;
};

function ToolbarFilter({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="es-list-toolbar-filter inline-flex items-center gap-1.5 text-sm min-w-0">
      {label ? (
        <span className="es-muted whitespace-nowrap shrink-0 hidden sm:inline">
          {label}
        </span>
      ) : null}
      <Select
        size="sm"
        className="min-w-[7rem] max-w-[10rem] sm:min-w-[8rem] sm:max-w-[14rem]"
        options={options.map((o) => ({
          value: o.value,
          label: o.label,
        }))}
        value={value}
        onChange={onChange}
        aria-label={label}
      />
    </div>
  );
}

export function ListToolbar({
  query,
  onQueryChange,
  searchPlaceholder = 'Search…',
  filter,
  onFilterChange,
  filterLabel,
  filterOptions,
  secondaryFilter,
  onSecondaryFilterChange,
  secondaryFilterLabel,
  secondaryFilterOptions,
  page,
  pageCount,
  total,
  onPageChange,
  pageSize,
}: Props) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="es-list-toolbar">
      <label className="es-list-toolbar-search relative min-w-0">
        <Search
          size={15}
          className="absolute start-2.5 top-1/2 -translate-y-1/2 es-muted pointer-events-none"
        />
        <input
          className="es-input es-input--search es-input--toolbar"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={searchPlaceholder}
          type="search"
        />
      </label>
      <div className="es-list-toolbar-end">
        {filterOptions && onFilterChange ? (
          <ToolbarFilter
            label={filterLabel}
            value={filter ?? ''}
            options={filterOptions}
            onChange={onFilterChange}
          />
        ) : null}
        {secondaryFilterOptions && onSecondaryFilterChange ? (
          <ToolbarFilter
            label={secondaryFilterLabel}
            value={secondaryFilter ?? ''}
            options={secondaryFilterOptions}
            onChange={onSecondaryFilterChange}
          />
        ) : null}
        <div className="es-pager" role="navigation" aria-label="Pagination">
          <span className="es-pager-range tabular-nums">
            {from}–{to}
            <span className="es-pager-sep">/</span>
            {total}
          </span>
          <div className="es-pager-controls">
            <button
              type="button"
              className="es-pager-btn"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} strokeWidth={2.25} aria-hidden />
            </button>
            <span className="es-pager-page tabular-nums" aria-current="page">
              {page}
              <span className="es-pager-sep">/</span>
              {pageCount}
            </span>
            <button
              type="button"
              className="es-pager-btn"
              disabled={page >= pageCount}
              onClick={() => onPageChange(page + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={16} strokeWidth={2.25} aria-hidden />
            </button>
          </div>
        </div>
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
    <th className="px-3 sm:px-4 py-2.5 sm:py-3">
      <button
        type="button"
        className="inline-flex items-center gap-1 font-semibold hover:text-[var(--page-fg)]"
        onClick={() => onSort(sortKey)}
      >
        {label}
        <Icon size={13} className={active ? 'text-[var(--brand-fg)]' : ''} />
      </button>
    </th>
  );
}
