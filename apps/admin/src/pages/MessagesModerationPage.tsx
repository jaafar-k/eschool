import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessagesSquare, Eye, EyeOff, Trash2, BookOpen } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import { useListQuery } from '../hooks/useListQuery';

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

type BlockedCatalog = { en: string[]; fr: string[]; ar: string[] };

function personLabel(p?: {
  firstName: string;
  lastName: string;
  email?: string;
  role?: string;
}) {
  if (!p) return '—';
  return `${p.firstName} ${p.lastName}`;
}

export function MessagesModerationPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ModMessage[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState('all');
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
      params.set('take', '150');
      setRows(await api.messages.moderation(params.toString()));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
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
      setError(e instanceof Error ? e.message : t('common.error'));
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
    setError('');
    try {
      await api.messages.setVisibility(id, hidden);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm(t('messages.confirmDelete'))) return;
    setBusyId(id);
    setError('');
    try {
      await api.messages.remove(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  }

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
      {error && <p className="es-error mb-4">{error}</p>}

      <div className="flex flex-wrap gap-3 mb-4 text-xs es-muted">
        <span>{t('messages.statsTotal', { count: rows.length })}</span>
        <span>·</span>
        <span>{t('messages.statsHidden', { count: hiddenCount })}</span>
        <span>·</span>
        <span>{t('messages.statsFlagged', { count: flaggedCount })}</span>
      </div>

      {showWords && catalog ? (
        <div className="es-card p-4 mb-4 space-y-3 text-sm">
          <p className="es-muted text-xs">{t('messages.wordListHint')}</p>
          {(['en', 'fr', 'ar'] as const).map((lang) => (
            <div key={lang}>
              <div className="font-semibold text-xs uppercase tracking-wide mb-1">
                {t(`messages.lang.${lang}`)}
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
                      {m.sender?.role}
                      {m.sender?.email ? ` · ${m.sender.email}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{personLabel(m.peer)}</div>
                    <div className="text-xs es-muted">
                      {m.peer?.role}
                      {m.peer?.email ? ` · ${m.peer.email}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 max-w-md">
                    <div className="whitespace-pre-wrap break-words">{m.body}</div>
                    {m.hasBlockedLanguage ? (
                      <div className="mt-1 text-xs font-medium text-[color:var(--brand-secondary)]">
                        {t('messages.flaggedWords', {
                          words: (m.blockedHits ?? []).join(', '),
                        })}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {m.hiddenAt ? (
                      <span className="text-xs font-semibold text-[color:var(--brand-secondary)]">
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
                    <div className="flex flex-wrap gap-2">
                      {m.hiddenAt ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                          disabled={busyId === m.id}
                          onClick={() => void onHide(m.id, false)}
                        >
                          <Eye size={13} />
                          {t('messages.unhide')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                          disabled={busyId === m.id}
                          onClick={() => void onHide(m.id, true)}
                        >
                          <EyeOff size={13} />
                          {t('messages.hide')}
                        </button>
                      )}
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs es-muted"
                        disabled={busyId === m.id}
                        onClick={() => void onDelete(m.id)}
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
