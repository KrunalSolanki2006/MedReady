import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import {
  DailyConsumptionModel,
  FacilityModel,
  InboundShipmentModel,
  InventoryLotModel,
  MedicineModel,
  OrganisationModel,
  SupplierModel,
  UserModel,
} from '../models/index.js';

function daysFromNow(days: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
}

async function seedConsumptionSeries(params: {
  organisationId: unknown;
  facilityId: unknown;
  medicineId: unknown;
  dailyMean: number;
  days?: number;
}) {
  const totalDays = params.days ?? 30;
  const docs = [];
  for (let d = totalDays; d >= 1; d--) {
    // Deterministic slight variance around dailyMean
    const factor = d % 5 === 0 ? 1.15 : d % 3 === 0 ? 0.9 : 1.0;
    const qty = Number((params.dailyMean * factor).toFixed(2));
    docs.push({
      organisationId: params.organisationId,
      facilityId: params.facilityId,
      medicineId: params.medicineId,
      date: daysFromNow(-d),
      quantityDispensed: qty,
      quantityWasted: 0,
      patientEncounters: Math.max(1, Math.round(qty)),
      isOutlier: false,
    });
  }
  await DailyConsumptionModel.insertMany(docs);
}

export async function runSeed(): Promise<void> {
  await connectDatabase();
  logger.info('Starting deterministic MedRelay seed');

  // Clear existing synthetic data for clean idempotent re-seeding
  await Promise.all([
    OrganisationModel.deleteMany({ code: 'SIM-HEALTH-NET' }),
    DailyConsumptionModel.deleteMany({}),
    InventoryLotModel.deleteMany({}),
    InboundShipmentModel.deleteMany({}),
    MedicineModel.deleteMany({}),
    FacilityModel.deleteMany({}),
    SupplierModel.deleteMany({}),
    UserModel.deleteMany({}),
  ]);

  const org = await OrganisationModel.create({
    name: 'Simulated Regional Health Network',
    code: 'SIM-HEALTH-NET',
    region: 'Metro North',
    timezone: 'UTC',
    contactEmail: 'ops@medrelay-sim.local',
    isActive: true,
  });

  const [facilityA, facilityB, facilityC] = await FacilityModel.create([
    {
      organisationId: org._id,
      name: 'Facility A — Metro General Hospital',
      code: 'FAC-A',
      facilityType: 'tertiary_hospital',
      operatingStatus: 'operational',
      address: {
        line1: '100 Civic Medical Pkwy',
        city: 'Metro City',
        state: 'CA',
        postalCode: '94102',
        country: 'US',
      },
      coordinates: { latitude: 37.7749, longitude: -122.4194 },
      storageCapacity: { totalPallets: 120, ambientUnits: 5000, coldChainUnits: 1500, controlledUnits: 400, utilizationPercent: 62 },
      supportedStorage: ['ambient', 'cool_8_to_15c', 'cold_chain_2_to_8c', 'controlled_substance'],
      leadTimeDaysDefault: 5,
    },
    {
      organisationId: org._id,
      name: 'Facility B — Eastside Regional Depot',
      code: 'FAC-B',
      facilityType: 'central_depot',
      operatingStatus: 'operational',
      address: {
        line1: '420 Logistics Way',
        city: 'Oakland',
        state: 'CA',
        postalCode: '94607',
        country: 'US',
      },
      coordinates: { latitude: 37.8044, longitude: -122.2712 },
      storageCapacity: { totalPallets: 300, ambientUnits: 14000, coldChainUnits: 4000, controlledUnits: 800, utilizationPercent: 48 },
      supportedStorage: ['ambient', 'cool_8_to_15c', 'cold_chain_2_to_8c', 'controlled_substance'],
      leadTimeDaysDefault: 4,
    },
    {
      organisationId: org._id,
      name: 'Facility C — Southbay Community Clinic',
      code: 'FAC-C',
      facilityType: 'district_hospital',
      operatingStatus: 'operational',
      address: {
        line1: '88 Harbor Blvd',
        city: 'San Mateo',
        state: 'CA',
        postalCode: '94401',
        country: 'US',
      },
      coordinates: { latitude: 37.563, longitude: -122.3255 },
      storageCapacity: { totalPallets: 90, ambientUnits: 3200, coldChainUnits: 900, controlledUnits: 200, utilizationPercent: 55 },
      supportedStorage: ['ambient', 'cool_8_to_15c', 'cold_chain_2_to_8c'],
      leadTimeDaysDefault: 5,
    },
  ]);

  if (!facilityA || !facilityB || !facilityC) {
    throw new Error('Failed to create seeded facilities');
  }

  await UserModel.create({
    fullName: 'Simulated Network Admin',
    email: 'network.admin@medrelay-sim.local',
    role: 'NETWORK_ADMIN',
    organisationId: org._id,
    facilityIds: [facilityA._id, facilityB._id, facilityC._id],
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
  });

  const supplier = await SupplierModel.create({
    organisationId: org._id,
    name: 'Simulated Pharma Distributors Inc.',
    code: 'SUP-SIM-01',
    contactEmail: 'orders@sim-pharma.local',
    averageLeadTimeDays: 7,
    reliabilityScore: 96,
    supportedStorage: ['ambient', 'cool_8_to_15c', 'cold_chain_2_to_8c'],
    isActive: true,
  });

  // Create Medicines covering official X, Y, Z + additional edge scenarios
  const [medX, medY, medZ, medNoDonor, medExpiry, medHealthy, medRedistOnly, medDonorFail] =
    await MedicineModel.create([
      {
        organisationId: org._id,
        sku: 'MED-X-CEF1G',
        genericName: 'Medicine X (Ceftriaxone)',
        strength: '1g',
        dosageForm: 'injection_vial',
        unit: 'vial',
        therapeuticCategory: 'Antibiotic',
        criticality: 'life_saving',
        storageRequirement: 'ambient',
        reorderConfig: {
          safetyStockDays: 5,
          reorderPointDays: 10,
          targetStockDays: 21,
          reviewPeriodDays: 7,
          minOrderQuantity: 20,
          packSize: 10,
          leadTimeDays: 6,
        },
        unitCostUsd: 12.5,
      },
      {
        organisationId: org._id,
        sku: 'MED-Y-INS100',
        genericName: 'Medicine Y (Insulin Glargine)',
        strength: '100U/mL',
        dosageForm: 'injection_vial',
        unit: 'vial',
        therapeuticCategory: 'Endocrine',
        criticality: 'life_saving',
        storageRequirement: 'cold_chain_2_to_8c',
        reorderConfig: {
          safetyStockDays: 5,
          reorderPointDays: 10,
          targetStockDays: 20,
          reviewPeriodDays: 7,
          minOrderQuantity: 10,
          packSize: 5,
          leadTimeDays: 5,
        },
        unitCostUsd: 28.0,
      },
      {
        organisationId: org._id,
        sku: 'MED-Z-EPI1',
        genericName: 'Medicine Z (Epinephrine)',
        strength: '1mg/mL',
        dosageForm: 'injection_vial',
        unit: 'ampoule',
        therapeuticCategory: 'Emergency',
        criticality: 'life_saving',
        storageRequirement: 'ambient',
        reorderConfig: {
          safetyStockDays: 7,
          reorderPointDays: 14,
          targetStockDays: 30,
          reviewPeriodDays: 7,
          minOrderQuantity: 20,
          packSize: 10,
          leadTimeDays: 5,
        },
        unitCostUsd: 8.0,
      },
      {
        organisationId: org._id,
        sku: 'MED-S1-VAN500',
        genericName: 'Vancomycin (No-Donor Shortage)',
        strength: '500mg',
        dosageForm: 'injection_vial',
        unit: 'vial',
        therapeuticCategory: 'Antibiotic',
        criticality: 'life_saving',
        storageRequirement: 'ambient',
        reorderConfig: {
          safetyStockDays: 5,
          reorderPointDays: 10,
          targetStockDays: 21,
          reviewPeriodDays: 7,
          minOrderQuantity: 30,
          packSize: 10,
          leadTimeDays: 7,
        },
        unitCostUsd: 16.0,
      },
      {
        organisationId: org._id,
        sku: 'MED-E1-AMOX500',
        genericName: 'Amoxicillin (Approaching Expiry)',
        strength: '500mg',
        dosageForm: 'capsule',
        unit: 'pack',
        therapeuticCategory: 'Antibiotic',
        criticality: 'essential',
        storageRequirement: 'ambient',
        reorderConfig: {
          safetyStockDays: 5,
          reorderPointDays: 10,
          targetStockDays: 21,
          reviewPeriodDays: 7,
          minOrderQuantity: 20,
          packSize: 10,
          leadTimeDays: 5,
        },
        unitCostUsd: 4.5,
      },
      {
        organisationId: org._id,
        sku: 'MED-H1-MET500',
        genericName: 'Metformin (Healthy Low-Demand)',
        strength: '500mg',
        dosageForm: 'tablet',
        unit: 'bottle',
        therapeuticCategory: 'Endocrine',
        criticality: 'standard',
        storageRequirement: 'ambient',
        reorderConfig: {
          safetyStockDays: 5,
          reorderPointDays: 10,
          targetStockDays: 21,
          reviewPeriodDays: 7,
          minOrderQuantity: 20,
          packSize: 10,
          leadTimeDays: 5,
        },
        unitCostUsd: 3.0,
      },
      {
        organisationId: org._id,
        sku: 'MED-R1-OND4',
        genericName: 'Ondansetron (Redistribution-Resolvable)',
        strength: '4mg',
        dosageForm: 'injection_vial',
        unit: 'vial',
        therapeuticCategory: 'Antiemetic',
        criticality: 'essential',
        storageRequirement: 'ambient',
        reorderConfig: {
          safetyStockDays: 3,
          reorderPointDays: 6,
          targetStockDays: 10,
          reviewPeriodDays: 4,
          minOrderQuantity: 10,
          packSize: 5,
          leadTimeDays: 4,
        },
        unitCostUsd: 5.5,
      },
      {
        organisationId: org._id,
        sku: 'MED-D1-HEP5000',
        genericName: 'Heparin (Donor Reserve-Blocked)',
        strength: '5000U/mL',
        dosageForm: 'injection_vial',
        unit: 'vial',
        therapeuticCategory: 'Anticoagulant',
        criticality: 'life_saving',
        storageRequirement: 'ambient',
        reorderConfig: {
          safetyStockDays: 7,
          reorderPointDays: 12,
          targetStockDays: 21,
          reviewPeriodDays: 7,
          minOrderQuantity: 20,
          packSize: 10,
          leadTimeDays: 5,
        },
        unitCostUsd: 11.0,
      },
    ]);

  if (!medX || !medY || !medZ || !medNoDonor || !medExpiry || !medHealthy || !medRedistOnly || !medDonorFail) {
    throw new Error('Failed to create seeded medicines');
  }

  // --- Official Example Lots ---
  // Medicine X: Facility A = 5, Facility B = 100 (20 expiring in 3 days [blocked by shelf-life], 40 expiring in 25 days [valid], 40 expiring in 180 days [valid]), Facility C = 20
  await InventoryLotModel.create([
    {
      organisationId: org._id,
      facilityId: facilityA._id,
      medicineId: medX._id,
      batchNumber: 'MX-A-001',
      initialQuantity: 50,
      currentQuantity: 5,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-180),
      expiryDate: daysFromNow(120),
      storageRequirement: 'ambient',
      status: 'available',
      supplierId: supplier._id,
    },
    {
      organisationId: org._id,
      facilityId: facilityB._id,
      medicineId: medX._id,
      batchNumber: 'MX-B-TOO-SHORT',
      initialQuantity: 20,
      currentQuantity: 20,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-360),
      expiryDate: daysFromNow(3), // Fails 5-day post-transit shelf-life constraint
      storageRequirement: 'ambient',
      status: 'available',
      supplierId: supplier._id,
    },
    {
      organisationId: org._id,
      facilityId: facilityB._id,
      medicineId: medX._id,
      batchNumber: 'MX-B-NEAR-EXP',
      initialQuantity: 40,
      currentQuantity: 40,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-300),
      expiryDate: daysFromNow(25), // Valid FEFO candidate
      storageRequirement: 'ambient',
      status: 'available',
      supplierId: supplier._id,
    },
    {
      organisationId: org._id,
      facilityId: facilityB._id,
      medicineId: medX._id,
      batchNumber: 'MX-B-LONG',
      initialQuantity: 40,
      currentQuantity: 40,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(180),
      storageRequirement: 'ambient',
      status: 'available',
      supplierId: supplier._id,
    },
    {
      organisationId: org._id,
      facilityId: facilityC._id,
      medicineId: medX._id,
      batchNumber: 'MX-C-001',
      initialQuantity: 40,
      currentQuantity: 20,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-90),
      expiryDate: daysFromNow(150),
      storageRequirement: 'ambient',
      status: 'available',
      supplierId: supplier._id,
    },

    // Medicine Y: Facility A = 80, Facility B = 10, Facility C = 15
    {
      organisationId: org._id,
      facilityId: facilityA._id,
      medicineId: medY._id,
      batchNumber: 'MY-A-001',
      initialQuantity: 80,
      currentQuantity: 80,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-45),
      expiryDate: daysFromNow(160),
      storageRequirement: 'cold_chain_2_to_8c',
      status: 'available',
    },
    {
      organisationId: org._id,
      facilityId: facilityB._id,
      medicineId: medY._id,
      batchNumber: 'MY-B-001',
      initialQuantity: 30,
      currentQuantity: 10,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-45),
      expiryDate: daysFromNow(140),
      storageRequirement: 'cold_chain_2_to_8c',
      status: 'available',
    },
    {
      organisationId: org._id,
      facilityId: facilityC._id,
      medicineId: medY._id,
      batchNumber: 'MY-C-001',
      initialQuantity: 30,
      currentQuantity: 15,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-45),
      expiryDate: daysFromNow(140),
      storageRequirement: 'cold_chain_2_to_8c',
      status: 'available',
    },

    // Medicine Z: Facility A = 20, Facility B = 15, Facility C = 120
    {
      organisationId: org._id,
      facilityId: facilityA._id,
      medicineId: medZ._id,
      batchNumber: 'MZ-A-001',
      initialQuantity: 40,
      currentQuantity: 20,
      unitOfMeasurement: 'ampoule',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(200),
      storageRequirement: 'ambient',
      status: 'available',
    },
    {
      organisationId: org._id,
      facilityId: facilityB._id,
      medicineId: medZ._id,
      batchNumber: 'MZ-B-001',
      initialQuantity: 40,
      currentQuantity: 15,
      unitOfMeasurement: 'ampoule',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(200),
      storageRequirement: 'ambient',
      status: 'available',
    },
    {
      organisationId: org._id,
      facilityId: facilityC._id,
      medicineId: medZ._id,
      batchNumber: 'MZ-C-001',
      initialQuantity: 120,
      currentQuantity: 120,
      unitOfMeasurement: 'ampoule',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(200),
      storageRequirement: 'ambient',
      status: 'available',
    },

    // Scenario: Shortage with NO suitable donor (Vancomycin)
    {
      organisationId: org._id,
      facilityId: facilityA._id,
      medicineId: medNoDonor._id,
      batchNumber: 'VS-A-001',
      initialQuantity: 30,
      currentQuantity: 6,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(180),
      storageRequirement: 'ambient',
      status: 'available',
    },
    {
      organisationId: org._id,
      facilityId: facilityB._id,
      medicineId: medNoDonor._id,
      batchNumber: 'VS-B-001',
      initialQuantity: 20,
      currentQuantity: 8,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(180),
      storageRequirement: 'ambient',
      status: 'available',
    },

    // Scenario: Approaching expiry (Amoxicillin at Facility C)
    {
      organisationId: org._id,
      facilityId: facilityC._id,
      medicineId: medExpiry._id,
      batchNumber: 'AMX-C-EXP18',
      initialQuantity: 120,
      currentQuantity: 110,
      unitOfMeasurement: 'pack',
      manufacturingDate: daysFromNow(-340),
      expiryDate: daysFromNow(18),
      storageRequirement: 'ambient',
      status: 'available',
    },

    // Scenario: Healthy low-demand (Metformin at Facility A)
    {
      organisationId: org._id,
      facilityId: facilityA._id,
      medicineId: medHealthy._id,
      batchNumber: 'MET-A-001',
      initialQuantity: 300,
      currentQuantity: 300,
      unitOfMeasurement: 'bottle',
      manufacturingDate: daysFromNow(-30),
      expiryDate: daysFromNow(300),
      storageRequirement: 'ambient',
      status: 'available',
    },

    // Scenario: Shortage resolvable by redistribution without procurement (Ondansetron)
    {
      organisationId: org._id,
      facilityId: facilityA._id,
      medicineId: medRedistOnly._id,
      batchNumber: 'OND-A-001',
      initialQuantity: 20,
      currentQuantity: 4,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(180),
      storageRequirement: 'ambient',
      status: 'available',
    },
    {
      organisationId: org._id,
      facilityId: facilityC._id,
      medicineId: medRedistOnly._id,
      batchNumber: 'OND-C-SURPLUS',
      initialQuantity: 150,
      currentQuantity: 140,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(180),
      storageRequirement: 'ambient',
      status: 'available',
    },

    // Scenario: Donor fails safety-reserve constraint (Heparin)
    {
      organisationId: org._id,
      facilityId: facilityA._id,
      medicineId: medDonorFail._id,
      batchNumber: 'HEP-A-001',
      initialQuantity: 20,
      currentQuantity: 5,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(180),
      storageRequirement: 'ambient',
      status: 'available',
    },
    {
      organisationId: org._id,
      facilityId: facilityB._id,
      medicineId: medDonorFail._id,
      batchNumber: 'HEP-B-001',
      initialQuantity: 60,
      currentQuantity: 45,
      unitOfMeasurement: 'vial',
      manufacturingDate: daysFromNow(-60),
      expiryDate: daysFromNow(180),
      storageRequirement: 'ambient',
      status: 'available',
    },
  ]);

  // Seed historical consumption series
  // Medicine X: Facility A ~1.25/day (5 units -> ~4 days stockout!), Facility B ~2/day (surplus), Facility C ~1.5/day
  await Promise.all([
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityA._id, medicineId: medX._id, dailyMean: 1.25 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityB._id, medicineId: medX._id, dailyMean: 2.0 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityC._id, medicineId: medX._id, dailyMean: 1.5 }),

    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityA._id, medicineId: medY._id, dailyMean: 1.5 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityB._id, medicineId: medY._id, dailyMean: 2.5 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityC._id, medicineId: medY._id, dailyMean: 2.0 }),

    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityA._id, medicineId: medZ._id, dailyMean: 3.0 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityB._id, medicineId: medZ._id, dailyMean: 2.5 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityC._id, medicineId: medZ._id, dailyMean: 1.5 }),

    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityA._id, medicineId: medNoDonor._id, dailyMean: 3.0 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityB._id, medicineId: medNoDonor._id, dailyMean: 2.0 }),

    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityC._id, medicineId: medExpiry._id, dailyMean: 1.5 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityA._id, medicineId: medHealthy._id, dailyMean: 2.0 }),

    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityA._id, medicineId: medRedistOnly._id, dailyMean: 1.5 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityC._id, medicineId: medRedistOnly._id, dailyMean: 1.0 }),

    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityA._id, medicineId: medDonorFail._id, dailyMean: 2.0 }),
    seedConsumptionSeries({ organisationId: org._id, facilityId: facilityB._id, medicineId: medDonorFail._id, dailyMean: 5.0 }),
  ]);

  logger.info('Deterministic MedRelay seed completed', {
    organisationId: org._id.toString(),
    facilities: 3,
    medicines: 8,
  });

  await disconnectDatabase();
}

const isDirectExecution = process.argv[1]?.includes('seed');
if (isDirectExecution) {
  runSeed().catch((err) => {
    logger.error('Seed failed', { error: err instanceof Error ? err.message : String(err) });
    process.exit(1);
  });
}
