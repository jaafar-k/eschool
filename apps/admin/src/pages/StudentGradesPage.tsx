import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { GraduationCap, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

type Sheet = Awaited<ReturnType<typeof api.grades.studentSheet>>;

function formatCell(grade: NonNullable<Sheet['cells'][0]['grade']>) {
  const parts: string[] = [];
  if (grade.score != null) parts.push(String(grade.score));
  if (grade.letter) parts.push(grade.letter);
  return parts.length ? parts.join(' · ') : '—';
}

export function StudentGradesPage() {
  const { t } = useTranslation();
  const { studentId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const classIdParam = searchParams.get('classId') ?? undefined;

  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setError('');
    try {
      setSheet(await api.grades.studentSheet(studentId, classIdParam));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      setSheet(null);
    } finally {
      setLoading(false);
    }
  }, [studentId, classIdParam]);

  useEffect(() => {
    load();
  }, [load]);

  const cellMap = useMemo(() => {
    const map = new Map<string, Sheet['cells'][0]>();
    for (const c of sheet?.cells ?? []) {
      map.set(`${c.courseId}:${c.semesterId}`, c);
    }
    return map;
  }, [sheet]);

  const semesterAvg = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const row of sheet?.totals.bySemester ?? []) {
      map.set(row.semesterId, row.average);
    }
    return map;
  }, [sheet]);

  function onClassChange(nextClassId: string) {
    setSearchParams(nextClassId ? { classId: nextClassId } : {});
  }

  const title = sheet
    ? `${sheet.student.firstName} ${sheet.student.lastName}`
    : t('grades.sheetTitle');

  const addBase = sheet
    ? `/grades/new?studentId=${sheet.student.id}&classId=${sheet.class.id}`
    : '/grades/new';

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={
          sheet
            ? t('grades.sheetSubtitle', { class: sheet.class.name })
            : undefined
        }
        icon={GraduationCap}
        backTo="/grades"
        backLabel={t('grades.title')}
        createTo={addBase}
        createLabel={t('grades.create')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {loading && <p className="es-muted mb-4">{t('common.loading')}</p>}

      {sheet && sheet.classes.length > 1 && (
        <label className="block text-sm mb-4 max-w-xs">
          <span className="es-label">{t('classes.classCol')}</span>
          <select
            className="mt-1 w-full es-input"
            value={sheet.class.id}
            onChange={(e) => onClassChange(e.target.value)}
          >
            {sheet.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.group?.name ? `${c.group.name} · ${c.name}` : c.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {sheet && (
        <div className="es-table-wrap overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="es-thead">
              <tr>
                <th className="px-4 py-3 text-start sticky start-0 bg-[var(--card-bg)] z-[1]">
                  {t('courses.title')}
                </th>
                {sheet.semesters.map((s) => (
                  <th key={s.id} className="px-4 py-3 text-center min-w-[7rem]">
                    {s.name}
                  </th>
                ))}
                {sheet.semesters.length === 0 && (
                  <th className="px-4 py-3 es-muted">
                    {t('grades.noSemesters')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {sheet.courses.map((course) => (
                <tr key={course.id} className="es-tr">
                  <td className="px-4 py-3 font-medium sticky start-0 bg-[var(--card-bg)] z-[1]">
                    {course.name}
                    {course.teacher && (
                      <span className="block text-xs es-muted font-normal">
                        {course.teacher.firstName} {course.teacher.lastName}
                      </span>
                    )}
                  </td>
                  {sheet.semesters.map((sem) => {
                    const cell = cellMap.get(`${course.id}:${sem.id}`);
                    const grade = cell?.grade ?? null;
                    if (grade) {
                      return (
                        <td key={sem.id} className="px-4 py-3 text-center">
                          <Link
                            to={`/grades/${grade.id}/edit`}
                            className="inline-flex flex-col items-center gap-0.5 hover:underline"
                            style={{ color: 'var(--brand-primary)' }}
                            title={t('common.edit')}
                          >
                            <span>{formatCell(grade)}</span>
                          </Link>
                        </td>
                      );
                    }
                    return (
                      <td key={sem.id} className="px-4 py-3 text-center">
                        <Link
                          to={`/grades/new?studentId=${sheet.student.id}&classId=${sheet.class.id}&courseId=${course.id}&semesterId=${sem.id}`}
                          className="inline-flex items-center justify-center h-7 w-7 rounded-[var(--radius-sm)] es-muted hover:text-[var(--brand-primary)] hover:bg-[var(--soft-bg)]"
                          title={t('grades.create')}
                          aria-label={t('grades.create')}
                        >
                          <Plus size={14} />
                        </Link>
                      </td>
                    );
                  })}
                  {sheet.semesters.length === 0 && (
                    <td className="px-4 py-3 text-center es-muted">—</td>
                  )}
                </tr>
              ))}
              {sheet.courses.length === 0 && (
                <tr>
                  <td
                    colSpan={Math.max(sheet.semesters.length, 1) + 1}
                    className="px-4 py-8 text-center es-muted"
                  >
                    {t('grades.noCourses')}
                  </td>
                </tr>
              )}
              {sheet.courses.length > 0 && sheet.semesters.length > 0 && (
                <tr className="es-tr border-t border-[var(--line)]">
                  <td className="px-4 py-3 font-semibold sticky start-0 bg-[var(--card-bg)] z-[1]">
                    {t('grades.average')}
                  </td>
                  {sheet.semesters.map((sem) => {
                    const avg = semesterAvg.get(sem.id);
                    return (
                      <td
                        key={sem.id}
                        className="px-4 py-3 text-center font-semibold"
                      >
                        {avg != null ? avg : '—'}
                      </td>
                    );
                  })}
                </tr>
              )}
            </tbody>
          </table>
          {sheet.totals.overall != null && (
            <p className="px-4 py-3 text-sm es-muted border-t border-[var(--line)]">
              {t('grades.overallAverage')}:{' '}
              <span className="font-medium text-[var(--page-fg)]">
                {sheet.totals.overall}
              </span>
              <span className="ms-1">
                ({t('grades.scoresCounted', { count: sheet.totals.overallCount })})
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
