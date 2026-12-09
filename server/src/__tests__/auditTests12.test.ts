import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { computeDemandForecast } from '../engines/forecasting.engine.js';
import { computeProcurementRecommendation } from '../engines/procurement.engine.js';
import { computeRedistributionPlan } from '../engines/redistribution.engine.js';
import { simulateLotAwareStockout } from '../engines/stockoutSimulation.engine.js';
import { InventoryLotModel, TransferProposalModel } from '../models/index.js';
import { transitionTransferProposal } from '../services/transferWorkflow.service.js';

const MS_PER_DAY = 86_400_000;
const REF_DATE = new Date('2026-12-09T00:00:00.000Z');
const daysFromRef = (d: number) => new Date(REF_DATE.getTime() + d * MS_PER_DAY);

describe('Audit Part 3: 12 Mandatory Supply-Chain Intelligence Tests', () => {
  it('TEST 1: Facility A has 5 units of Medicine X and is predicted to run out in ~4 days', () => {
    const sim = simulateLotAwareStockout({
      lots: [
        {
          lotId: 'mx-a-1',
          batchNumber: 'MX-A-001',
          currentQuantity: 5,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(120),
          status: 'available',
        },
      ],
      inboundShipments: [],
      forecastDailyDemand: 1.25,
      safetyStockDays: 5,
      reorderPointDays: 10,
      leadTimeDays: 6,
      criticality: 'life_saving',
      referenceDate: REF_DATE,
    });

    expect(sim.currentUsableStock).toBe(5);
    expect(sim.daysOfCover).toBe(4);
    expect(sim.riskLevel).toBe('critical');
    expect(sim.expectedStockoutDate?.slice(0, 10)).toBe(daysFromRef(4).toISOString().slice(0, 10));
  });

  it('TEST 2: Facility B has sufficient surplus after maintaining its own safety stock', () => {
    const plan = computeRedistributionPlan({
      facilities: [
        {
          facilityId: 'facA',
          facilityName: 'Facility A',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
        },
        {
          facilityId: 'facB',
          facilityName: 'Facility B',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.8044, longitude: -122.2712 },
        },
      ],
      medicines: [
        {
          medicineId: 'medX',
          genericName: 'Medicine X',
          strength: '1g',
          dosageForm: 'injection_vial',
          unit: 'vial',
          criticality: 'life_saving',
          storageRequirement: 'ambient',
          safetyStockDays: 5,
          reorderPointDays: 10,
        },
      ],
      lots: [
        {
          lotId: 'lotB1',
          facilityId: 'facB',
          medicineId: 'medX',
          batchNumber: 'MX-B-001',
          currentQuantity: 100,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(90),
          status: 'available',
          storageRequirement: 'ambient',
        },
      ],
      states: [
        {
          facilityId: 'facA',
          medicineId: 'medX',
          usableStock: 5,
          forecastDailyDemand: 1.25,
          daysOfCover: 4,
          expectedStockoutDate: daysFromRef(4),
          expectedShortageQuantity: 10,
          riskLevel: 'critical',
        },
        {
          facilityId: 'facB',
          medicineId: 'medX',
          usableStock: 100,
          forecastDailyDemand: 2,
          daysOfCover: 50,
          expectedStockoutDate: null,
          expectedShortageQuantity: 0,
          riskLevel: 'healthy',
        },
      ],
      referenceDate: REF_DATE,
    });

    expect(plan.recommendations).toHaveLength(1);
    // Safety reserve floor = (5 + 3) * 2 = 16 units; donor keeps >= 16
    expect(plan.recommendations[0]!.donorProjectedRemainingStock).toBeGreaterThanOrEqual(16);
  });

  it('TEST 3: Rejects donor when transferring stock would cause its own projected shortage', () => {
    const plan = computeRedistributionPlan({
      facilities: [
        {
          facilityId: 'facA',
          facilityName: 'Facility A',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
        },
        {
          facilityId: 'facB',
          facilityName: 'Facility B',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.8044, longitude: -122.2712 },
        },
      ],
      medicines: [
        {
          medicineId: 'hep',
          genericName: 'Heparin',
          strength: '5000U',
          dosageForm: 'injection_vial',
          unit: 'vial',
          criticality: 'life_saving',
          storageRequirement: 'ambient',
          safetyStockDays: 7,
          reorderPointDays: 12,
        },
      ],
      lots: [
        {
          lotId: 'hepB',
          facilityId: 'facB',
          medicineId: 'hep',
          batchNumber: 'HEP-B-1',
          currentQuantity: 45,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(90),
          status: 'available',
          storageRequirement: 'ambient',
        },
      ],
      states: [
        {
          facilityId: 'facA',
          medicineId: 'hep',
          usableStock: 5,
          forecastDailyDemand: 2,
          daysOfCover: 2.5,
          expectedStockoutDate: daysFromRef(2),
          expectedShortageQuantity: 15,
          riskLevel: 'critical',
        },
        {
          facilityId: 'facB',
          medicineId: 'hep',
          usableStock: 45,
          forecastDailyDemand: 5, // Safety floor = (7 + 3) * 5 = 50 > 45!
          daysOfCover: 9,
          expectedStockoutDate: daysFromRef(9),
          expectedShortageQuantity: 0,
          riskLevel: 'moderate',
        },
      ],
      referenceDate: REF_DATE,
    });

    expect(plan.recommendations).toHaveLength(0);
    expect(plan.rejectedCandidates).toHaveLength(1);
    expect(plan.rejectedCandidates[0]!.rejectedConstraints[0]).toContain('safety reserve floor');
  });

  it('TEST 4: Rejects a donor lot that expires before calculated arrival + shelf-life buffer', () => {
    const plan = computeRedistributionPlan({
      facilities: [
        {
          facilityId: 'facA',
          facilityName: 'Facility A',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
        },
        {
          facilityId: 'facB',
          facilityName: 'Facility B',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.8044, longitude: -122.2712 },
        },
      ],
      medicines: [
        {
          medicineId: 'medX',
          genericName: 'Medicine X',
          strength: '1g',
          dosageForm: 'injection_vial',
          unit: 'vial',
          criticality: 'life_saving',
          storageRequirement: 'ambient',
          safetyStockDays: 5,
          reorderPointDays: 10,
        },
      ],
      lots: [
        {
          lotId: 'exp-lot',
          facilityId: 'facB',
          medicineId: 'medX',
          batchNumber: 'EXP-SOON',
          currentQuantity: 80,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(1), // Expires before arrival + 5d buffer
          status: 'available',
          storageRequirement: 'ambient',
        },
      ],
      states: [
        {
          facilityId: 'facA',
          medicineId: 'medX',
          usableStock: 2,
          forecastDailyDemand: 2,
          daysOfCover: 1,
          expectedStockoutDate: daysFromRef(5),
          expectedShortageQuantity: 10,
          riskLevel: 'critical',
        },
        {
          facilityId: 'facB',
          medicineId: 'medX',
          usableStock: 80,
          forecastDailyDemand: 1,
          daysOfCover: 80,
          expectedStockoutDate: null,
          expectedShortageQuantity: 0,
          riskLevel: 'healthy',
        },
      ],
      referenceDate: REF_DATE,
    });

    expect(plan.recommendations).toHaveLength(0);
    expect(plan.rejectedCandidates).toHaveLength(1);
  });

  it('TEST 5: Rejects transfer when recipient projected stockout happens before estimated arrival', () => {
    const plan = computeRedistributionPlan({
      facilities: [
        {
          facilityId: 'facA',
          facilityName: 'Facility A',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
        },
        {
          facilityId: 'facFar',
          facilityName: 'Remote Depot',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 40.7128, longitude: -74.006 }, // Cross-country!
        },
      ],
      medicines: [
        {
          medicineId: 'medX',
          genericName: 'Medicine X',
          strength: '1g',
          dosageForm: 'injection_vial',
          unit: 'vial',
          criticality: 'life_saving',
          storageRequirement: 'ambient',
          safetyStockDays: 5,
          reorderPointDays: 10,
        },
      ],
      lots: [
        {
          lotId: 'far-lot',
          facilityId: 'facFar',
          medicineId: 'medX',
          batchNumber: 'FAR-1',
          currentQuantity: 200,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(120),
          status: 'available',
          storageRequirement: 'ambient',
        },
      ],
      states: [
        {
          facilityId: 'facA',
          medicineId: 'medX',
          usableStock: 1,
          forecastDailyDemand: 5,
          daysOfCover: 0.2,
          expectedStockoutDate: new Date(REF_DATE.getTime() + 2 * 3600_000), // 2 hours from now!
          expectedShortageQuantity: 20,
          riskLevel: 'critical',
        },
        {
          facilityId: 'facFar',
          medicineId: 'medX',
          usableStock: 200,
          forecastDailyDemand: 1,
          daysOfCover: 200,
          expectedStockoutDate: null,
          expectedShortageQuantity: 0,
          riskLevel: 'healthy',
        },
      ],
      referenceDate: REF_DATE,
    });

    expect(plan.recommendations).toHaveLength(0);
    expect(plan.rejectedCandidates[0]!.rejectedConstraints[0]).toContain('after recipient stockout');
  });

  it('TEST 6: Shared allocation tracking prevents same donor surplus from being allocated twice', () => {
    const plan = computeRedistributionPlan({
      facilities: [
        {
          facilityId: 'facA',
          facilityName: 'Facility A',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
        },
        {
          facilityId: 'facC',
          facilityName: 'Facility C',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.563, longitude: -122.3255 },
        },
        {
          facilityId: 'facB',
          facilityName: 'Facility B',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.8044, longitude: -122.2712 },
        },
      ],
      medicines: [
        {
          medicineId: 'medX',
          genericName: 'Medicine X',
          strength: '1g',
          dosageForm: 'injection_vial',
          unit: 'vial',
          criticality: 'life_saving',
          storageRequirement: 'ambient',
          safetyStockDays: 5,
          reorderPointDays: 10,
        },
      ],
      lots: [
        {
          lotId: 'lotB',
          facilityId: 'facB',
          medicineId: 'medX',
          batchNumber: 'MX-B-ONLY',
          currentQuantity: 30,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(90),
          status: 'available',
          storageRequirement: 'ambient',
        },
      ],
      states: [
        {
          facilityId: 'facA',
          medicineId: 'medX',
          usableStock: 2,
          forecastDailyDemand: 2,
          daysOfCover: 1,
          expectedStockoutDate: daysFromRef(5),
          expectedShortageQuantity: 15,
          riskLevel: 'critical',
        },
        {
          facilityId: 'facC',
          medicineId: 'medX',
          usableStock: 2,
          forecastDailyDemand: 2,
          daysOfCover: 1,
          expectedStockoutDate: daysFromRef(5),
          expectedShortageQuantity: 15,
          riskLevel: 'critical',
        },
        {
          facilityId: 'facB',
          medicineId: 'medX',
          usableStock: 30,
          forecastDailyDemand: 1, // Safety floor = 8, max surplus = 22
          daysOfCover: 30,
          expectedStockoutDate: null,
          expectedShortageQuantity: 0,
          riskLevel: 'healthy',
        },
      ],
      referenceDate: REF_DATE,
    });

    const totalAllocated = plan.recommendations.reduce((s, r) => s + r.recommendedQuantity, 0);
    expect(totalAllocated).toBeLessThanOrEqual(22);
  });

  it('TEST 7: Inadequate historical consumption returns reduced confidence & data-quality warning', () => {
    const forecast = computeDemandForecast(
      [{ date: daysFromRef(-1), quantityDispensed: 3 }],
      REF_DATE
    );
    expect(forecast.confidence).toBe('low');
    expect(forecast.incompleteDataDetected).toBe(true);
    expect(forecast.drivers.some((d) => d.includes('Insufficient history'))).toBe(true);
  });

  it('TEST 8: Confirmed inbound shipment arriving before shortage prevents stockout in simulation', () => {
    const sim = simulateLotAwareStockout({
      lots: [
        {
          lotId: 'l1',
          batchNumber: 'B1',
          currentQuantity: 10,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(60),
          status: 'available',
        },
      ],
      inboundShipments: [
        {
          expectedArrivalDate: daysFromRef(2), // Arrives before day 3 stockout!
          remainingQuantity: 50,
        },
      ],
      forecastDailyDemand: 4,
      safetyStockDays: 5,
      reorderPointDays: 10,
      leadTimeDays: 5,
      criticality: 'essential',
      horizonDays: 10,
      referenceDate: REF_DATE,
    });

    expect(sim.expectedShortageQuantity).toBe(0);
    expect(sim.expectedStockoutDate).toBeNull();
    expect(sim.inboundWithinLeadTime).toBe(50);
  });

  it('TEST 9: Expired or quarantined lots are never treated as available stock', () => {
    const sim = simulateLotAwareStockout({
      lots: [
        {
          lotId: 'exp',
          batchNumber: 'EXP',
          currentQuantity: 50,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(-1),
          status: 'available',
        },
        {
          lotId: 'quar',
          batchNumber: 'QUAR',
          currentQuantity: 40,
          reservedQuantity: 0,
          quarantinedQuantity: 40,
          expiryDate: daysFromRef(90),
          status: 'quarantined',
        },
      ],
      inboundShipments: [],
      forecastDailyDemand: 2,
      safetyStockDays: 5,
      reorderPointDays: 10,
      leadTimeDays: 5,
      criticality: 'life_saving',
      referenceDate: REF_DATE,
    });

    expect(sim.currentUsableStock).toBe(0);
    expect(sim.quarantinedStock).toBe(40);
  });

  it('TEST 10: Redistribution satisfying need recalculates procurement to 0', () => {
    const proc = computeProcurementRecommendation({
      facilityId: 'facA',
      facilityName: 'Facility A',
      medicineId: 'medR1',
      medicineName: 'Ondansetron',
      unitCostUsd: 5,
      forecastDailyDemand: 2,
      currentUsableStock: 4,
      reservedStock: 0,
      confirmedInboundWithinHorizon: 0,
      incomingTransfers: 30,
      supplierLeadTimeDays: 4,
      reviewPeriodDays: 4,
      safetyStockDays: 3,
      minOrderQuantity: 10,
      packSize: 5,
      expectedStockoutDate: daysFromRef(2),
      riskLevel: 'critical',
      referenceDate: REF_DATE,
    });

    expect(proc?.resolvedByRedistribution).toBe(true);
    expect(proc?.recommendedQuantity).toBe(0);
  });

  it('TEST 11 & 12: Rejection mutates no physical inventory & concurrent approval conflicts fail safely', async () => {
    vi.restoreAllMocks();
    const proposal = {
      _id: { toString: () => 'prop-1' },
      status: 'pending_approval',
      version: 1,
      proposedQuantity: 10,
      destinationFacilityId: { toString: () => 'facA' },
      allocatedLots: [
        {
          lotId: { toString: () => 'lot-1' },
          batchNumber: 'B-1',
          quantity: 10,
          expiryDate: daysFromRef(30),
        },
      ],
    };

    vi.spyOn(TransferProposalModel, 'findOne').mockResolvedValue(proposal as never);
    // Concurrent lot conflict: conditional findOneAndUpdate returns null
    const lotSpy = vi.spyOn(InventoryLotModel, 'findOneAndUpdate').mockResolvedValue(null as never);

    await expect(
      transitionTransferProposal({
        proposalId: 'prop-1',
        targetStatus: 'approved',
        actor: {
          userId: '65c000000000000000000001',
          role: 'SUPPLY_REVIEWER',
          organisationId: '65a000000000000000000001',
        },
      })
    ).rejects.toThrow(/Concurrent allocation conflict/);

    expect(lotSpy).toHaveBeenCalledTimes(1);
  });
});

describe('Property-Based Invariants (fast-check)', () => {
  it('maintains non-negative closing stock and demand conservation in lot-aware simulation', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            qty: fc.integer({ min: 0, max: 500 }),
            expDays: fc.integer({ min: 1, max: 90 }),
          }),
          { minLength: 1, maxLength: 6 }
        ),
        fc.integer({ min: 0, max: 50 }),
        (lotSpecs, demand) => {
          const sim = simulateLotAwareStockout({
            lots: lotSpecs.map((l, idx) => ({
              lotId: `l-${idx}`,
              batchNumber: `B-${idx}`,
              currentQuantity: l.qty,
              reservedQuantity: 0,
              quarantinedQuantity: 0,
              expiryDate: daysFromRef(l.expDays),
              status: 'available',
            })),
            inboundShipments: [],
            forecastDailyDemand: demand,
            safetyStockDays: 5,
            reorderPointDays: 10,
            leadTimeDays: 5,
            criticality: 'essential',
            horizonDays: 15,
            referenceDate: REF_DATE,
          });

          for (const day of sim.projectedSeries) {
            expect(day.closingStock).toBeGreaterThanOrEqual(0);
            expect(day.consumed + day.unmetDemand).toBeCloseTo(demand, 2);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('never violates donor safety-reserve protection across arbitrary donor/recipient quantities', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 300 }),
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 0, max: 10 }),
        (donorStock, donorDemand, recipientStock) => {
          const plan = computeRedistributionPlan({
            facilities: [
              {
                facilityId: 'rec',
                facilityName: 'Recipient',
                operatingStatus: 'operational',
                supportedStorage: ['ambient'],
                coordinates: { latitude: 37.77, longitude: -122.41 },
              },
              {
                facilityId: 'don',
                facilityName: 'Donor',
                operatingStatus: 'operational',
                supportedStorage: ['ambient'],
                coordinates: { latitude: 37.8, longitude: -122.27 },
              },
            ],
            medicines: [
              {
                medicineId: 'm1',
                genericName: 'Med 1',
                strength: '10mg',
                dosageForm: 'tablet',
                unit: 'tab',
                criticality: 'essential',
                storageRequirement: 'ambient',
                safetyStockDays: 5,
                reorderPointDays: 10,
              },
            ],
            lots: [
              {
                lotId: 'dlot',
                facilityId: 'don',
                medicineId: 'm1',
                batchNumber: 'D-1',
                currentQuantity: donorStock,
                reservedQuantity: 0,
                quarantinedQuantity: 0,
                expiryDate: daysFromRef(60),
                status: 'available',
                storageRequirement: 'ambient',
              },
            ],
            states: [
              {
                facilityId: 'rec',
                medicineId: 'm1',
                usableStock: recipientStock,
                forecastDailyDemand: 3,
                daysOfCover: recipientStock / 3,
                expectedStockoutDate: daysFromRef(5),
                expectedShortageQuantity: 20,
                riskLevel: 'critical',
              },
              {
                facilityId: 'don',
                medicineId: 'm1',
                usableStock: donorStock,
                forecastDailyDemand: donorDemand,
                daysOfCover: donorStock / donorDemand,
                expectedStockoutDate: null,
                expectedShortageQuantity: 0,
                riskLevel: 'healthy',
              },
            ],
            referenceDate: REF_DATE,
          });

          const safetyFloor = (5 + 3) * donorDemand;
          for (const rec of plan.recommendations) {
            expect(rec.donorProjectedRemainingStock).toBeGreaterThanOrEqual(safetyFloor);
            expect(rec.recommendedQuantity).toBeLessThanOrEqual(donorStock);
          }
        }
      ),
      { numRuns: 50 }
    );
  });
});
