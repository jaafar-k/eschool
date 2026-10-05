import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, Plus } from 'lucide-react';
import { api, type BranchesResponse, type School } from '../lib/api';
import { useAuth } from '../auth';
import { useBranding } from '../branding';
import { PageHeader } from '../components/PageHeader';

export function BranchesPage() {
  const { t } = useTranslation();
  const { user, setUserFromSwitch } = useAuth();
  const { refresh } = useBranding();
  const [data, setData] = useState<BranchesResponse | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [area, setArea] = useState('');

  const isOrgAdmin = user?.role === 'ORG_ADMIN';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.schools.branches());
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSwitch(branch: School) {
    if (!isOrgAdmin || branch.id === data?.activeSchoolId) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await api.schools.switchBranch(branch.id);
      setUserFromSwitch(res.user);
      await refresh();
      await load();
      setMsg(t('branches.switched', { name: branch.name }));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!isOrgAdmin) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api.schools.createBranch({
        name: name.trim(),
        code: code.trim() || undefined,
        area: area.trim() || undefined,
      });
      setName('');
      setCode('');
      setArea('');
      await load();
      setMsg(t('branches.created'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={t('branches.title')}
        subtitle={
          data
            ? t('branches.subtitleOrg', { name: data.organization.name })
            : t('branches.subtitle')
        }
        icon={Building2}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {msg && <p className="es-success mb-4">{msg}</p>}

      {loading ? (
        <p className="es-muted">{t('common.loading')}</p>
      ) : (
        <div className="space-y-5 max-w-3xl">
          <div className="grid gap-3 sm:grid-cols-2">
            {(data?.branches ?? []).map((b) => {
              const active = b.id === data?.activeSchoolId;
              return (
                <div
                  key={b.id}
                  className={`es-card p-4 ${active ? 'ring-2 ring-[color:var(--brand-primary)]' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">
                        {b.name}
                      </div>
                      <div className="text-xs es-muted mt-0.5">
                        {[b.area, b.code].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                    {active ? (
                      <span className="text-xs font-semibold text-[color:var(--brand-primary)] shrink-0">
                        {t('branches.active')}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs es-muted">
                    <span>
                      {t('branches.usersCount', {
                        count: b._count?.users ?? 0,
                      })}
                    </span>
                    <span>
                      {t('branches.classesCount', {
                        count: b._count?.classes ?? 0,
                      })}
                    </span>
                  </div>
                  {isOrgAdmin && !active ? (
                    <button
                      type="button"
                      className="es-btn es-btn--ghost text-xs mt-3 py-1.5 px-2.5"
                      disabled={busy}
                      onClick={() => void onSwitch(b)}
                    >
                      {t('branches.switchTo')}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {isOrgAdmin ? (
            <form onSubmit={onCreate} className="es-card p-5 space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-1.5">
                <Plus size={16} />
                {t('branches.create')}
              </h2>
              <p className="text-xs es-muted">{t('branches.createHint')}</p>
              <label className="block text-sm">
                <span className="es-label">{t('common.name')}</span>
                <input
                  className="mt-1 w-full es-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('branches.namePlaceholder')}
                  required
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="es-label">{t('branches.area')}</span>
                  <input
                    className="mt-1 w-full es-input"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder={t('branches.areaPlaceholder')}
                  />
                </label>
                <label className="block text-sm">
                  <span className="es-label">{t('branches.code')}</span>
                  <input
                    className="mt-1 w-full es-input"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="DTN"
                  />
                </label>
              </div>
              <button type="submit" className="es-btn" disabled={busy || !name.trim()}>
                {busy ? t('common.loading') : t('common.create')}
              </button>
            </form>
          ) : (
            <p className="text-sm es-muted">{t('branches.branchAdminHint')}</p>
          )}
        </div>
      )}
    </div>
  );
}
