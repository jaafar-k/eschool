import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
  /** Optional group heading (e.g. class sections by grade) */
  group?: string;
};

type Props = {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Visible label above the trigger */
  label?: string;
  placeholder?: string;
  className?: string;
  /** Extra classes on the trigger button (width, etc.) */
  triggerClassName?: string;
  id?: string;
  name?: string;
  required?: boolean;
  'aria-label'?: string;
  menuPlacement?: 'up' | 'down';
  /** `sm` for toolbars; `md` for forms */
  size?: 'sm' | 'md';
};

type MenuEntry =
  | { type: 'group'; label: string }
  | { type: 'option'; option: SelectOption };

function buildEntries(options: SelectOption[]): MenuEntry[] {
  const entries: MenuEntry[] = [];
  let lastGroup: string | undefined;
  for (const option of options) {
    if (option.group && option.group !== lastGroup) {
      entries.push({ type: 'group', label: option.group });
      lastGroup = option.group;
    }
    entries.push({ type: 'option', option });
  }
  return entries;
}

export function Select({
  options,
  value,
  onChange,
  disabled,
  label,
  placeholder = '-',
  className = '',
  triggerClassName = '',
  id,
  name,
  required,
  'aria-label': ariaLabel,
  menuPlacement = 'down',
  size = 'md',
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const autoId = useId();
  const triggerId = id ?? autoId;
  const current = options.find((o) => o.value === value);
  const entries = useMemo(() => buildEntries(options), [options]);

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

  const display = current?.label ?? placeholder;
  const a11y = ariaLabel ?? label;

  return (
    <div
      className={`es-select es-select--${size}${menuPlacement === 'up' ? ' es-select--up' : ''} ${className}`}
      ref={rootRef}
    >
      {label ? (
        <label className="es-label" htmlFor={triggerId}>
          {label}
        </label>
      ) : null}
      {/* Native input for forms that rely on name/required */}
      {name ? (
        <input
          type="hidden"
          name={name}
          value={value}
          required={required}
          readOnly
        />
      ) : null}
      <button
        type="button"
        id={triggerId}
        className={`es-select-trigger ${triggerClassName}`}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listId}
        aria-label={a11y}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={`truncate${current ? '' : ' es-muted'}`}>{display}</span>
        <ChevronDown
          size={14}
          strokeWidth={2}
          className={`es-select-chevron${open ? ' is-open' : ''}`}
          aria-hidden
        />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="es-select-menu"
          aria-label={a11y}
        >
          {entries.map((entry, i) => {
            if (entry.type === 'group') {
              return (
                <li
                  key={`g-${entry.label}-${i}`}
                  className="es-select-group"
                  role="presentation"
                >
                  {entry.label}
                </li>
              );
            }
            const { option } = entry;
            const selected = option.value === value;
            return (
              <li
                key={`${option.value}-${i}`}
                role="option"
                aria-selected={selected}
                aria-disabled={option.disabled || undefined}
              >
                <button
                  type="button"
                  className={`es-select-option${selected ? ' is-active' : ''}`}
                  disabled={option.disabled}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  <span className="truncate min-w-0 flex-1">{option.label}</span>
                  {selected ? (
                    <Check size={14} strokeWidth={2.5} className="shrink-0" />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
