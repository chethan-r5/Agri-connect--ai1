let authToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  authToken = token;
}

export function getMemoryToken(): string | null {
  return authToken;
}

export function buildApiUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return clean === '/api' || clean.startsWith('/api/') ? clean : `/api${clean}`;
}

function describeHttpError(status: number, url: string, serverMsg?: string): string {
  if (serverMsg && serverMsg.trim()) return serverMsg.trim();
  if (status === 404) {
    return `API endpoint ${url} was not found (404). Please ensure the backend server or Vercel API functions are deployed and running.`;
  }
  if (status === 401) {
    return 'Please sign in to access this feature.';
  }
  if (status === 403) {
    return 'Request blocked (403). Please refresh the page and try again.';
  }
  if (status === 429) {
    return 'Too many requests right now (429). Please wait a few seconds and retry.';
  }
  if (status >= 500) {
    return `The backend service encountered an error (${status}). Please verify server configuration and try again shortly.`;
  }
  return `Unable to complete request (${status}). Please try again.`;
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const url = buildApiUrl(path);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method || (options.body !== undefined ? 'POST' : 'GET'),
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error(
      `Cannot reach the AgriConnect backend API (${url}). Please check your internet connection or verify the backend server is running.`
    );
  }

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};

  if (!res.ok) {
    const serverMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : undefined;
    throw new Error(describeHttpError(res.status, url, serverMsg));
  }

  if (!isJson) {
    throw new Error(
      `API endpoint ${url} returned HTML instead of JSON. Please verify backend API routing is configured properly.`
    );
  }

  return data as T;
}
