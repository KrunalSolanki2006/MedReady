import type {
  DosageForm,
  MedicineCriticality,
  OperatingStatus,
  RiskLevel,
  StorageRequirement,
} from '@medrelay/shared';

export interface RedistributionFacilityInfo {
  facilityId: string;
  facilityName: string;
  operatingStatus: OperatingStatus;
  supportedStorage: StorageRequirement[];
  coordinates: { latitude: number; longitude: number };
}

export interface RedistributionMedicineInfo {
  medicineId: string;
  genericName: string;
  strength: string;
  dosageForm: DosageForm;
  unit: string;
  criticality: MedicineCriticality;
  storageRequirement: StorageRequirement;
  safetyStockDays: number;
  reorderPointDays: number;
}

export interface RedistributionLotInfo {
  lotId: string;
  facilityId: string;
  medicineId: string;
  batchNumber: string;
  currentQuantity: number;
  reservedQuantity: number;
  quarantinedQuantity: number;
  expiryDate: Date;
  status: string;
  storageRequirement: StorageRequirement;
}

export interface FacilityMedicineState {
  facilityId: string;
  medicineId: string;
  usableStock: number;
  forecastDailyDemand: number;
  daysOfCover: number;
  expectedStockoutDate: Date | null;
  expectedShortageQuantity: number;
  riskLevel: RiskLevel;
}

export interface TravelEstimate {
  distanceKm: number;
  transitMinutes: number;
  source: 'google_routes' | 'simulated_haversine';
  routePolyline?: string;
}

export interface ProposedLotAllocation {
  lotId: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string;
}

export interface RedistributionCandidateResult {
  donorFacilityId: string;
  donorFacilityName: string;
  recipientFacilityId: string;
  recipientFacilityName: string;
  medicineId: string;
  medicineName: string;
  recommendedQuantity: number;
  allocatedLots: ProposedLotAllocation[];
  estimatedDistanceKm: number;
  estimatedTransitMinutes: number;
  estimatedArrivalDate: string;
  travelTimeSource: 'google_routes' | 'simulated_haversine';
  routePolyline?: string;
  recipientShortageReduction: number;
  donorProjectedRemainingStock: number;
  donorPostTransferDaysOfCover: number;
  recipientPostTransferDaysOfCover: number;
  expiryWasteAvoided: number;
  recommendationScore: number;
  passedConstraints: string[];
  rejectedConstraints: string[];
  explanation: string;
}

export interface RejectedTransferCandidate {
  donorFacilityId: string;
  donorFacilityName: string;
  recipientFacilityId: string;
  recipientFacilityName: string;
  medicineId: string;
  medicineName: string;
  rejectedConstraints: string[];
  passedConstraints: string[];
}

export interface RedistributionEngineOutput {
  recommendations: RedistributionCandidateResult[];
  rejectedCandidates: RejectedTransferCandidate[];
}

const MS_PER_DAY = 86_400_000;
const MIN_POST_ARRIVAL_SHELF_LIFE_DAYS = 5;
const DONOR_SAFETY_BUFFER_DAYS = 3;

export function estimateHaversineTravel(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number }
): TravelEstimate {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(destination.latitude - origin.latitude);
  const dLon = toRad(destination.longitude - origin.longitude);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(origin.latitude)) *
      Math.cos(toRad(destination.latitude)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  // Road tortuosity factor 1.3x, average medical courier speed 45 km/h
  const distanceKm = Number((straightKm * 1.3).toFixed(1));
  const transitMinutes = Math.max(15, Math.round((distanceKm / 45) * 60));
  return {
    distanceKm,
    transitMinutes,
    source: 'simulated_haversine',
  };
}

const CRITICALITY_WEIGHT: Record<MedicineCriticality, number> = {
  life_saving: 30,
  essential: 22,
  important: 14,
  standard: 8,
};

/**
 * Deterministic multi-facility redistribution engine.
 * Enforces safety reserve protection, cold-chain/storage compatibility, FEFO batch shelf-life,
 * transit arrival before stockout, and shared allocation tracking.
 */
export function computeRedistributionPlan(params: {
  facilities: RedistributionFacilityInfo[];
  medicines: RedistributionMedicineInfo[];
  lots: RedistributionLotInfo[];
  states: FacilityMedicineState[];
  travelResolver?: (
    donor: RedistributionFacilityInfo,
    recipient: RedistributionFacilityInfo
  ) => TravelEstimate;
  referenceDate?: Date;
}): RedistributionEngineOutput {
  const refDate = params.referenceDate ?? new Date();
  const refMs = refDate.getTime();
  const travelResolver =
    params.travelResolver ?? ((d, r) => estimateHaversineTravel(d.coordinates, r.coordinates));

  const facilityMap = new Map(params.facilities.map((f) => [f.facilityId, f]));
  const medicineMap = new Map(params.medicines.map((m) => [m.medicineId, m]));
  const stateMap = new Map(params.states.map((s) => [`${s.facilityId}:${s.medicineId}`, s]));

  // Shared mutable allocation tracker so the same donor lot stock cannot be double-allocated
  const remainingLotQty = new Map<string, number>();
  const donorRemainingUsable = new Map<string, number>();

  for (const lot of params.lots) {
    if (lot.status !== 'available') continue;
    if (lot.expiryDate.getTime() <= refMs) continue;
    const usable = Math.max(0, lot.currentQuantity - lot.reservedQuantity - lot.quarantinedQuantity);
    if (usable > 0) {
      remainingLotQty.set(lot.lotId, usable);
      const fmKey = `${lot.facilityId}:${lot.medicineId}`;
      donorRemainingUsable.set(fmKey, (donorRemainingUsable.get(fmKey) ?? 0) + usable);
    }
  }

  // Track recipient remaining deficit so we don't over-allocate to a single recipient
  const recipientDeficitRemaining = new Map<string, number>();
  const atRiskRecipients = params.states
    .filter((s) => s.riskLevel === 'critical' || s.riskLevel === 'high')
    .sort((a, b) => {
      const medA = medicineMap.get(a.medicineId);
      const medB = medicineMap.get(b.medicineId);
      const critDiff =
        (medB ? CRITICALITY_WEIGHT[medB.criticality] : 0) -
        (medA ? CRITICALITY_WEIGHT[medA.criticality] : 0);
      if (critDiff !== 0) return critDiff;
      return a.daysOfCover - b.daysOfCover;
    });

  for (const r of atRiskRecipients) {
    const med = medicineMap.get(r.medicineId);
    if (!med) continue;
    const targetUnits = med.reorderPointDays * r.forecastDailyDemand;
    const deficit = Math.max(r.expectedShortageQuantity, targetUnits - r.usableStock);
    if (deficit > 0) {
      recipientDeficitRemaining.set(`${r.facilityId}:${r.medicineId}`, Math.ceil(deficit));
    }
  }

  const recommendations: RedistributionCandidateResult[] = [];
  const rejectedCandidates: RejectedTransferCandidate[] = [];

  for (const recipientState of atRiskRecipients) {
    const rKey = `${recipientState.facilityId}:${recipientState.medicineId}`;
    let needed = recipientDeficitRemaining.get(rKey) ?? 0;
    if (needed <= 0) continue;

    const recipient = facilityMap.get(recipientState.facilityId);
    const medicine = medicineMap.get(recipientState.medicineId);
    if (!recipient || !medicine) continue;
    if (recipient.operatingStatus === 'offline') continue;

    interface ScoredDonorCandidate {
      donor: RedistributionFacilityInfo;
      donorState: FacilityMedicineState;
      travel: TravelEstimate;
      allocations: ProposedLotAllocation[];
      transferQty: number;
      donorPostStock: number;
      donorPostDoC: number;
      recipientPostDoC: number;
      expiryWasteAvoided: number;
      score: number;
      passedConstraints: string[];
    }

    const viableDonors: ScoredDonorCandidate[] = [];

    for (const donor of params.facilities) {
      if (donor.facilityId === recipient.facilityId) continue;

      const dKey = `${donor.facilityId}:${medicine.medicineId}`;
      const donorState = stateMap.get(dKey);
      const currentDonorUsable = donorRemainingUsable.get(dKey) ?? 0;
      if (!donorState || currentDonorUsable <= 0) continue;

      const passedConstraints: string[] = [];
      const rejectedConstraints: string[] = [];

      // Constraint 1: Donor operational status
      if (donor.operatingStatus !== 'operational') {
        rejectedConstraints.push(`Donor facility status is "${donor.operatingStatus}", not operational`);
      } else {
        passedConstraints.push('Donor facility is operational');
      }

      // Constraint 2: Storage & cold-chain compatibility
      if (
        !donor.supportedStorage.includes(medicine.storageRequirement) ||
        !recipient.supportedStorage.includes(medicine.storageRequirement)
      ) {
        rejectedConstraints.push(
          `Storage requirement "${medicine.storageRequirement}" not supported by both facilities`
        );
      } else {
        passedConstraints.push(`Storage compatibility verified (${medicine.storageRequirement})`);
      }

      // Constraint 3: Donor safety reserve protection
      const donorReserveFloor =
        (medicine.safetyStockDays + DONOR_SAFETY_BUFFER_DAYS) * donorState.forecastDailyDemand;
      const safeSurplus = Math.floor(currentDonorUsable - donorReserveFloor);
      if (safeSurplus <= 0) {
        rejectedConstraints.push(
          `Donor usable stock (${currentDonorUsable}) does not exceed safety reserve floor (${Math.ceil(donorReserveFloor)})`
        );
      } else {
        passedConstraints.push(
          `Donor retains safety reserve (${Math.ceil(donorReserveFloor)} units); safe surplus = ${safeSurplus}`
        );
      }

      // Constraint 4: Travel time & arrival before recipient stockout
      const travel = travelResolver(donor, recipient);
      const arrivalMs = refMs + travel.transitMinutes * 60_000;
      if (
        recipientState.expectedStockoutDate &&
        arrivalMs > recipientState.expectedStockoutDate.getTime()
      ) {
        rejectedConstraints.push(
          `Estimated arrival (${new Date(arrivalMs).toISOString().slice(0, 16)}) is after recipient stockout (${recipientState.expectedStockoutDate.toISOString().slice(0, 16)})`
        );
      } else {
        passedConstraints.push(
          `Transit time (${travel.transitMinutes} min) arrives before recipient stockout`
        );
      }

      // Constraint 5: Eligible FEFO lots (not expired/quarantined, usable after transit + shelf-life buffer)
      const minRequiredExpiryMs = arrivalMs + MIN_POST_ARRIVAL_SHELF_LIFE_DAYS * MS_PER_DAY;
      const donorLots = params.lots
        .filter(
          (l) =>
            l.facilityId === donor.facilityId &&
            l.medicineId === medicine.medicineId &&
            l.status === 'available' &&
            l.storageRequirement === medicine.storageRequirement &&
            (remainingLotQty.get(l.lotId) ?? 0) > 0
        )
        .sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime());

      const validLots = donorLots.filter((l) => l.expiryDate.getTime() >= minRequiredExpiryMs);
      if (validLots.length === 0) {
        rejectedConstraints.push(
          `No available lots remain usable at least ${MIN_POST_ARRIVAL_SHELF_LIFE_DAYS} days after transit arrival`
        );
      } else {
        passedConstraints.push(
          `${validLots.length} FEFO-eligible lot(s) pass post-transit shelf-life constraint`
        );
      }

      if (rejectedConstraints.length > 0) {
        rejectedCandidates.push({
          donorFacilityId: donor.facilityId,
          donorFacilityName: donor.facilityName,
          recipientFacilityId: recipient.facilityId,
          recipientFacilityName: recipient.facilityName,
          medicineId: medicine.medicineId,
          medicineName: `${medicine.genericName} ${medicine.strength}`,
          rejectedConstraints,
          passedConstraints,
        });
        continue;
      }

      // Compute FEFO lot allocations up to min(needed, safeSurplus)
      let targetTransfer = Math.min(needed, safeSurplus);
      const allocations: ProposedLotAllocation[] = [];
      let allocatedTotal = 0;
      let expiryWasteAvoided = 0;

      for (const lot of validLots) {
        if (targetTransfer <= 0) break;
        const avail = remainingLotQty.get(lot.lotId) ?? 0;
        if (avail <= 0) continue;
        const take = Math.min(avail, targetTransfer);
        allocations.push({
          lotId: lot.lotId,
          batchNumber: lot.batchNumber,
          quantity: take,
          expiryDate: lot.expiryDate.toISOString(),
        });
        allocatedTotal += take;
        targetTransfer -= take;

        const daysToExpiry = (lot.expiryDate.getTime() - refMs) / MS_PER_DAY;
        if (daysToExpiry <= 60) {
          expiryWasteAvoided += take;
        }
      }

      if (allocatedTotal <= 0) continue;

      const donorPostStock = Number((currentDonorUsable - allocatedTotal).toFixed(2));
      const donorPostDoC =
        donorState.forecastDailyDemand > 0
          ? Number((donorPostStock / donorState.forecastDailyDemand).toFixed(1))
          : 365;
      const recipientPostDoC =
        recipientState.forecastDailyDemand > 0
          ? Number(
              (
                (recipientState.usableStock + allocatedTotal) /
                recipientState.forecastDailyDemand
              ).toFixed(1)
            )
          : 365;

      // Deterministic ranking score (0 - 100)
      const critScore = CRITICALITY_WEIGHT[medicine.criticality];
      const shortageCoverageRatio = Math.min(1, allocatedTotal / Math.max(1, needed));
      const coverageScore = shortageCoverageRatio * 30;
      const transitScore = Math.max(0, 20 - travel.transitMinutes / 30);
      const donorProtectionScore = Math.min(10, Math.max(0, donorPostDoC - medicine.safetyStockDays));
      const expiryBonus = expiryWasteAvoided > 0 ? 10 : 0;
      const score = Number(
        Math.min(100, critScore + coverageScore + transitScore + donorProtectionScore + expiryBonus).toFixed(1)
      );

      viableDonors.push({
        donor,
        donorState,
        travel,
        allocations,
        transferQty: allocatedTotal,
        donorPostStock,
        donorPostDoC,
        recipientPostDoC,
        expiryWasteAvoided,
        score,
        passedConstraints,
      });
    }

    viableDonors.sort((a, b) => b.score - a.score);

    for (const candidate of viableDonors) {
      if (needed <= 0) break;

      // Re-verify remaining lot quantities and cap to current `needed`
      const finalAllocations: ProposedLotAllocation[] = [];
      let actualQty = 0;
      let toTake = Math.min(needed, candidate.transferQty);

      for (const alloc of candidate.allocations) {
        if (toTake <= 0) break;
        const avail = remainingLotQty.get(alloc.lotId) ?? 0;
        const take = Math.min(avail, alloc.quantity, toTake);
        if (take > 0) {
          remainingLotQty.set(alloc.lotId, avail - take);
          finalAllocations.push({ ...alloc, quantity: take });
          actualQty += take;
          toTake -= take;
        }
      }

      if (actualQty <= 0) continue;

      const dKey = `${candidate.donor.facilityId}:${medicine.medicineId}`;
      donorRemainingUsable.set(
        dKey,
        Math.max(0, (donorRemainingUsable.get(dKey) ?? 0) - actualQty)
      );
      needed -= actualQty;
      recipientDeficitRemaining.set(rKey, needed);

      const arrivalIso = new Date(
        refMs + candidate.travel.transitMinutes * 60_000
      ).toISOString();

      recommendations.push({
        donorFacilityId: candidate.donor.facilityId,
        donorFacilityName: candidate.donor.facilityName,
        recipientFacilityId: recipient.facilityId,
        recipientFacilityName: recipient.facilityName,
        medicineId: medicine.medicineId,
        medicineName: `${medicine.genericName} ${medicine.strength}`,
        recommendedQuantity: actualQty,
        allocatedLots: finalAllocations,
        estimatedDistanceKm: candidate.travel.distanceKm,
        estimatedTransitMinutes: candidate.travel.transitMinutes,
        estimatedArrivalDate: arrivalIso,
        travelTimeSource: candidate.travel.source,
        routePolyline: candidate.travel.routePolyline,
        recipientShortageReduction: actualQty,
        donorProjectedRemainingStock: candidate.donorPostStock,
        donorPostTransferDaysOfCover: candidate.donorPostDoC,
        recipientPostTransferDaysOfCover: candidate.recipientPostDoC,
        expiryWasteAvoided: candidate.expiryWasteAvoided,
        recommendationScore: candidate.score,
        passedConstraints: candidate.passedConstraints,
        rejectedConstraints: [],
        explanation: `Transfer ${actualQty} ${medicine.unit}(s) from ${candidate.donor.facilityName} to ${recipient.facilityName} (${candidate.travel.transitMinutes} min transit). Recipient DoC improves to ${candidate.recipientPostDoC} days while donor retains ${candidate.donorPostDoC} days of cover.`,
      });
    }
  }

  return { recommendations, rejectedCandidates };
}
