import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  children,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open || loading) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="bg-surface border border-border rounded-md shadow-lg max-w-md w-full p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="confirm-dialog-title" className="text-sm font-semibold text-navy-950">
              {title}
            </h2>
            <p className="mt-1 text-xs text-navy-600">{description}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="text-navy-600 hover:text-navy-950 rounded focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-3 py-1.5 rounded border border-border bg-surface text-xs font-medium text-navy-700 hover:bg-subtle focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-3 py-1.5 rounded text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 ${
              destructive
                ? 'bg-risk-critical hover:bg-red-800 focus:ring-risk-critical'
                : 'bg-teal-700 hover:bg-teal-600 focus:ring-teal-700'
            }`}
          >
            {loading ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
