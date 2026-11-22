import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiClientError } from '../../api/client';
import { Users, Link as LinkIcon, Loader2, AlertCircle, ArrowRight, LogOut } from 'lucide-react';

export default function OnboardingPage() {
  const { user, refreshProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'create' | 'join'>('create');
  const [teamName, setTeamName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateTeam = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = teamName.trim();
    if (!trimmed) {
      setError('Team name cannot be empty');
      return;
    }
    if (trimmed.length > 100) {
      setError('Team name cannot exceed 100 characters');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await apiClient.post<{ team: { id: string; name: string; role: string } }>('/api/v1/team', {
        name: trimmed,
      });
      await refreshProfile();
      navigate('/meetings', { replace: true });
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Failed to create team. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinTeam = (e: FormEvent) => {
    e.preventDefault();
    const raw = inviteInput.trim();
    if (!raw) {
      setError('Please paste a valid invite link or token');
      return;
    }

    // Extract token if user pasted a full URL
    let token = raw;
    if (raw.includes('/invite/')) {
      token = raw.split('/invite/')[1]?.split('?')[0] || raw;
    } else if (raw.includes('token=')) {
      const match = raw.match(/token=([a-zA-Z0-9_-]+)/);
      if (match) token = match[1];
    }

    if (!token) {
      setError('Could not extract token from invite link');
      return;
    }

    navigate(`/invite/${encodeURIComponent(token)}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between py-8 px-4 sm:px-6 lg:px-8 font-sans text-slate-900 antialiased">
      {/* Top Header */}
      <div className="flex items-center justify-between max-w-2xl mx-auto w-full">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-indigo-600 flex items-center justify-center text-white font-bold text-xs tracking-tight shadow-sm">
            MP
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900">MeetPilot</span>
        </div>
        <button
          onClick={() => logout()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors py-1 px-2 rounded hover:bg-slate-200/50"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Main Container */}
      <div className="max-w-md mx-auto w-full my-auto">
        <div className="text-center mb-6">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Welcome, {user?.displayName || 'there'}!
          </h1>
          <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
            MeetPilot requires a team to organize meetings, decisions, and action items.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
          {/* Tab Selection */}
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/50 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setActiveTab('create');
                setError(null);
              }}
              className={`py-3 px-4 flex items-center justify-center gap-2 transition-colors border-b-2 ${
                activeTab === 'create'
                  ? 'border-indigo-600 text-indigo-700 bg-white font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100/50'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Create your team</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('join');
                setError(null);
              }}
              className={`py-3 px-4 flex items-center justify-center gap-2 transition-colors border-b-2 ${
                activeTab === 'join'
                  ? 'border-indigo-600 text-indigo-700 bg-white font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100/50'
              }`}
            >
              <LinkIcon className="w-4 h-4" />
              <span>I have an invite link</span>
            </button>
          </div>

          <div className="p-6">
            {error && (
              <div className="mb-4 rounded-md bg-rose-50 border border-rose-200 p-3 flex items-start gap-2.5 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {activeTab === 'create' ? (
              <form onSubmit={handleCreateTeam} className="space-y-4">
                <div>
                  <label htmlFor="teamName" className="block text-xs font-semibold text-slate-700 mb-1">
                    Team Name
                  </label>
                  <input
                    id="teamName"
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Product Engineering, Acme Core"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs shadow-sm placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    disabled={isSubmitting}
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    You will become the Owner of this team. You can invite teammates after creation.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !teamName.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating Team...</span>
                    </>
                  ) : (
                    <>
                      <span>Create Team & Continue</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoinTeam} className="space-y-4">
                <div>
                  <label htmlFor="inviteInput" className="block text-xs font-semibold text-slate-700 mb-1">
                    Invitation Link or Token
                  </label>
                  <input
                    id="inviteInput"
                    type="text"
                    required
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="https://.../invite/... or token"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs shadow-sm placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Paste the 48-hour single-use bearer link provided by your team owner.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={!inviteInput.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  <span>Accept Invitation</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center text-[11px] text-slate-400 py-2">
        MeetPilot — One team per person architecture
      </div>
    </div>
  );
}
