import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollText } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { RoleBadge } from '../components/RoleBadge';
import { EmptyState, LoadingState } from '../components/EmptyState';
import { useListQuery } from '../hooks/useListQuery';
import { toast } from '../lib/toast';

type AuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  createdAt: string;
  actor?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    role?: string;
  } | null;
};

export function AuditLogsPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<AuditRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [entityType, setEntityType] = useState('');

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams();
      params.set('take', '150');
      if (entityType) params.set('entityType', entityType);
      setRows(await api.auditLogs.list(params.toString()));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [entityType, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const searchKeys = useCallback(
    (r: AuditRow) => [
      r.action,
      r.entityType,
      r.entityId,
      r.summary,
      r.actor?.firstName,
      r.actor?.lastName,
      r.actor?.email,
    ],
    [],
  );

  const getSortValue = useCallback((r: AuditRow, key: string) => {
    switch (key) {
      case 'date':
        return new Date(r.createdAt).getTime();
      case 'actor':
        return r.actor
          ? `${r.actor.lastName} ${r.actor.firstName}`
          : '';
      case 'action':
        return r.action;
      case 'entity':
        return r.entityType;
      default:
        return '';
    }
  }, []);

  const list = useListQuery({
    items: rows,
    searchKeys,
    getSortValue,
    defaultSortKey: 'date',
    defaultSortDir: 'desc',
  });

  const filtered = Boolean(list.query.trim() || entityType);
  const emptyState =
    list.total === 0 ? (
      <EmptyState
        compact
        icon={ScrollText}
        title={filtered ? t('common.emptyFiltered') : t('audit.empty')}
        hint={filtered ? t('common.emptyFilteredHint') : t('audit.emptyHint')}
      />
    ) : undefined;

  return (
    <div>
      <PageHeader
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        icon={ScrollText}
      />

      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('audit.search')}
        filter={entityType}
        onFilterChange={setEntityType}
        filterLabel={t('audit.entityType')}
        filterOptions={[
          { value: '', label: t('common.all') },
          { value: 'User', label: t('audit.entities.User') },
          { value: 'Enrollment', label: t('audit.entities.Enrollment') },
          { value: 'GradeEntry', label: t('audit.entities.GradeEntry') },
        ]}
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />

      {loading ? (
        <LoadingState label={t('common.loading')} />
      ) : (
        <div className="es-table-wrap">
          <table className="w-full text-sm text-left">
            <thead className="es-thead">
              <tr>
                <SortableTh
                  label={t('common.date')}
                  sortKey="date"
                  activeKey={list.sortKey}
                  dir={list.sortDir}
                  onSort={list.toggleSort}
                />
                <SortableTh
                  label={t('audit.actor')}
                  sortKey="actor"
                  activeKey={list.sortKey}
                  dir={list.sortDir}
                  onSort={list.toggleSort}
                />
                <SortableTh
                  label={t('audit.action')}
                  sortKey="action"
                  activeKey={list.sortKey}
                  dir={list.sortDir}
                  onSort={list.toggleSort}
                />
                <SortableTh
                  label={t('audit.entity')}
                  sortKey="entity"
                  activeKey={list.sortKey}
                  dir={list.sortDir}
                  onSort={list.toggleSort}
                />
                <th className="px-4 py-3">{t('audit.summary')}</th>
              </tr>
            </thead>
            <tbody>
              {list.pageItems.map((r) => (
                <tr key={r.id} className="es-tr align-top">
                  <td className="px-4 py-3 whitespace-nowrap es-muted text-xs">
                    {new Date(r.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">
                      {r.actor
                        ? `${r.actor.firstName} ${r.actor.lastName}`
                        : '-'}
                    </div>
                    <div className="text-xs es-muted flex flex-wrap items-center gap-1.5">
                      {r.actor?.role ? <RoleBadge role={r.actor.role} /> : null}
                      {r.actor?.email ? (
                        <span>· {r.actor.email}</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">{r.action}</td>
                  <td className="px-4 py-3">
                    <div className="text-xs font-medium">{r.entityType}</div>
                    <div className="text-xs es-muted line-clamp-1">
                      {r.entityId || '-'}
                    </div>
                  </td>
                  <td className="px-4 py-3 max-w-lg">
                    <div className="break-words">{r.summary}</div>
                  </td>
                </tr>
              ))}
              {list.total === 0 && (
                <tr>
                  <td colSpan={5} className="p-0">
                    {emptyState}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
