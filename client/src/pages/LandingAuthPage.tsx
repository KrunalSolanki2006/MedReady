import { useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowLeftRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  TrendingDown,
  User,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ScrollReveal } from '../components/reactbits/ScrollReveal';
import { SplitText } from '../components/reactbits/SplitText';
import { SpotlightCard } from '../components/reactbits/SpotlightCard';
import { SupplyNetworkIllustration } from '../components/ui/SupplyNetworkIllustration';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../features/auth/AuthContext';
import { apiFetch } from '../lib/apiClient';

export function LandingAuthPage() {
  const { login } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signupSuccessEmail, setSignupSuccessEmail] = useState<string | null>(null);

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      await apiFetch('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: normalizedEmail,
          password,
        }),
      });
      setSignupSuccessEmail(normalizedEmail);
      setPassword('');
      setMode('signin');
      pushToast({
        title: 'Account created',
        description: 'Sign in to start your session.',
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim().toLowerCase(), password);
      pushToast({ title: 'Welcome to MedRelay', variant: 'success' });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-navy-900 flex flex-col">
      {/* Header */}
      <header className="h-16 bg-surface border-b border-border px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shadow-sm">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-base font-semibold tracking-tight text-navy-950">MedRelay</div>
            <div className="text-xs text-navy-600">Predict. Prevent. Redistribute.</div>
          </div>
        </div>
        <div className="text-xs font-medium text-navy-600">
          Healthcare Supply Operations
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 lg:py-12 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Hero + Illustration */}
          <section className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-navy-950 leading-snug">
                <SplitText text="Prevent medicine stockouts across your hospital network." />
              </h1>

              <p className="text-sm text-navy-700 max-w-xl">
                Forecast shortages, protect donor safety reserves, and coordinate safe medicine redistribution across facilities.
              </p>
            </div>

            <SupplyNetworkIllustration />
          </section>

          {/* Right: Integrated Sign Up -> Sign In Card */}
          <section className="lg:col-span-5 bg-surface border border-border rounded-lg p-6 shadow-sm space-y-5">
            <div className="grid grid-cols-2 gap-1 p-1 bg-canvas border border-border rounded-md text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`py-2 rounded font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-surface text-navy-950 shadow-sm border border-border'
                    : 'text-navy-600 hover:text-navy-950'
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                }}
                className={`py-2 rounded font-semibold transition-colors ${
                  mode === 'signin'
                    ? 'bg-surface text-navy-950 shadow-sm border border-border'
                    : 'text-navy-600 hover:text-navy-950'
                }`}
              >
                Sign In
              </button>
            </div>

            {signupSuccessEmail && mode === 'signin' && (
              <div className="p-3 rounded-md bg-risk-healthyBg border border-risk-healthy/25 text-xs text-navy-900 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-risk-healthy shrink-0 mt-0.5" />
                <div>
                  Account ready for <span className="font-semibold">{signupSuccessEmail}</span>. Sign in to start your session.
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-md bg-risk-criticalBg border border-risk-critical/25 text-xs text-risk-critical"
              >
                {error}
              </div>
            )}

            {mode === 'signup' ? (
              <form onSubmit={handleSignUp} className="space-y-4 text-sm">
                <div>
                  <label htmlFor="landing-fullname" className="block text-xs font-semibold text-navy-800 mb-1">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-navy-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="landing-fullname"
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Dr. Asha Patel"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-md bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="landing-signup-email" className="block text-xs font-semibold text-navy-800 mb-1">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-navy-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="landing-signup-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="asha.patel@hospital.org"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-md bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="landing-signup-password" className="block text-xs font-semibold text-navy-800 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-navy-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="landing-signup-password"
                      type="password"
                      required
                      minLength={12}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="12+ chars, upper, lower, digit, symbol"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-md bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-navy-600">
                    Use 12+ characters with uppercase, lowercase, number, and symbol.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-md bg-teal-700 text-white text-sm font-semibold hover:bg-teal-600 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Creating Account…' : 'Create Account'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignIn} className="space-y-4 text-sm">
                <div>
                  <label htmlFor="landing-signin-email" className="block text-xs font-semibold text-navy-800 mb-1">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-navy-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="landing-signin-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ops@hospital.org"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-md bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="landing-signin-password" className="text-xs font-semibold text-navy-800">
                      Password
                    </label>
                    <Link to="/forgot-password" className="text-xs font-medium text-teal-700 hover:underline">
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-navy-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="landing-signin-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-md bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-md bg-teal-700 text-white text-sm font-semibold hover:bg-teal-600 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Signing In…' : 'Sign In'}
                </button>
              </form>
            )}
          </section>
        </div>

        {/* Bottom 3 Pillars with ScrollReveal + SpotlightCard */}
        <ScrollReveal className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <SpotlightCard className="p-5">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="h-8 w-8 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center">
                <TrendingDown className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-navy-950">Stockout Prediction</h2>
            </div>
            <p className="text-xs text-navy-600">
              Day-by-day FEFO simulation detects depletion dates before clinical impact.
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-5">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="h-8 w-8 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center">
                <ArrowLeftRight className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-navy-950">Smart Redistribution</h2>
            </div>
            <p className="text-xs text-navy-600">
              Matches surplus facilities while protecting donor safety reserves and shelf life.
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-5">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="h-8 w-8 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-navy-950">Audited Governance</h2>
            </div>
            <p className="text-xs text-navy-600">
              Role-gated approvals with atomic lot reservations and full audit trails.
            </p>
          </SpotlightCard>
        </ScrollReveal>
      </main>
    </div>
  );
}
