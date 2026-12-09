import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '@medrelay/shared';
import { createApp } from '../app.js';
import { AuditEventModel } from '../models/AuditEvent.model.js';
import { DailyConsumptionModel } from '../models/DailyConsumption.model.js';
import { FacilityModel } from '../models/Facility.model.js';
import { InventoryLotModel } from '../models/InventoryLot.model.js';
import { MedicineModel } from '../models/Medicine.model.js';
import { TransferProposalModel } from '../models/TransferProposal.model.js';
import { UserModel } from '../models/User.model.js';
import * as intelligenceService from '../services/intelligence.service.js';
import { hashPassword } from '../services/password.service.js';

const ORG_1 = '65a000000000000000000001';
const FAC_A = '65b000000000000000000001';
const FAC_B = '65b000000000000000000002';
const FAC_C = '65b000000000000000000003';
const MED_X = '65c000000000000000000001';
const LOT_A = '65d000000000000000000001';
const LOT_B = '65d000000000000000000002';
const LOT_ORG2 = '65d000000000000000000009';
const VALID_PASS = 'MedRelay!2026Strong';

describe('Inventory Facility Scoping & Transfer Revalidation Security Suite', () => {
  const app = createApp();

  async function signInAs(opts: {
    userId: string;
    email: string;
    role: UserRole;
    orgId?: string;
    facilityIds: string[];
  }) {
    const passHash = await hashPassword(VALID_PASS);
    const mockUser = {
      _id: { toString: () => opts.userId },
      fullName: 'Test Operator',
      email: opts.email,
      passwordHash: passHash,
      passwordHistory: [passHash],
      role: opts.role,
      organisationId: { toString: () => opts.orgId ?? ORG_1 },
      facilityIds: opts.facilityIds.map((fid) => ({ toString: () => fid })),
      status: 'ACTIVE' as const,
      failedLoginAttempts: 0,
      save: async () => undefined,
    };

    vi.spyOn(UserModel, 'findOne').mockImplementation(
      () =>
        ({
          select: () => ({
            exec: async () => mockUser,
            then: (r: (v: unknown) => void) => Promise.resolve(mockUser).then(r),
          }),
          lean: async () => mockUser,
        }) as never
    );

    vi.spyOn(UserModel, 'findById').mockImplementation(
      () => ({ lean: async () => mockUser }) as never
    );

    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/v1/auth/csrf');
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const loginRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: opts.email, password: VALID_PASS });
    expect(loginRes.status).toBe(200);

    return { agent, csrfToken };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuditEventModel, 'create').mockResolvedValue({} as never);
  });

  it('enforces facility-level isolation on inventory & consumption endpoints', async () => {
    const lotsStore = [
      {
        _id: { toString: () => LOT_A },
        organisationId: ORG_1,
        facilityId: { toString: () => FAC_A },
        medicineId: MED_X,
        batchNumber: 'BATCH-A',
        currentQuantity: 5,
      },
      {
        _id: { toString: () => LOT_B },
        organisationId: ORG_1,
        facilityId: { toString: () => FAC_B },
        medicineId: MED_X,
        batchNumber: 'BATCH-B',
        currentQuantity: 100,
      },
    ];

    vi.spyOn(InventoryLotModel, 'find').mockImplementation(((filter: Record<string, unknown>) => {
      const f = filter.facilityId;
      const matched = lotsStore.filter((l) => {
        if (l.organisationId !== filter.organisationId) return false;
        if (typeof f === 'string') return l.facilityId.toString() === f;
        if (f && typeof f === 'object' && '$in' in f) {
          return (f as { $in: string[] }).$in.includes(l.facilityId.toString());
        }
        return true;
      });
      return {
        populate: () => ({
          populate: () => ({
            sort: () => ({
              skip: () => ({
                limit: () => ({ lean: async () => matched }),
              }),
            }),
          }),
        }),
      };
    }) as never);
    vi.spyOn(InventoryLotModel, 'countDocuments').mockResolvedValue(1 as never);
    vi.spyOn(InventoryLotModel, 'findOne').mockImplementation(((query: Record<string, unknown>) => {
      const found = lotsStore.find(
        (l) => l._id.toString() === String(query._id) && l.organisationId === query.organisationId
      );
      return { lean: async () => found ?? null };
    }) as never);
    vi.spyOn(InventoryLotModel, 'findOneAndUpdate').mockImplementation(
      ((query: Record<string, unknown>) => {
        const found = lotsStore.find(
          (l) => l._id.toString() === String(query._id) && l.organisationId === query.organisationId
        );
        return Promise.resolve(found ?? null);
      }) as never
    );
    vi.spyOn(InventoryLotModel, 'create').mockImplementation((async (doc: Record<string, unknown>) => ({
      _id: { toString: () => LOT_A },
      facilityId: { toString: () => String(doc.facilityId) },
      ...doc,
    })) as never);

    vi.spyOn(DailyConsumptionModel, 'find').mockImplementation(
      () =>
        ({
          sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [] }) }) }),
        }) as never
    );
    vi.spyOn(DailyConsumptionModel, 'countDocuments').mockResolvedValue(0 as never);
    vi.spyOn(DailyConsumptionModel, 'findOneAndUpdate').mockResolvedValue({ _id: '1' } as never);

    // Facility A Inventory Manager
    const { agent, csrfToken } = await signInAs({
      userId: '65e000000000000000000001',
      email: 'inv.a@medrelay-sim.local',
      role: 'INVENTORY_MANAGER',
      facilityIds: [FAC_A],
    });

    // 1. Authorised Facility A read succeeds and only returns Facility A lots
    const listA = await agent.get('/api/v1/inventory');
    expect(listA.status).toBe(200);
    expect(listA.body.data).toHaveLength(1);
    expect(listA.body.data[0].batchNumber).toBe('BATCH-A');

    // 2. Querying Facility B explicitly is rejected with 403
    const listB = await agent.get(`/api/v1/inventory?facilityId=${FAC_B}`);
    expect(listB.status).toBe(403);

    // 3. Creating a lot in Facility B by spoofing facilityId in body is rejected with 403
    const createB = await agent
      .post('/api/v1/inventory')
      .set('X-CSRF-Token', csrfToken)
      .send({
        facilityId: FAC_B,
        medicineId: MED_X,
        batchNumber: 'SPOOF-1',
        initialQuantity: 10,
        currentQuantity: 10,
        unitOfMeasurement: 'vial',
        manufacturingDate: new Date().toISOString(),
        expiryDate: new Date(Date.now() + 86_400_000 * 60).toISOString(),
        storageRequirement: 'ambient',
      });
    expect(createB.status).toBe(403);

    // 4. Updating Facility B's lot is rejected with 403
    const patchB = await agent
      .patch(`/api/v1/inventory/${LOT_B}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ currentQuantity: 99 });
    expect(patchB.status).toBe(403);

    // 5. Cross-org lot update returns 404 (not found in user's org)
    const patchOrg2 = await agent
      .patch(`/api/v1/inventory/${LOT_ORG2}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ currentQuantity: 1 });
    expect(patchOrg2.status).toBe(404);

    // 6. Consumption write for Facility B is rejected with 403
    const consB = await agent
      .post('/api/v1/consumption')
      .set('X-CSRF-Token', csrfToken)
      .send({
        facilityId: FAC_B,
        medicineId: MED_X,
        date: new Date().toISOString(),
        quantityDispensed: 5,
      });
    expect(consB.status).toBe(403);

    // 7. Authorised Facility A lot creation succeeds
    const createA = await agent
      .post('/api/v1/inventory')
      .set('X-CSRF-Token', csrfToken)
      .send({
        facilityId: FAC_A,
        medicineId: MED_X,
        batchNumber: 'VALID-A',
        initialQuantity: 20,
        currentQuantity: 20,
        unitOfMeasurement: 'vial',
        manufacturingDate: new Date().toISOString(),
        expiryDate: new Date(Date.now() + 86_400_000 * 60).toISOString(),
        storageRequirement: 'ambient',
      });
    expect(createA.status).toBe(201);

    // 8. Viewer cannot mutate inventory
    const viewer = await signInAs({
      userId: '65e000000000000000000002',
      email: 'viewer@medrelay-sim.local',
      role: 'VIEWER',
      facilityIds: [FAC_A],
    });
    const viewerCreate = await viewer.agent
      .post('/api/v1/inventory')
      .set('X-CSRF-Token', viewer.csrfToken)
      .send({
        facilityId: FAC_A,
        medicineId: MED_X,
        batchNumber: 'VIEWER-1',
        initialQuantity: 10,
        currentQuantity: 10,
        unitOfMeasurement: 'vial',
        manufacturingDate: new Date().toISOString(),
        expiryDate: new Date(Date.now() + 86_400_000 * 60).toISOString(),
        storageRequirement: 'ambient',
      });
    expect(viewerCreate.status).toBe(403);
  });

  it('independently revalidates POST /api/v1/transfers and prevents over-allocation', async () => {
    const createdProposals: Array<Record<string, unknown>> = [];

    vi.spyOn(FacilityModel, 'findOne').mockImplementation(((q: Record<string, unknown>) => {
      const id = String(q._id);
      const valid = id === FAC_A || id === FAC_B || id === FAC_C;
      return {
        lean: async () =>
          valid && q.organisationId === ORG_1
            ? { _id: id, name: `Fac ${id}`, operatingStatus: 'operational' }
            : null,
      };
    }) as never);

    vi.spyOn(MedicineModel, 'findOne').mockImplementation(((q: Record<string, unknown>) => ({
      lean: async () =>
        String(q._id) === MED_X && q.organisationId === ORG_1
          ? { _id: MED_X, genericName: 'Medicine X', isActive: true }
          : null,
    })) as never);

    vi.spyOn(intelligenceService, 'runNetworkIntelligence').mockResolvedValue({
      generatedAt: new Date().toISOString(),
      forecasts: [],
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
      redistribution: {
        recommendations: [
          {
            donorFacilityId: FAC_B,
            donorFacilityName: 'Facility B',
            recipientFacilityId: FAC_A,
            recipientFacilityName: 'Facility A',
            medicineId: MED_X,
            medicineName: 'Medicine X',
            recommendedQuantity: 40,
            allocatedLots: [
              {
                lotId: LOT_B,
                batchNumber: 'LOT-B-SAFE',
                quantity: 40,
                expiryDate: new Date(Date.now() + 86_400_000 * 120).toISOString(),
              },
            ],
            estimatedDistanceKm: 18.5,
            estimatedTransitMinutes: 65,
            estimatedArrivalDate: new Date(Date.now() + 65 * 60_000).toISOString(),
            travelTimeSource: 'simulated_haversine',
            recipientShortageReduction: 40,
            donorProjectedRemainingStock: 60,
            donorPostTransferDaysOfCover: 12,
            recipientPostTransferDaysOfCover: 15,
            expiryWasteAvoided: 0,
            recommendationScore: 88,
            passedConstraints: ['Donor safety reserve protected', 'Storage compatible'],
            rejectedConstraints: [],
            explanation: 'Facility B safely transfers 40 units to Facility A.',
          },
        ],
        rejectedCandidates: [
          {
            donorFacilityId: FAC_C,
            donorFacilityName: 'Facility C',
            recipientFacilityId: FAC_A,
            recipientFacilityName: 'Facility A',
            medicineId: MED_X,
            medicineName: 'Medicine X',
            passedConstraints: [],
            rejectedConstraints: ['Transfer would violate donor safety reserve'],
          },
        ],
      },
      procurement: [],
      decisions: [],
    });

    vi.spyOn(TransferProposalModel, 'findOne').mockImplementation(((q: Record<string, unknown>) => {
      const match = createdProposals.find((p) => p.idempotencyKey === q.idempotencyKey);
      return { lean: async () => match ?? null };
    }) as never);

    vi.spyOn(TransferProposalModel, 'find').mockImplementation(() => ({
      select: () => ({
        lean: async () => createdProposals,
      }),
    }) as never);

    vi.spyOn(TransferProposalModel, 'create').mockImplementation(
      (async (doc: Record<string, unknown>) => {
        const saved = { _id: { toString: () => `prop-${createdProposals.length + 1}` }, ...doc };
        createdProposals.push(saved);
        return saved;
      }) as never
    );

    const { agent, csrfToken } = await signInAs({
      userId: '65e000000000000000000003',
      email: 'network.admin@medrelay-sim.local',
      role: 'NETWORK_ADMIN',
      facilityIds: [FAC_A, FAC_B, FAC_C],
    });

    // 1. Same donor and recipient rejected
    const sameFac = await agent
      .post('/api/v1/transfers')
      .set('X-CSRF-Token', csrfToken)
      .send({
        medicineId: MED_X,
        sourceFacilityId: FAC_B,
        destinationFacilityId: FAC_B,
        proposedQuantity: 10,
        allocatedLots: [
          { lotId: LOT_B, batchNumber: 'FAKE', quantity: 10, expiryDate: new Date().toISOString() },
        ],
        estimatedDistanceKm: 0,
        estimatedTransitMinutes: 0,
        donorPostTransferDaysOfCover: 99,
        recipientPostTransferDaysOfCover: 99,
        feasibilityScore: 100,
        rationale: 'Same facility test',
      });
    expect(sameFac.status).toBe(400);

    // 2. Donor violating safety reserve (FAC_C) is rejected with backend constraint message
    const unsafeDonor = await agent
      .post('/api/v1/transfers')
      .set('X-CSRF-Token', csrfToken)
      .send({
        medicineId: MED_X,
        sourceFacilityId: FAC_C,
        destinationFacilityId: FAC_A,
        proposedQuantity: 10,
        allocatedLots: [
          { lotId: LOT_B, batchNumber: 'FAKE', quantity: 10, expiryDate: new Date().toISOString() },
        ],
        estimatedDistanceKm: 1,
        estimatedTransitMinutes: 10,
        donorPostTransferDaysOfCover: 99,
        recipientPostTransferDaysOfCover: 99,
        feasibilityScore: 100,
        rationale: 'Attempt to bypass donor safety reserve',
      });
    expect(unsafeDonor.status).toBe(400);
    expect(unsafeDonor.body.error.message).toContain('safety reserve');

    // 3. Excessive quantity (50 > server-verified 40) rejected
    const excessive = await agent
      .post('/api/v1/transfers')
      .set('X-CSRF-Token', csrfToken)
      .send({
        medicineId: MED_X,
        sourceFacilityId: FAC_B,
        destinationFacilityId: FAC_A,
        proposedQuantity: 50,
        allocatedLots: [
          { lotId: LOT_B, batchNumber: 'FAKE', quantity: 50, expiryDate: new Date().toISOString() },
        ],
        estimatedDistanceKm: 1,
        estimatedTransitMinutes: 10,
        donorPostTransferDaysOfCover: 99,
        recipientPostTransferDaysOfCover: 99,
        feasibilityScore: 100,
        rationale: 'Excessive quantity test',
      });
    expect(excessive.status).toBe(400);

    // 4. Valid transfer succeeds, ignoring tampered client feasibilityScore/allocatedLots
    const validRes = await agent
      .post('/api/v1/transfers')
      .set('X-CSRF-Token', csrfToken)
      .set('Idempotency-Key', 'idem-transfer-1')
      .send({
        medicineId: MED_X,
        sourceFacilityId: FAC_B,
        destinationFacilityId: FAC_A,
        proposedQuantity: 30,
        allocatedLots: [
          {
            lotId: LOT_A,
            batchNumber: 'TAMPERED-BATCH',
            quantity: 30,
            expiryDate: new Date().toISOString(),
          },
        ],
        estimatedDistanceKm: 999,
        estimatedTransitMinutes: 999,
        donorPostTransferDaysOfCover: 99,
        recipientPostTransferDaysOfCover: 99,
        feasibilityScore: 100,
        rationale: 'Prevent Medicine X stockout at Facility A',
      });
    expect(validRes.status).toBe(201);
    expect(validRes.body.data.feasibilityScore).toBe(88);
    expect(validRes.body.data.allocatedLots[0].batchNumber).toBe('LOT-B-SAFE');

    // 5. Duplicate submission with same Idempotency-Key returns existing proposal (200)
    const dupRes = await agent
      .post('/api/v1/transfers')
      .set('X-CSRF-Token', csrfToken)
      .set('Idempotency-Key', 'idem-transfer-1')
      .send({
        medicineId: MED_X,
        sourceFacilityId: FAC_B,
        destinationFacilityId: FAC_A,
        proposedQuantity: 30,
        allocatedLots: [
          { lotId: LOT_B, batchNumber: 'LOT-B-SAFE', quantity: 30, expiryDate: new Date().toISOString() },
        ],
        estimatedDistanceKm: 18.5,
        estimatedTransitMinutes: 65,
        donorPostTransferDaysOfCover: 12,
        recipientPostTransferDaysOfCover: 15,
        feasibilityScore: 88,
        rationale: 'Prevent Medicine X stockout at Facility A',
      });
    expect(dupRes.status).toBe(200);

    // 6. Second proposal requesting 20 units (only 10 remaining of 40) is rejected to prevent over-allocation
    const overAlloc = await agent
      .post('/api/v1/transfers')
      .set('X-CSRF-Token', csrfToken)
      .send({
        medicineId: MED_X,
        sourceFacilityId: FAC_B,
        destinationFacilityId: FAC_A,
        proposedQuantity: 20,
        allocatedLots: [
          { lotId: LOT_B, batchNumber: 'LOT-B-SAFE', quantity: 20, expiryDate: new Date().toISOString() },
        ],
        estimatedDistanceKm: 18.5,
        estimatedTransitMinutes: 65,
        donorPostTransferDaysOfCover: 12,
        recipientPostTransferDaysOfCover: 15,
        feasibilityScore: 88,
        rationale: 'Second concurrent request exceeding remaining surplus',
      });
    expect(overAlloc.status).toBe(400);
    expect(overAlloc.body.error.message).toContain('exceeds server-verified transferable surplus');
  });
});
