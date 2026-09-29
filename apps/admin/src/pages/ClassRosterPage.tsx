import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Users, UserPlus, ChartNoAxesColumn } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { DeleteRowButton } from '../components/BulkActions';
import { useListQuery } from '../hooks/useListQuery';

type StudentRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

export function ClassRosterPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [className, setClassName] = useState('');
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [cls, roster] = await Promise.all([
        api.classes.get(id),
        api.classes.students(id),
      ]);
      const label = cls.group?.name
        ? `${cls.group.name} · ${cls.name}`
        : cls.name;
      setClassName(label);
      setStudents(roster);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const searchKeys = useCallback(
    (s: StudentRow) => [s.firstName, s.lastName, s.email],
    [],
  );
  const getSortValue = useCallback((s: StudentRow, key: string) => {
    switch (key) {
      case 'name':
        return `${s.lastName} ${s.firstName}`;
      case 'email':
        return s.email;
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

  async function onUnenroll(studentId: string) {
    if (!window.confirm(t('classes.confirmUnenroll'))) return;
    try {
      await api.classes.unenroll(id, studentId);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  }

  return (
    <div>
      <PageHeader
        title={t('classes.roster')}
        subtitle={className || undefined}
        icon={Users}
        backTo="/classes"
        backLabel={t('classes.title')}
        createTo={`/classes/enroll?classId=${id}`}
        createLabel={t('classes.enroll')}
        actions={
          <Link
            to={`/classes/${id}/edit`}
            className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
          >
            {t('classes.editSection')}
          </Link>
        }
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {loading && <p className="es-muted mb-4">{t('common.loading')}</p>}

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
        <table className="w-full text-sm text-left">
          <thead className="es-thead">
            <tr>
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
              <th className="px-4 py-3">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((s) => (
              <tr key={s.id} className="es-tr">
                <td className="px-4 py-3 font-medium">
                  {s.firstName} {s.lastName}
                </td>
                <td className="px-4 py-3 es-muted">{s.email}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/classes/${id}/students/${s.id}/progress`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                    >
                      <ChartNoAxesColumn size={13} />
                      {t('classes.progress')}
                    </Link>
                    <DeleteRowButton
                      onClick={() => onUnenroll(s.id)}
                      labelKey="classes.unenroll"
                    />
                  </div>
                </td>
              </tr>
            ))}
            {!loading && list.total === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center es-muted">
                  <p className="mb-3">{t('classes.rosterEmpty')}</p>
                  <Link
                    to={`/classes/enroll?classId=${id}`}
                    className="es-btn inline-flex items-center gap-1.5"
                  >
                    <UserPlus size={15} />
                    {t('classes.enroll')}
                  </Link>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
