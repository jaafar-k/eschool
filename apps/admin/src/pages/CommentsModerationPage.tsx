import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquareWarning, Eye, EyeOff, Trash2, BookOpen } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { RoleBadge } from '../components/RoleBadge';
import {
  BlockedWordsPanel,
  type BlockedCatalog,
} from '../components/BlockedWordsPanel';
import { EmptyState, LoadingState } from '../components/EmptyState';
import { PhoneList, PhoneRow } from '../components/PhoneList';
import { useListQuery } from '../hooks/useListQuery';
import { toast } from '../lib/toast';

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

export function CommentsModerationPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ModComment[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState('all');
  const [targetType, setTargetType] = useState('');
  const [showWords, setShowWords] = useState(false);
  const [catalog, setCatalog] = useState<BlockedCatalog | null>(null);
  const [wordsBusy, setWordsBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);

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
      toast.error(e instanceof Error ? e.message : t('common.error'));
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
      toast.error(e instanceof Error ? e.message : t('common.error'));
    }
  }

  async function onAddBlockedWord(lang: keyof BlockedCatalog, word: string) {
    setWordsBusy(true);

    try {
      setCatalog(await api.comments.addBlockedWord(lang, word));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setWordsBusy(false);
    }
  }

  async function onRemoveBlockedWord(lang: keyof BlockedCatalog, word: string) {
    setWordsBusy(true);

    try {
      setCatalog(await api.comments.removeBlockedWord(lang, word));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setWordsBusy(false);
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

    try {
      await api.comments.setVisibility(id, hidden);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm(t('comments.confirmDelete'))) return;
    setBusyId(id);

    try {
      await api.comments.remove(id);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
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

  const filtered = Boolean(
    list.query.trim() ||
      (visibility && visibility !== 'all') ||
      targetType,
  );
  const emptyState =
    list.total === 0 ? (
      <EmptyState
        compact
        icon={MessageSquareWarning}
        title={filtered ? t('common.emptyFiltered') : t('comments.empty')}
        hint={
          filtered ? t('common.emptyFilteredHint') : t('comments.emptyHint')
        }
      />
    ) : undefined;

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

      <p className="es-list-meta">
        <span>{t('comments.statsTotal', { count: rows.length })}</span>
        <span aria-hidden>·</span>
        <span>{t('comments.statsHidden', { count: hiddenCount })}</span>
        <span aria-hidden>·</span>
        <span>{t('comments.statsFlagged', { count: flaggedCount })}</span>
      </p>

      {showWords && catalog ? (
        <BlockedWordsPanel
          catalog={catalog}
          hint={t('comments.wordListHint')}
          langLabel={(lang) => t(`comments.lang.${lang}`)}
          busy={wordsBusy}
          onAdd={onAddBlockedWord}
          onRemove={onRemoveBlockedWord}
        />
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
        secondaryFilter={targetType}
        onSecondaryFilterChange={setTargetType}
        secondaryFilterLabel={t('comments.targetType')}
        secondaryFilterOptions={[
          { value: '', label: t('common.all') },
          { value: 'LESSON', label: t('comments.targetLesson') },
          { value: 'CHAPTER', label: t('comments.targetChapter') },
          { value: 'ASSIGNMENT', label: t('comments.targetAssignment') },
        ]}
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />

      {loading ? (
        <LoadingState label={t('common.loading')} />
      ) : (
        <>
          <PhoneList empty={emptyState}>
            {list.pageItems.map((c) => (
              <PhoneRow
                key={c.id}
                title={
                  c.author
                    ? `${c.author.firstName} ${c.author.lastName}`
                    : '-'
                }
                meta={
                  <>
                    {c.author?.role ? <RoleBadge role={c.author.role} /> : null}
                    <span>
                      {new Date(c.createdAt).toLocaleString(undefined, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                    <span aria-hidden>·</span>
                    <span>{targetTypeLabel(c.targetType)}</span>
                    {c.hiddenAt ? (
                      <>
                        <span aria-hidden>·</span>
                        <span className="font-semibold text-[color:var(--brand-secondary-fg)]">
                          {t('comments.hidden')}
                        </span>
                      </>
                    ) : null}
                  </>
                }
                detail={c.body}
                actions={
                  <>
                    {c.hiddenAt ? (
                      <button
                        type="button"
                        className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                        disabled={busyId === c.id}
                        onClick={() => void onHide(c.id, false)}
                        aria-label={t('comments.unhide')}
                        title={t('comments.unhide')}
                      >
                        <Eye size={13} />
                        <span className="es-action-label">
                          {t('comments.unhide')}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                        disabled={busyId === c.id}
                        onClick={() => void onHide(c.id, true)}
                        aria-label={t('comments.hide')}
                        title={t('comments.hide')}
                      >
                        <EyeOff size={13} />
                        <span className="es-action-label">
                          {t('comments.hide')}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="es-row-action inline-flex items-center gap-1 text-xs es-muted"
                      disabled={busyId === c.id}
                      onClick={() => void onDelete(c.id)}
                      aria-label={t('common.delete')}
                      title={t('common.delete')}
                    >
                      <Trash2 size={13} />
                      <span className="es-action-label">
                        {t('common.delete')}
                      </span>
                    </button>
                  </>
                }
              />
            ))}
          </PhoneList>

          <div className="es-table-wrap es-list-desktop">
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
                          : '-'}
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
                        <div className="mt-1 text-xs font-medium text-[color:var(--brand-secondary-fg)]">
                          {t('comments.flaggedWords', {
                            words: (c.blockedHits ?? []).join(', '),
                          })}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {c.hiddenAt ? (
                        <span className="text-xs font-semibold text-[color:var(--brand-secondary-fg)]">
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
                      <div className="flex flex-wrap gap-1 sm:gap-2">
                        {c.hiddenAt ? (
                          <button
                            type="button"
                            className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                            disabled={busyId === c.id}
                            onClick={() => void onHide(c.id, false)}
                            aria-label={t('comments.unhide')}
                            title={t('comments.unhide')}
                          >
                            <Eye size={13} />
                            <span className="es-action-label">
                              {t('comments.unhide')}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                            disabled={busyId === c.id}
                            onClick={() => void onHide(c.id, true)}
                            aria-label={t('comments.hide')}
                            title={t('comments.hide')}
                          >
                            <EyeOff size={13} />
                            <span className="es-action-label">
                              {t('comments.hide')}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="es-row-action inline-flex items-center gap-1 text-xs es-muted"
                          disabled={busyId === c.id}
                          onClick={() => void onDelete(c.id)}
                          aria-label={t('common.delete')}
                          title={t('common.delete')}
                        >
                          <Trash2 size={13} />
                          <span className="es-action-label">
                            {t('common.delete')}
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {list.total === 0 && (
                  <tr>
                    <td colSpan={6} className="p-0">
                      {emptyState}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
