import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Palette, Upload, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useBranding } from '../branding';
import { PageHeader } from '../components/PageHeader';

export function BrandingPage() {
  const { t } = useTranslation();
  const { school, refresh } = useBranding();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#1A6B7A');
  const [secondaryColor, setSecondaryColor] = useState('#E07A5F');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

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

  async function onUpload(file: File | null) {
    if (!file) return;
    setUploading(true);
    setError('');
    setMsg('');
    try {
      const updated = await api.schools.uploadLogo(file);
      setLogoUrl(updated.logoUrl || '');
      await refresh();
      setMsg(t('branding.logoUploaded'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function onClearLogo() {
    if (!window.confirm(t('branding.confirmClearLogo'))) return;
    setUploading(true);
    setError('');
    setMsg('');
    try {
      await api.schools.clearLogo();
      setLogoUrl('');
      await refresh();
      setMsg(t('branding.logoCleared'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={t('branding.title')}
        subtitle={t('branding.subtitle')}
        icon={Palette}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {msg && <p className="es-success mb-4">{msg}</p>}
      <form onSubmit={onSubmit} className="max-w-md space-y-4 es-card p-6">
        <label className="block text-sm">
          <span className="es-label">{t('branding.schoolName')}</span>
          <input
            className="mt-1 w-full es-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>

        <div className="space-y-2">
          <span className="es-label">{t('branding.logo')}</span>
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt=""
                className="h-14 w-14 rounded-[var(--radius-sm)] object-cover bg-[var(--soft-bg)] border border-[color:var(--line)]"
              />
            ) : (
              <div className="h-14 w-14 rounded-[var(--radius-sm)] bg-[var(--soft-bg)] border border-[color:var(--line)]" />
            )}
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                className="hidden"
                onChange={(e) => void onUpload(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                className="es-btn es-btn--ghost inline-flex items-center gap-1.5 text-xs py-1.5 px-2.5"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={14} />
                {uploading ? t('common.loading') : t('branding.uploadLogo')}
              </button>
              {logoUrl ? (
                <button
                  type="button"
                  className="es-btn es-btn--ghost inline-flex items-center gap-1.5 text-xs py-1.5 px-2.5 text-[color:var(--brand-secondary)]"
                  disabled={uploading}
                  onClick={() => void onClearLogo()}
                >
                  <Trash2 size={14} />
                  {t('branding.clearLogo')}
                </button>
              ) : null}
            </div>
          </div>
          <p className="text-xs es-muted">{t('branding.logoHint')}</p>
          <label className="block text-sm">
            <span className="es-label">{t('branding.logoUrl')}</span>
            <input
              className="mt-1 w-full es-input"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://… or /api/v1/public/logos/…"
            />
          </label>
        </div>

        <label className="block text-sm">
          <span className="es-label">{t('branding.primaryColor')}</span>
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
        <label className="block text-sm">
          <span className="es-label">{t('branding.secondaryColor')}</span>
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
        <button type="submit" disabled={busy} className="es-btn">
          {t('common.save')}
        </button>
      </form>
    </div>
  );
}
