import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';

describe('MedRelay API Shell & Security Integration', () => {
  const app = createApp();

  it('returns 200 and standard envelope on GET /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('medrelay-server');
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('returns active module manifest on GET /api/v1/status', async () => {
    const res = await request(app).get('/api/v1/status');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.apiVersion).toBe('v1');
    expect(Array.isArray(res.body.data.modules)).toBe(true);
    expect(res.body.data.modules.length).toBeGreaterThanOrEqual(10);
  });

  it('rejects unauthenticated requests to protected routes with 401', async () => {
    const endpoints = [
      '/api/v1/facilities',
      '/api/v1/medicines',
      '/api/v1/inventory',
      '/api/v1/forecasts',
      '/api/v1/redistribution/candidates',
      '/api/v1/transfers',
      '/api/v1/procurement',
      '/api/v1/decisions',
      '/api/v1/audit',
    ];

    for (const path of endpoints) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('returns consistent 404 JSON without stack traces for unknown routes', async () => {
    const res = await request(app).get('/api/v1/nonexistent-endpoint');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
    expect(res.body.error.stack).toBeUndefined();
  });
});
