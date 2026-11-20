import { useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams, useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { apiClient, ApiClientError } from '../../api/client';
import { Building2, Check, AlertCircle, Loader2, ArrowRight } from 'lucide-react';

export default function AcceptInvitePage() {
  const { token: routeToken } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const token = routeToken || searchParams.get('token') || '';

  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { refreshWorkspaces, selectWorkspace } = useWorkspace();

  const [isAccepting, setIsAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successWorkspace, setSuccessWorkspace] = useState<{ id: string; name: string } | null>(null);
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
        .post<{ workspace: { id: string; name: string; role: string } }>('/api/v1/invitations/accept', {
          token,
        })
        .then(async (data) => {
          setSuccessWorkspace(data.workspace);
          await refreshWorkspaces();
          selectWorkspace(data.workspace.id);
          // Cleanly replace URL to meetings, clearing the raw token from browser history
          setTimeout(() => {
            navigate('/meetings', { replace: true });
          }, 1500);
        })
        .catch((err: unknown) => {
          if (err instanceof ApiClientError) {
            setError(err.message);
          } else {
            setError('Failed to accept invitation. Please try again or request a new link.');
          }
        })
        .finally(() => {
          setIsAccepting(false);
        });
    }
  }, [isAuthenticated, authLoading, token, navigate, refreshWorkspaces, selectWorkspace]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
      </div>
    );
  }

  // Case 1: Missing token
  if (!token) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-8 px-6 shadow-sm border border-slate-200 rounded-lg text-center space-y-4">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Invalid Invitation Link</h3>
              <p className="mt-1 text-xs text-slate-500">
                No invitation token was detected in this link. Please request a new invite link from your workspace owner.
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-indigo-600 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
            >
              <span>Go to Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Unauthenticated user — prompt login or registration, preserving location & token in state
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <div className="flex justify-center items-center gap-2">
            <div className="w-8 h-8 rounded bg-indigo-600 flex items-center justify-center text-white font-bold text-sm tracking-tight">
              MP
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">MeetPilot</span>
          </div>
          <h2 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">
            Workspace Invitation
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            You&apos;ve been invited to join a MeetPilot workspace.
          </p>
        </div>

        <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-6 px-6 shadow-sm border border-slate-200 rounded-lg text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Building2 className="w-6 h-6" />
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Please sign in to your existing account or create a new account to accept this invitation.
            </p>

            <div className="space-y-2 pt-2">
              <Link
                to="/login"
                state={{ from: location }}
                className="w-full flex items-center justify-center gap-2 rounded-md bg-indigo-600 py-2.5 px-4 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
              >
                <span>Sign in to accept</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/register"
                state={{ from: location }}
                className="w-full flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white py-2.5 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
              >
                <span>Create an account</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Case 3: Authenticated user processing acceptance
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-200 rounded-lg text-center">
          {isAccepting && (
            <div className="space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mx-auto" />
              <h3 className="text-sm font-semibold text-slate-900">Joining workspace...</h3>
              <p className="text-xs text-slate-500">Verifying single-use invitation token.</p>
            </div>
          )}

          {successWorkspace && (
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <Check className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                Joined {successWorkspace.name}!
              </h3>
              <p className="text-xs text-slate-500">Redirecting to workspace meetings...</p>
            </div>
          )}

          {error && (
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Invitation Failed</h3>
                <p className="mt-1 text-xs text-rose-600 font-medium">{error}</p>
              </div>
              <Link
                to="/meetings"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-indigo-600 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
              >
                <span>Go to Workspace</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
