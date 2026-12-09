import type { RiskLevel } from '@medrelay/shared';

export interface ProcurementInput {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  unitCostUsd: number;
  forecastDailyDemand: number;
  currentUsableStock: number;
  reservedStock: number;
  confirmedInboundWithinHorizon: number;
  incomingTransfers: number;
  supplierLeadTimeDays: number;
  reviewPeriodDays: number;
  safetyStockDays: number;
  minOrderQuantity: number;
  packSize: number;
  expectedStockoutDate: Date | null;
  riskLevel: RiskLevel;
  referenceDate?: Date;
}

export interface ProcurementRecommendationResult {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  recommendedQuantity: number;
  recommendedQuantityBeforeRedistribution: number;
  netShortfallAfterTransfers: number;
  resolvedByRedistribution: boolean;
  currentUsableStock: number;
  projectedStockAtLeadTime: number;
  supplierLeadTimeDays: number;
  targetStock: number;
  suggestedOrderDate: string;
  expectedDeliveryDate: string;
  estimatedShortageAvoided: number;
  estimatedCostUsd: number;
  urgency: RiskLevel;
  reason: string;
}

const MS_PER_DAY = 86_400_000;

function roundUpToPackSize(qty: number, minOrderQty: number, packSize: number): number {
  if (qty <= 0) return 0;
  const bounded = Math.max(qty, minOrderQty);
  const safePack = Math.max(1, packSize);
  return Math.ceil(bounded / safePack) * safePack;
}

/**
 * Intelligent procurement engine.
 * Target stock = Forecast daily demand * (Supplier lead time + Review period) + Safety stock.
 * Accounts for confirmed inbound POs, incoming transfers, MOQ, and pack sizes.
 */
export function computeProcurementRecommendation(
  input: ProcurementInput
): ProcurementRecommendationResult | null {
  const refDate = input.referenceDate ?? new Date();
  const demand = Math.max(0, input.forecastDailyDemand);
  const safetyStockUnits = demand * input.safetyStockDays;

  const targetStock = Number(
    (demand * (input.supplierLeadTimeDays + input.reviewPeriodDays) + safetyStockUnits).toFixed(2)
  );

  const demandDuringLeadTime = demand * input.supplierLeadTimeDays;

  // Projected stock at lead time BEFORE redistribution
  const projectedBeforeTransfers = Number(
    Math.max(
      0,
      input.currentUsableStock + input.confirmedInboundWithinHorizon - demandDuringLeadTime
    ).toFixed(2)
  );

  // Projected stock at lead time AFTER redistribution
  const projectedStockAtLeadTime = Number(
    Math.max(
      0,
      input.currentUsableStock +
        input.confirmedInboundWithinHorizon +
        input.incomingTransfers -
        demandDuringLeadTime
    ).toFixed(2)
  );

  // Effective supply position including incoming POs and transfers
  const supplyBeforeTransfers = input.currentUsableStock + input.confirmedInboundWithinHorizon;
  const supplyAfterTransfers = supplyBeforeTransfers + input.incomingTransfers;

  const rawShortfallBefore = Math.max(0, targetStock - supplyBeforeTransfers);
  const rawShortfallAfter = Math.max(0, targetStock - supplyAfterTransfers);

  const recommendedQuantityBeforeRedistribution = roundUpToPackSize(
    Math.ceil(rawShortfallBefore),
    input.minOrderQuantity,
    input.packSize
  );

  const recommendedQuantity = roundUpToPackSize(
    Math.ceil(rawShortfallAfter),
    input.minOrderQuantity,
    input.packSize
  );

  const resolvedByRedistribution =
    recommendedQuantityBeforeRedistribution > 0 && recommendedQuantity === 0;

  if (recommendedQuantity === 0 && !resolvedByRedistribution) {
    return null;
  }

  const orderDateMs = input.expectedStockoutDate
    ? Math.max(
        refDate.getTime(),
        input.expectedStockoutDate.getTime() - input.supplierLeadTimeDays * MS_PER_DAY
      )
    : refDate.getTime();

  const deliveryDateMs = orderDateMs + input.supplierLeadTimeDays * MS_PER_DAY;
  const estimatedShortageAvoided = Number(
    Math.max(0, demandDuringLeadTime - projectedBeforeTransfers - input.incomingTransfers).toFixed(2)
  );

  const reason = resolvedByRedistribution
    ? `Redistribution of ${input.incomingTransfers} units satisfies target stock (${targetStock} units), eliminating external procurement of ${recommendedQuantityBeforeRedistribution} units.`
    : input.incomingTransfers > 0
      ? `After ${input.incomingTransfers} units from intra-network redistribution and ${input.confirmedInboundWithinHorizon} inbound PO units, a net shortfall of ${Math.ceil(rawShortfallAfter)} units remains against target stock (${targetStock}). Rounded to ${recommendedQuantity} units (MOQ ${input.minOrderQuantity}, pack ${input.packSize}).`
      : `Current usable stock (${input.currentUsableStock}) + inbound POs (${input.confirmedInboundWithinHorizon}) falls short of target stock (${targetStock}) by ${Math.ceil(rawShortfallAfter)} units. Order ${recommendedQuantity} units (MOQ ${input.minOrderQuantity}, pack ${input.packSize}).`;

  return {
    facilityId: input.facilityId,
    facilityName: input.facilityName,
    medicineId: input.medicineId,
    medicineName: input.medicineName,
    recommendedQuantity,
    recommendedQuantityBeforeRedistribution,
    netShortfallAfterTransfers: Number(rawShortfallAfter.toFixed(2)),
    resolvedByRedistribution,
    currentUsableStock: input.currentUsableStock,
    projectedStockAtLeadTime,
    supplierLeadTimeDays: input.supplierLeadTimeDays,
    targetStock,
    suggestedOrderDate: new Date(orderDateMs).toISOString(),
    expectedDeliveryDate: new Date(deliveryDateMs).toISOString(),
    estimatedShortageAvoided,
    estimatedCostUsd: Number((recommendedQuantity * input.unitCostUsd).toFixed(2)),
    urgency: input.riskLevel,
    reason,
  };
}
