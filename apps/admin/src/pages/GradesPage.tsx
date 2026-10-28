import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, GraduationCap } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { CsvTools } from '../components/CsvTools';
import { useServerListQuery } from '../hooks/useServerListQuery';
import { toast } from '../lib/toast';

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
  if (!c) return '-';
  if (c.group?.name) return `${c.group.name} · ${c.name}`;
  return c.name;
}

export function GradesPage() {
  const { t } = useTranslation();
  const [reloadToken, setReloadToken] = useState(0);
  const reload = useCallback(() => setReloadToken((n) => n + 1), []);

  const load = useCallback(
    async ({
      page,
      pageSize,
      query,
      sortKey,
      sortDir,
    }: {
      page: number;
      pageSize: number;
      query: string;
      filter: string;
      sortKey: string;
      sortDir: 'asc' | 'desc';
    }) => {
      const sort =
        sortKey === 'email' || sortKey === 'name' ? sortKey : 'name';
      const res = await api.grades.listStudents({
        limit: pageSize,
        offset: (page - 1) * pageSize,
        q: query.trim() || undefined,
        sort,
        dir: sortDir,
      });
      return { items: res.students, total: res.total };
    },
    [],
  );

  const list = useServerListQuery<GradeStudent>({
    load,
    defaultSortKey: 'name',
    reloadToken,
    onError: (m) => toast.error(m),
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
            onImported={() => reload()}
            onError={(m) => toast.error(m)}
            onNotice={(m) => toast.success(m)}
          />
        }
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
              <th className="px-4 py-3 text-start">{t('classes.classCol')}</th>
              <th className="px-4 py-3 text-start">{t('grades.gradeCount')}</th>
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
                    style={{ color: 'var(--brand-fg)' }}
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
