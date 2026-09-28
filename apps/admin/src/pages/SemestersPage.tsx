import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';

type Semester = {
  id: string;
  name: string;
  sortOrder: number;
  startsAt?: string | null;
  endsAt?: string | null;
};

export function SemestersPage() {
  const { t } = useTranslation();
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [form, setForm] = useState({ name: '', sortOrder: '0' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setSemesters(await api.semesters.list());
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await api.semesters.create({
        name: form.name,
        sortOrder: Number(form.sortOrder) || 0,
      });
      setForm({ name: '', sortOrder: String(semesters.length) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onSaveEdit(id: string) {
    try {
      await api.semesters.update(id, { name: editName });
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onDelete(id: string) {
    try {
      await api.semesters.remove(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">{t('semesters.title')}</h1>
      <p className="text-sm es-muted">{t('semesters.subtitle')}</p>
      {error && <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>}

      <form
        onSubmit={onCreate}
        className="es-card p-5 grid gap-3 sm:grid-cols-3"
      >
        <h2 className="sm:col-span-3 font-medium">{t('semesters.create')}</h2>
        <input
          className="es-input"
          placeholder={t('semesters.name')}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <input
          className="es-input"
          placeholder={t('semesters.sortOrder')}
          value={form.sortOrder}
          onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
          type="number"
          min={0}
        />
        <button type="submit" className="es-btn w-fit">
          {t('common.create')}
        </button>
      </form>

      <div className="es-table-wrap">
        <table className="w-full text-sm">
          <thead className="es-thead">
            <tr>
              <th className="px-4 py-3">{t('semesters.name')}</th>
              <th className="px-4 py-3">{t('semesters.sortOrder')}</th>
              <th className="px-4 py-3">{t('semesters.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {semesters.map((s) => (
              <tr key={s.id} className="es-tr">
                <td className="px-4 py-3">
                  {editingId === s.id ? (
                    <input
                      className="es-input"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                    />
                  ) : (
                    s.name
                  )}
                </td>
                <td className="px-4 py-3">{s.sortOrder}</td>
                <td className="px-4 py-3 space-x-2">
                  {editingId === s.id ? (
                    <>
                      <button
                        type="button"
                        className="es-btn text-xs"
                        onClick={() => onSaveEdit(s.id)}
                      >
                        {t('common.save')}
                      </button>
                      <button
                        type="button"
                        className="text-xs es-muted"
                        onClick={() => setEditingId(null)}
                      >
                        {t('semesters.cancel')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="text-xs underline"
                        onClick={() => {
                          setEditingId(s.id);
                          setEditName(s.name);
                        }}
                      >
                        {t('semesters.edit')}
                      </button>
                      <button
                        type="button"
                        className="text-xs text-red-600 dark:text-red-400"
                        onClick={() => onDelete(s.id)}
                      >
                        {t('semesters.delete')}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
