import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { User, AuthContextType, LoginCredentials, RegisterCredentials, AuthResponse } from '../types/auth';
import { apiClient } from '../api/client';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const clearAuth = useCallback(() => {
    setUser(null);
    setAccessToken(null);
    apiClient.setAccessToken(null);
  }, []);

  useEffect(() => {
    apiClient.setOnAuthFailure(() => {
      clearAuth();
    });

    // Session restoration on initial application load
    const restoreSession = async () => {
      try {
        const token = await apiClient.refreshSession();
        if (token) {
          const profile = await apiClient.get<{ user: User }>('/api/v1/auth/me');
          setUser(profile.user);
          setAccessToken(token);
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
  };

  const register = async (credentials: RegisterCredentials): Promise<void> => {
    const data = await apiClient.post<AuthResponse>('/api/v1/auth/register', credentials);
    apiClient.setAccessToken(data.accessToken);
    setAccessToken(data.accessToken);
    setUser(data.user);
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
        accessToken,
        isAuthenticated: !!user && !!accessToken,
        isLoading,
        login,
        register,
        logout,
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
