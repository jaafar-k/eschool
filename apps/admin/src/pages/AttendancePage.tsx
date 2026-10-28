import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarCheck } from 'lucide-react';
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
import { useServerListQuery } from '../hooks/useServerListQuery';
import { useRowSelection } from '../hooks/useRowSelection';
import { toast } from '../lib/toast';

type Session = {
  id: string;
  date: string;
  classId?: string;
  class?: { id?: string; name: string };
  records?: {
    status: string;
    student: { firstName: string; lastName: string };
  }[];
};

function sessionDateParam(date: string) {
  return date.slice(0, 10);
}

export function AttendancePage() {
  const { t } = useTranslation();
  const [reloadToken, setReloadToken] = useState(0);
  const reload = useCallback(() => setReloadToken((n) => n + 1), []);

  const load = useCallback(
    async ({
      page,
      pageSize,
      query,
    }: {
      page: number;
      pageSize: number;
      query: string;
      filter: string;
      sortKey: string;
      sortDir: 'asc' | 'desc';
    }) => {
      const res = await api.attendance.list({
        limit: pageSize,
        offset: (page - 1) * pageSize,
        q: query.trim() || undefined,
      });
      return { items: res.sessions, total: res.total };
    },
    [],
  );

  const list = useServerListQuery<Session>({
    load,
    defaultSortKey: 'date',
    defaultSortDir: 'desc',
    reloadToken,
    onError: (m) => toast.error(m),
  });

  const pageIds = useMemo(
    () => list.pageItems.map((s) => s.id),
    [list.pageItems],
  );
  const sel = useRowSelection(pageIds);

  async function onDelete(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    try {
      await api.attendance.remove(id);
      sel.clear();
      reload();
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
      await api.attendance.bulkRemove(sel.selectedIds);
      sel.clear();
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div>
      <PageHeader
        title={t('attendance.title')}
        icon={CalendarCheck}
        createTo="/attendance/take"
        createLabel={t('attendance.take')}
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
              <SortableTh
                label={t('attendance.records')}
                sortKey="count"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((s) => (
              <tr key={s.id} className="es-tr">
                <RowCheckbox
                  checked={sel.isSelected(s.id)}
                  onChange={() => sel.toggle(s.id)}
                />
                <td className="px-4 py-3 font-medium">
                  {s.class?.name || '-'}
                </td>
                <td className="px-4 py-3">
                  {new Date(s.date).toLocaleDateString()}
                </td>
                <td className="px-4 py-3">
                  <div className="text-xs space-y-0.5">
                    {(s.records || []).slice(0, 4).map((r, i) => (
                      <div key={i}>
                        {r.student.firstName} {r.student.lastName}: {r.status}
                      </div>
                    ))}
                    {(s.records?.length ?? 0) > 4 && (
                      <div className="es-muted">
                        +{(s.records?.length ?? 0) - 4}
                      </div>
                    )}
                    {!s.records?.length && (
                      <span className="es-muted">-</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {(s.classId || s.class?.id) && (
                      <EditRowLink
                        to={`/attendance/take?classId=${encodeURIComponent(
                          s.classId || s.class?.id || '',
                        )}&date=${encodeURIComponent(sessionDateParam(s.date))}`}
                        labelKey="attendance.retake"
                      />
                    )}
                    <DeleteRowButton onClick={() => onDelete(s.id)} />
                  </div>
                </td>
              </tr>
            ))}
            {!list.loading && list.total === 0 && (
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
