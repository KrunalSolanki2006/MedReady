import type { MedicineCriticality, RiskLevel } from '@medrelay/shared';

export interface SimulationLotInput {
  lotId: string;
  batchNumber: string;
  currentQuantity: number;
  reservedQuantity: number;
  quarantinedQuantity: number;
  expiryDate: Date;
  status: string;
}

export interface SimulationInboundInput {
  expectedArrivalDate: Date;
  remainingQuantity: number;
}

export interface StockoutSimulationInput {
  lots: SimulationLotInput[];
  inboundShipments: SimulationInboundInput[];
  forecastDailyDemand: number;
  safetyStockDays: number;
  reorderPointDays: number;
  leadTimeDays: number;
  criticality: MedicineCriticality;
  horizonDays?: number;
  referenceDate?: Date;
}

export interface DailyStockProjection {
  dayIndex: number;
  date: string;
  openingStock: number;
  inboundApplied: number;
  expiredRemoved: number;
  consumed: number;
  closingStock: number;
  unmetDemand: number;
}

export interface StockoutSimulationResult {
  currentUsableStock: number;
  reservedStock: number;
  quarantinedStock: number;
  expiringWithin30Days: number;
  inboundWithinLeadTime: number;
  daysOfCover: number;
  expectedStockoutDate: string | null;
  expectedShortageQuantity: number;
  riskLevel: RiskLevel;
  projectedSeries: DailyStockProjection[];
  explanation: string;
  primaryDrivers: string[];
}

const MS_PER_DAY = 86_400_000;

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * Day-by-day, lot-aware FEFO stockout simulation engine.
 */
export function simulateLotAwareStockout(
  input: StockoutSimulationInput
): StockoutSimulationResult {
  const horizonDays = input.horizonDays ?? 30;
  const refDay = startOfUtcDay(input.referenceDate ?? new Date());
  const demand = Math.max(0, input.forecastDailyDemand);

  let reservedStock = 0;
  let quarantinedStock = 0;
  let expiringWithin30Days = 0;

  interface ActiveLot {
    lotId: string;
    batchNumber: string;
    qty: number;
    expiryMs: number;
  }

  const activeLots: ActiveLot[] = [];
  const thirtyDaysMs = refDay.getTime() + 30 * MS_PER_DAY;

  for (const lot of input.lots) {
    reservedStock += Math.max(0, lot.reservedQuantity);
    quarantinedStock += Math.max(0, lot.quarantinedQuantity);

    if (lot.status !== 'available') continue;
    const usable = Math.max(0, lot.currentQuantity - lot.reservedQuantity - lot.quarantinedQuantity);
    const expiryMs = lot.expiryDate.getTime();
    if (usable > 0 && expiryMs > refDay.getTime()) {
      activeLots.push({
        lotId: lot.lotId,
        batchNumber: lot.batchNumber,
        qty: usable,
        expiryMs,
      });
      if (expiryMs <= thirtyDaysMs) {
        expiringWithin30Days += usable;
      }
    }
  }

  // Sort FEFO: earliest expiry first
  activeLots.sort((a, b) => a.expiryMs - b.expiryMs);

  const currentUsableStock = activeLots.reduce((sum, l) => sum + l.qty, 0);

  const leadTimeCutoffMs = refDay.getTime() + input.leadTimeDays * MS_PER_DAY;
  const inboundWithinLeadTime = input.inboundShipments
    .filter(
      (s) =>
        s.remainingQuantity > 0 &&
        s.expectedArrivalDate.getTime() >= refDay.getTime() &&
        s.expectedArrivalDate.getTime() <= leadTimeCutoffMs
    )
    .reduce((sum, s) => sum + s.remainingQuantity, 0);

  const projectedSeries: DailyStockProjection[] = [];
  let expectedStockoutDate: string | null = null;
  let daysOfCover = demand === 0 ? horizonDays : 0;
  let stockoutRecorded = false;
  let expectedShortageQuantity = 0;

  // Clone lot pool for simulation
  const pool = activeLots.map((l) => ({ ...l }));

  for (let day = 0; day < horizonDays; day++) {
    const dayStartMs = refDay.getTime() + day * MS_PER_DAY;
    const dayEndMs = dayStartMs + MS_PER_DAY;
    const dateStr = new Date(dayStartMs).toISOString().slice(0, 10);

    const openingStock = pool.reduce((sum, l) => sum + l.qty, 0);

    // 1. Apply confirmed incoming stock arriving today
    let inboundApplied = 0;
    for (const shipment of input.inboundShipments) {
      const arrivalMs = startOfUtcDay(shipment.expectedArrivalDate).getTime();
      if (arrivalMs === dayStartMs && shipment.remainingQuantity > 0) {
        inboundApplied += shipment.remainingQuantity;
        pool.push({
          lotId: `inbound-${day}`,
          batchNumber: 'INBOUND-PO',
          qty: shipment.remainingQuantity,
          expiryMs: dayStartMs + 365 * MS_PER_DAY,
        });
      }
    }
    if (inboundApplied > 0) {
      pool.sort((a, b) => a.expiryMs - b.expiryMs);
    }

    // 2. Remove expired and unusable inventory
    let expiredRemoved = 0;
    for (const lot of pool) {
      if (lot.qty > 0 && lot.expiryMs <= dayStartMs) {
        expiredRemoved += lot.qty;
        lot.qty = 0;
      }
    }

    // 3. Apply consumption using FEFO
    let remainingToConsume = demand;
    let consumed = 0;
    for (const lot of pool) {
      if (remainingToConsume <= 0) break;
      if (lot.qty <= 0 || lot.expiryMs <= dayStartMs) continue;
      const take = Math.min(lot.qty, remainingToConsume);
      lot.qty -= take;
      remainingToConsume -= take;
      consumed += take;
    }

    // 4. Calculate remaining usable inventory & 5. unmet demand
    const closingStock = Number(pool.reduce((sum, l) => sum + l.qty, 0).toFixed(2));
    const unmetDemand = Number(Math.max(0, remainingToConsume).toFixed(2));
    expectedShortageQuantity += unmetDemand;

    if (!stockoutRecorded && (unmetDemand > 0 || (demand > 0 && closingStock <= 0))) {
      stockoutRecorded = true;
      expectedStockoutDate = new Date(dayEndMs).toISOString();
      daysOfCover = day + (unmetDemand === 0 ? 1 : Number((consumed / demand).toFixed(1)));
    }

    projectedSeries.push({
      dayIndex: day,
      date: dateStr,
      openingStock: Number(openingStock.toFixed(2)),
      inboundApplied: Number(inboundApplied.toFixed(2)),
      expiredRemoved: Number(expiredRemoved.toFixed(2)),
      consumed: Number(consumed.toFixed(2)),
      closingStock,
      unmetDemand,
    });
  }

  if (!stockoutRecorded && demand > 0) {
    // Extrapolate beyond horizon if stock lasts past horizonDays
    const endStock = projectedSeries[projectedSeries.length - 1]?.closingStock ?? currentUsableStock;
    daysOfCover = Number((horizonDays + endStock / demand).toFixed(1));
  }

  // Risk classification rules
  let riskLevel: RiskLevel = 'low';
  if (
    currentUsableStock <= 0 ||
    daysOfCover <= input.safetyStockDays ||
    (expectedStockoutDate !== null && daysOfCover <= input.leadTimeDays)
  ) {
    riskLevel = 'critical';
  } else if (daysOfCover <= input.reorderPointDays) {
    riskLevel = 'high';
  } else if (daysOfCover <= input.reorderPointDays + 7) {
    riskLevel = 'moderate';
  } else if (daysOfCover > input.reorderPointDays + 14) {
    riskLevel = 'healthy';
  }

  // Escalate life_saving medicines one tier if high
  if (input.criticality === 'life_saving' && riskLevel === 'high' && daysOfCover <= input.safetyStockDays + 2) {
    riskLevel = 'critical';
  }

  const primaryDrivers: string[] = [];
  if (currentUsableStock <= 0) {
    primaryDrivers.push('Zero usable stock currently on hand');
  } else if (expectedStockoutDate) {
    primaryDrivers.push(
      `Projected stockout on ${expectedStockoutDate.slice(0, 10)} (${daysOfCover.toFixed(1)} days of cover at ${demand.toFixed(1)} units/day)`
    );
  } else {
    primaryDrivers.push(`Sufficient stock for ${horizonDays}-day simulation horizon (${daysOfCover.toFixed(1)} days of cover)`);
  }

  if (quarantinedStock > 0) {
    primaryDrivers.push(`${quarantinedStock} units currently quarantined and excluded from usable supply`);
  }
  if (expiringWithin30Days > 0) {
    primaryDrivers.push(`${expiringWithin30Days} usable units expire within 30 days`);
  }
  if (inboundWithinLeadTime === 0 && riskLevel !== 'healthy' && riskLevel !== 'low') {
    primaryDrivers.push(`No confirmed inbound shipments arriving within ${input.leadTimeDays}-day supplier lead time`);
  }

  const explanation = primaryDrivers.join('. ') + '.';

  return {
    currentUsableStock: Number(currentUsableStock.toFixed(2)),
    reservedStock: Number(reservedStock.toFixed(2)),
    quarantinedStock: Number(quarantinedStock.toFixed(2)),
    expiringWithin30Days: Number(expiringWithin30Days.toFixed(2)),
    inboundWithinLeadTime: Number(inboundWithinLeadTime.toFixed(2)),
    daysOfCover: Number(daysOfCover.toFixed(1)),
    expectedStockoutDate,
    expectedShortageQuantity: Number(expectedShortageQuantity.toFixed(2)),
    riskLevel,
    projectedSeries,
    explanation,
    primaryDrivers,
  };
}
