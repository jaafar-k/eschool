import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChartNoAxesColumn } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

type Progress = Awaited<ReturnType<typeof api.classes.progress>>;

export function ClassStudentProgressPage() {
  const { t } = useTranslation();
  const { id = '', studentId = '' } = useParams();
  const [data, setData] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id || !studentId) return;
    setLoading(true);
    setError('');
    try {
      setData(await api.classes.progress(id, studentId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id, studentId]);

  useEffect(() => {
    load();
  }, [load]);

  const assignmentStats = useMemo(() => {
    const total = data?.assignments.length ?? 0;
    const done = data?.assignments.filter((a) => a.done).length ?? 0;
    return { total, done };
  }, [data]);

  const title = data
    ? `${data.student.firstName} ${data.student.lastName}`
    : t('classes.progress');

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={
          data
            ? t('classes.progressSubtitle', { class: data.class.name })
            : undefined
        }
        icon={ChartNoAxesColumn}
        backTo={`/classes/${id}/roster`}
        backLabel={t('classes.roster')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {loading && <p className="es-muted mb-4">{t('common.loading')}</p>}

      {data && (
        <div className="space-y-8">
          <section>
            <h2 className="es-section mb-3">{t('classes.assignments')}</h2>
            <p className="es-muted text-sm mb-3">
              {t('classes.assignmentsDone', {
                done: assignmentStats.done,
                total: assignmentStats.total,
              })}
            </p>
            <div className="es-table-wrap overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="es-thead">
                  <tr>
                    <th className="px-4 py-3">{t('common.title')}</th>
                    <th className="px-4 py-3">{t('homework.type')}</th>
                    <th className="px-4 py-3">{t('grades.subject')}</th>
                    <th className="px-4 py-3">{t('homework.due')}</th>
                    <th className="px-4 py-3">{t('classes.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.assignments.map((a) => (
                    <tr key={a.id} className="es-tr">
                      <td className="px-4 py-3 font-medium">{a.title}</td>
                      <td className="px-4 py-3">
                        {a.type === 'TEST'
                          ? t('homework.test')
                          : t('homework.homework')}
                      </td>
                      <td className="px-4 py-3">{a.subject ?? '—'}</td>
                      <td className="px-4 py-3">
                        {a.dueAt
                          ? new Date(a.dueAt).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            a.done
                              ? 'text-[color:var(--leaf)]'
                              : 'es-muted'
                          }
                        >
                          {a.done
                            ? t('classes.done')
                            : t('classes.pending')}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {data.assignments.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center es-muted"
                      >
                        {t('common.noResults')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="es-section mb-3">{t('grades.title')}</h2>
            <div className="es-table-wrap overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="es-thead">
                  <tr>
                    <th className="px-4 py-3">{t('courses.title')}</th>
                    <th className="px-4 py-3">{t('nav.semesters')}</th>
                    <th className="px-4 py-3">{t('grades.score')}</th>
                    <th className="px-4 py-3">{t('grades.letter')}</th>
                    <th className="px-4 py-3">{t('common.date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.grades.map((g) => (
                    <tr key={g.id} className="es-tr">
                      <td className="px-4 py-3 font-medium">
                        {g.course?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        {g.semester?.name ?? t('grades.noSemester')}
                      </td>
                      <td className="px-4 py-3">
                        {g.score != null ? g.score : '—'}
                      </td>
                      <td className="px-4 py-3">{g.letter ?? '—'}</td>
                      <td className="px-4 py-3">
                        {g.datedAt
                          ? new Date(g.datedAt).toLocaleDateString()
                          : '—'}
                      </td>
                    </tr>
                  ))}
                  {data.grades.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center es-muted"
                      >
                        {t('common.noResults')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
