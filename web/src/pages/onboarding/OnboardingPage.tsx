import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Users, Link as LinkIcon, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiClientError } from '../../api/client';
import {
  AuthErrorAlert,
  AuthField,
  AuthSubmitButton,
} from '../../components/auth/AuthFormPrimitives';
import { Logo } from '../../features/landing/components/Logo';
import { SerifEm } from '../../features/landing/components/SerifEm';
import { StatusChip } from '../../features/landing/components/StatusChip';
import { CitationPill } from '../../features/landing/components/CitationPill';
import '../../styles/landing.css';

function getUserInitials(displayName?: string, email?: string): string {
  const source = (displayName || email || 'MP').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function OnboardingPage() {
  const { user, refreshProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<'create' | 'join'>(
    searchParams.get('mode') === 'invite' ? 'join' : 'create',
  );
  const [teamName, setTeamName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await logout();
      navigate('/', { replace: true });
    } finally {
      setIsSigningOut(false);
    }
  };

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
      navigate('/overview', { replace: true });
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

  const displayName = user?.displayName?.trim() || 'there';
  const initials = getUserInitials(user?.displayName, user?.email);
  const previewTeamName = teamName.trim() || 'Product Engineering';

  return (
    <div className="mp-root mp-hero-glow min-h-screen bg-ground font-sans text-ink antialiased flex flex-col">
      {/* Top Bar */}
      <header className="w-full px-5 sm:px-6 pt-5 pb-2">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4">
          <div className="py-1 inline-flex items-center">
            <Logo size={30} />
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1.5 pr-3.5 text-xs font-medium text-ink-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-violet-soft text-[10px] font-bold text-violet-ink">
                {initials}
              </span>
              <span className="max-w-[180px] truncate">{user?.email || displayName}</span>
            </div>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={isSigningOut}
              className="mp-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-pill-line bg-white px-4 py-1.5 text-[13px] font-semibold text-ink-2 hover:border-ink hover:text-ink disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[1120px] flex-1 flex-col justify-center px-5 sm:px-6 py-6 sm:py-10">
        {/* Centered Editorial Intro */}
        <div className="mx-auto max-w-2xl text-center space-y-2.5 mb-7 sm:mb-9">
          <h1 className="text-[clamp(28px,3.8vw,44px)] font-medium leading-[1.06] tracking-[-0.04em] text-ink">
            Welcome, {displayName}. Set up{' '}
            <SerifEm className="text-violet">your team.</SerifEm>
          </h1>
          <p className="mx-auto max-w-[46ch] text-[15px] leading-[1.6] text-ink-2">
            MeetPilot organizes your meetings, decisions, tasks, and cited answers inside one
            private team workspace.
          </p>
        </div>

        {/* Dual-Panel Workspace Setup Shell (Cool Mesh Showcase + White Form Surface) */}
        <div className="mx-auto w-full max-w-[1040px] rounded-[36px] border border-line bg-white p-3.5 shadow-panel grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Left Visual Mesh Panel (Distinct from Auth's Dark Night Right Panel) */}
          <aside
            aria-label="Workspace setup preview"
            className="hidden lg:flex lg:col-span-6 mp-mesh-cool rounded-[26px] p-5 xl:p-6 flex-col justify-between gap-4 overflow-hidden"
          >
            <div className="overflow-hidden rounded-[20px] bg-[#ECE9FA]">
              <img
                src="/onboarding-team.jpg"
                alt="Teammates launching a shared workspace together"
                className="h-56 xl:h-64 w-full object-cover object-center"
              />
            </div>

            {/* Live Reactive Frosted Workspace Preview */}
            <div className="mp-glass rounded-[22px] p-4 xl:p-5 shadow-[0_20px_40px_-28px_rgb(58_34_166/0.35)]">
              {activeTab === 'create' ? (
                <div key="preview-create" className="mp-panel-enter space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-violet text-xs font-bold text-white"
                      >
                        {previewTeamName.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="truncate text-[15px] font-semibold tracking-[-0.02em] text-ink">
                        {previewTeamName}
                      </span>
                    </div>
                    <StatusChip status="ready">Owner</StatusChip>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-[14px] bg-white px-3.5 py-2.5 text-xs text-ink-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-peach text-[10px] font-bold text-peach-ink">
                        {initials}
                      </span>
                      <span className="truncate font-medium text-ink">
                        {displayName === 'there' ? 'Workspace owner' : displayName}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-muted">
                      Invite links ready next
                    </span>
                  </div>
                </div>
              ) : (
                <div key="preview-join" className="mp-panel-enter space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-violet-soft text-violet-ink"
                      >
                        <LinkIcon className="h-4 w-4" />
                      </span>
                      <span className="truncate text-[15px] font-semibold tracking-[-0.02em] text-ink">
                        Single-use team invitation
                      </span>
                    </div>
                    <StatusChip status="approved">Member</StatusChip>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-white px-3.5 py-2.5 text-xs text-ink-2">
                    <span>Expires in 48 hours · Instant access</span>
                    <CitationPill tone="violet">1 team / user</CitationPill>
                  </div>
                </div>
              )}
            </div>
          </aside>

          {/* Right Action Form Surface */}
          <section className="lg:col-span-6 flex flex-col justify-center p-4 sm:p-6 xl:p-8">
            {/* Rounded Pill Segmented Switcher */}
            <div
              role="tablist"
              aria-label="Onboarding options"
              className="grid grid-cols-2 gap-1 rounded-full border border-line bg-ground p-1"
            >
              <button
                id="tab-create-team"
                type="button"
                role="tab"
                aria-selected={activeTab === 'create'}
                aria-controls="panel-create-team"
                onClick={() => {
                  setActiveTab('create');
                  setError(null);
                }}
                className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full px-3 py-2 text-[13px] transition-all duration-150 ${
                  activeTab === 'create'
                    ? 'bg-ink font-semibold text-white shadow-sm'
                    : 'font-medium text-ink-2 hover:text-ink'
                }`}
              >
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Create your team</span>
              </button>

              <button
                id="tab-join-team"
                type="button"
                role="tab"
                aria-selected={activeTab === 'join'}
                aria-controls="panel-join-team"
                onClick={() => {
                  setActiveTab('join');
                  setError(null);
                }}
                className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full px-3 py-2 text-[13px] transition-all duration-150 ${
                  activeTab === 'join'
                    ? 'bg-ink font-semibold text-white shadow-sm'
                    : 'font-medium text-ink-2 hover:text-ink'
                }`}
              >
                <LinkIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">I have an invite link</span>
              </button>
            </div>

            <div className="mt-7">
              <AuthErrorAlert message={error} />

              {activeTab === 'create' ? (
                <form
                  id="panel-create-team"
                  role="tabpanel"
                  aria-labelledby="tab-create-team"
                  key="form-create"
                  onSubmit={handleCreateTeam}
                  className="mp-panel-enter space-y-5"
                  noValidate
                >
                  <div className="space-y-2">
                    <h2 className="text-[24px] sm:text-[26px] font-medium leading-[1.12] tracking-[-0.03em] text-ink">
                      Name your <SerifEm className="text-violet">workspace.</SerifEm>
                    </h2>
                    <p className="text-[14px] leading-[1.6] text-ink-2">
                      You will start as the Owner and can invite teammates once it is created.
                    </p>
                  </div>

                  <AuthField
                    id="teamName"
                    type="text"
                    label="Team name"
                    required
                    maxLength={100}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Product Engineering, Acme Core"
                    disabled={isSubmitting}
                    hint={
                      <span className="text-xs text-muted">
                        Choose a name your teammates will recognize.
                      </span>
                    }
                  />

                  <div className="pt-1">
                    <AuthSubmitButton
                      isSubmitting={isSubmitting}
                      disabled={!teamName.trim()}
                      label="Create team & continue"
                      loadingLabel="Creating team..."
                    />
                  </div>
                </form>
              ) : (
                <form
                  id="panel-join-team"
                  role="tabpanel"
                  aria-labelledby="tab-join-team"
                  key="form-join"
                  onSubmit={handleJoinTeam}
                  className="mp-panel-enter space-y-5"
                  noValidate
                >
                  <div className="space-y-2">
                    <h2 className="text-[24px] sm:text-[26px] font-medium leading-[1.12] tracking-[-0.03em] text-ink">
                      Paste your <SerifEm className="text-violet">invite link.</SerifEm>
                    </h2>
                    <p className="text-[14px] leading-[1.6] text-ink-2">
                      Enter the 48-hour single-use invitation link or token shared by your team
                      owner.
                    </p>
                  </div>

                  <AuthField
                    id="inviteInput"
                    type="text"
                    label="Invitation link or token"
                    required
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="https://.../invite/... or token"
                    hint={
                      <span className="text-xs text-muted">
                        You can paste either the full link or just the token string.
                      </span>
                    }
                  />

                  <div className="pt-1">
                    <AuthSubmitButton
                      isSubmitting={false}
                      disabled={!inviteInput.trim()}
                      label="Accept invitation"
                      loadingLabel="Opening invitation..."
                    />
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center text-xs text-muted">
        MeetPilot · One team per person workspace
      </footer>
    </div>
  );
}
