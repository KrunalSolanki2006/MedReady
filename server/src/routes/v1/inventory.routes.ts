import { Router } from 'express';
import { z } from 'zod';
import {
  LotStatusSchema,
  ObjectIdStringSchema,
  PaginationQuerySchema,
  StorageRequirementSchema,
} from '@medrelay/shared';
import { InventoryLotModel } from '../../models/InventoryLot.model.js';
import {
  assertFacilityAccess,
  authenticateRequest,
  buildScopedFacilityFilter,
  requirePermission,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { NotFoundError } from '../../utils/errors.js';
import { buildPaginationMeta, buildSortOption } from '../../utils/pagination.js';

export const inventoryRouter = Router();
inventoryRouter.use(authenticateRequest);

const LotFilterSchema = PaginationQuerySchema.extend({
  facilityId: ObjectIdStringSchema.optional(),
  medicineId: ObjectIdStringSchema.optional(),
  status: LotStatusSchema.optional(),
});

const CreateLotSchema = z.object({
  facilityId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  batchNumber: z.string().trim().min(1).max(80),
  initialQuantity: z.number().positive(),
  currentQuantity: z.number().nonnegative(),
  reservedQuantity: z.number().nonnegative().default(0),
  quarantinedQuantity: z.number().nonnegative().default(0),
  unitOfMeasurement: z.string().trim().min(1).max(32),
  manufacturingDate: z.string().datetime(),
  expiryDate: z.string().datetime(),
  storageRequirement: StorageRequirementSchema,
  status: LotStatusSchema.default('available'),
});

const UpdateLotSchema = z.object({
  currentQuantity: z.number().nonnegative().optional(),
  reservedQuantity: z.number().nonnegative().optional(),
  quarantinedQuantity: z.number().nonnegative().optional(),
  status: LotStatusSchema.optional(),
});

inventoryRouter.get(
  '/',
  requirePermission('inventory:read'),
  validateRequest({ query: LotFilterSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const query = req.query as unknown as z.infer<typeof LotFilterSchema>;

      const filter: Record<string, unknown> = { organisationId: principal.organisationId };
      const scopedFacility = buildScopedFacilityFilter(principal, query.facilityId);
      if (scopedFacility !== undefined) {
        filter.facilityId = scopedFacility;
      }

      if (query.medicineId) filter.medicineId = query.medicineId;
      if (query.status) filter.status = query.status;

      const sort = buildSortOption(
        query.sortBy,
        query.sortOrder,
        ['expiryDate', 'currentQuantity', 'createdAt'],
        'expiryDate'
      );
      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        InventoryLotModel.find(filter)
          .populate('facilityId', 'name code')
          .populate('medicineId', 'genericName strength sku')
          .sort(sort)
          .skip(skip)
          .limit(query.limit)
          .lean(),
        InventoryLotModel.countDocuments(filter),
      ]);

      sendSuccess(res, items, 200, buildPaginationMeta(query, total));
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.post(
  '/',
  requirePermission('inventory:write'),
  validateRequest({ body: CreateLotSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      assertFacilityAccess(principal, req.body.facilityId);
      const lot = await InventoryLotModel.create({
        ...req.body,
        organisationId: principal.organisationId,
      });

      await recordAuditEvent({
        organisationId: principal.organisationId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: 'inventory_lot.created',
        resourceType: 'InventoryLot',
        resourceId: lot._id.toString(),
        facilityId: lot.facilityId.toString(),
        outcome: 'success',
        ipAddress: req.ip,
      });

      sendSuccess(res, lot, 201);
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.patch(
  '/:id',
  requirePermission('inventory:write'),
  validateRequest({
    params: z.object({ id: ObjectIdStringSchema }),
    body: UpdateLotSchema,
  }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const lotId = String(req.params.id);
      const existing = await InventoryLotModel.findOne({
        _id: lotId,
        organisationId: principal.organisationId,
      }).lean();
      if (!existing) throw new NotFoundError('InventoryLot', lotId);
      assertFacilityAccess(principal, existing.facilityId.toString());

      const updated = await InventoryLotModel.findOneAndUpdate(
        { _id: lotId, organisationId: principal.organisationId },
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!updated) throw new NotFoundError('InventoryLot', lotId);

      await recordAuditEvent({
        organisationId: principal.organisationId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: 'inventory_lot.updated',
        resourceType: 'InventoryLot',
        resourceId: updated._id.toString(),
        facilityId: updated.facilityId.toString(),
        outcome: 'success',
        ipAddress: req.ip,
        metadata: { updates: req.body },
      });

      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);
