import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquareWarning, Eye, EyeOff, Trash2, BookOpen } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { RoleBadge } from '../components/RoleBadge';
import { useListQuery } from '../hooks/useListQuery';

type ModComment = {
  id: string;
  targetType: string;
  targetId: string;
  body: string;
  createdAt: string;
  hiddenAt?: string | null;
  targetLabel?: string;
  blockedHits?: string[];
  hasBlockedLanguage?: boolean;
  author?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    role?: string;
  };
  hiddenBy?: { id: string; firstName: string; lastName: string } | null;
};

type BlockedCatalog = { en: string[]; fr: string[]; ar: string[] };

export function CommentsModerationPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ModComment[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState('all');
  const [targetType, setTargetType] = useState('');
  const [showWords, setShowWords] = useState(false);
  const [catalog, setCatalog] = useState<BlockedCatalog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (visibility && visibility !== 'all') {
        params.set('visibility', visibility);
      }
      if (targetType) params.set('targetType', targetType);
      params.set('take', '150');
      const q = params.toString();
      setRows(await api.comments.moderation(q));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [visibility, targetType, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadCatalog() {
    try {
      setCatalog(await api.comments.blockedWords());
      setShowWords(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
    }
  }

  const searchKeys = useCallback(
    (c: ModComment) => [
      c.body,
      c.targetType,
      c.targetLabel,
      c.author?.firstName,
      c.author?.lastName,
      c.author?.email,
      ...(c.blockedHits ?? []),
    ],
    [],
  );

  const getSortValue = useCallback((c: ModComment, key: string) => {
    switch (key) {
      case 'date':
        return new Date(c.createdAt).getTime();
      case 'author':
        return c.author
          ? `${c.author.lastName} ${c.author.firstName}`
          : '';
      case 'target':
        return c.targetLabel || c.targetType;
      case 'status':
        return c.hiddenAt ? 1 : 0;
      default:
        return '';
    }
  }, []);

  const list = useListQuery({
    items: rows,
    searchKeys,
    getSortValue,
    defaultSortKey: 'date',
    defaultSortDir: 'desc',
  });

  const hiddenCount = useMemo(
    () => rows.filter((r) => r.hiddenAt).length,
    [rows],
  );
  const flaggedCount = useMemo(
    () => rows.filter((r) => r.hasBlockedLanguage).length,
    [rows],
  );

  async function onHide(id: string, hidden: boolean) {
    setBusyId(id);
    setError('');
    try {
      await api.comments.setVisibility(id, hidden);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm(t('comments.confirmDelete'))) return;
    setBusyId(id);
    setError('');
    try {
      await api.comments.remove(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  }

  function targetTypeLabel(type: string) {
    switch (type) {
      case 'LESSON':
        return t('comments.targetLesson');
      case 'CHAPTER':
        return t('comments.targetChapter');
      case 'ASSIGNMENT':
        return t('comments.targetAssignment');
      default:
        return type;
    }
  }

  return (
    <div>
      <PageHeader
        title={t('comments.title')}
        subtitle={t('comments.subtitle')}
        icon={MessageSquareWarning}
        actions={
          <button
            type="button"
            className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
            onClick={() => (showWords ? setShowWords(false) : void loadCatalog())}
          >
            <BookOpen size={16} />
            {showWords ? t('comments.hideWordList') : t('comments.showWordList')}
          </button>
        }
      />
      {error && <p className="es-error mb-4">{error}</p>}

      <div className="flex flex-wrap gap-3 mb-4 text-xs es-muted">
        <span>
          {t('comments.statsTotal', { count: rows.length })}
        </span>
        <span>·</span>
        <span>{t('comments.statsHidden', { count: hiddenCount })}</span>
        <span>·</span>
        <span>{t('comments.statsFlagged', { count: flaggedCount })}</span>
      </div>

      {showWords && catalog ? (
        <div className="es-card p-4 mb-4 space-y-3 text-sm">
          <p className="es-muted text-xs">{t('comments.wordListHint')}</p>
          {(['en', 'fr', 'ar'] as const).map((lang) => (
            <div key={lang}>
              <div className="font-semibold text-xs uppercase tracking-wide mb-1">
                {t(`comments.lang.${lang}`)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {catalog[lang].map((w) => (
                  <span
                    key={`${lang}-${w}`}
                    className="px-2 py-0.5 rounded bg-[var(--soft-bg)] text-xs"
                  >
                    {w}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('comments.search')}
        filter={visibility}
        onFilterChange={setVisibility}
        filterLabel={t('comments.visibility')}
        filterOptions={[
          { value: 'all', label: t('comments.visibilityAll') },
          { value: 'visible', label: t('comments.visibilityVisible') },
          { value: 'hidden', label: t('comments.visibilityHidden') },
        ]}
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />

      <div className="mb-3 flex flex-wrap gap-2 items-center text-sm">
        <span className="es-label">{t('comments.targetType')}</span>
        <select
          className="es-input text-sm w-auto"
          value={targetType}
          onChange={(e) => setTargetType(e.target.value)}
        >
          <option value="">{t('common.all')}</option>
          <option value="LESSON">{t('comments.targetLesson')}</option>
          <option value="CHAPTER">{t('comments.targetChapter')}</option>
          <option value="ASSIGNMENT">{t('comments.targetAssignment')}</option>
        </select>
      </div>

      {loading ? (
        <p className="es-muted">{t('common.loading')}</p>
      ) : (
        <div className="es-table-wrap overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="es-thead">
              <tr>
                <SortableTh
                  label={t('common.date')}
                  sortKey="date"
                  activeKey={list.sortKey}
                  dir={list.sortDir}
                  onSort={list.toggleSort}
                />
                <SortableTh
                  label={t('comments.author')}
                  sortKey="author"
                  activeKey={list.sortKey}
                  dir={list.sortDir}
                  onSort={list.toggleSort}
                />
                <SortableTh
                  label={t('comments.target')}
                  sortKey="target"
                  activeKey={list.sortKey}
                  dir={list.sortDir}
                  onSort={list.toggleSort}
                />
                <th className="px-4 py-3">{t('comments.body')}</th>
                <SortableTh
                  label={t('comments.status')}
                  sortKey="status"
                  activeKey={list.sortKey}
                  dir={list.sortDir}
                  onSort={list.toggleSort}
                />
                <th className="px-4 py-3">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {list.pageItems.map((c) => (
                <tr key={c.id} className="es-tr align-top">
                  <td className="px-4 py-3 whitespace-nowrap es-muted text-xs">
                    {new Date(c.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">
                      {c.author
                        ? `${c.author.firstName} ${c.author.lastName}`
                        : '—'}
                    </div>
                    <div className="text-xs es-muted flex flex-wrap items-center gap-1.5">
                      {c.author?.role ? (
                        <RoleBadge role={c.author.role} />
                      ) : null}
                      {c.author?.email ? (
                        <span>· {c.author.email}</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs font-medium">
                      {targetTypeLabel(c.targetType)}
                    </div>
                    <div className="text-xs es-muted line-clamp-2">
                      {c.targetLabel || c.targetId}
                    </div>
                  </td>
                  <td className="px-4 py-3 max-w-md">
                    <div className="whitespace-pre-wrap break-words">
                      {c.body}
                    </div>
                    {c.hasBlockedLanguage ? (
                      <div className="mt-1 text-xs font-medium text-[color:var(--brand-secondary)]">
                        {t('comments.flaggedWords', {
                          words: (c.blockedHits ?? []).join(', '),
                        })}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {c.hiddenAt ? (
                      <span className="text-xs font-semibold text-[color:var(--brand-secondary)]">
                        {t('comments.hidden')}
                        {c.hiddenBy
                          ? ` · ${c.hiddenBy.firstName} ${c.hiddenBy.lastName}`
                          : ''}
                      </span>
                    ) : (
                      <span className="text-xs es-muted">
                        {t('comments.visible')}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      {c.hiddenAt ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                          disabled={busyId === c.id}
                          onClick={() => void onHide(c.id, false)}
                        >
                          <Eye size={13} />
                          {t('comments.unhide')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                          disabled={busyId === c.id}
                          onClick={() => void onHide(c.id, true)}
                        >
                          <EyeOff size={13} />
                          {t('comments.hide')}
                        </button>
                      )}
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs es-muted"
                        disabled={busyId === c.id}
                        onClick={() => void onDelete(c.id)}
                      >
                        <Trash2 size={13} />
                        {t('common.delete')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {list.total === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center es-muted">
                    {t('common.noResults')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
