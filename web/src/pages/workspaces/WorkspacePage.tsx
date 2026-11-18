import { useAuth } from '../../context/AuthContext';
import { Building2, Users, UserPlus } from 'lucide-react';

export default function WorkspacePage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Workspace Settings</h1>
        <p className="text-xs text-slate-500 mt-1">
          Manage workspace members, invite links, and general settings.
        </p>
      </div>

      {/* Workspace Details Card */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-indigo-50 text-indigo-600">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Workspace Profile</h2>
              <p className="text-[11px] text-slate-500">Your primary team workspace</p>
            </div>
          </div>
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-100 text-emerald-800">
            Active
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-500">Workspace Name</span>
              <span className="block text-sm font-medium text-slate-900 mt-0.5">Primary Workspace</span>
            </div>
            <div>
              <span className="block text-xs font-medium text-slate-500">Your Role</span>
              <span className="block text-sm font-medium text-slate-900 mt-0.5">Owner</span>
            </div>
          </div>
        </div>
      </div>

      {/* Member Directory Card */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-indigo-50 text-indigo-600">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Members</h2>
              <p className="text-[11px] text-slate-500">Colleagues collaborating in this workspace</p>
            </div>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <UserPlus className="w-3.5 h-3.5 text-slate-500" />
            <span>Invite Member</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          <div className="px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-semibold text-xs">
                {user?.displayName ? user.displayName.slice(0, 2).toUpperCase() : 'ME'}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-900">
                    {user?.displayName || 'User'}
                  </span>
                  <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-medium">
                    You
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">{user?.email}</span>
              </div>
            </div>
            <span className="text-xs font-medium text-slate-600">Owner</span>
          </div>
        </div>
      </div>
    </div>
  );
}
