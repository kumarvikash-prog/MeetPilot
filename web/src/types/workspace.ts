export type WorkspaceRole = 'owner' | 'member';

export interface Workspace {
  id: string;
  name: string;
  role: WorkspaceRole;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  id: string;
  displayName: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: string;
}

export interface InvitationMetadata {
  id: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  invitedBy?: {
    id: string;
    email: string;
    displayName: string;
  };
  isAccepted: boolean;
  isRevoked: boolean;
  isExpired: boolean;
}

export interface CreatedInvitation {
  id: string;
  invitationUrl: string;
  expiresAt: string;
}

export interface WorkspaceContextType {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  isLoading: boolean;
  error: string | null;
  selectWorkspace: (workspaceId: string) => void;
  createWorkspace: (name: string) => Promise<Workspace>;
  renameWorkspace: (workspaceId: string, name: string) => Promise<void>;
  refreshWorkspaces: () => Promise<void>;
}
