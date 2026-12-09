import { Router } from 'express';
import { z } from 'zod';
import { ObjectIdStringSchema, PaginationQuerySchema } from '@medrelay/shared';
import { DailyConsumptionModel } from '../../models/DailyConsumption.model.js';
import {
  assertFacilityAccess,
  authenticateRequest,
  buildScopedFacilityFilter,
  requirePermission,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { buildPaginationMeta, buildSortOption } from '../../utils/pagination.js';

export const consumptionRouter = Router();
consumptionRouter.use(authenticateRequest);

const ConsumptionFilterSchema = PaginationQuerySchema.extend({
  facilityId: ObjectIdStringSchema.optional(),
  medicineId: ObjectIdStringSchema.optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
});

const RecordConsumptionSchema = z.object({
  facilityId: ObjectIdStringSchema,
  medicineId: ObjectIdStringSchema,
  date: z.string().datetime(),
  quantityDispensed: z.number().nonnegative(),
  quantityWasted: z.number().nonnegative().default(0),
  patientEncounters: z.number().int().nonnegative().default(0),
  isOutlier: z.boolean().default(false),
  notes: z.string().trim().max(300).optional(),
});

consumptionRouter.get(
  '/',
  requirePermission('inventory:read'),
  validateRequest({ query: ConsumptionFilterSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const query = req.query as unknown as z.infer<typeof ConsumptionFilterSchema>;

      const filter: Record<string, unknown> = { organisationId: principal.organisationId };
      const scopedFacility = buildScopedFacilityFilter(principal, query.facilityId);
      if (scopedFacility !== undefined) {
        filter.facilityId = scopedFacility;
      }
      if (query.medicineId) filter.medicineId = query.medicineId;
      if (query.fromDate || query.toDate) {
        const dateFilter: Record<string, Date> = {};
        if (query.fromDate) dateFilter.$gte = new Date(query.fromDate);
        if (query.toDate) dateFilter.$lte = new Date(query.toDate);
        filter.date = dateFilter;
      }

      const sort = buildSortOption(query.sortBy, query.sortOrder, ['date', 'quantityDispensed'], 'date');
      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        DailyConsumptionModel.find(filter).sort(sort).skip(skip).limit(query.limit).lean(),
        DailyConsumptionModel.countDocuments(filter),
      ]);

      sendSuccess(res, items, 200, buildPaginationMeta(query, total));
    } catch (err) {
      next(err);
    }
  }
);

consumptionRouter.post(
  '/',
  requirePermission('consumption:write'),
  validateRequest({ body: RecordConsumptionSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      assertFacilityAccess(principal, req.body.facilityId);
      const record = await DailyConsumptionModel.findOneAndUpdate(
        {
          organisationId: principal.organisationId,
          facilityId: req.body.facilityId,
          medicineId: req.body.medicineId,
          date: new Date(req.body.date),
        },
        {
          $set: {
            quantityDispensed: req.body.quantityDispensed,
            quantityWasted: req.body.quantityWasted,
            patientEncounters: req.body.patientEncounters,
            isOutlier: req.body.isOutlier,
            notes: req.body.notes,
          },
        },
        { upsert: true, new: true, runValidators: true }
      );
      sendSuccess(res, record, 201);
    } catch (err) {
      next(err);
    }
  }
);
