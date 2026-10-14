import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CalendarCheck,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ChartCard } from '../components/ChartCard';
import { LoadingState } from '../components/EmptyState';
import {
  UsersByRoleChart,
  AssignmentsBarChart,
  AttendanceTrendChart,
  GradesDistributionChart,
} from '../components/DashboardCharts';
import { toast } from '../lib/toast';

type Charts = Awaited<ReturnType<typeof api.charts>>;
type Stats = Awaited<ReturnType<typeof api.stats>>;

type AttentionItem = {
  key: string;
  count: number;
  to: string;
  label: string;
  hint: string;
  alert?: boolean;
};

function formatDayLabel(isoDate: string, locale: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  return d.toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const [stats, setStats] = useState<Stats | null>(null);
  const [charts, setCharts] = useState<Charts | null>(null);

  const [chartsLoading, setChartsLoading] = useState(true);

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((e) => toast.error(e.message));

    setChartsLoading(true);
    api
      .charts()
      .then(setCharts)
      .catch((e) => toast.error(e.message))
      .finally(() => setChartsLoading(false));
  }, []);

  const attention = stats?.attention;
  const attentionItems: AttentionItem[] = attention
    ? [
        {
          key: 'attendance',
          count: attention.classesMissingAttendance,
          to: '/attendance',
          label: t('dashboard.attention.missingAttendance'),
          hint: t('dashboard.attention.missingAttendanceHint'),
          alert: true,
        },
        {
          key: 'homework',
          count: attention.homeworkDueTomorrow,
          to: '/homework',
          label: t('dashboard.attention.homeworkTomorrow'),
          hint: t('dashboard.attention.homeworkTomorrowHint'),
        },
        {
          key: 'messages',
          count: attention.messagesToday,
          to: '/messages',
          label: t('dashboard.attention.messagesToday'),
          hint: t('dashboard.attention.messagesTodayHint'),
        },
        {
          key: 'comments',
          count: attention.commentsToday,
          to: '/comments',
          label: t('dashboard.attention.commentsToday'),
          hint: t('dashboard.attention.commentsTodayHint'),
        },
        {
          key: 'tests',
          count: attention.testsThisWeek,
          to: '/homework',
          label: t('dashboard.attention.testsThisWeek'),
          hint: t('dashboard.attention.testsThisWeekHint'),
        },
      ].filter((item) => item.count > 0)
    : [];

  const glance: { label: string; value: number }[] = stats
    ? [
        { label: t('dashboard.students'), value: stats.students },
        { label: t('dashboard.classes'), value: stats.classes },
        {
          label: t('dashboard.attendanceToday'),
          value: stats.attendanceToday,
        },
      ]
    : [];

  const typeLabel = (type: string) =>
    t(`dashboard.assignmentTypes.${type}`, { defaultValue: type });

  const usersByRole =
    charts?.usersByRole.map((r) => ({
      name: t(`common.roles.${r.role}`, { defaultValue: r.role }),
      count: r.count,
    })) ?? [];
  const assignmentsDue =
    charts?.assignmentsDueThisWeek.map((a) => ({
      name: typeLabel(a.type),
      count: a.count,
    })) ?? [];
  const attendanceTrend =
    charts?.attendanceTrend.map((d) => ({
      label: formatDayLabel(d.date, i18n.language),
      present: d.present,
      absent: d.absent,
      late: d.late,
    })) ?? [];
  const gradesDistribution =
    charts?.gradesDistribution.map((g) => ({
      name: g.range,
      count: g.count,
    })) ?? [];

  const usersEmpty = !chartsLoading && usersByRole.every((d) => d.count === 0);
  const assignmentsEmpty =
    !chartsLoading && assignmentsDue.every((d) => d.count === 0);
  const attendanceEmpty =
    !chartsLoading &&
    attendanceTrend.every((d) => d.present + d.absent + d.late === 0);
  const gradesEmpty =
    !chartsLoading && gradesDistribution.every((d) => d.count === 0);

  const seriesName = t('dashboard.count');

  return (
    <div>
      <PageHeader title={t('dashboard.title')} />

      <div className="es-section">{t('dashboard.today')}</div>
      {!stats ? (
        <LoadingState compact label={t('common.loading')} className="mb-6" />
      ) : (
        <div className="es-attention mb-8">
          {attentionItems.length === 0 ? (
            <p className="es-attention-clear">{t('dashboard.attention.clear')}</p>
          ) : (
            attentionItems.map((item) => (
              <Link
                key={item.key}
                to={item.to}
                className={`es-attention-row${item.alert ? ' is-alert' : ''}`}
              >
                <div className="es-attention-body">
                  <div className="es-attention-title">{item.label}</div>
                  <div className="es-attention-hint">{item.hint}</div>
                </div>
                <span className="es-attention-count" aria-hidden>
                  {item.count}
                </span>
                <ChevronRight
                  className="es-attention-chevron"
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden
                />
              </Link>
            ))
          )}
        </div>
      )}

      {stats && (
        <>
          <div className="es-section">{t('dashboard.glance')}</div>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 mb-8">
            {glance.map((c) => (
              <div key={c.label} className="es-stat">
                <div className="es-stat-label">{c.label}</div>
                <div className="es-stat-value">{c.value}</div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="es-section">{t('dashboard.charts')}</div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t('dashboard.usersByRole')}
          loading={chartsLoading}
          loadingLabel={t('common.loading')}
          empty={usersEmpty}
          emptyIcon={Users}
          emptyLabel={t('dashboard.usersByRoleEmpty')}
          emptyHint={t('dashboard.usersByRoleEmptyHint')}
          emptyAction={
            <Link to="/users" className="es-btn es-btn--ghost text-xs py-1.5 px-2.5">
              {t('users.title')}
            </Link>
          }
        >
          <UsersByRoleChart data={usersByRole} />
        </ChartCard>

        <ChartCard
          title={t('dashboard.assignmentsDueThisWeek')}
          loading={chartsLoading}
          loadingLabel={t('common.loading')}
          empty={assignmentsEmpty}
          emptyIcon={ClipboardList}
          emptyLabel={t('dashboard.assignmentsEmpty')}
          emptyHint={t('dashboard.assignmentsEmptyHint')}
          emptyAction={
            <Link
              to="/homework"
              className="es-btn es-btn--ghost text-xs py-1.5 px-2.5"
            >
              {t('nav.homework')}
            </Link>
          }
        >
          <AssignmentsBarChart data={assignmentsDue} seriesName={seriesName} />
        </ChartCard>

        <div className="lg:col-span-2">
          <ChartCard
            title={t('dashboard.attendanceTrend')}
            loading={chartsLoading}
            loadingLabel={t('common.loading')}
            empty={attendanceEmpty}
            emptyIcon={CalendarCheck}
            emptyLabel={t('dashboard.attendanceEmpty')}
            emptyHint={t('dashboard.attendanceEmptyHint')}
            emptyAction={
              <Link
                to="/attendance"
                className="es-btn es-btn--ghost text-xs py-1.5 px-2.5"
              >
                {t('nav.attendance')}
              </Link>
            }
          >
            <AttendanceTrendChart
              data={attendanceTrend}
              labels={{
                present: t('dashboard.present'),
                absent: t('dashboard.absent'),
                late: t('dashboard.late'),
              }}
            />
          </ChartCard>
        </div>

        <div className="lg:col-span-2">
          <ChartCard
            title={t('dashboard.gradesDistribution')}
            loading={chartsLoading}
            loadingLabel={t('common.loading')}
            empty={gradesEmpty}
            emptyIcon={GraduationCap}
            emptyLabel={t('dashboard.gradesEmpty')}
            emptyHint={t('dashboard.gradesEmptyHint')}
            emptyAction={
              <Link
                to="/grades"
                className="es-btn es-btn--ghost text-xs py-1.5 px-2.5"
              >
                {t('nav.grades')}
              </Link>
            }
          >
            <GradesDistributionChart
              data={gradesDistribution}
              seriesName={seriesName}
            />
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
