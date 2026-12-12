/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  FirestoreCommitWrite,
  FirestoreDocResult,
  FirestoreRestError,
  SERVER_TIMESTAMP,
  assertValidDocId,
  buildSetWrite,
  buildUpdateWrite,
  fsCommit,
  fsGetDoc,
  fsRunQuery,
  isValidFirestoreDocId,
} from './firestoreRest.ts';
import {
  DEFAULT_GYM_TIMEZONE,
  MEMBERSHIP_PLAN_CATALOG,
  MembershipLifecycleStatus,
  PlanCatalogEntry,
  computeRenewalWindowFromMembershipDoc,
} from './membershipUtils.ts';
import { VerifiedActorContext, canActorAccessBranch, isStaffRole } from './requestAuth.ts';

export type BackendPaymentMethod =
  | 'upi'
  | 'card_gateway'
  | 'front_desk'
  | 'cash'
  | 'card'
  | 'bank_transfer';

export interface BackendOrderRecord {
  orderId: string;
  razorpayOrderId: string;
  uid: string;
  memberName: string;
  memberContact: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  amountPaise: number;
  currency: string;
  paymentMethod: BackendPaymentMethod;
  autoPayConsent?: boolean;
  status: 'pending_verification' | 'verified' | 'failed' | 'refunded' | 'cancelled';
  razorpayPaymentId?: string;
  paymentDateIso?: string;
  referenceNumber?: string;
  receiptNumber?: string;
  recordedByUid?: string;
  recordedByName?: string;
  recordedByRole?: string;
  source?: 'online_checkout' | 'staff_offline' | 'webhook';
  failureReason?: string;
  refundedAmountInr?: number;
  refundedAtIso?: string;
  refundReason?: string;
  notes?: string;
  branchId?: string;
  startDateIso?: string;
  expiryDateIso?: string;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
}

export interface BackendPaymentRecord {
  paymentId: string;
  orderId: string;
  razorpayOrderId: string;
  uid: string;
  memberName: string;
  planId: string;
  planName?: string;
  amountInr: number;
  currency: string;
  status: 'captured' | 'pending' | 'failed' | 'refunded' | 'partially_refunded' | 'adjustment';
  method: string;
  paymentDateIso?: string;
  referenceNumber?: string;
  receiptNumber?: string;
  recordedByUid?: string;
  recordedByName?: string;
  recordedByRole?: string;
  source?: 'online_checkout' | 'staff_offline' | 'webhook' | 'refund_adjustment';
  parentPaymentId?: string;
  adjustmentType?: 'refund' | 'partial_refund' | 'correction_credit' | 'correction_debit';
  reason?: string;
  notes?: string;
  branchId?: string;
  signatureVerified: boolean;
  errorCode?: string;
  errorDescription?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendPaymentAuditRecord {
  auditId: string;
  action:
    | 'offline_payment_recorded'
    | 'online_payment_verified'
    | 'pending_order_verified'
    | 'order_cancelled'
    | 'payment_failed'
    | 'refund_recorded'
    | 'adjustment_recorded';
  orderId: string;
  paymentId?: string;
  uid: string;
  memberName: string;
  amountInr: number;
  paymentMethod?: BackendPaymentMethod;
  referenceNumber?: string;
  paymentDateIso?: string;
  performedByUid: string;
  performedByName: string;
  performedByRole: string;
  reason?: string;
  notes?: string;
  createdAtIso: string;
}

const ALLOWED_PAYMENT_METHODS: BackendPaymentMethod[] = [
  'upi',
  'card_gateway',
  'front_desk',
  'cash',
  'card',
  'bank_transfer',
];

export function sanitizeShortText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function normalizePaymentReferenceKey(referenceNumber: string): string {
  return referenceNumber
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 120);
}

export function makeReceiptNumber(seedId: string): string {
  const clean = seedId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `REC-${clean.slice(-8).padStart(6, '0')}`;
}

export function deterministicShortHash(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 14);
}

function normalizeValidPaymentMethod(raw: unknown, fallback: BackendPaymentMethod = 'upi'): BackendPaymentMethod {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (ALLOWED_PAYMENT_METHODS.includes(val as BackendPaymentMethod)) {
    return val as BackendPaymentMethod;
  }
  if (val === 'netbanking' || val === 'wallet' || val === 'online') return 'card_gateway';
  return fallback;
}

function stripUndefinedFields(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function asIsoString(val: unknown, fallbackIso: string): string {
  if (typeof val === 'string' && val.trim()) return val;
  return fallbackIso;
}

export function mapOrderDocToRecord(doc: FirestoreDocResult<Record<string, any>>): BackendOrderRecord {
  const d = doc.data || {};
  const amountInr = Number(d.amountInr || 0);
  const fallbackIso = doc.createTime || new Date().toISOString();
  const createdAt = asIsoString(d.createdAtIso, asIsoString(d.createdAt, fallbackIso));
  const updatedAt = asIsoString(d.updatedAt, doc.updateTime || createdAt);

  return {
    orderId: String(d.orderId || doc.id),
    razorpayOrderId: String(d.razorpayOrderId || ''),
    uid: String(d.uid || ''),
    memberName: String(d.memberName || 'Member'),
    memberContact: String(d.memberContact || ''),
    planId: String(d.planId || ''),
    planName: String(d.planName || ''),
    durationLabel: String(d.durationLabel || ''),
    priceDisplay: String(d.priceDisplay || `₹${amountInr.toLocaleString('en-IN')}`),
    amountInr,
    amountPaise: Math.round(amountInr * 100),
    currency: 'INR',
    paymentMethod: normalizeValidPaymentMethod(d.paymentMethod, 'upi'),
    autoPayConsent: Boolean(d.autoPayConsent),
    status: (d.status || 'pending_verification') as BackendOrderRecord['status'],
    razorpayPaymentId: d.razorpayPaymentId ? String(d.razorpayPaymentId) : undefined,
    paymentDateIso: d.paymentDateIso ? String(d.paymentDateIso) : undefined,
    referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
    receiptNumber: d.receiptNumber ? String(d.receiptNumber) : undefined,
    recordedByUid: d.recordedByUid ? String(d.recordedByUid) : undefined,
    recordedByName: d.recordedByName ? String(d.recordedByName) : undefined,
    recordedByRole: d.recordedByRole ? String(d.recordedByRole) : undefined,
    source: d.source as BackendOrderRecord['source'],
    failureReason: d.failureReason ? String(d.failureReason) : undefined,
    refundedAmountInr: typeof d.refundedAmountInr === 'number' ? d.refundedAmountInr : undefined,
    refundedAtIso: d.refundedAtIso ? String(d.refundedAtIso) : undefined,
    refundReason: d.refundReason ? String(d.refundReason) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    branchId: d.branchId ? String(d.branchId) : undefined,
    createdAt,
    updatedAt,
  };
}

export function mapPaymentDocToRecord(doc: FirestoreDocResult<Record<string, any>>): BackendPaymentRecord {
  const d = doc.data || {};
  const fallbackIso = doc.createTime || new Date().toISOString();
  const createdAt = asIsoString(d.createdAtIso, asIsoString(d.createdAt, fallbackIso));

  return {
    paymentId: String(d.paymentId || doc.id),
    orderId: String(d.orderId || ''),
    razorpayOrderId: String(d.razorpayOrderId || ''),
    uid: String(d.uid || ''),
    memberName: String(d.memberName || 'Member'),
    planId: String(d.planId || ''),
    planName: d.planName ? String(d.planName) : undefined,
    amountInr: Number(d.amountInr || 0),
    currency: 'INR',
    status: (d.status || 'captured') as BackendPaymentRecord['status'],
    method: String(d.method || 'upi'),
    paymentDateIso: d.paymentDateIso ? String(d.paymentDateIso) : undefined,
    referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
    receiptNumber: d.receiptNumber ? String(d.receiptNumber) : undefined,
    recordedByUid: d.recordedByUid ? String(d.recordedByUid) : undefined,
    recordedByName: d.recordedByName ? String(d.recordedByName) : undefined,
    recordedByRole: d.recordedByRole ? String(d.recordedByRole) : undefined,
    source: d.source as BackendPaymentRecord['source'],
    parentPaymentId: d.parentPaymentId ? String(d.parentPaymentId) : undefined,
    adjustmentType: d.adjustmentType as BackendPaymentRecord['adjustmentType'],
    reason: d.reason ? String(d.reason) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    branchId: d.branchId ? String(d.branchId) : undefined,
    signatureVerified: Boolean(d.signatureVerified),
    createdAt,
    updatedAt: createdAt,
  };
}

export function mapPaymentAuditDocToRecord(
  doc: FirestoreDocResult<Record<string, any>>
): BackendPaymentAuditRecord {
  const d = doc.data || {};
  const createdAtIso = asIsoString(d.createdAtIso, doc.createTime || new Date().toISOString());
  return {
    auditId: String(d.auditId || doc.id),
    action: d.action as BackendPaymentAuditRecord['action'],
    orderId: String(d.orderId || ''),
    paymentId: d.paymentId ? String(d.paymentId) : undefined,
    uid: String(d.uid || ''),
    memberName: String(d.memberName || 'Member'),
    amountInr: Number(d.amountInr || 0),
    paymentMethod: d.paymentMethod ? normalizeValidPaymentMethod(d.paymentMethod) : undefined,
    referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
    paymentDateIso: d.paymentDateIso ? String(d.paymentDateIso) : undefined,
    performedByUid: String(d.performedByUid || ''),
    performedByName: String(d.performedByName || ''),
    performedByRole: String(d.performedByRole || ''),
    reason: d.reason ? String(d.reason) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    createdAtIso,
  };
}

export async function getCanonicalPlan(planId: string, idToken?: string): Promise<PlanCatalogEntry | null> {
  if (isValidFirestoreDocId(planId)) {
    try {
      const doc = await fsGetDoc<Record<string, any>>('membershipPlans', planId, idToken);
      if (doc && doc.data && doc.data.active !== false) {
        const amountInr = Number(doc.data.amountInr);
        if (Number.isFinite(amountInr) && amountInr >= 0) {
          return {
            planId: String(doc.data.planId || doc.id),
            tierName: String(doc.data.tierName || MEMBERSHIP_PLAN_CATALOG[planId]?.tierName || 'Membership'),
            durationLabel: String(
              doc.data.durationLabel || MEMBERSHIP_PLAN_CATALOG[planId]?.durationLabel || 'Standard Term'
            ),
            priceDisplay: String(
              doc.data.priceDisplay || `₹${amountInr.toLocaleString('en-IN')}`
            ),
            amountInr,
            durationDays:
              typeof doc.data.durationDays === 'number' && doc.data.durationDays > 0
                ? doc.data.durationDays
                : MEMBERSHIP_PLAN_CATALOG[planId]?.durationDays || 365,
          };
        }
      }
    } catch {
      // Fallback to static catalog if public plan fetch fails
    }
  }
  return MEMBERSHIP_PLAN_CATALOG[planId] || null;
}

async function resolveDefaultTimezone(idToken?: string): Promise<string> {
  try {
    const cfg = await fsGetDoc<{ timezone?: string }>('gymSettings', 'membershipConfig', idToken);
    if (cfg?.data?.timezone) return cfg.data.timezone;
  } catch {
    // Members cannot read membershipConfig; default to Asia/Kolkata
  }
  return DEFAULT_GYM_TIMEZONE;
}

async function buildMembershipActivationWrites(params: {
  uid: string;
  memberName: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  durationDays?: number;
  orderId: string;
  paymentId: string;
  autoPayConsent: boolean;
  actor: VerifiedActorContext;
  actorName: string;
  branchId?: string;
  nowIso: string;
  existingMemDoc: FirestoreDocResult<Record<string, any>> | null;
}): Promise<{
  writes: FirestoreCommitWrite[];
  startDateIso: string;
  expiryDateIso: string;
  expiryAtMs: number;
  timezone: string;
  preservedRemainingDays: boolean;
}> {
  const {
    uid,
    memberName,
    planId,
    planName,
    durationLabel,
    priceDisplay,
    durationDays,
    orderId,
    paymentId,
    autoPayConsent,
    actor,
    actorName,
    branchId,
    nowIso,
    existingMemDoc,
  } = params;

  if (existingMemDoc?.data?.status === 'suspended') {
    throw new FirestoreRestError(
      403,
      'PERMISSION_DENIED',
      `${memberName}'s membership is suspended. Reinstate it before activating renewal.`
    );
  }

  const defaultTz = await resolveDefaultTimezone(actor.idToken);
  const window = computeRenewalWindowFromMembershipDoc({
    existingDoc: existingMemDoc?.data || null,
    planId,
    durationLabel,
    explicitDurationDays: durationDays,
    timezone: defaultTz,
  });

  const writes: FirestoreCommitWrite[] = [];
  const memFields: Record<string, unknown> = {
    uid,
    planId: sanitizeShortText(planId, 64),
    planName: sanitizeShortText(planName, 120),
    durationLabel: sanitizeShortText(durationLabel, 64),
    priceDisplay: sanitizeShortText(priceDisplay, 64),
    status: 'active',
    autoPayConsent: Boolean(autoPayConsent),
    startDateIso: window.startDateIso,
    expiryDateIso: window.expiryDateIso,
    expiryAtMs: window.expiryAtMs,
    timezone: window.timezone,
    lastVerifiedOrderId: orderId,
    updatedAt: SERVER_TIMESTAMP,
  };

  if (existingMemDoc) {
    writes.push(
      buildUpdateWrite(
        'memberships',
        uid,
        memFields,
        existingMemDoc.updateTime ? { updateTime: existingMemDoc.updateTime } : undefined,
        ['expiredAtIso', 'expiredAtMs', 'suspendedAtIso', 'cancelledAtIso', 'suspensionReason']
      )
    );
  } else {
    writes.push(
      buildSetWrite(
        'memberships',
        uid,
        stripUndefinedFields({
          ...memFields,
          branchId: branchId ? sanitizeShortText(branchId, 128) : undefined,
          createdAt: SERVER_TIMESTAMP,
        }),
        { exists: false }
      )
    );
  }

  const histId = `mhist_pay_${deterministicShortHash(orderId)}`;
  let histExists = false;
  try {
    const existingHist = await fsGetDoc('membershipHistory', histId, actor.idToken);
    histExists = Boolean(existingHist);
  } catch {
    histExists = false;
  }
  if (!histExists) {
    const prevStatus = existingMemDoc?.data?.status as MembershipLifecycleStatus | undefined;
    const isRenewal = Boolean(
      existingMemDoc && (prevStatus === 'active' || prevStatus === 'expiring_soon' || prevStatus === 'expired')
    );
    writes.push(
      buildSetWrite(
        'membershipHistory',
        histId,
        stripUndefinedFields({
          historyId: histId,
          uid,
          memberName: sanitizeShortText(memberName, 80) || 'Member',
          event: isRenewal ? 'renewed' : 'activated',
          planId: sanitizeShortText(planId, 64),
          planName: sanitizeShortText(planName, 120),
          previousStatus: prevStatus,
          nextStatus: 'active',
          previousExpiryIso: existingMemDoc?.data?.expiryDateIso
            ? String(existingMemDoc.data.expiryDateIso)
            : undefined,
          nextExpiryIso: window.expiryDateIso,
          orderId,
          paymentId,
          performedByUid: actor.uid,
          performedByName: sanitizeShortText(actorName, 80) || actor.role,
          performedByRole: actor.role,
          reason: window.preservedRemainingDays
            ? 'Verified renewal extended from active expiry date'
            : 'Verified payment activated membership',
          timestampMs: Date.now(),
          timestampIso: nowIso,
          createdAt: SERVER_TIMESTAMP,
        }),
        { exists: false }
      )
    );
  }

  return {
    writes,
    startDateIso: window.startDateIso,
    expiryDateIso: window.expiryDateIso,
    expiryAtMs: window.expiryAtMs,
    timezone: window.timezone,
    preservedRemainingDays: window.preservedRemainingDays,
  };
}

export async function createOrderPersistent(params: {
  actor: VerifiedActorContext;
  uid: string;
  planId: string;
  memberName: string;
  memberContact: string;
  paymentMethod: string;
  autoPayConsent?: boolean;
  branchId?: string;
  isLiveMerchant: boolean;
  rzpKeyId: string;
  rzpKeySecret: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor, uid, planId, memberName, memberContact, paymentMethod, autoPayConsent, branchId, isLiveMerchant, rzpKeyId, rzpKeySecret } = params;

  if (!actor.idToken) {
    return {
      statusCode: 401,
      body: { error: 'Authenticated Firebase session is required to create payment orders.' },
    };
  }
  const targetUid = assertValidDocId(uid, 'user id');
  const isStaff = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);
  if (actor.uid !== targetUid && !isStaff) {
    return { statusCode: 403, body: { error: 'Cannot create orders for another member.' } };
  }

  const plan = await getCanonicalPlan(planId, actor.idToken);
  if (!plan) {
    return { statusCode: 400, body: { error: `Invalid or unrecognized planId: ${planId}` } };
  }

  const existingMemDoc = await fsGetDoc<Record<string, any>>('memberships', targetUid, actor.idToken);
  if (existingMemDoc?.data?.status === 'suspended') {
    return {
      statusCode: 403,
      body: {
        error:
          'Account membership is currently suspended. Contact club management to reinstate before purchasing a new plan.',
      },
    };
  }

  const amountInr = plan.amountInr;
  const amountPaise = Math.round(amountInr * 100);
  const nowIso = new Date().toISOString();
  const orderId = `ord_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  let razorpayOrderId = `order_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  if (isLiveMerchant) {
    try {
      const authHeader = 'Basic ' + Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: authHeader },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: orderId,
          notes: { orderId, uid: targetUid, planId: plan.planId, memberName: sanitizeShortText(memberName, 80) },
        }),
      });
      if (rzpResponse.ok) {
        const rzpData = (await rzpResponse.json()) as { id: string };
        if (rzpData?.id) razorpayOrderId = rzpData.id;
      } else {
        console.error('[Razorpay Order Creation API Failed]', await rzpResponse.text());
      }
    } catch (apiErr) {
      console.error('[Razorpay Order Creation Exception]', apiErr);
    }
  }

  const safeMethod: BackendPaymentMethod =
    paymentMethod === 'front_desk'
      ? 'front_desk'
      : paymentMethod === 'card_gateway'
      ? 'card_gateway'
      : 'upi';
  const safeName = sanitizeShortText(memberName, 80) || 'Valued Member';
  const safeContact = sanitizeShortText(memberContact, 160);

  const orderDocPayload = stripUndefinedFields({
    orderId,
    uid: targetUid,
    memberName: safeName,
    memberContact: safeContact,
    planId: sanitizeShortText(plan.planId, 64),
    planName: sanitizeShortText(plan.tierName, 120),
    durationLabel: sanitizeShortText(plan.durationLabel, 64),
    priceDisplay: sanitizeShortText(plan.priceDisplay, 64),
    amountInr,
    paymentMethod: safeMethod,
    autoPayConsent: Boolean(autoPayConsent),
    status: 'pending_verification',
    razorpayOrderId: safeMethod === 'front_desk' ? undefined : razorpayOrderId,
    source: safeMethod === 'front_desk' ? 'staff_offline' : 'online_checkout',
    createdAtIso: nowIso,
    branchId: branchId ? sanitizeShortText(branchId, 128) : undefined,
    createdAt: SERVER_TIMESTAMP,
    updatedAt: SERVER_TIMESTAMP,
  });

  const writes: FirestoreCommitWrite[] = [
    buildSetWrite('membershipOrders', orderId, orderDocPayload, { exists: false }),
  ];

  // Mark membership pending_verification only if no active/expiring_soon pass currently exists
  const memStatus = existingMemDoc?.data?.status as MembershipLifecycleStatus | undefined;
  const memExpiryMs = Number(existingMemDoc?.data?.expiryAtMs || 0);
  const hasUnexpired =
    (memStatus === 'active' || memStatus === 'expiring_soon') &&
    (memExpiryMs <= 0 || memExpiryMs > Date.now());

  if (!existingMemDoc) {
    writes.push(
      buildSetWrite(
        'memberships',
        targetUid,
        stripUndefinedFields({
          uid: targetUid,
          planId: sanitizeShortText(plan.planId, 64),
          planName: sanitizeShortText(plan.tierName, 120),
          durationLabel: sanitizeShortText(plan.durationLabel, 64),
          priceDisplay: sanitizeShortText(plan.priceDisplay, 64),
          status: 'pending_verification',
          autoPayConsent: Boolean(autoPayConsent),
          timezone: DEFAULT_GYM_TIMEZONE,
          branchId: branchId ? sanitizeShortText(branchId, 128) : undefined,
          createdAt: SERVER_TIMESTAMP,
          updatedAt: SERVER_TIMESTAMP,
        }),
        { exists: false }
      )
    );
  } else if (!hasUnexpired && memStatus !== 'suspended' && memStatus !== 'cancelled') {
    writes.push(
      buildUpdateWrite(
        'memberships',
        targetUid,
        {
          planId: sanitizeShortText(plan.planId, 64),
          planName: sanitizeShortText(plan.tierName, 120),
          durationLabel: sanitizeShortText(plan.durationLabel, 64),
          priceDisplay: sanitizeShortText(plan.priceDisplay, 64),
          status: 'pending_verification',
          autoPayConsent: Boolean(autoPayConsent),
          updatedAt: SERVER_TIMESTAMP,
        },
        existingMemDoc.updateTime ? { updateTime: existingMemDoc.updateTime } : undefined
      )
    );
  }

  await fsCommit(writes, actor.idToken);

  const orderRecord: BackendOrderRecord = {
    orderId,
    razorpayOrderId: safeMethod === 'front_desk' ? '' : razorpayOrderId,
    uid: targetUid,
    memberName: safeName,
    memberContact: safeContact,
    planId: plan.planId,
    planName: plan.tierName,
    durationLabel: plan.durationLabel,
    priceDisplay: plan.priceDisplay,
    amountInr,
    amountPaise,
    currency: 'INR',
    paymentMethod: safeMethod,
    autoPayConsent: Boolean(autoPayConsent),
    status: 'pending_verification',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    statusCode: 200,
    body: {
      success: true,
      persistedInFirestore: true,
      orderId,
      razorpayOrderId: orderRecord.razorpayOrderId,
      amount: amountPaise,
      amountInr,
      currency: 'INR',
      keyId: rzpKeyId || 'rzp_test_sandbox',
      isLiveMerchant,
      planName: plan.tierName,
      durationLabel: plan.durationLabel,
      order: orderRecord,
    },
  };
}

export async function verifyGatewayPaymentPersistent(params: {
  actor: VerifiedActorContext;
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  uid?: string;
  isLiveMerchant: boolean;
  rzpKeyId: string;
  rzpKeySecret: string;
  fallbackTestSecret: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const {
    actor,
    orderId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    uid,
    isLiveMerchant,
    rzpKeyId,
    rzpKeySecret,
    fallbackTestSecret,
  } = params;

  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }

  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const safePayId = assertValidDocId(razorpayPaymentId, 'razorpayPaymentId');

  const orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  if (!orderDoc) {
    return { statusCode: 404, body: { success: false, error: 'Order not found in persistent ledger.' } };
  }
  const order = mapOrderDocToRecord(orderDoc);
  const isStaff = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);

  if (!isStaff && order.uid !== actor.uid) {
    return { statusCode: 403, body: { success: false, error: 'Order does not belong to the authenticated member.' } };
  }
  if (uid && order.uid !== uid && !isStaff) {
    return { statusCode: 403, body: { success: false, error: 'Order does not belong to the requested user.' } };
  }
  if (order.razorpayOrderId && order.razorpayOrderId !== razorpayOrderId) {
    return { statusCode: 400, body: { success: false, error: 'Razorpay order_id mismatch against order record.' } };
  }

  if (order.status === 'verified') {
    const memDoc = await fsGetDoc<Record<string, any>>('memberships', order.uid, actor.idToken).catch(() => null);
    return {
      statusCode: 200,
      body: {
        success: true,
        alreadyVerified: true,
        persistedInFirestore: true,
        status: 'verified',
        orderId: safeOrderId,
        paymentId: order.razorpayPaymentId || safePayId,
        planId: order.planId,
        planName: order.planName,
        amountInr: order.amountInr,
        startDateIso: memDoc?.data?.startDateIso,
        expiryDateIso: memDoc?.data?.expiryDateIso,
        message: 'Payment has already been verified and membership activated.',
      },
    };
  }

  if (order.status === 'cancelled' || order.status === 'failed' || order.status === 'refunded') {
    return {
      statusCode: 409,
      body: { success: false, error: `Cannot verify an order in "${order.status}" status.` },
    };
  }

  const activeSecret = rzpKeySecret || fallbackTestSecret;
  const expectedSignature = crypto
    .createHmac('sha256', activeSecret)
    .update(`${razorpayOrderId}|${safePayId}`)
    .digest('hex');

  const signatureValid =
    typeof razorpaySignature === 'string' &&
    razorpaySignature.length === expectedSignature.length &&
    crypto.timingSafeEqual(Buffer.from(razorpaySignature), Buffer.from(expectedSignature));

  if (!signatureValid) {
    return {
      statusCode: 400,
      body: { success: false, error: 'Invalid payment signature. Transaction rejected.' },
    };
  }

  if (isLiveMerchant) {
    try {
      const authHeader = 'Basic ' + Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpPayRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(safePayId)}`, {
        headers: { Authorization: authHeader },
      });
      if (!rzpPayRes.ok) {
        return { statusCode: 400, body: { success: false, error: 'Unable to verify payment with Razorpay API.' } };
      }
      const payData = (await rzpPayRes.json()) as {
        amount?: number;
        currency?: string;
        status?: string;
        order_id?: string;
      };
      if (payData.order_id && payData.order_id !== razorpayOrderId) {
        return { statusCode: 400, body: { success: false, error: 'Gateway order_id mismatch.' } };
      }
      if (Number(payData.amount) !== order.amountPaise) {
        return { statusCode: 400, body: { success: false, error: 'Payment amount does not match order total.' } };
      }
      if (String(payData.currency).toUpperCase() !== order.currency) {
        return { statusCode: 400, body: { success: false, error: 'Payment currency mismatch.' } };
      }
      if (payData.status !== 'captured' && payData.status !== 'authorized') {
        return { statusCode: 400, body: { success: false, error: `Unexpected gateway payment status: ${payData.status}` } };
      }
    } catch {
      return { statusCode: 502, body: { success: false, error: 'Gateway verification lookup failed.' } };
    }
  }

  const nowIso = new Date().toISOString();

  // Starter Tier security policy: non-staff members cannot finalize `verified` / `payments` / `memberships` directly.
  // Store gateway HMAC verification proof on the pending order so staff can confirm in one click.
  if (!isStaff) {
    await fsCommit(
      [
        buildUpdateWrite(
          'membershipOrders',
          safeOrderId,
          {
            razorpayPaymentId: safePayId,
            notes: sanitizeShortText(
              `Gateway HMAC verified (${safePayId}); awaiting staff confirmation`,
              240
            ),
            updatedAt: SERVER_TIMESTAMP,
          },
          orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
        ),
      ],
      actor.idToken
    );

    return {
      statusCode: 200,
      body: {
        success: true,
        status: 'pending_verification',
        awaitingStaffVerification: true,
        persistedInFirestore: true,
        orderId: safeOrderId,
        paymentId: safePayId,
        planId: order.planId,
        planName: order.planName,
        amountInr: order.amountInr,
        message:
          'Gateway signature verified and recorded. Awaiting staff confirmation to activate membership (Starter Tier policy prevents self-activation).',
      },
    };
  }

  // Authorized staff finalization: atomically update order, payment, audit log, and membership
  const [existingMemDoc, existingPayDoc, plan] = await Promise.all([
    fsGetDoc<Record<string, any>>('memberships', order.uid, actor.idToken),
    fsGetDoc<Record<string, any>>('payments', safePayId, actor.idToken),
    getCanonicalPlan(order.planId, actor.idToken),
  ]);

  const receiptNumber = order.receiptNumber || makeReceiptNumber(safePayId);
  const activation = await buildMembershipActivationWrites({
    uid: order.uid,
    memberName: order.memberName,
    planId: order.planId,
    planName: order.planName,
    durationLabel: order.durationLabel,
    priceDisplay: order.priceDisplay,
    durationDays: plan?.durationDays,
    orderId: safeOrderId,
    paymentId: safePayId,
    autoPayConsent: Boolean(order.autoPayConsent),
    actor,
    actorName: actor.email || actor.role,
    branchId: order.branchId,
    nowIso,
    existingMemDoc,
  });

  const auditId = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const writes: FirestoreCommitWrite[] = [
    buildUpdateWrite(
      'membershipOrders',
      safeOrderId,
      {
        status: 'verified',
        razorpayPaymentId: safePayId,
        receiptNumber,
        updatedAt: SERVER_TIMESTAMP,
      },
      orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
    ),
    ...activation.writes,
    buildSetWrite(
      'paymentAuditLogs',
      auditId,
      {
        auditId,
        action: 'online_payment_verified',
        orderId: safeOrderId,
        paymentId: safePayId,
        uid: order.uid,
        memberName: sanitizeShortText(order.memberName, 80) || 'Member',
        amountInr: order.amountInr,
        paymentMethod: order.paymentMethod,
        referenceNumber: safePayId,
        paymentDateIso: nowIso.slice(0, 10),
        performedByUid: actor.uid,
        performedByName: sanitizeShortText(actor.email || actor.role, 80),
        performedByRole: actor.role,
        reason: 'HMAC payment signature verified and confirmed',
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      },
      { exists: false }
    ),
  ];

  if (!existingPayDoc) {
    writes.push(
      buildSetWrite(
        'payments',
        safePayId,
        stripUndefinedFields({
          paymentId: safePayId,
          orderId: safeOrderId,
          uid: order.uid,
          memberName: sanitizeShortText(order.memberName, 80) || 'Member',
          planId: order.planId,
          planName: order.planName,
          amountInr: order.amountInr,
          status: 'captured',
          method: order.paymentMethod,
          paymentDateIso: nowIso.slice(0, 10),
          referenceNumber: safePayId,
          razorpayOrderId: razorpayOrderId || order.razorpayOrderId || undefined,
          razorpayPaymentId: safePayId,
          receiptNumber,
          recordedByUid: actor.uid,
          recordedByName: sanitizeShortText(actor.email || actor.role, 80),
          recordedByRole: actor.role,
          source: 'online_checkout',
          signatureVerified: true,
          createdAtIso: nowIso,
          branchId: order.branchId,
          createdAt: SERVER_TIMESTAMP,
        }),
        { exists: false }
      )
    );
  }

  await fsCommit(writes, actor.idToken);

  return {
    statusCode: 200,
    body: {
      success: true,
      persistedInFirestore: true,
      status: 'verified',
      orderId: safeOrderId,
      paymentId: safePayId,
      planId: order.planId,
      planName: order.planName,
      amountInr: order.amountInr,
      startDateIso: activation.startDateIso,
      expiryDateIso: activation.expiryDateIso,
      expiryAtMs: activation.expiryAtMs,
      timezone: activation.timezone,
      preservedRemainingDays: activation.preservedRemainingDays,
      membershipStatus: 'active',
      receiptUrl: `/receipts/${safeOrderId}`,
    },
  };
}

export async function completeSandboxPaymentPersistent(params: {
  actor: VerifiedActorContext;
  orderId: string;
  uid: string;
  planId?: string;
  memberName?: string;
  memberContact?: string;
  paymentMethod?: string;
  fallbackTestSecret: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor, orderId, uid, planId, memberName, memberContact, paymentMethod, fallbackTestSecret } = params;
  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }
  const safeOrderId = assertValidDocId(orderId, 'orderId');
  let orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);

  if (!orderDoc) {
    const plan = await getCanonicalPlan(planId || 'plan-monthly', actor.idToken);
    if (!plan) {
      return { statusCode: 400, body: { success: false, error: 'Invalid planId for sandbox checkout.' } };
    }
    const targetUid = assertValidDocId(uid, 'uid');
    const rzpOrderId = `order_sbx_${Date.now().toString(36)}`;
    const nowIso = new Date().toISOString();
    await fsCommit(
      [
        buildSetWrite(
          'membershipOrders',
          safeOrderId,
          stripUndefinedFields({
            orderId: safeOrderId,
            uid: targetUid,
            memberName: sanitizeShortText(memberName, 80) || 'Member',
            memberContact: sanitizeShortText(memberContact, 160),
            planId: plan.planId,
            planName: plan.tierName,
            durationLabel: plan.durationLabel,
            priceDisplay: plan.priceDisplay,
            amountInr: plan.amountInr,
            paymentMethod: paymentMethod === 'front_desk' ? 'front_desk' : paymentMethod === 'card_gateway' ? 'card_gateway' : 'upi',
            autoPayConsent: false,
            status: 'pending_verification',
            razorpayOrderId: rzpOrderId,
            source: 'online_checkout',
            createdAtIso: nowIso,
            createdAt: SERVER_TIMESTAMP,
            updatedAt: SERVER_TIMESTAMP,
          }),
          { exists: false }
        ),
      ],
      actor.idToken
    );
    orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  }

  const mappedOrder = orderDoc ? mapOrderDocToRecord(orderDoc) : null;
  if (!mappedOrder) {
    return { statusCode: 404, body: { success: false, error: 'Order record unavailable.' } };
  }

  const effectiveRzpOrderId =
    mappedOrder.razorpayOrderId || `order_sbx_${deterministicShortHash(safeOrderId)}`;
  const razorpayPaymentId = `pay_sbx_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const signature = crypto
    .createHmac('sha256', fallbackTestSecret)
    .update(`${effectiveRzpOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  return verifyGatewayPaymentPersistent({
    actor,
    orderId: safeOrderId,
    razorpayOrderId: effectiveRzpOrderId,
    razorpayPaymentId,
    razorpaySignature: signature,
    uid,
    isLiveMerchant: false,
    rzpKeyId: '',
    rzpKeySecret: '',
    fallbackTestSecret,
  });
}

export async function getOrderStatusPersistent(params: {
  actor: VerifiedActorContext;
  orderId: string;
  isLiveMerchant: boolean;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor, orderId, isLiveMerchant } = params;
  if (!actor.idToken) {
    return { statusCode: 401, body: { exists: false, isVerified: false, error: 'Firebase session token required.' } };
  }
  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  if (!orderDoc) {
    return {
      statusCode: 404,
      body: { exists: false, isLiveMerchant, message: 'Order not found in persistent ledger.' },
    };
  }
  const order = mapOrderDocToRecord(orderDoc);
  let payment: BackendPaymentRecord | null = null;
  if (order.razorpayPaymentId && isValidFirestoreDocId(order.razorpayPaymentId)) {
    const payDoc = await fsGetDoc<Record<string, any>>(
      'payments',
      order.razorpayPaymentId,
      actor.idToken
    ).catch(() => null);
    if (payDoc) {
      payment = mapPaymentDocToRecord(payDoc);
    }
  }
  return {
    statusCode: 200,
    body: {
      exists: true,
      isLiveMerchant,
      order,
      payment,
      isVerified: order.status === 'verified',
    },
  };
}

export async function fetchPaymentLedgerPersistent(params: {
  actor: VerifiedActorContext;
  isLiveMerchant: boolean;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor, isLiveMerchant } = params;
  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }
  const [orderDocs, paymentDocs, auditDocs] = await Promise.all([
    fsRunQuery<Record<string, any>>(
      {
        from: [{ collectionId: 'membershipOrders' }],
        orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
        limit: 300,
      },
      actor.idToken
    ),
    fsRunQuery<Record<string, any>>(
      {
        from: [{ collectionId: 'payments' }],
        orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
        limit: 400,
      },
      actor.idToken
    ),
    fsRunQuery<Record<string, any>>(
      {
        from: [{ collectionId: 'paymentAuditLogs' }],
        orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
        limit: 300,
      },
      actor.idToken
    ),
  ]);

  const orders = orderDocs
    .map(mapOrderDocToRecord)
    .filter((o) => canActorAccessBranch(actor, o.branchId));
  const payments = paymentDocs
    .map(mapPaymentDocToRecord)
    .filter((p) => canActorAccessBranch(actor, p.branchId));
  const auditLogs = auditDocs.map(mapPaymentAuditDocToRecord);

  return {
    statusCode: 200,
    body: {
      success: true,
      persistedInFirestore: true,
      isLiveMerchant,
      orders,
      payments,
      auditLogs,
    },
  };
}

export async function verifyOrCancelOrderByStaffPersistent(params: {
  actor: VerifiedActorContext;
  actorName: string;
  orderId: string;
  decision?: 'verified' | 'cancelled';
  razorpayOrderId?: string;
  referenceNumber?: string;
  notes?: string;
  isLiveMerchant: boolean;
  rzpKeyId: string;
  rzpKeySecret: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const {
    actor,
    actorName,
    orderId,
    decision = 'verified',
    razorpayOrderId,
    referenceNumber,
    notes,
    isLiveMerchant,
    rzpKeyId,
    rzpKeySecret,
  } = params;

  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }

  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  if (!orderDoc) {
    return { statusCode: 404, body: { success: false, error: `Order "${safeOrderId}" not found.` } };
  }
  const order = mapOrderDocToRecord(orderDoc);
  if (!canActorAccessBranch(actor, order.branchId)) {
    return { statusCode: 403, body: { success: false, errorCode: 'BRANCH_ACCESS_DENIED', error: 'Access denied for target branch.' } };
  }

  const nowIso = new Date().toISOString();
  const safeNotes = sanitizeShortText(notes, 240);
  const staffDisplayName = sanitizeShortText(actorName, 80) || actor.role;

  if (decision === 'cancelled') {
    if (order.status !== 'pending_verification') {
      return {
        statusCode: 409,
        body: { success: false, error: `Cannot cancel order in "${order.status}" status.` },
      };
    }
    const auditId = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    await fsCommit(
      [
        buildUpdateWrite(
          'membershipOrders',
          safeOrderId,
          stripUndefinedFields({
            status: 'cancelled',
            notes: safeNotes || undefined,
            updatedAt: SERVER_TIMESTAMP,
          }),
          orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
        ),
        buildSetWrite(
          'paymentAuditLogs',
          auditId,
          stripUndefinedFields({
            auditId,
            action: 'order_cancelled',
            orderId: safeOrderId,
            uid: order.uid,
            memberName: sanitizeShortText(order.memberName, 80) || 'Member',
            amountInr: order.amountInr,
            paymentMethod: order.paymentMethod,
            referenceNumber: order.referenceNumber,
            paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
            performedByUid: actor.uid,
            performedByName: staffDisplayName,
            performedByRole: actor.role,
            reason: 'Pending payment order cancelled by staff',
            notes: safeNotes || undefined,
            createdAtIso: nowIso,
            createdAt: SERVER_TIMESTAMP,
          }),
          { exists: false }
        ),
      ],
      actor.idToken
    );

    return {
      statusCode: 200,
      body: {
        success: true,
        persistedInFirestore: true,
        order: { ...order, status: 'cancelled', notes: safeNotes || order.notes, updatedAt: nowIso },
      },
    };
  }

  // Idempotent return if already verified
  if (order.status === 'verified') {
    let existingPay: BackendPaymentRecord | null = null;
    if (order.razorpayPaymentId && isValidFirestoreDocId(order.razorpayPaymentId)) {
      const pDoc = await fsGetDoc('payments', order.razorpayPaymentId, actor.idToken).catch(() => null);
      if (pDoc) existingPay = mapPaymentDocToRecord(pDoc);
    }
    return {
      statusCode: 200,
      body: {
        success: true,
        alreadyVerified: true,
        persistedInFirestore: true,
        order,
        payment: existingPay,
      },
    };
  }

  if (order.status !== 'pending_verification') {
    return {
      statusCode: 409,
      body: { success: false, error: `Cannot verify an order in "${order.status}" status.` },
    };
  }

  const targetRzpOrderId = order.razorpayOrderId || sanitizeShortText(razorpayOrderId, 128);
  const isOnlineGatewayOrder =
    order.paymentMethod === 'card_gateway' ||
    (order.paymentMethod === 'upi' && Boolean(order.razorpayOrderId) && order.source !== 'staff_offline');

  let paymentId = '';
  let source: 'online_checkout' | 'staff_offline' = 'staff_offline';

  if (isOnlineGatewayOrder) {
    source = 'online_checkout';
    const existingOrderPays = await fsRunQuery<Record<string, any>>(
      {
        from: [{ collectionId: 'payments' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'orderId' },
            op: 'EQUAL',
            value: { stringValue: safeOrderId },
          },
        },
        limit: 10,
      },
      actor.idToken
    );
    const alreadyCaptured = existingOrderPays
      .map(mapPaymentDocToRecord)
      .find((p) => p.status === 'captured' && p.signatureVerified);

    if (alreadyCaptured) {
      paymentId = alreadyCaptured.paymentId;
    } else if (isLiveMerchant && targetRzpOrderId) {
      const authHeader = 'Basic ' + Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(targetRzpOrderId)}/payments`,
        { headers: { Authorization: authHeader } }
      );
      if (!rzpRes.ok) {
        return {
          statusCode: 400,
          body: {
            success: false,
            errorCode: 'GATEWAY_LOOKUP_FAILED',
            error: 'Unable to verify order status against Razorpay API.',
          },
        };
      }
      const payload = (await rzpRes.json()) as {
        items?: Array<{ id: string; status: string; amount: number }>;
      };
      const captured = (payload.items || []).find(
        (p) => (p.status === 'captured' || p.status === 'authorized') && Number(p.amount) === order.amountPaise
      );
      if (!captured) {
        return {
          statusCode: 400,
          body: {
            success: false,
            errorCode: 'PAYMENT_NOT_CAPTURED_BY_GATEWAY',
            error: 'Online gateway has not captured a valid payment for this order yet.',
          },
        };
      }
      paymentId = assertValidDocId(captured.id, 'captured.id');
    } else if (
      !isLiveMerchant &&
      order.razorpayPaymentId &&
      order.razorpayPaymentId.startsWith('pay_') &&
      isValidFirestoreDocId(order.razorpayPaymentId)
    ) {
      // Sandbox / Starter Tier: member completed backend HMAC verification earlier, persisting `razorpayPaymentId`
      paymentId = order.razorpayPaymentId;
    } else {
      return {
        statusCode: 400,
        body: {
          success: false,
          errorCode: 'ONLINE_PAYMENT_UNVERIFIED',
          error:
            'This online payment has not been verified by Razorpay gateway signature or webhook yet.',
        },
      };
    }
  } else {
    paymentId = `pay_desk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  }

  const safeRef = sanitizeShortText(referenceNumber, 120) || order.referenceNumber || paymentId;
  const receiptNumber = order.receiptNumber || makeReceiptNumber(paymentId);

  const [existingMemDoc, existingPayDoc, plan] = await Promise.all([
    fsGetDoc<Record<string, any>>('memberships', order.uid, actor.idToken),
    fsGetDoc<Record<string, any>>('payments', paymentId, actor.idToken),
    getCanonicalPlan(order.planId, actor.idToken),
  ]);

  const activation = await buildMembershipActivationWrites({
    uid: order.uid,
    memberName: order.memberName,
    planId: order.planId,
    planName: order.planName,
    durationLabel: order.durationLabel,
    priceDisplay: order.priceDisplay,
    durationDays: plan?.durationDays,
    orderId: safeOrderId,
    paymentId,
    autoPayConsent: Boolean(order.autoPayConsent),
    actor,
    actorName: staffDisplayName,
    branchId: order.branchId,
    nowIso,
    existingMemDoc,
  });

  const auditId = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const writes: FirestoreCommitWrite[] = [
    buildUpdateWrite(
      'membershipOrders',
      safeOrderId,
      stripUndefinedFields({
        status: 'verified',
        razorpayPaymentId: paymentId,
        receiptNumber,
        notes: safeNotes || order.notes || undefined,
        updatedAt: SERVER_TIMESTAMP,
      }),
      orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
    ),
    ...activation.writes,
    buildSetWrite(
      'paymentAuditLogs',
      auditId,
      stripUndefinedFields({
        auditId,
        action: 'pending_order_verified',
        orderId: safeOrderId,
        paymentId,
        uid: order.uid,
        memberName: sanitizeShortText(order.memberName, 80) || 'Member',
        amountInr: order.amountInr,
        paymentMethod: order.paymentMethod,
        referenceNumber: safeRef,
        paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
        performedByUid: actor.uid,
        performedByName: staffDisplayName,
        performedByRole: actor.role,
        reason: isOnlineGatewayOrder ? 'Online gateway order verified by staff' : 'Front-desk pending order verified',
        notes: safeNotes || undefined,
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      }),
      { exists: false }
    ),
  ];

  // Lock reference number atomically if front-desk reference was supplied
  if (!isOnlineGatewayOrder && sanitizeShortText(referenceNumber, 120)) {
    const lockKey = normalizePaymentReferenceKey(referenceNumber!);
    if (lockKey) {
      writes.push(
        buildSetWrite(
          'paymentReferenceLocks',
          lockKey,
          {
            refKey: lockKey,
            referenceNumber: sanitizeShortText(referenceNumber, 120),
            orderId: safeOrderId,
            paymentId,
            uid: order.uid,
            recordedByUid: actor.uid,
            createdAt: SERVER_TIMESTAMP,
          },
          { exists: false }
        )
      );
    }
  }

  let payRecord: BackendPaymentRecord;
  if (!existingPayDoc) {
    payRecord = {
      paymentId,
      orderId: safeOrderId,
      razorpayOrderId: order.razorpayOrderId || '',
      uid: order.uid,
      memberName: order.memberName,
      planId: order.planId,
      planName: order.planName,
      amountInr: order.amountInr,
      currency: 'INR',
      status: 'captured',
      method: order.paymentMethod,
      paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
      referenceNumber: safeRef,
      receiptNumber,
      recordedByUid: actor.uid,
      recordedByName: staffDisplayName,
      recordedByRole: actor.role,
      source,
      notes: safeNotes || undefined,
      branchId: order.branchId,
      signatureVerified: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    writes.push(
      buildSetWrite(
        'payments',
        paymentId,
        stripUndefinedFields({
          paymentId,
          orderId: safeOrderId,
          uid: order.uid,
          memberName: sanitizeShortText(order.memberName, 80) || 'Member',
          planId: order.planId,
          planName: order.planName,
          amountInr: order.amountInr,
          status: 'captured',
          method: order.paymentMethod,
          paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
          referenceNumber: safeRef,
          razorpayOrderId: order.razorpayOrderId || undefined,
          razorpayPaymentId: paymentId,
          receiptNumber,
          recordedByUid: actor.uid,
          recordedByName: staffDisplayName,
          recordedByRole: actor.role,
          source,
          notes: safeNotes || undefined,
          signatureVerified: true,
          createdAtIso: nowIso,
          branchId: order.branchId,
          createdAt: SERVER_TIMESTAMP,
        }),
        { exists: false }
      )
    );
  } else {
    payRecord = mapPaymentDocToRecord(existingPayDoc);
  }

  await fsCommit(writes, actor.idToken);

  return {
    statusCode: 200,
    body: {
      success: true,
      persistedInFirestore: true,
      verified: true,
      paymentId,
      receiptNumber,
      startDateIso: activation.startDateIso,
      expiryDateIso: activation.expiryDateIso,
      expiryAtMs: activation.expiryAtMs,
      order: {
        ...order,
        status: 'verified',
        razorpayPaymentId: paymentId,
        receiptNumber,
        referenceNumber: safeRef,
        updatedAt: nowIso,
      },
      payment: payRecord,
    },
  };
}

export async function recordOfflinePaymentPersistent(params: {
  actor: VerifiedActorContext;
  actorName: string;
  uid: string;
  memberName: string;
  memberContact?: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  paymentMethod: BackendPaymentMethod;
  paymentDateIso: string;
  referenceNumber?: string;
  notes?: string;
  activateMembership?: boolean;
  idempotencyKey?: string;
  branchId?: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const {
    actor,
    actorName,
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
    branchId,
  } = params;

  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }

  const safeUid = sanitizeShortText(uid, 128);
  const safeMemberName = sanitizeShortText(memberName, 80);
  const safeMethod = sanitizeShortText(paymentMethod, 32) as BackendPaymentMethod;
  const allowedOfflineMethods: BackendPaymentMethod[] = ['cash', 'upi', 'card', 'bank_transfer', 'front_desk'];
  const numericAmount = Number(amountInr);
  const safeDateIso = sanitizeShortText(paymentDateIso, 40) || new Date().toISOString().slice(0, 10);
  const safeRef = sanitizeShortText(referenceNumber, 120);
  const safeNotes = sanitizeShortText(notes, 240);
  const staffName = sanitizeShortText(actorName, 80) || actor.role;

  if (!safeUid || !isValidFirestoreDocId(safeUid) || !safeMemberName) {
    return { statusCode: 400, body: { success: false, error: 'Valid member selection (uid and name) is required.' } };
  }
  if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
    return { statusCode: 400, body: { success: false, error: 'Payment amount must be greater than ₹0.' } };
  }
  if (!allowedOfflineMethods.includes(safeMethod)) {
    return { statusCode: 400, body: { success: false, error: 'Unsupported offline payment method.' } };
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test(safeDateIso)) {
    return { statusCode: 400, body: { success: false, error: 'Valid payment date (YYYY-MM-DD) is required.' } };
  }
  const refRequiredMethods: BackendPaymentMethod[] = ['upi', 'card', 'bank_transfer'];
  if (refRequiredMethods.includes(safeMethod) && safeRef.length < 3) {
    return {
      statusCode: 400,
      body: {
        success: false,
        errorCode: 'REFERENCE_REQUIRED',
        error: `A valid transaction reference number is required for ${safeMethod.replace('_', ' ').toUpperCase()} payments.`,
      },
    };
  }

  const safeIdem = sanitizeShortText(idempotencyKey, 128);
  const idemHash = safeIdem ? deterministicShortHash(safeIdem) : '';
  const orderId = idemHash
    ? `ord_off_${idemHash}`
    : `ord_off_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const paymentId = idemHash
    ? `pay_off_${idemHash}`
    : `pay_off_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const auditId = idemHash
    ? `aud_off_${idemHash}`
    : `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  // Persistent idempotency replay check across restarts
  if (idemHash) {
    const existingPayDoc = await fsGetDoc<Record<string, any>>('payments', paymentId, actor.idToken).catch(() => null);
    if (existingPayDoc) {
      const existingOrderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', orderId, actor.idToken).catch(() => null);
      const existingMemDoc = await fsGetDoc<Record<string, any>>('memberships', safeUid, actor.idToken).catch(() => null);
      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          idempotentReplay: true,
          order: existingOrderDoc ? mapOrderDocToRecord(existingOrderDoc) : null,
          payment: mapPaymentDocToRecord(existingPayDoc),
          startDateIso: existingMemDoc?.data?.startDateIso,
          expiryDateIso: existingMemDoc?.data?.expiryDateIso,
        },
      };
    }
  }

  const safePlanId = sanitizeShortText(planId, 64) || 'custom_charge';
  const catalogPlan = await getCanonicalPlan(safePlanId, actor.idToken);
  const safePlanName = sanitizeShortText(planName, 120) || catalogPlan?.tierName || 'Membership Payment';
  const safeDurationLabel = sanitizeShortText(durationLabel, 64) || catalogPlan?.durationLabel || 'Standard Term';
  const safePriceDisplay =
    sanitizeShortText(priceDisplay, 64) || `₹${numericAmount.toLocaleString('en-IN')}`;

  const [existingMemDoc, memberPayments] = await Promise.all([
    fsGetDoc<Record<string, any>>('memberships', safeUid, actor.idToken),
    safeRef
      ? Promise.resolve([])
      : fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'payments' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: safeUid },
              },
            },
            limit: 50,
          },
          actor.idToken
        ),
  ]);

  if (activateMembership !== false && existingMemDoc?.data?.status === 'suspended') {
    return {
      statusCode: 403,
      body: {
        success: false,
        errorCode: 'MEMBERSHIP_SUSPENDED',
        error: `${safeMemberName}'s membership is suspended. Reinstate it before activating via offline payment.`,
      },
    };
  }

  if (safeRef) {
    const lockKey = normalizePaymentReferenceKey(safeRef);
    if (lockKey) {
      const existingLock = await fsGetDoc('paymentReferenceLocks', lockKey, actor.idToken).catch(() => null);
      if (existingLock) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'DUPLICATE_REFERENCE',
            error: `Duplicate entry prevented: reference "${safeRef}" is already recorded.`,
          },
        };
      }
    }
  } else {
    const nowMs = Date.now();
    const dupCash = memberPayments.map(mapPaymentDocToRecord).find(
      (p) =>
        p.status === 'captured' &&
        p.planId === safePlanId &&
        p.amountInr === numericAmount &&
        p.method === safeMethod &&
        (p.paymentDateIso || p.createdAt.slice(0, 10)) === safeDateIso.slice(0, 10) &&
        nowMs - Date.parse(p.createdAt) < 12 * 3600 * 1000
    );
    if (dupCash) {
      return {
        statusCode: 409,
        body: {
          success: false,
          errorCode: 'DUPLICATE_OFFLINE_ENTRY',
          error:
            'A matching offline payment for this member, plan, method, and date was already recorded. Enter a distinct receipt reference if this is a second payment.',
        },
      };
    }
  }

  const nowIso = new Date().toISOString();
  const receiptNumber = makeReceiptNumber(paymentId);
  const writes: FirestoreCommitWrite[] = [];

  if (safeRef) {
    const lockKey = normalizePaymentReferenceKey(safeRef);
    if (lockKey) {
      writes.push(
        buildSetWrite(
          'paymentReferenceLocks',
          lockKey,
          {
            refKey: lockKey,
            referenceNumber: safeRef,
            orderId,
            paymentId,
            uid: safeUid,
            recordedByUid: actor.uid,
            createdAt: SERVER_TIMESTAMP,
          },
          { exists: false }
        )
      );
    }
  }

  let startDateIso: string | undefined;
  let expiryDateIso: string | undefined;
  if (activateMembership !== false && safePlanId !== 'custom_charge') {
    const activation = await buildMembershipActivationWrites({
      uid: safeUid,
      memberName: safeMemberName,
      planId: safePlanId,
      planName: safePlanName,
      durationLabel: safeDurationLabel,
      priceDisplay: safePriceDisplay,
      durationDays: catalogPlan?.durationDays,
      orderId,
      paymentId,
      autoPayConsent: false,
      actor,
      actorName: staffName,
      branchId,
      nowIso,
      existingMemDoc,
    });
    startDateIso = activation.startDateIso;
    expiryDateIso = activation.expiryDateIso;
    writes.push(...activation.writes);
  }

  const orderDocWrite = stripUndefinedFields({
    orderId,
    uid: safeUid,
    memberName: safeMemberName,
    memberContact: sanitizeShortText(memberContact, 160),
    planId: safePlanId,
    planName: safePlanName,
    durationLabel: safeDurationLabel,
    priceDisplay: safePriceDisplay,
    amountInr: numericAmount,
    paymentMethod: safeMethod,
    autoPayConsent: false,
    status: 'verified',
    razorpayPaymentId: paymentId,
    paymentDateIso: safeDateIso,
    referenceNumber: safeRef || receiptNumber,
    receiptNumber,
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    source: 'staff_offline',
    notes: safeNotes || undefined,
    createdAtIso: nowIso,
    branchId: branchId ? sanitizeShortText(branchId, 128) : undefined,
    createdAt: SERVER_TIMESTAMP,
    updatedAt: SERVER_TIMESTAMP,
  });

  const payDocWrite = stripUndefinedFields({
    paymentId,
    orderId,
    uid: safeUid,
    memberName: safeMemberName,
    planId: safePlanId,
    planName: safePlanName,
    amountInr: numericAmount,
    status: 'captured',
    method: safeMethod,
    paymentDateIso: safeDateIso,
    referenceNumber: safeRef || receiptNumber,
    razorpayPaymentId: paymentId,
    receiptNumber,
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    source: 'staff_offline',
    notes: safeNotes || undefined,
    signatureVerified: true,
    createdAtIso: nowIso,
    branchId: branchId ? sanitizeShortText(branchId, 128) : undefined,
    createdAt: SERVER_TIMESTAMP,
  });

  const auditDocWrite = stripUndefinedFields({
    auditId,
    action: 'offline_payment_recorded',
    orderId,
    paymentId,
    uid: safeUid,
    memberName: safeMemberName,
    amountInr: numericAmount,
    paymentMethod: safeMethod,
    referenceNumber: safeRef || receiptNumber,
    paymentDateIso: safeDateIso,
    performedByUid: actor.uid,
    performedByName: staffName,
    performedByRole: actor.role,
    reason: 'Authorized offline payment recorded',
    notes: safeNotes || undefined,
    createdAtIso: nowIso,
    createdAt: SERVER_TIMESTAMP,
  });

  writes.push(
    buildSetWrite('membershipOrders', orderId, orderDocWrite, { exists: false }),
    buildSetWrite('payments', paymentId, payDocWrite, { exists: false }),
    buildSetWrite('paymentAuditLogs', auditId, auditDocWrite, { exists: false })
  );

  await fsCommit(writes, actor.idToken);

  const orderRecord: BackendOrderRecord = {
    orderId,
    razorpayOrderId: '',
    uid: safeUid,
    memberName: safeMemberName,
    memberContact: sanitizeShortText(memberContact, 160),
    planId: safePlanId,
    planName: safePlanName,
    durationLabel: safeDurationLabel,
    priceDisplay: safePriceDisplay,
    amountInr: numericAmount,
    amountPaise: Math.round(numericAmount * 100),
    currency: 'INR',
    paymentMethod: safeMethod,
    status: 'verified',
    razorpayPaymentId: paymentId,
    paymentDateIso: safeDateIso,
    referenceNumber: safeRef || receiptNumber,
    receiptNumber,
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    source: 'staff_offline',
    notes: safeNotes || undefined,
    branchId,
    startDateIso,
    expiryDateIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    verifiedAt: nowIso,
  };

  const paymentRecord: BackendPaymentRecord = {
    paymentId,
    orderId,
    razorpayOrderId: '',
    uid: safeUid,
    memberName: safeMemberName,
    planId: safePlanId,
    planName: safePlanName,
    amountInr: numericAmount,
    currency: 'INR',
    status: 'captured',
    method: safeMethod,
    paymentDateIso: safeDateIso,
    referenceNumber: safeRef || receiptNumber,
    receiptNumber,
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    source: 'staff_offline',
    notes: safeNotes || undefined,
    branchId,
    signatureVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const auditRecord: BackendPaymentAuditRecord = {
    auditId,
    action: 'offline_payment_recorded',
    orderId,
    paymentId,
    uid: safeUid,
    memberName: safeMemberName,
    amountInr: numericAmount,
    paymentMethod: safeMethod,
    referenceNumber: safeRef || receiptNumber,
    paymentDateIso: safeDateIso,
    performedByUid: actor.uid,
    performedByName: staffName,
    performedByRole: actor.role,
    reason: 'Authorized offline payment recorded',
    notes: safeNotes || undefined,
    createdAtIso: nowIso,
  };

  return {
    statusCode: 200,
    body: {
      success: true,
      persistedInFirestore: true,
      order: orderRecord,
      payment: paymentRecord,
      audit: auditRecord,
      startDateIso,
      expiryDateIso,
    },
  };
}

export async function recordRefundOrAdjustmentPersistent(params: {
  actor: VerifiedActorContext;
  actorName: string;
  orderId: string;
  parentPaymentId?: string;
  adjustmentType: 'refund' | 'partial_refund' | 'correction_credit' | 'correction_debit';
  amountInr: number;
  reason: string;
  notes?: string;
  idempotencyKey?: string;
  isLiveMerchant: boolean;
  rzpKeyId: string;
  rzpKeySecret: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const {
    actor,
    actorName,
    orderId,
    parentPaymentId,
    adjustmentType,
    amountInr,
    reason,
    notes,
    idempotencyKey,
    isLiveMerchant,
    rzpKeyId,
    rzpKeySecret,
  } = params;

  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }

  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const numericAmt = Number(amountInr);
  const safeReason = sanitizeShortText(reason, 240);
  const safeNotes = sanitizeShortText(notes, 240);
  const staffName = sanitizeShortText(actorName, 80) || actor.role;

  if (!['refund', 'partial_refund', 'correction_credit', 'correction_debit'].includes(adjustmentType)) {
    return { statusCode: 400, body: { success: false, error: 'Invalid adjustmentType.' } };
  }
  if (!Number.isFinite(numericAmt) || numericAmt <= 0 || numericAmt > 10000000) {
    return { statusCode: 400, body: { success: false, error: 'Adjustment amount must be greater than ₹0.' } };
  }
  if (safeReason.length < 3) {
    return { statusCode: 400, body: { success: false, error: 'An audit reason (minimum 3 characters) is required.' } };
  }

  const safeIdem = sanitizeShortText(idempotencyKey, 128);
  const idemHash = safeIdem ? deterministicShortHash(safeIdem) : '';
  const defaultAdjId = idemHash
    ? `adj_${idemHash}`
    : `adj_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const auditId = idemHash
    ? `aud_adj_${idemHash}`
    : `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  if (idemHash) {
    const existingAdj = await fsGetDoc<Record<string, any>>('payments', defaultAdjId, actor.idToken).catch(() => null);
    if (existingAdj) {
      const existingOrderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken).catch(() => null);
      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          idempotentReplay: true,
          order: existingOrderDoc ? mapOrderDocToRecord(existingOrderDoc) : null,
          adjustmentPayment: mapPaymentDocToRecord(existingAdj),
        },
      };
    }
  }

  const [orderDoc, orderPayments] = await Promise.all([
    fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken),
    fsRunQuery<Record<string, any>>(
      {
        from: [{ collectionId: 'payments' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'orderId' },
            op: 'EQUAL',
            value: { stringValue: safeOrderId },
          },
        },
        limit: 50,
      },
      actor.idToken
    ),
  ]);

  if (!orderDoc) {
    return { statusCode: 404, body: { success: false, error: 'Original payment order not found in Firestore.' } };
  }
  const order = mapOrderDocToRecord(orderDoc);
  if (!canActorAccessBranch(actor, order.branchId)) {
    return { statusCode: 403, body: { success: false, errorCode: 'BRANCH_ACCESS_DENIED', error: 'Access denied for target branch.' } };
  }
  if (order.status === 'pending_verification' || order.status === 'failed' || order.status === 'cancelled') {
    return { statusCode: 400, body: { success: false, error: `Cannot refund or adjust an order in "${order.status}" status.` } };
  }

  const isRefund = adjustmentType === 'refund' || adjustmentType === 'partial_refund';
  const ledgerPriorRefunded = orderPayments
    .map(mapPaymentDocToRecord)
    .filter((p) => p.adjustmentType === 'refund' || p.adjustmentType === 'partial_refund' || p.status === 'refunded' || p.status === 'partially_refunded')
    .reduce((sum, p) => sum + Math.abs(Number(p.amountInr || 0)), 0);
  const priorRefunded = Math.max(Number(order.refundedAmountInr || 0), ledgerPriorRefunded);

  if (isRefund) {
    if (order.status === 'refunded' || priorRefunded >= order.amountInr) {
      return {
        statusCode: 409,
        body: {
          success: false,
          errorCode: 'ALREADY_REFUNDED',
          error: 'This payment order has already been fully refunded.',
        },
      };
    }
    if (priorRefunded + numericAmt > order.amountInr) {
      return {
        statusCode: 400,
        body: {
          success: false,
          error: `Refund amount (₹${numericAmt}) exceeds remaining refundable balance (₹${Math.max(0, order.amountInr - priorRefunded)}).`,
        },
      };
    }
  }

  const targetGatewayPayId = sanitizeShortText(parentPaymentId, 128) || order.razorpayPaymentId || safeOrderId;
  let gatewayRefundId = defaultAdjId;

  if (isLiveMerchant && isRefund && order.razorpayPaymentId && order.razorpayPaymentId.startsWith('pay_')) {
    try {
      const authHeader = 'Basic ' + Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpRefRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(order.razorpayPaymentId)}/refund`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: authHeader },
          body: JSON.stringify({
            amount: Math.round(numericAmt * 100),
            notes: { orderId: safeOrderId, reason: safeReason, staffUid: actor.uid },
          }),
        }
      );
      if (rzpRefRes.ok) {
        const refJson = (await rzpRefRes.json()) as { id?: string };
        if (refJson.id && isValidFirestoreDocId(refJson.id)) gatewayRefundId = refJson.id;
      } else {
        console.warn('[Razorpay Refund API Warning]', await rzpRefRes.text());
      }
    } catch (err) {
      console.warn('[Razorpay Refund API Exception]', err);
    }
  }

  const nowIso = new Date().toISOString();
  const signedAmount =
    adjustmentType === 'correction_credit' ? Math.abs(numericAmt) : -Math.abs(numericAmt);
  const totalRefundedAfter = isRefund ? priorRefunded + Math.abs(numericAmt) : priorRefunded;
  const isFullRefund = isRefund && totalRefundedAfter >= order.amountInr;
  const adjStatus: BackendPaymentRecord['status'] =
    adjustmentType === 'refund' || isFullRefund
      ? 'refunded'
      : adjustmentType === 'partial_refund'
      ? 'partially_refunded'
      : 'adjustment';

  const writes: FirestoreCommitWrite[] = [
    buildSetWrite(
      'payments',
      gatewayRefundId,
      stripUndefinedFields({
        paymentId: gatewayRefundId,
        orderId: safeOrderId,
        uid: order.uid,
        memberName: sanitizeShortText(order.memberName, 80) || 'Member',
        planId: order.planId,
        planName: order.planName,
        amountInr: signedAmount,
        status: adjStatus,
        method: order.paymentMethod,
        paymentDateIso: nowIso.slice(0, 10),
        referenceNumber: gatewayRefundId,
        razorpayOrderId: order.razorpayOrderId || undefined,
        razorpayPaymentId: order.razorpayPaymentId || undefined,
        receiptNumber: makeReceiptNumber(gatewayRefundId),
        recordedByUid: actor.uid,
        recordedByName: staffName,
        recordedByRole: actor.role,
        source: 'refund_adjustment',
        parentPaymentId: isValidFirestoreDocId(targetGatewayPayId) ? targetGatewayPayId : safeOrderId,
        adjustmentType,
        reason: safeReason,
        notes: safeNotes || undefined,
        signatureVerified: true,
        createdAtIso: nowIso,
        branchId: order.branchId,
        createdAt: SERVER_TIMESTAMP,
      }),
      { exists: false }
    ),
    buildSetWrite(
      'paymentAuditLogs',
      auditId,
      stripUndefinedFields({
        auditId,
        action: isRefund ? 'refund_recorded' : 'adjustment_recorded',
        orderId: safeOrderId,
        paymentId: gatewayRefundId,
        uid: order.uid,
        memberName: sanitizeShortText(order.memberName, 80) || 'Member',
        amountInr: signedAmount,
        paymentMethod: order.paymentMethod,
        referenceNumber: gatewayRefundId,
        paymentDateIso: nowIso.slice(0, 10),
        performedByUid: actor.uid,
        performedByName: staffName,
        performedByRole: actor.role,
        reason: safeReason,
        notes: safeNotes || undefined,
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      }),
      { exists: false }
    ),
  ];

  // Notice `firestore.rules` only allows `membershipOrders` update when `existing.status == 'verified' && incoming.status == 'refunded'`!
  if (isFullRefund && order.status === 'verified') {
    writes.push(
      buildUpdateWrite(
        'membershipOrders',
        safeOrderId,
        stripUndefinedFields({
          status: 'refunded',
          refundedAmountInr: totalRefundedAfter,
          refundedAtIso: nowIso,
          refundReason: safeReason,
          notes: safeNotes || order.notes || undefined,
          updatedAt: SERVER_TIMESTAMP,
        }),
        orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
      )
    );
  }

  await fsCommit(writes, actor.idToken);

  const adjustmentPayment: BackendPaymentRecord = {
    paymentId: gatewayRefundId,
    orderId: safeOrderId,
    razorpayOrderId: order.razorpayOrderId || '',
    uid: order.uid,
    memberName: order.memberName,
    planId: order.planId,
    planName: order.planName,
    amountInr: signedAmount,
    currency: 'INR',
    status: adjStatus,
    method: order.paymentMethod,
    paymentDateIso: nowIso.slice(0, 10),
    referenceNumber: gatewayRefundId,
    receiptNumber: makeReceiptNumber(gatewayRefundId),
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    source: 'refund_adjustment',
    parentPaymentId: targetGatewayPayId,
    adjustmentType,
    reason: safeReason,
    notes: safeNotes || undefined,
    branchId: order.branchId,
    signatureVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const auditRecord: BackendPaymentAuditRecord = {
    auditId,
    action: isRefund ? 'refund_recorded' : 'adjustment_recorded',
    orderId: safeOrderId,
    paymentId: gatewayRefundId,
    uid: order.uid,
    memberName: order.memberName,
    amountInr: signedAmount,
    paymentMethod: order.paymentMethod,
    referenceNumber: gatewayRefundId,
    paymentDateIso: nowIso.slice(0, 10),
    performedByUid: actor.uid,
    performedByName: staffName,
    performedByRole: actor.role,
    reason: safeReason,
    notes: safeNotes || undefined,
    createdAtIso: nowIso,
  };

  return {
    statusCode: 200,
    body: {
      success: true,
      persistedInFirestore: true,
      order: isFullRefund
        ? { ...order, status: 'refunded', refundedAmountInr: totalRefundedAfter, refundedAtIso: nowIso, refundReason: safeReason }
        : { ...order, refundedAmountInr: totalRefundedAfter },
      adjustmentPayment,
      audit: auditRecord,
      isFullRefund,
      totalRefundedInr: totalRefundedAfter,
    },
  };
}
