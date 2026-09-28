import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type User } from '../lib/api';

const roles = ['ADMIN', 'TEACHER', 'PARENT', 'STUDENT'] as const;

export function UsersPage() {
  const { t } = useTranslation();
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    email: '',
    password: 'Password1',
    firstName: '',
    lastName: '',
    role: 'STUDENT' as (typeof roles)[number],
  });

  async function load() {
    try {
      setUsers(await api.users.list());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.users.create(form);
      setForm({
        email: '',
        password: 'Password1',
        firstName: '',
        lastName: '',
        role: 'STUDENT',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">{t('users.title')}</h1>
      {error && <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>}

      <form
        onSubmit={onCreate}
        className="es-card p-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <h2 className="sm:col-span-2 lg:col-span-3 font-medium">{t('users.create')}</h2>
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
              type={key === 'password' ? 'password' : key === 'email' ? 'email' : 'text'}
            />
          </label>
        ))}
        <label className="text-sm">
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
        <div className="sm:col-span-2 lg:col-span-3">
          <button
            type="submit"
            className="es-btn"
          >
            {t('common.create')}
          </button>
        </div>
      </form>

      <div className="es-table-wrap">
        <table className="w-full text-sm">
          <thead className="es-thead">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="es-tr">
                <td className="px-4 py-3">
                  {u.firstName} {u.lastName}
                </td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">{u.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
