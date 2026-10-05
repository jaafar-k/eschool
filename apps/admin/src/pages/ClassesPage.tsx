import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  School,
  Plus,
  UserPlus,
  Link2,
  Layers,
  Users,
  CalendarClock,
} from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { CsvTools } from '../components/CsvTools';
import {
  BulkDeleteBar,
  DeleteRowButton,
  EditRowLink,
  RowCheckbox,
  SelectAllTh,
} from '../components/BulkActions';
import { useListQuery } from '../hooks/useListQuery';
import { useRowSelection } from '../hooks/useRowSelection';

type ClassRow = {
  id: string;
  name: string;
  gradeLevel?: string;
  sectionCode?: string;
  groupId?: string;
  group?: { id: string; name: string; gradeLevel?: string };
  teacher?: { firstName: string; lastName: string };
  _count?: { enrollments: number };
};

export function ClassesPage() {
  const { t } = useTranslation();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setClasses(await api.classes.list());
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  const searchKeys = useCallback(
    (c: ClassRow) => [
      c.name,
      c.gradeLevel,
      c.sectionCode,
      c.group?.name,
      c.teacher ? `${c.teacher.firstName} ${c.teacher.lastName}` : '',
    ],
    [],
  );
  const getSortValue = useCallback((c: ClassRow, key: string) => {
    switch (key) {
      case 'group':
        return c.group?.name ?? '';
      case 'section':
        return c.name;
      case 'grade':
        return c.gradeLevel ?? '';
      case 'teacher':
        return c.teacher
          ? `${c.teacher.firstName} ${c.teacher.lastName}`
          : '';
      case 'students':
        return c._count?.enrollments ?? 0;
      default:
        return '';
    }
  }, []);

  const list = useListQuery({
    items: classes,
    searchKeys,
    getSortValue,
    defaultSortKey: 'group',
  });

  const pageIds = useMemo(
    () => list.pageItems.map((c) => c.id),
    [list.pageItems],
  );
  const sel = useRowSelection(pageIds);

  async function onDeactivate(id: string) {
    if (!window.confirm(t('common.confirmDeactivate'))) return;
    try {
      await api.classes.remove(id);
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
      await api.classes.bulkRemove(sel.selectedIds);
      sel.clear();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div>
      <PageHeader
        title={t('classes.title')}
        icon={School}
        actions={
          <>
            <CsvTools
              onExport={() => api.classes.exportEnrollmentsCsv()}
              onImport={(file) => api.classes.importEnrollmentsCsv(file)}
              onImported={() => load()}
              onError={(m) => setError(m)}
              onNotice={(m) => {
                setNotice(m);
                setError('');
              }}
            />
            <Link
              to="/classes/new-group"
              className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
            >
              <Layers size={15} />
              {t('classes.createGroup')}
            </Link>
            <Link
              to="/classes/new-section"
              className="es-btn inline-flex items-center gap-1.5"
            >
              <Plus size={15} />
              {t('classes.createSection')}
            </Link>
            <Link
              to="/classes/enroll"
              className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
            >
              <UserPlus size={15} />
              {t('classes.enroll')}
            </Link>
            <Link
              to="/classes/link-parent"
              className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
            >
              <Link2 size={15} />
              {t('classes.linkParent')}
            </Link>
          </>
        }
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {notice && <p className="es-muted mb-4 text-sm">{notice}</p>}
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
        onBulkDelete={onBulkDeactivate}
        labelKey="common.deactivateSelected"
      />
      <div className="es-table-wrap overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="es-thead">
            <tr>
              <SelectAllTh
                checked={sel.allPageSelected}
                indeterminate={sel.somePageSelected}
                onChange={sel.toggleAllOnPage}
              />
              <SortableTh
                label={t('classes.mainClass')}
                sortKey="group"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.section')}
                sortKey="section"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.gradeCol')}
                sortKey="grade"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.teacher')}
                sortKey="teacher"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.students')}
                sortKey="students"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((c) => (
              <tr key={c.id} className="es-tr">
                <RowCheckbox
                  checked={sel.isSelected(c.id)}
                  onChange={() => sel.toggle(c.id)}
                />
                <td className="px-4 py-3">{c.group?.name ?? '—'}</td>
                <td className="px-4 py-3 font-medium">
                  <div className="flex flex-col gap-0.5">
                    <span>{c.name}</span>
                    {c.groupId ? (
                      <Link
                        to={`/classes/groups/${c.groupId}/edit`}
                        className="text-xs font-normal text-[color:var(--brand-primary)]"
                      >
                        {t('classes.editGroup')}
                      </Link>
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-3">{c.gradeLevel ?? '—'}</td>
                <td className="px-4 py-3">
                  {c.teacher
                    ? `${c.teacher.firstName} ${c.teacher.lastName}`
                    : '—'}
                </td>
                <td className="px-4 py-3">
                  <Link
                    to={`/classes/${c.id}/roster`}
                    className="inline-flex items-center gap-1 text-[color:var(--brand-primary)] font-medium"
                  >
                    <Users size={14} />
                    {c._count?.enrollments ?? 0}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/classes/${c.id}/roster`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                    >
                      <Users size={13} />
                      {t('classes.roster')}
                    </Link>
                    <Link
                      to={`/schedule?classId=${c.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                    >
                      <CalendarClock size={13} />
                      {t('nav.schedule')}
                    </Link>
                    <EditRowLink to={`/classes/${c.id}/edit`} />
                    <DeleteRowButton
                      onClick={() => onDeactivate(c.id)}
                      labelKey="common.deactivate"
                    />
                  </div>
                </td>
              </tr>
            ))}
            {list.total === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center es-muted">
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
