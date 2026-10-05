import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Megaphone } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import {
  BulkDeleteBar,
  DeleteRowButton,
  EditRowLink,
  RowCheckbox,
  SelectAllTh,
} from '../components/BulkActions';
import { useListQuery } from '../hooks/useListQuery';
import { useRowSelection } from '../hooks/useRowSelection';

type Announcement = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  class?: { name: string };
  author?: { firstName: string; lastName: string };
};

export function AnnouncementsPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState<Announcement[]>([]);
  const [error, setError] = useState('');

  async function load() {
    setItems((await api.announcements.list()) as Announcement[]);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  const searchKeys = useCallback(
    (a: Announcement) => [
      a.title,
      a.body,
      a.class?.name,
      a.author ? `${a.author.firstName} ${a.author.lastName}` : '',
    ],
    [],
  );
  const getSortValue = useCallback((a: Announcement, key: string) => {
    switch (key) {
      case 'title':
        return a.title;
      case 'class':
        return a.class?.name ?? '';
      case 'date':
        return new Date(a.createdAt).getTime();
      default:
        return '';
    }
  }, []);

  const list = useListQuery({
    items,
    searchKeys,
    getSortValue,
    defaultSortKey: 'date',
    defaultSortDir: 'desc',
  });

  const pageIds = useMemo(
    () => list.pageItems.map((a) => a.id),
    [list.pageItems],
  );
  const sel = useRowSelection(pageIds);

  async function onDelete(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    try {
      await api.announcements.remove(id);
      sel.clear();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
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
      await api.announcements.bulkRemove(sel.selectedIds);
      sel.clear();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div>
      <PageHeader
        title={t('announcements.title')}
        icon={Megaphone}
        createTo="/announcements/new"
        createLabel={t('announcements.create')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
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
                label={t('announcements.titleLabel')}
                sortKey="title"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.classCol')}
                sortKey="class"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('common.date')}
                sortKey="date"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((a) => (
              <tr key={a.id} className="es-tr">
                <RowCheckbox
                  checked={sel.isSelected(a.id)}
                  onChange={() => sel.toggle(a.id)}
                />
                <td className="px-4 py-3">
                  <div className="font-medium">{a.title}</div>
                  <div className="text-xs es-muted mt-0.5 line-clamp-2">
                    {a.body}
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {a.class?.name ?? '—'}
                </td>
                <td className="px-4 py-3 whitespace-nowrap es-muted">
                  {new Date(a.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <EditRowLink to={`/announcements/${a.id}/edit`} />
                    <DeleteRowButton onClick={() => onDelete(a.id)} />
                  </div>
                </td>
              </tr>
            ))}
            {list.total === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center es-muted">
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
