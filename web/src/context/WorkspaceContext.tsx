import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { Workspace, WorkspaceContextType } from '../types/workspace';
import { apiClient } from '../api/client';
import { useAuth } from './AuthContext';

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

export const WorkspaceProvider = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentWorkspace, setCurrentWorkspace] = useState<Workspace | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWorkspaces = useCallback(async () => {
    if (!isAuthenticated) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const data = await apiClient.get<{ workspaces: Workspace[] }>('/api/v1/workspaces');
      setWorkspaces(data.workspaces);

      // Auto-select workspace: prefer saved workspace ID, fallback to first
      setCurrentWorkspace((prev) => {
        const savedId = typeof window !== 'undefined' ? localStorage.getItem('meetpilot_active_workspace_id') : null;
        if (savedId) {
          const savedWs = data.workspaces.find((w) => w.id === savedId);
          if (savedWs) return savedWs;
        }
        if (prev) {
          const stillExists = data.workspaces.find((w) => w.id === prev.id);
          if (stillExists) return stillExists;
        }
        return data.workspaces[0] || null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load workspaces');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchWorkspaces();
  }, [fetchWorkspaces]);

  const selectWorkspace = (workspaceId: string) => {
    const ws = workspaces.find((w) => w.id === workspaceId);
    if (ws) {
      setCurrentWorkspace(ws);
      if (typeof window !== 'undefined') {
        localStorage.setItem('meetpilot_active_workspace_id', workspaceId);
      }
    }
  };

  const createWorkspace = async (name: string): Promise<Workspace> => {
    const data = await apiClient.post<{ workspace: Workspace }>('/api/v1/workspaces', { name });
    const newWs = data.workspace;
    setWorkspaces((prev) => [newWs, ...prev]);
    setCurrentWorkspace(newWs);
    if (typeof window !== 'undefined') {
      localStorage.setItem('meetpilot_active_workspace_id', newWs.id);
    }
    return newWs;
  };

  const renameWorkspace = async (workspaceId: string, name: string): Promise<void> => {
    const data = await apiClient.patch<{ workspace: { id: string; name: string; updatedAt: string } }>(
      `/api/v1/workspaces/${workspaceId}`,
      { name },
    );
    const updated = data.workspace;

    setWorkspaces((prev) =>
      prev.map((w) => (w.id === workspaceId ? { ...w, name: updated.name, updatedAt: updated.updatedAt } : w)),
    );

    setCurrentWorkspace((prev) =>
      prev && prev.id === workspaceId ? { ...prev, name: updated.name, updatedAt: updated.updatedAt } : prev,
    );
  };

  const refreshWorkspaces = async () => {
    await fetchWorkspaces();
  };

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        currentWorkspace,
        isLoading,
        error,
        selectWorkspace,
        createWorkspace,
        renameWorkspace,
        refreshWorkspaces,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export const useWorkspace = (): WorkspaceContextType => {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
};
