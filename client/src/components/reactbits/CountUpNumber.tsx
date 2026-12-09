import { useEffect, useState } from 'react';

interface CountUpNumberProps {
  value: number;
  durationMs?: number;
  suffix?: string;
}

/**
 * Restrained React Bits-style numeric counter that respects reduced-motion preferences.
 */
export function CountUpNumber({ value, durationMs = 450, suffix = '' }: CountUpNumberProps) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || durationMs <= 0) {
      setDisplay(value);
      return;
    }

    let frameId = 0;
    const start = performance.now();
    const from = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, durationMs]);

  return (
    <span className="tabular-nums">
      {display}
      {suffix}
    </span>
  );
}
