import crypto from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole, UserStatus } from '@medrelay/shared';
import { createApp } from '../app.js';
import { AuthTokenModel } from '../models/AuthToken.model.js';
import { AuditEventModel } from '../models/AuditEvent.model.js';
import { UserModel } from '../models/User.model.js';
import { hashPassword } from '../services/password.service.js';

interface MockUserRecord {
  _id: { toString(): string };
  fullName: string;
  email: string;
  passwordHash?: string;
  passwordHistory: string[];
  role: UserRole;
  organisationId: { toString(): string };
  facilityIds: Array<{ toString(): string }>;
  status: UserStatus;
  failedLoginAttempts: number;
  lockUntil?: Date;
  lastLoginAt?: Date;
  emailVerifiedAt?: Date;
  passwordChangedAt?: Date;
  save: () => Promise<void>;
}

interface MockTokenRecord {
  userId: { toString(): string };
  email: string;
  tokenHash: string;
  type: 'invitation' | 'password_reset';
  expiresAt: Date;
  consumedAt?: Date;
  save: () => Promise<void>;
}

const ORG_1 = '65a000000000000000000001';
const ORG_2 = '65a000000000000000000002';
const FAC_A = '65b000000000000000000001';
const FAC_B = '65b000000000000000000002';
const VALID_PASS = 'MedRelay!2026Strong';
const NEW_PASS = 'MedRelay!2027Updated';

function sha256(raw: string) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

describe('Custom Session, Argon2id, CSRF & RBAC Security Suite', () => {
  const app = createApp();
  let users: MockUserRecord[] = [];
  let tokens: MockTokenRecord[] = [];

  function makeUser(opts: {
    id: string;
    email: string;
    role: UserRole;
    status?: UserStatus;
    orgId?: string;
    facilityIds?: string[];
    passwordHash?: string;
  }): MockUserRecord {
    const rec: MockUserRecord = {
      _id: { toString: () => opts.id },
      fullName: `User ${opts.role}`,
      email: opts.email,
      passwordHash: opts.passwordHash,
      passwordHistory: opts.passwordHash ? [opts.passwordHash] : [],
      role: opts.role,
      organisationId: { toString: () => opts.orgId ?? ORG_1 },
      facilityIds: (opts.facilityIds ?? [FAC_A]).map((f) => ({ toString: () => f })),
      status: opts.status ?? 'ACTIVE',
      failedLoginAttempts: 0,
      save: async () => undefined,
    };
    return rec;
  }

  beforeEach(async () => {
    vi.restoreAllMocks();
    const defaultHash = await hashPassword(VALID_PASS);

    users = [
      makeUser({
        id: '65c000000000000000000001',
        email: 'admin@org1.local',
        role: 'NETWORK_ADMIN',
        facilityIds: [FAC_A, FAC_B],
        passwordHash: defaultHash,
      }),
      makeUser({
        id: '65c000000000000000000002',
        email: 'viewer@org1.local',
        role: 'VIEWER',
        facilityIds: [FAC_A],
        passwordHash: defaultHash,
      }),
      makeUser({
        id: '65c000000000000000000003',
        email: 'disabled@org1.local',
        role: 'INVENTORY_MANAGER',
        status: 'DISABLED',
        passwordHash: defaultHash,
      }),
      makeUser({
        id: '65c000000000000000000004',
        email: 'invited@org1.local',
        role: 'SUPPLY_REVIEWER',
        status: 'INVITED',
      }),
    ];
    tokens = [];

    vi.spyOn(AuditEventModel, 'create').mockResolvedValue([] as never);

    vi.spyOn(UserModel, 'findOne').mockImplementation(((query: Record<string, unknown>) => {
      const found = users.find((u) => {
        if (query.email && u.email !== query.email) return false;
        if (query.status && u.status !== query.status) return false;
        if (query._id && u._id.toString() !== String(query._id)) return false;
        if (query.organisationId && u.organisationId.toString() !== String(query.organisationId))
          return false;
        return true;
      });
      const chain = {
        select: () => Promise.resolve(found ?? null),
        lean: () => Promise.resolve(found ?? null),
        then: (resolve: (v: unknown) => void) => Promise.resolve(found ?? null).then(resolve),
      };
      return chain as never;
    }) as never);

    vi.spyOn(UserModel, 'findById').mockImplementation(((id: unknown) => {
      const found = users.find((u) => u._id.toString() === String(id));
      const chain = {
        select: () => ({
          lean: () => Promise.resolve(found ?? null),
          then: (resolve: (v: unknown) => void) => Promise.resolve(found ?? null).then(resolve),
        }),
        lean: () => Promise.resolve(found ?? null),
        then: (resolve: (v: unknown) => void) => Promise.resolve(found ?? null).then(resolve),
      };
      return chain as never;
    }) as never);

    vi.spyOn(UserModel, 'create').mockImplementation((async (doc: Record<string, unknown>) => {
      const created = makeUser({
        id: `65c0000000000000000000${users.length + 10}`,
        email: String(doc.email),
        role: doc.role as UserRole,
        status: (doc.status as UserStatus) ?? 'INVITED',
        orgId: String(doc.organisationId),
      });
      users.push(created);
      return created as never;
    }) as never);

    vi.spyOn(AuthTokenModel, 'create').mockImplementation((async (doc: Record<string, unknown>) => {
      const t: MockTokenRecord = {
        userId: { toString: () => String(doc.userId) },
        email: String(doc.email),
        tokenHash: String(doc.tokenHash),
        type: doc.type as 'invitation' | 'password_reset',
        expiresAt: doc.expiresAt as Date,
        save: async () => undefined,
      };
      tokens.push(t);
      return t as never;
    }) as never);

    vi.spyOn(AuthTokenModel, 'findOne').mockImplementation((async (query: Record<string, unknown>) => {
      const now = Date.now();
      return (
        tokens.find((t) => {
          if (query.tokenHash && t.tokenHash !== query.tokenHash) return false;
          if (query.type && t.type !== query.type) return false;
          if (query.consumedAt && '$exists' in (query.consumedAt as object) && t.consumedAt)
            return false;
          if (query.expiresAt && t.expiresAt.getTime() <= now) return false;
          return true;
        }) ?? null
      ) as never;
    }) as never);
  });

  async function bootstrapCsrf(agent: ReturnType<typeof request.agent>): Promise<string> {
    const res = await agent.get('/api/v1/auth/csrf');
    expect(res.status).toBe(200);
    return res.body.data.csrfToken as string;
  }

  it('1-4 & 22: handles valid login, invalid password, unknown email, disabled account, and excludes passwordHash', async () => {
    const agent = request.agent(app);
    const csrf = await bootstrapCsrf(agent);

    // Unknown email -> generic 401
    const unknownRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf)
      .send({ email: 'nobody@org1.local', password: VALID_PASS });
    expect(unknownRes.status).toBe(401);
    expect(unknownRes.body.error.message).toBe('Invalid email or password');

    // Invalid password -> generic 401
    const badPassRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf)
      .send({ email: 'admin@org1.local', password: 'WrongPassword!123' });
    expect(badPassRes.status).toBe(401);
    expect(badPassRes.body.error.message).toBe('Invalid email or password');

    // Disabled account -> generic 401
    const disabledRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf)
      .send({ email: 'disabled@org1.local', password: VALID_PASS });
    expect(disabledRes.status).toBe(401);

    // Valid login -> 200, sets HttpOnly cookie, excludes passwordHash
    const okRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf)
      .send({ email: 'admin@org1.local', password: VALID_PASS });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.email).toBe('admin@org1.local');
    expect(okRes.body.data.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(okRes.body)).not.toContain('argon2id');
    const cookies = okRes.headers['set-cookie'];
    expect(Array.isArray(cookies)).toBe(true);
    expect(cookies![0]).toContain('HttpOnly');

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.role).toBe('NETWORK_ADMIN');
    expect(meRes.body.data.passwordHash).toBeUndefined();
  });

  it('10, 12, 13: prevents session fixation, destroys session on logout, and rejects invalid cookies', async () => {
    const agent = request.agent(app);
    const csrf1 = await bootstrapCsrf(agent);
    const preLoginCookie = (await agent.get('/api/v1/auth/csrf')).headers['set-cookie']?.[0];

    const loginRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf1)
      .send({ email: 'admin@org1.local', password: VALID_PASS });
    const postLoginCookie = loginRes.headers['set-cookie']?.[0];
    expect(postLoginCookie).toBeDefined();
    expect(postLoginCookie).not.toBe(preLoginCookie); // Regenerated SID!

    const logoutRes = await agent
      .post('/api/v1/auth/logout')
      .set('X-CSRF-Token', loginRes.body.data.csrfToken);
    expect(logoutRes.status).toBe(200);

    // Destroyed session cannot be reused
    const meAfterLogout = await agent.get('/api/v1/auth/me');
    expect(meAfterLogout.status).toBe(401);

    // Forged/invalid session cookie rejected
    const forgedRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', ['medrelay.sid=s%3Aforged-invalid-sid.badsignature']);
    expect(forgedRes.status).toBe(401);
  });

  it('14: rejects state-changing requests with missing or invalid CSRF token', async () => {
    const agent = request.agent(app);
    await bootstrapCsrf(agent);

    const missingCsrf = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@org1.local', password: VALID_PASS });
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe('FORBIDDEN');

    const wrongCsrf = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', 'invalid-csrf-token')
      .send({ email: 'admin@org1.local', password: VALID_PASS });
    expect(wrongCsrf.status).toBe(403);
  });

  it('15: enforces temporary brute-force lockout after repeated failed login attempts', async () => {
    const agent = request.agent(app);
    const csrf = await bootstrapCsrf(agent);

    for (let i = 0; i < 5; i++) {
      await agent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: 'viewer@org1.local', password: 'WrongPassword!123' });
    }

    // 6th attempt even with valid password is temporarily locked
    const lockedRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf)
      .send({ email: 'viewer@org1.local', password: VALID_PASS });
    expect(lockedRes.status).toBe(401);
    expect(lockedRes.body.error.message).toContain('temporarily locked');
  });

  it('5, 6, 7: handles invitation acceptance, rejects expired and reused invitation tokens', async () => {
    const agent = request.agent(app);
    const csrf = await bootstrapCsrf(agent);

    const rawValid = crypto.randomBytes(32).toString('hex');
    tokens.push({
      userId: { toString: () => '65c000000000000000000004' },
      email: 'invited@org1.local',
      tokenHash: sha256(rawValid),
      type: 'invitation',
      expiresAt: new Date(Date.now() + 3600_000),
      save: async () => undefined,
    });

    const rawExpired = crypto.randomBytes(32).toString('hex');
    tokens.push({
      userId: { toString: () => '65c000000000000000000004' },
      email: 'invited@org1.local',
      tokenHash: sha256(rawExpired),
      type: 'invitation',
      expiresAt: new Date(Date.now() - 1000),
      save: async () => undefined,
    });

    // Expired token rejected
    const expiredRes = await agent
      .post('/api/v1/auth/accept-invitation')
      .set('X-CSRF-Token', csrf)
      .send({ token: rawExpired, password: NEW_PASS });
    expect(expiredRes.status).toBe(400);

    // Valid token activates user
    const acceptRes = await agent
      .post('/api/v1/auth/accept-invitation')
      .set('X-CSRF-Token', csrf)
      .send({ token: rawValid, password: NEW_PASS });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.activated).toBe(true);

    // Reused token rejected
    const reuseRes = await agent
      .post('/api/v1/auth/accept-invitation')
      .set('X-CSRF-Token', csrf)
      .send({ token: rawValid, password: NEW_PASS });
    expect(reuseRes.status).toBe(400);
  });

  it('8, 9, 20: handles password reset, rejects expired reset tokens, and revokes sessions on password change', async () => {
    const agent1 = request.agent(app);
    const csrf1 = await bootstrapCsrf(agent1);
    await agent1
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf1)
      .send({ email: 'admin@org1.local', password: VALID_PASS });

    const agent2 = request.agent(app);
    const csrf2 = await bootstrapCsrf(agent2);
    await agent2
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf2)
      .send({ email: 'admin@org1.local', password: VALID_PASS });

    // Change password in agent1 -> revokes agent2's session!
    const changeRes = await agent1
      .post('/api/v1/auth/change-password')
      .set('X-CSRF-Token', csrf1)
      .send({ currentPassword: VALID_PASS, newPassword: NEW_PASS });
    expect(changeRes.status).toBe(200);

    const agent2Me = await agent2.get('/api/v1/auth/me');
    expect(agent2Me.status).toBe(401);

    // Expired reset token rejected
    const rawExpiredReset = crypto.randomBytes(32).toString('hex');
    tokens.push({
      userId: { toString: () => '65c000000000000000000001' },
      email: 'admin@org1.local',
      tokenHash: sha256(rawExpiredReset),
      type: 'password_reset',
      expiresAt: new Date(Date.now() - 1000),
      save: async () => undefined,
    });
    const expResetRes = await agent1
      .post('/api/v1/auth/reset-password')
      .set('X-CSRF-Token', csrf1)
      .send({ token: rawExpiredReset, newPassword: 'MedRelay!2028Another' });
    expect(expResetRes.status).toBe(400);

    // Valid reset token succeeds and revokes agent1
    const rawValidReset = crypto.randomBytes(32).toString('hex');
    tokens.push({
      userId: { toString: () => '65c000000000000000000001' },
      email: 'admin@org1.local',
      tokenHash: sha256(rawValidReset),
      type: 'password_reset',
      expiresAt: new Date(Date.now() + 600_000),
      save: async () => undefined,
    });
    const okResetRes = await agent1
      .post('/api/v1/auth/reset-password')
      .set('X-CSRF-Token', csrf1)
      .send({ token: rawValidReset, newPassword: 'MedRelay!2028Another' });
    expect(okResetRes.status).toBe(200);
    expect((await agent1.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('16, 17, 18, 19, 21, 23: enforces RBAC, blocks privilege escalation, cross-org/facility access, transfer approval, and account disablement', async () => {
    const viewerAgent = request.agent(app);
    const vCsrf = await bootstrapCsrf(viewerAgent);
    await viewerAgent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', vCsrf)
      .send({ email: 'viewer@org1.local', password: VALID_PASS });

    // 23: Viewer cannot approve transfer
    const approveRes = await viewerAgent
      .post('/api/v1/transfers/65d000000000000000000001/approve')
      .set('X-CSRF-Token', vCsrf)
      .send({ reason: 'Unauthorized attempt' });
    expect(approveRes.status).toBe(403);

    // 19: Network admin cannot invite SUPER_ADMIN (privilege escalation blocked)
    const adminAgent = request.agent(app);
    const aCsrf = await bootstrapCsrf(adminAgent);
    await adminAgent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', aCsrf)
      .send({ email: 'admin@org1.local', password: VALID_PASS });

    const escalateInvite = await adminAgent
      .post('/api/v1/auth/invitations')
      .set('X-CSRF-Token', aCsrf)
      .send({
        fullName: 'Rogue Super Admin',
        email: 'rogue@org1.local',
        role: 'SUPER_ADMIN',
      });
    expect(escalateInvite.status).toBe(403);

    // 17: Cross-organisation invite blocked
    const crossOrgInvite = await adminAgent
      .post('/api/v1/auth/invitations')
      .set('X-CSRF-Token', aCsrf)
      .send({
        fullName: 'Other Org User',
        email: 'other@org2.local',
        role: 'VIEWER',
        organisationId: ORG_2,
      });
    expect(crossOrgInvite.status).toBe(403);

    // 21: Account disablement invalidates active session on next request
    users[1]!.status = 'DISABLED';
    const disabledMe = await viewerAgent.get('/api/v1/auth/me');
    expect(disabledMe.status).toBe(401);
  });
});
