import { Router } from 'express';
import { z } from 'zod';
import {
  ObjectIdStringSchema,
  PaginationQuerySchema,
  TransferProposalStatusSchema,
} from '@medrelay/shared';
import { TransferProposalModel } from '../../models/TransferProposal.model.js';
import { authenticateRequest, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { transitionTransferProposal } from '../../services/transferWorkflow.service.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { buildPaginationMeta, buildSortOption } from '../../utils/pagination.js';

export const transfersRouter = Router();
transfersRouter.use(authenticateRequest);

const TransferFilterSchema = PaginationQuerySchema.extend({
  status: TransferProposalStatusSchema.optional(),
  facilityId: ObjectIdStringSchema.optional(),
  medicineId: ObjectIdStringSchema.optional(),
});

const CreateTransferSchema = z.object({
  medicineId: ObjectIdStringSchema,
  sourceFacilityId: ObjectIdStringSchema,
  destinationFacilityId: ObjectIdStringSchema,
  proposedQuantity: z.number().positive(),
  allocatedLots: z
    .array(
      z.object({
        lotId: ObjectIdStringSchema,
        batchNumber: z.string().min(1),
        quantity: z.number().positive(),
        expiryDate: z.string().datetime(),
      })
    )
    .min(1),
  estimatedDistanceKm: z.number().nonnegative(),
  estimatedTransitMinutes: z.number().nonnegative(),
  travelTimeSource: z.enum(['google_routes', 'simulated_haversine']).default('simulated_haversine'),
  donorPostTransferDaysOfCover: z.number().nonnegative(),
  recipientPostTransferDaysOfCover: z.number().nonnegative(),
  feasibilityScore: z.number().min(0).max(100),
  passedConstraints: z.array(z.string()).default([]),
  rejectedConstraints: z.array(z.string()).default([]),
  rationale: z.string().trim().min(5).max(1000),
  submitImmediately: z.boolean().default(true),
});

const TransitionBodySchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

transfersRouter.get(
  '/',
  requirePermission('transfer:read'),
  validateRequest({ query: TransferFilterSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const query = req.query as unknown as z.infer<typeof TransferFilterSchema>;

      const filter: Record<string, unknown> = { organisationId: principal.organisationId };
      if (query.status) filter.status = query.status;
      if (query.medicineId) filter.medicineId = query.medicineId;
      if (query.facilityId) {
        filter.$or = [
          { sourceFacilityId: query.facilityId },
          { destinationFacilityId: query.facilityId },
        ];
      }

      const sort = buildSortOption(
        query.sortBy,
        query.sortOrder,
        ['createdAt', 'feasibilityScore', 'status'],
        'createdAt'
      );
      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        TransferProposalModel.find(filter)
          .populate('sourceFacilityId', 'name code')
          .populate('destinationFacilityId', 'name code')
          .populate('medicineId', 'genericName strength sku')
          .sort(sort)
          .skip(skip)
          .limit(query.limit)
          .lean(),
        TransferProposalModel.countDocuments(filter),
      ]);

      sendSuccess(res, items, 200, buildPaginationMeta(query, total));
    } catch (err) {
      next(err);
    }
  }
);

transfersRouter.post(
  '/',
  requirePermission('transfer:propose'),
  validateRequest({ body: CreateTransferSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const idempotencyKey = req.header('idempotency-key')?.trim();
      if (idempotencyKey) {
        const existing = await TransferProposalModel.findOne({
          organisationId: principal.organisationId,
          idempotencyKey,
        }).lean();
        if (existing) {
          sendSuccess(res, existing, 200);
          return;
        }
      }

      const { submitImmediately, allocatedLots, ...rest } = req.body as z.infer<
        typeof CreateTransferSchema
      >;

      const proposal = await TransferProposalModel.create({
        ...rest,
        organisationId: principal.organisationId,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        allocatedLotIds: allocatedLots.map((l) => l.lotId),
        allocatedLots: allocatedLots.map((l) => ({
          ...l,
          expiryDate: new Date(l.expiryDate),
        })),
        status: submitImmediately ? 'pending_approval' : 'draft',
        proposedByUserId: principal.userId,
      });

      await recordAuditEvent({
        organisationId: principal.organisationId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: 'transfer_proposal.created',
        resourceType: 'TransferProposal',
        resourceId: proposal._id.toString(),
        facilityId: proposal.destinationFacilityId.toString(),
        outcome: 'success',
        ipAddress: req.ip,
        metadata: { status: proposal.status, proposedQuantity: proposal.proposedQuantity },
      });

      sendSuccess(res, proposal, 201);
    } catch (err) {
      next(err);
    }
  }
);

const IdParamSchema = z.object({ id: ObjectIdStringSchema });

transfersRouter.post(
  '/:id/submit',
  requirePermission('transfer:propose'),
  validateRequest({ params: IdParamSchema, body: TransitionBodySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const updated = await transitionTransferProposal({
        proposalId: String(req.params.id),
        targetStatus: 'pending_approval',
        actor: {
          userId: principal.userId,
          role: principal.role,
          organisationId: principal.organisationId,
          ipAddress: req.ip,
        },
        reason: req.body.reason,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

transfersRouter.post(
  '/:id/approve',
  requirePermission('transfer:approve'),
  validateRequest({ params: IdParamSchema, body: TransitionBodySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const updated = await transitionTransferProposal({
        proposalId: String(req.params.id),
        targetStatus: 'approved',
        actor: {
          userId: principal.userId,
          role: principal.role,
          organisationId: principal.organisationId,
          ipAddress: req.ip,
        },
        reason: req.body.reason,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

transfersRouter.post(
  '/:id/reject',
  requirePermission('transfer:approve'),
  validateRequest({ params: IdParamSchema, body: TransitionBodySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const updated = await transitionTransferProposal({
        proposalId: String(req.params.id),
        targetStatus: 'rejected',
        actor: {
          userId: principal.userId,
          role: principal.role,
          organisationId: principal.organisationId,
          ipAddress: req.ip,
        },
        reason: req.body.reason,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

transfersRouter.post(
  '/:id/fulfill',
  requirePermission('transfer:execute'),
  validateRequest({ params: IdParamSchema, body: TransitionBodySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const updated = await transitionTransferProposal({
        proposalId: String(req.params.id),
        targetStatus: 'fulfilled',
        actor: {
          userId: principal.userId,
          role: principal.role,
          organisationId: principal.organisationId,
          ipAddress: req.ip,
        },
        reason: req.body.reason,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

transfersRouter.post(
  '/:id/cancel',
  requirePermission('transfer:propose'),
  validateRequest({ params: IdParamSchema, body: TransitionBodySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const updated = await transitionTransferProposal({
        proposalId: String(req.params.id),
        targetStatus: 'cancelled',
        actor: {
          userId: principal.userId,
          role: principal.role,
          organisationId: principal.organisationId,
          ipAddress: req.ip,
        },
        reason: req.body.reason,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);
