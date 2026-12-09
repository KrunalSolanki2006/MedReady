import mongoose from 'mongoose';
import type { TransferProposalStatus, UserRole } from '@medrelay/shared';
import { InventoryLotModel, TransferProposalModel } from '../models/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';
import { recordAuditEvent } from './audit.service.js';

const ALLOWED_TRANSITIONS: Record<TransferProposalStatus, readonly TransferProposalStatus[]> = {
  draft: ['pending_approval', 'cancelled'],
  pending_approval: ['approved', 'rejected', 'cancelled'],
  approved: ['in_transit', 'fulfilled', 'cancelled'],
  in_transit: ['fulfilled', 'cancelled'],
  rejected: [],
  fulfilled: [],
  cancelled: [],
};

export interface TransitionActor {
  userId: string;
  role: UserRole;
  organisationId: string;
  ipAddress?: string;
}

/**
 * Transitions a TransferProposal through authorised workflow states with optimistic concurrency
 * (`version` check) and atomic lot reservation / deduction.
 */
export async function transitionTransferProposal(params: {
  proposalId: string;
  targetStatus: TransferProposalStatus;
  actor: TransitionActor;
  reason?: string;
}) {
  const proposal = await TransferProposalModel.findOne({
    _id: params.proposalId,
    organisationId: params.actor.organisationId,
  });

  if (!proposal) {
    throw new NotFoundError('TransferProposal', params.proposalId);
  }

  const currentStatus = proposal.status;
  const allowedNext = ALLOWED_TRANSITIONS[currentStatus];
  if (!allowedNext.includes(params.targetStatus)) {
    throw new ValidationError(
      `Invalid transfer state transition from "${currentStatus}" to "${params.targetStatus}"`
    );
  }

  const beforeState = {
    status: proposal.status,
    version: proposal.version,
    proposedQuantity: proposal.proposedQuantity,
  };

  // Reserve donor lot stock atomically when approving
  if (params.targetStatus === 'approved') {
    const reservedLots: Array<{ lotId: string; quantity: number }> = [];

    for (const alloc of proposal.allocatedLots) {
      const updated = await InventoryLotModel.findOneAndUpdate(
        {
          _id: alloc.lotId,
          organisationId: params.actor.organisationId,
          status: 'available',
          $expr: {
            $gte: [
              { $subtract: [{ $subtract: ['$currentQuantity', '$reservedQuantity'] }, '$quarantinedQuantity'] },
              alloc.quantity,
            ],
          },
        },
        { $inc: { reservedQuantity: alloc.quantity } },
        { new: true }
      );

      if (!updated) {
        // Rollback any partial reservations in this approval attempt
        for (const r of reservedLots) {
          await InventoryLotModel.updateOne(
            { _id: r.lotId },
            { $inc: { reservedQuantity: -r.quantity } }
          );
        }
        throw new ConflictError(
          `Concurrent allocation conflict: batch ${alloc.batchNumber} no longer has ${alloc.quantity} usable units`
        );
      }

      reservedLots.push({ lotId: alloc.lotId.toString(), quantity: alloc.quantity });
    }
  }

  // Release reserved stock if an approved/in_transit proposal is cancelled
  if (
    params.targetStatus === 'cancelled' &&
    (currentStatus === 'approved' || currentStatus === 'in_transit')
  ) {
    for (const alloc of proposal.allocatedLots) {
      await InventoryLotModel.updateOne(
        { _id: alloc.lotId, reservedQuantity: { $gte: alloc.quantity } },
        { $inc: { reservedQuantity: -alloc.quantity } }
      );
    }
  }

  // Deduct donor stock and credit destination facility lot on fulfillment
  if (params.targetStatus === 'fulfilled') {
    for (const alloc of proposal.allocatedLots) {
      const sourceLot = await InventoryLotModel.findOneAndUpdate(
        {
          _id: alloc.lotId,
          organisationId: params.actor.organisationId,
          currentQuantity: { $gte: alloc.quantity },
          reservedQuantity: { $gte: alloc.quantity },
        },
        {
          $inc: {
            currentQuantity: -alloc.quantity,
            reservedQuantity: -alloc.quantity,
          },
        },
        { new: true }
      );

      if (!sourceLot) {
        throw new ConflictError(
          `Unable to fulfill lot ${alloc.batchNumber}: insufficient reserved or current quantity`
        );
      }

      if (sourceLot.currentQuantity === 0) {
        sourceLot.status = 'depleted';
        await sourceLot.save();
      }

      // Upsert destination lot for the transferred batch
      await InventoryLotModel.findOneAndUpdate(
        {
          organisationId: params.actor.organisationId,
          facilityId: proposal.destinationFacilityId,
          medicineId: proposal.medicineId,
          batchNumber: `${alloc.batchNumber}-TR`,
        },
        {
          $setOnInsert: {
            organisationId: params.actor.organisationId,
            facilityId: proposal.destinationFacilityId,
            medicineId: proposal.medicineId,
            batchNumber: `${alloc.batchNumber}-TR`,
            initialQuantity: alloc.quantity,
            unitOfMeasurement: sourceLot.unitOfMeasurement,
            manufacturingDate: sourceLot.manufacturingDate,
            expiryDate: sourceLot.expiryDate,
            storageRequirement: sourceLot.storageRequirement,
            status: 'available',
            receivedAt: new Date(),
          },
          $inc: { currentQuantity: alloc.quantity },
        },
        { upsert: true, new: true }
      );
    }
  }

  // Optimistic concurrency update on TransferProposal
  const now = new Date();
  const updateFields: Record<string, unknown> = {
    status: params.targetStatus,
  };

  if (params.targetStatus === 'approved' || params.targetStatus === 'rejected') {
    updateFields.reviewedByUserId = new mongoose.Types.ObjectId(params.actor.userId);
    updateFields.reviewedAt = now;
    if (params.reason) updateFields.reviewNotes = params.reason;
  }
  if (params.targetStatus === 'fulfilled') {
    updateFields.fulfilledAt = now;
  }
  if (params.targetStatus === 'cancelled' && params.reason) {
    updateFields.reviewNotes = params.reason;
  }

  const updatedProposal = await TransferProposalModel.findOneAndUpdate(
    {
      _id: proposal._id,
      version: proposal.version,
    },
    {
      $set: updateFields,
      $inc: { version: 1 },
    },
    { new: true }
  );

  if (!updatedProposal) {
    throw new ConflictError('TransferProposal was modified concurrently; please retry');
  }

  await recordAuditEvent({
    organisationId: params.actor.organisationId,
    actorUserId: params.actor.userId,
    actorRole: params.actor.role,
    action: `transfer_proposal.${params.targetStatus}`,
    resourceType: 'TransferProposal',
    resourceId: updatedProposal._id.toString(),
    facilityId: updatedProposal.destinationFacilityId.toString(),
    outcome: 'success',
    ipAddress: params.actor.ipAddress,
    metadata: {
      reason: params.reason,
      before: beforeState,
      after: {
        status: updatedProposal.status,
        version: updatedProposal.version,
      },
    },
  });

  return updatedProposal;
}
