import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollText } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { RoleBadge } from '../components/RoleBadge';
import { useListQuery } from '../hooks/useListQuery';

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
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [entityType, setEntityType] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('take', '150');
      if (entityType) params.set('entityType', entityType);
      setRows(await api.auditLogs.list(params.toString()));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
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

  return (
    <div>
      <PageHeader
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        icon={ScrollText}
      />
      {error && <p className="es-error mb-4">{error}</p>}

      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('audit.search')}
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />

      <div className="mb-3 flex flex-wrap gap-2 items-center text-sm">
        <span className="es-label">{t('audit.entityType')}</span>
        <select
          className="es-input text-sm w-auto"
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
        >
          <option value="">{t('common.all')}</option>
          <option value="User">User</option>
          <option value="Enrollment">Enrollment</option>
          <option value="GradeEntry">GradeEntry</option>
        </select>
      </div>

      {loading ? (
        <p className="es-muted">{t('common.loading')}</p>
      ) : (
        <div className="es-table-wrap overflow-x-auto">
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
                        : '—'}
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
                      {r.entityId || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 max-w-lg">
                    <div className="break-words">{r.summary}</div>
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
      )}
    </div>
  );
}
