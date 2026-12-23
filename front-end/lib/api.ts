/**
 * Client HTTP léger vers /api avec jeton Bearer conservé strictement en mémoire JS
 * (jamais persisté dans localStorage ou sessionStorage).
 */

let bearerToken: string | null = null;

export function setAuthToken(token: string | null): void {
  bearerToken = token;
}

export function getAuthToken(): string | null {
  return bearerToken;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export class NetworkOfflineError extends Error {
  constructor() {
    super('Aucune connexion réseau détectée.');
    this.name = 'NetworkOfflineError';
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new NetworkOfflineError();
  }

  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (bearerToken) {
    headers.set('Authorization', `Bearer ${bearerToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new NetworkOfflineError();
  }

  let json: Record<string, unknown> = {};
  const text = await response.text();
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
  }

  if (!response.ok) {
    const message =
      typeof json.error === 'string' && json.error
        ? json.error
        : `Erreur serveur (${response.status}).`;
    throw new ApiError(message, response.status, json);
  }

  return json as T;
}
