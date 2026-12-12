/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { fetchWithTimeout } from './apiClient';
import {
  DEFAULT_GYM_TIMEZONE,
  calculateRenewalWindowClient,
  evaluateEffectiveMembershipStatus,
  parseIsoDateToEndOfDayMsClient,
  recordFailedRenewalPaymentApi,
  syncMembershipsWithServer,
} from './membershipLifecycleService';
import {
  MembershipLifecycleStatus,
  MembershipOrder,
  PaymentAdjustmentType,
  PaymentAuditRecord,
  PaymentMethodType,
  PaymentTransactionRecord,
  SelectedMembershipPlan,
  StaffPortalRole,
} from '../types/platform';

export type CheckoutPaymentMethod = 'upi' | 'card_gateway' | 'front_desk';

export interface GatewayCapabilityConfig {
  gatewayLabel: string;
  onlineGatewayConfigured: boolean;
  upiSupported: boolean;
  upiApps: string[];
  dynamicQrSupported: boolean;
  cardsSupported: boolean;
  netBankingSupported: boolean;
  supportedBanks: string[];
  recurringSupported: boolean;
  frontDeskSupported: boolean;
  keyId?: string;
  testMode?: boolean;
}

/**
 * Payment gateway capabilities backed by our full-stack Razorpay engine
 */
export function getGatewayCapabilities(): GatewayCapabilityConfig {
  const onlineGatewayConfigured = true;
  return {
    gatewayLabel: 'Razorpay Verified Payment Gateway (UPI & Cards)',
    onlineGatewayConfigured,
    upiSupported: true,
    upiApps: ['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI', 'Cred UPI'],
    dynamicQrSupported: true,
    cardsSupported: true,
    netBankingSupported: true,
    supportedBanks: ['HDFC Bank', 'ICICI Bank', 'SBI', 'Axis Bank', 'Kotak Mahindra'],
    recurringSupported: false,
    frontDeskSupported: true,
  };
}

export interface BackendOrderResponse {
  success: boolean;
  orderId: string;
  razorpayOrderId: string;
  amount: number;
  amountInr: number;
  currency: string;
  keyId: string;
  isLiveMerchant?: boolean;
  persistedInFirestore?: boolean;
  planName: string;
  durationLabel: string;
}

export interface BackendVerifyResponse {
  success: boolean;
  status: string;
  orderId: string;
  paymentId: string;
  planId: string;
  planName: string;
  amountInr: number;
  startDateIso: string;
  expiryDateIso: string;
  verificationToken: string;
  receiptUrl?: string;
  alreadyVerified?: boolean;
  awaitingStaffVerification?: boolean;
  persistedInFirestore?: boolean;
  error?: string;
}

/**
 * Creates a trusted order on the Express backend server
 */
export async function createRazorpayBackendOrder(input: {
  uid: string;
  planId: string;
  memberName: string;
  memberContact: string;
  paymentMethod: CheckoutPaymentMethod;
  currentStatus?: MembershipLifecycleStatus;
  currentStartDateIso?: string;
  currentExpiryDateIso?: string;
}): Promise<BackendOrderResponse> {
  const res = await fetchWithTimeout<BackendOrderResponse & { error?: string }>('/api/razorpay/create-order', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 12000,
  });

  if (!res.ok) {
    throw new Error(res.data?.error || res.errorMessage || `Server order creation failed with HTTP ${res.status}`);
  }

  return res.data;
}

/**
 * Verifies Razorpay payment signatures server-side
 */
export async function verifyPaymentOnBackend(input: {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  uid: string;
}): Promise<BackendVerifyResponse> {
  const res = await fetchWithTimeout<BackendVerifyResponse>('/api/razorpay/verify-payment', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 12000,
  });

  if (!res.ok) {
    throw new Error(res.data?.error || res.errorMessage || 'Server signature verification rejected payment.');
  }

  return res.data;
}

/**
 * Completes a sandbox test payment through the backend HMAC verification pipeline
 * (Only available when live Razorpay keys are not configured).
 */
export async function completeSandboxPaymentOnBackend(input: {
  orderId: string;
  uid: string;
  planId: string;
  memberName: string;
  memberContact?: string;
  paymentMethod?: PaymentMethodType;
}): Promise<BackendVerifyResponse> {
  const res = await fetchWithTimeout<BackendVerifyResponse>('/api/razorpay/complete-sandbox-payment', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 12000,
  });

  if (!res.ok) {
    throw new Error(res.data?.error || res.errorMessage || 'Sandbox payment verification failed.');
  }

  return res.data;
}

/**
 * Reconciles live payment status from backend server ledger
 */
export async function fetchBackendOrderStatus(orderId: string): Promise<{
  exists: boolean;
  isLiveMerchant?: boolean;
  order?: any;
  payment?: any;
  isVerified: boolean;
}> {
  const res = await fetchWithTimeout<any>(`/api/razorpay/status/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    timeoutMs: 8000,
  });
  if (!res.ok) {
    return { exists: false, isVerified: false };
  }
  return res.data;
}

/**
 * Simulates a webhook event for automated testing
 */
export async function simulateBackendWebhook(input: {
  eventType: 'payment.captured' | 'payment.failed' | 'order.paid' | 'refund.processed';
  orderId?: string;
  uid?: string;
  sendInvalidSignature?: boolean;
  replayEventId?: string;
}): Promise<any> {
  const res = await fetchWithTimeout<any>('/api/razorpay/simulate-webhook', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 12000,
  });
  return res.data;
}

export async function fetchServerPaymentsLedgerApi(actor?: {
  actorUid?: string;
  actorRole?: StaffPortalRole;
}): Promise<{
  success: boolean;
  isLiveMerchant?: boolean;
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
  decision?: 'verified' | 'cancelled';
  razorpayOrderId?: string;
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
  razorpayPaymentId?: string;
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
  planId: string
): Promise<MembershipOrder | null> {
  const ordersRef = collection(db, 'membershipOrders');
  const q = query(
    ordersRef,
    where('uid', '==', uid),
    where('planId', '==', planId),
    where('status', '==', 'pending_verification')
  );

  try {
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const first = snap.docs[0];
    const data = first.data();
    return {
      orderId: String(data.orderId || first.id),
      uid: String(data.uid || uid),
      memberName: String(data.memberName || ''),
      memberContact: data.memberContact ? String(data.memberContact) : '',
      planId: String(data.planId || planId),
      planName: String(data.planName || ''),
      durationLabel: String(data.durationLabel || ''),
      priceDisplay: String(data.priceDisplay || ''),
      amountInr: Number(data.amountInr || 0),
      paymentMethod: (data.paymentMethod as CheckoutPaymentMethod) || 'front_desk',
      autoPayConsent: Boolean(data.autoPayConsent),
      status: (data.status as MembershipOrder['status']) || 'pending_verification',
      razorpayOrderId: data.razorpayOrderId ? String(data.razorpayOrderId) : undefined,
      razorpayPaymentId: data.razorpayPaymentId ? String(data.razorpayPaymentId) : undefined,
      createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'membershipOrders');
  }
}

/**
 * Submits membership order:
 * If online payment, creates trusted backend order first, then records in Firestore.
 */
export async function submitMembershipOrder(input: {
  uid: string;
  memberName: string;
  memberContact: string;
  plan: SelectedMembershipPlan;
  paymentMethod: CheckoutPaymentMethod;
  autoPayConsent: boolean;
  allowNewAttempt?: boolean;
}): Promise<{ order: MembershipOrder; deduplicated: boolean; razorpayDetails?: BackendOrderResponse }> {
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
    const existing = await findExistingPendingOrder(input.uid, input.plan.id);
    if (existing) {
      return { order: existing, deduplicated: true };
    }
  }

  const safeName = input.memberName.trim().slice(0, 80);
  const safeContact = input.memberContact.trim().slice(0, 160);
  const safeAmount = Number.isFinite(input.plan.amountInr) && input.plan.amountInr >= 0
    ? input.plan.amountInr
    : 0;

  let rzpDetails: BackendOrderResponse | undefined;
  let orderId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  let razorpayOrderId = '';

  // Synchronize with server-side Razorpay order creator (including current validity for non-shortening renewal)
  try {
    rzpDetails = await createRazorpayBackendOrder({
      uid: input.uid,
      planId: input.plan.id,
      memberName: safeName,
      memberContact: safeContact,
      paymentMethod: input.paymentMethod,
      currentStatus: effectiveExistingStatus,
      currentStartDateIso: existingMemData?.startDateIso ? String(existingMemData.startDateIso) : undefined,
      currentExpiryDateIso: existingMemData?.expiryDateIso ? String(existingMemData.expiryDateIso) : undefined,
    });
    if (rzpDetails?.orderId) {
      orderId = rzpDetails.orderId;
      razorpayOrderId = rzpDetails.razorpayOrderId;
    }
  } catch (serverErr: any) {
    if (String(serverErr?.message || '').toLowerCase().includes('suspended')) {
      throw serverErr;
    }
    console.warn('[Server Order Fallback] Proceeding with Firestore direct record:', serverErr);
  }

  const orderRef = doc(db, 'membershipOrders', orderId);

  // If the backend already persisted the order to Firestore atomically, return immediately without duplicate writes
  if (rzpDetails?.persistedInFirestore) {
    return {
      deduplicated: false,
      razorpayDetails: rzpDetails,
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
        razorpayOrderId: razorpayOrderId || undefined,
        createdAtIso: new Date().toISOString(),
      },
    };
  }

  try {
    const batch = writeBatch(db);

    const orderPayload: Record<string, any> = {
      orderId,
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (razorpayOrderId) {
      orderPayload.razorpayOrderId = razorpayOrderId;
    }

    batch.set(orderRef, orderPayload);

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
      // Only set membership to pending_verification when the member does NOT already hold an active unexpired pass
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
      razorpayDetails: rzpDetails,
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
        razorpayOrderId: razorpayOrderId || undefined,
        createdAtIso: new Date().toISOString(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `membershipOrders/${orderId}`);
  }
}

/**
 * Idempotently completes membership activation in Firestore after backend verification
 */
export async function activateMembershipAfterVerification(input: {
  uid: string;
  orderId: string;
  paymentId: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  autoPayConsent: boolean;
  startDateIso?: string;
  expiryDateIso?: string;
}): Promise<void> {
  const orderRef = doc(db, 'membershipOrders', input.orderId);
  const membershipRef = doc(db, 'memberships', input.uid);
  const paymentRef = doc(db, 'payments', input.paymentId);

  try {
    let resolvedStartDate = input.startDateIso || '';
    let resolvedExpiryDate = input.expiryDateIso || '';
    let resolvedExpiryAtMs = 0;
    let resolvedTimezone = DEFAULT_GYM_TIMEZONE;

    // Step 1: Atomically verify order & avoid double-extending if order already verified in Firestore
    await runTransaction(db, async (tx) => {
      const [existingOrderSnap, existingMemSnap, existingPaySnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(membershipRef),
        tx.get(paymentRef),
      ]);

      const existingOrderData = existingOrderSnap.exists() ? existingOrderSnap.data() : null;
      const existingMemData = existingMemSnap.exists() ? existingMemSnap.data() : null;
      const alreadyVerifiedSameOrder =
        existingOrderData?.status === 'verified' &&
        existingMemData?.lastVerifiedOrderId === input.orderId;

      resolvedTimezone = existingMemData?.timezone ? String(existingMemData.timezone) : DEFAULT_GYM_TIMEZONE;
      const computedWindow = calculateRenewalWindowClient({
        currentStatus: existingMemData?.status as MembershipLifecycleStatus | undefined,
        currentStartDateIso: existingMemData?.startDateIso ? String(existingMemData.startDateIso) : undefined,
        currentExpiryDateIso: existingMemData?.expiryDateIso ? String(existingMemData.expiryDateIso) : undefined,
        currentExpiryAtMs: typeof existingMemData?.expiryAtMs === 'number' ? existingMemData.expiryAtMs : undefined,
        planId: input.planId,
        durationLabel: input.durationLabel,
        timezone: resolvedTimezone,
      });

      resolvedStartDate = input.startDateIso || computedWindow.startDateIso;
      resolvedExpiryDate = input.expiryDateIso || computedWindow.expiryDateIso;
      resolvedExpiryAtMs = parseIsoDateToEndOfDayMsClient(resolvedExpiryDate, resolvedTimezone);

      if (existingOrderSnap.exists() && existingOrderData?.status !== 'verified') {
        tx.update(orderRef, {
          status: 'verified',
          razorpayPaymentId: input.paymentId,
          updatedAt: serverTimestamp(),
        });
      }

      if (!alreadyVerifiedSameOrder) {
        if (existingMemSnap.exists()) {
          tx.update(membershipRef, {
            status: 'active',
            planId: input.planId,
            planName: input.planName,
            durationLabel: input.durationLabel,
            priceDisplay: input.priceDisplay,
            startDateIso: resolvedStartDate,
            expiryDateIso: resolvedExpiryDate,
            expiryAtMs: resolvedExpiryAtMs,
            timezone: resolvedTimezone,
            lastVerifiedOrderId: input.orderId,
            expiredAtIso: deleteField(),
            expiredAtMs: deleteField(),
            suspendedAtIso: deleteField(),
            cancelledAtIso: deleteField(),
            suspensionReason: deleteField(),
            autoPayConsent: input.autoPayConsent,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(membershipRef, {
            uid: input.uid,
            status: 'active',
            planId: input.planId,
            planName: input.planName,
            durationLabel: input.durationLabel,
            priceDisplay: input.priceDisplay,
            startDateIso: resolvedStartDate,
            expiryDateIso: resolvedExpiryDate,
            expiryAtMs: resolvedExpiryAtMs,
            timezone: resolvedTimezone,
            lastVerifiedOrderId: input.orderId,
            autoPayConsent: input.autoPayConsent,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (!existingPaySnap.exists()) {
        const nowIso = new Date().toISOString();
        const methodVal = existingOrderData?.paymentMethod || 'upi';
        const receiptNum = `REC-${input.paymentId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`;
        const payPayload: Record<string, unknown> = {
          paymentId: input.paymentId,
          orderId: input.orderId,
          uid: input.uid,
          amountInr: input.amountInr,
          planId: input.planId,
          planName: input.planName,
          status: 'captured',
          method: methodVal,
          paymentDateIso: nowIso.slice(0, 10),
          referenceNumber: input.paymentId,
          razorpayPaymentId: input.paymentId,
          receiptNumber: receiptNum,
          source: 'online_checkout',
          signatureVerified: true,
          createdAtIso: nowIso,
          createdAt: serverTimestamp(),
        };
        if (existingOrderData?.memberName) {
          payPayload.memberName = String(existingOrderData.memberName).slice(0, 80);
        }
        if (existingOrderData?.razorpayOrderId) {
          payPayload.razorpayOrderId = String(existingOrderData.razorpayOrderId).slice(0, 128);
        }
        tx.set(paymentRef, payPayload);
      }
    });

    // Ensure backend engine stays synchronized
    void syncMembershipsWithServer(
      [
        {
          uid: input.uid,
          planId: input.planId,
          planName: input.planName,
          durationLabel: input.durationLabel,
          priceDisplay: input.priceDisplay,
          status: 'active',
          startDateIso: resolvedStartDate,
          expiryDateIso: resolvedExpiryDate,
          expiryAtMs: resolvedExpiryAtMs,
          timezone: resolvedTimezone,
          lastVerifiedOrderId: input.orderId,
          autoPayConsent: input.autoPayConsent,
          updatedAtIso: new Date().toISOString(),
        },
      ],
      input.uid
    );
  } catch (err) {
    console.warn('[Membership Activation Partial Sync]', err);
  }
}

/**
 * Syncs a failed payment status to Firestore order record without altering active/expired membership pass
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
      updatedAt: serverTimestamp(),
    };
    if (paymentId) {
      payload.razorpayPaymentId = paymentId;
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
      paymentMethod: (data.paymentMethod as CheckoutPaymentMethod) || 'front_desk',
      autoPayConsent: Boolean(data.autoPayConsent),
      status: (data.status as MembershipOrder['status']) || 'pending_verification',
      razorpayOrderId: data.razorpayOrderId ? String(data.razorpayOrderId) : undefined,
      razorpayPaymentId: data.razorpayPaymentId ? String(data.razorpayPaymentId) : undefined,
      createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `membershipOrders/${orderId}`);
  }
}
