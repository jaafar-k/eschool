import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

const roles = ['ADMIN', 'ORG_ADMIN', 'TEACHER', 'PARENT', 'STUDENT'] as const;

export function UserCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    email: '',
    password: 'Password1',
    firstName: '',
    lastName: '',
    role: 'STUDENT' as (typeof roles)[number],
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.users.create(form);
      navigate('/users');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title={t('users.create')}
        icon={UserPlus}
        backTo="/users"
        backLabel={t('users.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 grid gap-3 sm:grid-cols-2">
        {(
          [
            ['firstName', 'users.firstName'],
            ['lastName', 'users.lastName'],
            ['email', 'users.email'],
            ['password', 'users.password'],
          ] as const
        ).map(([key, labelKey]) => (
          <label key={key} className="text-sm">
            <span className="es-label">{t(labelKey)}</span>
            <input
              className="mt-1 w-full es-input"
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              required
              type={
                key === 'password' ? 'password' : key === 'email' ? 'email' : 'text'
              }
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
        <div className="sm:col-span-2 flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.create')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/users')}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
