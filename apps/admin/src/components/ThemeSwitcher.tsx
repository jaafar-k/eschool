import { useTranslation } from 'react-i18next';
import { useTheme, type ThemePreference } from '../theme';

const options: { value: ThemePreference; labelKey: string }[] = [
  { value: 'system', labelKey: 'common.themeSystem' },
  { value: 'light', labelKey: 'common.themeLight' },
  { value: 'dark', labelKey: 'common.themeDark' },
];

export function ThemeSwitcher({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();

  return (
    <label className={`inline-flex items-center gap-2 text-sm ${className}`}>
      <span className="sr-only">{t('common.theme')}</span>
      <select
        className="border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
        value={preference}
        onChange={(e) => setPreference(e.target.value as ThemePreference)}
        aria-label={t('common.theme')}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {t(o.labelKey)}
          </option>
        ))}
      </select>
    </label>
  );
}
