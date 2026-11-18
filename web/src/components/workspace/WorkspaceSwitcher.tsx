import { useState, useRef, useEffect } from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Building2, ChevronDown, Check, Plus, Loader2 } from 'lucide-react';
import CreateWorkspaceModal from './CreateWorkspaceModal';

export default function WorkspaceSwitcher() {
  const { workspaces, currentWorkspace, selectWorkspace, isLoading } = useWorkspace();
  const [isOpen, setIsOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200/80 border border-slate-200/80 text-xs font-medium text-slate-700 transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-500"
          aria-label="Switch workspace"
        >
          <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="truncate max-w-[130px]">
            {isLoading ? (
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Loading...</span>
              </span>
            ) : currentWorkspace ? (
              currentWorkspace.name
            ) : (
              'No Workspace'
            )}
          </span>
          <ChevronDown className="w-3 h-3 text-slate-400 shrink-0 ml-0.5" />
        </button>

        {isOpen && (
          <div className="absolute left-0 mt-1 w-64 rounded-lg bg-white border border-slate-200 shadow-md py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
            <div className="px-3 py-1.5 border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Workspaces
            </div>

            <div className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-50">
              {workspaces.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-slate-500">
                  No workspaces found.
                </div>
              ) : (
                workspaces.map((ws) => {
                  const isSelected = currentWorkspace?.id === ws.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        selectWorkspace(ws.id);
                        setIsOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-indigo-50/70 text-indigo-900 font-medium'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate pr-2">
                        <Building2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-indigo-600' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{ws.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                            ws.role === 'owner'
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {ws.role === 'owner' ? 'Owner' : 'Member'}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="p-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsModalOpen(true);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-slate-500" />
                <span>Create Workspace</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <CreateWorkspaceModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
}
