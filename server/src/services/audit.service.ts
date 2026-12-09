import type { AuditOutcome, UserRole } from '@medrelay/shared';
import type { ClientSession } from 'mongoose';
import { AuditEventModel } from '../models/AuditEvent.model.js';

export interface RecordAuditInput {
  organisationId: string;
  actorUserId?: string;
  actorRole?: UserRole;
  action: string;
  resourceType: string;
  resourceId?: string;
  facilityId?: string;
  outcome: AuditOutcome;
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}

export async function recordAuditEvent(
  input: RecordAuditInput,
  session?: ClientSession
): Promise<void> {
  await AuditEventModel.create(
    [
      {
        organisationId: input.organisationId,
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        facilityId: input.facilityId,
        outcome: input.outcome,
        ipAddress: input.ipAddress,
        metadata: input.metadata ?? {},
      },
    ],
    session ? { session } : undefined
  );
}
