import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, Pencil, Trash2, Check, X } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import {
  BulkDeleteBar,
  RowCheckbox,
  SelectAllTh,
} from '../components/BulkActions';
import { useListQuery } from '../hooks/useListQuery';
import { useRowSelection } from '../hooks/useRowSelection';
import { toast } from '../lib/toast';

type Semester = {
  id: string;
  name: string;
  sortOrder: number;
  startsAt?: string | null;
  endsAt?: string | null;
};

function toDateInput(value?: string | null) {
  return value ? value.slice(0, 10) : '';
}

function formatDate(value?: string | null) {
  if (!value) return '-';
  return value.slice(0, 10);
}

function dateToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  d.setUTCHours(12, 0, 0, 0);
  return d.toISOString();
}

export function SemestersPage() {
  const { t } = useTranslation();
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    startsAt: '',
    endsAt: '',
  });

  async function load() {
    setSemesters(await api.semesters.list());
  }

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  const searchKeys = useCallback((s: Semester) => [s.name], []);
  const getSortValue = useCallback((s: Semester, key: string) => {
    if (key === 'name') return s.name;
    if (key === 'sortOrder') return s.sortOrder;
    if (key === 'startsAt') return s.startsAt ?? '';
    if (key === 'endsAt') return s.endsAt ?? '';
    return '';
  }, []);

  const list = useListQuery({
    items: semesters,
    searchKeys,
    getSortValue,
    defaultSortKey: 'sortOrder',
  });

  const pageIds = useMemo(
    () => list.pageItems.map((s) => s.id),
    [list.pageItems],
  );
  const sel = useRowSelection(pageIds);

  function startEdit(s: Semester) {
    setEditingId(s.id);
    setEditForm({
      name: s.name,
      startsAt: toDateInput(s.startsAt),
      endsAt: toDateInput(s.endsAt),
    });
  }

  async function onSaveEdit(id: string) {
    try {
      await api.semesters.update(id, {
        name: editForm.name,
        startsAt: dateToIso(editForm.startsAt),
        endsAt: dateToIso(editForm.endsAt),
      });
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    try {
      await api.semesters.remove(id);
      sel.clear();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onBulkDelete() {
    if (
      !window.confirm(
        t('common.confirmBulkDelete', { count: sel.selectedIds.length }),
      )
    ) {
      return;
    }
    try {
      await api.semesters.bulkRemove(sel.selectedIds);
      sel.clear();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div>
      <PageHeader
        title={t('semesters.title')}
        subtitle={t('semesters.subtitle')}
        icon={CalendarRange}
        createTo="/semesters/new"
        createLabel={t('semesters.create')}
      />
      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('common.search')}
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />
      <BulkDeleteBar
        selectedCount={sel.selectedIds.length}
        onBulkDelete={onBulkDelete}
      />
      <div className="es-table-wrap">
        <table className="w-full text-sm">
          <thead className="es-thead">
            <tr>
              <SelectAllTh
                checked={sel.allPageSelected}
                indeterminate={sel.somePageSelected}
                onChange={sel.toggleAllOnPage}
              />
              <SortableTh
                label={t('semesters.name')}
                sortKey="name"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('semesters.sortOrder')}
                sortKey="sortOrder"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('semesters.startsAt')}
                sortKey="startsAt"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('semesters.endsAt')}
                sortKey="endsAt"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3">{t('semesters.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((s) => (
              <tr key={s.id} className="es-tr">
                <RowCheckbox
                  checked={sel.isSelected(s.id)}
                  onChange={() => sel.toggle(s.id)}
                />
                <td className="px-4 py-3">
                  {editingId === s.id ? (
                    <input
                      className="es-input"
                      value={editForm.name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, name: e.target.value })
                      }
                    />
                  ) : (
                    s.name
                  )}
                </td>
                <td className="px-4 py-3">{s.sortOrder}</td>
                <td className="px-4 py-3">
                  {editingId === s.id ? (
                    <input
                      className="es-input"
                      type="date"
                      value={editForm.startsAt}
                      onChange={(e) =>
                        setEditForm({ ...editForm, startsAt: e.target.value })
                      }
                    />
                  ) : (
                    formatDate(s.startsAt)
                  )}
                </td>
                <td className="px-4 py-3">
                  {editingId === s.id ? (
                    <input
                      className="es-input"
                      type="date"
                      value={editForm.endsAt}
                      onChange={(e) =>
                        setEditForm({ ...editForm, endsAt: e.target.value })
                      }
                    />
                  ) : (
                    formatDate(s.endsAt)
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {editingId === s.id ? (
                      <>
                        <button
                          type="button"
                          className="es-btn inline-flex items-center gap-1 text-xs py-1.5 px-2.5"
                          onClick={() => onSaveEdit(s.id)}
                        >
                          <Check size={14} />
                          {t('common.save')}
                        </button>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-xs es-muted"
                          onClick={() => setEditingId(null)}
                        >
                          <X size={14} />
                          {t('common.cancel')}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-fg)]"
                          onClick={() => startEdit(s)}
                          aria-label={t('semesters.edit')}
                          title={t('semesters.edit')}
                        >
                          <Pencil size={13} />
                          <span className="es-action-label">{t('semesters.edit')}</span>
                        </button>
                        <button
                          type="button"
                          className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-secondary-fg)]"
                          onClick={() => onDelete(s.id)}
                          aria-label={t('semesters.delete')}
                          title={t('semesters.delete')}
                        >
                          <Trash2 size={13} />
                          <span className="es-action-label">{t('semesters.delete')}</span>
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {list.total === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center es-muted">
                  {t('common.noResults')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
