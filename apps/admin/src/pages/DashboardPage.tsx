import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';

export function DashboardPage() {
  const { t } = useTranslation();
  const [stats, setStats] = useState<Awaited<ReturnType<typeof api.stats>> | null>(
    null,
  );
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((e) => setError(e.message));
  }, []);

  const cards = stats
    ? [
        { label: t('dashboard.students'), value: stats.students },
        { label: t('dashboard.classes'), value: stats.classes },
        { label: t('dashboard.attendanceToday'), value: stats.attendanceToday },
        { label: t('dashboard.homeworkTomorrow'), value: stats.homeworkTomorrow },
        { label: t('dashboard.testsThisWeek'), value: stats.testsThisWeek },
      ]
    : [];

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-6">{t('dashboard.title')}</h1>
      {error && <p className="text-red-600 dark:text-red-400 text-sm mb-4">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div
            key={c.label}
            className="es-card p-5"
          >
            <div className="text-sm es-muted">{c.label}</div>
            <div className="text-3xl font-semibold mt-2">{c.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
