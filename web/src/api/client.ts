import type { RefreshResponse, ApiErrorResponse } from '../types/auth';

export class ApiClientError extends Error {
  public status: number;
  public code: string;
  public canReplace?: boolean;
  public teamName?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    extra?: { canReplace?: boolean; teamName?: string },
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.canReplace = extra?.canReplace;
    this.teamName = extra?.teamName;
  }
}

interface RequestConfig extends RequestInit {
  _retry?: boolean;
}

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function buildUrl(endpoint: string): string {
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    return endpoint;
  }
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${API_BASE_URL}${cleanEndpoint}`;
}

let inMemoryAccessToken: string | null = null;
let activeRefreshPromise: Promise<string | null> | null = null;
let onAuthFailureCallback: (() => void) | null = null;
let onNoTeamCallback: (() => void) | null = null;

export const apiClient = {
  setAccessToken(token: string | null) {
    inMemoryAccessToken = token;
  },

  getAccessToken(): string | null {
    return inMemoryAccessToken;
  },

  setOnAuthFailure(callback: (() => void) | null) {
    onAuthFailureCallback = callback;
  },

  setOnNoTeam(callback: (() => void) | null) {
    onNoTeamCallback = callback;
  },

  async request<T>(endpoint: string, config: RequestConfig = {}): Promise<T> {
    const url = buildUrl(endpoint);
    const headers = new Headers(config.headers || {});

    // Browser automatically sets boundary for FormData; do not set Content-Type
    if (!(config.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (inMemoryAccessToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
    }

    const response = await fetch(url, {
      ...config,
      headers,
      credentials: 'include',
    });

    if (response.ok) {
      if (response.status === 204) {
        return null as T;
      }
      return (await response.json()) as T;
    }

    let errorData: ApiErrorResponse | null = null;
    try {
      errorData = (await response.json()) as ApiErrorResponse;
    } catch {
      // Non-JSON error payload
    }

    const errorCode = errorData?.error?.code || 'API_ERROR';
    const errorMessage = errorData?.error?.message || response.statusText || 'An unexpected error occurred';

    // Trigger onNoTeam callback when backend signals user has no team
    if (response.status === 403 && errorCode === 'NO_TEAM' && onNoTeamCallback) {
      onNoTeamCallback();
    }

    // Refresh token once if access token is expired
    if (response.status === 401 && errorCode === 'TOKEN_EXPIRED' && !config._retry) {
      try {
        const newToken = await apiClient.refreshSession();
        if (newToken) {
          const retryHeaders = new Headers(headers);
          retryHeaders.set('Authorization', `Bearer ${newToken}`);
          return await apiClient.request<T>(endpoint, {
            ...config,
            _retry: true,
            headers: retryHeaders,
          });
        }
      } catch (refreshErr) {
        if (onAuthFailureCallback) {
          onAuthFailureCallback();
        }
        throw refreshErr;
      }
    }

    throw new ApiClientError(response.status, errorCode, errorMessage, {
      canReplace: errorData?.error?.canReplace,
      teamName: errorData?.error?.teamName,
    });
  },

  async refreshSession(): Promise<string | null> {
    if (activeRefreshPromise) {
      return activeRefreshPromise;
    }

    activeRefreshPromise = (async () => {
      try {
        const response = await fetch(buildUrl('/api/v1/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          throw new ApiClientError(response.status, 'REFRESH_FAILED', 'Session refresh failed');
        }

        const data = (await response.json()) as RefreshResponse;
        apiClient.setAccessToken(data.accessToken);
        return data.accessToken;
      } catch (err) {
        apiClient.setAccessToken(null);
        throw err;
      } finally {
        activeRefreshPromise = null;
      }
    })();

    return activeRefreshPromise;
  },

  get<T>(endpoint: string, config?: RequestConfig): Promise<T> {
    return apiClient.request<T>(endpoint, { ...config, method: 'GET' });
  },

  post<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<T> {
    const isFormData = body instanceof FormData;
    return apiClient.request<T>(endpoint, {
      ...config,
      method: 'POST',
      body: isFormData ? body : JSON.stringify(body),
    });
  },

  patch<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<T> {
    const isFormData = body instanceof FormData;
    return apiClient.request<T>(endpoint, {
      ...config,
      method: 'PATCH',
      body: isFormData ? body : JSON.stringify(body),
    });
  },

  delete<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<T> {
    let reqBody = body;
    let reqConfig = config;
    if (body && typeof body === 'object' && !('confirmName' in body) && ('headers' in body || 'signal' in body)) {
      reqConfig = body as RequestConfig;
      reqBody = undefined;
    }
    const isFormData = reqBody instanceof FormData;
    return apiClient.request<T>(endpoint, {
      ...reqConfig,
      method: 'DELETE',
      body: reqBody !== undefined ? (isFormData ? (reqBody as BodyInit) : JSON.stringify(reqBody)) : undefined,
    });
  },

  upload<T>(endpoint: string, formData: FormData, config?: RequestConfig): Promise<T> {
    return apiClient.request<T>(endpoint, {
      ...config,
      method: 'POST',
      body: formData,
    });
  },

  uploadWithProgress<T>(
    endpoint: string,
    formData: FormData,
    options: {
      onProgress?: (percent: number) => void;
      signal?: AbortSignal;
      _retry?: boolean;
    } = {},
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const url = buildUrl(endpoint);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      xhr.withCredentials = true;

      if (inMemoryAccessToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${inMemoryAccessToken}`);
      }

      if (options.signal) {
        if (options.signal.aborted) {
          reject(new DOMException('Upload aborted', 'AbortError'));
          return;
        }
        options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
      }

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && options.onProgress) {
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
          options.onProgress(percent);
        }
      });

      xhr.addEventListener('abort', () => {
        reject(new DOMException('Upload aborted', 'AbortError'));
      });

      xhr.addEventListener('error', () => {
        reject(new ApiClientError(0, 'NETWORK_ERROR', 'Network error while uploading file.'));
      });

      xhr.addEventListener('load', async () => {
        let parsed: unknown = null;
        try {
          parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          // Non-JSON response
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as T);
          return;
        }

        const errorData = parsed as ApiErrorResponse | null;
        const errorCode = errorData?.error?.code || 'API_ERROR';
        const errorMessage =
          errorData?.error?.message || xhr.statusText || 'An unexpected error occurred';

        if (xhr.status === 403 && errorCode === 'NO_TEAM' && onNoTeamCallback) {
          onNoTeamCallback();
        }

        if (xhr.status === 401 && errorCode === 'TOKEN_EXPIRED' && !options._retry) {
          try {
            const newToken = await apiClient.refreshSession();
            if (newToken) {
              const retried = await apiClient.uploadWithProgress<T>(endpoint, formData, {
                ...options,
                _retry: true,
              });
              resolve(retried);
              return;
            }
          } catch (refreshErr) {
            if (onAuthFailureCallback) {
              onAuthFailureCallback();
            }
            reject(refreshErr);
            return;
          }
        }

        reject(
          new ApiClientError(xhr.status, errorCode, errorMessage, {
            canReplace: errorData?.error?.canReplace,
            teamName: errorData?.error?.teamName,
          }),
        );
      });

      xhr.send(formData);
    });
  },
};
