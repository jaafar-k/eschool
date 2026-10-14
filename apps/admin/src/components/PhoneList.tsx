import type { ReactNode } from 'react';

/** Mobile-only list stack - hidden from `sm` up (use with `.es-list-desktop` table). */
export function PhoneList({
  children,
  empty,
}: {
  children: ReactNode;
  empty?: ReactNode;
}) {
  return (
    <div className="es-list-mobile es-phone-list">
      {empty ? <div className="es-phone-empty">{empty}</div> : children}
    </div>
  );
}

type PhoneRowProps = {
  title: ReactNode;
  meta?: ReactNode;
  /** Optional third line (e.g. message body) */
  detail?: ReactNode;
  actions?: ReactNode;
  selected?: boolean;
  onSelectChange?: () => void;
  selectLabel?: string;
};

/** Dense phone row: checkbox? · title/meta · trailing icon actions */
export function PhoneRow({
  title,
  meta,
  detail,
  actions,
  selected,
  onSelectChange,
  selectLabel = 'Select',
}: PhoneRowProps) {
  return (
    <div className={`es-phone-row${selected ? ' is-selected' : ''}`}>
      {onSelectChange ? (
        <label className="es-phone-row-check">
          <input
            type="checkbox"
            className="accent-[var(--brand-primary)]"
            checked={!!selected}
            onChange={onSelectChange}
            aria-label={selectLabel}
          />
        </label>
      ) : null}
      <div className="es-phone-row-body min-w-0">
        <div className="es-phone-row-title">{title}</div>
        {meta ? <div className="es-phone-row-meta">{meta}</div> : null}
        {detail ? <div className="es-phone-row-detail">{detail}</div> : null}
      </div>
      {actions ? (
        <div className="es-phone-row-actions shrink-0">{actions}</div>
      ) : null}
    </div>
  );
}

export function PhoneSelectAll({
  checked,
  indeterminate,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="es-list-mobile es-phone-select-all">
      <input
        type="checkbox"
        className="accent-[var(--brand-primary)]"
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!indeterminate;
        }}
        onChange={onChange}
      />
      <span>{label}</span>
    </label>
  );
}
