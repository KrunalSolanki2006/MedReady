import crypto from 'node:crypto';
import type { UserRole } from '@medrelay/shared';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { FacilityModel, OrganisationModel, UserModel } from '../models/index.js';
import { hashPassword } from '../services/password.service.js';

async function seedDemoAuthUsers() {
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to run demo auth seed in production.');
    process.exit(1);
  }

  await connectDatabase();

  const org = await OrganisationModel.findOne({ code: 'SIM-HEALTH-NET' });
  if (!org) {
    console.error('Run "npm run seed -w @medrelay/server" first to create SIM-HEALTH-NET.');
    await disconnectDatabase();
    process.exit(1);
  }

  const facilities = await FacilityModel.find({ organisationId: org._id }).lean();
  const facA = facilities.find((f) => f.code === 'FAC-A')?._id;
  const allFacilityIds = facilities.map((f) => f._id);

  const demoPassword =
    process.env.DEMO_SEED_PASSWORD ?? `MedRelay!${crypto.randomBytes(6).toString('hex')}`;
  const passwordHash = await hashPassword(demoPassword);

  const demoAccounts: Array<{
    fullName: string;
    email: string;
    role: UserRole;
    facilityIds: unknown[];
  }> = [
    {
      fullName: 'Demo Super Admin',
      email: 'super.admin@medrelay-sim.local',
      role: 'SUPER_ADMIN',
      facilityIds: allFacilityIds,
    },
    {
      fullName: 'Demo Network Admin',
      email: 'network.admin@medrelay-sim.local',
      role: 'NETWORK_ADMIN',
      facilityIds: allFacilityIds,
    },
    {
      fullName: 'Demo Facility Admin',
      email: 'facility.admin@medrelay-sim.local',
      role: 'FACILITY_ADMIN',
      facilityIds: facA ? [facA] : allFacilityIds,
    },
    {
      fullName: 'Demo Inventory Manager',
      email: 'inventory.manager@medrelay-sim.local',
      role: 'INVENTORY_MANAGER',
      facilityIds: facA ? [facA] : allFacilityIds,
    },
    {
      fullName: 'Demo Supply Reviewer',
      email: 'supply.reviewer@medrelay-sim.local',
      role: 'SUPPLY_REVIEWER',
      facilityIds: allFacilityIds,
    },
    {
      fullName: 'Demo Viewer',
      email: 'viewer@medrelay-sim.local',
      role: 'VIEWER',
      facilityIds: facA ? [facA] : allFacilityIds,
    },
  ];

  for (const acc of demoAccounts) {
    await UserModel.findOneAndUpdate(
      { email: acc.email },
      {
        $set: {
          fullName: acc.fullName,
          role: acc.role,
          organisationId: org._id,
          facilityIds: acc.facilityIds,
          status: 'ACTIVE',
          passwordHash,
          passwordHistory: [passwordHash],
          emailVerifiedAt: new Date(),
          passwordChangedAt: new Date(),
          failedLoginAttempts: 0,
        },
      },
      { upsert: true }
    );
  }

  logger.info('Seeded 6 development demo accounts', {
    accounts: demoAccounts.map((a) => `${a.role}: ${a.email}`),
    passwordHint: process.env.DEMO_SEED_PASSWORD ? 'from DEMO_SEED_PASSWORD env' : demoPassword,
  });

  await disconnectDatabase();
}

void seedDemoAuthUsers().catch((err) => {
  logger.error('seedAuth failed', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
