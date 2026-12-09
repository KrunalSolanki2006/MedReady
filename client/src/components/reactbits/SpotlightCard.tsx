import { useRef, useState, type MouseEvent, type ReactNode } from 'react';

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

/**
 * React Bits-style subtle spotlight card with restrained teal radial hover highlight.
 * Respects prefers-reduced-motion and supports keyboard focus when interactive.
 */
export function SpotlightCard({ children, className = '', onClick }: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [hovering, setHovering] = useState(false);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const Tag = onClick ? 'button' : 'div';

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      className={`relative overflow-hidden rounded-lg border border-border bg-surface shadow-sm transition-all duration-200 hover:border-teal-700/35 hover:shadow ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px transition-opacity duration-300 motion-reduce:hidden"
        style={{
          opacity: hovering ? 1 : 0,
          background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, rgba(15, 118, 110, 0.08), transparent 70%)`,
        }}
      />
      {Tag === 'button' ? (
        <button
          type="button"
          onClick={onClick}
          className="relative z-10 w-full text-left focus:outline-none focus:ring-2 focus:ring-inset focus:ring-teal-700 rounded-lg"
        >
          {children}
        </button>
      ) : (
        <div className="relative z-10">{children}</div>
      )}
    </div>
  );
}
