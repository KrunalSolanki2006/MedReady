import MongoStore from 'connect-mongo';
import session from 'express-session';
import mongoose from 'mongoose';
import { isDatabaseConnected } from './database.js';
import { env } from './env.js';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    organisationId?: string;
    role?: string;
    csrfToken?: string;
    createdAtMs?: number;
    lastActivityAtMs?: number;
    absoluteExpiresAtMs?: number;
    ipAddress?: string;
    userAgent?: string;
  }
}

export interface ActiveSessionView {
  sessionId: string;
  createdAt: string;
  lastActivityAt: string;
  ipAddress?: string;
  userAgent?: string;
  isCurrent: boolean;
}

class TestSessionStore extends session.Store {
  private readonly store = new Map<string, { data: session.SessionData; expiresAt: number }>();

  override get(
    sid: string,
    callback: (err: unknown, session?: session.SessionData | null) => void
  ): void {
    const entry = this.store.get(sid);
    if (!entry || entry.expiresAt <= Date.now()) {
      this.store.delete(sid);
      callback(null, null);
      return;
    }
    callback(null, entry.data);
  }

  override set(
    sid: string,
    sess: session.SessionData,
    callback?: (err?: unknown) => void
  ): void {
    const ttlMs = env.SESSION_ABSOLUTE_HOURS * 3600_000;
    this.store.set(sid, { data: sess, expiresAt: Date.now() + ttlMs });
    callback?.();
  }

  override destroy(sid: string, callback?: (err?: unknown) => void): void {
    this.store.delete(sid);
    callback?.();
  }

  listForUser(userId: string): Array<{ sid: string; data: session.SessionData }> {
    const now = Date.now();
    const out: Array<{ sid: string; data: session.SessionData }> = [];
    for (const [sid, entry] of this.store.entries()) {
      if (entry.expiresAt > now && entry.data.userId === userId) {
        out.push({ sid, data: entry.data });
      }
    }
    return out;
  }

  deleteBySid(sid: string): void {
    this.store.delete(sid);
  }

  deleteForUser(userId: string, exceptSid?: string): number {
    let count = 0;
    for (const [sid, entry] of this.store.entries()) {
      if (entry.data.userId === userId && sid !== exceptSid) {
        this.store.delete(sid);
        count += 1;
      }
    }
    return count;
  }
}

const testStore = env.NODE_ENV === 'test' ? new TestSessionStore() : null;

export const SESSION_COOKIE_NAME =
  env.NODE_ENV === 'production' ? '__Host-medrelay.sid' : 'medrelay.sid';

export function createSessionMiddleware() {
  const store: session.Store =
    env.NODE_ENV === 'test' && testStore
      ? testStore
      : MongoStore.create({
          mongoUrl: env.MONGODB_URI,
          collectionName: 'sessions',
          ttl: env.SESSION_ABSOLUTE_HOURS * 3600,
          autoRemove: 'native',
          touchAfter: 60,
        });

  return session({
    name: SESSION_COOKIE_NAME,
    secret: env.SESSION_SECRET,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: env.SESSION_IDLE_MINUTES * 60_000,
    },
  });
}

export async function listUserSessions(
  userId: string,
  currentSessionId?: string
): Promise<ActiveSessionView[]> {
  if (testStore) {
    return testStore.listForUser(userId).map(({ sid, data }) => ({
      sessionId: sid,
      createdAt: new Date(data.createdAtMs ?? Date.now()).toISOString(),
      lastActivityAt: new Date(data.lastActivityAtMs ?? Date.now()).toISOString(),
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
      isCurrent: sid === currentSessionId,
    }));
  }

  if (!isDatabaseConnected() || !mongoose.connection.db) return [];

  const docs = await mongoose.connection.db
    .collection('sessions')
    .find({ expires: { $gt: new Date() } })
    .toArray();

  const results: ActiveSessionView[] = [];
  for (const doc of docs) {
    try {
      const parsed =
        typeof doc.session === 'string'
          ? (JSON.parse(doc.session) as session.SessionData)
          : (doc.session as session.SessionData);
      if (parsed.userId === userId) {
        const sid = String(doc._id);
        results.push({
          sessionId: sid,
          createdAt: new Date(parsed.createdAtMs ?? Date.now()).toISOString(),
          lastActivityAt: new Date(parsed.lastActivityAtMs ?? Date.now()).toISOString(),
          ipAddress: parsed.ipAddress,
          userAgent: parsed.userAgent,
          isCurrent: sid === currentSessionId,
        });
      }
    } catch {
      // Skip malformed session document
    }
  }
  return results;
}

export async function revokeSessionById(userId: string, sessionId: string): Promise<boolean> {
  if (testStore) {
    const owned = testStore.listForUser(userId).some((s) => s.sid === sessionId);
    if (!owned) return false;
    testStore.deleteBySid(sessionId);
    return true;
  }

  if (!isDatabaseConnected() || !mongoose.connection.db) return false;
  const doc = await mongoose.connection.db.collection('sessions').findOne({ _id: sessionId as never });
  if (!doc) return false;
  try {
    const parsed =
      typeof doc.session === 'string'
        ? (JSON.parse(doc.session) as session.SessionData)
        : (doc.session as session.SessionData);
    if (parsed.userId !== userId) return false;
  } catch {
    return false;
  }
  const del = await mongoose.connection.db
    .collection('sessions')
    .deleteOne({ _id: sessionId as never });
  return del.deletedCount > 0;
}

export async function revokeUserSessions(
  userId: string,
  exceptSessionId?: string
): Promise<number> {
  if (testStore) {
    return testStore.deleteForUser(userId, exceptSessionId);
  }

  if (!isDatabaseConnected() || !mongoose.connection.db) return 0;

  const docs = await mongoose.connection.db.collection('sessions').find({}).toArray();
  const sidsToDelete: string[] = [];
  for (const doc of docs) {
    try {
      const parsed =
        typeof doc.session === 'string'
          ? (JSON.parse(doc.session) as session.SessionData)
          : (doc.session as session.SessionData);
      const sid = String(doc._id);
      if (parsed.userId === userId && sid !== exceptSessionId) {
        sidsToDelete.push(sid);
      }
    } catch {
      // Ignore
    }
  }

  if (sidsToDelete.length === 0) return 0;
  const res = await mongoose.connection.db
    .collection('sessions')
    .deleteMany({ _id: { $in: sidsToDelete as never[] } });
  return res.deletedCount;
}
