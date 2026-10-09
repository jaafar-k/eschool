import { type FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { useBranding } from '../branding';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function LoginPage() {
  const { user, login, loading } = useAuth();
  const { school } = useBranding();
  const { t } = useTranslation();
  const [email, setEmail] = useState('admin@eschool.test');
  const [password, setPassword] = useState('Password1');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.failed'));
    } finally {
      setBusy(false);
    }
  }

  const schoolName = school?.name?.trim() || t('login.title');

  return (
    <div className="es-login">
      <form onSubmit={onSubmit} className="es-login-card">
        <div className="es-login-tools">
          <ThemeSwitcher />
          <LanguageSwitcher />
        </div>

        <div className="flex items-center gap-3 mb-6 pe-20">
          {school?.logoUrl ? (
            <img
              src={school.logoUrl}
              alt=""
              className="h-11 w-11 rounded-[var(--radius-sm)] object-cover bg-[var(--soft-bg)] shrink-0"
            />
          ) : (
            <div
              className="h-11 w-11 rounded-[var(--radius-sm)] shrink-0 flex items-center justify-center"
              style={{
                background:
                  'color-mix(in srgb, var(--brand-primary) 12%, transparent)',
                color: 'var(--brand-primary)',
              }}
              aria-hidden
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                <path d="M6 12v5c0 1.1 2.7 2 6 2s6-.9 6-2v-5" />
              </svg>
            </div>
          )}
          <div className="min-w-0">
            <h1 className="es-title text-[1.25rem]">{schoolName}</h1>
            <p className="es-subtitle">{t('login.subtitle')}</p>
          </div>
        </div>

        {error ? <div className="mb-4 es-error">{error}</div> : null}

        <label className="es-label mb-1.5" htmlFor="login-email">
          {t('login.email')}
        </label>
        <input
          id="login-email"
          className="es-input mb-4"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          autoComplete="username"
          required
        />
        <label className="es-label mb-1.5" htmlFor="login-password">
          {t('login.password')}
        </label>
        <input
          id="login-password"
          className="es-input mb-6"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          autoComplete="current-password"
          required
        />
        <button
          type="submit"
          disabled={busy}
          className="eschool-btn-primary es-btn w-full"
        >
          {busy ? t('login.submitting') : t('login.submit')}
        </button>
      </form>
    </div>
  );
}
