import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserPen } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

const roles = ['ADMIN', 'ORG_ADMIN', 'TEACHER', 'PARENT', 'STUDENT'] as const;

export function UserEditPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    role: 'STUDENT' as (typeof roles)[number],
  });

  useEffect(() => {
    if (!id) return;
    api.users
      .get(id)
      .then((u) => {
        setForm({
          email: u.email,
          password: '',
          firstName: u.firstName,
          lastName: u.lastName,
          role: u.role,
        });
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('common.error')))
      .finally(() => setLoading(false));
  }, [id, t]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        role: form.role,
      };
      if (form.password.trim()) payload.password = form.password;
      await api.users.update(id, payload);
      navigate('/users');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onDeactivate() {
    if (!id || !window.confirm(t('common.confirmDeactivate'))) return;
    setBusy(true);
    setError('');
    try {
      await api.users.remove(id);
      navigate('/users');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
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
        title={t('users.edit')}
        icon={UserPen}
        backTo="/users"
        backLabel={t('users.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 grid gap-3 sm:grid-cols-2">
        {(
          [
            ['firstName', 'users.firstName', false],
            ['lastName', 'users.lastName', false],
            ['email', 'users.email', false],
            ['password', 'users.passwordOptional', true],
          ] as const
        ).map(([key, labelKey, optional]) => (
          <label key={key} className="text-sm">
            <span className="es-label">{t(labelKey)}</span>
            <input
              className="mt-1 w-full es-input"
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              required={!optional}
              type={
                key === 'password' ? 'password' : key === 'email' ? 'email' : 'text'
              }
              autoComplete={key === 'password' ? 'new-password' : undefined}
            />
          </label>
        ))}
        <label className="text-sm sm:col-span-2">
          <span className="es-label">{t('users.role')}</span>
          <select
            className="mt-1 w-full es-input"
            value={form.role}
            onChange={(e) =>
              setForm({ ...form, role: e.target.value as (typeof roles)[number] })
            }
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <div className="sm:col-span-2 flex flex-wrap gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.save')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/users')}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost text-[color:var(--brand-secondary)] ml-auto"
            disabled={busy}
            onClick={onDeactivate}
          >
            {t('common.deactivate')}
          </button>
        </div>
      </form>
    </div>
  );
}
