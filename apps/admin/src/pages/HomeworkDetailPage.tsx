import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

type Step = {
  id: string;
  assignmentId: string;
  body: string;
  sortOrder: number;
};

type StudentRow = {
  student: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  done: boolean;
  submissionId: string | null;
  submissionText?: string | null;
  submittedAt?: string | null;
  score?: number | null;
  feedback?: string | null;
  gradedAt?: string | null;
  updatedAt: string | null;
};

type Detail = {
  id: string;
  type: string;
  title: string;
  description: string;
  subject: string;
  dueAt: string;
  expectedMinutes?: number | null;
  gradingMode?: 'NONE' | 'MANUAL' | 'AUTO' | 'MIXED';
  maxScore?: number | null;
  maxRetries?: number;
  class?: { id: string; name: string; group?: { name: string } | null };
  steps: Step[];
};

export function HomeworkDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [meta, setMeta] = useState({
    title: '',
    description: '',
    subject: '',
    type: 'HOMEWORK',
    dueAt: '',
    expectedMinutes: '',
    gradingMode: 'NONE',
    maxScore: '',
    maxRetries: '0',
  });
  const [newStep, setNewStep] = useState('');
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [stepDraft, setStepDraft] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [gradeDrafts, setGradeDrafts] = useState<
    Record<string, { score: string; feedback: string }>
  >({});

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [a, roster] = await Promise.all([
        api.assignments.get(id),
        api.assignments.students(id),
      ]);
      setDetail(a);
      setStudents(roster);
      setMeta({
        title: a.title,
        description: a.description ?? '',
        subject: a.subject,
        type: a.type,
        dueAt: a.dueAt.slice(0, 10),
        expectedMinutes:
          a.expectedMinutes != null ? String(a.expectedMinutes) : '',
        gradingMode: a.gradingMode ?? 'NONE',
        maxScore: a.maxScore != null ? String(a.maxScore) : '',
        maxRetries: a.maxRetries != null ? String(a.maxRetries) : '0',
      });
      const drafts: Record<string, { score: string; feedback: string }> = {};
      for (const row of roster) {
        drafts[row.student.id] = {
          score: row.score != null ? String(row.score) : '',
          feedback: row.feedback ?? '',
        };
      }
      setGradeDrafts(drafts);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
      setDetail(null);
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const doneCount = useMemo(
    () => students.filter((s) => s.done).length,
    [students],
  );

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => {
      const name = `${s.student.firstName} ${s.student.lastName}`.toLowerCase();
      return name.includes(q) || s.student.email.toLowerCase().includes(q);
    });
  }, [students, studentQuery]);

  async function onSaveMeta(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      const dueAt = new Date(meta.dueAt);
      dueAt.setUTCHours(12, 0, 0, 0);
      const minutes = meta.expectedMinutes.trim();
      const maxScore = meta.maxScore.trim();
      const maxRetries = meta.maxRetries.trim();
      const quizMode =
        meta.gradingMode === 'AUTO' || meta.gradingMode === 'MIXED';
      await api.assignments.update(id, {
        title: meta.title,
        description: meta.description,
        subject: meta.subject,
        type: meta.type,
        dueAt: dueAt.toISOString(),
        expectedMinutes: minutes ? Number(minutes) : null,
        gradingMode: meta.gradingMode,
        maxScore:
          meta.gradingMode === 'NONE'
            ? null
            : maxScore
              ? Number(maxScore)
              : null,
        maxRetries: quizMode ? Math.max(0, Number(maxRetries) || 0) : 0,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onSaveGrade(studentId: string) {
    if (!id) return;
    const draft = gradeDrafts[studentId] ?? { score: '', feedback: '' };
    setBusy(true);
    setError('');
    try {
      const scoreTrim = draft.score.trim();
      await api.assignments.grade(id, {
        studentId,
        score: scoreTrim === '' ? null : Number(scoreTrim),
        feedback: draft.feedback.trim() || null,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onAddStep(e: FormEvent) {
    e.preventDefault();
    if (!id || !newStep.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.assignments.addStep(id, { body: newStep.trim() });
      setNewStep('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onSaveStep(stepId: string) {
    if (!stepDraft.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.assignments.updateStep(stepId, { body: stepDraft.trim() });
      setEditingStepId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteStep(stepId: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    setBusy(true);
    setError('');
    try {
      await api.assignments.removeStep(stepId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onToggleDone(studentId: string, done: boolean) {
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      await api.assignments.setCompletion(id, { studentId, done: !done });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  const classLabel = detail?.class
    ? detail.class.group?.name
      ? `${detail.class.group.name} · ${detail.class.name}`
      : detail.class.name
    : '';

  if (loading) {
    return <p className="es-muted">{t('common.loading')}</p>;
  }

  if (!detail) {
    return (
      <div>
        <PageHeader
          title={t('homework.detail')}
          icon={ClipboardList}
          backTo="/homework"
          backLabel={t('homework.title')}
        />
        {error && <p className="es-error mb-4">{error}</p>}
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader
        title={detail.title}
        subtitle={[
          detail.type === 'TEST' ? t('homework.test') : t('homework.homework'),
          classLabel,
          detail.subject,
        ]
          .filter(Boolean)
          .join(' · ')}
        icon={ClipboardList}
        backTo="/homework"
        backLabel={t('homework.title')}
        actions={
          <Link
            to="/homework"
            className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
          >
            {t('homework.title')}
          </Link>
        }
      />
      {error && <p className="es-error">{error}</p>}

      <form onSubmit={onSaveMeta} className="es-card p-5 grid gap-3 sm:grid-cols-2">
        <h2 className="sm:col-span-2 text-sm font-semibold">
          {t('homework.details')}
        </h2>
        <label className="text-sm">
          <span className="es-label">{t('homework.type')}</span>
          <select
            className="mt-1 w-full es-input"
            value={meta.type}
            onChange={(e) => setMeta({ ...meta, type: e.target.value })}
          >
            <option value="HOMEWORK">{t('homework.homework')}</option>
            <option value="TEST">{t('homework.test')}</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="es-label">{t('homework.due')}</span>
          <input
            type="date"
            className="mt-1 w-full es-input"
            value={meta.dueAt}
            onChange={(e) => setMeta({ ...meta, dueAt: e.target.value })}
            required
          />
        </label>
        <label className="text-sm">
          <span className="es-label">{t('grades.subject')}</span>
          <input
            className="mt-1 w-full es-input"
            value={meta.subject}
            onChange={(e) => setMeta({ ...meta, subject: e.target.value })}
            required
          />
        </label>
        <label className="text-sm">
          <span className="es-label">{t('homework.expectedMinutes')}</span>
          <input
            type="number"
            min={1}
            className="mt-1 w-full es-input"
            value={meta.expectedMinutes}
            onChange={(e) =>
              setMeta({ ...meta, expectedMinutes: e.target.value })
            }
            placeholder={t('homework.expectedMinutesHint')}
          />
        </label>
        <label className="text-sm">
          <span className="es-label">{t('homework.gradingMode')}</span>
          <select
            className="mt-1 w-full es-input"
            value={meta.gradingMode}
            onChange={(e) =>
              setMeta({ ...meta, gradingMode: e.target.value })
            }
          >
            <option value="NONE">{t('homework.gradingNone')}</option>
            <option value="MANUAL">{t('homework.gradingManual')}</option>
            <option value="AUTO">{t('homework.gradingAuto')}</option>
          </select>
          <span className="block text-xs es-muted mt-1">
            {t('homework.gradingHint')}
          </span>
        </label>
        {meta.gradingMode !== 'NONE' ? (
          <label className="text-sm">
            <span className="es-label">{t('homework.maxScore')}</span>
            <input
              type="number"
              min={0}
              step="0.5"
              className="mt-1 w-full es-input"
              value={meta.maxScore}
              onChange={(e) => setMeta({ ...meta, maxScore: e.target.value })}
              placeholder="10"
            />
          </label>
        ) : (
          <div className="hidden sm:block" />
        )}
        {meta.gradingMode === 'AUTO' || meta.gradingMode === 'MIXED' ? (
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('homework.maxRetries')}</span>
            <input
              type="number"
              min={0}
              step={1}
              className="mt-1 w-full es-input"
              value={meta.maxRetries}
              onChange={(e) => setMeta({ ...meta, maxRetries: e.target.value })}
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
            value={meta.title}
            onChange={(e) => setMeta({ ...meta, title: e.target.value })}
            required
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="es-label">{t('announcements.body')}</span>
          <textarea
            className="mt-1 w-full es-input min-h-[72px]"
            value={meta.description}
            onChange={(e) =>
              setMeta({ ...meta, description: e.target.value })
            }
          />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.save')}
          </button>
        </div>
      </form>

      <section className="es-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[color:var(--line)] flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{t('homework.steps')}</h2>
          <span className="es-muted text-xs">
            {t('homework.stepCount', { count: detail.steps.length })}
          </span>
        </div>
        <ul className="divide-y divide-[color:var(--line)]">
          {detail.steps.map((step, i) => (
            <li key={step.id} className="px-4 py-3">
              {editingStepId === step.id ? (
                <div className="space-y-2">
                  <textarea
                    className="es-input text-sm w-full min-h-[64px]"
                    value={stepDraft}
                    onChange={(e) => setStepDraft(e.target.value)}
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="es-btn text-xs py-1.5 px-2.5"
                      disabled={busy}
                      onClick={() => void onSaveStep(step.id)}
                    >
                      {t('common.save')}
                    </button>
                    <button
                      type="button"
                      className="es-btn es-btn--ghost text-xs py-1.5 px-2.5"
                      onClick={() => setEditingStepId(null)}
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1 text-sm">
                    <span className="es-muted mr-1.5">{i + 1}.</span>
                    {step.body}
                  </div>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                    onClick={() => {
                      setEditingStepId(step.id);
                      setStepDraft(step.body);
                    }}
                  >
                    <Pencil size={13} />
                    {t('common.edit')}
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs es-muted"
                    onClick={() => void onDeleteStep(step.id)}
                  >
                    <Trash2 size={13} />
                    {t('common.delete')}
                  </button>
                </div>
              )}
            </li>
          ))}
          {detail.steps.length === 0 && (
            <li className="px-4 py-3 es-muted text-xs">
              {t('homework.emptySteps')}
            </li>
          )}
        </ul>
        <form
          onSubmit={onAddStep}
          className="px-4 py-3 border-t border-[color:var(--line)] flex flex-col sm:flex-row gap-2"
        >
          <input
            className="es-input text-sm flex-1"
            value={newStep}
            onChange={(e) => setNewStep(e.target.value)}
            placeholder={t('homework.stepHint')}
            required
          />
          <button
            type="submit"
            className="es-btn es-btn--ghost text-xs py-1.5 px-2.5 inline-flex items-center gap-1 shrink-0"
            disabled={busy || !newStep.trim()}
          >
            <Plus size={14} />
            {t('homework.addStep')}
          </button>
        </form>
      </section>

      <section className="es-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[color:var(--line)] flex flex-wrap items-center gap-2 justify-between">
          <h2 className="text-sm font-semibold">
            {t('homework.studentStatus')}
          </h2>
          <span className="es-muted text-xs">
            {t('homework.finishedOfTotal', {
              done: doneCount,
              total: students.length,
            })}
          </span>
        </div>
        <div className="px-4 py-2 border-b border-[color:var(--line)]">
          <input
            className="es-input text-sm w-full"
            value={studentQuery}
            onChange={(e) => setStudentQuery(e.target.value)}
            placeholder={t('common.search')}
          />
        </div>
        <ul className="divide-y divide-[color:var(--line)]">
          {filteredStudents.map((row) => {
            const graded = meta.gradingMode !== 'NONE';
            const draft = gradeDrafts[row.student.id] ?? {
              score: '',
              feedback: '',
            };
            return (
              <li key={row.student.id} className="px-4 py-3 text-sm space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">
                      {row.student.firstName} {row.student.lastName}
                    </div>
                    <div className="es-muted text-xs truncate">
                      {row.student.email}
                    </div>
                  </div>
                  <span
                    className={
                      row.done
                        ? 'text-xs font-semibold text-[color:var(--brand-primary)]'
                        : 'text-xs es-muted'
                    }
                  >
                    {row.done ? t('homework.done') : t('homework.notDone')}
                  </span>
                  {row.score != null && graded ? (
                    <span className="text-xs font-semibold">
                      {t('homework.scoreLabel', {
                        score: row.score,
                        max:
                          detail.maxScore != null
                            ? String(detail.maxScore)
                            : '—',
                      })}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className="es-btn es-btn--ghost text-xs py-1 px-2"
                    disabled={busy}
                    onClick={() => void onToggleDone(row.student.id, row.done)}
                  >
                    {row.done
                      ? t('homework.markUndone')
                      : t('homework.markDone')}
                  </button>
                </div>
                {row.submissionText ? (
                  <p className="text-xs es-muted whitespace-pre-wrap rounded-[var(--radius-sm)] bg-[var(--soft-bg)] px-2.5 py-2">
                    <span className="font-semibold text-[var(--page-fg)]">
                      {t('homework.submissionText')}:{' '}
                    </span>
                    {row.submissionText}
                  </p>
                ) : null}
                {graded ? (
                  <div className="grid gap-2 sm:grid-cols-[7rem_1fr_auto] items-end">
                    <label className="text-xs">
                      <span className="es-label">{t('homework.score')}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        className="mt-1 w-full es-input text-sm"
                        value={draft.score}
                        onChange={(e) =>
                          setGradeDrafts((prev) => ({
                            ...prev,
                            [row.student.id]: {
                              ...draft,
                              score: e.target.value,
                            },
                          }))
                        }
                        placeholder={
                          detail.maxScore != null
                            ? `0–${detail.maxScore}`
                            : '0'
                        }
                      />
                    </label>
                    <label className="text-xs">
                      <span className="es-label">{t('homework.feedback')}</span>
                      <input
                        className="mt-1 w-full es-input text-sm"
                        value={draft.feedback}
                        onChange={(e) =>
                          setGradeDrafts((prev) => ({
                            ...prev,
                            [row.student.id]: {
                              ...draft,
                              feedback: e.target.value,
                            },
                          }))
                        }
                        placeholder={t('homework.feedbackHint')}
                      />
                    </label>
                    <button
                      type="button"
                      className="es-btn text-xs py-1.5 px-2.5"
                      disabled={busy}
                      onClick={() => void onSaveGrade(row.student.id)}
                    >
                      {t('homework.saveGrade')}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
          {filteredStudents.length === 0 && (
            <li className="px-4 py-6 text-center es-muted text-sm">
              {t('common.noResults')}
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
