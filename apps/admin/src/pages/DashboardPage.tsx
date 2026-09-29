import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Users,
  School,
  CalendarCheck,
  ClipboardList,
  FileQuestion,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ChartCard } from '../components/ChartCard';
import {
  UsersByRoleChart,
  AssignmentsBarChart,
  AttendanceTrendChart,
  GradesDistributionChart,
} from '../components/DashboardCharts';

const ACCENTS = [
  'var(--brand-primary)',
  'var(--leaf)',
  'var(--brand-secondary)',
  'var(--dusk)',
  'var(--sun)',
];

type Charts = Awaited<ReturnType<typeof api.charts>>;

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
  const [stats, setStats] = useState<Awaited<ReturnType<typeof api.stats>> | null>(
    null,
  );
  const [charts, setCharts] = useState<Charts | null>(null);
  const [statsError, setStatsError] = useState('');
  const [chartsError, setChartsError] = useState('');
  const [chartsLoading, setChartsLoading] = useState(true);

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((e) => setStatsError(e.message));

    setChartsLoading(true);
    api
      .charts()
      .then(setCharts)
      .catch((e) => setChartsError(e.message))
      .finally(() => setChartsLoading(false));
  }, []);

  const cards: { label: string; value: number; icon: LucideIcon }[] = stats
    ? [
        { label: t('dashboard.students'), value: stats.students, icon: Users },
        { label: t('dashboard.classes'), value: stats.classes, icon: School },
        {
          label: t('dashboard.attendanceToday'),
          value: stats.attendanceToday,
          icon: CalendarCheck,
        },
        {
          label: t('dashboard.homeworkTomorrow'),
          value: stats.homeworkTomorrow,
          icon: ClipboardList,
        },
        {
          label: t('dashboard.testsThisWeek'),
          value: stats.testsThisWeek,
          icon: FileQuestion,
        },
      ]
    : [];

  const roleLabel = (role: string) =>
    t(`dashboard.roles.${role}`, { defaultValue: role });
  const typeLabel = (type: string) =>
    t(`dashboard.assignmentTypes.${type}`, { defaultValue: type });

  const usersByRole =
    charts?.usersByRole.map((r) => ({
      name: roleLabel(r.role),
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
      <PageHeader title={t('dashboard.title')} icon={LayoutDashboard} />
      {(statsError || chartsError) && (
        <p className="es-error mb-4">{statsError || chartsError}</p>
      )}

      {!stats && !statsError ? (
        <p className="es-muted mb-4">{t('common.loading')}</p>
      ) : (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-6">
          {cards.map((c, i) => {
            const Icon = c.icon;
            return (
              <div key={c.label} className="es-card es-card--accent">
                <div
                  className="es-accent"
                  style={{ background: ACCENTS[i % ACCENTS.length] }}
                />
                <div className="es-card-body">
                  <div className="flex items-center justify-between gap-2">
                    <div className="es-section mb-0">{c.label}</div>
                    <Icon
                      size={16}
                      className="es-muted shrink-0"
                      style={{ color: ACCENTS[i % ACCENTS.length] }}
                    />
                  </div>
                  <div className="text-[1.75rem] font-bold mt-1 tracking-tight">
                    {c.value}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="es-section mt-6 mb-3">{t('dashboard.charts')}</div>
      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard
          title={t('dashboard.usersByRole')}
          loading={chartsLoading}
          loadingLabel={t('common.loading')}
          empty={usersEmpty}
          emptyLabel={t('dashboard.noChartData')}
        >
          <UsersByRoleChart data={usersByRole} />
        </ChartCard>

        <ChartCard
          title={t('dashboard.assignmentsDueThisWeek')}
          loading={chartsLoading}
          loadingLabel={t('common.loading')}
          empty={assignmentsEmpty}
          emptyLabel={t('dashboard.noChartData')}
        >
          <AssignmentsBarChart data={assignmentsDue} seriesName={seriesName} />
        </ChartCard>

        <div className="lg:col-span-2">
          <ChartCard
            title={t('dashboard.attendanceTrend')}
            loading={chartsLoading}
            loadingLabel={t('common.loading')}
            empty={attendanceEmpty}
            emptyLabel={t('dashboard.noChartData')}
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
            emptyLabel={t('dashboard.noChartData')}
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
