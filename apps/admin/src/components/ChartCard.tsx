import type { ReactNode } from 'react';
import { BarChart3 } from 'lucide-react';

type ChartCardProps = {
  title: string;
  loading?: boolean;
  loadingLabel?: string;
  empty?: boolean;
  emptyLabel: string;
  children: ReactNode;
};

export function ChartCard({
  title,
  loading,
  loadingLabel = '…',
  empty,
  emptyLabel,
  children,
}: ChartCardProps) {
  return (
    <div className="es-card">
      <div className="p-4">
        <div className="es-section mb-3">{title}</div>
        {loading ? (
          <div className="flex h-52 items-center justify-center es-muted text-sm">
            {loadingLabel}
          </div>
        ) : empty ? (
          <div className="flex h-52 flex-col items-center justify-center gap-2 es-muted text-sm">
            <BarChart3 size={28} strokeWidth={1.5} />
            <span>{emptyLabel}</span>
          </div>
        ) : (
          <div className="h-52 w-full min-w-0">{children}</div>
        )}
      </div>
    </div>
  );
}
