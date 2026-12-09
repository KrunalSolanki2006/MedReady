import { Router } from 'express';
import { z } from 'zod';
import {
  DosageFormSchema,
  MedicineCriticalitySchema,
  ObjectIdStringSchema,
  PaginationQuerySchema,
  ReorderConfigSchema,
  StorageRequirementSchema,
} from '@medrelay/shared';
import { MedicineModel } from '../../models/Medicine.model.js';
import { authenticateRequest, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { NotFoundError } from '../../utils/errors.js';
import { buildPaginationMeta, buildSortOption } from '../../utils/pagination.js';

export const medicinesRouter = Router();
medicinesRouter.use(authenticateRequest);

const MedicineFilterSchema = PaginationQuerySchema.extend({
  criticality: MedicineCriticalitySchema.optional(),
  storageRequirement: StorageRequirementSchema.optional(),
  search: z.string().trim().max(100).optional(),
});

const CreateMedicineSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  genericName: z.string().trim().min(2).max(160),
  brandName: z.string().trim().max(160).optional(),
  strength: z.string().trim().min(1).max(64),
  dosageForm: DosageFormSchema,
  unit: z.string().trim().min(1).max(32),
  therapeuticCategory: z.string().trim().min(2).max(120),
  criticality: MedicineCriticalitySchema,
  storageRequirement: StorageRequirementSchema,
  reorderConfig: ReorderConfigSchema,
  unitCostUsd: z.number().nonnegative().default(0),
});

medicinesRouter.get(
  '/',
  requirePermission('medicine:read'),
  validateRequest({ query: MedicineFilterSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const query = req.query as unknown as z.infer<typeof MedicineFilterSchema>;

      const filter: Record<string, unknown> = {
        organisationId: principal.organisationId,
        isActive: true,
      };
      if (query.criticality) filter.criticality = query.criticality;
      if (query.storageRequirement) filter.storageRequirement = query.storageRequirement;
      if (query.search) {
        const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { genericName: { $regex: escaped, $options: 'i' } },
          { sku: { $regex: escaped, $options: 'i' } },
          { therapeuticCategory: { $regex: escaped, $options: 'i' } },
        ];
      }

      const sort = buildSortOption(
        query.sortBy,
        query.sortOrder,
        ['genericName', 'criticality', 'sku', 'createdAt'],
        'genericName'
      );
      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        MedicineModel.find(filter).sort(sort).skip(skip).limit(query.limit).lean(),
        MedicineModel.countDocuments(filter),
      ]);

      sendSuccess(res, items, 200, buildPaginationMeta(query, total));
    } catch (err) {
      next(err);
    }
  }
);

medicinesRouter.post(
  '/',
  requirePermission('medicine:write'),
  validateRequest({ body: CreateMedicineSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const med = await MedicineModel.create({
        ...req.body,
        organisationId: principal.organisationId,
      });
      sendSuccess(res, med, 201);
    } catch (err) {
      next(err);
    }
  }
);

medicinesRouter.get(
  '/:id',
  requirePermission('medicine:read'),
  validateRequest({ params: z.object({ id: ObjectIdStringSchema }) }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const medId = String(req.params.id);
      const med = await MedicineModel.findOne({
        _id: medId,
        organisationId: principal.organisationId,
      }).lean();
      if (!med) throw new NotFoundError('Medicine', medId);
      sendSuccess(res, med);
    } catch (err) {
      next(err);
    }
  }
);
