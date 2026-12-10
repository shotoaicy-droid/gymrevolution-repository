/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { classWaitlistEngine } from './server/classWaitlistEngine.ts';
import {
  AttendanceCheckInMethod,
  AttendanceDepartureMethod,
  membershipLifecycleEngine,
} from './server/membershipLifecycleEngine.ts';
import {
  canActorAccessBranch,
  isStaffRole,
  normalizeRole,
  resolveRequestActor,
  setMultiBranchModeEnabled,
  syncStaffRolesRegistry,
} from './server/requestAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Razorpay & Gateway Configuration (supports process.env / AI Studio Secrets + secrets/razorpay.env)
const SECRETS_RAZORPAY_PATH = path.resolve(__dirname, 'secrets', 'razorpay.env');
let cachedSecretsFileMtime = -1;
let cachedSecretsParsed: Record<string, string> = {};

function loadRazorpaySecretsFile(): Record<string, string> {
  try {
    if (!fs.existsSync(SECRETS_RAZORPAY_PATH)) {
      cachedSecretsFileMtime = -1;
      cachedSecretsParsed = {};
      return cachedSecretsParsed;
    }
    const stat = fs.statSync(SECRETS_RAZORPAY_PATH);
    if (stat.mtimeMs !== cachedSecretsFileMtime) {
      const raw = fs.readFileSync(SECRETS_RAZORPAY_PATH, 'utf8');
      cachedSecretsParsed = dotenv.parse(raw);
      cachedSecretsFileMtime = stat.mtimeMs;
    }
    return cachedSecretsParsed;
  } catch {
    return {};
  }
}

function getRazorpayConfig() {
  const fileSecrets = loadRazorpaySecretsFile();
  const keyId = (process.env.RAZORPAY_KEY_ID || fileSecrets.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || fileSecrets.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || fileSecrets.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return {
    keyId,
    keySecret,
    webhookSecret,
    isLiveMerchant: Boolean(keyId && keySecret),
  };
}

const APP_URL = process.env.APP_URL || `http://localhost:${PORT}`;

// Fallback secret for test/sandbox mode if live keys not provided
const FALLBACK_TEST_SECRET = 'gymrev_rzp_test_secret_998124';

type BackendPaymentMethod =
  | 'upi'
  | 'card_gateway'
  | 'front_desk'
  | 'cash'
  | 'card'
  | 'bank_transfer';

interface BackendOrderRecord {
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
  startDateIso?: string;
  expiryDateIso?: string;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
}

interface BackendPaymentRecord {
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
  signatureVerified: boolean;
  errorCode?: string;
  errorDescription?: string;
  createdAt: string;
  updatedAt: string;
}

interface BackendPaymentAuditRecord {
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

interface ProcessedWebhookRecord {
  eventId: string;
  event: string;
  paymentId?: string;
  orderId?: string;
  timestamp: string;
  processed: boolean;
}

// In-Memory Reconciliation Ledger (persisted across requests during server lifecycle)
const ordersLedger = new Map<string, BackendOrderRecord>();
const paymentsLedger = new Map<string, BackendPaymentRecord>();
const paymentAuditLogsLedger: BackendPaymentAuditRecord[] = [];
const offlineReferenceLocks = new Map<string, string>();
const paymentIdempotencyCache = new Map<string, { statusCode: number; body: Record<string, any> }>();
const processedWebhooks = new Map<string, ProcessedWebhookRecord>();

function sanitizeShortText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizePaymentReferenceKey(referenceNumber: string): string {
  return referenceNumber
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function makeReceiptNumber(seedId: string): string {
  const clean = seedId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `REC-${clean.slice(-8).padStart(6, '0')}`;
}

function appendPaymentAuditLog(entry: Omit<BackendPaymentAuditRecord, 'auditId' | 'createdAtIso'> & { createdAtIso?: string }): BackendPaymentAuditRecord {
  const createdAtIso = entry.createdAtIso || new Date().toISOString();
  const audit: BackendPaymentAuditRecord = {
    ...entry,
    auditId: `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    createdAtIso,
  };
  paymentAuditLogsLedger.unshift(audit);
  if (paymentAuditLogsLedger.length > 500) {
    paymentAuditLogsLedger.length = 500;
  }
  return audit;
}

// Pre-seeded mock plans mapping to validate catalog integrity and prevent arbitrary pricing
const PLAN_CATALOG: Record<string, { tierName: string; durationLabel: string; amountInr: number; durationDays: number }> = {
  'plan-monthly': {
    tierName: 'Monthly Membership',
    durationLabel: '1 Month Term',
    amountInr: 2000,
    durationDays: 30,
  },
  'plan-annual': {
    tierName: 'Annual Membership',
    durationLabel: '365-Day Access',
    amountInr: 5999,
    durationDays: 365,
  },
  'plan-female-annual': {
    tierName: 'Female Annual Offer',
    durationLabel: '12 Months',
    amountInr: 4999,
    durationDays: 365,
  },
  'plan-couple': {
    tierName: 'Couple Membership',
    durationLabel: '12 Months · 2 Persons',
    amountInr: 10999,
    durationDays: 365,
  },
  'plan-group': {
    tierName: 'Group Membership',
    durationLabel: '12 Months · 4 Persons',
    amountInr: 19999,
    durationDays: 365,
  },
};

/**
 * 1. SECURE WEBHOOK ENDPOINT WITH RAW BODY PARSING
 * Razorpay webhook signature verification requires the exact unparsed raw request buffer.
 * Mounting express.raw({ type: '*\/*' }) specifically before express.json() ensures the buffer is pristine.
 */
app.post(
  '/api/webhooks/razorpay',
  express.raw({ type: '*/*' }),
  async (req: Request, res: Response) => {
    try {
      const signatureHeader = req.headers['x-razorpay-signature'] as string | undefined;
      const rawBody = req.body instanceof Buffer ? req.body : Buffer.from(req.body || '');

      const { webhookSecret } = getRazorpayConfig();
      const activeWebhookSecret = webhookSecret || FALLBACK_TEST_SECRET;

      // Verify HMAC-SHA256 signature
      if (!signatureHeader) {
        return res.status(400).json({
          error: 'Missing X-Razorpay-Signature header',
          received: false,
        });
      }

      const expectedSignature = crypto
        .createHmac('sha256', activeWebhookSecret)
        .update(rawBody)
        .digest('hex');

      // Constant-time comparison to prevent timing attacks
      const signatureValid =
        signatureHeader.length === expectedSignature.length &&
        crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expectedSignature));

      if (!signatureValid) {
        console.warn('[Razorpay Webhook] Invalid signature rejected from IP:', req.ip);
        return res.status(400).json({
          error: 'Invalid webhook signature',
          received: false,
        });
      }

      // Parse payload safely
      let payload: any;
      try {
        payload = JSON.parse(rawBody.toString('utf-8'));
      } catch {
        return res.status(400).json({ error: 'Malformed JSON payload' });
      }

      const eventType = String(payload.event || '');
      const eventEntity = payload.payload?.payment?.entity || payload.payload?.order?.entity || {};
      const orderEntity = payload.payload?.order?.entity || {};
      const refundEntity = payload.payload?.refund?.entity || {};

      const eventId =
        payload.event_id ||
        payload.id ||
        `evt_${eventType}_${eventEntity.id || refundEntity.id || Date.now()}`;

      // IDEMPOTENCY CHECK: Deduplicate events
      if (processedWebhooks.has(eventId)) {
        console.log(`[Razorpay Webhook] Idempotent skip: Event ${eventId} already processed.`);
        return res.status(200).json({
          status: 'already_processed',
          eventId,
          event: eventType,
        });
      }

      console.log(`[Razorpay Webhook] Processing event: ${eventType} (${eventId})`);

      const paymentId = eventEntity.id || '';
      const rzpOrderId = eventEntity.order_id || orderEntity.id || '';
      const notes = eventEntity.notes || orderEntity.notes || {};
      const customOrderId = notes.orderId || '';
      const uid = notes.uid || '';

      // Find matching order in ledger
      let order: BackendOrderRecord | undefined;
      if (customOrderId && ordersLedger.has(customOrderId)) {
        order = ordersLedger.get(customOrderId);
      } else if (rzpOrderId) {
        for (const o of ordersLedger.values()) {
          if (o.razorpayOrderId === rzpOrderId) {
            order = o;
            break;
          }
        }
      }

      const nowIso = new Date().toISOString();

      switch (eventType) {
        case 'payment.captured':
        case 'order.paid': {
          // Validate amount and currency against order if matched
          if (order && eventEntity.amount && Number(eventEntity.amount) !== order.amountPaise) {
            console.warn(`[Razorpay Webhook] Amount mismatch for order ${order.orderId}: expected ${order.amountPaise}, got ${eventEntity.amount}`);
            return res.status(400).json({ error: 'Payment amount mismatch' });
          }
          if (order && eventEntity.currency && String(eventEntity.currency).toUpperCase() !== order.currency) {
            console.warn(`[Razorpay Webhook] Currency mismatch for order ${order.orderId}`);
            return res.status(400).json({ error: 'Payment currency mismatch' });
          }

          if (order) {
            const alreadyVerified = order.status === 'verified';
            const renewalRes = !alreadyVerified
              ? membershipLifecycleEngine.applyVerifiedPaymentRenewal({
                  uid: order.uid,
                  memberName: order.memberName,
                  planId: order.planId,
                  planName: order.planName,
                  durationLabel: order.durationLabel,
                  priceDisplay: order.priceDisplay,
                  orderId: order.orderId,
                  paymentId: paymentId || order.razorpayPaymentId,
                  nowMs: Date.now(),
                })
              : null;

            order.status = 'verified';
            order.razorpayPaymentId = paymentId || order.razorpayPaymentId;
            if (!alreadyVerified && renewalRes) {
              order.startDateIso = renewalRes.startDateIso;
              order.expiryDateIso = renewalRes.expiryDateIso;
              order.verifiedAt = nowIso;
            }
            order.updatedAt = nowIso;
          } else if (uid) {
            membershipLifecycleEngine.applyVerifiedPaymentRenewal({
              uid,
              memberName: notes.memberName || 'Gym Member',
              planId: notes.planId || 'plan-monthly',
              orderId: customOrderId || `ord_wh_${Date.now()}`,
              paymentId,
              nowMs: Date.now(),
            });
          }

          if (paymentId) {
            const receiptNum = order?.receiptNumber || makeReceiptNumber(paymentId);
            paymentsLedger.set(paymentId, {
              paymentId,
              orderId: order?.orderId || customOrderId || `ord_rec_${Date.now()}`,
              razorpayOrderId: rzpOrderId,
              uid: uid || order?.uid || 'unknown',
              memberName: order?.memberName || notes.memberName || 'Gym Member',
              planId: order?.planId || notes.planId || 'plan-monthly',
              planName: order?.planName || notes.planName || 'Membership',
              amountInr: (eventEntity.amount ? eventEntity.amount / 100 : order?.amountInr) || 0,
              currency: eventEntity.currency || 'INR',
              status: 'captured',
              method: eventEntity.method || order?.paymentMethod || 'online',
              paymentDateIso: nowIso.slice(0, 10),
              referenceNumber: paymentId,
              receiptNumber: receiptNum,
              source: 'webhook',
              signatureVerified: true,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
            appendPaymentAuditLog({
              action: 'online_payment_verified',
              orderId: order?.orderId || customOrderId || `ord_rec_${Date.now()}`,
              paymentId,
              uid: uid || order?.uid || 'unknown',
              memberName: order?.memberName || notes.memberName || 'Gym Member',
              amountInr: (eventEntity.amount ? eventEntity.amount / 100 : order?.amountInr) || 0,
              paymentMethod: (order?.paymentMethod as BackendPaymentMethod) || 'upi',
              referenceNumber: paymentId,
              paymentDateIso: nowIso.slice(0, 10),
              performedByUid: 'razorpay_webhook',
              performedByName: 'Razorpay Webhook',
              performedByRole: 'system',
              reason: `Webhook ${eventType} confirmed capture`,
              createdAtIso: nowIso,
            });
          }
          break;
        }

        case 'payment.failed': {
          const failReason =
            eventEntity.error_description || eventEntity.error_reason || 'Bank declined payment';
          if (order) {
            order.status = 'failed';
            order.failureReason = failReason;
            order.updatedAt = nowIso;
          }

          const targetUid = uid || order?.uid;
          if (targetUid) {
            membershipLifecycleEngine.recordFailedRenewalPayment({
              uid: targetUid,
              memberName: order?.memberName || notes.memberName,
              planId: order?.planId || notes.planId || 'plan-monthly',
              orderId: order?.orderId || customOrderId || `ord_fail_${Date.now()}`,
              paymentId,
              reason: failReason,
            });
          }

          if (paymentId) {
            paymentsLedger.set(paymentId, {
              paymentId,
              orderId: order?.orderId || customOrderId || `ord_fail_${Date.now()}`,
              razorpayOrderId: rzpOrderId,
              uid: uid || order?.uid || 'unknown',
              memberName: order?.memberName || notes.memberName || 'Gym Member',
              planId: order?.planId || notes.planId || 'plan-monthly',
              planName: order?.planName || 'Membership',
              amountInr: (eventEntity.amount ? eventEntity.amount / 100 : order?.amountInr) || 0,
              currency: eventEntity.currency || 'INR',
              status: 'failed',
              method: eventEntity.method || order?.paymentMethod || 'online',
              paymentDateIso: nowIso.slice(0, 10),
              referenceNumber: paymentId,
              source: 'webhook',
              reason: failReason,
              signatureVerified: true,
              errorCode: eventEntity.error_code || 'GATEWAY_ERROR',
              errorDescription: eventEntity.error_description || 'Transaction failed',
              createdAt: nowIso,
              updatedAt: nowIso,
            });
            appendPaymentAuditLog({
              action: 'payment_failed',
              orderId: order?.orderId || customOrderId || `ord_fail_${Date.now()}`,
              paymentId,
              uid: uid || order?.uid || 'unknown',
              memberName: order?.memberName || notes.memberName || 'Gym Member',
              amountInr: (eventEntity.amount ? eventEntity.amount / 100 : order?.amountInr) || 0,
              paymentMethod: (order?.paymentMethod as BackendPaymentMethod) || 'upi',
              referenceNumber: paymentId,
              paymentDateIso: nowIso.slice(0, 10),
              performedByUid: 'razorpay_webhook',
              performedByName: 'Razorpay Webhook',
              performedByRole: 'system',
              reason: failReason,
              createdAtIso: nowIso,
            });
          }
          break;
        }

        case 'refund.processed': {
          const refundPaymentId = refundEntity.payment_id || paymentId;
          const refundAmtInr = refundEntity.amount ? refundEntity.amount / 100 : order?.amountInr || 0;
          if (order) {
            order.status = 'refunded';
            order.refundedAmountInr = refundAmtInr;
            order.refundedAtIso = nowIso;
            order.refundReason = 'Processed via Razorpay webhook';
            order.updatedAt = nowIso;
          }
          if (refundPaymentId) {
            const orig = paymentsLedger.get(refundPaymentId);
            const refundEntryId = refundEntity.id || `rfnd_${Date.now().toString(36)}`;
            paymentsLedger.set(refundEntryId, {
              paymentId: refundEntryId,
              orderId: order?.orderId || orig?.orderId || customOrderId || `ord_rfnd_${Date.now()}`,
              razorpayOrderId: rzpOrderId || orig?.razorpayOrderId || '',
              uid: uid || order?.uid || orig?.uid || 'unknown',
              memberName: order?.memberName || orig?.memberName || 'Gym Member',
              planId: order?.planId || orig?.planId || 'plan-monthly',
              planName: order?.planName || orig?.planName || 'Membership',
              amountInr: -Math.abs(refundAmtInr),
              currency: 'INR',
              status: 'refunded',
              method: orig?.method || order?.paymentMethod || 'upi',
              paymentDateIso: nowIso.slice(0, 10),
              referenceNumber: refundEntryId,
              source: 'webhook',
              parentPaymentId: refundPaymentId,
              adjustmentType: 'refund',
              reason: 'Gateway refund.processed webhook',
              signatureVerified: true,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
            appendPaymentAuditLog({
              action: 'refund_recorded',
              orderId: order?.orderId || orig?.orderId || customOrderId || `ord_rfnd_${Date.now()}`,
              paymentId: refundEntryId,
              uid: uid || order?.uid || orig?.uid || 'unknown',
              memberName: order?.memberName || orig?.memberName || 'Gym Member',
              amountInr: -Math.abs(refundAmtInr),
              paymentMethod: (order?.paymentMethod as BackendPaymentMethod) || 'upi',
              referenceNumber: refundEntryId,
              paymentDateIso: nowIso.slice(0, 10),
              performedByUid: 'razorpay_webhook',
              performedByName: 'Razorpay Webhook',
              performedByRole: 'system',
              reason: 'Gateway refund.processed webhook',
              createdAtIso: nowIso,
            });
          }
          break;
        }

        default:
          console.log(`[Razorpay Webhook] Received unhandled event type: ${eventType}`);
      }

      // Mark webhook as processed for idempotency
      processedWebhooks.set(eventId, {
        eventId,
        event: eventType,
        paymentId,
        orderId: order?.orderId || customOrderId,
        timestamp: nowIso,
        processed: true,
      });

      return res.status(200).json({
        status: 'ok',
        event: eventType,
        eventId,
        reconciled: Boolean(order),
        orderId: order?.orderId,
      });
    } catch (err: any) {
      console.error('[Razorpay Webhook Error]', err);
      return res.status(500).json({ error: 'Internal webhook error', message: err.message });
    }
  }
);

// Standard JSON parsers for remaining application API routes
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/**
 * 2. GETWAY CONFIGURATION & STATUS
 * Reports backend capabilities, public key, and active webhook URL
 */
app.get('/api/razorpay/config', (_req: Request, res: Response) => {
  const { keyId, isLiveMerchant: isConfigured } = getRazorpayConfig();
  res.json({
    onlineGatewayConfigured: true,
    gatewayLabel: isConfigured
      ? 'Razorpay Merchant Gateway (Live/Production)'
      : 'Razorpay Sandbox & Automated Reconciliation',
    keyId: keyId || 'rzp_test_simulated_key',
    isLiveMerchant: isConfigured,
    upiSupported: true,
    cardsSupported: true,
    netBankingSupported: true,
    recurringSupported: false,
    frontDeskSupported: true,
    webhookEndpoint: `${APP_URL}/api/webhooks/razorpay`,
    testMode: !isConfigured,
  });
});

/**
 * 3. CREATE PAYMENT ORDER (SERVER-SIDE)
 * Trusted server creates order, enforces canonical plan pricing, and stores order record.
 */
app.post('/api/razorpay/create-order', async (req: Request, res: Response) => {
  try {
    const {
      uid,
      planId,
      memberName,
      memberContact,
      paymentMethod,
      currentStatus,
      currentStartDateIso,
      currentExpiryDateIso,
    } = req.body;

    if (!uid || typeof uid !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid user id (uid)' });
    }
    if (!planId || !PLAN_CATALOG[planId]) {
      return res.status(400).json({ error: `Invalid or unrecognized planId: ${planId}` });
    }

    const existingEngineRecord = membershipLifecycleEngine.getMembership(uid);
    if (existingEngineRecord?.status === 'suspended') {
      return res.status(403).json({
        error: 'Account membership is currently suspended. Contact club management to reinstate before purchasing a new plan.',
      });
    }

    if (!existingEngineRecord && currentStatus && currentExpiryDateIso) {
      membershipLifecycleEngine.syncMemberships([
        {
          uid,
          memberName: String(memberName || 'Member').slice(0, 80),
          planId,
          status: currentStatus,
          startDateIso: currentStartDateIso,
          expiryDateIso: currentExpiryDateIso,
        },
      ]);
    }

    const plan = PLAN_CATALOG[planId];
    const amountInr = plan.amountInr;
    const amountPaise = amountInr * 100;
    const nowIso = new Date().toISOString();

    const orderId = `ord_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    let razorpayOrderId = `order_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

    const { keyId: rzpKeyId, keySecret: rzpKeySecret, isLiveMerchant } = getRazorpayConfig();

    // If live Razorpay API keys are configured, call the real Razorpay Orders API
    if (isLiveMerchant) {
      try {
        const authHeader = 'Basic ' + Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
        const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt: orderId,
            notes: {
              orderId,
              uid,
              planId,
              memberName: String(memberName || '').slice(0, 80),
            },
          }),
        });

        if (rzpResponse.ok) {
          const rzpData = (await rzpResponse.json()) as { id: string };
          razorpayOrderId = rzpData.id;
        } else {
          const errText = await rzpResponse.text();
          console.error('[Razorpay Order Creation API Failed]', errText);
        }
      } catch (apiErr) {
        console.error('[Razorpay Order Creation Exception]', apiErr);
      }
    }

    const orderRecord: BackendOrderRecord = {
      orderId,
      razorpayOrderId,
      uid,
      memberName: String(memberName || 'Valued Member').trim().slice(0, 80),
      memberContact: String(memberContact || '').trim().slice(0, 160),
      planId,
      planName: plan.tierName,
      durationLabel: plan.durationLabel,
      priceDisplay: `₹${amountInr.toLocaleString('en-IN')}`,
      amountInr,
      amountPaise,
      currency: 'INR',
      paymentMethod: paymentMethod === 'front_desk' ? 'front_desk' : (paymentMethod === 'card_gateway' ? 'card_gateway' : 'upi'),
      status: 'pending_verification',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    ordersLedger.set(orderId, orderRecord);

    return res.status(200).json({
      success: true,
      orderId,
      razorpayOrderId,
      amount: amountPaise,
      amountInr,
      currency: 'INR',
      keyId: rzpKeyId || 'rzp_test_sandbox',
      isLiveMerchant,
      planName: plan.tierName,
      durationLabel: plan.durationLabel,
      order: orderRecord,
    });
  } catch (err: any) {
    console.error('[Create Order Error]', err);
    return res.status(500).json({ error: 'Failed to create payment order', message: err.message });
  }
});

/**
 * Helper to verify & reconcile a payment using HMAC signature and optional Razorpay API lookup
 */
async function reconcileVerifiedPayment(params: {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  uid?: string;
}): Promise<{ statusCode: number; body: Record<string, any> }> {
  const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature, uid } = params;

  const order = ordersLedger.get(orderId);
  if (!order) {
    return { statusCode: 404, body: { success: false, error: 'Order not found in server ledger' } };
  }

  if (uid && order.uid !== uid) {
    return { statusCode: 403, body: { success: false, error: 'Order does not belong to the authenticated member' } };
  }

  if (order.razorpayOrderId !== razorpayOrderId) {
    return { statusCode: 400, body: { success: false, error: 'Razorpay order_id mismatch against order record' } };
  }

  if (order.status === 'verified') {
    return {
      statusCode: 200,
      body: {
        success: true,
        alreadyVerified: true,
        status: 'verified',
        orderId,
        paymentId: order.razorpayPaymentId || razorpayPaymentId,
        planId: order.planId,
        planName: order.planName,
        amountInr: order.amountInr,
        startDateIso: order.startDateIso,
        expiryDateIso: order.expiryDateIso,
        message: 'Payment has already been securely verified and membership activated.',
      },
    };
  }

  const { keyId: rzpKeyId, keySecret: rzpKeySecret, isLiveMerchant } = getRazorpayConfig();
  const activeSecret = rzpKeySecret || FALLBACK_TEST_SECRET;
  const bodyToSign = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', activeSecret)
    .update(bodyToSign)
    .digest('hex');

  const signatureValid =
    typeof razorpaySignature === 'string' &&
    razorpaySignature.length === expectedSignature.length &&
    crypto.timingSafeEqual(Buffer.from(razorpaySignature), Buffer.from(expectedSignature));

  if (!signatureValid) {
    console.warn(`[Payment Verification Failed] Signature mismatch for order: ${orderId}`);
    return { statusCode: 400, body: { success: false, error: 'Invalid payment signature. Transaction rejected.' } };
  }

  // In live merchant mode, double-check amount, currency, and captured/authorized status with Razorpay API
  if (isLiveMerchant) {
    try {
      const authHeader = 'Basic ' + Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpPayRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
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
    } catch (err) {
      console.error('[Razorpay API Verification Error]', err);
      return { statusCode: 502, body: { success: false, error: 'Gateway verification lookup failed.' } };
    }
  }

  const nowIso = new Date().toISOString();
  const renewalOutcome = membershipLifecycleEngine.applyVerifiedPaymentRenewal({
    uid: order.uid,
    memberName: order.memberName,
    planId: order.planId,
    planName: order.planName,
    durationLabel: order.durationLabel,
    priceDisplay: order.priceDisplay,
    orderId,
    paymentId: razorpayPaymentId,
    nowMs: Date.now(),
  });
  const todayStr = renewalOutcome.startDateIso;
  const expiryStr = renewalOutcome.expiryDateIso;

  const receiptNumber = makeReceiptNumber(razorpayPaymentId);
  order.status = 'verified';
  order.razorpayPaymentId = razorpayPaymentId;
  order.receiptNumber = receiptNumber;
  order.paymentDateIso = nowIso.slice(0, 10);
  order.source = order.source || 'online_checkout';
  order.startDateIso = todayStr;
  order.expiryDateIso = expiryStr;
  order.verifiedAt = nowIso;
  order.updatedAt = nowIso;

  paymentsLedger.set(razorpayPaymentId, {
    paymentId: razorpayPaymentId,
    orderId,
    razorpayOrderId,
    uid: order.uid,
    memberName: order.memberName,
    planId: order.planId,
    planName: order.planName,
    amountInr: order.amountInr,
    currency: 'INR',
    status: 'captured',
    method: order.paymentMethod,
    paymentDateIso: nowIso.slice(0, 10),
    referenceNumber: razorpayPaymentId,
    receiptNumber,
    source: 'online_checkout',
    signatureVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  appendPaymentAuditLog({
    action: 'online_payment_verified',
    orderId,
    paymentId: razorpayPaymentId,
    uid: order.uid,
    memberName: order.memberName,
    amountInr: order.amountInr,
    paymentMethod: order.paymentMethod,
    referenceNumber: razorpayPaymentId,
    paymentDateIso: nowIso.slice(0, 10),
    performedByUid: 'razorpay_signature',
    performedByName: 'Razorpay Signature Verification',
    performedByRole: 'system',
    reason: 'HMAC payment signature verified',
    createdAtIso: nowIso,
  });

  const verificationPayload = `${orderId}:${order.uid}:${order.planId}:verified:${todayStr}:${expiryStr}`;
  const verificationToken = crypto
    .createHmac('sha256', activeSecret)
    .update(verificationPayload)
    .digest('hex');

  console.log(`[Payment Verified] Order ${orderId} verified for ${order.memberName} (₹${order.amountInr}, ${todayStr} -> ${expiryStr})`);

  return {
    statusCode: 200,
    body: {
      success: true,
      status: 'verified',
      orderId,
      paymentId: razorpayPaymentId,
      planId: order.planId,
      planName: order.planName,
      amountInr: order.amountInr,
      startDateIso: todayStr,
      expiryDateIso: expiryStr,
      expiryAtMs: renewalOutcome.expiryAtMs,
      timezone: renewalOutcome.timezone,
      preservedRemainingDays: renewalOutcome.preservedRemainingDays,
      membershipStatus: renewalOutcome.record.status,
      verificationToken,
      receiptUrl: `/receipts/${orderId}`,
    },
  };
}

/**
 * 4. SERVER-SIDE PAYMENT SIGNATURE VERIFICATION
 */
app.post('/api/razorpay/verify-payment', async (req: Request, res: Response) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature, uid } = req.body;

    if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        success: false,
        error: 'Missing required payment verification parameters',
      });
    }

    const result = await reconcileVerifiedPayment({
      orderId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      uid,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Verify Payment Error]', err);
    return res.status(500).json({ error: 'Server payment verification error', message: err.message });
  }
});

/**
 * 4b. SANDBOX SIGNED PAYMENT COMPLETION (Only active when live keys are not configured)
 * Generates a real server-side HMAC signature in sandbox mode and runs the exact verification pipeline.
 */
app.post('/api/razorpay/complete-sandbox-payment', async (req: Request, res: Response) => {
  if (getRazorpayConfig().isLiveMerchant) {
    return res.status(403).json({ error: 'Sandbox completion is disabled when live Razorpay keys are configured.' });
  }

  try {
    const { orderId, uid, planId, memberName, memberContact, paymentMethod } = req.body;
    if (!orderId || !uid) {
      return res.status(400).json({ error: 'Missing orderId or uid' });
    }

    let order = ordersLedger.get(orderId);
    if (!order) {
      const plan = PLAN_CATALOG[planId || 'plan-monthly'] || PLAN_CATALOG['plan-monthly'];
      const nowIso = new Date().toISOString();
      order = {
        orderId,
        razorpayOrderId: `order_sbx_${Date.now().toString(36)}`,
        uid,
        memberName: String(memberName || 'Member').slice(0, 80),
        memberContact: String(memberContact || '').slice(0, 160),
        planId: planId && PLAN_CATALOG[planId] ? planId : 'plan-monthly',
        planName: plan.tierName,
        durationLabel: plan.durationLabel,
        priceDisplay: `₹${plan.amountInr.toLocaleString('en-IN')}`,
        amountInr: plan.amountInr,
        amountPaise: plan.amountInr * 100,
        currency: 'INR',
        paymentMethod: paymentMethod === 'front_desk' ? 'front_desk' : (paymentMethod === 'card_gateway' ? 'card_gateway' : 'upi'),
        status: 'pending_verification',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      ordersLedger.set(orderId, order);
    }

    const razorpayPaymentId = `pay_sbx_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const signature = crypto
      .createHmac('sha256', FALLBACK_TEST_SECRET)
      .update(`${order.razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const result = await reconcileVerifiedPayment({
      orderId: order.orderId,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature: signature,
      uid,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Sandbox Payment Error]', err);
    return res.status(500).json({ error: 'Sandbox payment failed', message: err.message });
  }
});

/**
 * 5. GET ORDER RECONCILIATION STATUS
 * Allows client checkout pending page to check status without modifying database.
 */
app.get('/api/razorpay/status/:orderId', (req: Request, res: Response) => {
  const { orderId } = req.params;
  const order = ordersLedger.get(orderId);
  const { isLiveMerchant } = getRazorpayConfig();

  if (!order) {
    return res.status(404).json({ exists: false, isLiveMerchant, message: 'Order not found in server ledger' });
  }

  const payment = order.razorpayPaymentId ? paymentsLedger.get(order.razorpayPaymentId) : null;

  return res.json({
    exists: true,
    isLiveMerchant,
    order,
    payment,
    isVerified: order.status === 'verified',
  });
});

/**
 * 6. SIMULATION / TEST RUNNER ENDPOINT
 * Allows triggering end-to-end webhook events (captured, failed, refund, duplicate replay, invalid signature)
 * without requiring real credit cards or real money.
 */
app.post('/api/razorpay/simulate-webhook', async (req: Request, res: Response) => {
  try {
    const { eventType, orderId, uid, sendInvalidSignature, replayEventId } = req.body;

    const targetOrderId = orderId || `ord_sim_${Date.now().toString(36)}`;
    const planId = 'plan-annual';
    const plan = PLAN_CATALOG[planId];
    const amountPaise = plan.amountInr * 100;

    // Ensure order exists in ledger if simulating
    if (!ordersLedger.has(targetOrderId)) {
      ordersLedger.set(targetOrderId, {
        orderId: targetOrderId,
        razorpayOrderId: `order_sim_${Date.now().toString(36)}`,
        uid: uid || 'sim_member_123',
        memberName: 'Alex Rivera (Test Runner)',
        memberContact: '9876543210',
        planId,
        planName: plan.tierName,
        durationLabel: plan.durationLabel,
        priceDisplay: `₹${plan.amountInr.toLocaleString('en-IN')}`,
        amountInr: plan.amountInr,
        amountPaise,
        currency: 'INR',
        paymentMethod: 'upi',
        status: 'pending_verification',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    const order = ordersLedger.get(targetOrderId)!;
    const paymentId = order.razorpayPaymentId || `pay_sim_${Date.now().toString(36)}`;
    const orderAmountPaise = order.amountPaise || amountPaise;

    let simulatedPayload: any;
    switch (eventType) {
      case 'payment.failed':
        simulatedPayload = {
          entity: 'event',
          account_id: 'acc_gymrevolution_test',
          event: 'payment.failed',
          event_id: replayEventId || `evt_sim_${Date.now().toString(36)}`,
          contains: ['payment'],
          payload: {
            payment: {
              entity: {
                id: paymentId,
                entity: 'payment',
                amount: orderAmountPaise,
                currency: 'INR',
                status: 'failed',
                order_id: order.razorpayOrderId,
                method: 'upi',
                error_code: 'BAD_REQUEST_ERROR',
                error_description: 'Payment was declined by issuing bank.',
                notes: { orderId: targetOrderId, uid: order.uid },
              },
            },
          },
          created_at: Math.floor(Date.now() / 1000),
        };
        break;

      case 'refund.processed':
        simulatedPayload = {
          entity: 'event',
          account_id: 'acc_gymrevolution_test',
          event: 'refund.processed',
          event_id: replayEventId || `evt_sim_${Date.now().toString(36)}`,
          contains: ['refund', 'payment'],
          payload: {
            payment: {
              entity: {
                id: paymentId,
                amount: orderAmountPaise,
                order_id: order.razorpayOrderId,
                notes: { orderId: targetOrderId, uid: order.uid },
              },
            },
            refund: {
              entity: {
                id: `rfnd_${Date.now().toString(36)}`,
                payment_id: paymentId,
                amount: orderAmountPaise,
                status: 'processed',
              },
            },
          },
          created_at: Math.floor(Date.now() / 1000),
        };
        break;

      case 'order.paid':
        simulatedPayload = {
          entity: 'event',
          account_id: 'acc_gymrevolution_test',
          event: 'order.paid',
          event_id: replayEventId || `evt_sim_${Date.now().toString(36)}`,
          contains: ['order', 'payment'],
          payload: {
            order: {
              entity: {
                id: order.razorpayOrderId,
                amount: orderAmountPaise,
                amount_paid: orderAmountPaise,
                status: 'paid',
                notes: { orderId: targetOrderId, uid: order.uid },
              },
            },
            payment: {
              entity: {
                id: paymentId,
                amount: orderAmountPaise,
                currency: 'INR',
                status: 'captured',
                order_id: order.razorpayOrderId,
                notes: { orderId: targetOrderId, uid: order.uid },
              },
            },
          },
          created_at: Math.floor(Date.now() / 1000),
        };
        break;

      case 'payment.captured':
      default:
        simulatedPayload = {
          entity: 'event',
          account_id: 'acc_gymrevolution_test',
          event: 'payment.captured',
          event_id: replayEventId || `evt_sim_${Date.now().toString(36)}`,
          contains: ['payment'],
          payload: {
            payment: {
              entity: {
                id: paymentId,
                entity: 'payment',
                amount: orderAmountPaise,
                currency: 'INR',
                status: 'captured',
                order_id: order.razorpayOrderId,
                method: 'upi',
                notes: { orderId: targetOrderId, uid: order.uid },
              },
            },
          },
          created_at: Math.floor(Date.now() / 1000),
        };
        break;
    }

    const rawString = JSON.stringify(simulatedPayload);
    const { webhookSecret } = getRazorpayConfig();
    const activeSecret = webhookSecret || FALLBACK_TEST_SECRET;
    const computedSignature = sendInvalidSignature
      ? 'invalid_hmac_tampered_signature_hex_000000'
      : crypto.createHmac('sha256', activeSecret).update(Buffer.from(rawString)).digest('hex');

    // Dispatch webhook to local Express port directly so external proxy/auth never blocks loopback tests
    const webhookRes = await fetch(`http://127.0.0.1:${PORT}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Razorpay-Signature': computedSignature,
      },
      body: rawString,
    });

    const responseJson = await webhookRes.json();
    return res.status(webhookRes.status).json({
      testResult: webhookRes.ok ? 'SUCCESS' : 'REJECTED_AS_EXPECTED',
      httpStatus: webhookRes.status,
      response: responseJson,
      simulatedEvent: simulatedPayload.event,
      simulatedEventId: simulatedPayload.event_id,
      orderStateAfterEvent: ordersLedger.get(targetOrderId),
    });
  } catch (simErr: any) {
    console.error('[Simulate Webhook Error]', simErr);
    return res.status(500).json({ error: 'Simulation failed', message: simErr.message });
  }
});

/**
 * 7. AUTOMATED GROUP CLASS WAITLIST & SEAT PROMOTION API
 * Concurrency-safe per-class mutex queue, server-clock promotion expiry, FIFO waitlist, and deduplicated notifications.
 */
app.get('/api/classes/state', async (req: Request, res: Response) => {
  try {
    const uid = typeof req.query.uid === 'string' && req.query.uid.trim() ? req.query.uid.trim() : undefined;
    const state = await classWaitlistEngine.getState(uid);
    return res.json(state);
  } catch (err: any) {
    console.error('[Classes State Error]', err);
    return res.status(500).json({ error: 'Unable to load class waitlist state', message: err.message });
  }
});

app.post('/api/classes/sync', async (req: Request, res: Response) => {
  try {
    const { sessions, bookings, uid } = req.body || {};
    if (Array.isArray(sessions)) {
      classWaitlistEngine.syncSchedule(sessions, Array.isArray(bookings) ? bookings : undefined);
    }
    const state = await classWaitlistEngine.getState(typeof uid === 'string' ? uid : undefined);
    return res.json({ success: true, ...state });
  } catch (err: any) {
    console.error('[Classes Sync Error]', err);
    return res.status(500).json({ error: 'Failed to sync class schedule', message: err.message });
  }
});

app.post('/api/classes/config', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: req.body?.actorUid || 'staff_system',
      actorRole: req.body?.actorRole || 'owner',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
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
    });
    return res.json({ success: true, ...config });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update class config', message: err.message });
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
    if (req.headers.authorization || actorUid) {
      const actorRes = await resolveRequestActor(req, {
        actorUid: actorUid || String(uid),
        actorRole: actorRole || 'member',
      });
      if (!actorRes.ok) {
        return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
      }
      if (actorRes.actor.uid !== String(uid) && !isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist'])) {
        return res.status(403).json({
          success: false,
          errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
          error: 'You cannot book a class seat on behalf of another member.',
        });
      }
    }
    const engineCheck = membershipLifecycleEngine.getMembership(String(uid))
      ? membershipLifecycleEngine.validateAccessOrCheckIn({ uid: String(uid) })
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
      isVerified: isVerified !== false,
      membershipActive: effectiveMembershipActive,
      bookingId: typeof bookingId === 'string' ? bookingId : undefined,
      joinWaitlistIfFull: Boolean(joinWaitlistIfFull),
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Class Book Error]', err);
    return res.status(500).json({ success: false, error: 'Booking failed', message: err.message });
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
    if (req.headers.authorization || actorUid) {
      const actorRes = await resolveRequestActor(req, {
        actorUid: actorUid || String(uid),
        actorRole: actorRole || 'member',
      });
      if (!actorRes.ok) {
        return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
      }
      if (actorRes.actor.uid !== String(uid) && !isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist'])) {
        return res.status(403).json({
          success: false,
          errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
          error: 'You cannot modify another member waitlist entry.',
        });
      }
    }
    const engineCheck = membershipLifecycleEngine.getMembership(String(uid))
      ? membershipLifecycleEngine.validateAccessOrCheckIn({ uid: String(uid) })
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
      isVerified: isVerified !== false,
      membershipActive: effectiveMembershipActive,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Waitlist Join Error]', err);
    return res.status(500).json({ success: false, error: 'Waitlist join failed', message: err.message });
  }
});

app.post('/api/classes/waitlist/leave', async (req: Request, res: Response) => {
  try {
    const { classId, uid, entryId, actorUid, actorRole } = req.body || {};
    if (!classId || !uid) {
      return res.status(400).json({ success: false, error: 'Missing required classId or uid' });
    }
    if (req.headers.authorization || actorUid) {
      const actorRes = await resolveRequestActor(req, {
        actorUid: actorUid || String(uid),
        actorRole: actorRole || 'member',
      });
      if (!actorRes.ok) {
        return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
      }
      if (actorRes.actor.uid !== String(uid) && !isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
        return res.status(403).json({
          success: false,
          errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
          error: 'Unauthorized waitlist modification.',
        });
      }
    }
    const result = await classWaitlistEngine.leaveWaitlist({
      classId: String(classId),
      uid: String(uid),
      entryId: typeof entryId === 'string' ? entryId : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Waitlist Leave Error]', err);
    return res.status(500).json({ success: false, error: 'Leave waitlist failed', message: err.message });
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
        : '';

    const actorRes = await resolveRequestActor(req, {
      actorUid: fallbackUid,
      actorRole: typeof actorRole === 'string' ? actorRole : cancelledBy === 'staff' ? 'member' : 'member',
    });

    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({
        success: false,
        errorCode: actorRes.errorCode,
        error: actorRes.error,
      });
    }

    const actor = actorRes.actor;
    const ownerUid = bookingId ? classWaitlistEngine.getBookingOwnerUid(String(bookingId)) : undefined;

    if (cancelledBy === 'staff') {
      if (!isStaffRole(actor.role, ['owner', 'manager', 'receptionist'])) {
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
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Cancel Booking Error]', err);
    return res.status(500).json({ success: false, error: 'Cancel booking failed', message: err.message });
  }
});

app.post('/api/classes/accept-promotion', async (req: Request, res: Response) => {
  try {
    const { classId, uid, promotionId, membershipActive, idempotencyKey, actorUid, actorRole } = req.body || {};
    if (!classId || !uid) {
      return res.status(400).json({ success: false, error: 'Missing required classId or uid' });
    }
    if (req.headers.authorization || actorUid) {
      const actorRes = await resolveRequestActor(req, {
        actorUid: actorUid || String(uid),
        actorRole: actorRole || 'member',
      });
      if (!actorRes.ok) {
        return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
      }
      if (actorRes.actor.uid !== String(uid) && !isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
        return res.status(403).json({
          success: false,
          errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
          error: 'Cannot accept seat promotion on behalf of another member.',
        });
      }
    }
    const engineActive = membershipLifecycleEngine.isMembershipActiveForUid(String(uid));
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
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Accept Promotion Error]', err);
    return res.status(500).json({ success: false, error: 'Accept promotion failed', message: err.message });
  }
});

app.post('/api/classes/decline-promotion', async (req: Request, res: Response) => {
  try {
    const { classId, uid, promotionId, actorUid, actorRole } = req.body || {};
    if (!classId || !uid) {
      return res.status(400).json({ success: false, error: 'Missing required classId or uid' });
    }
    if (req.headers.authorization || actorUid) {
      const actorRes = await resolveRequestActor(req, {
        actorUid: actorUid || String(uid),
        actorRole: actorRole || 'member',
      });
      if (!actorRes.ok) {
        return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
      }
      if (actorRes.actor.uid !== String(uid) && !isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
        return res.status(403).json({
          success: false,
          errorCode: 'UNAUTHORIZED_BOOKING_MODIFICATION',
          error: 'Cannot decline seat promotion on behalf of another member.',
        });
      }
    }
    const result = await classWaitlistEngine.declinePromotion({
      classId: String(classId),
      uid: String(uid),
      promotionId: typeof promotionId === 'string' ? promotionId : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Decline Promotion Error]', err);
    return res.status(500).json({ success: false, error: 'Decline promotion failed', message: err.message });
  }
});

app.post('/api/classes/staff/upsert-class', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: req.body?.actorUid || 'staff_system',
      actorRole: req.body?.actorRole || 'owner',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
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
    const config = await classWaitlistEngine.upsertClassForTestOrSchedule(session);
    return res.json({ success: true, classConfig: config });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Upsert class failed', message: err.message });
  }
});

app.delete('/api/classes/staff/class/:classId', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: typeof req.headers['x-actor-uid'] === 'string' ? req.headers['x-actor-uid'] : 'staff_system',
      actorRole: typeof req.headers['x-actor-role'] === 'string' ? req.headers['x-actor-role'] : 'owner',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only Owners or authorized Managers can delete classes.',
      });
    }
    await classWaitlistEngine.deleteClass(req.params.classId);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Delete class failed', message: err.message });
  }
});

app.post('/api/classes/staff/cancel-class', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: req.body?.actorUid || 'staff_system',
      actorRole: req.body?.actorRole || 'owner',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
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
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Cancel class failed', message: err.message });
  }
});

app.post('/api/classes/staff/update-class-settings', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req, {
      actorUid: req.body?.actorUid || 'staff_system',
      actorRole: req.body?.actorRole || 'owner',
    });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, errorCode: actorRes.errorCode, error: actorRes.error });
    }
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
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
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Update class settings failed', message: err.message });
  }
});

/**
 * 7b. AUTOMATED MEMBERSHIP LIFECYCLE, EXPIRY & ACCESS CONTROL API
 */
app.get('/api/memberships/state', (req: Request, res: Response) => {
  try {
    const uid = typeof req.query.uid === 'string' && req.query.uid.trim() ? req.query.uid.trim() : undefined;
    return res.json(membershipLifecycleEngine.getState(uid));
  } catch (err: any) {
    console.error('[Membership State Error]', err);
    return res.status(500).json({ error: 'Unable to load membership lifecycle state', message: err.message });
  }
});

app.post('/api/memberships/sync', (req: Request, res: Response) => {
  try {
    const { memberships, uid } = req.body || {};
    const list = Array.isArray(memberships) ? memberships : [];
    const syncOutcome = membershipLifecycleEngine.syncMemberships(list);
    const state = membershipLifecycleEngine.getState(typeof uid === 'string' ? uid : undefined);
    return res.json({ success: true, syncOutcome, ...state });
  } catch (err: any) {
    console.error('[Membership Sync Error]', err);
    return res.status(500).json({ error: 'Failed to sync memberships', message: err.message });
  }
});

app.post('/api/memberships/run-expiry-sweep', (req: Request, res: Response) => {
  try {
    const { referenceNowMs } = req.body || {};
    const sweepResult = membershipLifecycleEngine.runExpirySweep(
      typeof referenceNowMs === 'number' && Number.isFinite(referenceNowMs) ? referenceNowMs : undefined
    );
    return res.json({ success: true, ...sweepResult });
  } catch (err: any) {
    console.error('[Expiry Sweep Error]', err);
    return res.status(500).json({ error: 'Failed to run expiry sweep', message: err.message });
  }
});

app.post('/api/memberships/config', (req: Request, res: Response) => {
  try {
    const { timezone, expiringSoonDays, reminderIntervalsDays, sweepIntervalSeconds, updatedBy } = req.body || {};
    const config = membershipLifecycleEngine.updateConfig({
      timezone: typeof timezone === 'string' ? timezone : undefined,
      expiringSoonDays: typeof expiringSoonDays === 'number' ? expiringSoonDays : undefined,
      reminderIntervalsDays: Array.isArray(reminderIntervalsDays) ? reminderIntervalsDays : undefined,
      sweepIntervalSeconds: typeof sweepIntervalSeconds === 'number' ? sweepIntervalSeconds : undefined,
      updatedBy: typeof updatedBy === 'string' ? updatedBy : undefined,
    });
    return res.json({ success: true, config });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update membership lifecycle config', message: err.message });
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
    if (!isStaffRole(effectiveRole, ['owner', 'manager', 'receptionist'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Unauthorized membership modification attempt.',
      });
    }
    if (!canActorAccessBranch(actorRes.actor, typeof req.body?.branchId === 'string' ? req.body.branchId : undefined)) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }

    const result = membershipLifecycleEngine.adjustMembershipByStaff({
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
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Staff Membership Adjust Error]', err);
    return res.status(500).json({ success: false, error: 'Failed to adjust membership', message: err.message });
  }
});

app.post('/api/memberships/record-failed-payment', (req: Request, res: Response) => {
  try {
    const { uid, memberName, planId, orderId, paymentId, reason } = req.body || {};
    if (!uid || !orderId) {
      return res.status(400).json({ success: false, error: 'Missing uid or orderId' });
    }
    const order = ordersLedger.get(String(orderId));
    if (order && order.status === 'pending_verification') {
      order.status = 'failed';
      order.failureReason = typeof reason === 'string' ? reason : 'Payment failed or cancelled';
      order.updatedAt = new Date().toISOString();
    }
    const outcome = membershipLifecycleEngine.recordFailedRenewalPayment({
      uid: String(uid),
      memberName: typeof memberName === 'string' ? memberName : undefined,
      planId: typeof planId === 'string' ? planId : order?.planId || 'plan-monthly',
      orderId: String(orderId),
      paymentId: typeof paymentId === 'string' ? paymentId : undefined,
      reason: typeof reason === 'string' ? reason : undefined,
    });
    return res.json({ success: true, ...outcome });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to record payment failure', message: err.message });
  }
});

/**
 * 7c. UNIFIED MEMBER ATTENDANCE, RECEPTION QR / ONLINE CHECK-IN, DEPARTURE & STAFF DUTY
 */
app.post('/api/auth/sync-staff-roles', (req: Request, res: Response) => {
  try {
    const roles = Array.isArray(req.body?.roles) ? req.body.roles : [];
    syncStaffRolesRegistry(roles);
    if (typeof req.body?.multiBranchEnabled === 'boolean') {
      setMultiBranchModeEnabled(req.body.multiBranchEnabled);
    }
    if (typeof req.body?.managerManualAttendanceCorrection === 'boolean') {
      membershipLifecycleEngine.setManagerManualAttendanceCorrection(
        req.body.managerManualAttendanceCorrection
      );
    }
    return res.json({ success: true, synced: roles.length });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/attendance/sync', (req: Request, res: Response) => {
  try {
    const records = Array.isArray(req.body?.records) ? req.body.records : [];
    membershipLifecycleEngine.syncAttendanceRecords(records);
    return res.json({ success: true, synced: records.length });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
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

    const staffCaller = isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist', 'trainer']);
    const overview = membershipLifecycleEngine.getAttendanceOverviewState({
      uid: actorRes.actor.uid,
      isStaff: staffCaller,
    });

    return res.json({ success: true, ...overview });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/attendance/validate-checkin', (req: Request, res: Response) => {
  try {
    const { uid, method, fallbackStatus, fallbackExpiryDateIso, fallbackPlanId, fallbackMemberName, nowMs } =
      req.body || {};
    if (!uid) {
      return res.status(400).json({ allowed: false, error: 'Missing member uid' });
    }
    const validation = membershipLifecycleEngine.validateAccessOrCheckIn({
      uid: String(uid),
      method: typeof method === 'string' ? method : undefined,
      fallbackStatus,
      fallbackExpiryDateIso,
      fallbackPlanId,
      fallbackMemberName,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
    });
    return res.status(validation.allowed ? 200 : 403).json(validation);
  } catch (err: any) {
    return res.status(500).json({ allowed: false, error: 'Check-in validation error', message: err.message });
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

    const staffCaller = isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist', 'trainer']);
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
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to save expected visit', message: err.message });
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
      actorUid,
      actorRole,
      fallbackStatus,
      fallbackExpiryDateIso,
      fallbackPlanId,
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

    const staffCaller = isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist', 'trainer']);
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
      notes: typeof notes === 'string' ? notes : undefined,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      fallbackStatus,
      fallbackExpiryDateIso,
      fallbackPlanId,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Attendance Check-In Error]', err);
    return res.status(500).json({
      success: false,
      allowed: false,
      error: 'Attendance check-in processing error',
      message: err.message,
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
      actorUid,
      actorRole,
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

    const staffCaller = isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist', 'trainer']);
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
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Attendance Departure Error]', err);
    return res.status(500).json({
      success: false,
      error: 'Attendance departure processing error',
      message: err.message,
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
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: 'Failed to correct attendance record',
      message: err.message,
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
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist', 'trainer'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_STAFF',
        error: 'Only authorized staff can read attendance audit logs.',
      });
    }
    return res.json({
      success: true,
      auditLogs: membershipLifecycleEngine.getAttendanceAuditLogs(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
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
      idempotencyKey,
      actorUid,
      actorRole,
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

    const resolvedStaffUid =
      typeof staffUid === 'string' && staffUid.trim() ? staffUid.trim() : actorRes.actor.uid;

    const normalizedDutyRole = normalizeRole(typeof staffRole === 'string' ? staffRole : 'receptionist');
    const safeDutyRole: 'owner' | 'manager' | 'receptionist' | 'trainer' =
      normalizedDutyRole === 'member' ? 'receptionist' : normalizedDutyRole;

    const result = await membershipLifecycleEngine.toggleStaffDutyShift({
      staffUid: resolvedStaffUid,
      staffName: typeof staffName === 'string' && staffName.trim() ? staffName.trim() : 'Staff Member',
      staffRole: safeDutyRole,
      shiftType: typeof shiftType === 'string' && shiftType.trim() ? shiftType.trim() : 'Morning Shift (06:00 - 14:00)',
      notes: typeof notes === 'string' ? notes : undefined,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Staff Duty Shift Error]', err);
    return res.status(500).json({
      success: false,
      error: 'Staff duty shift processing error',
      message: err.message,
    });
  }
});

/**
 * 7. CENTRALIZED PAYMENT MANAGEMENT & AUDIT ENDPOINTS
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
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_FINANCIAL_ACCESS',
        error: 'Only Owner, Manager, or authorized Receptionist can inspect the payment ledger.',
      });
    }

    const { isLiveMerchant } = getRazorpayConfig();
    const orders = Array.from(ordersLedger.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const payments = Array.from(paymentsLedger.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return res.json({
      success: true,
      isLiveMerchant,
      orders,
      payments,
      auditLogs: paymentAuditLogsLedger,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to load payment ledger', message: err.message });
  }
});

app.post('/api/payments/verify-online', async (req: Request, res: Response) => {
  try {
    const {
      orderId,
      razorpayOrderId,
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
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_PAYMENT_VERIFY',
        error: 'Your role cannot verify membership payments.',
      });
    }

    const safeOrderId = sanitizeShortText(orderId, 128);
    if (!safeOrderId) {
      return res.status(400).json({ success: false, error: 'Missing orderId for verification.' });
    }

    const order = ordersLedger.get(safeOrderId);
    const { keyId: rzpKeyId, keySecret: rzpKeySecret, isLiveMerchant } = getRazorpayConfig();
    const nowIso = new Date().toISOString();

    if (order && order.status === 'verified') {
      const existingPay = order.razorpayPaymentId ? paymentsLedger.get(order.razorpayPaymentId) : undefined;
      return res.json({
        success: true,
        alreadyVerified: true,
        order,
        payment: existingPay || null,
      });
    }

    // If order is online Razorpay checkout (card_gateway or Razorpay order without front_desk), require real backend verification
    const targetRzpOrderId = order?.razorpayOrderId || sanitizeShortText(razorpayOrderId, 128);
    const isOnlineGatewayOrder =
      (order && (order.paymentMethod === 'card_gateway' || (order.paymentMethod === 'upi' && Boolean(order.razorpayOrderId)))) ||
      (!order && Boolean(targetRzpOrderId));

    if (isOnlineGatewayOrder) {
      // Check if paymentsLedger already contains a verified captured payment for this order
      const ledgerCaptured = Array.from(paymentsLedger.values()).find(
        (p) => p.orderId === safeOrderId && p.status === 'captured' && p.signatureVerified
      );
      if (ledgerCaptured && order) {
        order.status = 'verified';
        order.razorpayPaymentId = ledgerCaptured.paymentId;
        order.receiptNumber = ledgerCaptured.receiptNumber || makeReceiptNumber(ledgerCaptured.paymentId);
        order.updatedAt = nowIso;
        return res.json({
          success: true,
          verified: true,
          order,
          payment: ledgerCaptured,
        });
      }

      if (isLiveMerchant && targetRzpOrderId) {
        try {
          const authHeader = 'Basic ' + Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
          const rzpRes = await fetch(
            `https://api.razorpay.com/v1/orders/${encodeURIComponent(targetRzpOrderId)}/payments`,
            { headers: { Authorization: authHeader } }
          );
          if (!rzpRes.ok) {
            return res.status(400).json({
              success: false,
              errorCode: 'GATEWAY_LOOKUP_FAILED',
              error: 'Unable to verify order status against Razorpay API.',
            });
          }
          const payload = (await rzpRes.json()) as {
            items?: Array<{ id: string; status: string; amount: number; currency: string; method?: string }>;
          };
          const captured = (payload.items || []).find(
            (p) => (p.status === 'captured' || p.status === 'authorized') && (!order || Number(p.amount) === order.amountPaise)
          );
          if (!captured) {
            return res.status(400).json({
              success: false,
              errorCode: 'PAYMENT_NOT_CAPTURED_BY_GATEWAY',
              error: 'Online gateway has not captured a valid payment for this order yet.',
            });
          }

          if (order) {
            const renewal = membershipLifecycleEngine.applyVerifiedPaymentRenewal({
              uid: order.uid,
              memberName: order.memberName,
              planId: order.planId,
              planName: order.planName,
              durationLabel: order.durationLabel,
              priceDisplay: order.priceDisplay,
              orderId: order.orderId,
              paymentId: captured.id,
              nowMs: Date.now(),
            });
            order.status = 'verified';
            order.razorpayPaymentId = captured.id;
            order.receiptNumber = makeReceiptNumber(captured.id);
            order.paymentDateIso = nowIso.slice(0, 10);
            order.startDateIso = renewal.startDateIso;
            order.expiryDateIso = renewal.expiryDateIso;
            order.verifiedAt = nowIso;
            order.updatedAt = nowIso;
          }

          const payRec: BackendPaymentRecord = {
            paymentId: captured.id,
            orderId: safeOrderId,
            razorpayOrderId: targetRzpOrderId,
            uid: order?.uid || 'unknown',
            memberName: order?.memberName || 'Member',
            planId: order?.planId || 'plan-monthly',
            planName: order?.planName || 'Membership',
            amountInr: order?.amountInr || captured.amount / 100,
            currency: 'INR',
            status: 'captured',
            method: captured.method || order?.paymentMethod || 'upi',
            paymentDateIso: nowIso.slice(0, 10),
            referenceNumber: captured.id,
            receiptNumber: makeReceiptNumber(captured.id),
            recordedByUid: actorRes.actor.uid,
            recordedByName: sanitizeShortText(actorName, 80) || actorRes.actor.role,
            recordedByRole: actorRes.actor.role,
            source: 'online_checkout',
            signatureVerified: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          paymentsLedger.set(captured.id, payRec);
          appendPaymentAuditLog({
            action: 'pending_order_verified',
            orderId: safeOrderId,
            paymentId: captured.id,
            uid: payRec.uid,
            memberName: payRec.memberName,
            amountInr: payRec.amountInr,
            paymentMethod: order?.paymentMethod || 'upi',
            referenceNumber: captured.id,
            paymentDateIso: nowIso.slice(0, 10),
            performedByUid: actorRes.actor.uid,
            performedByName: sanitizeShortText(actorName, 80) || actorRes.actor.role,
            performedByRole: actorRes.actor.role,
            reason: 'Verified via Razorpay order payments lookup',
            notes: sanitizeShortText(notes, 240) || undefined,
            createdAtIso: nowIso,
          });
          return res.json({ success: true, verified: true, order, payment: payRec });
        } catch (err: any) {
          return res.status(502).json({
            success: false,
            error: 'Gateway verification lookup failed.',
            message: err.message,
          });
        }
      }

      // Reject unverified online orders cleanly rather than trusting client-side flags
      return res.status(400).json({
        success: false,
        errorCode: 'ONLINE_PAYMENT_UNVERIFIED',
        error:
          'This online payment has not been verified by the Razorpay gateway signature or webhook. Complete checkout or reconcile with Razorpay.',
      });
    }

    // Front desk / offline pending order verification by authorized staff
    const safeRef = sanitizeShortText(referenceNumber, 120);
    if (safeRef) {
      const lockKey = normalizePaymentReferenceKey(safeRef);
      const existingOwner = offlineReferenceLocks.get(lockKey);
      if (existingOwner && existingOwner !== safeOrderId) {
        return res.status(409).json({
          success: false,
          errorCode: 'DUPLICATE_REFERENCE',
          error: `Reference number "${safeRef}" is already linked to another payment (${existingOwner}).`,
        });
      }
      offlineReferenceLocks.set(lockKey, safeOrderId);
    }

    if (order) {
      const paymentId = `pay_desk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
      const receiptNumber = makeReceiptNumber(paymentId);
      const renewal = membershipLifecycleEngine.applyVerifiedPaymentRenewal({
        uid: order.uid,
        memberName: order.memberName,
        planId: order.planId,
        planName: order.planName,
        durationLabel: order.durationLabel,
        priceDisplay: order.priceDisplay,
        orderId: order.orderId,
        paymentId,
        nowMs: Date.now(),
      });
      order.status = 'verified';
      order.razorpayPaymentId = paymentId;
      order.referenceNumber = safeRef || order.referenceNumber || paymentId;
      order.receiptNumber = receiptNumber;
      order.paymentDateIso = nowIso.slice(0, 10);
      order.recordedByUid = actorRes.actor.uid;
      order.recordedByName = sanitizeShortText(actorName, 80) || actorRes.actor.role;
      order.recordedByRole = actorRes.actor.role;
      order.source = 'staff_offline';
      order.startDateIso = renewal.startDateIso;
      order.expiryDateIso = renewal.expiryDateIso;
      order.verifiedAt = nowIso;
      order.updatedAt = nowIso;

      const payRec: BackendPaymentRecord = {
        paymentId,
        orderId: order.orderId,
        razorpayOrderId: order.razorpayOrderId || '',
        uid: order.uid,
        memberName: order.memberName,
        planId: order.planId,
        planName: order.planName,
        amountInr: order.amountInr,
        currency: 'INR',
        status: 'captured',
        method: order.paymentMethod,
        paymentDateIso: nowIso.slice(0, 10),
        referenceNumber: safeRef || paymentId,
        receiptNumber,
        recordedByUid: actorRes.actor.uid,
        recordedByName: sanitizeShortText(actorName, 80) || actorRes.actor.role,
        recordedByRole: actorRes.actor.role,
        source: 'staff_offline',
        notes: sanitizeShortText(notes, 240) || undefined,
        signatureVerified: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      paymentsLedger.set(paymentId, payRec);
      appendPaymentAuditLog({
        action: 'pending_order_verified',
        orderId: order.orderId,
        paymentId,
        uid: order.uid,
        memberName: order.memberName,
        amountInr: order.amountInr,
        paymentMethod: order.paymentMethod,
        referenceNumber: safeRef || paymentId,
        paymentDateIso: nowIso.slice(0, 10),
        performedByUid: actorRes.actor.uid,
        performedByName: sanitizeShortText(actorName, 80) || actorRes.actor.role,
        performedByRole: actorRes.actor.role,
        reason: 'Front-desk pending order verified',
        notes: sanitizeShortText(notes, 240) || undefined,
        createdAtIso: nowIso,
      });
      return res.json({ success: true, verified: true, order, payment: payRec });
    }

    // Order exists in Firestore as front_desk pending order but not yet in ephemeral memory ledger
    const paymentId = `pay_desk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    return res.json({
      success: true,
      verified: true,
      paymentId,
      receiptNumber: makeReceiptNumber(paymentId),
      verifiedByUid: actorRes.actor.uid,
    });
  } catch (err: any) {
    console.error('[Verify Online Payment Error]', err);
    return res.status(500).json({ success: false, error: 'Payment verification error', message: err.message });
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
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_OFFLINE_PAYMENT',
        error: 'Only Owner, Manager, or authorized Receptionist can record offline payments.',
      });
    }
    if (!canActorAccessBranch(actorRes.actor, typeof req.body?.branchId === 'string' ? req.body.branchId : undefined)) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }

    const safeIdempotency = sanitizeShortText(idempotencyKey, 128);
    if (safeIdempotency && paymentIdempotencyCache.has(safeIdempotency)) {
      const cached = paymentIdempotencyCache.get(safeIdempotency)!;
      return res.status(cached.statusCode).json(cached.body);
    }

    const safeUid = sanitizeShortText(uid, 128);
    const safeMemberName = sanitizeShortText(memberName, 80);
    const safeMethod = sanitizeShortText(paymentMethod, 32) as BackendPaymentMethod;
    const allowedOfflineMethods: BackendPaymentMethod[] = ['cash', 'upi', 'card', 'bank_transfer', 'front_desk'];
    const numericAmount = Number(amountInr);
    const safeDateIso = sanitizeShortText(paymentDateIso, 40) || new Date().toISOString().slice(0, 10);
    const safeRef = sanitizeShortText(referenceNumber, 120);
    const safeNotes = sanitizeShortText(notes, 240);
    const staffName = sanitizeShortText(actorName, 80) || actorRes.actor.role;

    if (!safeUid || !safeMemberName) {
      return res.status(400).json({ success: false, error: 'Member selection (uid and name) is required.' });
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      return res.status(400).json({ success: false, error: 'Payment amount must be greater than ₹0.' });
    }
    if (!allowedOfflineMethods.includes(safeMethod)) {
      return res.status(400).json({ success: false, error: 'Unsupported offline payment method.' });
    }
    if (!/^\d{4}-\d{2}-\d{2}/.test(safeDateIso)) {
      return res.status(400).json({ success: false, error: 'Valid payment date (YYYY-MM-DD) is required.' });
    }

    const refRequiredMethods: BackendPaymentMethod[] = ['upi', 'card', 'bank_transfer'];
    if (refRequiredMethods.includes(safeMethod) && safeRef.length < 3) {
      return res.status(400).json({
        success: false,
        errorCode: 'REFERENCE_REQUIRED',
        error: `A valid transaction reference number is required for ${safeMethod.replace('_', ' ').toUpperCase()} payments.`,
      });
    }

    const safePlanId = sanitizeShortText(planId, 64) || 'custom_charge';
    const catalogPlan = PLAN_CATALOG[safePlanId];
    const safePlanName = sanitizeShortText(planName, 120) || catalogPlan?.tierName || 'Membership Payment';
    const safeDurationLabel = sanitizeShortText(durationLabel, 64) || catalogPlan?.durationLabel || 'Standard Term';
    const safePriceDisplay = sanitizeShortText(priceDisplay, 64) || `₹${numericAmount.toLocaleString('en-IN')}`;

    const currentMem = membershipLifecycleEngine.getMembership(safeUid);
    if (activateMembership !== false && currentMem?.status === 'suspended') {
      return res.status(403).json({
        success: false,
        errorCode: 'MEMBERSHIP_SUSPENDED',
        error: `${safeMemberName}'s membership is suspended. Reinstate it before activating via offline payment.`,
      });
    }

    // Prevent duplicate reference number
    if (safeRef) {
      const normKey = normalizePaymentReferenceKey(safeRef);
      if (offlineReferenceLocks.has(normKey)) {
        return res.status(409).json({
          success: false,
          errorCode: 'DUPLICATE_REFERENCE',
          error: `Duplicate entry prevented: reference "${safeRef}" is already recorded.`,
        });
      }
    } else {
      // For cash/front_desk without reference, prevent duplicate identical same-day entry within 12 hours
      const nowMs = Date.now();
      const dupCash = Array.from(paymentsLedger.values()).find(
        (p) =>
          p.uid === safeUid &&
          p.status === 'captured' &&
          p.planId === safePlanId &&
          p.amountInr === numericAmount &&
          p.method === safeMethod &&
          (p.paymentDateIso || p.createdAt.slice(0, 10)) === safeDateIso.slice(0, 10) &&
          nowMs - new Date(p.createdAt).getTime() < 12 * 3600 * 1000
      );
      if (dupCash) {
        return res.status(409).json({
          success: false,
          errorCode: 'DUPLICATE_OFFLINE_ENTRY',
          error:
            'A matching offline payment for this member, plan, method, and date was already recorded. Enter a distinct receipt reference if this is a second payment.',
        });
      }
    }

    const nowIso = new Date().toISOString();
    const orderId = `ord_off_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const paymentId = `pay_off_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const receiptNumber = makeReceiptNumber(paymentId);

    if (safeRef) {
      offlineReferenceLocks.set(normalizePaymentReferenceKey(safeRef), paymentId);
    }

    let startDateIso: string | undefined;
    let expiryDateIso: string | undefined;
    if (activateMembership !== false && safePlanId !== 'custom_charge') {
      const renewal = membershipLifecycleEngine.applyVerifiedPaymentRenewal({
        uid: safeUid,
        memberName: safeMemberName,
        planId: safePlanId,
        planName: safePlanName,
        durationLabel: safeDurationLabel,
        priceDisplay: safePriceDisplay,
        orderId,
        paymentId,
        nowMs: Date.now(),
      });
      startDateIso = renewal.startDateIso;
      expiryDateIso = renewal.expiryDateIso;
    }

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
      recordedByUid: actorRes.actor.uid,
      recordedByName: staffName,
      recordedByRole: actorRes.actor.role,
      source: 'staff_offline',
      notes: safeNotes || undefined,
      startDateIso,
      expiryDateIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      verifiedAt: nowIso,
    };
    ordersLedger.set(orderId, orderRecord);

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
      recordedByUid: actorRes.actor.uid,
      recordedByName: staffName,
      recordedByRole: actorRes.actor.role,
      source: 'staff_offline',
      notes: safeNotes || undefined,
      signatureVerified: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    paymentsLedger.set(paymentId, paymentRecord);

    const auditRecord = appendPaymentAuditLog({
      action: 'offline_payment_recorded',
      orderId,
      paymentId,
      uid: safeUid,
      memberName: safeMemberName,
      amountInr: numericAmount,
      paymentMethod: safeMethod,
      referenceNumber: safeRef || receiptNumber,
      paymentDateIso: safeDateIso,
      performedByUid: actorRes.actor.uid,
      performedByName: staffName,
      performedByRole: actorRes.actor.role,
      reason: 'Authorized offline payment recorded',
      notes: safeNotes || undefined,
      createdAtIso: nowIso,
    });

    const responseBody = {
      success: true,
      order: orderRecord,
      payment: paymentRecord,
      audit: auditRecord,
      startDateIso,
      expiryDateIso,
    };
    if (safeIdempotency) {
      paymentIdempotencyCache.set(safeIdempotency, { statusCode: 200, body: responseBody });
    }
    return res.status(200).json(responseBody);
  } catch (err: any) {
    console.error('[Record Offline Payment Error]', err);
    return res.status(500).json({ success: false, error: 'Failed to record offline payment', message: err.message });
  }
});

app.post('/api/payments/refund-or-adjust', async (req: Request, res: Response) => {
  try {
    const {
      orderId,
      parentPaymentId,
      uid,
      memberName,
      planId,
      planName,
      originalAmountInr,
      paymentMethod,
      razorpayPaymentId,
      adjustmentType,
      amountInr,
      reason,
      notes,
      idempotencyKey,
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
    if (!isStaffRole(actorRes.actor.role, ['owner', 'manager'])) {
      return res.status(403).json({
        success: false,
        errorCode: 'UNAUTHORIZED_REFUND',
        error: 'Only the Club Owner or authorized Manager can process refunds or payment adjustments.',
      });
    }
    if (!canActorAccessBranch(actorRes.actor, typeof req.body?.branchId === 'string' ? req.body.branchId : undefined)) {
      return res.status(403).json({
        success: false,
        errorCode: 'BRANCH_ACCESS_DENIED',
        error: 'Access denied for target branch.',
      });
    }

    const safeIdempotency = sanitizeShortText(idempotencyKey, 128);
    if (safeIdempotency && paymentIdempotencyCache.has(safeIdempotency)) {
      const cached = paymentIdempotencyCache.get(safeIdempotency)!;
      return res.status(cached.statusCode).json(cached.body);
    }

    const safeOrderId = sanitizeShortText(orderId, 128);
    const safeAdjType = sanitizeShortText(adjustmentType, 32) as
      | 'refund'
      | 'partial_refund'
      | 'correction_credit'
      | 'correction_debit';
    const numericAmt = Number(amountInr);
    const safeReason = sanitizeShortText(reason, 240);
    const safeNotes = sanitizeShortText(notes, 240);
    const staffName = sanitizeShortText(actorName, 80) || actorRes.actor.role;

    if (!safeOrderId) {
      return res.status(400).json({ success: false, error: 'Missing orderId for refund/adjustment.' });
    }
    if (!['refund', 'partial_refund', 'correction_credit', 'correction_debit'].includes(safeAdjType)) {
      return res.status(400).json({ success: false, error: 'Invalid adjustmentType.' });
    }
    if (!Number.isFinite(numericAmt) || numericAmt <= 0 || numericAmt > 10000000) {
      return res.status(400).json({ success: false, error: 'Adjustment amount must be greater than ₹0.' });
    }
    if (safeReason.length < 3) {
      return res.status(400).json({ success: false, error: 'An audit reason (minimum 3 characters) is required.' });
    }

    let order = ordersLedger.get(safeOrderId);
    const nowIso = new Date().toISOString();

    if (!order) {
      const fallbackAmt = Number(originalAmountInr || 0);
      if (!uid || !memberName || fallbackAmt <= 0) {
        return res.status(404).json({ success: false, error: 'Original payment order not found.' });
      }
      order = {
        orderId: safeOrderId,
        razorpayOrderId: '',
        uid: sanitizeShortText(uid, 128),
        memberName: sanitizeShortText(memberName, 80),
        memberContact: '',
        planId: sanitizeShortText(planId, 64) || 'plan-monthly',
        planName: sanitizeShortText(planName, 120) || 'Membership',
        durationLabel: 'Standard Term',
        priceDisplay: `₹${fallbackAmt.toLocaleString('en-IN')}`,
        amountInr: fallbackAmt,
        amountPaise: Math.round(fallbackAmt * 100),
        currency: 'INR',
        paymentMethod: (sanitizeShortText(paymentMethod, 32) as BackendPaymentMethod) || 'upi',
        status: 'verified',
        razorpayPaymentId: sanitizeShortText(razorpayPaymentId, 128) || undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      ordersLedger.set(safeOrderId, order);
    }

    if (order.status === 'pending_verification' || order.status === 'failed' || order.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        error: `Cannot refund or adjust an order in "${order.status}" status.`,
      });
    }

    const isRefund = safeAdjType === 'refund' || safeAdjType === 'partial_refund';
    const priorRefunded = Number(order.refundedAmountInr || 0);
    if (isRefund) {
      if (order.status === 'refunded' || priorRefunded >= order.amountInr) {
        return res.status(409).json({
          success: false,
          errorCode: 'ALREADY_REFUNDED',
          error: 'This payment order has already been fully refunded.',
        });
      }
      if (priorRefunded + numericAmt > order.amountInr) {
        return res.status(400).json({
          success: false,
          error: `Refund amount (₹${numericAmt}) exceeds remaining refundable balance (₹${Math.max(0, order.amountInr - priorRefunded)}).`,
        });
      }
    }

    const targetGatewayPayId = sanitizeShortText(parentPaymentId, 128) || order.razorpayPaymentId || safeOrderId;
    const { keyId: rzpKeyId, keySecret: rzpKeySecret, isLiveMerchant } = getRazorpayConfig();
    let gatewayRefundId = `adj_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    if (isLiveMerchant && isRefund && order.razorpayPaymentId && order.razorpayPaymentId.startsWith('pay_')) {
      try {
        const authHeader = 'Basic ' + Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
        const rzpRefRes = await fetch(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(order.razorpayPaymentId)}/refund`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: authHeader,
            },
            body: JSON.stringify({
              amount: Math.round(numericAmt * 100),
              notes: { orderId: safeOrderId, reason: safeReason, staffUid: actorRes.actor.uid },
            }),
          }
        );
        if (rzpRefRes.ok) {
          const refJson = (await rzpRefRes.json()) as { id?: string };
          if (refJson.id) gatewayRefundId = refJson.id;
        } else {
          const errText = await rzpRefRes.text();
          console.warn('[Razorpay Refund API Warning]', errText);
        }
      } catch (err) {
        console.warn('[Razorpay Refund API Exception]', err);
      }
    }

    const signedAmount =
      safeAdjType === 'correction_credit' ? Math.abs(numericAmt) : -Math.abs(numericAmt);
    const totalRefundedAfter = isRefund ? priorRefunded + Math.abs(numericAmt) : priorRefunded;
    const isFullRefund = isRefund && totalRefundedAfter >= order.amountInr;

    if (isRefund) {
      order.refundedAmountInr = totalRefundedAfter;
      order.refundedAtIso = nowIso;
      order.refundReason = safeReason;
      if (isFullRefund) {
        order.status = 'refunded';
      }
      order.updatedAt = nowIso;
    }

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
      status:
        safeAdjType === 'refund' || isFullRefund
          ? 'refunded'
          : safeAdjType === 'partial_refund'
          ? 'partially_refunded'
          : 'adjustment',
      method: order.paymentMethod,
      paymentDateIso: nowIso.slice(0, 10),
      referenceNumber: gatewayRefundId,
      receiptNumber: makeReceiptNumber(gatewayRefundId),
      recordedByUid: actorRes.actor.uid,
      recordedByName: staffName,
      recordedByRole: actorRes.actor.role,
      source: 'refund_adjustment',
      parentPaymentId: targetGatewayPayId,
      adjustmentType: safeAdjType,
      reason: safeReason,
      notes: safeNotes || undefined,
      signatureVerified: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    paymentsLedger.set(gatewayRefundId, adjustmentPayment);

    const auditRecord = appendPaymentAuditLog({
      action: isRefund ? 'refund_recorded' : 'adjustment_recorded',
      orderId: safeOrderId,
      paymentId: gatewayRefundId,
      uid: order.uid,
      memberName: order.memberName,
      amountInr: signedAmount,
      paymentMethod: order.paymentMethod,
      referenceNumber: gatewayRefundId,
      paymentDateIso: nowIso.slice(0, 10),
      performedByUid: actorRes.actor.uid,
      performedByName: staffName,
      performedByRole: actorRes.actor.role,
      reason: safeReason,
      notes: safeNotes || undefined,
      createdAtIso: nowIso,
    });

    const responseBody = {
      success: true,
      order,
      adjustmentPayment,
      audit: auditRecord,
      isFullRefund,
      totalRefundedInr: totalRefundedAfter,
    };
    if (safeIdempotency) {
      paymentIdempotencyCache.set(safeIdempotency, { statusCode: 200, body: responseBody });
    }
    return res.status(200).json(responseBody);
  } catch (err: any) {
    console.error('[Refund/Adjustment Error]', err);
    return res.status(500).json({ success: false, error: 'Failed to process refund/adjustment', message: err.message });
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
    reqPath.startsWith('/server/')
  ) {
    return res.status(404).end();
  }
  return next();
});

async function startServer() {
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
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    const { isLiveMerchant } = getRazorpayConfig();
    console.log(`[GYM REVOLUTION Server] Running on http://0.0.0.0:${PORT}`);
    console.log(`[Razorpay Webhook URL] ${APP_URL}/api/webhooks/razorpay`);
    console.log(`[Razorpay Status] ${isLiveMerchant ? 'Live Keys Loaded' : 'Test/Sandbox Active'}`);
  });
}

void startServer();
