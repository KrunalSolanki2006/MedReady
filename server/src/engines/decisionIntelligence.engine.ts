import type { RiskLevel } from '@medrelay/shared';
import type { ExpiryLotAnalysis } from './expiryIntelligence.engine.js';
import type { ProcurementRecommendationResult } from './procurement.engine.js';
import type { RedistributionCandidateResult } from './redistribution.engine.js';

export interface StockoutAlertInput {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  usableStock: number;
  forecastDailyDemand: number;
  daysOfCover: number;
  expectedStockoutDate: string | null;
  expectedShortageQuantity: number;
  riskLevel: RiskLevel;
  confidence: 'high' | 'medium' | 'low';
  explanation: string;
}

export interface OperationalDecisionItem {
  id: string;
  category: 'redistribution' | 'procurement' | 'expiry_mitigation' | 'stockout_alert';
  priority: RiskLevel;
  priorityScore: number;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  what: string;
  why: string;
  impact: string;
  action: string;
  evidence: Record<string, string | number | boolean | null>;
}

const PRIORITY_SCORE: Record<RiskLevel, number> = {
  critical: 100,
  high: 75,
  moderate: 50,
  low: 25,
  healthy: 10,
};

/**
 * Centralised decision intelligence engine.
 * Synthesizes stockout predictions, expiry risks, redistribution candidates, and procurement
 * requirements into traceable WHAT / WHY / IMPACT / ACTION / EVIDENCE recommendations.
 */
export function synthesizeOperationalDecisions(params: {
  stockouts: StockoutAlertInput[];
  expiryLots: ExpiryLotAnalysis[];
  redistributions: RedistributionCandidateResult[];
  procurements: ProcurementRecommendationResult[];
}): OperationalDecisionItem[] {
  const decisions: OperationalDecisionItem[] = [];

  const transferByRecipient = new Map<string, RedistributionCandidateResult[]>();
  for (const r of params.redistributions) {
    const key = `${r.recipientFacilityId}:${r.medicineId}`;
    const list = transferByRecipient.get(key) ?? [];
    list.push(r);
    transferByRecipient.set(key, list);

    decisions.push({
      id: `redist-${r.donorFacilityId}-${r.recipientFacilityId}-${r.medicineId}`,
      category: 'redistribution',
      priority: r.recommendationScore >= 75 ? 'critical' : 'high',
      priorityScore: Math.round(r.recommendationScore) + 20,
      facilityId: r.recipientFacilityId,
      facilityName: r.recipientFacilityName,
      medicineId: r.medicineId,
      medicineName: r.medicineName,
      what: `Redistribute ${r.recommendedQuantity} units of ${r.medicineName} from ${r.donorFacilityName} to ${r.recipientFacilityName}.`,
      why: r.explanation,
      impact: `Reduces projected shortage at ${r.recipientFacilityName} by ${r.recipientShortageReduction} units and avoids ${r.expiryWasteAvoided} units of near-expiry waste while keeping donor at ${r.donorPostTransferDaysOfCover} days of cover.`,
      action: `Review and approve TransferProposal for batch(es) ${r.allocatedLots.map((l) => l.batchNumber).join(', ')} (${r.estimatedTransitMinutes} min transit).`,
      evidence: {
        donorFacility: r.donorFacilityName,
        recipientFacility: r.recipientFacilityName,
        recommendedQuantity: r.recommendedQuantity,
        estimatedTransitMinutes: r.estimatedTransitMinutes,
        travelTimeSource: r.travelTimeSource,
        donorPostTransferDaysOfCover: r.donorPostTransferDaysOfCover,
        recipientPostTransferDaysOfCover: r.recipientPostTransferDaysOfCover,
        recommendationScore: r.recommendationScore,
      },
    });
  }

  for (const p of params.procurements) {
    if (p.recommendedQuantity <= 0) continue;
    decisions.push({
      id: `proc-${p.facilityId}-${p.medicineId}`,
      category: 'procurement',
      priority: p.urgency,
      priorityScore: PRIORITY_SCORE[p.urgency] + 10,
      facilityId: p.facilityId,
      facilityName: p.facilityName,
      medicineId: p.medicineId,
      medicineName: p.medicineName,
      what: `Initiate procurement of ${p.recommendedQuantity} units of ${p.medicineName} for ${p.facilityName}.`,
      why: p.reason,
      impact: `Avoids an estimated ${p.estimatedShortageAvoided} units of unmet demand after lead time (${p.supplierLeadTimeDays} days); estimated order cost $${p.estimatedCostUsd.toFixed(2)}.`,
      action: `Issue purchase order by ${p.suggestedOrderDate.slice(0, 10)} for delivery by ${p.expectedDeliveryDate.slice(0, 10)}.`,
      evidence: {
        currentUsableStock: p.currentUsableStock,
        targetStock: p.targetStock,
        projectedStockAtLeadTime: p.projectedStockAtLeadTime,
        netShortfallAfterTransfers: p.netShortfallAfterTransfers,
        recommendedQuantityBeforeRedistribution: p.recommendedQuantityBeforeRedistribution,
        recommendedQuantity: p.recommendedQuantity,
        supplierLeadTimeDays: p.supplierLeadTimeDays,
      },
    });
  }

  for (const s of params.stockouts) {
    if (s.riskLevel !== 'critical' && s.riskLevel !== 'high') continue;
    const key = `${s.facilityId}:${s.medicineId}`;
    const hasTransfer = (transferByRecipient.get(key)?.length ?? 0) > 0;
    if (hasTransfer) continue; // Already surfaced as an actionable redistribution

    decisions.push({
      id: `stockout-${s.facilityId}-${s.medicineId}`,
      category: 'stockout_alert',
      priority: s.riskLevel,
      priorityScore: PRIORITY_SCORE[s.riskLevel],
      facilityId: s.facilityId,
      facilityName: s.facilityName,
      medicineId: s.medicineId,
      medicineName: s.medicineName,
      what: `${s.medicineName} at ${s.facilityName} is at ${s.riskLevel} stockout risk (${s.daysOfCover} days of cover).`,
      why: s.explanation,
      impact: `If unaddressed, an estimated ${s.expectedShortageQuantity} units of demand will go unmet${s.expectedStockoutDate ? ` starting ${s.expectedStockoutDate.slice(0, 10)}` : ''}.`,
      action: `No safe intra-network donor is available; expedite external procurement or clinical substitution review.`,
      evidence: {
        usableStock: s.usableStock,
        forecastDailyDemand: s.forecastDailyDemand,
        daysOfCover: s.daysOfCover,
        expectedStockoutDate: s.expectedStockoutDate,
        expectedShortageQuantity: s.expectedShortageQuantity,
        confidence: s.confidence,
      },
    });
  }

  for (const lot of params.expiryLots) {
    if (lot.bucket === 'expired' || lot.projectedUnusedBeforeExpiry <= 0) {
      if (lot.bucket !== 'expired' && lot.riskLevel !== 'critical' && lot.riskLevel !== 'high') {
        continue;
      }
      decisions.push({
        id: `expiry-${lot.lotId}`,
        category: 'expiry_mitigation',
        priority: lot.riskLevel,
        priorityScore: PRIORITY_SCORE[lot.riskLevel] - 5,
        facilityId: lot.facilityId,
        facilityName: lot.facilityName,
        medicineId: lot.medicineId,
        medicineName: lot.medicineName,
        what:
          lot.bucket === 'expired'
            ? `Batch ${lot.batchNumber} of ${lot.medicineName} at ${lot.facilityName} has expired (${lot.currentQuantity} units).`
            : `Batch ${lot.batchNumber} of ${lot.medicineName} at ${lot.facilityName} has ${lot.projectedUnusedBeforeExpiry} units at expiry risk.`,
        why: lot.explanation,
        impact: `$${lot.estimatedValueAtRiskUsd.toFixed(2)} in inventory value at risk of wastage or unsafe dispensing.`,
        action:
          lot.bucket === 'expired'
            ? `Immediately quarantine and dispose of batch ${lot.batchNumber} per pharmacy protocol.`
            : `Enforce FEFO dispensing for batch ${lot.batchNumber} and review redistribution or procurement deferral.`,
        evidence: {
          batchNumber: lot.batchNumber,
          daysToExpiry: lot.daysToExpiry,
          usableQuantity: lot.usableQuantity,
          projectedUnusedBeforeExpiry: lot.projectedUnusedBeforeExpiry,
          estimatedValueAtRiskUsd: lot.estimatedValueAtRiskUsd,
          redistributionEligible: lot.redistributionEligible,
        },
      });
    }
  }

  decisions.sort((a, b) => b.priorityScore - a.priorityScore);
  return decisions;
}
