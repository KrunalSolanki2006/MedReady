import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
} from 'lucide-react';

type BadgeTone = 'critical' | 'high' | 'moderate' | 'low' | 'healthy' | 'neutral' | 'teal';

const TONE_CLASSES: Record<BadgeTone, string> = {
  critical: 'bg-risk-criticalBg text-risk-critical border-risk-critical/25',
  high: 'bg-risk-highBg text-risk-high border-risk-high/25',
  moderate: 'bg-risk-moderateBg text-risk-moderate border-risk-moderate/25',
  low: 'bg-teal-50 text-teal-700 border-teal-700/20',
  healthy: 'bg-risk-healthyBg text-risk-healthy border-risk-healthy/25',
  teal: 'bg-teal-50 text-teal-700 border-teal-700/25',
  neutral: 'bg-subtle text-navy-700 border-border',
};

const TONE_ICONS: Record<BadgeTone, typeof Info> = {
  critical: ShieldAlert,
  high: AlertTriangle,
  moderate: Clock,
  low: Info,
  healthy: CheckCircle2,
  teal: Info,
  neutral: AlertCircle,
};

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  showIcon?: boolean;
}

/**
 * Accessible status badge that pairs semantic color with explicit text and icon (WCAG 2.2 AA).
 */
export function StatusBadge({ label, tone = 'neutral', showIcon = true }: StatusBadgeProps) {
  const Icon = TONE_ICONS[tone];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border ${TONE_CLASSES[tone]}`}
    >
      {showIcon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function riskToTone(risk: string): BadgeTone {
  switch (risk) {
    case 'critical':
      return 'critical';
    case 'high':
      return 'high';
    case 'moderate':
      return 'moderate';
    case 'healthy':
      return 'healthy';
    case 'low':
      return 'low';
    default:
      return 'neutral';
  }
}
