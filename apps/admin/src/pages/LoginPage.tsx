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
        className="w-full max-w-sm es-card p-8 shadow-sm relative"
      >
        <div className="absolute top-4 end-4 flex items-center gap-2">
          <ThemeSwitcher />
          <LanguageSwitcher />
        </div>
        <h1 className="text-2xl font-semibold">{t('login.title')}</h1>
        <p className="text-sm es-muted mt-1 mb-6">{t('login.subtitle')}</p>
        {error && (
          <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-md px-3 py-2 dark:text-red-200 dark:bg-red-950/50 dark:border-red-900">
            {error}
          </div>
        )}
        <label className="block text-sm font-medium es-label mb-1">
          {t('login.email')}
        </label>
        <input
          className="w-full es-input mb-4"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          required
        />
        <label className="block text-sm font-medium es-label mb-1">
          {t('login.password')}
        </label>
        <input
          className="w-full es-input mb-6"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          required
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full bg-[var(--brand-primary,#0f172a)] text-white rounded-md py-2.5 text-sm font-medium hover:opacity-90 disabled:opacity-60"
        >
          {busy ? t('login.submitting') : t('login.submit')}
        </button>
      </form>
    </div>
  );
}
