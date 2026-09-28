import { useTranslation } from 'react-i18next';

const langs = [
  { code: 'en', label: 'EN' },
  { code: 'ar', label: 'AR' },
  { code: 'fr', label: 'FR' },
] as const;

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { i18n, t } = useTranslation();

  return (
    <label className={`inline-flex items-center gap-2 text-sm ${className}`}>
      <span className="sr-only">{t('common.language')}</span>
      <select
        className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
        value={i18n.language?.slice(0, 2) || 'en'}
        onChange={(e) => void i18n.changeLanguage(e.target.value)}
        aria-label={t('common.language')}
      >
        {langs.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
