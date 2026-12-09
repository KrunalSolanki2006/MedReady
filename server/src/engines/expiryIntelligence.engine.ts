import type { RiskLevel } from '@medrelay/shared';

export interface ExpiryLotInput {
  lotId: string;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  currentQuantity: number;
  reservedQuantity: number;
  quarantinedQuantity: number;
  expiryDate: Date;
  status: string;
  unitCostUsd: number;
}

export type ExpiryRecommendedAction =
  | 'quarantine_expired'
  | 'prioritise_fefo'
  | 'consider_redistribution'
  | 'review_excess_procurement'
  | 'monitor';

export interface ExpiryLotAnalysis {
  lotId: string;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  currentQuantity: number;
  usableQuantity: number;
  expiryDate: string;
  daysToExpiry: number;
  bucket: 'expired' | 'within_7_days' | 'within_30_days' | 'within_60_days' | 'within_90_days' | 'beyond_90_days';
  projectedConsumableBeforeExpiry: number;
  projectedUnusedBeforeExpiry: number;
  estimatedValueAtRiskUsd: number;
  riskLevel: RiskLevel;
  redistributionEligible: boolean;
  recommendedActions: ExpiryRecommendedAction[];
  explanation: string;
}

export interface ExpirySummaryBuckets {
  alreadyExpiredQuantity: number;
  expiringWithin7DaysQuantity: number;
  expiringWithin30DaysQuantity: number;
  expiringWithin60DaysQuantity: number;
  expiringWithin90DaysQuantity: number;
  totalProjectedWasteQuantity: number;
  totalValueAtRiskUsd: number;
}

export interface ExpiryAnalysisResult {
  summary: ExpirySummaryBuckets;
  lots: ExpiryLotAnalysis[];
}

const MS_PER_DAY = 86_400_000;

/**
 * Lot-level expiry intelligence engine.
 * Projects unused stock before expiry using FEFO consumption across competing lots.
 * Never marks expired or quarantined lots as redistribution-eligible.
 */
export function analyzeLotExpiry(
  lots: ExpiryLotInput[],
  demandByFacilityMedicine: Map<string, number>,
  referenceDate: Date = new Date()
): ExpiryAnalysisResult {
  const refMs = referenceDate.getTime();

  // Group lots by facilityId:medicineId to model FEFO consumption queue
  const grouped = new Map<string, ExpiryLotInput[]>();
  for (const lot of lots) {
    if (lot.currentQuantity <= 0 || lot.status === 'depleted') continue;
    const key = `${lot.facilityId}:${lot.medicineId}`;
    const list = grouped.get(key) ?? [];
    list.push(lot);
    grouped.set(key, list);
  }

  const summary: ExpirySummaryBuckets = {
    alreadyExpiredQuantity: 0,
    expiringWithin7DaysQuantity: 0,
    expiringWithin30DaysQuantity: 0,
    expiringWithin60DaysQuantity: 0,
    expiringWithin90DaysQuantity: 0,
    totalProjectedWasteQuantity: 0,
    totalValueAtRiskUsd: 0,
  };

  const results: ExpiryLotAnalysis[] = [];

  for (const [key, groupLots] of grouped.entries()) {
    const dailyDemand = Math.max(0, demandByFacilityMedicine.get(key) ?? 0);
    const sortedLots = [...groupLots].sort(
      (a, b) => a.expiryDate.getTime() - b.expiryDate.getTime()
    );

    let cumulativeEarlierUsable = 0;

    for (const lot of sortedLots) {
      const daysToExpiry = Math.floor((lot.expiryDate.getTime() - refMs) / MS_PER_DAY);
      const usableQuantity =
        lot.status === 'available'
          ? Math.max(0, lot.currentQuantity - lot.reservedQuantity - lot.quarantinedQuantity)
          : 0;

      let bucket: ExpiryLotAnalysis['bucket'] = 'beyond_90_days';
      if (daysToExpiry <= 0 || lot.status === 'expired') {
        bucket = 'expired';
        summary.alreadyExpiredQuantity += lot.currentQuantity;
      } else if (daysToExpiry <= 7) {
        bucket = 'within_7_days';
        summary.expiringWithin7DaysQuantity += usableQuantity;
      } else if (daysToExpiry <= 30) {
        bucket = 'within_30_days';
        summary.expiringWithin30DaysQuantity += usableQuantity;
      } else if (daysToExpiry <= 60) {
        bucket = 'within_60_days';
        summary.expiringWithin60DaysQuantity += usableQuantity;
      } else if (daysToExpiry <= 90) {
        bucket = 'within_90_days';
        summary.expiringWithin90DaysQuantity += usableQuantity;
      }

      const isQuarantinedOrExpired =
        bucket === 'expired' || lot.status === 'quarantined' || lot.status === 'recalled';

      let projectedConsumableBeforeExpiry = 0;
      let projectedUnusedBeforeExpiry = 0;

      if (isQuarantinedOrExpired) {
        projectedConsumableBeforeExpiry = 0;
        projectedUnusedBeforeExpiry = lot.currentQuantity;
      } else {
        const totalDemandBeforeExpiry = dailyDemand * Math.max(0, daysToExpiry);
        const demandLeftForThisLot = Math.max(0, totalDemandBeforeExpiry - cumulativeEarlierUsable);
        projectedConsumableBeforeExpiry = Number(
          Math.min(usableQuantity, demandLeftForThisLot).toFixed(2)
        );
        projectedUnusedBeforeExpiry = Number(
          Math.max(0, usableQuantity - projectedConsumableBeforeExpiry).toFixed(2)
        );
        cumulativeEarlierUsable += usableQuantity;
      }

      const estimatedValueAtRiskUsd = Number(
        (projectedUnusedBeforeExpiry * lot.unitCostUsd).toFixed(2)
      );
      summary.totalProjectedWasteQuantity += projectedUnusedBeforeExpiry;
      summary.totalValueAtRiskUsd += estimatedValueAtRiskUsd;

      const recommendedActions: ExpiryRecommendedAction[] = [];
      let riskLevel: RiskLevel = 'healthy';
      let redistributionEligible = false;

      if (bucket === 'expired') {
        riskLevel = 'critical';
        recommendedActions.push('quarantine_expired');
      } else if (lot.status === 'quarantined' || lot.status === 'recalled') {
        riskLevel = 'high';
        recommendedActions.push('quarantine_expired');
      } else if (projectedUnusedBeforeExpiry > 0) {
        if (daysToExpiry <= 14) {
          riskLevel = 'critical';
        } else if (daysToExpiry <= 30) {
          riskLevel = 'high';
        } else if (daysToExpiry <= 90) {
          riskLevel = 'moderate';
        } else {
          riskLevel = 'low';
        }
        recommendedActions.push('prioritise_fefo');
        if (daysToExpiry >= 10) {
          recommendedActions.push('consider_redistribution');
          redistributionEligible = true;
        }
        if (daysToExpiry <= 90) {
          recommendedActions.push('review_excess_procurement');
        }
      } else if (daysToExpiry <= 30) {
        riskLevel = 'low';
        recommendedActions.push('prioritise_fefo');
      } else {
        recommendedActions.push('monitor');
      }

      const explanation = isQuarantinedOrExpired
        ? `Lot ${lot.batchNumber} is ${lot.status === 'quarantined' ? 'quarantined' : 'expired'} and must not be dispensed or redistributed.`
        : projectedUnusedBeforeExpiry > 0
          ? `At ${dailyDemand.toFixed(1)} units/day (after ${cumulativeEarlierUsable - usableQuantity} earlier-expiring units), ~${projectedUnusedBeforeExpiry} of ${usableQuantity} usable units may remain unused before expiry in ${daysToExpiry} days.`
          : `Lot ${lot.batchNumber} (${usableQuantity} usable units) is projected to be fully consumed before expiry in ${daysToExpiry} days.`;

      results.push({
        lotId: lot.lotId,
        facilityId: lot.facilityId,
        facilityName: lot.facilityName,
        medicineId: lot.medicineId,
        medicineName: lot.medicineName,
        batchNumber: lot.batchNumber,
        currentQuantity: lot.currentQuantity,
        usableQuantity,
        expiryDate: lot.expiryDate.toISOString(),
        daysToExpiry,
        bucket,
        projectedConsumableBeforeExpiry,
        projectedUnusedBeforeExpiry,
        estimatedValueAtRiskUsd,
        riskLevel,
        redistributionEligible,
        recommendedActions,
        explanation,
      });
    }
  }

  summary.totalProjectedWasteQuantity = Number(summary.totalProjectedWasteQuantity.toFixed(2));
  summary.totalValueAtRiskUsd = Number(summary.totalValueAtRiskUsd.toFixed(2));

  results.sort((a, b) => a.daysToExpiry - b.daysToExpiry);
  return { summary, lots: results };
}
