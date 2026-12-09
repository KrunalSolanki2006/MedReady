import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SplitText } from '../reactbits/SplitText';

interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  meta?: ReactNode;
}

export function PageHeader({ title, subtitle, breadcrumbs, actions, meta }: PageHeaderProps) {
  return (
    <div className="border-b border-border pb-4 space-y-2">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-navy-600">
          {breadcrumbs.map((crumb, idx) => (
            <span key={crumb.label} className="inline-flex items-center gap-1.5">
              {idx > 0 && <ChevronRight className="h-3 w-3 text-navy-600/60" aria-hidden="true" />}
              {crumb.to ? (
                <Link to={crumb.to} className="hover:text-teal-700 hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span className="font-medium text-navy-800">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-navy-950">
            <SplitText text={title} />
          </h1>
          {subtitle && <p className="mt-1 text-sm text-navy-600">{subtitle}</p>}
        </div>
        {(meta || actions) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {meta}
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
