import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      window.setTimeout(() => dismiss(id), 4500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]"
      >
        {toasts.map((t) => {
          const Icon =
            t.variant === 'success'
              ? CheckCircle2
              : t.variant === 'error'
                ? AlertCircle
                : Info;
          const borderClass =
            t.variant === 'success'
              ? 'border-risk-healthy/30'
              : t.variant === 'error'
                ? 'border-risk-critical/30'
                : 'border-teal-700/30';
          const iconClass =
            t.variant === 'success'
              ? 'text-risk-healthy'
              : t.variant === 'error'
                ? 'text-risk-critical'
                : 'text-teal-700';

          return (
            <div
              key={t.id}
              role="status"
              className={`bg-surface border ${borderClass} shadow-md rounded-md p-3 flex items-start gap-2.5`}
            >
              <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconClass}`} aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-navy-950">{t.title}</div>
                {t.description && (
                  <div className="mt-0.5 text-xs text-navy-600">{t.description}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="text-navy-600 hover:text-navy-950 focus:outline-none focus:ring-2 focus:ring-teal-700 rounded"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
