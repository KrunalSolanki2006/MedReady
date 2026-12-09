# MedRelay — Database Design

## 1. Data Modeling Philosophy

MedRelay uses **MongoDB with Mongoose** (`strictQuery: true`) to model multi-tenant healthcare supply networks. Inventory is strictly **lot-based** (`InventoryLot`) rather than a single aggregate counter per medicine, enabling:
- **FEFO (First-Expired, First-Out)** allocation
- Batch-level recall & quarantine isolation
- Accurate expiry-before-consumption waste forecasting
- Cold-chain storage verification

All domain models reside in `server/src/models/` and mirror the Zod contracts in `packages/shared/src/models.ts`.

## 2. Core Collections & Relationships

1. **`Organisation`**: Top-level tenant boundary (`code` unique).
2. **`User`**: Maps `firebaseUid` to `role`, `organisationId`, and scoped `facilityIds`.
3. **`Facility`**: Physical hospital, clinic, or depot with GeoJSON-ready lat/lng coordinates, `operatingStatus`, `supportedStorage` capabilities, and `storageCapacity`.
4. **`Medicine`**: Formulary item with `sku`, `genericName`, `strength`, `dosageForm`, `criticality`, `storageRequirement`, and `reorderConfig` (`safetyStockDays`, `reorderPointDays`, `targetStockDays`, `minOrderQuantity`, `leadTimeDays`).
5. **`InventoryLot`**: Lot-level stock (`facilityId`, `medicineId`, `batchNumber`, `initialQuantity`, `currentQuantity`, `reservedQuantity`, `quarantinedQuantity`, `expiryDate`, `status`).
   - **Usable Stock** = `currentQuantity - reservedQuantity - quarantinedQuantity` (where `status === 'available'` and `expiryDate > now`).
6. **`DailyConsumption`**: Time-series dispensing and wastage records (`facilityId`, `medicineId`, `date`, `quantityDispensed`, `quantityWasted`, `isOutlier`).
7. **`Supplier`**: Approved vendors with `averageLeadTimeDays`, `reliabilityScore`, and `supportedStorage`.
8. **`InboundShipment`**: Scheduled or in-transit PO deliveries (`expectedArrivalDate`, `expectedQuantity`, `status`).
9. **`TransferProposal`**: Inter-facility redistribution proposal with `sourceFacilityId`, `destinationFacilityId`, `allocatedLotIds`, `estimatedDistanceKm`, `estimatedTransitMinutes`, `donorPostTransferDaysOfCover`, `feasibilityScore`, and approval workflow state.
10. **`ProcurementProposal`**: External purchase recommendation calculated **after** feasible intra-network transfers, capturing `netShortfallAfterTransfers`, `orderByDate`, and `urgency`.
11. **`ForecastSnapshot`**: Point-in-time stockout risk computation (`weightedDailyDemand`, `daysOfCover`, `predictedStockoutDate`, `riskLevel`, `primaryDrivers`).
12. **`AuditEvent`**: Immutable append-only log of security and operational state transitions.

## 3. Indexing Strategy

| Collection | Index | Purpose |
| :--- | :--- | :--- |
| `organisations` | `{ code: 1 }` (unique) | Tenant lookup |
| `users` | `{ firebaseUid: 1 }` (unique), `{ email: 1 }` (unique), `{ organisationId: 1, role: 1, isActive: 1 }` | Auth & RBAC resolution |
| `facilities` | `{ organisationId: 1, code: 1 }` (unique), `{ organisationId: 1, operatingStatus: 1, facilityType: 1 }` | Active network queries |
| `medicines` | `{ organisationId: 1, sku: 1 }` (unique), `{ organisationId: 1, criticality: 1, isActive: 1 }`, text index | Formulary search |
| `inventorylots` | `{ organisationId: 1, facilityId: 1, medicineId: 1, expiryDate: 1 }` | FEFO lot allocation |
| `inventorylots` | `{ organisationId: 1, status: 1, expiryDate: 1 }` | Network-wide expiry scan |
| `inventorylots` | `{ organisationId: 1, facilityId: 1, medicineId: 1, batchNumber: 1 }` (unique) | Prevent duplicate batch |
| `dailyconsumptions` | `{ organisationId: 1, facilityId: 1, medicineId: 1, date: -1 }` (unique) | Rolling demand windows |
| `inboundshipments` | `{ organisationId: 1, facilityId: 1, medicineId: 1, expectedArrivalDate: 1 }` | Lead-time supply offset |
| `transferproposals` | `{ organisationId: 1, status: 1, createdAt: -1 }` | Approval queue |
| `forecastsnapshots` | `{ organisationId: 1, facilityId: 1, medicineId: 1, computedAt: -1 }` | Latest risk lookup |
| `auditevents` | `{ organisationId: 1, createdAt: -1 }` | Compliance audit feed |
