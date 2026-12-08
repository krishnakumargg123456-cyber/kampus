const DEFAULT_RENDER_API_URL = 'https://kampus-api-i08d.onrender.com';

function resolveConfiguredApiBaseUrl(): string {
  const configured = String(import.meta.env.VITE_API_URL || '').trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    // Auto-connect Vercel deployments to the hosted Render API even if VITE_API_URL was omitted
    if (host.endsWith('.vercel.app')) {
      return DEFAULT_RENDER_API_URL;
    }
  }

  // Same-origin mode (local Vite/Express dev or unified Render host)
  return '';
}

export const API_BASE_URL = resolveConfiguredApiBaseUrl();

export function resolveApiUrl(pathOrUrl: string): string {
  const trimmed = String(pathOrUrl || '').trim();
  if (!trimmed) return trimmed;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  if (!API_BASE_URL) {
    return trimmed;
  }
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${API_BASE_URL}${normalized}`;
}

export function resolveWebSocketUrl(wsPath: string): string {
  const cleanPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  if (API_BASE_URL) {
    try {
      const apiUrl = new URL(API_BASE_URL);
      const wsProto = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${apiUrl.host}${cleanPath}`;
    } catch {
      // Fallback below
    }
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${cleanPath}`;
  }
  return cleanPath;
}

let bridgeInstalled = false;

/**
 * Intercepts relative `/api/*` and `/uploads/*` browser fetch requests when the
 * frontend runs on a separate host (e.g., Vercel) so all existing services and
 * contexts automatically target `API_BASE_URL` (Render backend) with streaming
 * and FormData intact.
 */
export function installKampusApiFetchBridge(): void {
  if (bridgeInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }
  bridgeInstalled = true;

  if (!API_BASE_URL) {
    return;
  }

  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input === 'string' && (input.startsWith('/api/') || input === '/api' || input.startsWith('/uploads/'))) {
      return nativeFetch(resolveApiUrl(input), init);
    }
    if (input instanceof URL && input.origin === window.location.origin) {
      const p = input.pathname;
      if (p.startsWith('/api/') || p === '/api' || p.startsWith('/uploads/')) {
        return nativeFetch(`${API_BASE_URL}${p}${input.search}`, init);
      }
    }
    return nativeFetch(input as RequestInfo, init);
  };
}
