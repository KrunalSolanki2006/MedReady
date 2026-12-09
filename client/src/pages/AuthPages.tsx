import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { INVITABLE_ROLES, ROLE_LABELS } from '@medrelay/shared';
import { SplitText } from '../components/reactbits/SplitText';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../features/auth/AuthContext';
import { useFacilities } from '../hooks/useMedRelayQueries';
import { apiFetch } from '../lib/apiClient';

export function LoginPage() {
  const { login, principal } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (principal) {
    return (
      <div className="max-w-md mx-auto bg-surface border border-border rounded-md p-6 space-y-3 text-xs">
        <div className="text-sm font-semibold text-navy-950">Signed in as {principal.fullName}</div>
        <p className="text-navy-600">Role: {ROLE_LABELS[principal.role]}</p>
        <Link to="/" className="inline-block text-teal-700 font-medium hover:underline">
          Go to Command Center →
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-surface border border-border rounded-md p-6 space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-navy-950">
          <SplitText text="MedRelay Sign In" />
        </h1>
        <p className="text-xs text-navy-600 mt-1">
          Authenticate with your organisation-issued account credentials.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-2.5 rounded bg-risk-criticalBg border border-risk-critical/25 text-xs text-risk-critical"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label htmlFor="login-email" className="block font-medium mb-1">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-1.5 border border-border rounded bg-canvas"
          />
        </div>
        <div>
          <label htmlFor="login-password" className="block font-medium mb-1">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-1.5 border border-border rounded bg-canvas"
          />
        </div>
        <div className="flex items-center justify-between pt-1">
          <Link to="/forgot-password" className="text-teal-700 hover:underline">
            Forgot password?
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-1.5 rounded bg-teal-700 text-white font-medium hover:bg-teal-600 disabled:opacity-50"
          >
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/auth/accept-invitation', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), password }),
      });
      pushToast({ title: 'Account activated', description: 'You may now sign in.', variant: 'success' });
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept invitation');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-surface border border-border rounded-md p-6 space-y-4">
      <h1 className="text-lg font-semibold text-navy-950">Accept Invitation</h1>
      <p className="text-xs text-navy-600">
        Establish a strong password (minimum 12 characters with uppercase, lowercase, number, and symbol).
      </p>
      {error && (
        <div role="alert" className="p-2.5 rounded bg-risk-criticalBg text-xs text-risk-critical">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className="block font-medium mb-1">Invitation Token</label>
          <input
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full px-3 py-1.5 border border-border rounded bg-canvas font-mono"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">New Password</label>
          <input
            type="password"
            required
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-1.5 border border-border rounded bg-canvas"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full px-4 py-1.5 rounded bg-teal-700 text-white font-medium hover:bg-teal-600"
        >
          {submitting ? 'Activating…' : 'Activate Account'}
        </button>
      </form>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setMessage(res.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-surface border border-border rounded-md p-6 space-y-4">
      <h1 className="text-lg font-semibold text-navy-950">Forgot Password</h1>
      {message ? (
        <div className="p-3 rounded bg-teal-50 border border-teal-700/20 text-xs text-navy-900">
          {message}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-1.5 border border-border rounded bg-canvas"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-1.5 rounded bg-teal-700 text-white font-medium"
          >
            {submitting ? 'Submitting…' : 'Send Reset Link'}
          </button>
        </form>
      )}
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), newPassword }),
      });
      pushToast({ title: 'Password reset complete', variant: 'success' });
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  return (
    <div className="max-w-md mx-auto bg-surface border border-border rounded-md p-6 space-y-4">
      <h1 className="text-lg font-semibold text-navy-950">Reset Password</h1>
      {error && (
        <div role="alert" className="p-2.5 rounded bg-risk-criticalBg text-xs text-risk-critical">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className="block font-medium mb-1">Reset Token</label>
          <input
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full px-3 py-1.5 border border-border rounded bg-canvas font-mono"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">New Password</label>
          <input
            type="password"
            required
            minLength={12}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-1.5 border border-border rounded bg-canvas"
          />
        </div>
        <button type="submit" className="w-full px-4 py-1.5 rounded bg-teal-700 text-white font-medium">
          Reset Password
        </button>
      </form>
    </div>
  );
}

export function ProfileSessionsPage() {
  const { principal, can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('VIEWER');

  const facilitiesQuery = useFacilities({ limit: 50 });

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: () =>
      apiFetch<
        Array<{
          sessionId: string;
          createdAt: string;
          lastActivityAt: string;
          ipAddress?: string;
          userAgent?: string;
          isCurrent: boolean;
        }>
      >('/api/v1/auth/sessions'),
    enabled: Boolean(principal),
  });

  const revokeOthersMutation = useMutation({
    mutationFn: () => apiFetch('/api/v1/auth/sessions/revoke-others', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      pushToast({ title: 'Other sessions revoked', variant: 'success' });
    },
  });

  const revokeOneMutation = useMutation({
    mutationFn: (sid: string) =>
      apiFetch(`/api/v1/auth/sessions/${encodeURIComponent(sid)}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      pushToast({ title: 'Session terminated', variant: 'success' });
    },
  });

  if (!principal) {
    return (
      <div className="max-w-md mx-auto bg-surface border border-border rounded-md p-6 text-xs text-navy-700">
        Please <Link to="/login" className="text-teal-700 underline">sign in</Link> to manage your profile and sessions.
      </div>
    );
  }

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      void qc.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      pushToast({ title: 'Password updated', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Password change failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/auth/invitations', {
        method: 'POST',
        body: JSON.stringify({
          fullName: inviteName.trim(),
          email: inviteEmail.trim(),
          role: inviteRole,
          facilityIds: facilitiesQuery.data?.items.map((f) => f._id) ?? [],
        }),
      });
      setInviteName('');
      setInviteEmail('');
      pushToast({ title: 'Invitation created & dispatched', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Invitation failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div className="border-b border-border pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-navy-950">Profile &amp; Session Management</h1>
          <p className="text-xs text-navy-600 mt-1">
            {principal.fullName} ({principal.email})
          </p>
        </div>
        <StatusBadge label={ROLE_LABELS[principal.role]} tone="teal" />
      </div>

      {/* Change Password */}
      <div className="bg-surface border border-border rounded-md p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-navy-950">
          <KeyRound className="h-4 w-4 text-teal-700" /> Change Password
        </div>
        <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input
            type="password"
            required
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="px-3 py-1.5 border border-border rounded bg-canvas"
          />
          <input
            type="password"
            required
            minLength={12}
            placeholder="New password (min 12 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="px-3 py-1.5 border border-border rounded bg-canvas"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded bg-teal-700 text-white font-medium hover:bg-teal-600"
          >
            Update Password
          </button>
        </form>
      </div>

      {/* Active Sessions */}
      <div className="bg-surface border border-border rounded-md p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy-950">
            <ShieldCheck className="h-4 w-4 text-teal-700" /> Active Sessions
          </div>
          <button
            type="button"
            onClick={() => revokeOthersMutation.mutate()}
            className="px-3 py-1 rounded border border-border text-xs font-medium text-navy-800 hover:bg-subtle"
          >
            Revoke All Other Sessions
          </button>
        </div>
        <div className="divide-y divide-border text-xs">
          {(sessionsQuery.data ?? []).map((s) => (
            <div key={s.sessionId} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-navy-900">
                  {s.sessionId.slice(0, 12)}… {s.isCurrent && <StatusBadge label="Current" tone="healthy" />}
                </div>
                <div className="text-navy-600">
                  Last active: {new Date(s.lastActivityAt).toLocaleString()} · IP: {s.ipAddress ?? '—'}
                </div>
              </div>
              {!s.isCurrent && (
                <button
                  type="button"
                  onClick={() => revokeOneMutation.mutate(s.sessionId)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border text-risk-critical hover:bg-risk-criticalBg"
                >
                  <Trash2 className="h-3 w-3" /> Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Admin Invitation Form */}
      {can('user:manage') && (
        <div className="bg-surface border border-border rounded-md p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy-950">
            <UserPlus className="h-4 w-4 text-teal-700" /> Invite User (Admin Only)
          </div>
          <form onSubmit={handleInvite} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <input
              required
              placeholder="Full Name"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className="px-3 py-1.5 border border-border rounded bg-canvas"
            />
            <input
              type="email"
              required
              placeholder="Work Email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="px-3 py-1.5 border border-border rounded bg-canvas"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="px-3 py-1.5 border border-border rounded bg-canvas"
            >
              {INVITABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-teal-700 text-white font-medium hover:bg-teal-600"
            >
              Send Invitation
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
