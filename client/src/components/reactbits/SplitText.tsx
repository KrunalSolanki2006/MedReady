import { useEffect, useState } from 'react';

interface SplitTextProps {
  text: string;
  className?: string;
}

/**
 * React Bits-style staggered blur-to-crisp word entrance animation.
 * Respects prefers-reduced-motion and uses GPU-friendly transform/opacity/filter.
 */
export function SplitText({ text, className = '' }: SplitTextProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const words = text.split(' ');

  return (
    <span className={`inline-flex flex-wrap gap-x-[0.26em] ${className}`}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          style={{ transitionDelay: `${Math.min(idx * 40, 240)}ms` }}
          className={`inline-block transition-all duration-300 ease-out motion-reduce:transition-none motion-reduce:opacity-100 motion-reduce:translate-y-0 motion-reduce:blur-0 ${
            mounted
              ? 'opacity-100 translate-y-0 blur-0'
              : 'opacity-0 translate-y-1.5 blur-[3px]'
          }`}
        >
          {word}
        </span>
      ))}
    </span>
  );
}
