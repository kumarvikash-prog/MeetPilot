import { Routes, Route, Navigate, useLocation, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import AcceptInvitePage from './pages/auth/AcceptInvitePage';
import OnboardingPage from './pages/onboarding/OnboardingPage';
import MeetingsPage from './pages/meetings/MeetingsPage';
import TasksPage from './pages/tasks/TasksPage';
import AskPage from './pages/ask/AskPage';
import TeamPage from './pages/team/TeamPage';
import { Loader2 } from 'lucide-react';

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-7 h-7 rounded bg-indigo-600 flex items-center justify-center text-white font-bold text-xs tracking-tight shadow-sm">
          MP
        </div>
        <span className="text-base font-bold tracking-tight text-slate-900">MeetPilot</span>
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
        <span>Restoring session...</span>
      </div>
    </div>
  );
}

function ProtectedRoute() {
  const { isAuthenticated, isLoading, hasTeam } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // State 1: Authenticated but belongs to no team -> render Onboarding
  if (!hasTeam) {
    return <OnboardingPage />;
  }

  // State 2: Authenticated with team -> render child routes in AppLayout
  return <Outlet />;
}

function PublicRoute() {
  const { isAuthenticated, isLoading, hasTeam } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (isAuthenticated) {
    if (!hasTeam) {
      return <Navigate to="/onboarding" replace />;
    }
    return <Navigate to="/meetings" replace />;
  }

  return <Outlet />;
}

function OnboardingRoute() {
  const { isAuthenticated, isLoading, hasTeam } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (hasTeam) {
    return <Navigate to="/meetings" replace />;
  }

  return <OnboardingPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public Auth Routes */}
        <Route element={<PublicRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        {/* Invitation Acceptance Routes (accessible unauthenticated & authenticated) */}
        <Route path="/invite/:token" element={<AcceptInvitePage />} />
        <Route path="/invitations/accept" element={<AcceptInvitePage />} />

        {/* Onboarding Route for teamless users */}
        <Route path="/onboarding" element={<OnboardingRoute />} />

        {/* Authenticated Team Routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/meetings" element={<MeetingsPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/ask" element={<AskPage />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/workspace" element={<Navigate to="/team" replace />} />
            <Route path="/" element={<Navigate to="/meetings" replace />} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
