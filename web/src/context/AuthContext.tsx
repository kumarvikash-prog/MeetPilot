import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import {
  User,
  TeamInfo,
  TeamRole,
  UserProfileResponse,
  AuthContextType,
  LoginCredentials,
  RegisterCredentials,
  AuthResponse,
} from '../types/auth';
import { apiClient } from '../api/client';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [team, setTeam] = useState<TeamInfo | null>(null);
  const [role, setRole] = useState<TeamRole | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const clearAuth = useCallback(() => {
    setUser(null);
    setTeam(null);
    setRole(null);
    setAccessToken(null);
    apiClient.setAccessToken(null);
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfileResponse | null> => {
    try {
      const data = await apiClient.get<UserProfileResponse>('/api/v1/auth/me');
      setUser(data.user);
      setTeam(data.team);
      setRole(data.role);
      return data;
    } catch {
      return null;
    }
  }, []);

  const setTeamState = useCallback((newTeam: TeamInfo | null, newRole: TeamRole | null) => {
    setTeam(newTeam);
    setRole(newRole);
  }, []);

  useEffect(() => {
    apiClient.setOnAuthFailure(() => {
      clearAuth();
    });

    apiClient.setOnNoTeam(() => {
      setTeam(null);
      setRole(null);
    });

    // Session restoration on initial application load
    const restoreSession = async () => {
      try {
        const token = await apiClient.refreshSession();
        if (token) {
          apiClient.setAccessToken(token);
          setAccessToken(token);
          const profile = await apiClient.get<UserProfileResponse>('/api/v1/auth/me');
          setUser(profile.user);
          setTeam(profile.team);
          setRole(profile.role);
        }
      } catch {
        clearAuth();
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, [clearAuth]);

  const login = async (credentials: LoginCredentials): Promise<void> => {
    const data = await apiClient.post<AuthResponse>('/api/v1/auth/login', credentials);
    apiClient.setAccessToken(data.accessToken);
    setAccessToken(data.accessToken);
    setUser(data.user);
    // Source of truth for team membership is /api/v1/auth/me
    const profile = await apiClient.get<UserProfileResponse>('/api/v1/auth/me');
    setUser(profile.user);
    setTeam(profile.team);
    setRole(profile.role);
  };

  const register = async (credentials: RegisterCredentials): Promise<void> => {
    const data = await apiClient.post<AuthResponse>('/api/v1/auth/register', credentials);
    apiClient.setAccessToken(data.accessToken);
    setAccessToken(data.accessToken);
    setUser(data.user);
    const profile = await apiClient.get<UserProfileResponse>('/api/v1/auth/me');
    setUser(profile.user);
    setTeam(profile.team);
    setRole(profile.role);
  };

  const logout = async (): Promise<void> => {
    try {
      await apiClient.post('/api/v1/auth/logout');
    } catch {
      // Clear client state even if logout request fails
    } finally {
      clearAuth();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        team,
        role,
        accessToken,
        isAuthenticated: !!user && !!accessToken,
        isLoading,
        hasTeam: !!team,
        login,
        register,
        logout,
        refreshProfile,
        setTeamState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
