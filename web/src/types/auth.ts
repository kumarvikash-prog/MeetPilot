export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export type TeamRole = 'owner' | 'member';

export interface TeamInfo {
  id: string;
  name: string;
  role?: TeamRole;
  createdAt?: string;
}

export interface UserProfileResponse {
  user: User;
  team: TeamInfo | null;
  role: TeamRole | null;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface RefreshResponse {
  accessToken: string;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  canReplace?: boolean;
  teamName?: string;
}

export interface ApiErrorResponse {
  error: ApiErrorDetail;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  email: string;
  password: string;
  displayName: string;
}

export interface AuthContextType {
  user: User | null;
  team: TeamInfo | null;
  role: TeamRole | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasTeam: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (credentials: RegisterCredentials) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<UserProfileResponse | null>;
  setTeamState: (team: TeamInfo | null, role: TeamRole | null) => void;
}
