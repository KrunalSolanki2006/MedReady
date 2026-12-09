import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '@medrelay/shared';
import { createApp } from '../app.js';
import { AuditEventModel } from '../models/AuditEvent.model.js';
import { InventoryLotModel, TransferProposalModel } from '../models/index.js';
import { UserModel } from '../models/User.model.js';
import * as intelligenceService from '../services/intelligence.service.js';
import { hashPassword } from '../services/password.service.js';
import { transitionTransferProposal } from '../services/transferWorkflow.service.js';

const ORG_1 = '65a000000000000000000001';
const FAC_A = '65b000000000000000000001';
const FAC_B = '65b000000000000000000002';
const LOT_B = '65d000000000000000000002';
const PROP_1 = '65f000000000000000000001';
const USER_1 = '65e000000000000000000001';
const VALID_PASS = 'MedRelay!2026Strong';

describe('Transfer Workflow State Transitions & Intelligence Facility Scoping', () => {
  const app = createApp();

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuditEventModel, 'create').mockResolvedValue({} as never);
  });

  it('reserves lot stock atomically on approval and rolls back on concurrent conflict', async () => {
    const proposalDoc = {
      _id: { toString: () => PROP_1 },
      organisationId: ORG_1,
      medicineId: '65c000000000000000000001',
      sourceFacilityId: FAC_B,
      destinationFacilityId: { toString: () => FAC_A },
      proposedQuantity: 25,
      status: 'pending_approval' as const,
      version: 1,
      allocatedLots: [
        {
          lotId: { toString: () => LOT_B },
          batchNumber: 'LOT-B1',
          quantity: 25,
          expiryDate: new Date(Date.now() + 86_400_000 * 90),
        },
      ],
    };

    vi.spyOn(TransferProposalModel, 'findOne').mockResolvedValue(proposalDoc as never);
    const lotReserveSpy = vi
      .spyOn(InventoryLotModel, 'findOneAndUpdate')
      .mockResolvedValueOnce({ _id: LOT_B, reservedQuantity: 25 } as never);
    vi.spyOn(TransferProposalModel, 'findOneAndUpdate').mockResolvedValue({
      ...proposalDoc,
      status: 'approved',
      version: 2,
    } as never);

    const approved = await transitionTransferProposal({
      proposalId: PROP_1,
      targetStatus: 'approved',
      actor: { userId: USER_1, role: 'SUPPLY_REVIEWER', organisationId: ORG_1 },
      reason: 'Approved for Facility A stockout prevention',
    });

    expect(approved.status).toBe('approved');
    expect(approved.version).toBe(2);
    expect(lotReserveSpy).toHaveBeenCalledTimes(1);

    // Concurrent conflict when donor lot no longer has sufficient unreserved stock
    vi.spyOn(InventoryLotModel, 'findOneAndUpdate').mockResolvedValueOnce(null as never);
    await expect(
      transitionTransferProposal({
        proposalId: PROP_1,
        targetStatus: 'approved',
        actor: { userId: USER_1, role: 'SUPPLY_REVIEWER', organisationId: ORG_1 },
      })
    ).rejects.toThrow(/Concurrent allocation conflict/i);
  });

  it('releases reserved stock on cancellation and rejects invalid transitions', async () => {
    const approvedDoc = {
      _id: { toString: () => PROP_1 },
      organisationId: ORG_1,
      destinationFacilityId: { toString: () => FAC_A },
      proposedQuantity: 25,
      status: 'approved' as const,
      version: 2,
      allocatedLots: [
        {
          lotId: { toString: () => LOT_B },
          batchNumber: 'LOT-B1',
          quantity: 25,
          expiryDate: new Date(Date.now() + 86_400_000 * 90),
        },
      ],
    };

    vi.spyOn(TransferProposalModel, 'findOne').mockResolvedValue(approvedDoc as never);
    const releaseSpy = vi
      .spyOn(InventoryLotModel, 'updateOne')
      .mockResolvedValue({ modifiedCount: 1 } as never);
    vi.spyOn(TransferProposalModel, 'findOneAndUpdate').mockResolvedValue({
      ...approvedDoc,
      status: 'cancelled',
      version: 3,
    } as never);

    const cancelled = await transitionTransferProposal({
      proposalId: PROP_1,
      targetStatus: 'cancelled',
      actor: { userId: USER_1, role: 'SUPPLY_REVIEWER', organisationId: ORG_1 },
      reason: 'Cancelled due to road closure',
    });

    expect(cancelled.status).toBe('cancelled');
    expect(releaseSpy).toHaveBeenCalledWith(
      { _id: { toString: expect.any(Function) }, reservedQuantity: { $gte: 25 } },
      { $inc: { reservedQuantity: -25 } }
    );

    // Invalid transition from rejected -> approved
    vi.spyOn(TransferProposalModel, 'findOne').mockResolvedValue({
      ...approvedDoc,
      status: 'rejected',
    } as never);
    await expect(
      transitionTransferProposal({
        proposalId: PROP_1,
        targetStatus: 'approved',
        actor: { userId: USER_1, role: 'SUPPLY_REVIEWER', organisationId: ORG_1 },
      })
    ).rejects.toThrow(/Invalid transfer state transition/i);
  });

  it('enforces facility scoping across intelligence endpoints', async () => {
    const passHash = await hashPassword(VALID_PASS);
    const facAUser = {
      _id: { toString: () => USER_1 },
      fullName: 'Facility A Manager',
      email: 'inv.a@medrelay-sim.local',
      passwordHash: passHash,
      passwordHistory: [passHash],
      role: 'INVENTORY_MANAGER' as UserRole,
      organisationId: { toString: () => ORG_1 },
      facilityIds: [{ toString: () => FAC_A }],
      status: 'ACTIVE' as const,
      failedLoginAttempts: 0,
      save: async () => undefined,
    };

    vi.spyOn(UserModel, 'findOne').mockImplementation(
      () =>
        ({
          select: () => ({
            exec: async () => facAUser,
            then: (r: (v: unknown) => void) => Promise.resolve(facAUser).then(r),
          }),
          lean: async () => facAUser,
        }) as never
    );
    vi.spyOn(UserModel, 'findById').mockImplementation(
      () => ({ lean: async () => facAUser }) as never
    );

    vi.spyOn(intelligenceService, 'runNetworkIntelligence').mockResolvedValue({
      generatedAt: new Date().toISOString(),
      forecasts: [
        {
          facilityId: FAC_A,
          facilityName: 'Facility A',
          medicineId: 'm1',
          medicineName: 'Medicine X',
          sku: 'MED-X',
          criticality: 'life_saving',
          forecastDailyDemand: 1.25,
          avg7d: 1.3,
          avg30d: 1.15,
          confidence: 'high',
          forecastMethod: 'weighted_moving_average',
          incompleteDataDetected: false,
          spikeAlerts: [],
          simulation: {
            currentUsableStock: 5,
            reservedStock: 0,
            quarantinedStock: 0,
            expiringWithin30Days: 0,
            inboundWithinLeadTime: 0,
            daysOfCover: 4,
            expectedStockoutDate: new Date().toISOString(),
            expectedShortageQuantity: 10,
            riskLevel: 'critical',
            projectedSeries: [],
            primaryDrivers: [],
            explanation: '',
          },
        },
        {
          facilityId: FAC_B,
          facilityName: 'Facility B',
          medicineId: 'm1',
          medicineName: 'Medicine X',
          sku: 'MED-X',
          criticality: 'life_saving',
          forecastDailyDemand: 1.0,
          avg7d: 1.0,
          avg30d: 1.0,
          confidence: 'high',
          forecastMethod: 'weighted_moving_average',
          incompleteDataDetected: false,
          spikeAlerts: [],
          simulation: {
            currentUsableStock: 100,
            reservedStock: 0,
            quarantinedStock: 0,
            expiringWithin30Days: 0,
            inboundWithinLeadTime: 0,
            daysOfCover: 60,
            expectedStockoutDate: null,
            expectedShortageQuantity: 0,
            riskLevel: 'healthy',
            projectedSeries: [],
            primaryDrivers: [],
            explanation: '',
          },
        },
      ],
      expiry: {
        summary: {
          alreadyExpiredQuantity: 0,
          expiringWithin7DaysQuantity: 0,
          expiringWithin30DaysQuantity: 0,
          expiringWithin60DaysQuantity: 0,
          expiringWithin90DaysQuantity: 0,
          totalProjectedWasteQuantity: 0,
          totalValueAtRiskUsd: 0,
        },
        lots: [],
      },
      redistribution: { recommendations: [], rejectedCandidates: [] },
      procurement: [],
      decisions: [],
    });

    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/v1/auth/csrf');
    await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrfRes.body.data.csrfToken)
      .send({ email: 'inv.a@medrelay-sim.local', password: VALID_PASS });

    // Facility B explicitly requested -> 403 Forbidden
    for (const endpoint of [
      `/api/v1/dashboard/summary?facilityId=${FAC_B}`,
      `/api/v1/forecasts?facilityId=${FAC_B}`,
      `/api/v1/expiry?facilityId=${FAC_B}`,
      `/api/v1/procurement?facilityId=${FAC_B}`,
      `/api/v1/decisions?facilityId=${FAC_B}`,
    ]) {
      const res = await agent.get(endpoint);
      expect(res.status).toBe(403);
    }

    // Unfiltered forecasts only return Facility A
    const scopedRes = await agent.get('/api/v1/forecasts');
    expect(scopedRes.status).toBe(200);
    expect(scopedRes.body.data).toHaveLength(1);
    expect(scopedRes.body.data[0].facilityId).toBe(FAC_A);
  });
});
