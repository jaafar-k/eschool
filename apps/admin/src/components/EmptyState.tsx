import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';

type Props = {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  /** Charts / phone lists - shorter, less padding */
  compact?: boolean;
  className?: string;
};

/** Quiet empty state: icon + sentence + optional next step (DESIGN.md). */
export function EmptyState({
  title,
  hint,
  icon: Icon = Inbox,
  action,
  compact,
  className = '',
}: Props) {
  return (
    <div
      className={`es-empty${compact ? ' es-empty--compact' : ''} ${className}`}
      role="status"
    >
      <Icon
        className="es-empty-icon"
        size={compact ? 22 : 28}
        strokeWidth={1.5}
        aria-hidden
      />
      <p className="es-empty-title">{title}</p>
      {hint ? <p className="es-empty-hint">{hint}</p> : null}
      {action ? <div className="es-empty-action">{action}</div> : null}
    </div>
  );
}

type LoadingProps = {
  label?: string;
  compact?: boolean;
  className?: string;
};

/** Quiet loading placeholder - avoids a lone “Loading…” line. */
export function LoadingState({
  label,
  compact,
  className = '',
}: LoadingProps) {
  return (
    <div
      className={`es-loading${compact ? ' es-loading--compact' : ''} ${className}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="es-loading-pulse" aria-hidden />
      {label ? <span className="es-loading-label">{label}</span> : null}
    </div>
  );
}
