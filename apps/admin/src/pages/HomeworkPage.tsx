import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ClipboardList,
  Pencil,
  Paperclip,
  Check,
  X,
  Trash2,
} from 'lucide-react';
import { api, getAccessToken } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import {
  BulkDeleteBar,
  DeleteRowButton,
  RowCheckbox,
  SelectAllTh,
} from '../components/BulkActions';
import { useServerListQuery } from '../hooks/useServerListQuery';
import { useRowSelection } from '../hooks/useRowSelection';
import { Select } from '../components/Select';
import { toast } from '../lib/toast';

type Assignment = {
  id: string;
  type: string;
  title: string;
  subject: string;
  dueAt: string;
  description?: string;
  expectedMinutes?: number | null;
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
  const [reloadToken, setReloadToken] = useState(0);
  const reload = useCallback(() => setReloadToken((n) => n + 1), []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    subject: '',
    type: 'HOMEWORK',
    dueAt: '',
    expectedMinutes: '',
  });
  const [attachFor, setAttachFor] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [attachmentsHasMore, setAttachmentsHasMore] = useState(false);
  const attachPageSize = 50;

  const load = useCallback(
    async ({
      page,
      pageSize,
      query,
      filter,
      sortKey,
      sortDir,
    }: {
      page: number;
      pageSize: number;
      query: string;
      filter: string;
      sortKey: string;
      sortDir: 'asc' | 'desc';
    }) => {
      const res = await api.assignments.list({
        limit: pageSize,
        offset: (page - 1) * pageSize,
        q: query.trim() || undefined,
        type: filter || undefined,
        sort: sortKey || 'due',
        dir: sortDir,
      });
      return { items: res.assignments, total: res.total };
    },
    [],
  );

  const list = useServerListQuery<Assignment>({
    load,
    defaultSortKey: 'due',
    defaultSortDir: 'asc',
    reloadToken,
    onError: (m) => toast.error(m),
  });

  const pageIds = useMemo(
    () => list.pageItems.map((a) => a.id),
    [list.pageItems],
  );
  const sel = useRowSelection(pageIds);

  function startEdit(a: Assignment) {
    setEditingId(a.id);
    setEditForm({
      title: a.title,
      description: a.description || '',
      subject: a.subject,
      type: a.type,
      dueAt: a.dueAt.slice(0, 10),
      expectedMinutes:
        a.expectedMinutes != null ? String(a.expectedMinutes) : '',
    });
  }

  async function onSaveEdit(id: string) {
    try {
      const dueAt = new Date(editForm.dueAt);
      dueAt.setUTCHours(12, 0, 0, 0);
      const minutes = editForm.expectedMinutes.trim();
      await api.assignments.update(id, {
        title: editForm.title,
        description: editForm.description,
        subject: editForm.subject,
        type: editForm.type,
        dueAt: dueAt.toISOString(),
        expectedMinutes: minutes ? Number(minutes) : null,
      });
      setEditingId(null);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    try {
      await api.assignments.remove(id);
      sel.clear();
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onBulkDelete() {
    if (
      !window.confirm(
        t('common.confirmBulkDelete', { count: sel.selectedIds.length }),
      )
    ) {
      return;
    }
    try {
      await api.assignments.bulkRemove(sel.selectedIds);
      sel.clear();
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function loadAttachments(id: string, reset = true) {
    try {
      const offset = reset ? 0 : attachments.length;
      const res = await api.attachments.list('ASSIGNMENT', id, {
        limit: attachPageSize,
        offset,
      });
      setAttachments((prev) =>
        reset ? res.attachments : [...prev, ...res.attachments],
      );
      setAttachmentsHasMore(res.hasMore);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function openAttachments(id: string) {
    setAttachFor(id);
    setAttachments([]);
    setAttachmentsHasMore(false);
    await loadAttachments(id, true);
  }

  async function onUpload(file: File | null) {
    if (!file || !attachFor) return;
    try {
      await api.attachments.upload(file, {
        targetType: 'ASSIGNMENT',
        targetId: attachFor,
      });
      await loadAttachments(attachFor, true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onRemoveAttachment(id: string) {
    try {
      await api.attachments.remove(id);
      if (attachFor) {
        await loadAttachments(attachFor, true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div>
      <PageHeader
        title={t('homework.title')}
        icon={ClipboardList}
        createTo="/homework/new"
        createLabel={t('homework.create')}
      />

      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('common.search')}
        filter={list.filter}
        onFilterChange={list.setFilter}
        filterLabel={t('homework.type')}
        filterOptions={[
          { value: '', label: t('common.all') },
          { value: 'HOMEWORK', label: t('homework.homework') },
          { value: 'TEST', label: t('homework.test') },
        ]}
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />
      <BulkDeleteBar
        selectedCount={sel.selectedIds.length}
        onBulkDelete={onBulkDelete}
      />
      <div className="es-table-wrap overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="es-thead">
            <tr>
              <SelectAllTh
                checked={sel.allPageSelected}
                indeterminate={sel.somePageSelected}
                onChange={sel.toggleAllOnPage}
              />
              <SortableTh
                label={t('homework.type')}
                sortKey="type"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('common.title')}
                sortKey="title"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('grades.subject')}
                sortKey="subject"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3">{t('classes.classCol')}</th>
              <SortableTh
                label={t('homework.due')}
                sortKey="due"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3">{t('semesters.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((a) => (
              <tr key={a.id} className="es-tr">
                <RowCheckbox
                  checked={sel.isSelected(a.id)}
                  onChange={() => sel.toggle(a.id)}
                />
                {editingId === a.id ? (
                  <>
                    <td className="px-4 py-3">
                      <Select
                        size="sm"
                        value={editForm.type}
                        onChange={(type) =>
                          setEditForm({ ...editForm, type })
                        }
                        options={[
                          { value: 'HOMEWORK', label: t('homework.homework') },
                          { value: 'TEST', label: t('homework.test') },
                        ]}
                      />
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
                      <div className="space-y-1">
                        <input
                          className="es-input"
                          type="date"
                          value={editForm.dueAt}
                          onChange={(e) =>
                            setEditForm({ ...editForm, dueAt: e.target.value })
                          }
                        />
                        <input
                          className="es-input"
                          type="number"
                          min={1}
                          placeholder={t('homework.expectedMinutesHint')}
                          value={editForm.expectedMinutes}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              expectedMinutes: e.target.value,
                            })
                          }
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="es-btn inline-flex items-center gap-1 text-xs py-1.5 px-2.5"
                          onClick={() => onSaveEdit(a.id)}
                        >
                          <Check size={14} />
                          {t('common.save')}
                        </button>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-xs es-muted"
                          onClick={() => setEditingId(null)}
                        >
                          <X size={14} />
                          {t('common.cancel')}
                        </button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-4 py-3">{a.type}</td>
                    <td className="px-4 py-3 font-medium">
                      <Link
                        to={`/homework/${a.id}`}
                        className="hover:text-[color:var(--brand-fg)]"
                      >
                        {a.title}
                      </Link>
                      {a.expectedMinutes != null ? (
                        <div className="es-muted text-xs mt-0.5">
                          {t('homework.minutesShort', {
                            count: a.expectedMinutes,
                          })}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">{a.subject}</td>
                    <td className="px-4 py-3">{a.class?.name}</td>
                    <td className="px-4 py-3">
                      {new Date(a.dueAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <Link
                          to={`/homework/${a.id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-fg)]"
                        >
                          {t('homework.detail')}
                        </Link>
                        <button
                          type="button"
                          className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-fg)]"
                          onClick={() => startEdit(a)}
                          aria-label={t('semesters.edit')}
                          title={t('semesters.edit')}
                        >
                          <Pencil size={13} />
                          <span className="es-action-label">{t('semesters.edit')}</span>
                        </button>
                        <button
                          type="button"
                          className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-fg)]"
                          onClick={() => openAttachments(a.id)}
                          aria-label={t('homework.attachments')}
                          title={t('homework.attachments')}
                        >
                          <Paperclip size={13} />
                          <span className="es-action-label">
                            {t('homework.attachments')}
                          </span>
                        </button>
                        <DeleteRowButton onClick={() => onDelete(a.id)} />
                      </div>
                    </td>
                  </>
                )}
              </tr>
            ))}
            {list.total === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center es-muted">
                  {t('common.noResults')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {attachFor && (
        <div className="es-card p-5 space-y-3 mt-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium inline-flex items-center gap-2">
              <Paperclip size={16} />
              {t('homework.attachments')}
            </h2>
            <button
              type="button"
              className="text-sm es-muted"
              onClick={() => setAttachFor(null)}
            >
              {t('common.cancel')}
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
                    const token = getAccessToken();
                    const res = await fetch(
                      api.attachments.downloadUrl(att.id),
                      {
                        headers: token
                          ? { Authorization: `Bearer ${token}` }
                          : {},
                        credentials: 'include',
                      },
                    );
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const aEl = document.createElement('a');
                    aEl.href = url;
                    aEl.download = att.filename;
                    aEl.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  {att.filename}
                </a>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs text-[color:var(--brand-secondary-fg)]"
                  onClick={() => onRemoveAttachment(att.id)}
                >
                  <Trash2 size={13} />
                  {t('semesters.delete')}
                </button>
              </li>
            ))}
          </ul>
          {attachmentsHasMore && attachFor ? (
            <button
              type="button"
              className="es-btn es-btn--ghost text-sm"
              onClick={() => void loadAttachments(attachFor, false)}
            >
              {t('common.loadMore', { defaultValue: 'Load more' })}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
