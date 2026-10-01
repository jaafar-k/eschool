import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Coffee, BookOpen } from 'lucide-react';
import { Modal } from '../Modal';
import {
  api,
  type ScheduleSession,
  type ScheduleSessionKind,
} from '../../lib/api';
import { toLocalInput } from '../../lib/calendar';

export type CourseOpt = {
  id: string;
  name: string;
  classId: string;
  teacherId?: string;
};

export type ClassOpt = {
  id: string;
  name: string;
  group?: { id: string; name: string } | null;
};

type Props = {
  classId: string;
  classLabel: string;
  /** Courses available in the dialog (section or teacher-scoped). */
  courses: CourseOpt[];
  /** When set, show a class picker (teacher view / cross-section create). */
  classOptions?: ClassOpt[];
  /** Editing an existing session when set. */
  session?: ScheduleSession | null;
  /** Prefill for new sessions. */
  initial?: { kind: ScheduleSessionKind; startsAt: Date; endsAt: Date };
  onClose: () => void;
  onSaved: () => void;
};

type FormState = {
  kind: ScheduleSessionKind;
  classId: string;
  courseId: string;
  title: string;
  subject: string;
  room: string;
  startsAt: string;
  endsAt: string;
};

function initialForm(
  session: ScheduleSession | null | undefined,
  initial: Props['initial'],
  fallbackClassId: string,
): FormState {
  if (session) {
    return {
      kind: session.kind ?? 'LESSON',
      classId: session.classId,
      courseId: session.courseId ?? '',
      title: session.title,
      subject: session.subject,
      room: session.room ?? '',
      startsAt: toLocalInput(new Date(session.startsAt)),
      endsAt: toLocalInput(new Date(session.endsAt)),
    };
  }
  const start = initial?.startsAt ?? new Date();
  const end = initial?.endsAt ?? new Date(start.getTime() + 60 * 60000);
  return {
    kind: initial?.kind ?? 'LESSON',
    classId: fallbackClassId,
    courseId: '',
    title: '',
    subject: '',
    room: '',
    startsAt: toLocalInput(start),
    endsAt: toLocalInput(end),
  };
}

export function SessionDialog({
  classId,
  classLabel,
  courses,
  classOptions,
  session,
  initial,
  onClose,
  onSaved,
}: Props) {
  const { t } = useTranslation();
  const formId = useId();
  const [form, setForm] = useState<FormState>(() =>
    initialForm(session, initial, classId),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isBreak = form.kind === 'BREAK';
  const isEdit = !!session;
  const pickClass = !!classOptions?.length && !isEdit;
  const visibleCourses = pickClass
    ? courses.filter((c) => !form.classId || c.classId === form.classId)
    : courses;

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function onStartChange(startsAt: string) {
    setForm((f) => {
      // Keep duration when moving the start
      const prevDur =
        new Date(f.endsAt).getTime() - new Date(f.startsAt).getTime();
      const dur = prevDur > 0 ? prevDur : 60 * 60000;
      const end = new Date(new Date(startsAt).getTime() + dur);
      return {
        ...f,
        startsAt,
        endsAt: Number.isNaN(end.getTime()) ? f.endsAt : toLocalInput(end),
      };
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const startsAt = new Date(form.startsAt);
    const endsAt = new Date(form.endsAt);
    if (!(endsAt > startsAt)) {
      setError(t('schedule.endAfterStart'));
      return;
    }
    const course = courses.find((c) => c.id === form.courseId);
    const resolvedClassId =
      form.classId || course?.classId || classId;
    if (!resolvedClassId) {
      setError(t('schedule.sectionRequired'));
      return;
    }
    setBusy(true);
    setError('');
    const payload = {
      classId: resolvedClassId,
      kind: form.kind,
      title: form.title.trim(),
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      ...(isBreak
        ? { courseId: null, subject: '', room: '' }
        : {
            courseId: form.courseId || null,
            subject: form.subject.trim(),
            room: form.room,
          }),
    };
    try {
      if (session) await api.schedule.update(session.id, payload);
      else await api.schedule.create(payload);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!session || !window.confirm(t('common.confirmDelete'))) return;
    setBusy(true);
    setError('');
    try {
      await api.schedule.remove(session.id);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
      setBusy(false);
    }
  }

  const title = isEdit
    ? isBreak
      ? t('schedule.editBreak')
      : t('schedule.edit')
    : isBreak
      ? t('schedule.addBreak')
      : t('schedule.create');

  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          {isEdit ? (
            <button
              type="button"
              className="es-btn es-btn--ghost es-btn--danger me-auto"
              onClick={onDelete}
              disabled={busy}
            >
              {t('common.delete')}
            </button>
          ) : null}
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={onClose}
            disabled={busy}
          >
            {t('common.cancel')}
          </button>
          <button type="submit" form={formId} className="es-btn" disabled={busy}>
            {busy
              ? t('common.loading')
              : isEdit
                ? t('common.save')
                : t('common.create')}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
        {error && <p className="es-error sm:col-span-2 m-0">{error}</p>}
        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
          <div className="es-segmented" role="radiogroup" aria-label={t('schedule.kind')}>
            {(['LESSON', 'BREAK'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={form.kind === k}
                className={form.kind === k ? 'is-active' : ''}
                onClick={() => set('kind', k)}
              >
                {k === 'LESSON' ? <BookOpen size={14} /> : <Coffee size={14} />}
                {k === 'LESSON' ? t('schedule.lesson') : t('schedule.break')}
              </button>
            ))}
          </div>
          <span className="text-xs es-muted">
            {pickClass ? t('schedule.pickSectionHint') : classLabel}
          </span>
        </div>

        {pickClass ? (
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('classes.section')}</span>
            <select
              className="mt-1 w-full es-input"
              value={form.classId}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  classId: e.target.value,
                  courseId: '',
                }))
              }
              required
            >
              <option value="">—</option>
              {classOptions!.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.group ? `${c.group.name} · ${c.name}` : c.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {isBreak ? (
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('schedule.breakName')}</span>
            <input
              className="mt-1 w-full es-input"
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder={t('schedule.breakNamePlaceholder')}
              required
            />
          </label>
        ) : (
          <>
            <label className="text-sm sm:col-span-2">
              <span className="es-label">{t('schedule.courseOptional')}</span>
              <select
                className="mt-1 w-full es-input"
                value={form.courseId}
                onChange={(e) => {
                  const courseId = e.target.value;
                  const course = courses.find((c) => c.id === courseId);
                  setForm((f) => ({
                    ...f,
                    courseId,
                    ...(course ? { classId: course.classId } : {}),
                    ...(course && !f.title ? { title: course.name } : {}),
                    ...(course && !f.subject ? { subject: course.name } : {}),
                  }));
                }}
              >
                <option value="">—</option>
                {visibleCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="es-label">{t('common.title')}</span>
              <input
                className="mt-1 w-full es-input"
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
                required
              />
            </label>
            <label className="text-sm">
              <span className="es-label">{t('grades.subject')}</span>
              <input
                className="mt-1 w-full es-input"
                value={form.subject}
                onChange={(e) => set('subject', e.target.value)}
                required
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="es-label">{t('schedule.room')}</span>
              <input
                className="mt-1 w-full es-input"
                value={form.room}
                onChange={(e) => set('room', e.target.value)}
              />
            </label>
          </>
        )}

        <label className="text-sm">
          <span className="es-label">{t('schedule.startsAt')}</span>
          <input
            className="mt-1 w-full es-input"
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => onStartChange(e.target.value)}
            required
          />
        </label>
        <label className="text-sm">
          <span className="es-label">{t('schedule.endsAt')}</span>
          <input
            className="mt-1 w-full es-input"
            type="datetime-local"
            value={form.endsAt}
            min={form.startsAt}
            onChange={(e) => set('endsAt', e.target.value)}
            required
          />
        </label>
      </form>
    </Modal>
  );
}
