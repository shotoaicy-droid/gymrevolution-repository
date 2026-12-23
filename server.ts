/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  fsErrorToHttp,
  fsGetDoc,
  isValidFirestoreDocId,
  SERVER_TIMESTAMP,
  buildUpdateWrite,
  fsCommit,
} from './server/firestoreRest.ts';
import {
  cancelUpiOrderPersistent,
  createDirectUpiOrderPersistent,
  fetchPaymentLedgerPersistent,
  getOrderStatusPersistent,
  getUpiConfigPersistent,
  markUpiAwaitingSubmissionPersistent,
  recordOfflinePaymentPersistent,
  recordRefundOrAdjustmentPersistent,
  submitUpiPaymentProofPersistent,
  verifyOrCancelOrderByStaffPersistent,
  sanitizeShortText,
} from './server/paymentStore.ts';
import { classWaitlistEngine } from './server/classWaitlistEngine.ts';
import {
  type AttendanceCheckInMethod,
  type AttendanceDepartureMethod,
  membershipLifecycleEngine,
} from './server/membershipLifecycleEngine.ts';
import {
  canActorAccessBranch,
  hasActorStaffPermission,
  isStaffRole,
  normalizeRole,
  resolveRequestActor,
  setMultiBranchModeEnabled,
  syncStaffRolesRegistry,
} from './server/requestAuth.ts';
import {
  ensureOrUpdateEntranceQrConfig,
  getActivePresenceCode,
  getEntranceQrConfigPersistent,
  logAttendanceAttemptAuditBestEffort,
  verifyEntranceQrAndPresence,
} from './server/entranceQrService.ts';
import {
  ActivationServiceError,
  cancelMemberInvitation,
  completeMemberActivation,
  createOrResendMemberInvitation,
  createPhysicalMemberWithAutoId,
  findDuplicatePhysicalMember,
  importPhysicalMembersWithAutoIds,
  listMemberAuditLogs,
  listMemberInvitations,
  lookupMemberForActivation,
  syncLookupIndexOnClaimApproval,
  updatePhysicalMemberProfile,
  verifyActivationInvite,
} from './server/memberActivationService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '500kb' }));
app.use(express.urlencoded({ extended: true }));

/**
 * 1. OWNER DIRECT UPI CONFIGURATION STATUS
 */
app.get('/api/upi/config', async (req: Request, res: Response) => {
  try {
    if (req.headers.authorization) {
      const actorRes = await resolveRequestActor(req);
      if (actorRes.ok && actorRes.actor.idToken) {
        const upiConfig = await getUpiConfigPersistent(actorRes.actor.idToken);
        return res.json({
          success: true,
          ...upiConfig,
          frontDeskSupported: true,
        });
      }
    }
    return res.json({
      success: true,
      enabled: false,
      upiId: '',
      beneficiaryName: '',
      description: 'GYM REVOLUTION Membership',
      frontDeskSupported: true,
    });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 2. CREATE DIRECT UPI PAYMENT ORDER (SERVER-VALIDATED PLAN PRICING)
 */
app.post('/api/upi/create-payment', async (req: Request, res: Response) => {
  try {
    const { uid, planId, memberName, memberContact, paymentMethod, autoPayConsent, allowNewAttempt, branchId } = req.body || {};
    if (!uid || typeof uid !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid user id (uid)' });
    }
    const actorRes = await resolveRequestActor(req, { actorUid: uid });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ error: actorRes.error, errorCode: actorRes.errorCode });
    }
    const outcome = await createDirectUpiOrderPersistent({
      actor: actorRes.actor,
      uid,
      planId: String(planId || ''),
      memberName: String(memberName || ''),
      memberContact: String(memberContact || ''),
      paymentMethod: String(paymentMethod || 'upi'),
      autoPayConsent: Boolean(autoPayConsent),
      allowNewAttempt: Boolean(allowNewAttempt),
      branchId: typeof branchId === 'string' ? branchId : undefined,
    });
    return res.status(outcome.statusCode).json(outcome.body);
  } catch (err: any) {
    console.error('[Create Direct UPI Order Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 2b. TRANSITION INITIATED DIRECT UPI ORDER -> AWAITING MEMBER SUBMISSION
 */
app.post('/api/upi/mark-awaiting', async (req: Request, res: Response) => {
  try {
    const { orderId, uid } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Missing orderId.' });
    }
    const actorRes = await resolveRequestActor(req, { actorUid: typeof uid === 'string' ? uid : undefined });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, error: actorRes.error, errorCode: actorRes.errorCode });
    }
    const result = await markUpiAwaitingSubmissionPersistent({
      actor: actorRes.actor,
      orderId: String(orderId),
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 2c. CANCEL AN ACTIVE DIRECT UPI / RECEPTION PAYMENT ATTEMPT
 */
app.post('/api/upi/cancel', async (req: Request, res: Response) => {
  try {
    const { orderId, uid, reason } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Missing orderId.' });
    }
    const actorRes = await resolveRequestActor(req, { actorUid: typeof uid === 'string' ? uid : undefined });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, error: actorRes.error, errorCode: actorRes.errorCode });
    }
    const result = await cancelUpiOrderPersistent({
      actor: actorRes.actor,
      orderId: String(orderId),
      reason: typeof reason === 'string' ? reason : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 3. SUBMIT MEMBER UPI UTR / TRANSACTION REFERENCE FOR STAFF VERIFICATION
 */
app.post('/api/upi/submit-proof', async (req: Request, res: Response) => {
  try {
    const { orderId, referenceNumber, notes, uid } = req.body || {};
    if (!orderId || !referenceNumber) {
      return res.status(400).json({
        success: false,
        error: 'Missing required orderId or UPI transaction reference (UTR).',
      });
    }
    const actorRes = await resolveRequestActor(req, { actorUid: typeof uid === 'string' ? uid : undefined });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, error: actorRes.error, errorCode: actorRes.errorCode });
    }
    const result = await submitUpiPaymentProofPersistent({
      actor: actorRes.actor,
      orderId: String(orderId),
      referenceNumber: String(referenceNumber),
      notes: typeof notes === 'string' ? notes : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Submit UPI Proof Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 4. GET ORDER & DIRECT UPI VERIFICATION STATUS (FROM FIRESTORE)
 */
app.get('/api/upi/status/:orderId', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ exists: false, isVerified: false, error: actorRes.error });
    }
    const result = await getOrderStatusPersistent({
      actor: actorRes.actor,
      orderId: req.params.orderId,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ exists: false, isVerified: false, error: mapped.error });
  }
});

/**
 * 7. AUTOMATED GROUP CLASS WAITLIST & SEAT PROMOTION API
 * Firestore-persisted schedule, seat availability counters, FIFO queue promotion, and booking state.
 */
app.get('/api/classes/state', async (req: Request, res: Response) => {
  try {
    const queryUid = typeof req.query.uid === 'string' && req.query.uid.trim() ? req.query.uid.trim() : undefined;
    if (req.headers.authorization) {
      const actorRes = await resolveRequestActor(req, { actorUid: queryUid });
      if (!actorRes.ok) {
        return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
      }
      const actor = actorRes.actor;
      const state = await classWaitlistEngine.getState({
        uid: actor.uid || queryUid,
        idToken: actor.idToken,
        isStaff: isStaffRole(actor.role, ['owner', 'manager', 'receptionist', 'trainer']),
      });
      return res.json(state);
    }

    const state = await classWaitlistEngine.getState({});
    return res.json(state);
  } catch (err: any) {
    console.error('[Classes State Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ error: mapped.errorCode, message: mapped.error });
  }
});

app.post('/api/classes/sync', async (req: Request, res: Response) => {
  try {
    const { sessions, uid } = req.body || {};
    if (req.headers.authorization) {
      const actorRes = await resolveRequestActor(req, {
        actorUid: typeof uid === 'string' ? uid : undefined,
      });
      if (!actorRes.ok) {
        return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
      }
      const actor = actorRes.actor;
      const canManageSchedule = hasActorStaffPermission(actor, 'manageClasses');
      if (canManageSchedule && Array.isArray(sessions) && actor.idToken) {
        await classWaitlistEngine.syncSchedule({
          sessions,
          idToken: actor.idToken,
          actorUid: actor.uid,
          isStaff: true,
        });
      }
      const state = await classWaitlistEngine.getState({
        uid: actor.uid || (typeof uid === 'string' ? uid : undefined),
        idToken: actor.idToken,
        isStaff: hasActorStaffPermission(actor, 'viewClasses'),
      });
      return res.json({ success: true, ...state });
    }

    const state = await classWaitlistEngine.getState({});
    return res.json({ success: true, ...state });
  } catch (err: any) {
    console.error('[Classes Sync Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ error: mapped.errorCode, message: mapped.error });
  }
});

app.post('/api/classes/config', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: req.body?.actorUid,
      actorRole: req.body?.actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'manageClasses')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only Owners or authorized Managers can update class promotion settings.',
      });
    }
    const { promotionWindowSeconds } = req.body || {};
    const config = await classWaitlistEngine.setGlobalConfig({
      promotionWindowSeconds:
        typeof promotionWindowSeconds === 'number' ? promotionWindowSeconds : Number(promotionWindowSeconds),
      idToken: actorRes.actor.idToken,
      actorUid: actorRes.actor.uid,
    });
    return res.json({ success: true, ...config });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/book', async (req: Request, res: Response) => {
  try {
    const {
      classId,
      uid,
      memberName,
      isVerified,
      membershipActive,
      bookingId,
      joinWaitlistIfFull,
      idempotencyKey,
      actorUid,
      actorRole,
    } = req.body || {};
    if (!classId || !uid) {
      return res.status(400).json({ success: false, error: 'Missing required classId or uid' });
    }
    const actorRes = await resolveRequestActor(req, {
      actorUid,
      actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    const actor = actorRes.actor;
    const isStaff = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);
    if (actor.uid !== String(uid) && !isStaff) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
        error: 'You cannot book a class seat on behalf of another member.',
      });
    }

    const engineCheck = actor.idToken
      ? await membershipLifecycleEngine.validateAccessOrCheckIn({ uid: String(uid), idToken: actor.idToken })
      : null;
    if (engineCheck && !engineCheck.allowed) {
      return res.status(403).json({
        success: false,
        errorCode: engineCheck.errorCode || 'MEMBERSHIP_INACTIVE',
        error: engineCheck.reason || 'Active membership required to book group classes.',
      });
    }
    const effectiveMembershipActive = engineCheck ? engineCheck.allowed : Boolean(membershipActive);

    const result = await classWaitlistEngine.bookClass({
      classId: String(classId),
      uid: String(uid),
      memberName: String(memberName || 'Gym Member'),
      isVerified: actor.emailVerified !== false && isVerified !== false,
      membershipActive: effectiveMembershipActive,
      bookingId: typeof bookingId === 'string' ? bookingId : undefined,
      joinWaitlistIfFull: Boolean(joinWaitlistIfFull),
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      idToken: actor.idToken,
      isStaff,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Class Book Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/waitlist/join', async (req: Request, res: Response) => {
  try {
    const {
      classId,
      uid,
      memberName,
      isVerified,
      membershipActive,
      idempotencyKey,
      actorUid,
      actorRole,
    } = req.body || {};
    if (!classId || !uid) {
      return res.status(400).json({ success: false, error: 'Missing required classId or uid' });
    }
    const actorRes = await resolveRequestActor(req, {
      actorUid,
      actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    const actor = actorRes.actor;
    const isStaff = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);
    if (actor.uid !== String(uid) && !isStaff) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
        error: 'You cannot modify another member waitlist entry.',
      });
    }

    const engineCheck = actor.idToken
      ? await membershipLifecycleEngine.validateAccessOrCheckIn({ uid: String(uid), idToken: actor.idToken })
      : null;
    if (engineCheck && !engineCheck.allowed) {
      return res.status(403).json({
        success: false,
        errorCode: engineCheck.errorCode || 'MEMBERSHIP_INACTIVE',
        error: engineCheck.reason || 'Active membership required to join the waitlist.',
      });
    }
    const effectiveMembershipActive = engineCheck ? engineCheck.allowed : Boolean(membershipActive);

    const result = await classWaitlistEngine.joinWaitlist({
      classId: String(classId),
      uid: String(uid),
      memberName: String(memberName || 'Gym Member'),
      isVerified: actor.emailVerified !== false && isVerified !== false,
      membershipActive: effectiveMembershipActive,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      idToken: actor.idToken,
      isStaff,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Waitlist Join Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/waitlist/leave', async (req: Request, res: Response) => {
  try {
    const { classId, uid, entryId, actorUid, actorRole } = req.body || {};
    if (!classId || !uid) {
      return res.status(400).json({ success: false, error: 'Missing required classId or uid' });
    }
    const actorRes = await resolveRequestActor(req, {
      actorUid,
      actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    const actor = actorRes.actor;
    const isStaff = isStaffRole(actor.role, ['owner', 'manager']);
    if (actor.uid !== String(uid) && !isStaff) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
        error: 'Unauthorized waitlist modification.',
      });
    }

    const result = await classWaitlistEngine.leaveWaitlist({
      classId: String(classId),
      uid: String(uid),
      entryId: typeof entryId === 'string' ? entryId : undefined,
      idToken: actor.idToken,
      isStaff,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Waitlist Leave Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/cancel-booking', async (req: Request, res: Response) => {
  try {
    const { bookingId, classId, uid, cancelledBy, idempotencyKey, actorUid, actorRole } = req.body || {};
    if (!bookingId && (!classId || !uid)) {
      return res.status(400).json({ success: false, error: 'Provide bookingId or (classId and uid)' });
    }

    const fallbackUid =
      typeof actorUid === 'string' && actorUid.trim()
        ? actorUid.trim()
        : typeof uid === 'string' && uid.trim()
        ? uid.trim()
        : undefined;

    const actorRes = await resolveRequestActor(req, {
      actorUid: fallbackUid,
      actorRole: typeof actorRole === 'string' ? actorRole : undefined,
    });

    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }

    const actor = actorRes.actor;
    const isStaffCanceller = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);
    const ownerUid = bookingId
      ? await classWaitlistEngine.getBookingOwnerUid(String(bookingId), actor.idToken)
      : undefined;

    if (cancelledBy === 'staff') {
      if (!isStaffCanceller) {
        return res.status(403).json({
          success: false,
          errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
          error: 'Unauthorized staff cancellation attempt.',
        });
      }
    } else {
      const targetOwner = ownerUid || (typeof uid === 'string' ? uid : '');
      if (targetOwner && actor.uid !== targetOwner && !isStaffRole(actor.role, ['owner', 'manager'])) {
        return res.status(403).json({
          success: false,
          errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
          error: 'Members cannot cancel another member’s booking.',
        });
      }
    }

    const result = await classWaitlistEngine.cancelBooking({
      bookingId: typeof bookingId === 'string' ? bookingId : undefined,
      classId: typeof classId === 'string' ? classId : undefined,
      uid: cancelledBy === 'staff' ? undefined : actor.uid,
      cancelledBy: cancelledBy === 'staff' ? 'staff' : 'member',
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      idToken: actor.idToken,
      isStaff: isStaffCanceller,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Cancel Booking Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/accept-promotion', async (req: Request, res: Response) => {
  try {
    const { classId, uid, promotionId, membershipActive, idempotencyKey, actorUid, actorRole } = req.body || {};
    if (!classId || !uid) {
      return res.status(400).json({ success: false, error: 'Missing required classId or uid' });
    }
    const actorRes = await resolveRequestActor(req, {
      actorUid,
      actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    const actor = actorRes.actor;
    if (actor.uid !== String(uid) && !isStaffRole(actor.role, ['owner', 'manager'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
        error: 'Cannot accept seat promotion on behalf of another member.',
      });
    }

    const engineActive = actor.idToken
      ? await membershipLifecycleEngine.isMembershipActiveForUid(String(uid), actor.idToken)
      : null;
    const effectiveMembershipActive =
      engineActive !== null
        ? engineActive
        : typeof membershipActive === 'boolean'
        ? membershipActive
        : undefined;

    const result = await classWaitlistEngine.acceptPromotion({
      classId: String(classId),
      uid: String(uid),
      promotionId: typeof promotionId === 'string' ? promotionId : undefined,
      membershipActive: effectiveMembershipActive,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      idToken: actor.idToken,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Accept Promotion Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/decline-promotion', async (req: Request, res: Response) => {
  try {
    const { classId, uid, promotionId, actorUid, actorRole } = req.body || {};
    if (!classId || !uid) {
      return res.status(400).json({ success: false, error: 'Missing required classId or uid' });
    }
    const actorRes = await resolveRequestActor(req, {
      actorUid,
      actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    const actor = actorRes.actor;
    const isStaff = isStaffRole(actor.role, ['owner', 'manager']);
    if (actor.uid !== String(uid) && !isStaff) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
        error: 'Cannot decline seat promotion on behalf of another member.',
      });
    }

    const result = await classWaitlistEngine.declinePromotion({
      classId: String(classId),
      uid: String(uid),
      promotionId: typeof promotionId === 'string' ? promotionId : undefined,
      idToken: actor.idToken,
      isStaff,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Decline Promotion Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/staff/upsert-class', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: req.body?.actorUid,
      actorRole: req.body?.actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'manageClasses')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only Owners or authorized Managers can add or update classes.',
      });
    }
    const session = req.body;
    if (!session || !session.id || !session.className) {
      return res.status(400).json({ success: false, error: 'Invalid class payload' });
    }
    const config = await classWaitlistEngine.upsertClassForTestOrSchedule(session, {
      idToken: actorRes.actor.idToken,
      actorUid: actorRes.actor.uid,
      isStaff: true,
    });
    return res.json({ success: true, persistedInFirestore: true, classConfig: config });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.delete('/api/classes/staff/class/:classId', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof req.headers['x-actor-uid'] === 'string' ? req.headers['x-actor-uid'] : undefined,
      actorRole: typeof req.headers['x-actor-role'] === 'string' ? req.headers['x-actor-role'] : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'manageClasses')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only Owners or authorized Managers can delete classes.',
      });
    }
    await classWaitlistEngine.deleteClass(req.params.classId, {
      idToken: actorRes.actor.idToken,
      isStaff: true,
    });
    return res.json({ success: true, persistedInFirestore: true });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/staff/cancel-class', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: req.body?.actorUid,
      actorRole: req.body?.actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'manageClasses')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only Owners or authorized Managers can cancel classes.',
      });
    }
    const { classId, reason } = req.body || {};
    if (!classId) {
      return res.status(400).json({ success: false, error: 'Missing classId' });
    }
    const result = await classWaitlistEngine.cancelEntireClass({
      classId: String(classId),
      reason: typeof reason === 'string' ? reason : undefined,
      idToken: actorRes.actor.idToken,
      actorUid: actorRes.actor.uid,
      isStaff: true,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

app.post('/api/classes/staff/update-class-settings', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: req.body?.actorUid,
      actorRole: req.body?.actorRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'manageClasses')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only Owners or authorized Managers can edit class capacity or promotion rules.',
      });
    }
    const { classId, maxCapacity, promotionWindowSeconds, status } = req.body || {};
    if (!classId) {
      return res.status(400).json({ success: false, error: 'Missing classId' });
    }
    const result = await classWaitlistEngine.updateClassSettings({
      classId: String(classId),
      maxCapacity: typeof maxCapacity === 'number' ? maxCapacity : undefined,
      promotionWindowSeconds: typeof promotionWindowSeconds === 'number' ? promotionWindowSeconds : undefined,
      status: status === 'cancelled' || status === 'active' ? status : undefined,
      idToken: actorRes.actor.idToken,
      actorUid: actorRes.actor.uid,
      isStaff: true,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, errorCode: mapped.errorCode, error: mapped.error });
  }
});

/**
 * 7b. AUTOMATED MEMBERSHIP LIFECYCLE, EXPIRY & ACCESS CONTROL API
 */
app.get('/api/memberships/state', async (req: Request, res: Response) => {
  try {
    const queryUid = typeof req.query.uid === 'string' && req.query.uid.trim() ? req.query.uid.trim() : undefined;
    const actorRes = await resolveRequestActor(req, {
      actorUid: queryUid,
      actorRole: typeof req.query.actorRole === 'string' ? req.query.actorRole : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const staffCaller = hasActorStaffPermission(actorRes.actor, 'viewMemberships');
    const targetUid = staffCaller && queryUid ? queryUid : actorRes.actor.uid;
    const state = await membershipLifecycleEngine.getState({
      uid: targetUid,
      idToken: actorRes.actor.idToken,
      isStaff: staffCaller,
    });
    return res.json(state);
  } catch (err: any) {
    console.error('[Membership State Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/memberships/sync', async (req: Request, res: Response) => {
  try {
    const { uid, actorUid, actorRole } = req.body || {};
    const queryUid = typeof uid === 'string' && uid.trim() ? uid.trim() : undefined;
    const actorRes = await resolveRequestActor(req, {
      actorUid: queryUid || (typeof actorUid === 'string' ? actorUid : undefined),
      actorRole: typeof actorRole === 'string' ? actorRole : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const staffCaller = hasActorStaffPermission(actorRes.actor, 'viewMemberships');
    const targetUid = staffCaller && queryUid ? queryUid : actorRes.actor.uid;
    const syncOutcome = await membershipLifecycleEngine.syncMemberships({
      idToken: actorRes.actor.idToken,
      uid: targetUid,
      isStaff: staffCaller,
    });
    const state = await membershipLifecycleEngine.getState({
      uid: targetUid,
      idToken: actorRes.actor.idToken,
      isStaff: staffCaller,
    });
    return res.json({ success: true, syncOutcome, ...state });
  } catch (err: any) {
    console.error('[Membership Sync Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/memberships/run-expiry-sweep', async (req: Request, res: Response) => {
  try {
    const { referenceNowMs, actorUid, actorRole } = req.body || {};
    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : undefined,
      actorRole: typeof actorRole === 'string' ? actorRole : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const staffCaller = isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist']);
    const sweepResult = await membershipLifecycleEngine.runExpirySweep({
      referenceNowMs:
        staffCaller && typeof referenceNowMs === 'number' && Number.isFinite(referenceNowMs)
          ? referenceNowMs
          : undefined,
      idToken: actorRes.actor.idToken,
      actorUid: actorRes.actor.uid,
      isStaff: staffCaller,
    });
    return res.json({ success: true, ...sweepResult });
  } catch (err: any) {
    console.error('[Expiry Sweep Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/memberships/config', async (req: Request, res: Response) => {
  try {
    const {
      timezone,
      expiringSoonDays,
      reminderIntervalsDays,
      sweepIntervalSeconds,
      updatedBy,
      actorUid,
      actorRole,
    } = req.body || {};
    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : typeof updatedBy === 'string' ? updatedBy : undefined,
      actorRole: typeof actorRole === 'string' ? actorRole : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'manageMemberships')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only Owners or authorized Managers can update lifecycle config.',
      });
    }
    const config = await membershipLifecycleEngine.updateConfig({
      timezone: typeof timezone === 'string' ? timezone : undefined,
      expiringSoonDays: typeof expiringSoonDays === 'number' ? expiringSoonDays : undefined,
      reminderIntervalsDays: Array.isArray(reminderIntervalsDays) ? reminderIntervalsDays : undefined,
      sweepIntervalSeconds: typeof sweepIntervalSeconds === 'number' ? sweepIntervalSeconds : undefined,
      updatedBy: actorRes.actor.uid,
      idToken: actorRes.actor.idToken,
      isStaff: true,
    });
    return res.json({
      success: true,
      persistedInFirestore: Boolean(config.persistedInFirestore),
      config,
    });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/memberships/staff/adjust', async (req: Request, res: Response) => {
  try {
    const {
      uid,
      memberName,
      action,
      staffUid,
      staffName,
      staffRole,
      reason,
      planId,
      planName,
      durationLabel,
      priceDisplay,
      durationDays,
      startDateIso,
      expiryDateIso,
      extendDays,
      nowMs,
      branchId,
    } = req.body || {};

    if (!uid || !action || !staffUid || !staffRole) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields (uid, action, staffUid, staffRole)',
      });
    }

    const actorRes = await resolveRequestActor(req, {
      actorUid: String(staffUid),
      actorRole: String(staffRole),
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    const effectiveRole = actorRes.actor.role;
    if (!isStaffRole(effectiveRole, ['owner', 'manager']) || !hasActorStaffPermission(actorRes.actor, 'manageMemberships')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only Owners or authorized Managers with Manage Memberships access can adjust membership lifecycles.',
      });
    }
    if (!canActorAccessBranch(actorRes.actor, typeof branchId === 'string' ? branchId : undefined)) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }

    const result = await membershipLifecycleEngine.adjustMembershipByStaff({
      uid: String(uid),
      memberName: typeof memberName === 'string' ? memberName : undefined,
      action,
      staffUid: actorRes.actor.uid,
      staffName: String(staffName || 'Club Management'),
      staffRole: effectiveRole,
      reason: typeof reason === 'string' ? reason : undefined,
      planId: typeof planId === 'string' ? planId : undefined,
      planName: typeof planName === 'string' ? planName : undefined,
      durationLabel: typeof durationLabel === 'string' ? durationLabel : undefined,
      priceDisplay: typeof priceDisplay === 'string' ? priceDisplay : undefined,
      durationDays: typeof durationDays === 'number' ? durationDays : undefined,
      startDateIso: typeof startDateIso === 'string' ? startDateIso : undefined,
      expiryDateIso: typeof expiryDateIso === 'string' ? expiryDateIso : undefined,
      extendDays: typeof extendDays === 'number' ? extendDays : undefined,
      branchId: typeof branchId === 'string' ? branchId : undefined,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
      idToken: actorRes.actor.idToken,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Staff Membership Adjust Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/memberships/record-failed-payment', async (req: Request, res: Response) => {
  try {
    const { uid, memberName, planId, orderId, paymentId, reason } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Missing orderId' });
    }
    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof uid === 'string' ? uid : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const idToken = actorRes.actor.idToken;
    if (!idToken) {
      return res.status(401).json({
        success: false,
        errorCode: 'AUTH_REQUIRED',
        error: 'A valid Firebase Authorization Bearer token is required.',
      });
    }
    const safeOrderId = String(orderId).trim();
    if (!isValidFirestoreDocId(safeOrderId)) {
      return res.status(400).json({ success: false, error: 'Invalid orderId' });
    }
    const canVerifyPayments = hasActorStaffPermission(actorRes.actor, 'verifyPayments');
    const orderDoc = await fsGetDoc('membershipOrders', safeOrderId, idToken).catch(() => null);
    if (!orderDoc) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }
    const orderOwnerUid = String(orderDoc.data?.uid || '');
    if (orderOwnerUid !== actorRes.actor.uid && !canVerifyPayments) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_ORDER_ACCESS',
        error: 'You are not authorized to update this payment order.',
      });
    }

    if (
      orderDoc.data.status === 'initiated' ||
      orderDoc.data.status === 'awaiting_member_submission' ||
      orderDoc.data.status === 'pending_verification'
    ) {
      await fsCommit(
        [
          buildUpdateWrite(
            'membershipOrders',
            safeOrderId,
            {
              status: 'failed',
              failureReason: sanitizeShortText(reason, 240) || 'Payment failed or cancelled',
              ...(typeof paymentId === 'string' && paymentId.trim()
                ? { paymentId: sanitizeShortText(paymentId, 128) }
                : {}),
              updatedAt: SERVER_TIMESTAMP,
            },
            orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
          ),
        ],
        idToken
      );
    }

    const outcome = await membershipLifecycleEngine.recordFailedRenewalPayment({
      uid: orderOwnerUid || actorRes.actor.uid,
      memberName: typeof memberName === 'string' ? memberName : undefined,
      planId: typeof planId === 'string' ? planId : 'plan-monthly',
      orderId: safeOrderId,
      paymentId: typeof paymentId === 'string' ? paymentId : undefined,
      reason: typeof reason === 'string' ? reason : undefined,
      idToken,
    });
    return res.json({ success: true, ...outcome });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({
      success: false,
      error: mapped.error || 'Failed to record payment failure',
      errorCode: mapped.errorCode,
    });
  }
});

/**
 * 7c. UNIFIED MEMBER ATTENDANCE, RECEPTION QR / ONLINE CHECK-IN, DEPARTURE & STAFF DUTY
 */
app.post('/api/auth/sync-staff-roles', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canSyncRoles = isStaffRole(actorRes.actor.role, ['owner']);
    if (!canSyncRoles) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only the Club Owner can sync the server role registry.',
      });
    }
    const roles = Array.isArray(req.body?.roles) ? req.body.roles : [];
    syncStaffRolesRegistry(roles);
    if (
      isStaffRole(actorRes.actor.role, ['owner']) &&
      typeof req.body?.multiBranchEnabled === 'boolean'
    ) {
      setMultiBranchModeEnabled(req.body.multiBranchEnabled);
    }
    return res.json({ success: true, synced: roles.length });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/attendance/sync', (_req: Request, res: Response) => {
  return res.json({ success: true, synced: 0, source: 'firestore' });
});

app.get('/api/attendance/qr-config', async (req: Request, res: Response) => {
  try {
    let idToken: string | undefined;
    if (req.headers.authorization) {
      const actorRes = await resolveRequestActor(req);
      if (actorRes.ok) {
        idToken = actorRes.actor.idToken;
      }
    }
    const config = await getEntranceQrConfigPersistent(idToken);
    return res.json({
      success: true,
      config: {
        tokenId: config.tokenId,
        version: config.version,
        presenceVerificationEnabled: config.presenceVerificationEnabled,
        presenceWindowSeconds: config.presenceWindowSeconds,
        incompleteThresholdHours: config.incompleteThresholdHours,
        updatedAtIso: config.updatedAtIso,
        regeneratedAtIso: config.regeneratedAtIso,
      },
    });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.patch('/api/attendance/qr-config', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (!isStaffRole(actorRes.actor.role, ['owner'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'OWNER_ONLY',
        error: 'Only the Gym Owner can update entrance QR security settings.',
      });
    }
    const config = await ensureOrUpdateEntranceQrConfig({
      idToken: actorRes.actor.idToken!,
      actorUid: actorRes.actor.uid,
      actorName: typeof req.body?.actorName === 'string' ? req.body.actorName : 'Owner',
      presenceVerificationEnabled:
        typeof req.body?.presenceVerificationEnabled === 'boolean'
          ? req.body.presenceVerificationEnabled
          : undefined,
      presenceWindowSeconds:
        typeof req.body?.presenceWindowSeconds === 'number'
          ? req.body.presenceWindowSeconds
          : undefined,
      incompleteThresholdHours:
        typeof req.body?.incompleteThresholdHours === 'number'
          ? req.body.incompleteThresholdHours
          : undefined,
    });
    return res.json({ success: true, config });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/attendance/qr-config/regenerate', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (!isStaffRole(actorRes.actor.role, ['owner'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'OWNER_ONLY',
        error: 'Only the Gym Owner can regenerate the permanent entrance QR code.',
      });
    }
    const config = await ensureOrUpdateEntranceQrConfig({
      idToken: actorRes.actor.idToken!,
      actorUid: actorRes.actor.uid,
      actorName: typeof req.body?.actorName === 'string' ? req.body.actorName : 'Owner',
      regenerateToken: true,
    });
    return res.json({ success: true, config });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.get('/api/attendance/presence-code', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canViewPresenceCode =
      isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist']) ||
      hasActorStaffPermission(actorRes.actor, 'viewAttendance');
    if (!canViewPresenceCode) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only authorized gym staff can display the live verification code.',
      });
    }
    const config = await getEntranceQrConfigPersistent(actorRes.actor.idToken);
    const payload = getActivePresenceCode(config);
    return res.json({ success: true, ...payload });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.get('/api/attendance/state', async (req: Request, res: Response) => {
  try {
    const queryUid = typeof req.query?.uid === 'string' ? req.query.uid : '';
    const queryRole = typeof req.query?.role === 'string' ? req.query.role : 'member';
    const actorRes = await resolveRequestActor(req, {
      actorUid: queryUid,
      actorRole: queryRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }

    const staffCaller = hasActorStaffPermission(actorRes.actor, 'viewAttendance');
    const overview = await membershipLifecycleEngine.getAttendanceOverviewState({
      uid: actorRes.actor.uid,
      isStaff: staffCaller,
      idToken: actorRes.actor.idToken,
    });

    return res.json({ success: true, ...overview });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/attendance/validate-checkin', async (req: Request, res: Response) => {
  try {
    const { uid, method, nowMs, actorUid, actorRole } = req.body || {};
    if (!uid) {
      return res.status(400).json({ allowed: false, error: 'Missing member uid' });
    }
    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : String(uid),
      actorRole: typeof actorRole === 'string' ? actorRole : 'member',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        allowed: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const staffCaller = hasActorStaffPermission(actorRes.actor, 'viewAttendance');
    if (!staffCaller && actorRes.actor.uid !== String(uid)) {
      return res.status(403).json({
        allowed: false,
        errorCode: 'UNAUTHORIZED_ACCESS',
        error: 'Cannot validate check-in eligibility for another member.',
      });
    }
    const validation = await membershipLifecycleEngine.validateAccessOrCheckIn({
      uid: String(uid),
      method: typeof method === 'string' ? method : undefined,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
      idToken: actorRes.actor.idToken,
    });
    return res.status(validation.allowed ? 200 : 403).json(validation);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ allowed: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/attendance/expected-visit', async (req: Request, res: Response) => {
  try {
    const {
      targetUid,
      memberName,
      expectedArrivalTime,
      expectedDepartureTime,
      status,
      notes,
      actorUid,
      actorRole,
    } = req.body || {};

    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : typeof targetUid === 'string' ? targetUid : '',
      actorRole: typeof actorRole === 'string' ? actorRole : 'member',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }

    const staffCaller = hasActorStaffPermission(actorRes.actor, 'viewAttendance');
    if (
      staffCaller &&
      !canActorAccessBranch(actorRes.actor, typeof req.body?.branchId === 'string' ? req.body.branchId : undefined)
    ) {
      return res.status(403).json({
        success: false,
        allowed: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }
    const resolvedUid = staffCaller && typeof targetUid === 'string' && targetUid.trim()
      ? targetUid.trim()
      : actorRes.actor.uid;

    const result = await membershipLifecycleEngine.upsertExpectedAttendancePlan({
      uid: resolvedUid,
      memberName: typeof memberName === 'string' && memberName.trim() ? memberName.trim() : 'Gym Member',
      expectedArrivalTime: typeof expectedArrivalTime === 'string' ? expectedArrivalTime : '',
      expectedDepartureTime: typeof expectedDepartureTime === 'string' ? expectedDepartureTime : undefined,
      status: status === 'cancelled' ? 'cancelled' : 'expected',
      notes: typeof notes === 'string' ? notes : undefined,
      idToken: actorRes.actor.idToken,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/attendance/checkin', async (req: Request, res: Response) => {
  try {
    const {
      targetUid,
      memberName,
      checkInMethod,
      expectedArrivalTime,
      expectedDepartureTime,
      locationGranted,
      locationStatus,
      notes,
      idempotencyKey,
      qrToken,
      presenceCode,
      actorUid,
      actorRole,
      branchId,
      nowMs,
    } = req.body || {};

    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : typeof targetUid === 'string' ? targetUid : '',
      actorRole: typeof actorRole === 'string' ? actorRole : 'member',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        allowed: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }

    const staffCaller = hasActorStaffPermission(actorRes.actor, 'viewAttendance');
    if (
      staffCaller &&
      !canActorAccessBranch(actorRes.actor, typeof branchId === 'string' ? branchId : undefined)
    ) {
      return res.status(403).json({
        success: false,
        allowed: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }
    const resolvedUid = staffCaller && typeof targetUid === 'string' && targetUid.trim()
      ? targetUid.trim()
      : actorRes.actor.uid;

    let effectiveMethod: AttendanceCheckInMethod;
    if (staffCaller) {
      effectiveMethod =
        checkInMethod === 'trainer_session'
          ? 'trainer_session'
          : checkInMethod === 'reception_qr'
          ? 'reception_qr'
          : checkInMethod === 'online'
          ? 'online'
          : 'front_desk';
    } else {
      effectiveMethod = checkInMethod === 'reception_qr' ? 'reception_qr' : 'online';
    }

    let presenceVerified: boolean | undefined;
    let qrTokenVersion: number | undefined;
    const suppliedQrToken = typeof qrToken === 'string' ? qrToken.trim() : '';
    if (!staffCaller && effectiveMethod === 'reception_qr') {
      if (suppliedQrToken) {
        const qrCheck = await verifyEntranceQrAndPresence({
          idToken: actorRes.actor.idToken!,
          qrToken: suppliedQrToken,
          presenceCode: typeof presenceCode === 'string' ? presenceCode : undefined,
          nowMs: typeof nowMs === 'number' ? nowMs : undefined,
        });
        if (!qrCheck.ok) {
          await logAttendanceAttemptAuditBestEffort({
            idToken: actorRes.actor.idToken,
            uid: resolvedUid,
            memberName: typeof memberName === 'string' && memberName.trim() ? memberName.trim() : 'Member',
            action: 'invalid_qr_attempt',
            performedByUid: actorRes.actor.uid,
            performedByName: typeof memberName === 'string' && memberName.trim() ? memberName.trim() : 'Member',
            performedByRole: actorRes.actor.role,
            reason: qrCheck.error || 'Invalid entrance QR or presence verification code.',
            notes: `Code: ${qrCheck.errorCode || 'INVALID_QR'}`,
          });
          return res.status(403).json({
            success: false,
            allowed: false,
            errorCode: qrCheck.errorCode || 'INVALID_QR_TOKEN',
            error: qrCheck.error || 'Entrance QR verification failed.',
          });
        }
        presenceVerified = qrCheck.presenceVerified;
        qrTokenVersion = qrCheck.qrTokenVersion;
      } else {
        // QR scan is optional — allow fast direct check-in while still enforcing
        // auth, active membership eligibility, and duplicate-prevention checks below.
        effectiveMethod = 'online';
      }
    }

    const result = await membershipLifecycleEngine.performMemberAttendanceCheckIn({
      targetUid: resolvedUid,
      memberName: typeof memberName === 'string' ? memberName : undefined,
      checkInMethod: effectiveMethod,
      actorUid: actorRes.actor.uid,
      actorRole: actorRes.actor.role,
      expectedArrivalTime: typeof expectedArrivalTime === 'string' ? expectedArrivalTime : undefined,
      expectedDepartureTime: typeof expectedDepartureTime === 'string' ? expectedDepartureTime : undefined,
      locationGranted: typeof locationGranted === 'boolean' ? locationGranted : undefined,
      locationStatus: typeof locationStatus === 'string' ? locationStatus : undefined,
      presenceVerified,
      qrTokenVersion,
      notes: typeof notes === 'string' ? notes : undefined,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      branchId: typeof branchId === 'string' ? branchId : undefined,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
      idToken: actorRes.actor.idToken,
    });

    if (!result.body?.success) {
      const code = String(result.body?.errorCode || '');
      const auditAction =
        code === 'ALREADY_CHECKED_IN' || code === 'DUPLICATE_CHECKIN_12H'
          ? 'duplicate_attempt'
          : code === 'UNAUTHORIZED_CHECKIN'
          ? 'conflict_attempt'
          : 'ineligible_attempt';
      await logAttendanceAttemptAuditBestEffort({
        idToken: actorRes.actor.idToken,
        uid: resolvedUid,
        memberName: typeof memberName === 'string' && memberName.trim() ? memberName.trim() : 'Member',
        action: auditAction,
        performedByUid: actorRes.actor.uid,
        performedByName:
          typeof req.body?.actorName === 'string' && req.body.actorName.trim()
            ? req.body.actorName.trim()
            : typeof memberName === 'string' && memberName.trim()
            ? memberName.trim()
            : actorRes.actor.role,
        performedByRole: actorRes.actor.role,
        reason: String(result.body?.error || 'Check-in blocked'),
        notes: `Method: ${effectiveMethod} | Code: ${code || 'BLOCKED'}`,
      });
    }

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Attendance Check-In Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({
      success: false,
      allowed: false,
      error: mapped.error,
      errorCode: mapped.errorCode,
    });
  }
});

app.post('/api/attendance/depart', async (req: Request, res: Response) => {
  try {
    const {
      targetUid,
      recordId,
      departureMethod,
      notes,
      idempotencyKey,
      confirmImmediateDeparture,
      actorUid,
      actorRole,
      branchId,
      nowMs,
    } = req.body || {};

    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : typeof targetUid === 'string' ? targetUid : '',
      actorRole: typeof actorRole === 'string' ? actorRole : 'member',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }

    const staffCaller = hasActorStaffPermission(actorRes.actor, 'viewAttendance');
    if (
      staffCaller &&
      !canActorAccessBranch(actorRes.actor, typeof branchId === 'string' ? branchId : undefined)
    ) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }
    const resolvedUid = staffCaller && typeof targetUid === 'string' && targetUid.trim()
      ? targetUid.trim()
      : actorRes.actor.uid;

    const effectiveDepartureMethod: AttendanceDepartureMethod = staffCaller
      ? departureMethod === 'reception_qr'
        ? 'reception_qr'
        : departureMethod === 'member_dashboard'
        ? 'member_dashboard'
        : 'staff_manual'
      : departureMethod === 'reception_qr'
      ? 'reception_qr'
      : 'member_dashboard';

    const result = await membershipLifecycleEngine.performMemberDeparture({
      targetUid: resolvedUid,
      recordId: typeof recordId === 'string' ? recordId : undefined,
      departureMethod: effectiveDepartureMethod,
      actorUid: actorRes.actor.uid,
      actorRole: actorRes.actor.role,
      notes: typeof notes === 'string' ? notes : undefined,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      confirmImmediateDeparture:
        typeof confirmImmediateDeparture === 'boolean' ? confirmImmediateDeparture : undefined,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
      idToken: actorRes.actor.idToken,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Attendance Departure Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({
      success: false,
      error: mapped.error,
      errorCode: mapped.errorCode,
    });
  }
});

app.post('/api/attendance/correct', async (req: Request, res: Response) => {
  try {
    const {
      recordId,
      checkInMethod,
      status,
      checkInAtIso,
      departureAtIso,
      notes,
      correctionReason,
      actorUid,
      actorName,
      actorRole,
    } = req.body || {};

    if (!recordId || typeof recordId !== 'string') {
      return res.status(400).json({ success: false, error: 'Missing attendance recordId' });
    }

    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : '',
      actorRole: typeof actorRole === 'string' ? actorRole : 'member',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'manualAttendanceCorrection')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_CORRECTION',
        error: 'Only Owners or Managers with manual attendance correction permission can correct attendance records.',
      });
    }
    if (!canActorAccessBranch(actorRes.actor, typeof req.body?.branchId === 'string' ? req.body.branchId : undefined)) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }

    const result = await membershipLifecycleEngine.correctMemberAttendanceRecord({
      recordId,
      actorUid: actorRes.actor.uid,
      actorName: typeof actorName === 'string' ? actorName : undefined,
      actorRole: actorRes.actor.role,
      checkInMethod: typeof checkInMethod === 'string' ? (checkInMethod as AttendanceCheckInMethod) : undefined,
      status: status === 'checked_in' || status === 'checked_out' ? status : undefined,
      checkInAtIso: typeof checkInAtIso === 'string' ? checkInAtIso : undefined,
      departureAtIso: typeof departureAtIso === 'string' ? departureAtIso : undefined,
      notes: typeof notes === 'string' ? notes : undefined,
      correctionReason: typeof correctionReason === 'string' ? correctionReason : undefined,
      idToken: actorRes.actor.idToken,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({
      success: false,
      error: mapped.error,
      errorCode: mapped.errorCode,
    });
  }
});

app.get('/api/attendance/audit-logs', async (req: Request, res: Response) => {
  try {
    const queryUid = typeof req.query?.actorUid === 'string' ? req.query.actorUid : '';
    const queryRole = typeof req.query?.actorRole === 'string' ? req.query.actorRole : 'member';
    const actorRes = await resolveRequestActor(req, {
      actorUid: queryUid,
      actorRole: queryRole,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (
      !hasActorStaffPermission(actorRes.actor, 'viewAttendance') &&
      !hasActorStaffPermission(actorRes.actor, 'manualAttendanceCorrection')
    ) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only authorized staff can read attendance audit logs.',
      });
    }
    const auditLogs = await membershipLifecycleEngine.getAttendanceAuditLogs(actorRes.actor.idToken);
    return res.json({
      success: true,
      auditLogs,
    });
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/staff-duty/toggle', async (req: Request, res: Response) => {
  try {
    const {
      staffUid,
      staffName,
      staffRole,
      shiftType,
      notes,
      verifiedMethod,
      qrToken,
      presenceCode,
      actorName,
      idempotencyKey,
      actorUid,
      actorRole,
      branchId,
      nowMs,
    } = req.body || {};

    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : typeof staffUid === 'string' ? staffUid : '',
      actorRole: typeof actorRole === 'string' ? actorRole : 'member',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist', 'trainer'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Unauthorized access to Staff Duty Attendance.',
      });
    }
    if (!canActorAccessBranch(actorRes.actor, typeof branchId === 'string' ? branchId : undefined)) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }

    const requestedStaffUid =
      typeof staffUid === 'string' && staffUid.trim() ? staffUid.trim() : actorRes.actor.uid;
    const canManageOthers =
      isStaffRole(actorRes.actor.role, ['owner']) ||
      hasActorStaffPermission(actorRes.actor, 'manageStaff');
    if (requestedStaffUid !== actorRes.actor.uid && !canManageOthers) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'You can only clock your own duty shift in or out.',
      });
    }

    const resolvedStaffUid = requestedStaffUid;
    const isSelfToggle = resolvedStaffUid === actorRes.actor.uid;
    const normalizedDutyRole = isSelfToggle
      ? actorRes.actor.role
      : normalizeRole(typeof staffRole === 'string' ? staffRole : 'receptionist');
    const safeDutyRole: 'owner' | 'manager' | 'receptionist' | 'trainer' =
      normalizedDutyRole === 'member' ? 'receptionist' : normalizedDutyRole;
    const safeStaffName =
      typeof staffName === 'string' && staffName.trim() ? staffName.trim() : 'Staff Member';

    // QR scan is optional for fast staff shift check-in/out.
    // When a QR token is supplied, validate it (and the optional 6-digit presence code if owner enabled it).
    let effectiveMethod: 'staff_qr_scan' | 'manual_terminal' = 'manual_terminal';
    const suppliedStaffQrToken = typeof qrToken === 'string' ? qrToken.trim() : '';
    if (verifiedMethod === 'staff_qr_scan' && suppliedStaffQrToken) {
      const qrCheck = await verifyEntranceQrAndPresence({
        idToken: actorRes.actor.idToken!,
        qrToken: suppliedStaffQrToken,
        presenceCode: typeof presenceCode === 'string' ? presenceCode : undefined,
        nowMs: canManageOthers && typeof nowMs === 'number' ? nowMs : undefined,
      });
      if (!qrCheck.ok) {
        await logAttendanceAttemptAuditBestEffort({
          idToken: actorRes.actor.idToken,
          uid: resolvedStaffUid,
          memberName: safeStaffName,
          action: 'invalid_qr_attempt',
          performedByUid: actorRes.actor.uid,
          performedByName:
            typeof actorName === 'string' && actorName.trim() ? actorName.trim() : safeStaffName,
          performedByRole: actorRes.actor.role,
          reason: qrCheck.error || 'Invalid entrance QR or presence verification code.',
          notes: `Code: ${qrCheck.errorCode || 'INVALID_QR'} | Staff shift`,
        });
        return res.status(403).json({
          success: false,
          errorCode: qrCheck.errorCode || 'INVALID_QR_TOKEN',
          error: qrCheck.error || 'Entrance QR verification failed.',
        });
      }
      effectiveMethod = 'staff_qr_scan';
    } else if (!isSelfToggle && verifiedMethod === 'staff_qr_scan') {
      effectiveMethod = 'staff_qr_scan';
    }

    const result = await membershipLifecycleEngine.toggleStaffDutyShift({
      staffUid: resolvedStaffUid,
      staffName: safeStaffName,
      staffRole: safeDutyRole,
      shiftType: typeof shiftType === 'string' && shiftType.trim() ? shiftType.trim() : 'Morning Shift (06:00 - 14:00)',
      notes: typeof notes === 'string' ? notes : undefined,
      verifiedMethod: effectiveMethod,
      terminalLocation:
        effectiveMethod === 'staff_qr_scan' ? 'Common Entrance QR' : 'SP Ring Road Staff Portal',
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      branchId: typeof branchId === 'string' ? branchId : undefined,
      nowMs: canManageOthers && typeof nowMs === 'number' ? nowMs : undefined,
      idToken: actorRes.actor.idToken,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Staff Duty Shift Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({
      success: false,
      error: mapped.error,
      errorCode: mapped.errorCode,
    });
  }
});

/**
 * 7. CENTRALIZED PAYMENT MANAGEMENT & AUDIT ENDPOINTS (PERSISTED IN FIRESTORE)
 */
app.get('/api/payments/ledger', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof req.query.actorUid === 'string' ? req.query.actorUid : undefined,
      actorRole: typeof req.query.actorRole === 'string' ? req.query.actorRole : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'viewPayments')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_FINANCIAL_ACCESS',
        error: 'Only Owner, Manager with payment view access, or authorized Receptionist can inspect the payment ledger.',
      });
    }
    const result = await fetchPaymentLedgerPersistent({ actor: actorRes.actor });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/payments/verify-online', async (req: Request, res: Response) => {
  try {
    const {
      orderId,
      decision,
      rejectedReason,
      referenceNumber,
      notes,
      actorUid,
      actorRole,
      actorName,
    } = req.body || {};

    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : undefined,
      actorRole: typeof actorRole === 'string' ? actorRole : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'verifyPayments')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_PAYMENT_VERIFY',
        error: 'Your role or Manager permission settings do not allow payment verification.',
      });
    }
    const safeOrderId = sanitizeShortText(orderId, 128);
    if (!safeOrderId) {
      return res.status(400).json({ success: false, error: 'Missing orderId for verification.' });
    }
    const normalizedDecision: 'verified' | 'rejected' | 'cancelled' =
      decision === 'rejected'
        ? 'rejected'
        : decision === 'cancelled'
        ? 'cancelled'
        : 'verified';
    const result = await verifyOrCancelOrderByStaffPersistent({
      actor: actorRes.actor,
      actorName: sanitizeShortText(actorName, 80) || actorRes.actor.role,
      orderId: safeOrderId,
      decision: normalizedDecision,
      rejectedReason: typeof rejectedReason === 'string' ? rejectedReason : undefined,
      referenceNumber: typeof referenceNumber === 'string' ? referenceNumber : undefined,
      notes: typeof notes === 'string' ? notes : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Verify Online Payment Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/payments/record-offline', async (req: Request, res: Response) => {
  try {
    const {
      uid,
      memberName,
      memberContact,
      planId,
      planName,
      durationLabel,
      priceDisplay,
      amountInr,
      paymentMethod,
      paymentDateIso,
      referenceNumber,
      notes,
      activateMembership,
      idempotencyKey,
      actorUid,
      actorRole,
      actorName,
      branchId,
    } = req.body || {};

    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : undefined,
      actorRole: typeof actorRole === 'string' ? actorRole : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (!hasActorStaffPermission(actorRes.actor, 'verifyPayments')) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_OFFLINE_PAYMENT',
        error: 'Only Owner, authorized Manager, or Receptionist can record offline payments.',
      });
    }
    if (!canActorAccessBranch(actorRes.actor, typeof branchId === 'string' ? branchId : undefined)) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }

    const result = await recordOfflinePaymentPersistent({
      actor: actorRes.actor,
      actorName: sanitizeShortText(actorName, 80) || actorRes.actor.role,
      uid: String(uid || ''),
      memberName: String(memberName || ''),
      memberContact: typeof memberContact === 'string' ? memberContact : undefined,
      planId: String(planId || 'custom_charge'),
      planName: String(planName || ''),
      durationLabel: String(durationLabel || ''),
      priceDisplay: String(priceDisplay || ''),
      amountInr: Number(amountInr),
      paymentMethod: String(paymentMethod || 'cash') as any,
      paymentDateIso: String(paymentDateIso || new Date().toISOString().slice(0, 10)),
      referenceNumber: typeof referenceNumber === 'string' ? referenceNumber : undefined,
      notes: typeof notes === 'string' ? notes : undefined,
      activateMembership: activateMembership !== false,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      branchId: typeof branchId === 'string' ? branchId : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Record Offline Payment Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

app.post('/api/payments/refund-or-adjust', async (req: Request, res: Response) => {
  try {
    const {
      orderId,
      parentPaymentId,
      adjustmentType,
      amountInr,
      reason,
      notes,
      idempotencyKey,
      actorUid,
      actorRole,
      actorName,
      branchId,
    } = req.body || {};

    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof actorUid === 'string' ? actorUid : undefined,
      actorRole: typeof actorRole === 'string' ? actorRole : undefined,
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    if (
      !isStaffRole(actorRes.actor.role, ['owner', 'manager']) ||
      !hasActorStaffPermission(actorRes.actor, 'verifyPayments')
    ) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_REFUND',
        error: 'Only the Club Owner or a Manager with payment verification permission can process refunds or payment adjustments.',
      });
    }
    if (!canActorAccessBranch(actorRes.actor, typeof branchId === 'string' ? branchId : undefined)) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }

    const result = await recordRefundOrAdjustmentPersistent({
      actor: actorRes.actor,
      actorName: sanitizeShortText(actorName, 80) || actorRes.actor.role,
      orderId: String(orderId || ''),
      parentPaymentId: typeof parentPaymentId === 'string' ? parentPaymentId : undefined,
      adjustmentType: String(adjustmentType || '') as any,
      amountInr: Number(amountInr),
      reason: String(reason || ''),
      notes: typeof notes === 'string' ? notes : undefined,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Refund/Adjustment Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 7B. EXISTING MEMBER ID GENERATION, SELF ACTIVATION & STAFF INVITATIONS
 */
function handleActivationError(res: Response, err: unknown) {
  if (err instanceof ActivationServiceError) {
    return res.status(err.statusCode).json({
      success: false,
      errorCode: err.errorCode,
      error: err.message,
      ...(err.duplicate ? { duplicate: err.duplicate } : {}),
    });
  }
  const mapped = fsErrorToHttp(err);
  return res.status(mapped.statusCode).json({
    success: false,
    errorCode: mapped.errorCode,
    error: mapped.error,
  });
}

function getClientIpKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

app.post('/api/members/physical/check-duplicate', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canCheck =
      actorRes.actor.role === 'owner' ||
      hasActorStaffPermission(actorRes.actor, 'preRegisterMembers') ||
      hasActorStaffPermission(actorRes.actor, 'editMembers');
    if (!canCheck || !actorRes.actor.idToken) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED',
        error: 'Only authorized staff can check member records for duplicates.',
      });
    }
    const body = req.body || {};
    const duplicate = await findDuplicatePhysicalMember({
      idToken: actorRes.actor.idToken,
      phone: typeof body.phone === 'string' ? body.phone : undefined,
      email: typeof body.email === 'string' ? body.email : undefined,
      memberId: typeof body.memberId === 'string' ? body.memberId : undefined,
      excludeMemberId: typeof body.excludeMemberId === 'string' ? body.excludeMemberId : undefined,
    });
    return res.json({ success: true, duplicate });
  } catch (err) {
    return handleActivationError(res, err);
  }
});

app.post('/api/members/physical', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canCreate =
      actorRes.actor.role === 'owner' ||
      hasActorStaffPermission(actorRes.actor, 'preRegisterMembers');
    if (!canCreate) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED',
        error: 'Only the Owner or an authorized Manager can pre-register new gym members.',
      });
    }
    const body = req.body || {};
    const result = await createPhysicalMemberWithAutoId({
      actor: actorRes.actor,
      actorName: sanitizeShortText(body.actorName, 80) || actorRes.actor.role,
      fullName: String(body.fullName || ''),
      phone: String(body.phone || ''),
      email: typeof body.email === 'string' ? body.email : undefined,
      dateOfBirth: typeof body.dateOfBirth === 'string' ? body.dateOfBirth : undefined,
      gender: typeof body.gender === 'string' ? body.gender : undefined,
      photoURL: typeof body.photoURL === 'string' ? body.photoURL : undefined,
      address: typeof body.address === 'string' ? body.address : undefined,
      emergencyContactName: typeof body.emergencyContactName === 'string' ? body.emergencyContactName : undefined,
      emergencyContactPhone: typeof body.emergencyContactPhone === 'string' ? body.emergencyContactPhone : undefined,
      preferredGoal: typeof body.preferredGoal === 'string' ? body.preferredGoal : undefined,
      planId: typeof body.planId === 'string' ? body.planId : undefined,
      planName: String(body.planName || ''),
      membershipType: typeof body.membershipType === 'string' ? body.membershipType : undefined,
      durationLabel: String(body.durationLabel || '1 Month'),
      startDateIso: String(body.startDateIso || ''),
      expiryDateIso: String(body.expiryDateIso || ''),
      status: String(body.status || 'active'),
      paymentStatus: typeof body.paymentStatus === 'string' ? body.paymentStatus : undefined,
      paymentReference: typeof body.paymentReference === 'string' ? body.paymentReference : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
    });
    return res.status(201).json({ success: true, member: result.member });
  } catch (err) {
    console.error('[Create Physical Member Error]', err);
    return handleActivationError(res, err);
  }
});

app.patch('/api/members/physical/:memberId', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canEdit =
      actorRes.actor.role === 'owner' ||
      hasActorStaffPermission(actorRes.actor, 'preRegisterMembers') ||
      hasActorStaffPermission(actorRes.actor, 'editMembers');
    if (!canEdit) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED',
        error: 'You do not have permission to edit pre-registered member profiles.',
      });
    }
    const body = req.body || {};
    const result = await updatePhysicalMemberProfile({
      actor: actorRes.actor,
      actorName: sanitizeShortText(body.actorName, 80) || actorRes.actor.role,
      memberId: String(req.params.memberId || ''),
      updates: body,
    });
    return res.json({ success: true, member: result.member });
  } catch (err) {
    console.error('[Update Physical Member Error]', err);
    return handleActivationError(res, err);
  }
});

app.get('/api/members/physical/:memberId/audit', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canView =
      actorRes.actor.role === 'owner' ||
      actorRes.actor.role === 'receptionist' ||
      (actorRes.actor.role === 'manager' && hasActorStaffPermission(actorRes.actor, 'viewMembers'));
    if (!canView) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED',
        error: 'You do not have permission to view member audit logs.',
      });
    }
    const logs = await listMemberAuditLogs(actorRes.actor, String(req.params.memberId || ''));
    return res.json({ success: true, logs });
  } catch (err) {
    return handleActivationError(res, err);
  }
});

app.post('/api/members/physical/import', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canImport =
      actorRes.actor.role === 'owner' ||
      hasActorStaffPermission(actorRes.actor, 'preRegisterMembers');
    if (!canImport) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED',
        error: 'Only the Owner or an authorized Manager can import pre-registered gym member records.',
      });
    }
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const result = await importPhysicalMembersWithAutoIds({
      actor: actorRes.actor,
      actorName: sanitizeShortText(req.body?.actorName, 80) || actorRes.actor.role,
      rows,
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('[Import Physical Members Error]', err);
    return handleActivationError(res, err);
  }
});

app.post('/api/members/activation/lookup', async (req: Request, res: Response) => {
  try {
    const { memberId, phone } = req.body || {};
    const result = await lookupMemberForActivation({
      memberId: String(memberId || ''),
      phone: String(phone || ''),
      ipKey: getClientIpKey(req),
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return handleActivationError(res, err);
  }
});

app.post('/api/members/activation/verify-invite', async (req: Request, res: Response) => {
  try {
    const { inviteToken } = req.body || {};
    const result = await verifyActivationInvite({
      inviteToken: String(inviteToken || ''),
      ipKey: getClientIpKey(req),
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return handleActivationError(res, err);
  }
});

app.post('/api/members/activation/complete', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const { memberId, inviteToken, fullNameFallback } = req.body || {};
    const result = await completeMemberActivation({
      actor: actorRes.actor,
      memberId: typeof memberId === 'string' ? memberId : undefined,
      inviteToken: typeof inviteToken === 'string' ? inviteToken : undefined,
      fullNameFallback: typeof fullNameFallback === 'string' ? fullNameFallback : undefined,
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('[Complete Member Activation Error]', err);
    return handleActivationError(res, err);
  }
});

app.get('/api/members/invitations', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canView =
      actorRes.actor.role === 'owner' ||
      actorRes.actor.role === 'receptionist' ||
      hasActorStaffPermission(actorRes.actor, 'inviteMembers') ||
      (actorRes.actor.role === 'manager' && hasActorStaffPermission(actorRes.actor, 'viewMembers'));
    if (!canView) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED',
        error: 'You do not have permission to view member invitations.',
      });
    }
    const result = await listMemberInvitations(actorRes.actor);
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('[List Member Invitations Error]', err);
    return handleActivationError(res, err);
  }
});

app.post('/api/members/invitations/create', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canInvite =
      actorRes.actor.role === 'owner' ||
      hasActorStaffPermission(actorRes.actor, 'inviteMembers');
    if (!canInvite) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED',
        error: 'Your role does not have permission to invite existing members.',
      });
    }
    const body = req.body || {};
    const originHeader =
      typeof req.headers.origin === 'string'
        ? req.headers.origin
        : typeof req.headers.host === 'string'
        ? `${req.protocol || 'https'}://${req.headers.host}`
        : undefined;
    const result = await createOrResendMemberInvitation({
      actor: actorRes.actor,
      actorName: sanitizeShortText(body.actorName, 80) || actorRes.actor.role,
      memberId: String(body.memberId || ''),
      origin: originHeader,
      expiryHours: body.expiryHours ? Number(body.expiryHours) : undefined,
    });
    return res.status(201).json({ success: true, ...result });
  } catch (err) {
    console.error('[Create Member Invitation Error]', err);
    return handleActivationError(res, err);
  }
});

app.post('/api/members/invitations/cancel', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canInvite =
      actorRes.actor.role === 'owner' ||
      hasActorStaffPermission(actorRes.actor, 'inviteMembers');
    if (!canInvite) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED',
        error: 'Your role does not have permission to cancel member invitations.',
      });
    }
    const body = req.body || {};
    const result = await cancelMemberInvitation({
      actor: actorRes.actor,
      actorName: sanitizeShortText(body.actorName, 80) || actorRes.actor.role,
      memberId: String(body.memberId || ''),
      inviteId: typeof body.inviteId === 'string' ? body.inviteId : undefined,
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('[Cancel Member Invitation Error]', err);
    return handleActivationError(res, err);
  }
});

app.post('/api/members/activation/sync-claim', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }
    const canApprove =
      actorRes.actor.role === 'owner' ||
      actorRes.actor.role === 'receptionist' ||
      hasActorStaffPermission(actorRes.actor, 'verifyPayments');
    if (!canApprove) {
      return res.status(403).json({ success: false, errorCode: 'UNAUTHORIZED', error: 'Denied.' });
    }
    const { memberId, phone, linkedUid } = req.body || {};
    await syncLookupIndexOnClaimApproval({
      actor: actorRes.actor,
      memberId: String(memberId || ''),
      phone: String(phone || ''),
      linkedUid: String(linkedUid || ''),
    });
    return res.json({ success: true });
  } catch (err) {
    return handleActivationError(res, err);
  }
});

/**
 * 8. VITE MIDDLEWARE & STATIC ASSET SERVING
 */
// Never serve secret files or backend/server files over HTTP
app.use((req: Request, res: Response, next) => {
  const reqPath = (req.path || '').toLowerCase();
  if (
    reqPath === '/secrets' ||
    reqPath.startsWith('/secrets/') ||
    reqPath.startsWith('/.env') ||
    reqPath.startsWith('/.git') ||
    reqPath === '/server.ts' ||
    reqPath.startsWith('/server/') ||
    reqPath === '/firestore.rules' ||
    reqPath === '/storage.rules' ||
    reqPath === '/security_spec.md' ||
    reqPath === '/firestore.rules.test.ts' ||
    reqPath === '/bun.lock'
  ) {
    return res.status(404).end();
  }
  return next();
});

async function setupServer() {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    } else {
      app.get('*', (_req, res) => {
        res.status(200).send('Gym Revolution Server Active');
      });
    }
  }
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[GYM REVOLUTION Server] Running on http://0.0.0.0:${PORT}`);
  console.log('[Direct UPI Payments] Bank-to-bank UPI checkout & staff UTR verification active');
});

void setupServer();

