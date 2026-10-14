import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Select } from '../components/Select';
import { APP_ROLES, roleLabel } from '../components/RoleBadge';
import { toast } from '../lib/toast';

export function UserCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    email: '',
    password: 'Password1',
    firstName: '',
    lastName: '',
    role: 'STUDENT' as (typeof APP_ROLES)[number],
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      await api.users.create(form);
      navigate('/users');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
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
        <Select
          className="text-sm sm:col-span-2"
          label={t('users.role')}
          value={form.role}
          onChange={(value) =>
            setForm({ ...form, role: value as (typeof APP_ROLES)[number] })
          }
          options={APP_ROLES.map((r) => ({ value: r, label: roleLabel(t, r) }))}
        />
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
