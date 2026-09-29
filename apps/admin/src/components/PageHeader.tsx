import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, type LucideIcon } from 'lucide-react';

type Props = {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  createTo?: string;
  createLabel?: string;
  /** Extra actions (e.g. secondary create links) */
  actions?: React.ReactNode;
  backTo?: string;
  backLabel?: string;
};

export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  createTo,
  createLabel,
  actions,
  backTo,
  backLabel,
}: Props) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
      <div className="min-w-0">
        {backTo ? (
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-xs font-medium es-muted hover:text-[var(--page-fg)] mb-2"
          >
            <ArrowLeft size={14} />
            {backLabel ?? 'Back'}
          </Link>
        ) : null}
        <div className="flex items-center gap-2.5">
          {Icon ? (
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] shrink-0"
              style={{
                background:
                  'color-mix(in srgb, var(--brand-primary) 14%, transparent)',
                color: 'var(--brand-primary)',
              }}
            >
              <Icon size={18} strokeWidth={2} />
            </span>
          ) : null}
          <div>
            <h1 className="es-title">{title}</h1>
            {subtitle ? <p className="es-subtitle">{subtitle}</p> : null}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {createTo ? (
          <Link to={createTo} className="es-btn inline-flex items-center gap-1.5">
            <Plus size={16} strokeWidth={2.5} />
            {createLabel ?? 'Create'}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
