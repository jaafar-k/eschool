import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Megaphone } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Select } from '../components/Select';
import { toast } from '../lib/toast';

export function AnnouncementCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const isEdit = Boolean(editId);

  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(isEdit);

  useEffect(() => {
    api.classes
      .listAll()
      .then(setClasses)
      .catch((e) => toast.error(e.message));
  }, []);

  useEffect(() => {
    if (!isEdit || !editId) return;
    setLoading(true);
    api.announcements
      .get(editId)
      .then((a) => {
        setClassId(a.classId);
        setTitle(a.title);
        setBody(a.body);
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : t('common.error')))
      .finally(() => setLoading(false));
  }, [isEdit, editId, t]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      if (isEdit && editId) {
        await api.announcements.update(editId, { classId, title, body });
      } else {
        await api.announcements.create({ classId, title, body });
      }
      navigate('/announcements');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="es-muted">{t('common.loading')}</p>;
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title={isEdit ? t('announcements.edit') : t('announcements.create')}
        icon={Megaphone}
        backTo="/announcements"
        backLabel={t('announcements.title')}
      />

      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <Select
          className="block text-sm"
          label={t('classes.classCol')}
          name="classId"
          value={classId}
          onChange={setClassId}
          required
          options={classes.map((c) => ({ value: c.id, label: c.name }))}
        />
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
            {busy
              ? t('common.loading')
              : isEdit
                ? t('common.save')
                : t('common.create')}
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
