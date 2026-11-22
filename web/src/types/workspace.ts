export type TeamRole = 'owner' | 'member';
export type WorkspaceRole = TeamRole;

export interface Team {
  id: string;
  name: string;
  role: TeamRole;
  createdAt: string;
  updatedAt?: string;
}
export type Workspace = Team;

export interface TeamMember {
  id: string;
  displayName: string;
  email: string;
  role: TeamRole;
  joinedAt: string;
}
export type WorkspaceMember = TeamMember;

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
