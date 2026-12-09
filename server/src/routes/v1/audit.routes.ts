import { Router } from 'express';
import { z } from 'zod';
import { ObjectIdStringSchema, PaginationQuerySchema } from '@medrelay/shared';
import { AuditEventModel } from '../../models/AuditEvent.model.js';
import { authenticateRequest, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { buildPaginationMeta, buildSortOption } from '../../utils/pagination.js';

export const auditRouter = Router();
auditRouter.use(authenticateRequest);

const AuditFilterSchema = PaginationQuerySchema.extend({
  resourceType: z.string().trim().max(80).optional(),
  facilityId: ObjectIdStringSchema.optional(),
});

auditRouter.get(
  '/',
  requirePermission('audit:read'),
  validateRequest({ query: AuditFilterSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const query = req.query as unknown as z.infer<typeof AuditFilterSchema>;

      const filter: Record<string, unknown> = { organisationId: principal.organisationId };
      if (query.resourceType) filter.resourceType = query.resourceType;
      if (query.facilityId) filter.facilityId = query.facilityId;

      const sort = buildSortOption(query.sortBy, query.sortOrder, ['createdAt'], 'createdAt');
      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        AuditEventModel.find(filter).sort(sort).skip(skip).limit(query.limit).lean(),
        AuditEventModel.countDocuments(filter),
      ]);

      sendSuccess(res, items, 200, buildPaginationMeta(query, total));
    } catch (err) {
      next(err);
    }
  }
);
