import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessagesSquare, Eye, EyeOff, Trash2, BookOpen } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import {
  BlockedWordsPanel,
  type BlockedCatalog,
} from '../components/BlockedWordsPanel';
import { EmptyState, LoadingState } from '../components/EmptyState';
import { PhoneList, PhoneRow } from '../components/PhoneList';
import { useListQuery } from '../hooks/useListQuery';
import { roleLabel } from '../components/RoleBadge';
import { toast } from '../lib/toast';

type ModMessage = {
  id: string;
  body: string;
  createdAt: string;
  hiddenAt?: string | null;
  conversationId: string;
  blockedHits?: string[];
  hasBlockedLanguage?: boolean;
  sender?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    role?: string;
  };
  peer?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    role?: string;
  };
  hiddenBy?: { id: string; firstName: string; lastName: string } | null;
};

function personLabel(p?: {
  firstName: string;
  lastName: string;
  email?: string;
  role?: string;
}) {
  if (!p) return '-';
  return `${p.firstName} ${p.lastName}`;
}

export function MessagesModerationPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ModMessage[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState('all');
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
      params.set('take', '150');
      setRows(await api.messages.moderation(params.toString()));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [visibility, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadCatalog() {
    try {
      setCatalog(await api.messages.blockedWords());
      setShowWords(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
    }
  }

  async function onAddBlockedWord(lang: keyof BlockedCatalog, word: string) {
    setWordsBusy(true);

    try {
      setCatalog(await api.messages.addBlockedWord(lang, word));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setWordsBusy(false);
    }
  }

  async function onRemoveBlockedWord(lang: keyof BlockedCatalog, word: string) {
    setWordsBusy(true);

    try {
      setCatalog(await api.messages.removeBlockedWord(lang, word));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setWordsBusy(false);
    }
  }

  const searchKeys = useCallback(
    (m: ModMessage) => [
      m.body,
      m.sender?.firstName,
      m.sender?.lastName,
      m.sender?.email,
      m.peer?.firstName,
      m.peer?.lastName,
      m.peer?.email,
      ...(m.blockedHits ?? []),
    ],
    [],
  );

  const getSortValue = useCallback((m: ModMessage, key: string) => {
    switch (key) {
      case 'date':
        return new Date(m.createdAt).getTime();
      case 'sender':
        return m.sender
          ? `${m.sender.lastName} ${m.sender.firstName}`
          : '';
      case 'peer':
        return m.peer ? `${m.peer.lastName} ${m.peer.firstName}` : '';
      case 'status':
        return m.hiddenAt ? 1 : 0;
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
      await api.messages.setVisibility(id, hidden);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm(t('messages.confirmDelete'))) return;
    setBusyId(id);

    try {
      await api.messages.remove(id);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  }

  const filtered = Boolean(
    list.query.trim() || (visibility && visibility !== 'all'),
  );
  const emptyState =
    list.total === 0 ? (
      <EmptyState
        compact
        icon={MessagesSquare}
        title={filtered ? t('common.emptyFiltered') : t('messages.empty')}
        hint={
          filtered ? t('common.emptyFilteredHint') : t('messages.emptyHint')
        }
      />
    ) : undefined;

  return (
    <div>
      <PageHeader
        title={t('messages.title')}
        subtitle={t('messages.subtitle')}
        icon={MessagesSquare}
        actions={
          <button
            type="button"
            className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
            onClick={() => (showWords ? setShowWords(false) : void loadCatalog())}
          >
            <BookOpen size={16} />
            {showWords ? t('messages.hideWordList') : t('messages.showWordList')}
          </button>
        }
      />

      <p className="es-list-meta">
        <span>{t('messages.statsTotal', { count: rows.length })}</span>
        <span aria-hidden>·</span>
        <span>{t('messages.statsHidden', { count: hiddenCount })}</span>
        <span aria-hidden>·</span>
        <span>{t('messages.statsFlagged', { count: flaggedCount })}</span>
      </p>

      {showWords && catalog ? (
        <BlockedWordsPanel
          catalog={catalog}
          hint={t('messages.wordListHint')}
          langLabel={(lang) => t(`messages.lang.${lang}`)}
          busy={wordsBusy}
          onAdd={onAddBlockedWord}
          onRemove={onRemoveBlockedWord}
        />
      ) : null}

      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('messages.search')}
        filter={visibility}
        onFilterChange={setVisibility}
        filterLabel={t('messages.visibility')}
        filterOptions={[
          { value: 'all', label: t('messages.visibilityAll') },
          { value: 'visible', label: t('messages.visibilityVisible') },
          { value: 'hidden', label: t('messages.visibilityHidden') },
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
            {list.pageItems.map((m) => (
              <PhoneRow
                key={m.id}
                title={`${personLabel(m.sender)} → ${personLabel(m.peer)}`}
                meta={
                  <>
                    <span>
                      {new Date(m.createdAt).toLocaleString(undefined, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                    <span aria-hidden>·</span>
                    {m.hiddenAt ? (
                      <span className="font-semibold text-[color:var(--brand-secondary-fg)]">
                        {t('messages.hidden')}
                      </span>
                    ) : (
                      <span>{t('messages.visible')}</span>
                    )}
                    {m.hasBlockedLanguage ? (
                      <>
                        <span aria-hidden>·</span>
                        <span className="font-medium text-[color:var(--brand-secondary-fg)]">
                          {t('messages.flaggedWords', {
                            words: (m.blockedHits ?? []).join(', '),
                          })}
                        </span>
                      </>
                    ) : null}
                  </>
                }
                detail={m.body}
                actions={
                  <>
                    {m.hiddenAt ? (
                      <button
                        type="button"
                        className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                        disabled={busyId === m.id}
                        onClick={() => void onHide(m.id, false)}
                        aria-label={t('messages.unhide')}
                        title={t('messages.unhide')}
                      >
                        <Eye size={13} />
                        <span className="es-action-label">
                          {t('messages.unhide')}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                        disabled={busyId === m.id}
                        onClick={() => void onHide(m.id, true)}
                        aria-label={t('messages.hide')}
                        title={t('messages.hide')}
                      >
                        <EyeOff size={13} />
                        <span className="es-action-label">
                          {t('messages.hide')}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="es-row-action inline-flex items-center gap-1 text-xs es-muted"
                      disabled={busyId === m.id}
                      onClick={() => void onDelete(m.id)}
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
                    label={t('messages.sender')}
                    sortKey="sender"
                    activeKey={list.sortKey}
                    dir={list.sortDir}
                    onSort={list.toggleSort}
                  />
                  <SortableTh
                    label={t('messages.peer')}
                    sortKey="peer"
                    activeKey={list.sortKey}
                    dir={list.sortDir}
                    onSort={list.toggleSort}
                  />
                  <th className="px-4 py-3">{t('messages.body')}</th>
                  <SortableTh
                    label={t('messages.status')}
                    sortKey="status"
                    activeKey={list.sortKey}
                    dir={list.sortDir}
                    onSort={list.toggleSort}
                  />
                  <th className="px-4 py-3">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {list.pageItems.map((m) => (
                  <tr key={m.id} className="es-tr align-top">
                    <td className="px-4 py-3 whitespace-nowrap es-muted text-xs">
                      {new Date(m.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{personLabel(m.sender)}</div>
                      <div className="text-xs es-muted">
                        {m.sender?.role ? roleLabel(t, m.sender.role) : null}
                        {m.sender?.email ? ` · ${m.sender.email}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{personLabel(m.peer)}</div>
                      <div className="text-xs es-muted">
                        {m.peer?.role ? roleLabel(t, m.peer.role) : null}
                        {m.peer?.email ? ` · ${m.peer.email}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-md">
                      <div className="whitespace-pre-wrap break-words">
                        {m.body}
                      </div>
                      {m.hasBlockedLanguage ? (
                        <div className="mt-1 text-xs font-medium text-[color:var(--brand-secondary-fg)]">
                          {t('messages.flaggedWords', {
                            words: (m.blockedHits ?? []).join(', '),
                          })}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {m.hiddenAt ? (
                        <span className="text-xs font-semibold text-[color:var(--brand-secondary-fg)]">
                          {t('messages.hidden')}
                          {m.hiddenBy
                            ? ` · ${m.hiddenBy.firstName} ${m.hiddenBy.lastName}`
                            : ''}
                        </span>
                      ) : (
                        <span className="text-xs es-muted">
                          {t('messages.visible')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 sm:gap-2">
                        {m.hiddenAt ? (
                          <button
                            type="button"
                            className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                            disabled={busyId === m.id}
                            onClick={() => void onHide(m.id, false)}
                            aria-label={t('messages.unhide')}
                            title={t('messages.unhide')}
                          >
                            <Eye size={13} />
                            <span className="es-action-label">
                              {t('messages.unhide')}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                            disabled={busyId === m.id}
                            onClick={() => void onHide(m.id, true)}
                            aria-label={t('messages.hide')}
                            title={t('messages.hide')}
                          >
                            <EyeOff size={13} />
                            <span className="es-action-label">
                              {t('messages.hide')}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="es-row-action inline-flex items-center gap-1 text-xs es-muted"
                          disabled={busyId === m.id}
                          onClick={() => void onDelete(m.id)}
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
