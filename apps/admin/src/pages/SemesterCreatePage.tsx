import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarRange } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

function dateToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  d.setUTCHours(12, 0, 0, 0);
  return d.toISOString();
}

export function SemesterCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    sortOrder: '0',
    startsAt: '',
    endsAt: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.semesters.create({
        name: form.name,
        sortOrder: Number(form.sortOrder) || 0,
        startsAt: dateToIso(form.startsAt),
        endsAt: dateToIso(form.endsAt),
      });
      navigate('/semesters');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader
        title={t('semesters.create')}
        icon={CalendarRange}
        backTo="/semesters"
        backLabel={t('semesters.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <label className="block text-sm">
          <span className="es-label">{t('semesters.name')}</span>
          <input
            className="mt-1 w-full es-input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('semesters.sortOrder')}</span>
          <input
            className="mt-1 w-full es-input"
            type="number"
            min={0}
            value={form.sortOrder}
            onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
          />
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('semesters.startsAt')}</span>
          <input
            className="mt-1 w-full es-input"
            type="date"
            value={form.startsAt}
            onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
          />
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('semesters.endsAt')}</span>
          <input
            className="mt-1 w-full es-input"
            type="date"
            value={form.endsAt}
            onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
          />
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.create')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/semesters')}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
