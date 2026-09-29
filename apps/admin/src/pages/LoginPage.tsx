import { type FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function LoginPage() {
  const { user, login, loading } = useAuth();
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

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--page-bg)] px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm es-card p-8 relative"
      >
        <div className="absolute top-4 end-4 flex items-center gap-2">
          <ThemeSwitcher />
          <LanguageSwitcher />
        </div>
        <div
          className="h-1 w-10 rounded-sm mb-5"
          style={{ background: 'var(--brand-primary)' }}
          aria-hidden
        />
        <h1 className="es-title">{t('login.title')}</h1>
        <p className="es-subtitle mb-6">{t('login.subtitle')}</p>
        {error && <div className="mb-4 es-error">{error}</div>}
        <label className="es-label mb-1">{t('login.email')}</label>
        <input
          className="es-input mb-4"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          required
        />
        <label className="es-label mb-1">{t('login.password')}</label>
        <input
          className="es-input mb-6"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          required
        />
        <button type="submit" disabled={busy} className="es-btn w-full">
          {busy ? t('login.submitting') : t('login.submit')}
        </button>
      </form>
    </div>
  );
}
