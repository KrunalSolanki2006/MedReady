import { useState, type FormEvent } from 'react';
import { Lock, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext';

interface SignInModalProps {
  open: boolean;
  onClose: () => void;
}

export function SignInModal({ open, onClose }: SignInModalProps) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-title"
    >
      <div className="bg-surface border border-border rounded-md shadow-lg max-w-md w-full p-5 space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h2 id="signin-title" className="text-sm font-semibold text-navy-950">
              Sign In to MedRelay
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="text-navy-600 hover:text-navy-950 rounded focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-risk-criticalBg border border-risk-critical/25 rounded p-2.5 text-xs text-risk-critical"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="signin-email" className="block text-xs font-medium text-navy-800 mb-1">
              Work Email
            </label>
            <input
              id="signin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-border rounded bg-surface focus:outline-none focus:ring-2 focus:ring-teal-700"
              placeholder="ops@health-network.org"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="signin-password" className="block text-xs font-medium text-navy-800">
                Password
              </label>
              <Link
                to="/forgot-password"
                onClick={onClose}
                className="text-[11px] text-teal-700 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="signin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-border rounded bg-surface focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium border border-border rounded text-navy-700 hover:bg-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3 py-1.5 text-xs font-medium rounded bg-teal-700 text-white hover:bg-teal-600 disabled:opacity-50"
            >
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
