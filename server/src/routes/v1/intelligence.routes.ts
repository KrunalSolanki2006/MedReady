import { Router } from 'express';
import { z } from 'zod';
import { AIDecisionBriefRequestSchema, ObjectIdStringSchema } from '@medrelay/shared';
import { generateStructuredDecisionExplanation } from '../../services/geminiExplanation.service.js';
import {
  assertFacilityAccess,
  authenticateRequest,
  buildScopedFacilityFilter,
  isNetworkWideRole,
  requirePermission,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { ProcurementProposalModel } from '../../models/ProcurementProposal.model.js';
import { TransferProposalModel } from '../../models/TransferProposal.model.js';
import { recordAuditEvent } from '../../services/audit.service.js';
import { runNetworkIntelligence } from '../../services/intelligence.service.js';
import { sendSuccess } from '../../utils/apiResponse.js';

const IntelligenceQuerySchema = z.object({
  facilityId: ObjectIdStringSchema.optional(),
  medicineId: ObjectIdStringSchema.optional(),
});

export const dashboardRouter = Router();
dashboardRouter.use(authenticateRequest);
dashboardRouter.get(
  '/summary',
  requirePermission('forecast:read'),
  validateRequest({ query: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const q = req.query as unknown as z.infer<typeof IntelligenceQuerySchema>;
      if (q.facilityId) assertFacilityAccess(principal, q.facilityId);
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: q.facilityId,
        medicineId: q.medicineId,
      });

      const scopedForecasts = isNetworkWideRole(principal.role)
        ? bundle.forecasts
        : bundle.forecasts.filter((f) => principal.facilityIds.includes(f.facilityId));
      const scopedProcurement = isNetworkWideRole(principal.role)
        ? bundle.procurement
        : bundle.procurement.filter((p) => principal.facilityIds.includes(p.facilityId));
      const scopedDecisions = isNetworkWideRole(principal.role)
        ? bundle.decisions
        : bundle.decisions.filter((d) => !d.facilityId || principal.facilityIds.includes(d.facilityId));

      const criticalStockouts = scopedForecasts.filter(
        (f) => f.simulation.riskLevel === 'critical'
      ).length;
      const highRiskStockouts = scopedForecasts.filter(
        (f) => f.simulation.riskLevel === 'high'
      ).length;

      sendSuccess(res, {
        generatedAt: bundle.generatedAt,
        kpis: {
          evaluatedFacilityMedicines: scopedForecasts.length,
          criticalStockouts,
          highRiskStockouts,
          expiryValueAtRiskUsd: bundle.expiry.summary.totalValueAtRiskUsd,
          expiringWithin30DaysQuantity: bundle.expiry.summary.expiringWithin30DaysQuantity,
          feasibleRedistributions: bundle.redistribution.recommendations.length,
          procurementItemsRequired: scopedProcurement.filter((p) => p.recommendedQuantity > 0).length,
          topPriorityDecisions: scopedDecisions.slice(0, 5).length,
        },
        topDecisions: scopedDecisions.slice(0, 5),
      });
    } catch (err) {
      next(err);
    }
  }
);

export const forecastsRouter = Router();
forecastsRouter.use(authenticateRequest);
forecastsRouter.get(
  '/',
  requirePermission('forecast:read'),
  validateRequest({ query: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const q = req.query as unknown as z.infer<typeof IntelligenceQuerySchema>;
      if (q.facilityId) assertFacilityAccess(principal, q.facilityId);
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: q.facilityId,
        medicineId: q.medicineId,
      });
      const forecasts = isNetworkWideRole(principal.role)
        ? bundle.forecasts
        : bundle.forecasts.filter((f) => principal.facilityIds.includes(f.facilityId));
      sendSuccess(res, forecasts);
    } catch (err) {
      next(err);
    }
  }
);

forecastsRouter.post(
  '/run',
  requirePermission('forecast:run'),
  validateRequest({ body: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const body = req.body as z.infer<typeof IntelligenceQuerySchema>;
      if (body.facilityId) assertFacilityAccess(principal, body.facilityId);
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: body.facilityId,
        medicineId: body.medicineId,
        persistSnapshots: true,
      });

      await recordAuditEvent({
        organisationId: principal.organisationId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: 'forecast.run',
        resourceType: 'ForecastSnapshot',
        outcome: 'success',
        ipAddress: req.ip,
        metadata: { snapshotCount: bundle.forecasts.length },
      });

      sendSuccess(res, {
        generatedAt: bundle.generatedAt,
        snapshotCount: bundle.forecasts.length,
        forecasts: bundle.forecasts,
      });
    } catch (err) {
      next(err);
    }
  }
);

export const expiryRouter = Router();
expiryRouter.use(authenticateRequest);
expiryRouter.get(
  '/',
  requirePermission('inventory:read'),
  validateRequest({ query: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const q = req.query as unknown as z.infer<typeof IntelligenceQuerySchema>;
      if (q.facilityId) assertFacilityAccess(principal, q.facilityId);
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: q.facilityId,
        medicineId: q.medicineId,
      });
      if (isNetworkWideRole(principal.role)) {
        sendSuccess(res, bundle.expiry);
        return;
      }
      sendSuccess(res, {
        ...bundle.expiry,
        lots: bundle.expiry.lots.filter((l) => principal.facilityIds.includes(l.facilityId)),
      });
    } catch (err) {
      next(err);
    }
  }
);

export const redistributionRouter = Router();
redistributionRouter.use(authenticateRequest);
redistributionRouter.get(
  '/candidates',
  requirePermission('transfer:read'),
  validateRequest({ query: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const q = req.query as unknown as z.infer<typeof IntelligenceQuerySchema>;
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: q.facilityId,
        medicineId: q.medicineId,
      });
      sendSuccess(res, bundle.redistribution);
    } catch (err) {
      next(err);
    }
  }
);

redistributionRouter.post(
  '/propose',
  requirePermission('transfer:propose'),
  validateRequest({ body: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const body = req.body as z.infer<typeof IntelligenceQuerySchema>;
      if (body.facilityId) assertFacilityAccess(principal, body.facilityId);
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: body.facilityId,
        medicineId: body.medicineId,
      });

      if (bundle.redistribution.recommendations.length === 0) {
        sendSuccess(res, { createdCount: 0, proposals: [] });
        return;
      }

      const proposals = await TransferProposalModel.insertMany(
        bundle.redistribution.recommendations.map((r) => ({
          organisationId: principal.organisationId,
          medicineId: r.medicineId,
          sourceFacilityId: r.donorFacilityId,
          destinationFacilityId: r.recipientFacilityId,
          proposedQuantity: r.recommendedQuantity,
          allocatedLotIds: r.allocatedLots.map((l) => l.lotId),
          allocatedLots: r.allocatedLots.map((l) => ({
            ...l,
            expiryDate: new Date(l.expiryDate),
          })),
          estimatedDistanceKm: r.estimatedDistanceKm,
          estimatedTransitMinutes: r.estimatedTransitMinutes,
          travelTimeSource: r.travelTimeSource,
          routePolyline: r.routePolyline,
          donorPostTransferDaysOfCover: r.donorPostTransferDaysOfCover,
          recipientPostTransferDaysOfCover: r.recipientPostTransferDaysOfCover,
          feasibilityScore: r.recommendationScore,
          passedConstraints: r.passedConstraints,
          rejectedConstraints: r.rejectedConstraints,
          rationale: r.explanation,
          status: 'pending_approval',
          proposedByUserId: principal.userId,
        }))
      );

      sendSuccess(res, { createdCount: proposals.length, proposals }, 201);
    } catch (err) {
      next(err);
    }
  }
);

export const procurementRouter = Router();
procurementRouter.use(authenticateRequest);

procurementRouter.get(
  '/',
  requirePermission('procurement:read'),
  validateRequest({ query: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const q = req.query as unknown as z.infer<typeof IntelligenceQuerySchema>;
      if (q.facilityId) assertFacilityAccess(principal, q.facilityId);
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: q.facilityId,
        medicineId: q.medicineId,
      });
      const procurement = isNetworkWideRole(principal.role)
        ? bundle.procurement
        : bundle.procurement.filter((p) => principal.facilityIds.includes(p.facilityId));
      sendSuccess(res, procurement);
    } catch (err) {
      next(err);
    }
  }
);

procurementRouter.post(
  '/generate',
  requirePermission('procurement:propose'),
  validateRequest({ body: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const body = req.body as z.infer<typeof IntelligenceQuerySchema>;
      if (body.facilityId) assertFacilityAccess(principal, body.facilityId);
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: body.facilityId,
        medicineId: body.medicineId,
      });

      const actionable = bundle.procurement.filter((p) => p.recommendedQuantity > 0);
      if (actionable.length === 0) {
        sendSuccess(res, { createdCount: 0, proposals: [] });
        return;
      }

      const proposals = await ProcurementProposalModel.insertMany(
        actionable.map((p) => ({
          organisationId: principal.organisationId,
          facilityId: p.facilityId,
          medicineId: p.medicineId,
          recommendedQuantity: p.recommendedQuantity,
          netShortfallAfterTransfers: p.netShortfallAfterTransfers,
          currentUsableStock: p.currentUsableStock,
          projectedStockAtLeadTime: p.projectedStockAtLeadTime,
          supplierLeadTimeDays: p.supplierLeadTimeDays,
          targetStock: p.targetStock,
          estimatedShortageAvoided: p.estimatedShortageAvoided,
          estimatedCostUsd: p.estimatedCostUsd,
          urgency: p.urgency,
          orderByDate: new Date(p.suggestedOrderDate),
          expectedDeliveryDate: new Date(p.expectedDeliveryDate),
          rationale: p.reason,
          status: 'recommended',
          createdByUserId: principal.userId,
        }))
      );

      sendSuccess(res, { createdCount: proposals.length, proposals }, 201);
    } catch (err) {
      next(err);
    }
  }
);

procurementRouter.get(
  '/proposals',
  requirePermission('procurement:read'),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const filter: Record<string, unknown> = { organisationId: principal.organisationId };
      const scopedFacility = buildScopedFacilityFilter(principal);
      if (scopedFacility !== undefined) {
        filter.facilityId = scopedFacility;
      }
      const proposals = await ProcurementProposalModel.find(filter)
        .populate('facilityId', 'name code')
        .populate('medicineId', 'genericName strength sku')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      sendSuccess(res, proposals);
    } catch (err) {
      next(err);
    }
  }
);

procurementRouter.patch(
  '/proposals/:id/status',
  requirePermission('procurement:approve'),
  validateRequest({
    params: z.object({ id: ObjectIdStringSchema }),
    body: z.object({
      status: z.enum(['approved', 'rejected', 'ordered', 'fulfilled']),
      reason: z.string().trim().max(500).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const proposalId = String(req.params.id);
      const existing = await ProcurementProposalModel.findOne({
        _id: proposalId,
        organisationId: principal.organisationId,
      }).lean();
      if (!existing) {
        sendSuccess(res, null, 404);
        return;
      }
      assertFacilityAccess(principal, existing.facilityId.toString());

      const updated = await ProcurementProposalModel.findOneAndUpdate(
        { _id: proposalId, organisationId: principal.organisationId },
        {
          $set: {
            status: req.body.status,
            approvedByUserId: principal.userId,
            approvedAt: new Date(),
          },
        },
        { new: true }
      );
      if (!updated) {
        sendSuccess(res, null, 404);
        return;
      }

      await recordAuditEvent({
        organisationId: principal.organisationId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        action: `procurement_proposal.${req.body.status}`,
        resourceType: 'ProcurementProposal',
        resourceId: updated._id.toString(),
        facilityId: updated.facilityId.toString(),
        outcome: 'success',
        ipAddress: req.ip,
        metadata: { reason: req.body.reason },
      });

      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

export const decisionsRouter = Router();
decisionsRouter.use(authenticateRequest);
decisionsRouter.get(
  '/',
  requirePermission('ai_decision:read'),
  validateRequest({ query: IntelligenceQuerySchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const q = req.query as unknown as z.infer<typeof IntelligenceQuerySchema>;
      if (q.facilityId) assertFacilityAccess(principal, q.facilityId);
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: q.facilityId,
        medicineId: q.medicineId,
      });
      const decisions = isNetworkWideRole(principal.role)
        ? bundle.decisions
        : bundle.decisions.filter((d) => !d.facilityId || principal.facilityIds.includes(d.facilityId));
      sendSuccess(res, {
        generatedAt: bundle.generatedAt,
        decisions,
      });
    } catch (err) {
      next(err);
    }
  }
);

decisionsRouter.post(
  '/ai-brief',
  requirePermission('ai_decision:generate'),
  validateRequest({ body: AIDecisionBriefRequestSchema }),
  async (req, res, next) => {
    try {
      const principal = req.principal!;
      const body = req.body as z.infer<typeof AIDecisionBriefRequestSchema>;
      const bundle = await runNetworkIntelligence({
        organisationId: principal.organisationId,
        facilityId: body.facilityId,
        medicineId: body.medicineId,
      });

      const structured = await generateStructuredDecisionExplanation({
        decisions: bundle.decisions,
        question: body.question,
      });

      sendSuccess(res, structured);
    } catch (err) {
      next(err);
    }
  }
);
