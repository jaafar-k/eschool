import { useTranslation } from 'react-i18next';
import { useTheme, type ThemePreference } from '../theme';

export function ThemeSwitcher({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();

  return (
    <label className={`inline-flex items-center gap-2 text-sm ${className}`}>
      <span className="sr-only">{t('common.theme')}</span>
      <select
        className="es-select-inline"
        value={preference}
        onChange={(e) =>
          setPreference(e.target.value as ThemePreference)
        }
      >
        <option value="system">{t('common.themeSystem')}</option>
        <option value="light">{t('common.themeLight')}</option>
        <option value="dark">{t('common.themeDark')}</option>
      </select>
    </label>
  );
}
