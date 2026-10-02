import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen } from 'lucide-react';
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

type CourseRow = {
  id: string;
  name: string;
  description: string;
  classId: string;
  teacherId: string;
  teacher?: { id: string; firstName: string; lastName: string };
  class?: {
    id: string;
    name: string;
    sectionCode?: string | null;
    group?: { id: string; name: string } | null;
  };
  _count?: { chapters: number };
};

export function CoursesPage() {
  const { t } = useTranslation();
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [error, setError] = useState('');

  async function load() {
    setCourses(await api.courses.list());
  }

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, []);

  const searchKeys = useCallback(
    (c: CourseRow) => [
      c.name,
      c.description,
      c.class?.name,
      c.class?.group?.name,
      c.teacher ? `${c.teacher.firstName} ${c.teacher.lastName}` : '',
    ],
    [],
  );
  const getSortValue = useCallback((c: CourseRow, key: string) => {
    switch (key) {
      case 'name':
        return c.name;
      case 'class':
        return c.class
          ? `${c.class.group?.name ?? ''} ${c.class.name}`
          : '';
      case 'teacher':
        return c.teacher
          ? `${c.teacher.firstName} ${c.teacher.lastName}`
          : '';
      case 'chapters':
        return c._count?.chapters ?? 0;
      default:
        return '';
    }
  }, []);

  const list = useListQuery({
    items: courses,
    searchKeys,
    getSortValue,
    defaultSortKey: 'name',
  });

  const pageIds = useMemo(
    () => list.pageItems.map((c) => c.id),
    [list.pageItems],
  );
  const sel = useRowSelection(pageIds);

  async function onDeactivate(id: string) {
    if (!window.confirm(t('common.confirmDeactivate'))) return;
    try {
      await api.courses.remove(id);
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
      await api.courses.bulkRemove(sel.selectedIds);
      sel.clear();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  function classLabel(c: CourseRow) {
    if (!c.class) return '—';
    return c.class.group
      ? `${c.class.group.name} · ${c.class.name}`
      : c.class.name;
  }

  return (
    <div>
      <PageHeader
        title={t('courses.title')}
        icon={BookOpen}
        createTo="/courses/new"
        createLabel={t('courses.create')}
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
                label={t('common.name')}
                sortKey="name"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('courses.class')}
                sortKey="class"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('courses.teacher')}
                sortKey="teacher"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('courses.chapters')}
                sortKey="chapters"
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
                <td className="px-4 py-3 font-medium">{c.name}</td>
                <td className="px-4 py-3">{classLabel(c)}</td>
                <td className="px-4 py-3">
                  {c.teacher
                    ? `${c.teacher.firstName} ${c.teacher.lastName}`
                    : '—'}
                </td>
                <td className="px-4 py-3">{c._count?.chapters ?? 0}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    <Link
                      to={`/courses/${c.id}/curriculum`}
                      className="text-xs font-medium text-[color:var(--brand-primary)]"
                    >
                      {t('courses.curriculum')}
                    </Link>
                    <EditRowLink to={`/courses/${c.id}/edit`} />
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
