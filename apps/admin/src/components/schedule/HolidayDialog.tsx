import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../Modal';
import { api, type ScheduleHoliday } from '../../lib/api';

type Scope = 'class' | 'school';

type Props = {
  classId: string;
  classLabel: string;
  /** Editing when set. */
  holiday?: ScheduleHoliday | null;
  /** Prefilled YYYY-MM-DD for new holidays. */
  date: string;
  onClose: () => void;
  onSaved: () => void;
};

export function HolidayDialog({
  classId,
  classLabel,
  holiday,
  date: initialDate,
  onClose,
  onSaved,
}: Props) {
  const { t } = useTranslation();
  const formId = useId();
  const [date, setDate] = useState(holiday ? holiday.date.slice(0, 10) : initialDate);
  const [name, setName] = useState(holiday?.name ?? '');
  const [scope, setScope] = useState<Scope>(
    holiday && holiday.classId === null ? 'school' : 'class',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const payload = {
      date,
      name: name.trim(),
      classId: scope === 'class' ? (holiday?.classId ?? classId) : null,
    };
    try {
      if (holiday) await api.schedule.holidays.update(holiday.id, payload);
      else await api.schedule.holidays.create(payload);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
      setBusy(false);
    }
  }

  async function onRemove() {
    if (!holiday || !window.confirm(t('schedule.confirmRemoveHoliday'))) return;
    setBusy(true);
    setError('');
    try {
      await api.schedule.holidays.remove(holiday.id);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
      setBusy(false);
    }
  }

  const classScopeLabel = holiday?.class?.name ?? classLabel;

  return (
    <Modal
      open
      title={holiday ? t('schedule.editHoliday') : t('schedule.addHoliday')}
      onClose={onClose}
      footer={
        <>
          {holiday ? (
            <button
              type="button"
              className="es-btn es-btn--ghost es-btn--danger me-auto"
              onClick={onRemove}
              disabled={busy}
            >
              {t('schedule.removeHoliday')}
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
              : holiday
                ? t('common.save')
                : t('schedule.markHoliday')}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} className="grid gap-3">
        {error && <p className="es-error m-0">{error}</p>}
        <label className="text-sm">
          <span className="es-label">{t('common.date')}</span>
          <input
            className="mt-1 w-full es-input"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>
        <label className="text-sm">
          <span className="es-label">{t('schedule.holidayName')}</span>
          <input
            className="mt-1 w-full es-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('schedule.holidayNamePlaceholder')}
            required
          />
        </label>
        <fieldset className="text-sm border-0 p-0 m-0">
          <legend className="es-label mb-1">{t('schedule.holidayScope')}</legend>
          <div className="es-segmented" role="radiogroup">
            {(['class', 'school'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={scope === s}
                className={scope === s ? 'is-active' : ''}
                onClick={() => setScope(s)}
              >
                {s === 'class'
                  ? t('schedule.scopeClass', { name: classScopeLabel })
                  : t('schedule.scopeSchool')}
              </button>
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
