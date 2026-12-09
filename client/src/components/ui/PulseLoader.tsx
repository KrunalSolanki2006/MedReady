import { Activity } from 'lucide-react';

interface PulseLoaderProps {
  label?: string;
  fullScreen?: boolean;
}

export function PulseLoader({ label = 'Loading supply intelligence…', fullScreen = false }: PulseLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 ${
        fullScreen ? 'min-h-screen bg-canvas' : 'py-16'
      }`}
    >
      <div className="relative flex items-center justify-center">
        <span className="absolute h-12 w-12 rounded-full bg-teal-600/15 animate-ping motion-reduce:hidden" />
        <div className="relative h-11 w-11 rounded-lg bg-teal-700 text-white flex items-center justify-center shadow-sm">
          <Activity className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
      <div className="text-sm font-medium text-navy-800">{label}</div>
      <div className="w-36 h-1 bg-subtle rounded-full overflow-hidden">
        <div className="h-full w-1/2 bg-teal-700 rounded-full animate-[loadingBar_1.2s_ease-in-out_infinite] motion-reduce:animate-none" />
      </div>
    </div>
  );
}
