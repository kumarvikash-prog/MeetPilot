import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Check } from 'lucide-react';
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

export default function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { register } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const rawFrom = (location.state as { from?: { pathname: string } })?.from?.pathname;
  const isInviteMode = searchParams.get('mode') === 'invite' || Boolean(rawFrom?.startsWith('/invite'));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = displayName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Please enter your display name');
      return;
    }
    if (!trimmedEmail) {
      setError('Please enter your email address');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }

    setIsSubmitting(true);
    try {
      await register({ displayName: trimmedName, email: trimmedEmail, password });
      const target = rawFrom || (isInviteMode ? '/overview?mode=invite' : '/overview');
      navigate(target, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409 || err.code === 'EMAIL_ALREADY_EXISTS') {
          setError('An account with this email address already exists. Please sign in instead.');
        } else if (err.code === 'VALIDATION_ERROR') {
          setError(err.message || 'Please check your inputs and try again.');
        } else {
          setError(err.message || 'Registration failed');
        }
      } else {
        setError('Network error. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const passwordLongEnough = password.length >= 8;

  return (
    <AuthShell
      variant={isInviteMode ? 'invite' : 'register'}
      topAction={
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden sm:inline text-ink-2">Already have an account?</span>
          <Link
            to={`/login${location.search}`}
            state={location.state}
            className="mp-btn inline-flex min-h-[42px] items-center rounded-full border border-pill-line bg-white px-4 py-2 text-[14px] font-semibold text-ink no-underline hover:border-ink"
          >
            Sign in
          </Link>
        </div>
      }
    >
      <div className="rounded-[28px] border border-line bg-white p-7 sm:p-10 shadow-tile">
        <div className="space-y-3">
          <h1 className="text-[clamp(28px,3.4vw,38px)] font-medium leading-[1.08] tracking-[-0.035em] text-ink">
            {isInviteMode ? (
              <>
                Create your account to <SerifEm className="text-violet">join the team.</SerifEm>
              </>
            ) : (
              <>
                Create your account. Start{' '}
                <SerifEm className="text-violet">checking every line.</SerifEm>
              </>
            )}
          </h1>

          <p className="text-[15px] leading-[1.6] text-ink-2">
            {isInviteMode
              ? 'Use the invited email address so your team link connects automatically.'
              : 'Set up your personal account first — then create your team workspace or paste an invite.'}
          </p>
        </div>

        <div className="mt-7">
          <AuthErrorAlert message={error} />

          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <AuthField
              id="displayName"
              name="displayName"
              type="text"
              label="Full name"
              autoComplete="name"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={isSubmitting}
              placeholder="Vikash Kumar"
            />

            <AuthField
              id="email"
              name="email"
              type="email"
              label="Work or personal email"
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
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
              placeholder="At least 8 characters"
              hint={
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    passwordLongEnough ? 'text-lime-ink' : 'text-muted'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${
                      passwordLongEnough ? 'bg-lime text-lime-ink' : 'bg-ground text-subtle'
                    }`}
                  >
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                  <span>
                    {passwordLongEnough
                      ? 'Ready · 8+ characters'
                      : 'Must be at least 8 characters long'}
                  </span>
                </span>
              }
            />

            <div className="pt-2">
              <AuthSubmitButton
                isSubmitting={isSubmitting}
                label="Create account"
                loadingLabel="Creating account..."
              />
            </div>
          </form>

          <div className="mt-7 border-t border-line-2 pt-5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-2">
            <span>
              Already have an account?{' '}
              <Link
                to={`/login${location.search}`}
                state={location.state}
                className="font-semibold text-violet hover:text-violet-ink underline decoration-violet/30 underline-offset-4"
              >
                Sign in
              </Link>
            </span>

            {!isInviteMode && (
              <Link
                to="/register?mode=invite"
                className="font-medium text-muted hover:text-ink underline decoration-line underline-offset-4"
              >
                I have an invite link
              </Link>
            )}
          </div>
        </div>
      </div>
    </AuthShell>
  );
}
