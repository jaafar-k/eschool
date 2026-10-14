import { Link } from 'react-router-dom';
import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type Props = {
  selectedCount: number;
  onBulkDelete: () => void;
  disabled?: boolean;
  /** i18n key for bulk action button (default: common.deleteSelected) */
  labelKey?: string;
};

export function BulkDeleteBar({
  selectedCount,
  onBulkDelete,
  disabled,
  labelKey = 'common.deleteSelected',
}: Props) {
  const { t } = useTranslation();
  if (selectedCount === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 mb-3 text-sm">
      <span className="es-muted">
        {t('common.selectedCount', { count: selectedCount })}
      </span>
      <button
        type="button"
        className="es-btn es-btn--ghost inline-flex items-center gap-1.5 text-xs py-1.5 px-2.5 text-[color:var(--brand-secondary-fg)]"
        disabled={disabled}
        onClick={onBulkDelete}
      >
        <Trash2 size={14} />
        {t(labelKey)}
      </button>
    </div>
  );
}

export function SelectAllTh({
  checked,
  indeterminate,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
}) {
  return (
    <th className="px-3 py-3 w-10">
      <input
        type="checkbox"
        className="accent-[var(--brand-primary)]"
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!indeterminate;
        }}
        onChange={onChange}
        aria-label="Select all on page"
      />
    </th>
  );
}

export function RowCheckbox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <td className="px-3 py-3 w-10">
      <input
        type="checkbox"
        className="accent-[var(--brand-primary)]"
        checked={checked}
        onChange={onChange}
      />
    </td>
  );
}

export function DeleteRowButton({
  onClick,
  labelKey = 'common.delete',
}: {
  onClick: () => void;
  labelKey?: string;
}) {
  const { t } = useTranslation();
  const label = t(labelKey);
  return (
    <button
      type="button"
      className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-secondary-fg)]"
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <Trash2 size={13} />
      <span className="es-action-label">{label}</span>
    </button>
  );
}

export function EditRowLink({
  to,
  labelKey = 'common.edit',
}: {
  to: string;
  labelKey?: string;
}) {
  const { t } = useTranslation();
  const label = t(labelKey);
  return (
    <Link
      to={to}
      className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
      aria-label={label}
      title={label}
    >
      <Pencil size={13} />
      <span className="es-action-label">{label}</span>
    </Link>
  );
}
