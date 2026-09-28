import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { useBranding } from '../branding';

export function BrandingPage() {
  const { t } = useTranslation();
  const { school, refresh } = useBranding();
  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#1A6B7A');
  const [secondaryColor, setSecondaryColor] = useState('#E07A5F');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!school) return;
    setName(school.name);
    setLogoUrl(school.logoUrl || '');
    setPrimaryColor(school.primaryColor || '#1A6B7A');
    setSecondaryColor(school.secondaryColor || '#E07A5F');
  }, [school]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api.schools.updateMine({
        name,
        logoUrl: logoUrl || null,
        primaryColor,
        secondaryColor,
      });
      await refresh();
      setMsg(t('branding.saved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-1">{t('branding.title')}</h1>
      <p className="es-muted text-sm mb-6">{t('branding.subtitle')}</p>
      {error && <p className="text-red-600 dark:text-red-400 text-sm mb-4">{error}</p>}
      {msg && <p className="text-emerald-700 dark:text-emerald-400 text-sm mb-4">{msg}</p>}
      <form
        onSubmit={onSubmit}
        className="max-w-md space-y-4 es-card p-6"
      >
        <label className="block text-sm font-medium">
          {t('branding.schoolName')}
          <input
            className="mt-1 w-full es-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className="block text-sm font-medium">
          {t('branding.logoUrl')}
          <input
            className="mt-1 w-full es-input"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="https://…"
          />
        </label>
        <label className="block text-sm font-medium">
          {t('branding.primaryColor')}
          <div className="mt-1 flex gap-2 items-center">
            <input
              type="color"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
            />
            <input
              className="flex-1 es-input font-mono text-sm"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              pattern="^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$"
              required
            />
          </div>
        </label>
        <label className="block text-sm font-medium">
          {t('branding.secondaryColor')}
          <div className="mt-1 flex gap-2 items-center">
            <input
              type="color"
              value={secondaryColor}
              onChange={(e) => setSecondaryColor(e.target.value)}
            />
            <input
              className="flex-1 es-input font-mono text-sm"
              value={secondaryColor}
              onChange={(e) => setSecondaryColor(e.target.value)}
              pattern="^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$"
              required
            />
          </div>
        </label>
        <button
          type="submit"
          disabled={busy}
          className="bg-[var(--brand-primary,#1A6B7A)] text-white rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {t('common.save')}
        </button>
      </form>
    </div>
  );
}
