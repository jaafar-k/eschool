import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Users } from 'lucide-react';
import { api, type User } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { CsvTools } from '../components/CsvTools';
import { RoleBadge } from '../components/RoleBadge';
import {
  BulkDeleteBar,
  DeleteRowButton,
  EditRowLink,
  RowCheckbox,
  SelectAllTh,
} from '../components/BulkActions';
import { useListQuery } from '../hooks/useListQuery';
import { useRowSelection } from '../hooks/useRowSelection';

export function UsersPage() {
  const { t } = useTranslation();
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setUsers(await api.users.list());
  }

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, []);

  const searchKeys = useCallback(
    (u: User) => [u.firstName, u.lastName, u.email, u.role],
    [],
  );
  const getSortValue = useCallback((u: User, key: string) => {
    switch (key) {
      case 'name':
        return `${u.firstName} ${u.lastName}`;
      case 'email':
        return u.email;
      case 'role':
        return u.role;
      default:
        return '';
    }
  }, []);
  const filterFn = useCallback((u: User, f: string) => u.role === f, []);

  const list = useListQuery({
    items: users,
    searchKeys,
    filterFn,
    getSortValue,
    defaultSortKey: 'name',
  });

  const pageIds = useMemo(
    () => list.pageItems.map((u) => u.id),
    [list.pageItems],
  );
  const sel = useRowSelection(pageIds);

  async function onDeactivate(id: string) {
    if (!window.confirm(t('common.confirmDeactivate'))) return;
    try {
      await api.users.remove(id);
      sel.clear();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onBulkDeactivate() {
    if (
      !window.confirm(
        t('common.confirmBulkDeactivate', { count: sel.selectedIds.length }),
      )
    ) {
      return;
    }
    try {
      await api.users.bulkRemove(sel.selectedIds);
      sel.clear();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div>
      <PageHeader
        title={t('users.title')}
        icon={Users}
        createTo="/users/new"
        createLabel={t('users.create')}
        actions={
          <CsvTools
            onExport={() => api.users.exportCsv()}
            onImport={(file) => api.users.importCsv(file)}
            onImported={() => load()}
            onError={(m) => setError(m)}
            onNotice={(m) => {
              setNotice(m);
              setError('');
            }}
          />
        }
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {notice && <p className="es-muted mb-4 text-sm">{notice}</p>}
      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('common.search')}
        filter={list.filter}
        onFilterChange={list.setFilter}
        filterLabel={t('users.role')}
        filterOptions={[
          { value: '', label: t('common.all') },
          { value: 'ADMIN', label: 'ADMIN' },
          { value: 'ORG_ADMIN', label: 'ORG_ADMIN' },
          { value: 'TEACHER', label: 'TEACHER' },
          { value: 'PARENT', label: 'PARENT' },
          { value: 'STUDENT', label: 'STUDENT' },
        ]}
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />
      <BulkDeleteBar
        selectedCount={sel.selectedIds.length}
        onBulkDelete={onBulkDeactivate}
        labelKey="common.deactivateSelected"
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
                label={t('common.name')}
                sortKey="name"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('users.email')}
                sortKey="email"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('users.role')}
                sortKey="role"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((u) => (
              <tr key={u.id} className="es-tr">
                <RowCheckbox
                  checked={sel.isSelected(u.id)}
                  onChange={() => sel.toggle(u.id)}
                />
                <td className="px-4 py-3 font-medium">
                  {u.firstName} {u.lastName}
                </td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">
                  <RoleBadge role={u.role} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <EditRowLink to={`/users/${u.id}/edit`} />
                    <DeleteRowButton
                      onClick={() => onDeactivate(u.id)}
                      labelKey="common.deactivate"
                    />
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
