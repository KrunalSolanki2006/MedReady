import { PasswordPolicySchema } from '@medrelay/shared';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { OrganisationModel, UserModel } from '../models/index.js';
import { hashPassword } from '../services/password.service.js';

async function bootstrapSuperAdmin() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const fullName = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'MedRelay Super Administrator';
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (!email || !password) {
    console.error(
      'Usage: set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD environment variables before running bootstrap:admin.'
    );
    process.exit(1);
  }

  const parsedPwd = PasswordPolicySchema.safeParse(password);
  if (!parsedPwd.success) {
    console.error('BOOTSTRAP_ADMIN_PASSWORD fails password policy:', parsedPwd.error.issues);
    process.exit(1);
  }

  await connectDatabase();

  let org = await OrganisationModel.findOne({ code: 'MEDRELAY-ROOT' });
  if (!org) {
    org = await OrganisationModel.create({
      name: 'MedRelay Root Organisation',
      code: 'MEDRELAY-ROOT',
      region: 'Global',
      timezone: 'UTC',
      contactEmail: email,
      isActive: true,
    });
  }

  const existing = await UserModel.findOne({ email });
  if (existing) {
    logger.info('SUPER_ADMIN account already exists; no changes made', { email });
    await disconnectDatabase();
    return;
  }

  const passwordHash = await hashPassword(password);
  await UserModel.create({
    fullName,
    email,
    passwordHash,
    passwordHistory: [passwordHash],
    role: 'SUPER_ADMIN',
    organisationId: org._id,
    facilityIds: [],
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
    passwordChangedAt: new Date(),
  });

  logger.info('Initial SUPER_ADMIN account bootstrapped securely', { email });
  await disconnectDatabase();
}

void bootstrapSuperAdmin().catch((err) => {
  logger.error('Bootstrap failed', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
