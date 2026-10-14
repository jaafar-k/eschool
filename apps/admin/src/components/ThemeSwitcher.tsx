import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePreference } from '../theme';
import { Select } from './Select';

const options: ThemePreference[] = ['system', 'light', 'dark'];

type Props = {
  className?: string;
  /** Icon button + menu; native select kept for rare compact forms. */
  variant?: 'select' | 'icon';
  /** Where the icon menu opens (login = down, sidebar footer = up). */
  menuPlacement?: 'up' | 'down';
};

function ThemeIcon({ preference }: { preference: ThemePreference }) {
  if (preference === 'dark') return <Moon size={15} strokeWidth={2} />;
  if (preference === 'light') return <Sun size={15} strokeWidth={2} />;
  return <Monitor size={15} strokeWidth={2} />;
}

export function ThemeSwitcher({
  className = '',
  variant = 'select',
  menuPlacement = 'up',
}: Props) {
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const labelFor = (p: ThemePreference) => {
    if (p === 'light') return t('common.themeLight');
    if (p === 'dark') return t('common.themeDark');
    return t('common.themeSystem');
  };

  if (variant === 'select') {
    return (
      <Select
        size="sm"
        className={`inline-flex text-sm ${className}`}
        triggerClassName="es-select-inline"
        value={preference}
        onChange={(value) => setPreference(value as ThemePreference)}
        aria-label={t('common.theme')}
        options={options.map((p) => ({ value: p, label: labelFor(p) }))}
      />
    );
  }

  return (
    <div
      className={`es-icon-menu${menuPlacement === 'down' ? ' es-icon-menu--down' : ''} ${className}`}
      ref={rootRef}
    >
      <button
        type="button"
        className="es-icon-btn"
        aria-label={t('common.theme')}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <ThemeIcon preference={preference} />
      </button>
      {open ? (
        <ul
          id={menuId}
          role="listbox"
          className="es-menu"
          aria-label={t('common.theme')}
        >
          {options.map((p) => (
            <li key={p} role="option" aria-selected={preference === p}>
              <button
                type="button"
                className={`es-menu-item${preference === p ? ' is-active' : ''}`}
                onClick={() => {
                  setPreference(p);
                  setOpen(false);
                }}
              >
                <ThemeIcon preference={p} />
                {labelFor(p)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
