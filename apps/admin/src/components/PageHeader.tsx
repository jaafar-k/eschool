import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, type LucideIcon } from 'lucide-react';
import { MoreMenu, type MoreMenuItem } from './MoreMenu';

type Props = {
  title: string;
  subtitle?: string;
  /** Kept for call-site compat; not rendered (avoids decorative title badges). */
  icon?: LucideIcon;
  createTo?: string;
  createLabel?: string;
  /**
   * Secondary actions. On narrow screens these collapse into a ⋮ menu;
   * from `sm` up they render as ghost buttons.
   */
  moreItems?: MoreMenuItem[];
  /** Extra actions always shown (prefer moreItems for secondary work). */
  actions?: React.ReactNode;
  backTo?: string;
  backLabel?: string;
};

export function PageHeader({
  title,
  subtitle,
  createTo,
  createLabel,
  moreItems,
  actions,
  backTo,
  backLabel,
}: Props) {
  const hasMore = moreItems && moreItems.length > 0;

  return (
    <div className="es-page-header">
      <div className="es-page-header-text min-w-0">
        {backTo ? (
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-xs font-medium es-muted hover:text-[var(--page-fg)] mb-1.5 sm:mb-2"
          >
            <ArrowLeft size={14} />
            {backLabel ?? 'Back'}
          </Link>
        ) : null}
        <h1 className="es-title">{title}</h1>
        {subtitle ? <p className="es-subtitle">{subtitle}</p> : null}
      </div>
      <div className="es-page-header-actions">
        {hasMore ? (
          <>
            <MoreMenu
              items={moreItems}
              variant="inline"
              className="es-only-desktop"
            />
            <MoreMenu items={moreItems} className="es-only-phone" />
          </>
        ) : null}
        {actions}
        {createTo ? (
          <Link
            to={createTo}
            className="es-btn inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus size={16} strokeWidth={2.25} />
            {createLabel ?? 'Create'}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
