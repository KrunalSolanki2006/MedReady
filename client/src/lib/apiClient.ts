import type { ApiResponse, PaginationMeta } from '@medrelay/shared';
import { clientEnv } from '../config/env';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let inMemoryCsrfToken: string | null = null;
let inFlightCsrfPromise: Promise<string> | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export async function ensureClientCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && inMemoryCsrfToken) return inMemoryCsrfToken;
  if (!forceRefresh && inFlightCsrfPromise) return inFlightCsrfPromise;

  inFlightCsrfPromise = (async () => {
    const res = await fetch(`${clientEnv.VITE_API_BASE_URL}/api/v1/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
    });
    const payload = (await res.json()) as ApiResponse<{ csrfToken: string }>;
    if (!res.ok || !payload.success) {
      throw new ApiClientError(res.status, 'CSRF_BOOTSTRAP_FAILED', 'Unable to obtain CSRF token');
    }
    inMemoryCsrfToken = payload.data.csrfToken;
    return inMemoryCsrfToken;
  })().finally(() => {
    inFlightCsrfPromise = null;
  });

  return inFlightCsrfPromise;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function apiFetchWithMeta<T>(
  path: string,
  init?: RequestInit,
  retriedCsrf = false
): Promise<{ data: T; pagination?: PaginationMeta }> {
  const url = `${clientEnv.VITE_API_BASE_URL}${path}`;
  const method = (init?.method ?? 'GET').toUpperCase();

  let csrfHeader: Record<string, string> = {};
  if (MUTATING_METHODS.has(method)) {
    const token = await ensureClientCsrfToken();
    csrfHeader = { 'X-CSRF-Token': token };
  }

  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...csrfHeader,
      ...(init?.headers ?? {}),
    },
  });

  const payload = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !payload.success) {
    const errorCode = payload.success ? 'HTTP_ERROR' : payload.error.code;
    const detailMessages =
      !payload.success && Array.isArray(payload.error.details) && payload.error.details.length > 0
        ? payload.error.details
            .map((d) => d.message)
            .filter(Boolean)
            .join(' ')
        : '';
    const errorMessage = payload.success
      ? `Request failed (${response.status})`
      : detailMessages || payload.error.message;

    if (
      !retriedCsrf &&
      MUTATING_METHODS.has(method) &&
      response.status === 403 &&
      errorMessage.toLowerCase().includes('csrf')
    ) {
      inMemoryCsrfToken = null;
      await ensureClientCsrfToken(true);
      return apiFetchWithMeta<T>(path, init, true);
    }

    throw new ApiClientError(response.status, errorCode, errorMessage);
  }

  return {
    data: payload.data,
    pagination: payload.meta?.pagination,
  };
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const result = await apiFetchWithMeta<T>(path, init);
  return result.data;
}
