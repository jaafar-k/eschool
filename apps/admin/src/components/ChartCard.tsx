import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BarChart3 } from 'lucide-react';
import { EmptyState, LoadingState } from './EmptyState';

type ChartCardProps = {
  title: string;
  loading?: boolean;
  loadingLabel?: string;
  empty?: boolean;
  emptyLabel: string;
  emptyHint?: string;
  emptyIcon?: LucideIcon;
  emptyAction?: ReactNode;
  children: ReactNode;
};

export function ChartCard({
  title,
  loading,
  loadingLabel,
  empty,
  emptyLabel,
  emptyHint,
  emptyIcon = BarChart3,
  emptyAction,
  children,
}: ChartCardProps) {
  return (
    <div className="es-card">
      <div className="p-4">
        <div className="es-section mb-3">{title}</div>
        {loading ? (
          <LoadingState compact label={loadingLabel} className="h-52" />
        ) : empty ? (
          <EmptyState
            compact
            icon={emptyIcon}
            title={emptyLabel}
            hint={emptyHint}
            action={emptyAction}
            className="h-52"
          />
        ) : (
          <div className="h-52 w-full min-w-0">{children}</div>
        )}
      </div>
    </div>
  );
}
