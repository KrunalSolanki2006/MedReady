import type { NextFunction, Request, Response } from 'express';
import { hasPermission, type Permission, type UserRole } from '@medrelay/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { SESSION_COOKIE_NAME } from '../config/session.js';
import { UserModel } from '../models/User.model.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export interface AuthenticatedPrincipal {
  userId: string;
  fullName: string;
  email: string;
  role: UserRole;
  organisationId: string;
  facilityIds: string[];
}

declare module 'express-serve-static-core' {
  interface Request {
    principal?: AuthenticatedPrincipal;
  }
}

export async function authenticateSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const sess = req.session;
    if (!sess || !sess.userId) {
      throw new UnauthorizedError('Authentication required');
    }

    const nowMs = Date.now();
    const idleLimitMs = env.SESSION_IDLE_MINUTES * 60_000;

    if (
      (sess.absoluteExpiresAtMs && nowMs > sess.absoluteExpiresAtMs) ||
      (sess.lastActivityAtMs && nowMs - sess.lastActivityAtMs > idleLimitMs)
    ) {
      await new Promise<void>((resolve) => sess.destroy(() => resolve()));
      res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
      throw new UnauthorizedError('Session has expired; please sign in again');
    }

    const user = await UserModel.findById(sess.userId).lean();
    if (!user || user.status !== 'ACTIVE') {
      await new Promise<void>((resolve) => sess.destroy(() => resolve()));
      res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
      throw new UnauthorizedError('Account is inactive or disabled');
    }

    // Revalidate and update activity timestamp
    sess.lastActivityAtMs = nowMs;

    req.principal = {
      userId: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      organisationId: user.organisationId.toString(),
      facilityIds: user.facilityIds.map((id) => id.toString()),
    };

    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      logger.warn('Session authentication rejected', {
        path: req.originalUrl,
        reason: err.message,
      });
    }
    next(err);
  }
}

// Alias kept for existing route imports during migration
export const authenticateRequest = authenticateSession;

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const principal = req.principal;
    if (!principal) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(principal.role)) {
      next(new ForbiddenError(`Role "${principal.role}" is not permitted for this operation`));
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const principal = req.principal;
    if (!principal) {
      next(new UnauthorizedError());
      return;
    }

    if (!hasPermission(principal.role, permission)) {
      next(new ForbiddenError(`Role "${principal.role}" lacks permission "${permission}"`));
      return;
    }

    next();
  };
}

export function requireOrganisationAccess(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const principal = req.principal;
  if (!principal) {
    next(new UnauthorizedError());
    return;
  }

  const requestedOrgId =
    req.params.organisationId ?? req.body?.organisationId ?? req.query?.organisationId;
  if (
    requestedOrgId &&
    principal.role !== 'SUPER_ADMIN' &&
    String(requestedOrgId) !== principal.organisationId
  ) {
    next(new ForbiddenError('Cross-organisation access is prohibited'));
    return;
  }

  next();
}

export function requireFacilityAccess(facilityIdParam = 'facilityId') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const principal = req.principal;
    if (!principal) {
      next(new UnauthorizedError());
      return;
    }

    if (principal.role === 'SUPER_ADMIN' || principal.role === 'NETWORK_ADMIN') {
      next();
      return;
    }

    const targetFacilityId =
      req.params[facilityIdParam] ?? req.body?.facilityId ?? req.query?.[facilityIdParam];
    if (targetFacilityId && !principal.facilityIds.includes(String(targetFacilityId))) {
      next(new ForbiddenError('User is not authorised to access this facility'));
      return;
    }

    next();
  };
}

export const requireFacilityScope = requireFacilityAccess;

export function isNetworkWideRole(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'NETWORK_ADMIN';
}

export function assertFacilityAccess(principal: AuthenticatedPrincipal, facilityId: string): void {
  if (isNetworkWideRole(principal.role)) return;
  if (!principal.facilityIds.includes(String(facilityId))) {
    throw new ForbiddenError('User is not authorised to access this facility');
  }
}

export function buildScopedFacilityFilter(
  principal: AuthenticatedPrincipal,
  requestedFacilityId?: string
): string | { $in: string[] } | undefined {
  if (isNetworkWideRole(principal.role)) {
    return requestedFacilityId;
  }
  if (requestedFacilityId) {
    assertFacilityAccess(principal, requestedFacilityId);
    return requestedFacilityId;
  }
  return { $in: principal.facilityIds };
}
