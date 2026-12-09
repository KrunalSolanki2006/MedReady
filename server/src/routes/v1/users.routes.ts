import { Router } from 'express';
import { z } from 'zod';
import {
  INVITABLE_ROLES,
  ObjectIdStringSchema,
  UserRoleSchema,
  UserStatusSchema,
} from '@medrelay/shared';
import { revokeUserSessions } from '../../config/session.js';
import { authenticateSession, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { UserModel } from '../../models/User.model.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';

export const usersRouter = Router();
usersRouter.use(authenticateSession);

usersRouter.get('/', requirePermission('user:manage'), async (req, res, next) => {
  try {
    const principal = req.principal!;
    const filter =
      principal.role === 'SUPER_ADMIN' ? {} : { organisationId: principal.organisationId };
    const users = await UserModel.find(filter)
      .select('-passwordHash -passwordHistory')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, users);
  } catch (err) {
    next(err);
  }
});

const UpdateUserSchema = z.object({
  role: UserRoleSchema.optional(),
  facilityIds: z.array(ObjectIdStringSchema).optional(),
  status: UserStatusSchema.optional(),
});

usersRouter.patch(
  '/:id',
  requirePermission('user:manage'),
  validateRequest({
    params: z.object({ id: ObjectIdStringSchema }),
    body: UpdateUserSchema,
  }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const userId = String(req.params.id);
      const body = req.body as z.infer<typeof UpdateUserSchema>;

      if (body.role && !INVITABLE_ROLES.includes(body.role) && principal.role !== 'SUPER_ADMIN') {
        throw new ForbiddenError('Only SUPER_ADMIN may assign SUPER_ADMIN role');
      }

      const filter =
        principal.role === 'SUPER_ADMIN'
          ? { _id: userId }
          : { _id: userId, organisationId: principal.organisationId };

      const targetUser = await UserModel.findOne(filter);
      if (!targetUser) throw new NotFoundError('User', userId);

      const previousRole = targetUser.role;
      const previousStatus = targetUser.status;

      if (body.role) targetUser.role = body.role;
      if (body.facilityIds) targetUser.facilityIds = body.facilityIds as never;
      if (body.status) targetUser.status = body.status;
      await targetUser.save();

      // Revoke active sessions if account disabled or role changed
      if (
        (body.status && body.status !== 'ACTIVE') ||
        (body.role && body.role !== previousRole)
      ) {
        await revokeUserSessions(targetUser._id.toString());
      }

      await recordAuditEvent({
        organisationId: targetUser.organisationId.toString(),
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: 'user.updated',
        resourceType: 'User',
        resourceId: targetUser._id.toString(),
        outcome: 'success',
        ipAddress: req.ip,
        metadata: {
          before: { role: previousRole, status: previousStatus },
          after: { role: targetUser.role, status: targetUser.status },
        },
      });

      const safeUser = await UserModel.findById(targetUser._id)
        .select('-passwordHash -passwordHistory')
        .lean();
      sendSuccess(res, safeUser);
    } catch (err) {
      next(err);
    }
  }
);
