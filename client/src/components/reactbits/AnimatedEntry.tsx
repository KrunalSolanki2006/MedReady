import { useEffect, useState, type ReactNode } from 'react';

interface AnimatedEntryProps {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}

/**
 * Subtle React Bits-style entrance transition for operational panels.
 */
export function AnimatedEntry({ children, delayMs = 0, className = '' }: AnimatedEntryProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  return (
    <div
      className={`transition-all duration-300 ease-out motion-reduce:transition-none motion-reduce:opacity-100 motion-reduce:translate-y-0 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1.5'
      } ${className}`}
    >
      {children}
    </div>
  );
}
