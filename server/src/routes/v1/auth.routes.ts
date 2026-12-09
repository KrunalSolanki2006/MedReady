import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  INVITABLE_ROLES,
  ObjectIdStringSchema,
  PasswordPolicySchema,
  ROLE_PERMISSIONS,
  UserRoleSchema,
} from '@medrelay/shared';
import { env } from '../../config/env.js';
import {
  SESSION_COOKIE_NAME,
  listUserSessions,
  revokeSessionById,
  revokeUserSessions,
} from '../../config/session.js';
import { authenticateSession, requirePermission } from '../../middleware/auth.js';
import { ensureCsrfToken } from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import { AuthTokenModel } from '../../models/AuthToken.model.js';
import { FacilityModel } from '../../models/Facility.model.js';
import { OrganisationModel } from '../../models/Organisation.model.js';
import { UserModel } from '../../models/User.model.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { sendInvitationEmail, sendPasswordResetEmail } from '../../services/mailer.service.js';
import {
  hashPassword,
  isPasswordReused,
  verifyPassword,
} from '../../services/password.service.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../utils/errors.js';

export const authRouter = Router();

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: env.NODE_ENV === 'test' ? 100 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_ATTEMPTS',
      message: 'Too many authentication attempts; please try again later',
    },
  },
});

function sha256(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function toSafeUserProfile(user: {
  _id: { toString(): string };
  fullName: string;
  email: string;
  role: keyof typeof ROLE_PERMISSIONS;
  organisationId: { toString(): string };
  facilityIds: Array<{ toString(): string }>;
  status: string;
  lastLoginAt?: Date;
}) {
  return {
    userId: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    organisationId: user.organisationId.toString(),
    facilityIds: user.facilityIds.map((id) => id.toString()),
    status: user.status,
    lastLoginAt: user.lastLoginAt?.toISOString(),
    permissions: ROLE_PERMISSIONS[user.role],
  };
}

// 1. CSRF Token Bootstrap
authRouter.get('/csrf', (req, res, next) => {
  const token = ensureCsrfToken(req);
  req.session.save((err) => {
    if (err) {
      next(err);
      return;
    }
    sendSuccess(res, { csrfToken: token });
  });
});

// 2. Public Sign Up (never allows SUPER_ADMIN or frontend-supplied roles)
const RegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: PasswordPolicySchema,
});

authRouter.post(
  '/register',
  loginRateLimiter,
  validateRequest({ body: RegisterSchema }),
  async (req, res, next) => {
    try {
      const { fullName, email, password } = req.body as z.infer<typeof RegisterSchema>;

      const existing = await UserModel.findOne({ email }).lean();
      if (existing) {
        throw new ConflictError('An account with this email already exists');
      }

      // Attach to seeded organisation if present, otherwise create a default organisation
      let org = await OrganisationModel.findOne({ code: 'SIM-HEALTH-NET' });
      if (!org) {
        org =
          (await OrganisationModel.findOne({ isActive: true })) ??
          (await OrganisationModel.create({
            name: 'MedRelay Health Network',
            code: `ORG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            region: 'Primary',
            timezone: 'UTC',
            contactEmail: email,
            isActive: true,
          }));
      }

      const facilities = await FacilityModel.find({ organisationId: org._id })
        .select('_id')
        .lean();

      const passwordHash = await hashPassword(password);
      const user = await UserModel.create({
        fullName,
        email,
        passwordHash,
        passwordHistory: [passwordHash],
        role: 'INVENTORY_MANAGER',
        organisationId: org._id,
        facilityIds: facilities.map((f) => f._id),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        passwordChangedAt: new Date(),
      });

      await recordAuditEvent({
        organisationId: org._id.toString(),
        actorUserId: user._id.toString(),
        actorRole: user.role,
        action: 'auth.registered',
        resourceType: 'User',
        resourceId: user._id.toString(),
        outcome: 'success',
        ipAddress: req.ip,
      });

      sendSuccess(
        res,
        {
          registered: true,
          email: user.email,
          role: user.role,
        },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// 3. Login
const LoginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(128),
});

const MAX_FAILED_ATTEMPTS = 5;
const TEMP_LOCK_MINUTES = 15;

authRouter.post(
  '/login',
  loginRateLimiter,
  validateRequest({ body: LoginSchema }),
  async (req, res, next) => {
    try {
      const { email, password } = req.body as z.infer<typeof LoginSchema>;
      const user = await UserModel.findOne({ email }).select('+passwordHash +passwordHistory');

      if (!user || !user.passwordHash) {
        // Constant-ish timing mitigation: run dummy verify when user missing
        await verifyPassword(
          '$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
          password
        );
        throw new UnauthorizedError('Invalid email or password');
      }

      if (user.status === 'DISABLED' || user.status === 'INVITED') {
        await recordAuditEvent({
          organisationId: user.organisationId.toString(),
          actorUserId: user._id.toString(),
          actorRole: user.role,
          action: 'auth.login_blocked',
          resourceType: 'User',
          resourceId: user._id.toString(),
          outcome: 'denied',
          ipAddress: req.ip,
          metadata: { status: user.status },
        });
        throw new UnauthorizedError('Invalid email or password');
      }

      // Temporary brute-force lock (never permanent lockout from attacker attempts)
      if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
        throw new UnauthorizedError('Account temporarily locked due to repeated failed attempts');
      }

      const valid = await verifyPassword(user.passwordHash, password);
      if (!valid) {
        user.failedLoginAttempts += 1;
        if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
          user.lockUntil = new Date(Date.now() + TEMP_LOCK_MINUTES * 60_000);
          user.failedLoginAttempts = 0;
        }
        await user.save();

        await recordAuditEvent({
          organisationId: user.organisationId.toString(),
          actorUserId: user._id.toString(),
          actorRole: user.role,
          action: 'auth.login_failed',
          resourceType: 'User',
          resourceId: user._id.toString(),
          outcome: 'denied',
          ipAddress: req.ip,
        });
        throw new UnauthorizedError('Invalid email or password');
      }

      user.failedLoginAttempts = 0;
      user.lockUntil = undefined;
      user.lastLoginAt = new Date();
      await user.save();

      // Regenerate session ID to prevent session fixation, preserving CSRF token
      const existingCsrf = req.session.csrfToken;
      await new Promise<void>((resolve, reject) => {
        req.session.regenerate((err) => (err ? reject(err) : resolve()));
      });

      const nowMs = Date.now();
      req.session.userId = user._id.toString();
      req.session.organisationId = user.organisationId.toString();
      req.session.role = user.role;
      req.session.csrfToken = existingCsrf ?? crypto.randomBytes(32).toString('hex');
      req.session.createdAtMs = nowMs;
      req.session.lastActivityAtMs = nowMs;
      req.session.absoluteExpiresAtMs = nowMs + env.SESSION_ABSOLUTE_HOURS * 3600_000;
      req.session.ipAddress = req.ip;
      req.session.userAgent = req.header('user-agent');

      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => (err ? reject(err) : resolve()));
      });

      await recordAuditEvent({
        organisationId: user.organisationId.toString(),
        actorUserId: user._id.toString(),
        actorRole: user.role,
        action: 'auth.login_success',
        resourceType: 'User',
        resourceId: user._id.toString(),
        outcome: 'success',
        ipAddress: req.ip,
      });

      sendSuccess(res, {
        user: toSafeUserProfile(user),
        csrfToken: req.session.csrfToken,
      });
    } catch (err) {
      next(err);
    }
  }
);

// 3. Logout
authRouter.post('/logout', (req, res, next) => {
  const userId = req.session?.userId;
  const orgId = req.session?.organisationId;
  req.session.destroy((err) => {
    if (err) {
      next(err);
      return;
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    if (userId && orgId) {
      void recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'auth.logout',
        resourceType: 'User',
        resourceId: userId,
        outcome: 'success',
        ipAddress: req.ip,
      });
    }
    sendSuccess(res, { loggedOut: true });
  });
});

// 4. Current Authenticated User
authRouter.get('/me', authenticateSession, (req, res) => {
  const principal = req.principal!;
  sendSuccess(res, {
    ...principal,
    permissions: ROLE_PERMISSIONS[principal.role],
  });
});

// 5. Invitation-Based Registration (Admin Only)
const InviteUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  role: UserRoleSchema,
  organisationId: ObjectIdStringSchema.optional(),
  facilityIds: z.array(ObjectIdStringSchema).default([]),
});

authRouter.post(
  '/invitations',
  authenticateSession,
  requirePermission('user:manage'),
  validateRequest({ body: InviteUserSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const body = req.body as z.infer<typeof InviteUserSchema>;

      // Never allow inviting SUPER_ADMIN via API
      if (!INVITABLE_ROLES.includes(body.role)) {
        throw new ForbiddenError('Cannot invite SUPER_ADMIN via web API');
      }

      if (
        body.organisationId &&
        principal.role !== 'SUPER_ADMIN' &&
        body.organisationId !== principal.organisationId
      ) {
        throw new ForbiddenError('Cannot invite users outside your organisation');
      }

      const targetOrgId =
        principal.role === 'SUPER_ADMIN' && body.organisationId
          ? body.organisationId
          : principal.organisationId;

      const existing = await UserModel.findOne({ email: body.email });
      if (existing && existing.status === 'ACTIVE') {
        throw new ConflictError('An active user with this email already exists');
      }

      const user =
        existing ??
        (await UserModel.create({
          fullName: body.fullName,
          email: body.email,
          role: body.role,
          organisationId: targetOrgId,
          facilityIds: body.facilityIds,
          status: 'INVITED',
        }));

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = sha256(rawToken);
      const expiresAt = new Date(Date.now() + env.INVITATION_EXPIRY_HOURS * 3600_000);

      await AuthTokenModel.create({
        userId: user._id,
        email: user.email,
        tokenHash,
        type: 'invitation',
        expiresAt,
        createdByUserId: principal.userId,
      });

      const inviteUrl = `${env.FRONTEND_URL}/accept-invitation?token=${rawToken}`;
      const mailResult = await sendInvitationEmail({
        to: user.email,
        fullName: user.fullName,
        inviteUrl,
        expiresHours: env.INVITATION_EXPIRY_HOURS,
      });

      await recordAuditEvent({
        organisationId: targetOrgId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: 'auth.invitation_created',
        resourceType: 'User',
        resourceId: user._id.toString(),
        outcome: 'success',
        ipAddress: req.ip,
        metadata: { invitedRole: body.role, deliveryMode: mailResult.mode },
      });

      sendSuccess(
        res,
        {
          userId: user._id.toString(),
          email: user.email,
          role: user.role,
          status: user.status,
          expiresAt: expiresAt.toISOString(),
          deliveryMode: mailResult.mode,
        },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// 6. Accept Invitation
const AcceptInvitationSchema = z.object({
  token: z.string().min(32).max(128),
  password: PasswordPolicySchema,
});

authRouter.post(
  '/accept-invitation',
  validateRequest({ body: AcceptInvitationSchema }),
  async (req, res, next) => {
    try {
      const { token, password } = req.body as z.infer<typeof AcceptInvitationSchema>;
      const tokenHash = sha256(token);

      const authToken = await AuthTokenModel.findOne({
        tokenHash,
        type: 'invitation',
        consumedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
      });

      if (!authToken) {
        throw new ValidationError('Invitation token is invalid or expired');
      }

      const user = await UserModel.findById(authToken.userId).select('+passwordHash +passwordHistory');
      if (!user) {
        throw new NotFoundError('User');
      }

      const passwordHash = await hashPassword(password);
      user.passwordHash = passwordHash;
      user.passwordHistory = [passwordHash];
      user.status = 'ACTIVE';
      user.emailVerifiedAt = new Date();
      user.passwordChangedAt = new Date();
      await user.save();

      authToken.consumedAt = new Date();
      await authToken.save();

      await recordAuditEvent({
        organisationId: user.organisationId.toString(),
        actorUserId: user._id.toString(),
        actorRole: user.role,
        action: 'auth.invitation_accepted',
        resourceType: 'User',
        resourceId: user._id.toString(),
        outcome: 'success',
        ipAddress: req.ip,
      });

      sendSuccess(res, { activated: true, email: user.email });
    } catch (err) {
      next(err);
    }
  }
);

// 7. Forgot Password (Generic response to prevent account enumeration)
authRouter.post(
  '/forgot-password',
  loginRateLimiter,
  validateRequest({ body: z.object({ email: z.string().trim().email().toLowerCase() }) }),
  async (req, res, next) => {
    try {
      const { email } = req.body as { email: string };
      const user = await UserModel.findOne({ email, status: 'ACTIVE' });

      if (user) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = sha256(rawToken);
        const expiresAt = new Date(Date.now() + env.RESET_TOKEN_EXPIRY_MINUTES * 60_000);

        await AuthTokenModel.create({
          userId: user._id,
          email: user.email,
          tokenHash,
          type: 'password_reset',
          expiresAt,
        });

        const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${rawToken}`;
        await sendPasswordResetEmail({
          to: user.email,
          resetUrl,
          expiresMinutes: env.RESET_TOKEN_EXPIRY_MINUTES,
        });

        await recordAuditEvent({
          organisationId: user.organisationId.toString(),
          actorUserId: user._id.toString(),
          actorRole: user.role,
          action: 'auth.password_reset_requested',
          resourceType: 'User',
          resourceId: user._id.toString(),
          outcome: 'success',
          ipAddress: req.ip,
        });
      }

      sendSuccess(res, {
        message: 'If an active account exists for that email, a password reset link has been sent.',
      });
    } catch (err) {
      next(err);
    }
  }
);

// 8. Reset Password
authRouter.post(
  '/reset-password',
  validateRequest({
    body: z.object({
      token: z.string().min(32).max(128),
      newPassword: PasswordPolicySchema,
    }),
  }),
  async (req, res, next) => {
    try {
      const { token, newPassword } = req.body as { token: string; newPassword: string };
      const tokenHash = sha256(token);

      const authToken = await AuthTokenModel.findOne({
        tokenHash,
        type: 'password_reset',
        consumedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
      });

      if (!authToken) {
        throw new ValidationError('Password reset token is invalid or expired');
      }

      const user = await UserModel.findById(authToken.userId).select('+passwordHash +passwordHistory');
      if (!user) {
        throw new NotFoundError('User');
      }

      const history = user.passwordHistory ?? [];
      if (await isPasswordReused(newPassword, history)) {
        throw new ValidationError('Cannot reuse a recent password');
      }

      const newHash = await hashPassword(newPassword);
      user.passwordHash = newHash;
      user.passwordHistory = [newHash, ...history].slice(0, 3);
      user.passwordChangedAt = new Date();
      user.failedLoginAttempts = 0;
      user.lockUntil = undefined;
      await user.save();

      authToken.consumedAt = new Date();
      await authToken.save();

      await revokeUserSessions(user._id.toString());

      await recordAuditEvent({
        organisationId: user.organisationId.toString(),
        actorUserId: user._id.toString(),
        actorRole: user.role,
        action: 'auth.password_reset_completed',
        resourceType: 'User',
        resourceId: user._id.toString(),
        outcome: 'success',
        ipAddress: req.ip,
      });

      sendSuccess(res, { reset: true });
    } catch (err) {
      next(err);
    }
  }
);

// 9. Change Password (Authenticated)
authRouter.post(
  '/change-password',
  authenticateSession,
  validateRequest({
    body: z.object({
      currentPassword: z.string().min(1),
      newPassword: PasswordPolicySchema,
    }),
  }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const { currentPassword, newPassword } = req.body as {
        currentPassword: string;
        newPassword: string;
      };

      const user = await UserModel.findById(principal.userId).select('+passwordHash +passwordHistory');
      if (!user || !user.passwordHash) {
        throw new NotFoundError('User');
      }

      if (!(await verifyPassword(user.passwordHash, currentPassword))) {
        throw new UnauthorizedError('Current password is incorrect');
      }

      const history = user.passwordHistory ?? [];
      if (await isPasswordReused(newPassword, history)) {
        throw new ValidationError('Cannot reuse a recent password');
      }

      const newHash = await hashPassword(newPassword);
      user.passwordHash = newHash;
      user.passwordHistory = [newHash, ...history].slice(0, 3);
      user.passwordChangedAt = new Date();
      await user.save();

      await revokeUserSessions(principal.userId, req.sessionID);

      await recordAuditEvent({
        organisationId: principal.organisationId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: 'auth.password_changed',
        resourceType: 'User',
        resourceId: principal.userId,
        outcome: 'success',
        ipAddress: req.ip,
      });

      sendSuccess(res, { changed: true });
    } catch (err) {
      next(err);
    }
  }
);

// 10. Active Sessions Management
authRouter.get('/sessions', authenticateSession, async (req, res, next) => {
  try {
    const sessions = await listUserSessions(req.principal!.userId, req.sessionID);
    sendSuccess(res, sessions);
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/sessions/:sessionId', authenticateSession, async (req, res, next) => {
  try {
    const revoked = await revokeSessionById(
      req.principal!.userId,
      String(req.params.sessionId)
    );
    if (!revoked) {
      throw new NotFoundError('Session', String(req.params.sessionId));
    }
    sendSuccess(res, { revoked: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/sessions/revoke-others', authenticateSession, async (req, res, next) => {
  try {
    const count = await revokeUserSessions(req.principal!.userId, req.sessionID);
    sendSuccess(res, { revokedCount: count });
  } catch (err) {
    next(err);
  }
});
