import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';

type Announcement = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  class?: { name: string };
  author?: { firstName: string; lastName: string };
};

export function AnnouncementsPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const [a, c] = await Promise.all([
      api.announcements.list(),
      api.classes.list(),
    ]);
    setItems(a as Announcement[]);
    setClasses(c);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await api.announcements.create({ classId, title, body });
      setTitle('');
      setBody('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">{t('announcements.title')}</h1>
      {error && <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>}

      <form
        onSubmit={onCreate}
        className="es-card p-5 space-y-3 max-w-xl"
      >
        <h2 className="font-medium">New announcement</h2>
        <select
          className="w-full es-input"
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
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
          className="w-full es-input"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <textarea
          className="w-full es-input"
          placeholder="Message"
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
        />
        <button type="submit" className="es-btn">
          Post
        </button>
      </form>

      <div className="space-y-3">
        {items.map((a) => (
          <div
            key={a.id}
            className="es-card p-5"
          >
            <div className="font-medium">{a.title}</div>
            <div className="text-xs es-muted mt-1">
              {a.class?.name} · {a.author?.firstName} {a.author?.lastName} ·{' '}
              {new Date(a.createdAt).toLocaleString()}
            </div>
            <p className="mt-2 text-sm whitespace-pre-wrap">
              {a.body}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
