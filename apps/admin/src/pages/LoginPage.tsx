import { type FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { useBranding } from '../branding';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

function LoginMark({
  logoUrl,
  size,
}: {
  logoUrl?: string | null;
  size: 'sm' | 'lg';
}) {
  const dim = size === 'lg' ? 'h-16 w-16' : 'h-11 w-11';
  const icon = size === 'lg' ? 28 : 22;
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt=""
        className={`${dim} rounded-[var(--radius-sm)] object-cover bg-[var(--soft-bg)] shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dim} rounded-[var(--radius-sm)] shrink-0 flex items-center justify-center es-login-mark-fallback`}
      aria-hidden
    >
      <svg
        width={icon}
        height={icon}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      >
        <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
        <path d="M6 12v5c0 1.1 2.7 2 6 2s6-.9 6-2v-5" />
      </svg>
    </div>
  );
}

/** Quiet classroom doodles - cool ink, no brand wash */
function LoginDoodles() {
  return (
    <div className="es-login-doodles" aria-hidden>
      {/* pencil */}
      <svg className="es-login-doodle es-login-doodle--pencil" viewBox="0 0 64 64" fill="none">
        <path
          d="M12 48 L40 12 L48 18 L20 54 Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M40 12 L46 8 L52 14 L48 18" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M18 50 L14 58 L22 52" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M28 26 L34 32" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>

      {/* open book */}
      <svg className="es-login-doodle es-login-doodle--book" viewBox="0 0 72 56" fill="none">
        <path
          d="M36 10 C28 6 14 8 8 12 L8 44 C16 40 28 40 36 44 C44 40 56 40 64 44 L64 12 C58 8 44 6 36 10 Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M36 10 L36 44" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M14 20 H28 M14 28 H26 M14 36 H24" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
        <path d="M44 20 H58 M46 28 H58 M48 36 H58" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
      </svg>

      {/* ruler */}
      <svg className="es-login-doodle es-login-doodle--ruler" viewBox="0 0 80 28" fill="none">
        <rect x="4" y="6" width="72" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M14 6 V14 M24 6 V12 M34 6 V14 M44 6 V12 M54 6 V14 M64 6 V12"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>

      {/* compass / geometry arc */}
      <svg className="es-login-doodle es-login-doodle--compass" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="18" r="4" stroke="currentColor" strokeWidth="1.6" />
        <path d="M32 22 L18 54 M32 22 L46 54" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M22 48 H42" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <path
          d="M14 40 A22 22 0 0 1 50 40"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeDasharray="3 4"
          opacity="0.75"
        />
      </svg>

      {/* apple outline */}
      <svg className="es-login-doodle es-login-doodle--apple" viewBox="0 0 48 56" fill="none">
        <path
          d="M24 18 C18 10 10 14 10 24 C10 38 18 48 24 50 C30 48 38 38 38 24 C38 14 30 10 24 18 Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M24 18 C26 12 30 8 34 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M28 12 C30 14 32 16 32 18" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
      </svg>

      {/* chalk asterisk / star */}
      <svg className="es-login-doodle es-login-doodle--star" viewBox="0 0 40 40" fill="none">
        <path
          d="M20 4 L22 16 L34 14 L24 22 L30 34 L20 26 L10 34 L16 22 L6 14 L18 16 Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* paperclip */}
      <svg className="es-login-doodle es-login-doodle--clip" viewBox="0 0 32 56" fill="none">
        <path
          d="M10 20 V36 C10 42 14 46 20 46 C26 46 30 42 30 36 V14 C30 8 26 4 20 4 C14 4 10 8 10 14 V34"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>

      {/* loose scribbles */}
      <svg className="es-login-doodle es-login-doodle--scribble-a" viewBox="0 0 60 24" fill="none">
        <path
          d="M4 14 C12 4 20 20 28 10 C36 2 44 18 56 8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <svg className="es-login-doodle es-login-doodle--scribble-b" viewBox="0 0 48 28" fill="none">
        <path
          d="M6 8 H20 M10 16 H28 M14 24 H36"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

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
  const subtitle = t('login.subtitle');

  return (
    <div className="es-login">
      <LoginDoodles />

      <div className="es-login-tools es-login-tools--page">
        <ThemeSwitcher variant="icon" menuPlacement="down" />
        <LanguageSwitcher variant="icon" menuPlacement="down" />
      </div>

      <div className="es-login-stage">
        <header className="es-login-brand es-login-brand--page">
          <LoginMark logoUrl={school?.logoUrl} size="lg" />
          <div className="min-w-0">
            <h1 className="es-login-school-name">{schoolName}</h1>
            <p className="es-login-school-sub">{subtitle}</p>
          </div>
        </header>

        <form onSubmit={onSubmit} className="es-login-card">
          <div className="es-login-tools es-login-tools--card">
            <ThemeSwitcher variant="icon" menuPlacement="down" />
            <LanguageSwitcher variant="icon" menuPlacement="down" />
          </div>

          <div className="es-login-brand es-login-brand--card">
            <LoginMark logoUrl={school?.logoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="es-title text-[1.25rem]">{schoolName}</h1>
              <p className="es-subtitle">{subtitle}</p>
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
    </div>
  );
}
