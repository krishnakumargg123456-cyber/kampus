import Constants from 'expo-constants';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Constants.expoConfig?.extra as any)?.apiUrl ||
  'https://kampus-api-i08d.onrender.com';

const CLEAN_BASE_URL = API_BASE_URL.replace(/\/+$/, '');

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly isNetworkError: boolean;
  public readonly isTimeout: boolean;

  constructor(
    message: string,
    opts: {
      status?: number;
      code?: string;
      isNetworkError?: boolean;
      isTimeout?: boolean;
    } = {}
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = opts.status ?? 0;
    this.code = opts.code ?? 'API_ERROR';
    this.isNetworkError = Boolean(opts.isNetworkError);
    this.isTimeout = Boolean(opts.isTimeout);
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  userId?: string | null;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  signal?: AbortSignal;
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const {
    method = 'GET',
    body,
    token,
    userId,
    headers = {},
    timeoutMs = 15000,
    retries = method === 'GET' ? 1 : 0,
    signal,
  } = options;

  const url = endpoint.startsWith('http')
    ? endpoint
    : `${CLEAN_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const reqHeaders: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...headers,
  };
  if (token) {
    reqHeaders['Authorization'] = `Bearer ${token}`;
  }
  if (userId) {
    reqHeaders['x-user-id'] = userId;
  }

  let lastError: Error | null = null;
  const maxAttempts = Math.max(1, retries + 1);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timeoutId);
        throw new ApiClientError('Request cancelled', { code: 'ABORTED' });
      }
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await fetch(url, {
        method,
        headers: reqHeaders,
        body:
          body === undefined
            ? undefined
            : isFormData
            ? (body as FormData)
            : typeof body === 'string'
            ? body
            : JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      if (signal) signal.removeEventListener('abort', onExternalAbort);

      const rawText = await response.text();
      let parsed: any = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : {};
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        if (response.status >= 502 && response.status <= 504 && attempt < maxAttempts) {
          continue;
        }
        throw new ApiClientError(
          parsed?.message || parsed?.error || `Request failed (HTTP ${response.status})`,
          {
            status: response.status,
            code: parsed?.code || `HTTP_${response.status}`,
          }
        );
      }

      if (parsed === null) {
        throw new ApiClientError('Server returned an unreadable response.', {
          status: response.status,
          code: 'INVALID_JSON_RESPONSE',
        });
      }

      return parsed as T;
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (signal) signal.removeEventListener('abort', onExternalAbort);

      if (err instanceof ApiClientError) {
        lastError = err;
        break;
      }

      const isTimeout = err?.name === 'AbortError' && !(signal?.aborted);
      lastError = new ApiClientError(
        isTimeout
          ? 'Server took too long to respond. Please retry.'
          : err?.message || 'Unable to connect to KAMPUS server.',
        {
          isTimeout,
          isNetworkError: !isTimeout,
          code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        }
      );

      if (attempt < maxAttempts && !signal?.aborted) {
        continue;
      }
    }
  }

  throw lastError || new ApiClientError('Request failed.');
}

export const apiClient = {
  baseUrl: CLEAN_BASE_URL,
  get: <T = any>(endpoint: string, opts?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...opts, method: 'GET' }),
  post: <T = any>(endpoint: string, body?: unknown, opts?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...opts, method: 'POST', body }),
  patch: <T = any>(endpoint: string, body?: unknown, opts?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...opts, method: 'PATCH', body }),
  put: <T = any>(endpoint: string, body?: unknown, opts?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...opts, method: 'PUT', body }),
  delete: <T = any>(endpoint: string, opts?: Omit<ApiRequestOptions, 'method'>) =>
    apiRequest<T>(endpoint, { ...opts, method: 'DELETE' }),
};

export default CLEAN_BASE_URL;

