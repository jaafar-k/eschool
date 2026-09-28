import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';

type Session = {
  id: string;
  date: string;
  class?: { name: string };
  records?: { status: string; student: { firstName: string; lastName: string } }[];
};

export function AttendancePage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Session[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.attendance
      .list()
      .then((data) => setRows(data as Session[]))
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-6">{t('attendance.title')}</h1>
      {error && <p className="text-red-600 dark:text-red-400 text-sm mb-4">{error}</p>}
      <div className="space-y-4">
        {rows.map((s) => (
          <div
            key={s.id}
            className="es-card p-5"
          >
            <div className="font-medium">
              {s.class?.name || 'Class'} · {new Date(s.date).toLocaleDateString()}
            </div>
            <ul className="mt-3 text-sm space-y-1">
              {(s.records || []).map((r, i) => (
                <li key={i}>
                  {r.student.firstName} {r.student.lastName}: {r.status}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!rows.length && !error && (
          <p className="es-muted text-sm">No attendance sessions yet.</p>
        )}
      </div>
    </div>
  );
}
