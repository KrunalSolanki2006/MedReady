import { useId, type ReactNode } from 'react';

interface ChartContainerProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  heightClass?: string;
}

export function ChartContainer({
  title,
  subtitle,
  action,
  children,
  heightClass = 'h-60',
}: ChartContainerProps) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="bg-surface border border-border rounded-lg p-5 shadow-sm flex flex-col"
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 id={headingId} className="text-sm font-semibold text-navy-950">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-navy-600 mt-0.5">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className={`w-full ${heightClass}`}>{children}</div>
    </section>
  );
}
