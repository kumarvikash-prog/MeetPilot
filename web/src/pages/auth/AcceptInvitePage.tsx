import { useEffect, useState, useRef, type FormEvent } from 'react';
import { useParams, useSearchParams, useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiClientError } from '../../api/client';
import { Users, Check, AlertCircle, Loader2, AlertTriangle } from 'lucide-react';
import { AuthShell } from '../../components/auth/AuthShell';
import {
  AuthErrorAlert,
  AuthField,
} from '../../components/auth/AuthFormPrimitives';
import { SerifEm } from '../../features/landing/components/SerifEm';
import { ArrowRight } from '../../features/landing/icons';

export default function AcceptInvitePage() {
  const { token: routeToken } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const token = routeToken || searchParams.get('token') || '';

  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isLoading: authLoading, refreshProfile } = useAuth();

  const [isAccepting, setIsAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successTeam, setSuccessTeam] = useState<{ id: string; name: string } | null>(null);

  // Replacement dialog state (for 409 ALREADY_IN_TEAM with canReplace: true)
  const [canReplace, setCanReplace] = useState(false);
  const [currentTeamName, setCurrentTeamName] = useState<string>('');
  const [confirmReplaceName, setConfirmReplaceName] = useState('');
  const [isReplacing, setIsReplacing] = useState(false);
  const [replaceError, setReplaceError] = useState<string | null>(null);

  const hasAttemptedRef = useRef(false);

  useEffect(() => {
    if (authLoading) return;

    if (!token) {
      setError('No invitation token was provided in the link. Please check the URL.');
      return;
    }

    if (isAuthenticated && !hasAttemptedRef.current) {
      hasAttemptedRef.current = true;
      setIsAccepting(true);
      setError(null);

      apiClient
        .post<{ team?: { id: string; name: string }; workspace?: { id: string; name: string } }>(
          '/api/v1/invitations/accept',
          { token },
        )
        .then(async (data) => {
          const joinedTeam = data.team || data.workspace;
          setSuccessTeam(joinedTeam || { id: '', name: 'the team' });
          await refreshProfile();
          setTimeout(() => {
            navigate('/overview', { replace: true });
          }, 1500);
        })
        .catch((err: unknown) => {
          if (err instanceof ApiClientError) {
            if (err.code === 'ALREADY_IN_TEAM') {
              if (err.canReplace) {
                setCanReplace(true);
                setCurrentTeamName(err.teamName || '');
                return;
              }
              setError(
                `You are already a member of "${err.teamName || 'another team'}". To join another team, you must first leave or delete your current team.`,
              );
              return;
            }
            setError(err.message);
          } else {
            setError('Failed to accept invitation. Please try again or request a new link.');
          }
        })
        .finally(() => {
          setIsAccepting(false);
        });
    }
  }, [isAuthenticated, authLoading, token, navigate, refreshProfile]);

  const handleExecuteReplace = async (e: FormEvent) => {
    e.preventDefault();
    if (confirmReplaceName.trim() !== currentTeamName) {
      setReplaceError('Confirmation name does not match');
      return;
    }

    setIsReplacing(true);
    setReplaceError(null);

    try {
      const data = await apiClient.post<{
        team?: { id: string; name: string };
        workspace?: { id: string; name: string };
      }>('/api/v1/invitations/accept', {
        token,
        replaceEmptyTeam: true,
        confirmName: confirmReplaceName.trim(),
      });
      const joinedTeam = data.team || data.workspace;
      setSuccessTeam(joinedTeam || { id: '', name: 'the team' });
      setCanReplace(false);
      await refreshProfile();
      setTimeout(() => {
        navigate('/overview', { replace: true });
      }, 1500);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setReplaceError(err.message);
      } else {
        setReplaceError('Failed to replace team and accept invitation');
      }
    } finally {
      setIsReplacing(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-ground flex items-center justify-center p-4">
        <Loader2 className="w-6 h-6 animate-spin text-violet" />
      </div>
    );
  }

  // Case 1: Missing token
  if (!token) {
    return (
      <AuthShell hideShowcase>
        <div className="rounded-[28px] border border-line bg-white p-8 shadow-tile text-center space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-medium tracking-[-0.03em] text-ink">
              Invalid invitation link
            </h1>
            <p className="text-[14px] leading-[1.6] text-ink-2">
              No invitation token was detected in this link. Ask your team owner for a fresh invite.
            </p>
          </div>
          <Link
            to="/login"
            className="mp-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-violet px-6 py-3 text-[15px] font-semibold text-white no-underline"
          >
            <span>Go to Sign in</span>
            <ArrowRight size={18} className="mp-arrow" />
          </Link>
        </div>
      </AuthShell>
    );
  }

  // Case 2: Unauthenticated user — prompt login or registration, preserving location & token in state
  if (!isAuthenticated) {
    return (
      <AuthShell variant="invite">
        <div className="rounded-[28px] border border-line bg-white p-7 sm:p-10 shadow-tile space-y-6">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-soft text-violet-ink">
            <Users className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="space-y-3">
            <h1 className="text-[clamp(28px,3.4vw,38px)] font-medium leading-[1.08] tracking-[-0.035em] text-ink">
              You&rsquo;ve been invited to <SerifEm className="text-violet">join a team.</SerifEm>
            </h1>
            <p className="text-[15px] leading-[1.6] text-ink-2">
              Sign in with your existing account or create a new one with the invited email to accept
              this invitation.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <Link
              to="/login"
              state={{ from: location }}
              className="mp-btn flex w-full min-h-[54px] items-center justify-between gap-3 rounded-full bg-violet pl-5 pr-1.5 py-1.5 text-[15px] font-semibold text-white no-underline active:scale-[0.985]"
            >
              <span className="w-[42px] shrink-0" aria-hidden="true" />
              <span>Sign in to accept</span>
              <span
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-white text-ink"
                aria-hidden="true"
              >
                <ArrowRight size={18} className="mp-arrow" />
              </span>
            </Link>

            <Link
              to="/register"
              state={{ from: location }}
              className="mp-btn flex w-full min-h-[50px] items-center justify-center rounded-full border-[1.5px] border-ink px-6 py-3 text-[15px] font-semibold text-ink no-underline hover:bg-surface-2"
            >
              Create an account
            </Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  // Case 3: Empty-team replacement prompt
  if (canReplace) {
    return (
      <AuthShell hideShowcase>
        <div className="rounded-[28px] border border-line bg-white p-7 sm:p-9 shadow-tile space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-peach text-peach-ink">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-medium tracking-[-0.03em] text-ink">
                Replace empty team?
              </h1>
              <p className="text-[14px] leading-[1.6] text-ink-2">
                You currently belong to an empty team{' '}
                <strong className="font-semibold text-ink">{currentTeamName}</strong>. Joining this
                team will remove your empty team first.
              </p>
            </div>
          </div>

          <AuthErrorAlert message={replaceError} />

          <form onSubmit={handleExecuteReplace} className="space-y-5">
            <AuthField
              id="confirmTeamName"
              type="text"
              label={`Type "${currentTeamName}" to confirm`}
              required
              value={confirmReplaceName}
              onChange={(e) => setConfirmReplaceName(e.target.value)}
              placeholder={currentTeamName}
              disabled={isReplacing}
            />

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line-2 pt-4">
              <button
                type="button"
                onClick={() => navigate('/overview')}
                disabled={isReplacing}
                className="rounded-full px-4 py-2.5 text-[14px] font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50"
              >
                Keep my team
              </button>
              <button
                type="submit"
                disabled={isReplacing || confirmReplaceName.trim() !== currentTeamName}
                className="mp-btn inline-flex min-h-[44px] items-center gap-2 rounded-full bg-violet px-5 py-2.5 text-[14px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 disabled:transform-none"
              >
                {isReplacing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>Delete &amp; join new team</span>
              </button>
            </div>
          </form>
        </div>
      </AuthShell>
    );
  }

  // Case 4: Authenticated user processing acceptance
  return (
    <AuthShell hideShowcase>
      <div className="rounded-[28px] border border-line bg-white p-8 shadow-tile text-center">
        {isAccepting && (
          <div className="space-y-3 py-4">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-violet" aria-hidden="true" />
            <h1 className="text-xl font-medium tracking-[-0.03em] text-ink">Joining team...</h1>
            <p className="text-[14px] text-ink-2">Verifying your single-use invitation token.</p>
          </div>
        )}

        {successTeam && (
          <div className="space-y-3 py-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-lime-soft text-lime-ink">
              <Check className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-medium tracking-[-0.03em] text-ink">
              Joined {successTeam.name}
            </h1>
            <p className="text-[14px] text-ink-2">Redirecting to overview...</p>
          </div>
        )}

        {error && (
          <div className="space-y-5 py-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-medium tracking-[-0.03em] text-ink">Invitation failed</h1>
              <p className="text-[14px] font-medium text-rose-700">{error}</p>
            </div>
            <Link
              to="/overview"
              className="mp-btn inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-violet px-6 py-2.5 text-[14px] font-semibold text-white no-underline"
            >
              <span>Go to Overview</span>
              <ArrowRight size={18} className="mp-arrow" />
            </Link>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
