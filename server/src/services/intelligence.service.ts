import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import {
  analyzeLotExpiry,
  type ExpiryAnalysisResult,
  type ExpiryLotInput,
} from '../engines/expiryIntelligence.engine.js';
import {
  computeDemandForecast,
  type ForecastingConfig,
} from '../engines/forecasting.engine.js';
import {
  computeProcurementRecommendation,
  type ProcurementRecommendationResult,
} from '../engines/procurement.engine.js';
import {
  computeRedistributionPlan,
  estimateHaversineTravel,
  type FacilityMedicineState,
  type RedistributionEngineOutput,
  type TravelEstimate,
} from '../engines/redistribution.engine.js';
import {
  simulateLotAwareStockout,
  type StockoutSimulationResult,
} from '../engines/stockoutSimulation.engine.js';
import {
  synthesizeOperationalDecisions,
  type OperationalDecisionItem,
  type StockoutAlertInput,
} from '../engines/decisionIntelligence.engine.js';
import { computeRouteMatrix } from '../integrations/routesClient.js';
import { getDrivingDirections } from './serpapi/googleMapsDirectionsService.js';
import {
  DailyConsumptionModel,
  FacilityModel,
  ForecastSnapshotModel,
  InboundShipmentModel,
  InventoryLotModel,
  MedicineModel,
  SupplierModel,
} from '../models/index.js';

export interface FacilityMedicineForecastView {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  sku: string;
  criticality: string;
  forecastDailyDemand: number;
  avg7d: number;
  avg30d: number;
  confidence: 'high' | 'medium' | 'low';
  forecastMethod: string;
  incompleteDataDetected: boolean;
  spikeAlerts: string[];
  simulation: StockoutSimulationResult;
}

export interface NetworkIntelligenceBundle {
  generatedAt: string;
  forecasts: FacilityMedicineForecastView[];
  expiry: ExpiryAnalysisResult;
  redistribution: RedistributionEngineOutput;
  procurement: ProcurementRecommendationResult[];
  decisions: OperationalDecisionItem[];
}

export async function runNetworkIntelligence(params: {
  organisationId: string;
  facilityId?: string;
  medicineId?: string;
  persistSnapshots?: boolean;
  forecastingConfig?: Partial<ForecastingConfig>;
}): Promise<NetworkIntelligenceBundle> {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 35 * 86_400_000);

  const facilityQuery: Record<string, unknown> = { organisationId: params.organisationId };
  const medicineQuery: Record<string, unknown> = {
    organisationId: params.organisationId,
    isActive: true,
  };
  if (params.medicineId) {
    medicineQuery._id = params.medicineId;
  }

  const lotQuery: Record<string, unknown> = { organisationId: params.organisationId };
  const consumptionQuery: Record<string, unknown> = {
    organisationId: params.organisationId,
    date: { $gte: thirtyDaysAgo },
  };
  const inboundQuery: Record<string, unknown> = {
    organisationId: params.organisationId,
    status: { $in: ['scheduled', 'in_transit', 'arrived'] },
  };

  if (params.medicineId) {
    lotQuery.medicineId = params.medicineId;
    consumptionQuery.medicineId = params.medicineId;
    inboundQuery.medicineId = params.medicineId;
  }

  // Note: For redistribution we need all facilities in the org, even if filtering forecasts by facilityId
  const [facilities, medicines, lots, consumptions, inboundShipments, suppliers] =
    await Promise.all([
      FacilityModel.find(facilityQuery).lean(),
      MedicineModel.find(medicineQuery).lean(),
      InventoryLotModel.find(lotQuery).lean(),
      DailyConsumptionModel.find(consumptionQuery).lean(),
      InboundShipmentModel.find(inboundQuery).lean(),
      SupplierModel.find({ organisationId: params.organisationId, isActive: true }).lean(),
    ]);

  const facilityMap = new Map(facilities.map((f) => [f._id.toString(), f]));
  const medicineMap = new Map(medicines.map((m) => [m._id.toString(), m]));

  const defaultLeadTime =
    suppliers.length > 0
      ? Math.round(
          suppliers.reduce((sum, s) => sum + s.averageLeadTimeDays, 0) / suppliers.length
        )
      : undefined;

  const lotsByFM = new Map<string, typeof lots>();
  for (const lot of lots) {
    const key = `${lot.facilityId.toString()}:${lot.medicineId.toString()}`;
    const list = lotsByFM.get(key) ?? [];
    list.push(lot);
    lotsByFM.set(key, list);
  }

  const consumptionByFM = new Map<string, typeof consumptions>();
  for (const c of consumptions) {
    const key = `${c.facilityId.toString()}:${c.medicineId.toString()}`;
    const list = consumptionByFM.get(key) ?? [];
    list.push(c);
    consumptionByFM.set(key, list);
  }

  const inboundByFM = new Map<string, typeof inboundShipments>();
  for (const s of inboundShipments) {
    const key = `${s.facilityId.toString()}:${s.medicineId.toString()}`;
    const list = inboundByFM.get(key) ?? [];
    list.push(s);
    inboundByFM.set(key, list);
  }

  const forecasts: FacilityMedicineForecastView[] = [];
  const demandByFM = new Map<string, number>();
  const states: FacilityMedicineState[] = [];

  for (const facility of facilities) {
    const fId = facility._id.toString();
    for (const medicine of medicines) {
      const mId = medicine._id.toString();
      const key = `${fId}:${mId}`;

      const fmLots = lotsByFM.get(key) ?? [];
      const fmConsumptions = consumptionByFM.get(key) ?? [];
      const fmInbounds = inboundByFM.get(key) ?? [];

      // Skip pairs with neither lots nor consumption nor inbound
      if (fmLots.length === 0 && fmConsumptions.length === 0 && fmInbounds.length === 0) {
        continue;
      }

      const demandResult = computeDemandForecast(
        fmConsumptions.map((c) => ({
          date: new Date(c.date),
          quantityDispensed: c.quantityDispensed,
          isOutlier: c.isOutlier,
        })),
        now,
        params.forecastingConfig
      );

      demandByFM.set(key, demandResult.forecastDailyDemand);

      const simulation = simulateLotAwareStockout({
        lots: fmLots.map((l) => ({
          lotId: l._id.toString(),
          batchNumber: l.batchNumber,
          currentQuantity: l.currentQuantity,
          reservedQuantity: l.reservedQuantity,
          quarantinedQuantity: l.quarantinedQuantity,
          expiryDate: new Date(l.expiryDate),
          status: l.status,
        })),
        inboundShipments: fmInbounds.map((s) => ({
          expectedArrivalDate: new Date(s.expectedArrivalDate),
          remainingQuantity: Math.max(0, s.expectedQuantity - s.receivedQuantity),
        })),
        forecastDailyDemand: demandResult.forecastDailyDemand,
        safetyStockDays: medicine.reorderConfig.safetyStockDays,
        reorderPointDays: medicine.reorderConfig.reorderPointDays,
        leadTimeDays: medicine.reorderConfig.leadTimeDays,
        criticality: medicine.criticality,
        horizonDays: 30,
        referenceDate: now,
      });

      const mergedDrivers = [...demandResult.drivers, ...simulation.primaryDrivers];

      forecasts.push({
        facilityId: fId,
        facilityName: facility.name,
        medicineId: mId,
        medicineName: `${medicine.genericName} ${medicine.strength}`,
        sku: medicine.sku,
        criticality: medicine.criticality,
        forecastDailyDemand: demandResult.forecastDailyDemand,
        avg7d: demandResult.avg7d,
        avg30d: demandResult.avg30d,
        confidence: demandResult.confidence,
        forecastMethod: demandResult.forecastMethod,
        incompleteDataDetected: demandResult.incompleteDataDetected,
        spikeAlerts: demandResult.spikeAlerts,
        simulation: {
          ...simulation,
          primaryDrivers: mergedDrivers,
          explanation: mergedDrivers.join('. ') + '.',
        },
      });

      states.push({
        facilityId: fId,
        medicineId: mId,
        usableStock: simulation.currentUsableStock,
        forecastDailyDemand: demandResult.forecastDailyDemand,
        daysOfCover: simulation.daysOfCover,
        expectedStockoutDate: simulation.expectedStockoutDate
          ? new Date(simulation.expectedStockoutDate)
          : null,
        expectedShortageQuantity: simulation.expectedShortageQuantity,
        riskLevel: simulation.riskLevel,
      });
    }
  }

  if (params.persistSnapshots && forecasts.length > 0) {
    await ForecastSnapshotModel.insertMany(
      forecasts.map((f) => ({
        organisationId: params.organisationId,
        facilityId: f.facilityId,
        medicineId: f.medicineId,
        computedAt: now,
        usableStock: f.simulation.currentUsableStock,
        reservedStock: f.simulation.reservedStock,
        quarantinedStock: f.simulation.quarantinedStock,
        expiringWithin30Days: f.simulation.expiringWithin30Days,
        avgDailyConsumption7d: f.avg7d,
        avgDailyConsumption30d: f.avg30d,
        weightedDailyDemand: f.forecastDailyDemand,
        daysOfCover: f.simulation.daysOfCover,
        predictedStockoutDate: f.simulation.expectedStockoutDate
          ? new Date(f.simulation.expectedStockoutDate)
          : null,
        expectedShortageQuantity: f.simulation.expectedShortageQuantity,
        riskLevel: f.simulation.riskLevel,
        confidence: f.confidence,
        forecastMethod: f.forecastMethod,
        explanation: f.simulation.explanation,
        primaryDrivers: f.simulation.primaryDrivers,
        inboundWithinLeadTime: f.simulation.inboundWithinLeadTime,
      }))
    );
  }

  // Expiry Intelligence
  const expiryInputs: ExpiryLotInput[] = lots
    .map((l): ExpiryLotInput | null => {
      const fac = facilityMap.get(l.facilityId.toString());
      const med = medicineMap.get(l.medicineId.toString());
      if (!fac || !med) return null;
      return {
        lotId: l._id.toString(),
        facilityId: l.facilityId.toString(),
        facilityName: fac.name,
        medicineId: l.medicineId.toString(),
        medicineName: `${med.genericName} ${med.strength}`,
        batchNumber: l.batchNumber,
        currentQuantity: l.currentQuantity,
        reservedQuantity: l.reservedQuantity,
        quarantinedQuantity: l.quarantinedQuantity,
        expiryDate: new Date(l.expiryDate),
        status: l.status,
        unitCostUsd: med.unitCostUsd,
      };
    })
    .filter((x): x is ExpiryLotInput => x !== null);

  const expiry = analyzeLotExpiry(expiryInputs, demandByFM, now);

  // Step 1: Identify & rank eligible donor-recipient pairs locally first (credit-conscious)
  const initialPlan = computeRedistributionPlan({
    facilities: facilities.map((f) => ({
      facilityId: f._id.toString(),
      facilityName: f.name,
      operatingStatus: f.operatingStatus,
      supportedStorage: f.supportedStorage,
      coordinates: f.coordinates,
    })),
    medicines: medicines.map((m) => ({
      medicineId: m._id.toString(),
      genericName: m.genericName,
      strength: m.strength,
      dosageForm: m.dosageForm,
      unit: m.unit,
      criticality: m.criticality,
      storageRequirement: m.storageRequirement,
      safetyStockDays: m.reorderConfig.safetyStockDays,
      reorderPointDays: m.reorderConfig.reorderPointDays,
    })),
    lots: lots.map((l) => ({
      lotId: l._id.toString(),
      facilityId: l.facilityId.toString(),
      medicineId: l.medicineId.toString(),
      batchNumber: l.batchNumber,
      currentQuantity: l.currentQuantity,
      reservedQuantity: l.reservedQuantity,
      quarantinedQuantity: l.quarantinedQuantity,
      expiryDate: new Date(l.expiryDate),
      status: l.status,
      storageRequirement: l.storageRequirement,
    })),
    states,
    referenceDate: now,
  });

  // Step 2: Select top 3-5 unique (donor, recipient) pairs for live/cached route resolution
  const topPairs = new Map<string, { donorId: string; recipientId: string }>();
  for (const rec of initialPlan.recommendations) {
    const key = `${rec.donorFacilityId}->${rec.recipientFacilityId}`;
    if (!topPairs.has(key) && topPairs.size < 5) {
      topPairs.set(key, {
        donorId: rec.donorFacilityId,
        recipientId: rec.recipientFacilityId,
      });
    }
  }

  const travelCache = new Map<string, TravelEstimate>();
  const getTravelKey = (a: string, b: string) => `${a}->${b}`;
  const HANDLING_BUFFER_MINUTES = 30;

  if (topPairs.size > 0 && env.GOOGLE_MAPS_API_KEY) {
    const pairList = Array.from(topPairs.values());
    const originFacs = pairList.map((p) => facilityMap.get(p.donorId)).filter(Boolean);
    const destFacs = pairList.map((p) => facilityMap.get(p.recipientId)).filter(Boolean);
    if (originFacs.length > 0 && destFacs.length > 0) {
      try {
        const matrix = await computeRouteMatrix(
          originFacs.map((f) => f!.coordinates),
          destFacs.map((f) => f!.coordinates)
        );
        for (const entry of matrix) {
          const orig = originFacs[entry.originIndex];
          const dest = destFacs[entry.destinationIndex];
          if (orig && dest && entry.condition === 'ROUTE_EXISTS') {
            travelCache.set(getTravelKey(orig._id.toString(), dest._id.toString()), {
              distanceKm: Number((entry.distanceMeters / 1000).toFixed(1)),
              transitMinutes:
                Math.max(1, Math.round(entry.durationSeconds / 60)) + HANDLING_BUFFER_MINUTES,
              source: 'google_routes',
            });
          }
        }
      } catch (err) {
        logger.warn('Google Route Matrix failed; checking SerpAPI or Haversine fallback', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  } else if (topPairs.size > 0 && env.SERPAPI_API_KEY) {
    for (const pair of topPairs.values()) {
      const donor = facilityMap.get(pair.donorId);
      const recipient = facilityMap.get(pair.recipientId);
      if (!donor || !recipient) continue;
      try {
        const dir = await getDrivingDirections({
          originFacilityId: pair.donorId,
          destinationFacilityId: pair.recipientId,
          origin: donor.coordinates,
          destination: recipient.coordinates,
        });
        travelCache.set(getTravelKey(pair.donorId, pair.recipientId), {
          distanceKm: Number((dir.distanceMeters / 1000).toFixed(1)),
          transitMinutes: dir.durationMinutes + HANDLING_BUFFER_MINUTES,
          source: 'google_routes',
        });
      } catch (err) {
        logger.warn('SerpAPI driving directions failed; using simulated Haversine fallback', {
          donorId: pair.donorId,
          recipientId: pair.recipientId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  // Step 3: Re-run redistribution ranking with verified travel times when available
  const redistribution =
    travelCache.size === 0
      ? initialPlan
      : computeRedistributionPlan({
          facilities: facilities.map((f) => ({
            facilityId: f._id.toString(),
            facilityName: f.name,
            operatingStatus: f.operatingStatus,
            supportedStorage: f.supportedStorage,
            coordinates: f.coordinates,
          })),
          medicines: medicines.map((m) => ({
            medicineId: m._id.toString(),
            genericName: m.genericName,
            strength: m.strength,
            dosageForm: m.dosageForm,
            unit: m.unit,
            criticality: m.criticality,
            storageRequirement: m.storageRequirement,
            safetyStockDays: m.reorderConfig.safetyStockDays,
            reorderPointDays: m.reorderConfig.reorderPointDays,
          })),
          lots: lots.map((l) => ({
            lotId: l._id.toString(),
            facilityId: l.facilityId.toString(),
            medicineId: l.medicineId.toString(),
            batchNumber: l.batchNumber,
            currentQuantity: l.currentQuantity,
            reservedQuantity: l.reservedQuantity,
            quarantinedQuantity: l.quarantinedQuantity,
            expiryDate: new Date(l.expiryDate),
            status: l.status,
            storageRequirement: l.storageRequirement,
          })),
          states,
          travelResolver: (donor, recipient) => {
            const cached = travelCache.get(getTravelKey(donor.facilityId, recipient.facilityId));
            if (cached) return cached;
            return estimateHaversineTravel(donor.coordinates, recipient.coordinates);
          },
          referenceDate: now,
        });

  // Incoming transfer quantities per (recipientFacilityId:medicineId)
  const incomingTransfersByFM = new Map<string, number>();
  for (const rec of redistribution.recommendations) {
    const key = `${rec.recipientFacilityId}:${rec.medicineId}`;
    incomingTransfersByFM.set(
      key,
      (incomingTransfersByFM.get(key) ?? 0) + rec.recommendedQuantity
    );
  }

  // Procurement Intelligence (post-redistribution net shortfall)
  const procurement: ProcurementRecommendationResult[] = [];
  for (const f of forecasts) {
    const med = medicineMap.get(f.medicineId);
    if (!med) continue;
    const key = `${f.facilityId}:${f.medicineId}`;
    const incomingTransfers = incomingTransfersByFM.get(key) ?? 0;
    const leadTimeDays = med.reorderConfig.leadTimeDays ?? defaultLeadTime ?? 5;

    const proc = computeProcurementRecommendation({
      facilityId: f.facilityId,
      facilityName: f.facilityName,
      medicineId: f.medicineId,
      medicineName: f.medicineName,
      unitCostUsd: med.unitCostUsd,
      forecastDailyDemand: f.forecastDailyDemand,
      currentUsableStock: f.simulation.currentUsableStock,
      reservedStock: f.simulation.reservedStock,
      confirmedInboundWithinHorizon: f.simulation.inboundWithinLeadTime,
      incomingTransfers,
      supplierLeadTimeDays: leadTimeDays,
      reviewPeriodDays: med.reorderConfig.reviewPeriodDays ?? 7,
      safetyStockDays: med.reorderConfig.safetyStockDays,
      minOrderQuantity: med.reorderConfig.minOrderQuantity,
      packSize: med.reorderConfig.packSize ?? 1,
      expectedStockoutDate: f.simulation.expectedStockoutDate
        ? new Date(f.simulation.expectedStockoutDate)
        : null,
      riskLevel: f.simulation.riskLevel,
      referenceDate: now,
    });

    if (proc) {
      procurement.push(proc);
    }
  }

  const stockoutAlerts: StockoutAlertInput[] = forecasts.map((f) => ({
    facilityId: f.facilityId,
    facilityName: f.facilityName,
    medicineId: f.medicineId,
    medicineName: f.medicineName,
    usableStock: f.simulation.currentUsableStock,
    forecastDailyDemand: f.forecastDailyDemand,
    daysOfCover: f.simulation.daysOfCover,
    expectedStockoutDate: f.simulation.expectedStockoutDate,
    expectedShortageQuantity: f.simulation.expectedShortageQuantity,
    riskLevel: f.simulation.riskLevel,
    confidence: f.confidence,
    explanation: f.simulation.explanation,
  }));

  const decisions = synthesizeOperationalDecisions({
    stockouts: stockoutAlerts,
    expiryLots: expiry.lots,
    redistributions: redistribution.recommendations,
    procurements: procurement,
  });

  const filteredForecasts = params.facilityId
    ? forecasts.filter((f) => f.facilityId === params.facilityId)
    : forecasts;

  return {
    generatedAt: now.toISOString(),
    forecasts: filteredForecasts,
    expiry,
    redistribution,
    procurement,
    decisions,
  };
}
