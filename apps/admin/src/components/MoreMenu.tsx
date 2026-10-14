import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';

export type MoreMenuItem = {
  key: string;
  label: string;
  icon?: LucideIcon;
  to?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** Opens a file picker instead of a plain click */
  accept?: string;
  onFile?: (file: File) => void | Promise<void>;
};

type Props = {
  items: MoreMenuItem[];
  /** Extra class on the root (e.g. hide on desktop) */
  className?: string;
  /** Desktop-inline ghost buttons instead of ⋮ (pair with a mobile-only MoreMenu) */
  variant?: 'menu' | 'inline';
};

export function MoreMenu({ items, className = '', variant = 'menu' }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});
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

  async function runFile(item: MoreMenuItem, file: File | undefined) {
    if (!file || !item.onFile) return;
    await item.onFile(file);
    const el = fileRefs.current[item.key];
    if (el) el.value = '';
  }

  const fileInputs = items
    .filter((i) => i.accept && i.onFile)
    .map((i) => (
      <input
        key={`file-${i.key}`}
        ref={(el) => {
          fileRefs.current[i.key] = el;
        }}
        type="file"
        accept={i.accept}
        className="hidden"
        onChange={(e) => void runFile(i, e.target.files?.[0])}
      />
    ));

  if (variant === 'inline') {
    return (
      <div className={`es-more-inline ${className}`}>
        {items.map((item) => {
          const Icon = item.icon;
          const body = (
            <>
              {Icon ? <Icon size={15} /> : null}
              {item.label}
            </>
          );
          if (item.to) {
            return (
              <Link
                key={item.key}
                to={item.to}
                className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
              >
                {body}
              </Link>
            );
          }
          return (
            <button
              key={item.key}
              type="button"
              className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
              disabled={item.disabled}
              onClick={() => {
                if (item.accept && item.onFile) {
                  fileRefs.current[item.key]?.click();
                  return;
                }
                item.onClick?.();
              }}
            >
              {body}
            </button>
          );
        })}
        {fileInputs}
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div
      className={`es-icon-menu es-icon-menu--down es-more-menu-root ${className}`}
      ref={rootRef}
    >
      <button
        type="button"
        className="es-icon-btn es-more-trigger"
        aria-label={t('common.moreActions')}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreHorizontal size={18} strokeWidth={2} />
      </button>
      {open ? (
        <ul id={menuId} className="es-menu es-more-menu" role="menu">
          {items.map((item) => {
            const Icon = item.icon;
            const content = (
              <>
                {Icon ? <Icon size={15} className="shrink-0" /> : null}
                <span className="truncate">{item.label}</span>
              </>
            );
            if (item.to) {
              return (
                <li key={item.key} role="none">
                  <Link
                    role="menuitem"
                    to={item.to}
                    className="es-menu-item"
                    onClick={() => setOpen(false)}
                  >
                    {content}
                  </Link>
                </li>
              );
            }
            return (
              <li key={item.key} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className="es-menu-item"
                  disabled={item.disabled}
                  onClick={() => {
                    if (item.accept && item.onFile) {
                      setOpen(false);
                      fileRefs.current[item.key]?.click();
                      return;
                    }
                    item.onClick?.();
                    setOpen(false);
                  }}
                >
                  {content}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {fileInputs}
    </div>
  );
}
