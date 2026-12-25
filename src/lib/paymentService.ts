/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { fetchWithTimeout } from './apiClient';
import {
  DEFAULT_GYM_TIMEZONE,
  evaluateEffectiveMembershipStatus,
  recordFailedRenewalPaymentApi,
} from './membershipLifecycleService';
import {
  MembershipLifecycleStatus,
  MembershipOrder,
  MembershipOrderStatus,
  PaymentAdjustmentType,
  PaymentAuditRecord,
  PaymentMethodType,
  PaymentQrDisplayMode,
  PaymentTransactionRecord,
  SelectedMembershipPlan,
  StaffPortalRole,
  UpiPaymentSettings,
} from '../types/platform';

export const OPEN_DIRECT_UPI_STATUSES: MembershipOrderStatus[] = [
  'initiated',
  'awaiting_member_submission',
  'pending_verification',
];

export function isOpenOrderStatus(status?: string): boolean {
  return (
    status === 'initiated' ||
    status === 'awaiting_member_submission' ||
    status === 'pending_verification'
  );
}

export function normalizeOrderStatus(raw: unknown): MembershipOrderStatus {
  const st = typeof raw === 'string' ? raw.trim() : '';
  switch (st) {
    case 'initiated':
    case 'awaiting_member_submission':
    case 'pending_verification':
    case 'verified':
    case 'rejected':
    case 'cancelled':
    case 'expired':
    case 'failed':
    case 'refunded':
      return st;
    default:
      return 'pending_verification';
  }
}

export function formatOrderStatusLabel(status?: string): string {
  switch (status) {
    case 'initiated':
      return 'Initiated';
    case 'awaiting_member_submission':
      return 'Awaiting Member Submission';
    case 'pending_verification':
      return 'Pending Verification';
    case 'verified':
      return 'Verified';
    case 'rejected':
      return 'Rejected';
    case 'cancelled':
      return 'Cancelled';
    case 'expired':
      return 'Expired';
    case 'refunded':
      return 'Refunded';
    case 'failed':
      return 'Failed';
    default:
      return (status || 'Pending').replace(/_/g, ' ');
  }
}

export type CheckoutPaymentMethod = 'upi' | 'front_desk';

export interface UpiGatewayCapabilityConfig {
  gatewayLabel: string;
  upiSupported: boolean;
  upiApps: string[];
  dynamicQrSupported: boolean;
  frontDeskSupported: boolean;
}

export function getUpiCapabilities(): UpiGatewayCapabilityConfig {
  return {
    gatewayLabel: 'Direct Bank-to-Bank UPI (Zero-Fee Verified Transfer)',
    upiSupported: true,
    upiApps: ['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI', 'CRED UPI'],
    dynamicQrSupported: true,
    frontDeskSupported: true,
  };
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

export function buildAppSpecificUpiUri(
  app: 'gpay' | 'phonepe' | 'paytm' | 'bhim' | 'generic',
  params: {
    upiId: string;
    beneficiaryName: string;
    amountInr: number;
    transactionRef: string;
    description: string;
  }
): string {
  const baseUri = buildUpiPaymentUri(params);
  switch (app) {
    case 'gpay':
      return baseUri.replace('upi://pay', 'tez://upi/pay');
    case 'phonepe':
      return baseUri.replace('upi://pay', 'phonepe://pay');
    case 'paytm':
      return baseUri.replace('upi://pay', 'paytmmp://pay');
    case 'bhim':
      return baseUri.replace('upi://pay', 'bhim://upi/pay');
    default:
      return baseUri;
  }
}

export const DEFAULT_UPI_PAYMENT_SETTINGS: UpiPaymentSettings = {
  settingId: 'upiConfig',
  enabled: false,
  upiId: '',
  beneficiaryName: 'GYM REVOLUTION',
  description: 'GYM REVOLUTION Membership',
  qrDisplayMode: 'blank',
  paymentQrImageUrl: '',
  paymentQrStoragePath: '',
  paymentQrLabel: '',
};

export function sanitizePaymentQrUrl(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 500) : '';
  if (!s) return '';
  if (s.startsWith('/api/media/') || s.startsWith('https://')) {
    return s;
  }
  return '';
}

export function resolveEffectivePaymentQrMode(
  cfg: Partial<UpiPaymentSettings> | null | undefined
): PaymentQrDisplayMode {
  if (!cfg) return 'blank';
  const qrUrl = sanitizePaymentQrUrl(cfg.paymentQrImageUrl);
  const validUpi = isValidUpiId(String(cfg.upiId || ''));
  if (cfg.qrDisplayMode === 'blank') return 'blank';
  if (cfg.qrDisplayMode === 'uploaded') return qrUrl ? 'uploaded' : validUpi ? 'dynamic' : 'blank';
  if (cfg.qrDisplayMode === 'dynamic') return validUpi ? 'dynamic' : qrUrl ? 'uploaded' : 'blank';
  if (qrUrl) return 'uploaded';
  if (validUpi) return 'dynamic';
  return 'blank';
}

export function isUpiCheckoutEnabled(
  cfg: Partial<UpiPaymentSettings> | null | undefined
): boolean {
  if (!cfg || !cfg.enabled) return false;
  const qrUrl = sanitizePaymentQrUrl(cfg.paymentQrImageUrl);
  const validUpi = isValidUpiId(String(cfg.upiId || ''));
  return validUpi || qrUrl.length >= 8;
}

export function normalizeUpiPaymentSettings(
  data: Record<string, unknown> | null | undefined
): UpiPaymentSettings {
  if (!data) return { ...DEFAULT_UPI_PAYMENT_SETTINGS };
  const upiId = typeof data.upiId === 'string' ? data.upiId.trim().slice(0, 100) : '';
  const beneficiaryName =
    typeof data.beneficiaryName === 'string' && data.beneficiaryName.trim()
      ? data.beneficiaryName.trim().slice(0, 100)
      : 'GYM REVOLUTION';
  const description =
    typeof data.description === 'string' && data.description.trim()
      ? data.description.trim().slice(0, 120)
      : 'GYM REVOLUTION Membership';
  const paymentQrImageUrl = sanitizePaymentQrUrl(data.paymentQrImageUrl);
  const paymentQrStoragePath =
    typeof data.paymentQrStoragePath === 'string'
      ? data.paymentQrStoragePath.trim().slice(0, 160)
      : '';
  const paymentQrLabel =
    typeof data.paymentQrLabel === 'string' ? data.paymentQrLabel.trim().slice(0, 120) : '';
  const rawMode = typeof data.qrDisplayMode === 'string' ? data.qrDisplayMode.trim() : '';
  const qrDisplayMode: PaymentQrDisplayMode =
    rawMode === 'blank' || rawMode === 'uploaded' || rawMode === 'dynamic'
      ? rawMode
      : paymentQrImageUrl
      ? 'uploaded'
      : isValidUpiId(upiId)
      ? 'dynamic'
      : 'blank';
  const hasReceivableMethod = isValidUpiId(upiId) || paymentQrImageUrl.length >= 8;
  return {
    settingId: 'upiConfig',
    enabled: Boolean(data.enabled) && hasReceivableMethod,
    upiId,
    beneficiaryName,
    description,
    qrDisplayMode,
    paymentQrImageUrl,
    paymentQrStoragePath,
    paymentQrLabel,
    updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
    updatedByName: data.updatedByName ? String(data.updatedByName) : undefined,
    updatedAtIso: data.updatedAtIso ? String(data.updatedAtIso) : undefined,
  };
}

export interface DirectUpiOrderResponse {
  success: boolean;
  persistedInFirestore?: boolean;
  deduplicated?: boolean;
  orderId: string;
  paymentId: string;
  transactionRef: string;
  upiId?: string;
  beneficiaryName?: string;
  description?: string;
  upiUri?: string;
  amount: number;
  amountInr: number;
  currency: string;
  planId: string;
  planName: string;
  durationLabel: string;
  createdAtIso: string;
  expiresAtIso?: string;
  status?: MembershipOrderStatus;
  verificationStatus: MembershipOrderStatus;
  order?: MembershipOrder;
}

export interface SubmitUpiProofResponse {
  success: boolean;
  persistedInFirestore?: boolean;
  alreadyVerified?: boolean;
  status: string;
  orderId: string;
  paymentId: string;
  transactionRef?: string;
  referenceNumber?: string;
  upiSubmittedAtIso?: string;
  order?: MembershipOrder;
  message?: string;
  error?: string;
  errorCode?: string;
}

export function subscribeOwnerUpiConfig(
  onUpdate: (settings: UpiPaymentSettings, isLive: boolean) => void
): () => void {
  return onSnapshot(
    doc(db, 'gymSettings', 'upiConfig'),
    (snap) => {
      if (snap.exists()) {
        onUpdate(normalizeUpiPaymentSettings(snap.data() as Record<string, unknown>), true);
      } else {
        onUpdate({ ...DEFAULT_UPI_PAYMENT_SETTINGS }, false);
      }
    },
    () => {
      void fetchOwnerUpiConfig().then((cfg) => onUpdate(cfg, false));
    }
  );
}

export async function fetchOwnerUpiConfig(): Promise<UpiPaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'gymSettings', 'upiConfig'));
    if (snap.exists()) {
      return normalizeUpiPaymentSettings(snap.data() as Record<string, unknown>);
    }
  } catch {
    // Fallback to backend endpoint if Firestore client cache is cold
  }

  try {
    const res = await fetchWithTimeout<Record<string, unknown>>('/api/upi/config', {
      method: 'GET',
      timeoutMs: 6000,
    });
    if (res.ok && res.data) {
      return normalizeUpiPaymentSettings(res.data);
    }
  } catch {
    // Ignore transient network errors and return safe blank defaults
  }

  return { ...DEFAULT_UPI_PAYMENT_SETTINGS };
}

export async function saveOwnerUpiConfig(input: {
  enabled: boolean;
  upiId: string;
  beneficiaryName: string;
  description: string;
  qrDisplayMode?: PaymentQrDisplayMode;
  paymentQrImageUrl?: string;
  paymentQrStoragePath?: string;
  paymentQrLabel?: string;
  updatedBy: string;
  updatedByName: string;
}): Promise<UpiPaymentSettings> {
  const cleanUpiId = input.upiId.trim();
  const cleanBeneficiary = input.beneficiaryName.trim() || 'GYM REVOLUTION';
  const cleanDescription = input.description.trim() || 'GYM REVOLUTION Membership';
  const cleanQrUrl = sanitizePaymentQrUrl(input.paymentQrImageUrl);
  const cleanStoragePath = (input.paymentQrStoragePath || '').trim().slice(0, 160);
  const cleanQrLabel = (input.paymentQrLabel || '').trim().slice(0, 120);
  const resolvedMode: PaymentQrDisplayMode =
    input.qrDisplayMode === 'blank' ||
    input.qrDisplayMode === 'uploaded' ||
    input.qrDisplayMode === 'dynamic'
      ? input.qrDisplayMode
      : cleanQrUrl
      ? 'uploaded'
      : isValidUpiId(cleanUpiId)
      ? 'dynamic'
      : 'blank';

  if (input.enabled) {
    if (!isValidUpiId(cleanUpiId) && cleanQrUrl.length < 8) {
      throw new Error(
        'Upload a Payment Receiving QR image or enter a valid Business UPI ID before enabling online UPI/QR payments.'
      );
    }
    if (cleanBeneficiary.length < 2) {
      throw new Error(
        'Enter the registered beneficiary name (at least 2 characters) before enabling online UPI/QR payments.'
      );
    }
  }

  const nowIso = new Date().toISOString();
  const payload = {
    settingId: 'upiConfig' as const,
    enabled: Boolean(input.enabled),
    upiId: cleanUpiId.slice(0, 100),
    beneficiaryName: cleanBeneficiary.slice(0, 100),
    description: cleanDescription.slice(0, 120),
    qrDisplayMode: resolvedMode,
    paymentQrImageUrl: cleanQrUrl,
    paymentQrStoragePath: cleanStoragePath,
    paymentQrLabel: cleanQrLabel,
    updatedBy: input.updatedBy,
    updatedByName: input.updatedByName.slice(0, 80),
    updatedAtIso: nowIso,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'gymSettings', 'upiConfig'), payload, { merge: true });
    return {
      settingId: 'upiConfig',
      enabled: payload.enabled,
      upiId: payload.upiId,
      beneficiaryName: payload.beneficiaryName,
      description: payload.description,
      qrDisplayMode: payload.qrDisplayMode,
      paymentQrImageUrl: payload.paymentQrImageUrl,
      paymentQrStoragePath: payload.paymentQrStoragePath,
      paymentQrLabel: payload.paymentQrLabel,
      updatedBy: payload.updatedBy,
      updatedByName: payload.updatedByName,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'gymSettings/upiConfig');
  }
}

export async function createDirectUpiBackendOrder(input: {
  uid: string;
  planId: string;
  memberName: string;
  memberContact: string;
  paymentMethod: CheckoutPaymentMethod;
  autoPayConsent?: boolean;
  allowNewAttempt?: boolean;
  currentStatus?: MembershipLifecycleStatus;
  currentStartDateIso?: string;
  currentExpiryDateIso?: string;
}): Promise<DirectUpiOrderResponse> {
  const res = await fetchWithTimeout<DirectUpiOrderResponse & { error?: string; errorCode?: string }>(
    '/api/upi/create-payment',
    {
      method: 'POST',
      body: JSON.stringify(input),
      timeoutMs: 12000,
    }
  );

  if (!res.ok) {
    throw new Error(res.data?.error || res.errorMessage || `Payment order creation failed (HTTP ${res.status})`);
  }

  return res.data;
}

export async function markUpiAwaitingSubmissionOnBackend(input: {
  orderId: string;
  uid: string;
}): Promise<{ success: boolean; status?: MembershipOrderStatus; order?: MembershipOrder }> {
  const res = await fetchWithTimeout<{
    success: boolean;
    status?: MembershipOrderStatus;
    order?: MembershipOrder;
  }>('/api/upi/mark-awaiting', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 8000,
  });

  if (!res.ok) {
    return { success: false };
  }
  return res.data;
}

export async function cancelOrderOnBackend(input: {
  orderId: string;
  uid: string;
  reason?: string;
}): Promise<{ success: boolean; status?: MembershipOrderStatus; error?: string; order?: MembershipOrder }> {
  const res = await fetchWithTimeout<{
    success: boolean;
    status?: MembershipOrderStatus;
    error?: string;
    order?: MembershipOrder;
  }>('/api/upi/cancel', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 10000,
  });

  if (!res.ok) {
    return {
      success: false,
      error: res.data?.error || res.errorMessage || 'Unable to cancel payment request.',
    };
  }
  return res.data;
}

export async function submitUpiProofOnBackend(input: {
  orderId: string;
  referenceNumber: string;
  notes?: string;
  uid: string;
}): Promise<SubmitUpiProofResponse> {
  const res = await fetchWithTimeout<SubmitUpiProofResponse>('/api/upi/submit-proof', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 12000,
  });

  if (!res.ok) {
    throw new Error(res.data?.error || res.errorMessage || 'Unable to submit UPI transaction reference.');
  }

  return res.data;
}

export async function fetchBackendOrderStatus(orderId: string): Promise<{
  exists: boolean;
  order?: MembershipOrder;
  payment?: PaymentTransactionRecord;
  upiUri?: string;
  isVerified: boolean;
}> {
  const res = await fetchWithTimeout<any>(`/api/upi/status/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    timeoutMs: 8000,
  });
  if (!res.ok) {
    return { exists: false, isVerified: false };
  }
  return res.data;
}

export async function fetchServerPaymentsLedgerApi(actor?: {
  actorUid?: string;
  actorRole?: StaffPortalRole;
}): Promise<{
  success: boolean;
  orders?: any[];
  payments?: any[];
  auditLogs?: PaymentAuditRecord[];
  error?: string;
}> {
  const qs = new URLSearchParams();
  if (actor?.actorUid) qs.set('actorUid', actor.actorUid);
  if (actor?.actorRole) qs.set('actorRole', actor.actorRole);
  const res = await fetchWithTimeout<any>(`/api/payments/ledger${qs.toString() ? `?${qs.toString()}` : ''}`, {
    method: 'GET',
    headers: {
      ...(actor?.actorUid ? { 'x-actor-uid': actor.actorUid } : {}),
      ...(actor?.actorRole ? { 'x-actor-role': actor.actorRole } : {}),
    },
    timeoutMs: 12000,
  });
  if (!res.ok) {
    return { success: false, error: res.data?.error || res.errorMessage };
  }
  return res.data;
}

export async function verifyOnlineOrderWithBackendApi(input: {
  orderId: string;
  decision?: 'verified' | 'rejected' | 'cancelled';
  rejectedReason?: string;
  referenceNumber?: string;
  notes?: string;
  planId?: string;
  planName?: string;
  durationLabel?: string;
  priceDisplay?: string;
  amountInr?: number;
  memberName?: string;
  paymentMethod?: PaymentMethodType;
  paymentDateIso?: string;
  actorUid?: string;
  actorRole?: StaffPortalRole;
  actorName?: string;
}): Promise<{
  success: boolean;
  verified?: boolean;
  alreadyVerified?: boolean;
  persistedInFirestore?: boolean;
  paymentId?: string;
  receiptNumber?: string;
  startDateIso?: string;
  expiryDateIso?: string;
  expiryAtMs?: number;
  order?: any;
  payment?: any;
  audit?: PaymentAuditRecord;
  error?: string;
  errorCode?: string;
}> {
  const res = await fetchWithTimeout<any>('/api/payments/verify-online', {
    method: 'POST',
    headers: {
      ...(input.actorUid ? { 'x-actor-uid': input.actorUid } : {}),
      ...(input.actorRole ? { 'x-actor-role': input.actorRole } : {}),
    },
    body: JSON.stringify(input),
    timeoutMs: 12000,
  });
  if (!res.ok) {
    return {
      success: false,
      error: res.data?.error || res.errorMessage || 'Verification rejected.',
      errorCode: res.data?.errorCode,
    };
  }
  return res.data;
}

export async function recordOfflinePaymentOnBackendApi(input: {
  uid: string;
  memberName: string;
  memberContact?: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  paymentMethod: PaymentMethodType;
  paymentDateIso: string;
  referenceNumber?: string;
  notes?: string;
  activateMembership?: boolean;
  idempotencyKey?: string;
  actorUid?: string;
  actorRole?: StaffPortalRole;
  actorName?: string;
  branchId?: string;
}): Promise<{
  success: boolean;
  persistedInFirestore?: boolean;
  order?: any;
  payment?: any;
  audit?: PaymentAuditRecord;
  startDateIso?: string;
  expiryDateIso?: string;
  error?: string;
  errorCode?: string;
}> {
  const res = await fetchWithTimeout<any>('/api/payments/record-offline', {
    method: 'POST',
    headers: {
      ...(input.actorUid ? { 'x-actor-uid': input.actorUid } : {}),
      ...(input.actorRole ? { 'x-actor-role': input.actorRole } : {}),
    },
    body: JSON.stringify(input),
    timeoutMs: 12000,
  });
  if (!res.ok) {
    return {
      success: false,
      error: res.data?.error || res.errorMessage || 'Failed to record offline payment.',
      errorCode: res.data?.errorCode,
    };
  }
  return res.data;
}

export async function recordRefundOrAdjustmentOnBackendApi(input: {
  orderId: string;
  parentPaymentId?: string;
  uid?: string;
  memberName?: string;
  planId?: string;
  planName?: string;
  originalAmountInr?: number;
  paymentMethod?: PaymentMethodType;
  adjustmentType: PaymentAdjustmentType;
  amountInr: number;
  reason: string;
  notes?: string;
  idempotencyKey?: string;
  actorUid?: string;
  actorRole?: StaffPortalRole;
  actorName?: string;
  branchId?: string;
}): Promise<{
  success: boolean;
  persistedInFirestore?: boolean;
  order?: any;
  adjustmentPayment?: PaymentTransactionRecord;
  audit?: PaymentAuditRecord;
  isFullRefund?: boolean;
  totalRefundedInr?: number;
  error?: string;
  errorCode?: string;
}> {
  const res = await fetchWithTimeout<any>('/api/payments/refund-or-adjust', {
    method: 'POST',
    headers: {
      ...(input.actorUid ? { 'x-actor-uid': input.actorUid } : {}),
      ...(input.actorRole ? { 'x-actor-role': input.actorRole } : {}),
    },
    body: JSON.stringify(input),
    timeoutMs: 12000,
  });
  if (!res.ok) {
    return {
      success: false,
      error: res.data?.error || res.errorMessage || 'Failed to record refund or adjustment.',
      errorCode: res.data?.errorCode,
    };
  }
  return res.data;
}

export async function findExistingPendingOrder(
  uid: string,
  planId: string,
  paymentMethod?: CheckoutPaymentMethod
): Promise<MembershipOrder | null> {
  const ordersRef = collection(db, 'membershipOrders');
  const q = query(
    ordersRef,
    where('uid', '==', uid),
    where('planId', '==', planId),
    where('status', 'in', ['initiated', 'awaiting_member_submission', 'pending_verification'])
  );

  try {
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const nowMs = Date.now();
    const matched = snap.docs.find((d) => {
      const data = d.data();
      if (paymentMethod && data.paymentMethod !== paymentMethod) return false;
      const st = normalizeOrderStatus(data.status);
      if (
        (st === 'initiated' || st === 'awaiting_member_submission') &&
        typeof data.expiresAtIso === 'string' &&
        Date.parse(data.expiresAtIso) <= nowMs
      ) {
        return false;
      }
      return true;
    });
    if (!matched) return null;
    const data = matched.data();
    return {
      orderId: String(data.orderId || matched.id),
      uid: String(data.uid || uid),
      memberName: String(data.memberName || ''),
      memberContact: data.memberContact ? String(data.memberContact) : '',
      planId: String(data.planId || planId),
      planName: String(data.planName || ''),
      durationLabel: String(data.durationLabel || ''),
      priceDisplay: String(data.priceDisplay || ''),
      amountInr: Number(data.amountInr || 0),
      currency: 'INR',
      paymentMethod: (data.paymentMethod as CheckoutPaymentMethod) || 'front_desk',
      autoPayConsent: Boolean(data.autoPayConsent),
      status: normalizeOrderStatus(data.status),
      paymentId: data.paymentId ? String(data.paymentId) : undefined,
      transactionRef: data.transactionRef ? String(data.transactionRef) : undefined,
      upiId: data.upiId ? String(data.upiId) : undefined,
      beneficiaryName: data.beneficiaryName ? String(data.beneficiaryName) : undefined,
      upiSubmittedAtIso: data.upiSubmittedAtIso ? String(data.upiSubmittedAtIso) : undefined,
      expiresAtIso: data.expiresAtIso ? String(data.expiresAtIso) : undefined,
      referenceNumber: data.referenceNumber ? String(data.referenceNumber) : undefined,
      receiptNumber: data.receiptNumber ? String(data.receiptNumber) : undefined,
      notes: data.notes ? String(data.notes) : undefined,
      createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'membershipOrders');
  }
}

/**
 * Submits membership order:
 * Creates trusted server-validated order in Firestore with unique paymentId + transactionRef + UPI intent URI.
 */
export async function submitMembershipOrder(input: {
  uid: string;
  memberName: string;
  memberContact: string;
  plan: SelectedMembershipPlan;
  paymentMethod: CheckoutPaymentMethod;
  autoPayConsent: boolean;
  allowNewAttempt?: boolean;
}): Promise<{ order: MembershipOrder; deduplicated: boolean; directUpiDetails?: DirectUpiOrderResponse }> {
  const membershipRef = doc(db, 'memberships', input.uid);
  const existingMembershipSnap = await getDoc(membershipRef).catch(() => null);
  const existingMemData = existingMembershipSnap?.exists() ? existingMembershipSnap.data() : null;

  if (existingMemData?.status === 'suspended') {
    throw new Error(
      'Your membership is currently suspended. Please contact club management to reinstate it before renewing.'
    );
  }

  const effectiveExistingStatus = existingMemData
    ? evaluateEffectiveMembershipStatus({
        rawStatus: String(existingMemData.status || ''),
        expiryDateIso: existingMemData.expiryDateIso ? String(existingMemData.expiryDateIso) : undefined,
        expiryAtMs: typeof existingMemData.expiryAtMs === 'number' ? existingMemData.expiryAtMs : undefined,
        timezone: existingMemData.timezone ? String(existingMemData.timezone) : DEFAULT_GYM_TIMEZONE,
      })
    : 'inactive';

  const hasUnexpiredActiveMembership =
    effectiveExistingStatus === 'active' || effectiveExistingStatus === 'expiring_soon';

  if (!input.allowNewAttempt) {
    const existing = await findExistingPendingOrder(input.uid, input.plan.id, input.paymentMethod);
    if (existing) {
      return { order: existing, deduplicated: true };
    }
  }

  const safeName = input.memberName.trim().slice(0, 80);
  const safeContact = input.memberContact.trim().slice(0, 160);
  const safeAmount =
    Number.isFinite(input.plan.amountInr) && input.plan.amountInr >= 0 ? input.plan.amountInr : 0;

  let upiDetails: DirectUpiOrderResponse | undefined;
  let orderId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  let paymentId = `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  let transactionRef = `GR${Date.now().toString(36).toUpperCase()}`;

  try {
    upiDetails = await createDirectUpiBackendOrder({
      uid: input.uid,
      planId: input.plan.id,
      memberName: safeName,
      memberContact: safeContact,
      paymentMethod: input.paymentMethod,
      autoPayConsent: Boolean(input.autoPayConsent),
      allowNewAttempt: Boolean(input.allowNewAttempt),
      currentStatus: effectiveExistingStatus,
      currentStartDateIso: existingMemData?.startDateIso ? String(existingMemData.startDateIso) : undefined,
      currentExpiryDateIso: existingMemData?.expiryDateIso ? String(existingMemData.expiryDateIso) : undefined,
    });
    if (upiDetails?.orderId) {
      orderId = upiDetails.orderId;
      paymentId = upiDetails.paymentId || orderId;
      transactionRef = upiDetails.transactionRef || transactionRef;
    }
  } catch (serverErr: any) {
    if (input.paymentMethod === 'upi') {
      throw serverErr;
    }
    if (String(serverErr?.message || '').toLowerCase().includes('suspended')) {
      throw serverErr;
    }
    console.warn('[Front-Desk Order Fallback] Proceeding with Firestore direct record:', serverErr);
  }

  if (upiDetails?.persistedInFirestore) {
    const resolvedStatus = normalizeOrderStatus(
      upiDetails.status || upiDetails.verificationStatus || (input.paymentMethod === 'upi' ? 'initiated' : 'pending_verification')
    );
    return {
      deduplicated: Boolean(upiDetails.deduplicated),
      directUpiDetails: upiDetails,
      order: {
        orderId,
        uid: input.uid,
        memberName: safeName,
        memberContact: safeContact,
        planId: input.plan.id,
        planName: upiDetails.planName || input.plan.tierName,
        durationLabel: upiDetails.durationLabel || input.plan.durationLabel,
        priceDisplay: input.plan.priceDisplay,
        amountInr: upiDetails.amountInr ?? safeAmount,
        currency: 'INR',
        paymentMethod: input.paymentMethod,
        autoPayConsent: Boolean(input.autoPayConsent),
        status: resolvedStatus,
        paymentId,
        transactionRef,
        upiId: upiDetails.upiId,
        beneficiaryName: upiDetails.beneficiaryName,
        expiresAtIso: upiDetails.expiresAtIso,
        createdAtIso: upiDetails.createdAtIso || new Date().toISOString(),
      },
    };
  }

  const orderRef = doc(db, 'membershipOrders', orderId);
  try {
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();
    batch.set(orderRef, {
      orderId,
      paymentId,
      transactionRef,
      uid: input.uid,
      memberName: safeName,
      memberContact: safeContact,
      planId: input.plan.id.slice(0, 64),
      planName: input.plan.tierName.slice(0, 120),
      durationLabel: input.plan.durationLabel.slice(0, 64),
      priceDisplay: input.plan.priceDisplay.slice(0, 64),
      amountInr: safeAmount,
      paymentMethod: input.paymentMethod,
      autoPayConsent: Boolean(input.autoPayConsent),
      status: 'pending_verification',
      source: 'staff_offline',
      createdAtIso: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (!existingMembershipSnap?.exists()) {
      batch.set(membershipRef, {
        uid: input.uid,
        planId: input.plan.id.slice(0, 64),
        planName: input.plan.tierName.slice(0, 120),
        durationLabel: input.plan.durationLabel.slice(0, 64),
        priceDisplay: input.plan.priceDisplay.slice(0, 64),
        status: 'pending_verification',
        autoPayConsent: Boolean(input.autoPayConsent),
        timezone: DEFAULT_GYM_TIMEZONE,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (!hasUnexpiredActiveMembership) {
      batch.update(membershipRef, {
        planId: input.plan.id.slice(0, 64),
        planName: input.plan.tierName.slice(0, 120),
        durationLabel: input.plan.durationLabel.slice(0, 64),
        priceDisplay: input.plan.priceDisplay.slice(0, 64),
        status: 'pending_verification',
        autoPayConsent: Boolean(input.autoPayConsent),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      deduplicated: false,
      order: {
        orderId,
        uid: input.uid,
        memberName: safeName,
        memberContact: safeContact,
        planId: input.plan.id,
        planName: input.plan.tierName,
        durationLabel: input.plan.durationLabel,
        priceDisplay: input.plan.priceDisplay,
        amountInr: safeAmount,
        paymentMethod: input.paymentMethod,
        autoPayConsent: Boolean(input.autoPayConsent),
        status: 'pending_verification',
        paymentId,
        transactionRef,
        createdAtIso: nowIso,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `membershipOrders/${orderId}`);
  }
}

/**
 * Syncs a failed or cancelled payment status to Firestore order record without altering active/expired membership pass
 */
export async function markOrderFailedInFirestore(
  orderId: string,
  paymentId?: string,
  uid?: string,
  planId?: string,
  reason?: string
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      status: 'failed',
      failureReason: reason ? reason.slice(0, 240) : 'Payment cancelled or did not complete',
      updatedAt: serverTimestamp(),
    };
    if (paymentId) {
      payload.paymentId = paymentId;
    }
    await updateDoc(doc(db, 'membershipOrders', orderId), payload);
  } catch (err) {
    console.warn('[Order Failed Sync Warning]', err);
  }

  if (uid) {
    await recordFailedRenewalPaymentApi({
      uid,
      planId,
      orderId,
      paymentId,
      reason,
    });
  }
}

export async function fetchOrderStatusFromServer(orderId: string): Promise<MembershipOrder | null> {
  const orderRef = doc(db, 'membershipOrders', orderId);
  try {
    const snap = await getDocFromServer(orderRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      orderId: String(data.orderId || snap.id),
      uid: String(data.uid || ''),
      memberName: String(data.memberName || ''),
      memberContact: data.memberContact ? String(data.memberContact) : '',
      planId: String(data.planId || ''),
      planName: String(data.planName || ''),
      durationLabel: String(data.durationLabel || ''),
      priceDisplay: String(data.priceDisplay || ''),
      amountInr: Number(data.amountInr || 0),
      currency: 'INR',
      paymentMethod: (data.paymentMethod as CheckoutPaymentMethod) || 'front_desk',
      autoPayConsent: Boolean(data.autoPayConsent),
      status: normalizeOrderStatus(data.status),
      paymentId: data.paymentId ? String(data.paymentId) : undefined,
      transactionRef: data.transactionRef ? String(data.transactionRef) : undefined,
      upiId: data.upiId ? String(data.upiId) : undefined,
      beneficiaryName: data.beneficiaryName ? String(data.beneficiaryName) : undefined,
      upiSubmittedAtIso: data.upiSubmittedAtIso ? String(data.upiSubmittedAtIso) : undefined,
      expiresAtIso: data.expiresAtIso ? String(data.expiresAtIso) : undefined,
      verifiedByUid: data.verifiedByUid ? String(data.verifiedByUid) : undefined,
      verifiedByName: data.verifiedByName ? String(data.verifiedByName) : undefined,
      verifiedByRole: data.verifiedByRole ? String(data.verifiedByRole) : undefined,
      verifiedAtIso: data.verifiedAtIso ? String(data.verifiedAtIso) : undefined,
      verificationNotes: data.verificationNotes ? String(data.verificationNotes) : undefined,
      rejectedByUid: data.rejectedByUid ? String(data.rejectedByUid) : undefined,
      rejectedByName: data.rejectedByName ? String(data.rejectedByName) : undefined,
      rejectedAtIso: data.rejectedAtIso ? String(data.rejectedAtIso) : undefined,
      rejectedReason: data.rejectedReason ? String(data.rejectedReason) : undefined,
      referenceNumber: data.referenceNumber ? String(data.referenceNumber) : undefined,
      receiptNumber: data.receiptNumber ? String(data.receiptNumber) : undefined,
      failureReason: data.failureReason ? String(data.failureReason) : undefined,
      notes: data.notes ? String(data.notes) : undefined,
      createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `membershipOrders/${orderId}`);
  }
}
