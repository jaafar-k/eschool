import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { Select } from './Select';

const langs = [
  { code: 'en', label: 'EN' },
  { code: 'ar', label: 'AR' },
  { code: 'fr', label: 'FR' },
] as const;

type Props = {
  className?: string;
  /** Icon button + menu; native select kept for rare compact forms. */
  variant?: 'select' | 'icon';
  /** Where the icon menu opens (login = down, sidebar footer = up). */
  menuPlacement?: 'up' | 'down';
};

export function LanguageSwitcher({
  className = '',
  variant = 'select',
  menuPlacement = 'up',
}: Props) {
  const { i18n, t } = useTranslation();
  const current = i18n.language?.slice(0, 2) || 'en';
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

  if (variant === 'select') {
    return (
      <Select
        size="sm"
        className={`inline-flex text-sm ${className}`}
        triggerClassName="es-select-inline"
        value={current}
        onChange={(value) => void i18n.changeLanguage(value)}
        aria-label={t('common.language')}
        options={langs.map((l) => ({ value: l.code, label: l.label }))}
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
        aria-label={t('common.language')}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <Languages size={15} strokeWidth={2} />
      </button>
      {open ? (
        <ul
          id={menuId}
          role="listbox"
          className="es-menu"
          aria-label={t('common.language')}
        >
          {langs.map((l) => (
            <li key={l.code} role="option" aria-selected={current === l.code}>
              <button
                type="button"
                className={`es-menu-item${current === l.code ? ' is-active' : ''}`}
                onClick={() => {
                  void i18n.changeLanguage(l.code);
                  setOpen(false);
                }}
              >
                {l.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
