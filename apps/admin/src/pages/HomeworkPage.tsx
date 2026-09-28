import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';

type Assignment = {
  id: string;
  type: string;
  title: string;
  subject: string;
  dueAt: string;
  description?: string;
  class?: { name: string };
};

type Attachment = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
};

export function HomeworkPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState<Assignment[]>([]);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [filterType, setFilterType] = useState('');
  const [form, setForm] = useState({
    type: 'HOMEWORK',
    title: '',
    description: '',
    subject: '',
    classId: '',
    dueAt: '',
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    subject: '',
    type: 'HOMEWORK',
    dueAt: '',
  });
  const [attachFor, setAttachFor] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [error, setError] = useState('');

  async function load() {
    const params = filterType ? `type=${filterType}` : '';
    const [a, c] = await Promise.all([
      api.assignments.list(params),
      api.classes.list(),
    ]);
    setItems(a);
    setClasses(c);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [filterType]);

  const tomorrowIso = useMemo(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      const dueAt = new Date(form.dueAt);
      dueAt.setUTCHours(12, 0, 0, 0);
      await api.assignments.create({
        ...form,
        dueAt: dueAt.toISOString(),
      });
      setForm({
        type: 'HOMEWORK',
        title: '',
        description: '',
        subject: '',
        classId: form.classId,
        dueAt: tomorrowIso,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  function startEdit(a: Assignment) {
    setEditingId(a.id);
    setEditForm({
      title: a.title,
      description: a.description || '',
      subject: a.subject,
      type: a.type,
      dueAt: a.dueAt.slice(0, 10),
    });
  }

  async function onSaveEdit(id: string) {
    try {
      const dueAt = new Date(editForm.dueAt);
      dueAt.setUTCHours(12, 0, 0, 0);
      await api.assignments.update(id, {
        title: editForm.title,
        description: editForm.description,
        subject: editForm.subject,
        type: editForm.type,
        dueAt: dueAt.toISOString(),
      });
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function openAttachments(id: string) {
    setAttachFor(id);
    try {
      setAttachments(await api.attachments.list('ASSIGNMENT', id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onUpload(file: File | null) {
    if (!file || !attachFor) return;
    try {
      await api.attachments.upload(file, {
        targetType: 'ASSIGNMENT',
        targetId: attachFor,
      });
      setAttachments(await api.attachments.list('ASSIGNMENT', attachFor));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onRemoveAttachment(id: string) {
    try {
      await api.attachments.remove(id);
      if (attachFor) {
        setAttachments(await api.attachments.list('ASSIGNMENT', attachFor));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-semibold">{t('homework.title')}</h1>
        <select
          className="es-input text-sm"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="">All types</option>
          <option value="HOMEWORK">Homework</option>
          <option value="TEST">Tests</option>
        </select>
      </div>
      {error && <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>}

      <form
        onSubmit={onCreate}
        className="es-card p-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <h2 className="sm:col-span-2 lg:col-span-3 font-medium">
          {t('homework.create')}
        </h2>
        <select
          className="es-input"
          value={form.type}
          onChange={(e) => setForm({ ...form, type: e.target.value })}
        >
          <option value="HOMEWORK">Homework</option>
          <option value="TEST">Test</option>
        </select>
        <select
          className="es-input"
          value={form.classId}
          onChange={(e) => setForm({ ...form, classId: e.target.value })}
          required
        >
          <option value="">Class</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          className="es-input"
          type="date"
          value={form.dueAt || tomorrowIso}
          onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
          required
        />
        <input
          className="es-input"
          placeholder="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          required
        />
        <input
          className="es-input"
          placeholder="Subject"
          value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
          required
        />
        <input
          className="es-input sm:col-span-2 lg:col-span-1"
          placeholder="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
        <button type="submit" className="es-btn w-fit">
          {t('common.create')}
        </button>
      </form>

      <div className="es-table-wrap">
        <table className="w-full text-sm">
          <thead className="es-thead">
            <tr>
              <th className="px-4 py-3">{t('homework.type')}</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Class</th>
              <th className="px-4 py-3">{t('homework.due')}</th>
              <th className="px-4 py-3">{t('semesters.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="es-tr">
                {editingId === a.id ? (
                  <>
                    <td className="px-4 py-3">
                      <select
                        className="es-input"
                        value={editForm.type}
                        onChange={(e) =>
                          setEditForm({ ...editForm, type: e.target.value })
                        }
                      >
                        <option value="HOMEWORK">Homework</option>
                        <option value="TEST">Test</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        className="es-input"
                        value={editForm.title}
                        onChange={(e) =>
                          setEditForm({ ...editForm, title: e.target.value })
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        className="es-input"
                        value={editForm.subject}
                        onChange={(e) =>
                          setEditForm({ ...editForm, subject: e.target.value })
                        }
                      />
                    </td>
                    <td className="px-4 py-3">{a.class?.name}</td>
                    <td className="px-4 py-3">
                      <input
                        className="es-input"
                        type="date"
                        value={editForm.dueAt}
                        onChange={(e) =>
                          setEditForm({ ...editForm, dueAt: e.target.value })
                        }
                      />
                    </td>
                    <td className="px-4 py-3 space-x-2">
                      <button
                        type="button"
                        className="es-btn"
                        onClick={() => onSaveEdit(a.id)}
                      >
                        {t('common.save')}
                      </button>
                      <button
                        type="button"
                        className="text-sm underline"
                        onClick={() => setEditingId(null)}
                      >
                        {t('semesters.cancel')}
                      </button>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-4 py-3">{a.type}</td>
                    <td className="px-4 py-3">{a.title}</td>
                    <td className="px-4 py-3">{a.subject}</td>
                    <td className="px-4 py-3">{a.class?.name}</td>
                    <td className="px-4 py-3">
                      {new Date(a.dueAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        className="text-sm underline"
                        onClick={() => startEdit(a)}
                      >
                        {t('semesters.edit')}
                      </button>
                      <button
                        type="button"
                        className="text-sm underline"
                        onClick={() => openAttachments(a.id)}
                      >
                        {t('homework.attachments')}
                      </button>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {attachFor && (
        <div className="es-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">{t('homework.attachments')}</h2>
            <button
              type="button"
              className="text-sm underline"
              onClick={() => setAttachFor(null)}
            >
              {t('semesters.cancel')}
            </button>
          </div>
          <input
            type="file"
            onChange={(e) => onUpload(e.target.files?.[0] ?? null)}
          />
          <ul className="text-sm space-y-2">
            {attachments.length === 0 && (
              <li className="es-muted">{t('homework.noAttachments')}</li>
            )}
            {attachments.map((att) => (
              <li
                key={att.id}
                className="flex items-center justify-between gap-2"
              >
                <a
                  className="underline"
                  href={api.attachments.downloadUrl(att.id)}
                  onClick={async (e) => {
                    e.preventDefault();
                    const token = localStorage.getItem('accessToken');
                    const res = await fetch(
                      api.attachments.downloadUrl(att.id),
                      {
                        headers: token
                          ? { Authorization: `Bearer ${token}` }
                          : {},
                      },
                    );
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = att.filename;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  {att.filename}
                </a>
                <button
                  type="button"
                  className="text-red-600 dark:text-red-400 text-sm"
                  onClick={() => onRemoveAttachment(att.id)}
                >
                  {t('semesters.delete')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
