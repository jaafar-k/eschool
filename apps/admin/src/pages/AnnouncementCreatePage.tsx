import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Megaphone } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

export function AnnouncementCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.classes
      .list()
      .then(setClasses)
      .catch((e) => setError(e.message));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.announcements.create({ classId, title, body });
      navigate('/announcements');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title={t('announcements.create')}
        icon={Megaphone}
        backTo="/announcements"
        backLabel={t('announcements.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <label className="block text-sm">
          <span className="es-label">{t('classes.classCol')}</span>
          <select
            className="mt-1 w-full es-input"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            required
          >
            <option value="">—</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('announcements.titleLabel')}</span>
          <input
            className="mt-1 w-full es-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('announcements.body')}</span>
          <textarea
            className="mt-1 w-full es-input"
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.create')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/announcements')}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
