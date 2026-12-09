import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, apiFetch, setCsrfToken } from '../lib/apiClient';

describe('MedRelay Frontend API Client & CSRF Handling', () => {
  beforeEach(() => {
    setCsrfToken(null);
    vi.restoreAllMocks();
  });

  it('bootstraps CSRF token on mutating POST and sends X-CSRF-Token with credentials', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { csrfToken: 'csrf-123' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ success: true, data: { registered: true } }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const res = await apiFetch<{ registered: boolean }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'a@b.com' }),
    });

    expect(res.registered).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: 'POST',
      credentials: 'include',
      headers: expect.objectContaining({
        'X-CSRF-Token': 'csrf-123',
      }),
    });
  });

  it('surfaces field-level validation details instead of generic Invalid request body', async () => {
    setCsrfToken('csrf-abc');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request body',
            details: [
              { field: 'password', message: 'Password must include at least one special character' },
            ],
          },
        }),
      })
    );

    await expect(
      apiFetch('/api/v1/auth/register', { method: 'POST', body: '{}' })
    ).rejects.toThrow('Password must include at least one special character');
  });

  it('retries once with a refreshed CSRF token when server returns 403 CSRF error', async () => {
    setCsrfToken('stale-token');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Invalid CSRF token' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { csrfToken: 'fresh-token' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { ok: true } }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const result = await apiFetch<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' });
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('throws ApiClientError with status and code on server error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
        }),
      })
    );

    await expect(apiFetch('/api/v1/auth/me')).rejects.toBeInstanceOf(ApiClientError);
  });
});
