import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Users } from 'lucide-react';
import { api, type User } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { CsvTools } from '../components/CsvTools';
import { APP_ROLES, RoleBadge, roleLabel } from '../components/RoleBadge';
import {
  BulkDeleteBar,
  DeleteRowButton,
  EditRowLink,
  RowCheckbox,
  SelectAllTh,
} from '../components/BulkActions';
import { EmptyState } from '../components/EmptyState';
import { PhoneList, PhoneRow, PhoneSelectAll } from '../components/PhoneList';
import { useListQuery } from '../hooks/useListQuery';
import { useRowSelection } from '../hooks/useRowSelection';
import { toast } from '../lib/toast';

export function UsersPage() {
  const { t } = useTranslation();
  const [users, setUsers] = useState<User[]>([]);

  async function load() {
    setUsers(await api.users.list());
  }

  useEffect(() => {
    load().catch((e) => toast.error(e instanceof Error ? e.message : 'Failed'));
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
      toast.error(err instanceof Error ? err.message : 'Failed');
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
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  const filtered = Boolean(list.query.trim() || list.filter);
  const emptyState =
    list.total === 0 ? (
      <EmptyState
        compact
        icon={Users}
        title={filtered ? t('common.emptyFiltered') : t('users.empty')}
        hint={
          filtered ? t('common.emptyFilteredHint') : t('users.emptyHint')
        }
        action={
          filtered ? undefined : (
            <Link
              to="/users/new"
              className="es-btn inline-flex items-center gap-1.5 text-sm py-2 px-3"
            >
              <Plus size={14} strokeWidth={2.25} />
              {t('users.create')}
            </Link>
          )
        }
      />
    ) : undefined;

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
            onError={(m) => toast.error(m)}
            onNotice={(m) => toast.success(m)}
          />
        }
      />
      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('common.search')}
        filter={list.filter}
        onFilterChange={list.setFilter}
        filterLabel={t('users.role')}
        filterOptions={[
          { value: '', label: t('common.all') },
          ...APP_ROLES.map((r) => ({ value: r, label: roleLabel(t, r) })),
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

      {list.pageItems.length > 0 ? (
        <PhoneSelectAll
          checked={sel.allPageSelected}
          indeterminate={sel.somePageSelected}
          onChange={sel.toggleAllOnPage}
          label={t('common.selectAllPage')}
        />
      ) : null}

      <PhoneList empty={emptyState}>
        {list.pageItems.map((u) => (
          <PhoneRow
            key={u.id}
            title={`${u.firstName} ${u.lastName}`}
            meta={
              <>
                <RoleBadge role={u.role} />
                <span className="truncate">{u.email}</span>
              </>
            }
            selected={sel.isSelected(u.id)}
            onSelectChange={() => sel.toggle(u.id)}
            selectLabel={`${u.firstName} ${u.lastName}`}
            actions={
              <>
                <EditRowLink to={`/users/${u.id}/edit`} />
                <DeleteRowButton
                  onClick={() => onDeactivate(u.id)}
                  labelKey="common.deactivate"
                />
              </>
            }
          />
        ))}
      </PhoneList>

      <div className="es-table-wrap es-list-desktop">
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
                <td colSpan={5} className="p-0">
                  {emptyState}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
