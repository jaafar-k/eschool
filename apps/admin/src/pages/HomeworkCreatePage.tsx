import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardList } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Select } from '../components/Select';
import { toast } from '../lib/toast';

export function HomeworkCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);

  const [busy, setBusy] = useState(false);
  const tomorrowIso = useMemo(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }, []);
  const [form, setForm] = useState({
    type: 'HOMEWORK',
    title: '',
    description: '',
    subject: '',
    classId: '',
    dueAt: '',
    expectedMinutes: '',
    gradingMode: 'NONE',
    maxScore: '',
    maxRetries: '0',
  });

  useEffect(() => {
    api.classes
      .listAll()
      .then(setClasses)
      .catch((e) => toast.error(e.message));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      const dueAt = new Date(form.dueAt || tomorrowIso);
      dueAt.setUTCHours(12, 0, 0, 0);
      const minutes = form.expectedMinutes.trim();
      const maxScore = form.maxScore.trim();
      const maxRetries = form.maxRetries.trim();
      const quizMode =
        form.gradingMode === 'AUTO' || form.gradingMode === 'MIXED';
      const created = await api.assignments.create({
        type: form.type,
        title: form.title,
        description: form.description,
        subject: form.subject,
        classId: form.classId,
        dueAt: dueAt.toISOString(),
        gradingMode: form.gradingMode,
        ...(minutes ? { expectedMinutes: Number(minutes) } : {}),
        ...(form.gradingMode !== 'NONE' && maxScore
          ? { maxScore: Number(maxScore) }
          : {}),
        ...(quizMode
          ? { maxRetries: Math.max(0, Number(maxRetries) || 0) }
          : {}),
      });
      navigate(`/homework/${created.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title={t('homework.create')}
        icon={ClipboardList}
        backTo="/homework"
        backLabel={t('homework.title')}
      />

      <form onSubmit={onSubmit} className="es-card p-5 grid gap-3 sm:grid-cols-2">
        <Select
          className="text-sm"
          label={t('homework.type')}
          value={form.type}
          onChange={(type) => setForm({ ...form, type })}
          options={[
            { value: 'HOMEWORK', label: t('homework.homework') },
            { value: 'TEST', label: t('homework.test') },
          ]}
        />
        <Select
          className="text-sm"
          label={t('classes.classCol')}
          name="classId"
          value={form.classId}
          onChange={(classId) => setForm({ ...form, classId })}
          required
          options={classes.map((c) => ({ value: c.id, label: c.name }))}
        />
        <label className="text-sm">
          <span className="es-label">{t('homework.due')}</span>
          <input
            className="mt-1 w-full es-input"
            type="date"
            value={form.dueAt || tomorrowIso}
            onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
            required
          />
        </label>
        <label className="text-sm">
          <span className="es-label">{t('grades.subject')}</span>
          <input
            className="mt-1 w-full es-input"
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            required
          />
        </label>
        <label className="text-sm">
          <span className="es-label">{t('homework.expectedMinutes')}</span>
          <input
            className="mt-1 w-full es-input"
            type="number"
            min={1}
            value={form.expectedMinutes}
            onChange={(e) =>
              setForm({ ...form, expectedMinutes: e.target.value })
            }
            placeholder={t('homework.expectedMinutesHint')}
          />
        </label>
        <div className="text-sm">
          <Select
            label={t('homework.gradingMode')}
            value={form.gradingMode}
            onChange={(gradingMode) => setForm({ ...form, gradingMode })}
            options={[
              { value: 'NONE', label: t('homework.gradingNone') },
              { value: 'MANUAL', label: t('homework.gradingManual') },
              { value: 'AUTO', label: t('homework.gradingAuto') },
            ]}
          />
          <span className="block text-xs es-muted mt-1">
            {t('homework.gradingHint')}
          </span>
        </div>
        {form.gradingMode !== 'NONE' ? (
          <label className="text-sm">
            <span className="es-label">{t('homework.maxScore')}</span>
            <input
              className="mt-1 w-full es-input"
              type="number"
              min={0}
              step="0.5"
              value={form.maxScore}
              onChange={(e) => setForm({ ...form, maxScore: e.target.value })}
              placeholder="10"
            />
          </label>
        ) : (
          <div className="hidden sm:block" />
        )}
        {form.gradingMode === 'AUTO' || form.gradingMode === 'MIXED' ? (
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('homework.maxRetries')}</span>
            <input
              className="mt-1 w-full es-input"
              type="number"
              min={0}
              step={1}
              value={form.maxRetries}
              onChange={(e) => setForm({ ...form, maxRetries: e.target.value })}
              placeholder="0"
            />
            <span className="block text-xs es-muted mt-1">
              {t('homework.maxRetriesHint')}
            </span>
          </label>
        ) : null}
        <label className="text-sm sm:col-span-2">
          <span className="es-label">{t('common.title')}</span>
          <input
            className="mt-1 w-full es-input"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="es-label">{t('announcements.body')}</span>
          <input
            className="mt-1 w-full es-input"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </label>
        <div className="sm:col-span-2 flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.create')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/homework')}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
