import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, GraduationCap } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { CsvTools } from '../components/CsvTools';
import { useListQuery } from '../hooks/useListQuery';

type GradeStudent = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  gradeCount: number;
  primaryClass: {
    id: string;
    name: string;
    sectionCode?: string | null;
    group?: { id: string; name: string } | null;
  } | null;
  classes: {
    id: string;
    name: string;
    sectionCode?: string | null;
  }[];
};

function classLabel(
  c: {
    name: string;
    sectionCode?: string | null;
    group?: { name: string } | null;
  } | null,
) {
  if (!c) return '—';
  if (c.group?.name) return `${c.group.name} · ${c.name}`;
  return c.name;
}

export function GradesPage() {
  const { t } = useTranslation();
  const [students, setStudents] = useState<GradeStudent[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    return api.grades
      .listStudents()
      .then(setStudents)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const searchKeys = useCallback(
    (s: GradeStudent) => [
      s.firstName,
      s.lastName,
      s.email,
      s.primaryClass?.name,
      s.primaryClass?.group?.name,
      ...s.classes.map((c) => c.name),
    ],
    [],
  );
  const getSortValue = useCallback((s: GradeStudent, key: string) => {
    switch (key) {
      case 'name':
        return `${s.lastName} ${s.firstName}`;
      case 'email':
        return s.email;
      case 'class':
        return classLabel(s.primaryClass);
      case 'grades':
        return s.gradeCount;
      default:
        return '';
    }
  }, []);

  const list = useListQuery({
    items: students,
    searchKeys,
    getSortValue,
    defaultSortKey: 'name',
  });

  return (
    <div>
      <PageHeader
        title={t('grades.title')}
        subtitle={t('grades.listSubtitle')}
        icon={GraduationCap}
        createTo="/grades/new"
        createLabel={t('grades.create')}
        actions={
          <CsvTools
            onExport={() => api.grades.exportCsv()}
            onImport={(file) => api.grades.importCsv(file)}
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
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />
      <div className="es-table-wrap overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="es-thead">
            <tr>
              <SortableTh
                label={t('common.student')}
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
                label={t('classes.classCol')}
                sortKey="class"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('grades.gradeCount')}
                sortKey="grades"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3 w-12" />
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((s) => (
              <tr key={s.id} className="es-tr">
                <td className="px-4 py-3">
                  <Link
                    to={`/grades/students/${s.id}`}
                    className="font-medium hover:underline"
                    style={{ color: 'var(--brand-primary)' }}
                  >
                    {s.firstName} {s.lastName}
                  </Link>
                </td>
                <td className="px-4 py-3 es-muted">{s.email}</td>
                <td className="px-4 py-3">{classLabel(s.primaryClass)}</td>
                <td className="px-4 py-3">{s.gradeCount}</td>
                <td className="px-4 py-3 text-end">
                  <Link
                    to={`/grades/students/${s.id}`}
                    className="inline-flex items-center es-muted hover:text-[var(--page-fg)]"
                    aria-label={t('grades.openSheet')}
                  >
                    <ChevronRight size={16} />
                  </Link>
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
