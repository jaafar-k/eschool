import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, type LucideIcon } from 'lucide-react';

type Props = {
  title: string;
  subtitle?: string;
  /** Kept for call-site compat; not rendered (avoids decorative title badges). */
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
  createTo,
  createLabel,
  actions,
  backTo,
  backLabel,
}: Props) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-7">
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
        <h1 className="es-title">{title}</h1>
        {subtitle ? <p className="es-subtitle">{subtitle}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {createTo ? (
          <Link to={createTo} className="es-btn inline-flex items-center gap-1.5">
            <Plus size={16} strokeWidth={2.25} />
            {createLabel ?? 'Create'}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
