/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  type FirestoreCommitWrite,
  type FirestoreDocResult,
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
  type MembershipLifecycleStatus,
  type PlanCatalogEntry,
  computeRenewalWindowFromMembershipDoc,
} from './membershipUtils.ts';
import { type VerifiedActorContext, canActorAccessBranch, isStaffRole } from './requestAuth.ts';

export type BackendPaymentMethod =
  | 'upi'
  | 'front_desk'
  | 'cash'
  | 'card'
  | 'bank_transfer';

export type BackendOrderStatus =
  | 'initiated'
  | 'awaiting_member_submission'
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'failed'
  | 'refunded';

export interface BackendUpiConfig {
  enabled: boolean;
  upiId: string;
  beneficiaryName: string;
  description: string;
  qrDisplayMode?: 'blank' | 'uploaded' | 'dynamic';
  paymentQrImageUrl?: string;
  paymentQrStoragePath?: string;
  paymentQrLabel?: string;
  updatedAtIso?: string;
}

export interface BackendOrderRecord {
  orderId: string;
  paymentId: string;
  transactionRef?: string;
  upiId?: string;
  beneficiaryName?: string;
  upiSubmittedAtIso?: string;
  expiresAtIso?: string;
  uid: string;
  memberName: string;
  memberContact: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  amountPaise: number;
  currency: 'INR';
  paymentMethod: BackendPaymentMethod;
  autoPayConsent?: boolean;
  status: BackendOrderStatus;
  paymentDateIso?: string;
  referenceNumber?: string;
  receiptNumber?: string;
  recordedByUid?: string;
  recordedByName?: string;
  recordedByRole?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: string;
  verifiedAtIso?: string;
  verificationNotes?: string;
  rejectedByUid?: string;
  rejectedByName?: string;
  rejectedAtIso?: string;
  rejectedReason?: string;
  source?: 'online_checkout' | 'staff_offline' | 'historical_gateway';
  failureReason?: string;
  refundedAmountInr?: number;
  refundedAtIso?: string;
  refundReason?: string;
  notes?: string;
  branchId?: string;
  isBalanceSettlement?: boolean;
  startDateIso?: string;
  expiryDateIso?: string;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
}

export interface BackendPaymentRecord {
  paymentId: string;
  orderId: string;
  transactionRef?: string;
  uid: string;
  memberName: string;
  planId: string;
  planName?: string;
  amountInr: number;
  currency: 'INR';
  status: 'captured' | 'pending' | 'failed' | 'refunded' | 'partially_refunded' | 'adjustment';
  method: string;
  paymentDateIso?: string;
  referenceNumber?: string;
  receiptNumber?: string;
  recordedByUid?: string;
  recordedByName?: string;
  recordedByRole?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: string;
  verifiedAtIso?: string;
  verificationMethod?: 'direct_upi_staff_verified' | 'staff_offline_counter' | 'historical_gateway';
  source?: 'online_checkout' | 'staff_offline' | 'historical_gateway' | 'refund_adjustment';
  parentPaymentId?: string;
  adjustmentType?: 'refund' | 'partial_refund' | 'correction_credit' | 'correction_debit';
  reason?: string;
  notes?: string;
  branchId?: string;
  errorCode?: string;
  errorDescription?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendPaymentAuditRecord {
  auditId: string;
  action:
    | 'upi_intent_initiated'
    | 'upi_awaiting_submission'
    | 'upi_proof_submitted'
    | 'offline_payment_recorded'
    | 'online_payment_verified'
    | 'pending_order_verified'
    | 'payment_rejected'
    | 'order_cancelled'
    | 'payment_expired'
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
  'front_desk',
  'cash',
  'card',
  'bank_transfer',
];

const DIRECT_UPI_TTL_MS = 30 * 60 * 1000;
const FRONT_DESK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const ALLOWED_ORDER_STATUS_TRANSITIONS: Record<BackendOrderStatus, BackendOrderStatus[]> = {
  initiated: ['awaiting_member_submission', 'pending_verification', 'verified', 'rejected', 'cancelled', 'expired'],
  awaiting_member_submission: ['pending_verification', 'verified', 'rejected', 'cancelled', 'expired'],
  pending_verification: ['verified', 'rejected', 'cancelled', 'failed'],
  verified: ['refunded'],
  rejected: [],
  cancelled: [],
  expired: [],
  failed: [],
  refunded: [],
};

export function canTransitionOrderStatus(from: BackendOrderStatus, to: BackendOrderStatus): boolean {
  if (from === to) return true;
  return (ALLOWED_ORDER_STATUS_TRANSITIONS[from] || []).includes(to);
}

export function isOrderOpenStatus(status: BackendOrderStatus): boolean {
  return (
    status === 'initiated' ||
    status === 'awaiting_member_submission' ||
    status === 'pending_verification'
  );
}

export function isOrderExpiredBeforeSubmission(order: Pick<BackendOrderRecord, 'status' | 'expiresAtIso'>, nowMs = Date.now()): boolean {
  if (order.status !== 'initiated' && order.status !== 'awaiting_member_submission') {
    return false;
  }
  if (!order.expiresAtIso) return false;
  const expMs = Date.parse(order.expiresAtIso);
  return Number.isFinite(expMs) && expMs <= nowMs;
}

export function sanitizeShortText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function isValidUpiId(upiId: string): boolean {
  return /^[^@\s]{2,}@[^@\s]{2,}$/.test(upiId.trim());
}

export function isValidUpiUtr(utr: string): boolean {
  return /^[a-zA-Z0-9\-/]{6,40}$/.test(utr.trim());
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  beneficiaryName: string;
  amountInr: number;
  transactionRef: string;
  description: string;
}): string {
  const pa = encodeURIComponent(params.upiId.trim());
  const pn = encodeURIComponent(params.beneficiaryName.trim() || 'GYM REVOLUTION');
  const tr = encodeURIComponent(params.transactionRef.trim());
  const tn = encodeURIComponent((params.description || 'Membership Payment').trim().slice(0, 80));
  const am = Number(params.amountInr || 0).toFixed(2);
  return `upi://pay?pa=${pa}&pn=${pn}&tr=${tr}&tn=${tn}&am=${am}&cu=INR`;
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
  if (val === 'card_gateway') return 'card';
  if (val === 'netbanking' || val === 'wallet' || val === 'online') return 'upi';
  return fallback;
}

function normalizeOrderSource(raw: unknown): 'online_checkout' | 'staff_offline' | 'historical_gateway' | undefined {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (val === 'online_checkout' || val === 'staff_offline' || val === 'historical_gateway') return val;
  if (val === 'webhook') return 'historical_gateway';
  return undefined;
}

function normalizePaymentSource(
  raw: unknown
): 'online_checkout' | 'staff_offline' | 'historical_gateway' | 'refund_adjustment' | undefined {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (
    val === 'online_checkout' ||
    val === 'staff_offline' ||
    val === 'historical_gateway' ||
    val === 'refund_adjustment'
  ) {
    return val;
  }
  if (val === 'webhook') return 'historical_gateway';
  return undefined;
}

function normalizeOrderStatus(raw: unknown): BackendOrderStatus {
  const val = typeof raw === 'string' ? raw.trim() : '';
  switch (val) {
    case 'initiated':
    case 'awaiting_member_submission':
    case 'pending_verification':
    case 'verified':
    case 'rejected':
    case 'cancelled':
    case 'expired':
    case 'failed':
    case 'refunded':
      return val;
    default:
      return 'pending_verification';
  }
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
    paymentId: String(d.paymentId || d.orderId || doc.id),
    transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
    upiId: d.upiId ? String(d.upiId) : undefined,
    beneficiaryName: d.beneficiaryName ? String(d.beneficiaryName) : undefined,
    upiSubmittedAtIso: d.upiSubmittedAtIso ? String(d.upiSubmittedAtIso) : undefined,
    expiresAtIso: d.expiresAtIso ? String(d.expiresAtIso) : undefined,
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
    status: normalizeOrderStatus(d.status),
    paymentDateIso: d.paymentDateIso ? String(d.paymentDateIso) : undefined,
    referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
    receiptNumber: d.receiptNumber ? String(d.receiptNumber) : undefined,
    recordedByUid: d.recordedByUid ? String(d.recordedByUid) : undefined,
    recordedByName: d.recordedByName ? String(d.recordedByName) : undefined,
    recordedByRole: d.recordedByRole ? String(d.recordedByRole) : undefined,
    verifiedByUid: d.verifiedByUid ? String(d.verifiedByUid) : undefined,
    verifiedByName: d.verifiedByName ? String(d.verifiedByName) : undefined,
    verifiedByRole: d.verifiedByRole ? String(d.verifiedByRole) : undefined,
    verifiedAtIso: d.verifiedAtIso ? String(d.verifiedAtIso) : undefined,
    verificationNotes: d.verificationNotes ? String(d.verificationNotes) : undefined,
    rejectedByUid: d.rejectedByUid ? String(d.rejectedByUid) : undefined,
    rejectedByName: d.rejectedByName ? String(d.rejectedByName) : undefined,
    rejectedAtIso: d.rejectedAtIso ? String(d.rejectedAtIso) : undefined,
    rejectedReason: d.rejectedReason ? String(d.rejectedReason) : undefined,
    source: normalizeOrderSource(d.source),
    failureReason: d.failureReason ? String(d.failureReason) : undefined,
    refundedAmountInr: typeof d.refundedAmountInr === 'number' ? d.refundedAmountInr : undefined,
    refundedAtIso: d.refundedAtIso ? String(d.refundedAtIso) : undefined,
    refundReason: d.refundReason ? String(d.refundReason) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    branchId: d.branchId ? String(d.branchId) : undefined,
    isBalanceSettlement: Boolean(d.isBalanceSettlement),
    createdAt,
    updatedAt,
    verifiedAt: d.verifiedAtIso ? String(d.verifiedAtIso) : undefined,
  };
}

export function mapPaymentDocToRecord(doc: FirestoreDocResult<Record<string, any>>): BackendPaymentRecord {
  const d = doc.data || {};
  const fallbackIso = doc.createTime || new Date().toISOString();
  const createdAt = asIsoString(d.createdAtIso, asIsoString(d.createdAt, fallbackIso));

  return {
    paymentId: String(d.paymentId || doc.id),
    orderId: String(d.orderId || ''),
    transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
    uid: String(d.uid || ''),
    memberName: String(d.memberName || 'Member'),
    planId: String(d.planId || ''),
    planName: d.planName ? String(d.planName) : undefined,
    amountInr: Number(d.amountInr || 0),
    currency: 'INR',
    status: (d.status || 'captured') as BackendPaymentRecord['status'],
    method: normalizeValidPaymentMethod(d.method, 'upi'),
    paymentDateIso: d.paymentDateIso ? String(d.paymentDateIso) : undefined,
    referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
    receiptNumber: d.receiptNumber ? String(d.receiptNumber) : undefined,
    recordedByUid: d.recordedByUid ? String(d.recordedByUid) : undefined,
    recordedByName: d.recordedByName ? String(d.recordedByName) : undefined,
    recordedByRole: d.recordedByRole ? String(d.recordedByRole) : undefined,
    verifiedByUid: d.verifiedByUid ? String(d.verifiedByUid) : undefined,
    verifiedByName: d.verifiedByName ? String(d.verifiedByName) : undefined,
    verifiedByRole: d.verifiedByRole ? String(d.verifiedByRole) : undefined,
    verifiedAtIso: d.verifiedAtIso ? String(d.verifiedAtIso) : undefined,
    verificationMethod:
      d.verificationMethod === 'direct_upi_staff_verified' ||
      d.verificationMethod === 'staff_offline_counter' ||
      d.verificationMethod === 'historical_gateway'
        ? d.verificationMethod
        : d.source === 'webhook'
        ? 'historical_gateway'
        : undefined,
    source: normalizePaymentSource(d.source),
    parentPaymentId: d.parentPaymentId ? String(d.parentPaymentId) : undefined,
    adjustmentType: d.adjustmentType as BackendPaymentRecord['adjustmentType'],
    reason: d.reason ? String(d.reason) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    branchId: d.branchId ? String(d.branchId) : undefined,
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

function sanitizeSafePaymentQrUrl(raw: unknown): string {
  const s = sanitizeShortText(raw, 500);
  if (!s) return '';
  if (s.startsWith('/api/media/') || s.startsWith('https://')) {
    return s;
  }
  return '';
}

export async function getUpiConfigPersistent(idToken?: string): Promise<BackendUpiConfig> {
  try {
    const doc = await fsGetDoc<Record<string, any>>('gymSettings', 'upiConfig', idToken);
    const data = doc?.data;
    const upiId = sanitizeShortText(data?.upiId, 100);
    const beneficiaryName = sanitizeShortText(data?.beneficiaryName, 100) || 'GYM REVOLUTION';
    const description = sanitizeShortText(data?.description, 120) || 'GYM REVOLUTION Membership';
    const paymentQrImageUrl = sanitizeSafePaymentQrUrl(data?.paymentQrImageUrl);
    const paymentQrStoragePath = sanitizeShortText(data?.paymentQrStoragePath, 160);
    const paymentQrLabel = sanitizeShortText(data?.paymentQrLabel, 120);
    const updatedAtIso = sanitizeShortText(data?.updatedAtIso, 40) || undefined;
    const rawMode = String(data?.qrDisplayMode || '').trim();
    const qrDisplayMode: 'blank' | 'uploaded' | 'dynamic' =
      rawMode === 'uploaded' && paymentQrImageUrl
        ? 'uploaded'
        : rawMode === 'dynamic' && isValidUpiId(upiId)
        ? 'dynamic'
        : rawMode === 'blank'
        ? 'blank'
        : paymentQrImageUrl
        ? 'uploaded'
        : isValidUpiId(upiId)
        ? 'dynamic'
        : 'blank';
    const hasReceivableMethod =
      (isValidUpiId(upiId) && beneficiaryName.length >= 2) ||
      (paymentQrImageUrl.length >= 8 && beneficiaryName.length >= 2);
    const enabled = Boolean(data?.enabled) && hasReceivableMethod;
    return {
      enabled,
      upiId,
      beneficiaryName,
      description,
      qrDisplayMode,
      paymentQrImageUrl,
      paymentQrStoragePath,
      paymentQrLabel,
      updatedAtIso,
    };
  } catch {
    return {
      enabled: false,
      upiId: '',
      beneficiaryName: 'GYM REVOLUTION',
      description: 'GYM REVOLUTION Membership',
      qrDisplayMode: 'blank',
      paymentQrImageUrl: '',
      paymentQrStoragePath: '',
      paymentQrLabel: '',
    };
  }
}

export async function createDirectUpiOrderPersistent(params: {
  actor: VerifiedActorContext;
  uid: string;
  planId: string;
  memberName: string;
  memberContact: string;
  paymentMethod: string;
  autoPayConsent?: boolean;
  allowNewAttempt?: boolean;
  branchId?: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const {
    actor,
    uid,
    planId,
    memberName,
    memberContact,
    paymentMethod,
    autoPayConsent,
    allowNewAttempt,
    branchId,
  } = params;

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

  const safeMethod: BackendPaymentMethod = paymentMethod === 'front_desk' ? 'front_desk' : 'upi';
  const upiConfig = safeMethod === 'upi' ? await getUpiConfigPersistent(actor.idToken) : null;
  const hasReceivableUpiOrQr = Boolean(
    upiConfig?.enabled &&
      (isValidUpiId(upiConfig.upiId) || (upiConfig.paymentQrImageUrl && upiConfig.paymentQrImageUrl.length >= 8))
  );
  if (safeMethod === 'upi' && !hasReceivableUpiOrQr) {
    return {
      statusCode: 400,
      body: {
        errorCode: 'UPI_NOT_CONFIGURED',
        error:
          'Online Direct UPI / QR payments are not currently enabled by the club owner. Please choose Front-Desk Verification or contact reception.',
      },
    };
  }

  // Server-side duplicate protection: return active non-expired open order for same user+plan+method
  if (!allowNewAttempt) {
    const existingMemberOrders = await fsRunQuery<Record<string, any>>(
      {
        from: [{ collectionId: 'membershipOrders' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'uid' },
            op: 'EQUAL',
            value: { stringValue: targetUid },
          },
        },
        limit: 25,
      },
      actor.idToken
    ).catch(() => []);

    const nowMs = Date.now();
    const reusable = existingMemberOrders
      .map(mapOrderDocToRecord)
      .find(
        (o) =>
          o.planId === plan.planId &&
          o.paymentMethod === safeMethod &&
          isOrderOpenStatus(o.status) &&
          !isOrderExpiredBeforeSubmission(o, nowMs)
      );

    if (reusable) {
      const reusableDescription =
        upiConfig && upiConfig.enabled
          ? sanitizeShortText(`${upiConfig.description} - ${reusable.planName}`, 80)
          : '';
      const reusableUri =
        safeMethod === 'upi' && (reusable.upiId || upiConfig?.upiId) && reusable.transactionRef
          ? buildUpiPaymentUri({
              upiId: reusable.upiId || upiConfig?.upiId || '',
              beneficiaryName: reusable.beneficiaryName || upiConfig?.beneficiaryName || 'GYM REVOLUTION',
              amountInr: reusable.amountInr,
              transactionRef: reusable.transactionRef,
              description: reusableDescription || `${reusable.planName} Membership`,
            })
          : undefined;

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          deduplicated: true,
          orderId: reusable.orderId,
          paymentId: reusable.paymentId,
          transactionRef: reusable.transactionRef,
          upiId: reusable.upiId,
          beneficiaryName: reusable.beneficiaryName,
          description: reusableDescription || upiConfig?.description || 'GYM REVOLUTION Membership',
          upiUri: reusableUri,
          amount: reusable.amountPaise,
          amountInr: reusable.amountInr,
          currency: 'INR',
          planId: reusable.planId,
          planName: reusable.planName,
          durationLabel: reusable.durationLabel,
          createdAtIso: reusable.createdAt,
          expiresAtIso: reusable.expiresAtIso,
          status: reusable.status,
          verificationStatus: reusable.status,
          order: reusable,
        },
      };
    }
  }

  const amountInr = plan.amountInr;
  const amountPaise = Math.round(amountInr * 100);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(
    nowMs + (safeMethod === 'upi' ? DIRECT_UPI_TTL_MS : FRONT_DESK_TTL_MS)
  ).toISOString();
  const initialStatus: BackendOrderStatus = safeMethod === 'upi' ? 'initiated' : 'pending_verification';

  const orderId = `ord_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const paymentId = `pay_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const transactionRef = `GR${nowMs.toString(36).toUpperCase()}${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const safeName = sanitizeShortText(memberName, 80) || 'Valued Member';
  const safeContact = sanitizeShortText(memberContact, 160);
  const upiDescription =
    upiConfig && upiConfig.enabled
      ? sanitizeShortText(`${upiConfig.description} - ${plan.tierName}`, 80)
      : '';
  const upiUri =
    safeMethod === 'upi' && upiConfig?.enabled && isValidUpiId(upiConfig.upiId)
      ? buildUpiPaymentUri({
          upiId: upiConfig.upiId,
          beneficiaryName: upiConfig.beneficiaryName,
          amountInr,
          transactionRef,
          description: upiDescription,
        })
      : undefined;

  const orderDocPayload = stripUndefinedFields({
    orderId,
    paymentId,
    transactionRef,
    upiId: safeMethod === 'upi' && upiConfig?.enabled ? upiConfig.upiId : undefined,
    beneficiaryName: safeMethod === 'upi' && upiConfig?.enabled ? upiConfig.beneficiaryName : undefined,
    expiresAtIso,
    uid: targetUid,
    memberName: safeName,
    memberContact: safeContact,
    planId: sanitizeShortText(plan.planId, 64),
    planName: sanitizeShortText(plan.tierName, 120),
    durationLabel: sanitizeShortText(plan.durationLabel, 64),
    priceDisplay: sanitizeShortText(plan.priceDisplay, 64),
    amountInr,
    currency: 'INR',
    paymentMethod: safeMethod,
    autoPayConsent: Boolean(autoPayConsent),
    status: initialStatus,
    source: safeMethod === 'front_desk' ? 'staff_offline' : 'online_checkout',
    createdAtIso: nowIso,
    branchId: branchId ? sanitizeShortText(branchId, 128) : undefined,
    createdAt: SERVER_TIMESTAMP,
    updatedAt: SERVER_TIMESTAMP,
  });

  const auditId = `aud_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const writes: FirestoreCommitWrite[] = [
    buildSetWrite('membershipOrders', orderId, orderDocPayload, { exists: false }),
    buildSetWrite(
      'paymentAuditLogs',
      auditId,
      stripUndefinedFields({
        auditId,
        action: safeMethod === 'upi' ? 'upi_intent_initiated' : 'pending_order_verified',
        orderId,
        paymentId,
        uid: targetUid,
        memberName: safeName,
        amountInr,
        paymentMethod: safeMethod,
        referenceNumber: transactionRef,
        paymentDateIso: nowIso.slice(0, 10),
        performedByUid: actor.uid,
        performedByName: safeName,
        performedByRole: actor.role || 'member',
        reason:
          safeMethod === 'upi'
            ? 'Direct UPI payment attempt initiated'
            : 'Front-desk payment order created',
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      }),
      { exists: false }
    ),
  ];

  // Fix: only write audit for upi_intent_initiated; front-desk creation is handled below without misleading action
  if (safeMethod !== 'upi') {
    writes.pop();
  }

  // Mark membership pending_verification only if no active/expiring_soon pass currently exists
  const memStatus = existingMemDoc?.data?.status as MembershipLifecycleStatus | undefined;
  const memExpiryMs = Number(existingMemDoc?.data?.expiryAtMs || 0);
  const hasUnexpired =
    (memStatus === 'active' || memStatus === 'expiring_soon') &&
    (memExpiryMs <= 0 || memExpiryMs > nowMs);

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
    paymentId,
    transactionRef,
    upiId: safeMethod === 'upi' && upiConfig?.enabled ? upiConfig.upiId : undefined,
    beneficiaryName: safeMethod === 'upi' && upiConfig?.enabled ? upiConfig.beneficiaryName : undefined,
    expiresAtIso,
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
    status: initialStatus,
    source: safeMethod === 'front_desk' ? 'staff_offline' : 'online_checkout',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    statusCode: 200,
    body: {
      success: true,
      persistedInFirestore: true,
      deduplicated: false,
      orderId,
      paymentId,
      transactionRef,
      upiId: orderRecord.upiId,
      beneficiaryName: orderRecord.beneficiaryName,
      description: upiDescription || upiConfig?.description || 'GYM REVOLUTION Membership',
      upiUri,
      amount: amountPaise,
      amountInr,
      currency: 'INR',
      planId: plan.planId,
      planName: plan.tierName,
      durationLabel: plan.durationLabel,
      createdAtIso: nowIso,
      expiresAtIso,
      status: initialStatus,
      verificationStatus: initialStatus,
      order: orderRecord,
    },
  };
}

export async function markUpiAwaitingSubmissionPersistent(params: {
  actor: VerifiedActorContext;
  orderId: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor, orderId } = params;
  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }

  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  if (!orderDoc) {
    return { statusCode: 404, body: { success: false, error: 'Payment order not found.' } };
  }
  const order = mapOrderDocToRecord(orderDoc);
  const isStaff = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);
  if (!isStaff && order.uid !== actor.uid) {
    return { statusCode: 403, body: { success: false, error: 'Order does not belong to authenticated user.' } };
  }

  const nowIso = new Date().toISOString();
  if (isOrderExpiredBeforeSubmission(order)) {
    await fsCommit(
      [
        buildUpdateWrite(
          'membershipOrders',
          safeOrderId,
          {
            status: 'expired',
            failureReason: 'Payment attempt expired before UTR submission.',
            updatedAt: SERVER_TIMESTAMP,
          },
          orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
        ),
      ],
      actor.idToken
    ).catch(() => undefined);
    return {
      statusCode: 409,
      body: {
        success: false,
        status: 'expired',
        errorCode: 'ORDER_EXPIRED',
        error: 'This UPI payment attempt has expired. Please start a fresh payment.',
      },
    };
  }

  if (order.status !== 'initiated') {
    return {
      statusCode: 200,
      body: {
        success: true,
        status: order.status,
        order,
      },
    };
  }

  await fsCommit(
    [
      buildUpdateWrite(
        'membershipOrders',
        safeOrderId,
        {
          status: 'awaiting_member_submission',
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
      status: 'awaiting_member_submission',
      order: {
        ...order,
        status: 'awaiting_member_submission',
        updatedAt: nowIso,
      },
    },
  };
}

export async function cancelUpiOrderPersistent(params: {
  actor: VerifiedActorContext;
  orderId: string;
  reason?: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor, orderId, reason } = params;
  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }

  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  if (!orderDoc) {
    return { statusCode: 404, body: { success: false, error: 'Payment order not found.' } };
  }
  const order = mapOrderDocToRecord(orderDoc);
  const isStaff = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);
  if (!isStaff && order.uid !== actor.uid) {
    return { statusCode: 403, body: { success: false, error: 'Order does not belong to authenticated user.' } };
  }

  if (!canTransitionOrderStatus(order.status, 'cancelled')) {
    return {
      statusCode: 409,
      body: {
        success: false,
        error: `Cannot cancel a payment already in "${order.status}" status.`,
      },
    };
  }

  const nowIso = new Date().toISOString();
  const safeReason = sanitizeShortText(reason, 240) || 'Cancelled by member during UPI checkout';
  const auditId = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  await fsCommit(
    [
      buildUpdateWrite(
        'membershipOrders',
        safeOrderId,
        stripUndefinedFields({
          status: 'cancelled',
          failureReason: safeReason,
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
          paymentId: order.paymentId,
          uid: order.uid,
          memberName: sanitizeShortText(order.memberName, 80) || 'Member',
          amountInr: order.amountInr,
          paymentMethod: order.paymentMethod,
          referenceNumber: order.referenceNumber || order.transactionRef,
          paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
          performedByUid: actor.uid,
          performedByName: sanitizeShortText(order.memberName, 80) || actor.role || 'Member',
          performedByRole: isStaff ? actor.role : 'member',
          reason: safeReason,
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
      status: 'cancelled',
      order: {
        ...order,
        status: 'cancelled',
        failureReason: safeReason,
        updatedAt: nowIso,
      },
    },
  };
}

export async function submitUpiPaymentProofPersistent(params: {
  actor: VerifiedActorContext;
  orderId: string;
  referenceNumber: string;
  notes?: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor, orderId, referenceNumber, notes } = params;
  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }

  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const safeRef = sanitizeShortText(referenceNumber, 120);
  const safeNotes = sanitizeShortText(notes, 240);

  if (!isValidUpiUtr(safeRef)) {
    return {
      statusCode: 400,
      body: {
        success: false,
        errorCode: 'INVALID_UTR',
        error: 'Enter a valid 6–40 character UPI UTR / transaction reference ID from your UPI app.',
      },
    };
  }

  const orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  if (!orderDoc) {
    return { statusCode: 404, body: { success: false, error: 'Payment order not found.' } };
  }
  const order = mapOrderDocToRecord(orderDoc);
  const isStaff = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);
  if (!isStaff && order.uid !== actor.uid) {
    return { statusCode: 403, body: { success: false, error: 'Order does not belong to the authenticated member.' } };
  }
  if (order.status === 'verified') {
    return {
      statusCode: 200,
      body: {
        success: true,
        alreadyVerified: true,
        status: 'verified',
        orderId: safeOrderId,
        paymentId: order.paymentId,
        transactionRef: order.transactionRef,
        referenceNumber: order.referenceNumber,
        order,
      },
    };
  }

  if (isOrderExpiredBeforeSubmission(order)) {
    await fsCommit(
      [
        buildUpdateWrite(
          'membershipOrders',
          safeOrderId,
          {
            status: 'expired',
            failureReason: 'Payment window expired before UTR reference submission.',
            updatedAt: SERVER_TIMESTAMP,
          },
          orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
        ),
      ],
      actor.idToken
    ).catch(() => undefined);
    return {
      statusCode: 409,
      body: {
        success: false,
        errorCode: 'ORDER_EXPIRED',
        error: 'This Direct UPI payment request expired. Please start a fresh payment attempt.',
      },
    };
  }

  if (!canTransitionOrderStatus(order.status, 'pending_verification')) {
    return {
      statusCode: 409,
      body: { success: false, error: `Cannot submit UPI reference for an order in "${order.status}" status.` },
    };
  }

  const lockKey = normalizePaymentReferenceKey(safeRef);
  if (lockKey && isStaff) {
    const existingLock = await fsGetDoc<Record<string, any>>('paymentReferenceLocks', lockKey, actor.idToken).catch(() => null);
    if (existingLock && existingLock.data?.orderId !== safeOrderId) {
      return {
        statusCode: 409,
        body: {
          success: false,
          errorCode: 'DUPLICATE_REFERENCE',
          error: `UTR "${safeRef}" is already linked to another payment record.`,
        },
      };
    }
  }

  const nowIso = new Date().toISOString();
  const auditId = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  await fsCommit(
    [
      buildUpdateWrite(
        'membershipOrders',
        safeOrderId,
        stripUndefinedFields({
          status: 'pending_verification',
          referenceNumber: safeRef,
          upiSubmittedAtIso: nowIso,
          notes: safeNotes || 'Member submitted UPI UTR; awaiting staff verification',
          updatedAt: SERVER_TIMESTAMP,
        }),
        orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
      ),
      buildSetWrite(
        'paymentAuditLogs',
        auditId,
        stripUndefinedFields({
          auditId,
          action: 'upi_proof_submitted',
          orderId: safeOrderId,
          paymentId: order.paymentId,
          uid: order.uid,
          memberName: sanitizeShortText(order.memberName, 80) || 'Member',
          amountInr: order.amountInr,
          paymentMethod: order.paymentMethod,
          referenceNumber: safeRef,
          paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
          performedByUid: actor.uid,
          performedByName: sanitizeShortText(order.memberName, 80) || actor.role || 'Member',
          performedByRole: isStaff ? actor.role : 'member',
          reason: 'Member submitted Direct UPI UTR reference for verification',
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
      status: 'pending_verification',
      orderId: safeOrderId,
      paymentId: order.paymentId,
      transactionRef: order.transactionRef,
      referenceNumber: safeRef,
      upiSubmittedAtIso: nowIso,
      order: {
        ...order,
        status: 'pending_verification',
        referenceNumber: safeRef,
        upiSubmittedAtIso: nowIso,
        updatedAt: nowIso,
      },
      message:
        'UPI transaction reference recorded. Staff will verify the credit in the club bank account and activate your membership.',
    },
  };
}

export async function getOrderStatusPersistent(params: {
  actor: VerifiedActorContext;
  orderId: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor, orderId } = params;
  if (!actor.idToken) {
    return { statusCode: 401, body: { exists: false, isVerified: false, error: 'Firebase session token required.' } };
  }
  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  if (!orderDoc) {
    return {
      statusCode: 404,
      body: { exists: false, message: 'Order not found in persistent ledger.' },
    };
  }
  let order = mapOrderDocToRecord(orderDoc);
  const isStaff = isStaffRole(actor.role, ['owner', 'manager', 'receptionist']);
  if (!isStaff && order.uid !== actor.uid) {
    return { statusCode: 403, body: { exists: false, isVerified: false, error: 'Unauthorized order access.' } };
  }

  if (isOrderExpiredBeforeSubmission(order)) {
    const nowIso = new Date().toISOString();
    await fsCommit(
      [
        buildUpdateWrite(
          'membershipOrders',
          safeOrderId,
          {
            status: 'expired',
            failureReason: 'Payment attempt expired before UTR submission.',
            updatedAt: SERVER_TIMESTAMP,
          },
          orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
        ),
      ],
      actor.idToken
    ).catch(() => undefined);
    order = {
      ...order,
      status: 'expired',
      failureReason: 'Payment attempt expired before UTR submission.',
      updatedAt: nowIso,
    };
  }

  const upiConfig = order.paymentMethod === 'upi' ? await getUpiConfigPersistent(actor.idToken) : null;
  const upiUri =
    order.paymentMethod === 'upi' && (order.upiId || upiConfig?.upiId) && order.transactionRef
      ? buildUpiPaymentUri({
          upiId: order.upiId || upiConfig?.upiId || '',
          beneficiaryName: order.beneficiaryName || upiConfig?.beneficiaryName || 'GYM REVOLUTION',
          amountInr: order.amountInr,
          transactionRef: order.transactionRef,
          description: upiConfig?.description || `${order.planName} Membership`,
        })
      : undefined;

  let payment: BackendPaymentRecord | null = null;
  if (order.paymentId && isValidFirestoreDocId(order.paymentId)) {
    const payDoc = await fsGetDoc<Record<string, any>>(
      'payments',
      order.paymentId,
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
      order,
      payment,
      upiUri,
      isVerified: order.status === 'verified',
    },
  };
}

export async function fetchPaymentLedgerPersistent(params: {
  actor: VerifiedActorContext;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { actor } = params;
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
  decision?: 'verified' | 'rejected' | 'cancelled';
  rejectedReason?: string;
  referenceNumber?: string;
  notes?: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const {
    actor,
    actorName,
    orderId,
    decision = 'verified',
    rejectedReason,
    referenceNumber,
    notes,
  } = params;

  if (!actor.idToken) {
    return { statusCode: 401, body: { success: false, error: 'Firebase session token required.' } };
  }

  const safeOrderId = assertValidDocId(orderId, 'orderId');
  const orderDoc = await fsGetDoc<Record<string, any>>('membershipOrders', safeOrderId, actor.idToken);
  if (!orderDoc) {
    return { statusCode: 404, body: { success: false, error: `Order "${safeOrderId}" not found.` } };
  }
  let order = mapOrderDocToRecord(orderDoc);
  if (!canActorAccessBranch(actor, order.branchId)) {
    return { statusCode: 403, body: { success: false, errorCode: 'BRANCH_ACCESS_DENIED', error: 'Access denied for target branch.' } };
  }

  const nowIso = new Date().toISOString();
  const safeNotes = sanitizeShortText(notes, 240);
  const safeRejectReason = sanitizeShortText(rejectedReason || notes, 240);
  const staffDisplayName = sanitizeShortText(actorName, 80) || actor.role;

  if (isOrderExpiredBeforeSubmission(order)) {
    await fsCommit(
      [
        buildUpdateWrite(
          'membershipOrders',
          safeOrderId,
          {
            status: 'expired',
            failureReason: 'Payment attempt expired before completion.',
            updatedAt: SERVER_TIMESTAMP,
          },
          orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
        ),
      ],
      actor.idToken
    ).catch(() => undefined);
    return {
      statusCode: 409,
      body: {
        success: false,
        errorCode: 'ORDER_EXPIRED',
        error: 'Cannot verify or modify an expired Direct UPI payment attempt.',
      },
    };
  }

  if (decision === 'rejected') {
    if (!canTransitionOrderStatus(order.status, 'rejected')) {
      return {
        statusCode: 409,
        body: { success: false, error: `Cannot reject order in "${order.status}" status.` },
      };
    }
    const auditId = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const reasonText = safeRejectReason || 'Payment not verified against club bank statement';
    await fsCommit(
      [
        buildUpdateWrite(
          'membershipOrders',
          safeOrderId,
          stripUndefinedFields({
            status: 'rejected',
            rejectedByUid: actor.uid,
            rejectedByName: staffDisplayName,
            rejectedAtIso: nowIso,
            rejectedReason: reasonText,
            failureReason: reasonText,
            verificationNotes: safeNotes || undefined,
            notes: safeNotes || order.notes || undefined,
            updatedAt: SERVER_TIMESTAMP,
          }),
          orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
        ),
        buildSetWrite(
          'paymentAuditLogs',
          auditId,
          stripUndefinedFields({
            auditId,
            action: 'payment_rejected',
            orderId: safeOrderId,
            paymentId: order.paymentId,
            uid: order.uid,
            memberName: sanitizeShortText(order.memberName, 80) || 'Member',
            amountInr: order.amountInr,
            paymentMethod: order.paymentMethod,
            referenceNumber: order.referenceNumber || order.transactionRef,
            paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
            performedByUid: actor.uid,
            performedByName: staffDisplayName,
            performedByRole: actor.role,
            reason: reasonText,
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
        order: {
          ...order,
          status: 'rejected',
          rejectedByUid: actor.uid,
          rejectedByName: staffDisplayName,
          rejectedAtIso: nowIso,
          rejectedReason: reasonText,
          failureReason: reasonText,
          verificationNotes: safeNotes || undefined,
          updatedAt: nowIso,
        },
      },
    };
  }

  if (decision === 'cancelled') {
    if (!canTransitionOrderStatus(order.status, 'cancelled')) {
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
            paymentId: order.paymentId,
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
    if (order.paymentId && isValidFirestoreDocId(order.paymentId)) {
      const pDoc = await fsGetDoc('payments', order.paymentId, actor.idToken).catch(() => null);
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

  if (!canTransitionOrderStatus(order.status, 'verified')) {
    return {
      statusCode: 409,
      body: { success: false, error: `Cannot verify an order in "${order.status}" status.` },
    };
  }

  const isDirectUpiOnlineOrder = order.paymentMethod === 'upi' && order.source !== 'staff_offline';
  const source: 'online_checkout' | 'staff_offline' = isDirectUpiOnlineOrder ? 'online_checkout' : 'staff_offline';
  const verificationMethod: BackendPaymentRecord['verificationMethod'] = isDirectUpiOnlineOrder
    ? 'direct_upi_staff_verified'
    : 'staff_offline_counter';

  const paymentId =
    order.paymentId && order.paymentId !== safeOrderId && isValidFirestoreDocId(order.paymentId)
      ? order.paymentId
      : isDirectUpiOnlineOrder
      ? `pay_upi_${deterministicShortHash(safeOrderId)}`
      : `pay_desk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  const suppliedRef = sanitizeShortText(referenceNumber, 120);
  const effectiveRef = suppliedRef || sanitizeShortText(order.referenceNumber, 120) || '';
  if (isDirectUpiOnlineOrder && effectiveRef.length < 6) {
    return {
      statusCode: 400,
      body: {
        success: false,
        errorCode: 'UTR_REQUIRED',
        error:
          'Enter the verified UPI UTR / bank reference (minimum 6 characters) before confirming this Direct UPI payment.',
      },
    };
  }

  const safeRef = effectiveRef || paymentId;
  const lockKey = effectiveRef ? normalizePaymentReferenceKey(effectiveRef) : '';
  let lockExistsForOrder = false;
  if (lockKey) {
    const existingLock = await fsGetDoc<Record<string, any>>('paymentReferenceLocks', lockKey, actor.idToken).catch(() => null);
    if (existingLock) {
      if (existingLock.data?.orderId === safeOrderId) {
        lockExistsForOrder = true;
      } else {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'DUPLICATE_REFERENCE',
            error: `Duplicate reference prevented: "${effectiveRef}" is already recorded on another payment.`,
          },
        };
      }
    }
  }

  const receiptNumber = order.receiptNumber || makeReceiptNumber(paymentId);

  const [existingMemDoc, existingPayDoc, plan] = await Promise.all([
    fsGetDoc<Record<string, any>>('memberships', order.uid, actor.idToken),
    fsGetDoc<Record<string, any>>('payments', paymentId, actor.idToken),
    getCanonicalPlan(order.planId, actor.idToken),
  ]);

  if (
    isDirectUpiOnlineOrder &&
    !order.isBalanceSettlement &&
    plan &&
    plan.amountInr > 0 &&
    (!Number.isFinite(order.amountInr) || order.amountInr <= 0 || order.amountInr < plan.amountInr)
  ) {
    return {
      statusCode: 409,
      body: {
        success: false,
        errorCode: 'AMOUNT_MISMATCH',
        error: `Order amount (₹${Number(order.amountInr || 0).toLocaleString('en-IN')}) does not match the canonical plan price (₹${plan.amountInr.toLocaleString('en-IN')}) for ${plan.tierName}. Verification blocked.`,
      },
    };
  }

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
        paymentId,
        referenceNumber: safeRef,
        receiptNumber,
        verifiedByUid: actor.uid,
        verifiedByName: staffDisplayName,
        verifiedByRole: actor.role,
        verifiedAtIso: nowIso,
        verificationNotes: safeNotes || undefined,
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
        action: isDirectUpiOnlineOrder ? 'online_payment_verified' : 'pending_order_verified',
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
        reason: isDirectUpiOnlineOrder
          ? 'Direct UPI payment verified by staff'
          : 'Front-desk pending order verified',
        notes: safeNotes || undefined,
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      }),
      { exists: false }
    ),
  ];

  // Lock UTR / front-desk reference atomically when supplied
  if (lockKey && !lockExistsForOrder) {
    writes.push(
      buildSetWrite(
        'paymentReferenceLocks',
        lockKey,
        {
          refKey: lockKey,
          referenceNumber: effectiveRef,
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

  let payRecord: BackendPaymentRecord;
  if (!existingPayDoc) {
    payRecord = {
      paymentId,
      orderId: safeOrderId,
      transactionRef: order.transactionRef,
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
      verifiedByUid: actor.uid,
      verifiedByName: staffDisplayName,
      verifiedByRole: actor.role,
      verifiedAtIso: nowIso,
      verificationMethod,
      source,
      notes: safeNotes || undefined,
      branchId: order.branchId,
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
          currency: 'INR',
          status: 'captured',
          method: order.paymentMethod,
          paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
          referenceNumber: safeRef,
          transactionRef: order.transactionRef || undefined,
          receiptNumber,
          recordedByUid: actor.uid,
          recordedByName: staffDisplayName,
          recordedByRole: actor.role,
          verifiedByUid: actor.uid,
          verifiedByName: staffDisplayName,
          verifiedByRole: actor.role,
          verifiedAtIso: nowIso,
          verificationMethod,
          source,
          notes: safeNotes || undefined,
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
        paymentId,
        receiptNumber,
        referenceNumber: safeRef,
        verifiedByUid: actor.uid,
        verifiedByName: staffDisplayName,
        verifiedByRole: actor.role,
        verifiedAtIso: nowIso,
        verificationNotes: safeNotes || undefined,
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
    currency: 'INR',
    paymentMethod: safeMethod,
    autoPayConsent: false,
    status: 'verified',
    paymentId,
    paymentDateIso: safeDateIso,
    referenceNumber: safeRef || receiptNumber,
    receiptNumber,
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    verifiedByUid: actor.uid,
    verifiedByName: staffName,
    verifiedByRole: actor.role,
    verifiedAtIso: nowIso,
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
    currency: 'INR',
    status: 'captured',
    method: safeMethod,
    paymentDateIso: safeDateIso,
    referenceNumber: safeRef || receiptNumber,
    receiptNumber,
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    verifiedByUid: actor.uid,
    verifiedByName: staffName,
    verifiedByRole: actor.role,
    verifiedAtIso: nowIso,
    verificationMethod: 'staff_offline_counter',
    source: 'staff_offline',
    notes: safeNotes || undefined,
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
    paymentId,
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
    paymentDateIso: safeDateIso,
    referenceNumber: safeRef || receiptNumber,
    receiptNumber,
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    verifiedByUid: actor.uid,
    verifiedByName: staffName,
    verifiedByRole: actor.role,
    verifiedAtIso: nowIso,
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
    verifiedByUid: actor.uid,
    verifiedByName: staffName,
    verifiedByRole: actor.role,
    verifiedAtIso: nowIso,
    verificationMethod: 'staff_offline_counter',
    source: 'staff_offline',
    notes: safeNotes || undefined,
    branchId,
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
  if (
    order.status === 'initiated' ||
    order.status === 'awaiting_member_submission' ||
    order.status === 'pending_verification' ||
    order.status === 'rejected' ||
    order.status === 'failed' ||
    order.status === 'cancelled' ||
    order.status === 'expired'
  ) {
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

  const targetParentPayId = sanitizeShortText(parentPaymentId, 128) || order.paymentId || safeOrderId;
  const adjustmentPaymentId = defaultAdjId;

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
      adjustmentPaymentId,
      stripUndefinedFields({
        paymentId: adjustmentPaymentId,
        orderId: safeOrderId,
        uid: order.uid,
        memberName: sanitizeShortText(order.memberName, 80) || 'Member',
        planId: order.planId,
        planName: order.planName,
        amountInr: signedAmount,
        currency: 'INR',
        status: adjStatus,
        method: order.paymentMethod,
        paymentDateIso: nowIso.slice(0, 10),
        referenceNumber: adjustmentPaymentId,
        transactionRef: order.transactionRef || undefined,
        receiptNumber: makeReceiptNumber(adjustmentPaymentId),
        recordedByUid: actor.uid,
        recordedByName: staffName,
        recordedByRole: actor.role,
        verifiedByUid: actor.uid,
        verifiedByName: staffName,
        verifiedByRole: actor.role,
        verifiedAtIso: nowIso,
        verificationMethod: 'staff_offline_counter',
        source: 'refund_adjustment',
        parentPaymentId: isValidFirestoreDocId(targetParentPayId) ? targetParentPayId : safeOrderId,
        adjustmentType,
        reason: safeReason,
        notes: safeNotes || undefined,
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
        paymentId: adjustmentPaymentId,
        uid: order.uid,
        memberName: sanitizeShortText(order.memberName, 80) || 'Member',
        amountInr: signedAmount,
        paymentMethod: order.paymentMethod,
        referenceNumber: adjustmentPaymentId,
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
    paymentId: adjustmentPaymentId,
    orderId: safeOrderId,
    transactionRef: order.transactionRef,
    uid: order.uid,
    memberName: order.memberName,
    planId: order.planId,
    planName: order.planName,
    amountInr: signedAmount,
    currency: 'INR',
    status: adjStatus,
    method: order.paymentMethod,
    paymentDateIso: nowIso.slice(0, 10),
    referenceNumber: adjustmentPaymentId,
    receiptNumber: makeReceiptNumber(adjustmentPaymentId),
    recordedByUid: actor.uid,
    recordedByName: staffName,
    recordedByRole: actor.role,
    verifiedByUid: actor.uid,
    verifiedByName: staffName,
    verifiedByRole: actor.role,
    verifiedAtIso: nowIso,
    verificationMethod: 'staff_offline_counter',
    source: 'refund_adjustment',
    parentPaymentId: targetParentPayId,
    adjustmentType,
    reason: safeReason,
    notes: safeNotes || undefined,
    branchId: order.branchId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const auditRecord: BackendPaymentAuditRecord = {
    auditId,
    action: isRefund ? 'refund_recorded' : 'adjustment_recorded',
    orderId: safeOrderId,
    paymentId: adjustmentPaymentId,
    uid: order.uid,
    memberName: order.memberName,
    amountInr: signedAmount,
    paymentMethod: order.paymentMethod,
    referenceNumber: adjustmentPaymentId,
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
