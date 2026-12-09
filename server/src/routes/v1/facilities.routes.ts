import { Router } from 'express';
import { z } from 'zod';
import {
  FacilityTypeSchema,
  ObjectIdStringSchema,
  OperatingStatusSchema,
  PaginationQuerySchema,
  StorageRequirementSchema,
} from '@medrelay/shared';
import { FacilityModel } from '../../models/Facility.model.js';
import { authenticateRequest, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { NotFoundError } from '../../utils/errors.js';
import { buildPaginationMeta, buildSortOption } from '../../utils/pagination.js';

export const facilitiesRouter = Router();
facilitiesRouter.use(authenticateRequest);

const FacilityFilterSchema = PaginationQuerySchema.extend({
  operatingStatus: OperatingStatusSchema.optional(),
  facilityType: FacilityTypeSchema.optional(),
});

const CreateFacilitySchema = z.object({
  name: z.string().trim().min(2).max(160),
  code: z.string().trim().min(2).max(32),
  facilityType: FacilityTypeSchema,
  operatingStatus: OperatingStatusSchema.default('operational'),
  address: z.object({
    line1: z.string().trim().min(1),
    line2: z.string().trim().optional(),
    city: z.string().trim().min(1),
    state: z.string().trim().min(1),
    postalCode: z.string().trim().min(1),
    country: z.string().trim().min(2),
  }),
  coordinates: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  storageCapacity: z.object({
    totalPallets: z.number().nonnegative(),
    ambientUnits: z.number().nonnegative().default(0),
    coldChainUnits: z.number().nonnegative().default(0),
    controlledUnits: z.number().nonnegative().default(0),
    utilizationPercent: z.number().min(0).max(100).default(0),
  }),
  supportedStorage: z.array(StorageRequirementSchema).min(1),
  leadTimeDaysDefault: z.number().int().min(0).max(90).default(3),
});

facilitiesRouter.get(
  '/',
  requirePermission('facility:read'),
  validateRequest({ query: FacilityFilterSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const query = req.query as unknown as z.infer<typeof FacilityFilterSchema>;

      const filter: Record<string, unknown> = { organisationId: principal.organisationId };
      if (principal.role !== 'SUPER_ADMIN' && principal.role !== 'NETWORK_ADMIN') {
        filter._id = { $in: principal.facilityIds };
      }
      if (query.operatingStatus) filter.operatingStatus = query.operatingStatus;
      if (query.facilityType) filter.facilityType = query.facilityType;

      const sort = buildSortOption(query.sortBy, query.sortOrder, ['name', 'code', 'createdAt'], 'name');
      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        FacilityModel.find(filter).sort(sort).skip(skip).limit(query.limit).lean(),
        FacilityModel.countDocuments(filter),
      ]);

      sendSuccess(res, items, 200, buildPaginationMeta(query, total));
    } catch (err) {
      next(err);
    }
  }
);

facilitiesRouter.post(
  '/',
  requirePermission('facility:write'),
  validateRequest({ body: CreateFacilitySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const facility = await FacilityModel.create({
        ...req.body,
        organisationId: principal.organisationId,
      });

      await recordAuditEvent({
        organisationId: principal.organisationId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: 'facility.created',
        resourceType: 'Facility',
        resourceId: facility._id.toString(),
        facilityId: facility._id.toString(),
        outcome: 'success',
        ipAddress: req.ip,
      });

      sendSuccess(res, facility, 201);
    } catch (err) {
      next(err);
    }
  }
);

facilitiesRouter.get(
  '/:id',
  requirePermission('facility:read'),
  validateRequest({ params: z.object({ id: ObjectIdStringSchema }) }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const facilityId = String(req.params.id);
      const facility = await FacilityModel.findOne({
        _id: facilityId,
        organisationId: principal.organisationId,
      }).lean();

      if (!facility) {
        throw new NotFoundError('Facility', facilityId);
      }

      sendSuccess(res, facility);
    } catch (err) {
      next(err);
    }
  }
);
