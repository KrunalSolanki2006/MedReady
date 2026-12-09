import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="bg-surface border border-dashed border-border rounded-md p-8 text-center">
      <div className="mx-auto h-9 w-9 rounded-full bg-subtle flex items-center justify-center text-navy-600 mb-3">
        <Inbox className="h-4 w-4" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-navy-950">{title}</h3>
      <p className="mt-1 text-xs text-navy-600 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
