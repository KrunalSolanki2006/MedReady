import { describe, expect, it } from 'vitest';
import { synthesizeOperationalDecisions } from '../engines/decisionIntelligence.engine.js';
import { analyzeLotExpiry } from '../engines/expiryIntelligence.engine.js';
import { computeDemandForecast } from '../engines/forecasting.engine.js';
import { computeProcurementRecommendation } from '../engines/procurement.engine.js';
import { computeRedistributionPlan } from '../engines/redistribution.engine.js';
import { simulateLotAwareStockout } from '../engines/stockoutSimulation.engine.js';

const MS_PER_DAY = 86_400_000;
const REF_DATE = new Date('2026-12-09T00:00:00.000Z');
const daysFromRef = (d: number) => new Date(REF_DATE.getTime() + d * MS_PER_DAY);

describe('Forecasting Engine', () => {
  it('computes weighted moving average without treating missing days as zero', () => {
    const records = [
      // 7-day window: 4 valid days at 20/day (3 days missing)
      { date: daysFromRef(-1), quantityDispensed: 20 },
      { date: daysFromRef(-2), quantityDispensed: 20 },
      { date: daysFromRef(-4), quantityDispensed: 20 },
      { date: daysFromRef(-6), quantityDispensed: 20 },
      // Older 30-day window: 6 valid days at 10/day
      { date: daysFromRef(-10), quantityDispensed: 10 },
      { date: daysFromRef(-12), quantityDispensed: 10 },
      { date: daysFromRef(-15), quantityDispensed: 10 },
      { date: daysFromRef(-18), quantityDispensed: 10 },
      { date: daysFromRef(-22), quantityDispensed: 10 },
      { date: daysFromRef(-25), quantityDispensed: 10 },
    ];

    const result = computeDemandForecast(records, REF_DATE);
    // avg7d = 20, avg30d = 14 (140 / 10 valid days, NOT 140 / 30!)
    expect(result.avg7d).toBe(20);
    expect(result.avg30d).toBe(14);
    expect(result.forecastDailyDemand).toBeCloseTo(0.65 * 20 + 0.35 * 14, 1);
    expect(result.incompleteDataDetected).toBe(true);
  });

  it('uses documented fallback when history is insufficient', () => {
    const result = computeDemandForecast(
      [{ date: daysFromRef(-1), quantityDispensed: 4 }],
      REF_DATE
    );
    expect(result.confidence).toBe('low');
    expect(result.forecastMethod).toBe('insufficient_history_fallback');
    expect(result.forecastDailyDemand).toBe(4);
  });

  it('detects and isolates statistical demand spikes', () => {
    const records = Array.from({ length: 15 }, (_, idx) => ({
      date: daysFromRef(-(idx + 1)),
      quantityDispensed: idx === 2 ? 250 : 10,
    }));
    const result = computeDemandForecast(records, REF_DATE);
    expect(result.spikeAlerts.length).toBeGreaterThanOrEqual(1);
    expect(result.forecastDailyDemand).toBe(10);
  });
});

describe('Lot-Aware Stockout Simulation Engine', () => {
  it('simulates FEFO consumption, expiry removal, and inbound arrival day-by-day', () => {
    const sim = simulateLotAwareStockout({
      lots: [
        {
          lotId: 'lot-1',
          batchNumber: 'B1',
          currentQuantity: 10,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(3), // Expires on day 3!
          status: 'available',
        },
        {
          lotId: 'lot-2',
          batchNumber: 'B2',
          currentQuantity: 8,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(30),
          status: 'available',
        },
      ],
      inboundShipments: [
        {
          expectedArrivalDate: daysFromRef(6),
          remainingQuantity: 15,
        },
      ],
      forecastDailyDemand: 3,
      safetyStockDays: 5,
      reorderPointDays: 10,
      leadTimeDays: 5,
      criticality: 'life_saving',
      horizonDays: 10,
      referenceDate: REF_DATE,
    });

    // Day 0: consume 3 from B1 (rem 7)
    // Day 1: consume 3 from B1 (rem 4)
    // Day 2: consume 3 from B1 (rem 1)
    // Day 3: B1 (1 unit) expires! Consume 3 from B2 (rem 5)
    // Day 4: consume 3 from B2 (rem 2)
    // Day 5: consume 2 from B2 -> stockout (unmet 1)!
    // Day 6: inbound 15 arrives!
    expect(sim.projectedSeries[3]?.expiredRemoved).toBe(1);
    expect(sim.projectedSeries[5]?.unmetDemand).toBe(1);
    expect(sim.projectedSeries[6]?.inboundApplied).toBe(15);
    expect(sim.expectedShortageQuantity).toBe(1);
    expect(sim.riskLevel).toBe('critical');
  });
});

describe('Expiry Intelligence Engine', () => {
  it('excludes expired and quarantined lots from redistribution eligibility', () => {
    const analysis = analyzeLotExpiry(
      [
        {
          lotId: 'l-exp',
          facilityId: 'f1',
          facilityName: 'Fac 1',
          medicineId: 'm1',
          medicineName: 'Med 1',
          batchNumber: 'EXP-1',
          currentQuantity: 20,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(-2),
          status: 'available',
          unitCostUsd: 10,
        },
        {
          lotId: 'l-quar',
          facilityId: 'f1',
          facilityName: 'Fac 1',
          medicineId: 'm1',
          medicineName: 'Med 1',
          batchNumber: 'QUAR-1',
          currentQuantity: 15,
          reservedQuantity: 0,
          quarantinedQuantity: 15,
          expiryDate: daysFromRef(20),
          status: 'quarantined',
          unitCostUsd: 10,
        },
        {
          lotId: 'l-near',
          facilityId: 'f1',
          facilityName: 'Fac 1',
          medicineId: 'm1',
          medicineName: 'Med 1',
          batchNumber: 'NEAR-1',
          currentQuantity: 50,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(20),
          status: 'available',
          unitCostUsd: 10,
        },
      ],
      new Map([['f1:m1', 1]]),
      REF_DATE
    );

    const expLot = analysis.lots.find((l) => l.lotId === 'l-exp')!;
    const quarLot = analysis.lots.find((l) => l.lotId === 'l-quar')!;
    const nearLot = analysis.lots.find((l) => l.lotId === 'l-near')!;

    expect(expLot.redistributionEligible).toBe(false);
    expect(quarLot.redistributionEligible).toBe(false);
    expect(nearLot.redistributionEligible).toBe(true);
    expect(nearLot.projectedUnusedBeforeExpiry).toBe(30); // 20 days * 1/day = 20 consumed, 30 unused
  });
});

describe('Smart Redistribution Engine', () => {
  it('enforces donor safety reserve, shelf-life constraints, and shared allocation tracking', () => {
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
        {
          facilityId: 'facC',
          facilityName: 'Facility C',
          operatingStatus: 'operational',
          supportedStorage: ['ambient'],
          coordinates: { latitude: 37.563, longitude: -122.3255 },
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
          lotId: 'b-too-short',
          facilityId: 'facB',
          medicineId: 'medX',
          batchNumber: 'MX-SHORT',
          currentQuantity: 20,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(2), // Fails 5-day post-arrival shelf life!
          status: 'available',
          storageRequirement: 'ambient',
        },
        {
          lotId: 'b-valid',
          facilityId: 'facB',
          medicineId: 'medX',
          batchNumber: 'MX-VALID',
          currentQuantity: 80,
          reservedQuantity: 0,
          quarantinedQuantity: 0,
          expiryDate: daysFromRef(40),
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
        {
          facilityId: 'facC',
          medicineId: 'medX',
          usableStock: 6,
          forecastDailyDemand: 1.5,
          daysOfCover: 4,
          expectedStockoutDate: daysFromRef(4),
          expectedShortageQuantity: 10,
          riskLevel: 'critical',
        },
      ],
      referenceDate: REF_DATE,
    });

    expect(plan.recommendations.length).toBeGreaterThanOrEqual(1);
    const totalAllocated = plan.recommendations.reduce((s, r) => s + r.recommendedQuantity, 0);
    // Donor B has 100 usable, safety floor = (5 + 3) * 2 = 16 -> max safe surplus 84, valid lot = 80
    expect(totalAllocated).toBeLessThanOrEqual(80);
    // Short-expiry batch MX-SHORT must never be allocated
    const allocatedBatchNumbers = plan.recommendations.flatMap((r) =>
      r.allocatedLots.map((l) => l.batchNumber)
    );
    expect(allocatedBatchNumbers).not.toContain('MX-SHORT');
    expect(allocatedBatchNumbers).toContain('MX-VALID');
  });
});

describe('Procurement & Decision Intelligence Engines', () => {
  it('eliminates procurement when redistribution satisfies target stock', () => {
    const proc = computeProcurementRecommendation({
      facilityId: 'facA',
      facilityName: 'Facility A',
      medicineId: 'medR1',
      medicineName: 'Ondansetron 4mg',
      unitCostUsd: 5.5,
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

    expect(proc).not.toBeNull();
    expect(proc!.resolvedByRedistribution).toBe(true);
    expect(proc!.recommendedQuantity).toBe(0);
    expect(proc!.recommendedQuantityBeforeRedistribution).toBeGreaterThan(0);
  });

  it('produces traceable WHAT / WHY / IMPACT / ACTION / EVIDENCE decisions', () => {
    const decisions = synthesizeOperationalDecisions({
      stockouts: [
        {
          facilityId: 'facA',
          facilityName: 'Facility A',
          medicineId: 'medS1',
          medicineName: 'Vancomycin 500mg',
          usableStock: 6,
          forecastDailyDemand: 3,
          daysOfCover: 2,
          expectedStockoutDate: daysFromRef(2).toISOString(),
          expectedShortageQuantity: 24,
          riskLevel: 'critical',
          confidence: 'high',
          explanation: 'Projected stockout in 2 days.',
        },
      ],
      expiryLots: [],
      redistributions: [],
      procurements: [],
    });

    expect(decisions).toHaveLength(1);
    expect(decisions[0]!.what).toContain('Vancomycin 500mg');
    expect(decisions[0]!.evidence.daysOfCover).toBe(2);
  });
});
