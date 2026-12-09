import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ForbiddenError } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function ensureCsrfToken(req: Request): string {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

/**
 * Session-bound CSRF synchronizer token + Origin verification middleware.
 */
export function csrfProtectionMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  // Validate Origin header when provided by browser
  const origin = req.header('origin');
  if (origin) {
    const allowedOrigins = new Set([
      ...env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      env.FRONTEND_URL.trim(),
    ]);
    const host = req.get('host');
    if (host) {
      allowedOrigins.add(`${req.protocol}://${host}`);
    }
    if (!allowedOrigins.has(origin)) {
      next(new ForbiddenError('Invalid request origin for CSRF protection'));
      return;
    }
  }

  const sessionToken = req.session?.csrfToken;
  const headerToken = req.header('x-csrf-token');

  if (!sessionToken || !headerToken) {
    next(new ForbiddenError('Missing CSRF token'));
    return;
  }

  const a = Buffer.from(sessionToken, 'utf8');
  const b = Buffer.from(headerToken, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    next(new ForbiddenError('Invalid CSRF token'));
    return;
  }

  next();
}
