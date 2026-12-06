import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ApiClientError } from '../../api/client';
import { AuthShell } from '../../components/auth/AuthShell';
import {
  AuthErrorAlert,
  AuthField,
  AuthPasswordField,
  AuthSubmitButton,
} from '../../components/auth/AuthFormPrimitives';
import { SerifEm } from '../../features/landing/components/SerifEm';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = (location.state as { from?: { pathname: string } })?.from?.pathname || '/overview';
  const isInviteFlow = from.startsWith('/invite');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address');
      return;
    }
    if (!password) {
      setError('Please enter your password');
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email: trimmedEmail, password });
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 401 || err.code === 'UNAUTHENTICATED') {
          setError('Invalid email or password');
        } else {
          setError(err.message || 'Authentication failed');
        }
      } else {
        setError('Network error. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      variant="signin"
      topAction={
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden sm:inline text-ink-2">New to MeetPilot?</span>
          <Link
            to={`/register${location.search}`}
            state={location.state}
            className="mp-btn inline-flex min-h-[42px] items-center rounded-full border border-pill-line bg-white px-4 py-2 text-[14px] font-semibold text-ink no-underline hover:border-ink"
          >
            Create your team
          </Link>
        </div>
      }
    >
      <div className="rounded-[28px] border border-line bg-white p-7 sm:p-10 shadow-tile">
        <div className="space-y-3">
          <h1 className="text-[clamp(28px,3.4vw,38px)] font-medium leading-[1.08] tracking-[-0.035em] text-ink">
            Sign in to what <SerifEm className="text-violet">gets done.</SerifEm>
          </h1>

          <p className="text-[15px] leading-[1.6] text-ink-2">
            {isInviteFlow
              ? 'Sign in with your invited email address to accept your team invitation.'
              : 'Pick up where your team left off — summaries, tasks, and cited answers.'}
          </p>
        </div>

        <div className="mt-7">
          <AuthErrorAlert message={error} />

          <form className="space-y-5" onSubmit={handleSubmit} noValidate>
            <AuthField
              id="email"
              name="email"
              type="email"
              label="Email address"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSubmitting}
              placeholder="name@company.com"
            />

            <AuthPasswordField
              id="password"
              name="password"
              label="Password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
              placeholder="Enter your password"
            />

            <div className="pt-1">
              <AuthSubmitButton
                isSubmitting={isSubmitting}
                label="Sign in"
                loadingLabel="Signing in..."
              />
            </div>
          </form>

          <div className="mt-7 border-t border-line-2 pt-5 text-center text-[13px] text-ink-2">
            Don&rsquo;t have an account?{' '}
            <Link
              to={`/register${location.search}`}
              state={location.state}
              className="font-semibold text-violet hover:text-violet-ink underline decoration-violet/30 underline-offset-4"
            >
              Create your team
            </Link>
          </div>
        </div>
      </div>
    </AuthShell>
  );
}
