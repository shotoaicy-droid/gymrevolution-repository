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
import { fsErrorToHttp, fsGetDoc, SERVER_TIMESTAMP, buildUpdateWrite, fsCommit } from './server/firestoreRest.ts';
import {
  completeSandboxPaymentPersistent,
  createOrderPersistent,
  fetchPaymentLedgerPersistent,
  getOrderStatusPersistent,
  recordOfflinePaymentPersistent,
  recordRefundOrAdjustmentPersistent,
  verifyGatewayPaymentPersistent,
  verifyOrCancelOrderByStaffPersistent,
  sanitizeShortText,
} from './server/paymentStore.ts';
import { classWaitlistEngine } from './server/classWaitlistEngine.ts';
import {
  AttendanceCheckInMethod,
  AttendanceDepartureMethod,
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

/**
 * 1. SECURE WEBHOOK ENDPOINT WITH RAW BODY PARSING
 * Razorpay webhook signature verification requires the exact unparsed raw request buffer.
 * Starter Tier Limitation: Unauthenticated external webhooks have no Firebase ID token and cannot
 * write to Firestore without Firebase Admin SDK (Blaze tier). Signature validation still runs strictly.
 */
app.post(
  '/api/webhooks/razorpay',
  express.raw({ type: '*/*' }),
  async (req: Request, res: Response) => {
    try {
      const signatureHeader = req.headers['x-razorpay-signature'] as string | undefined;
      const rawBody = req.body instanceof Buffer ? req.body : Buffer.from(req.body || '');

      const { webhookSecret, keyId, keySecret, isLiveMerchant } = getRazorpayConfig();
      const activeWebhookSecret = webhookSecret || FALLBACK_TEST_SECRET;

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

      let payload: any;
      try {
        payload = JSON.parse(rawBody.toString('utf-8'));
      } catch {
        return res.status(400).json({ error: 'Malformed JSON payload' });
      }

      const eventType = String(payload.event || '');
      const eventEntity = payload.payload?.payment?.entity || payload.payload?.order?.entity || {};
      const orderEntity = payload.payload?.order?.entity || {};
      const notes = eventEntity.notes || orderEntity.notes || {};
      const customOrderId = typeof notes.orderId === 'string' ? notes.orderId : '';

      // If an authenticated staff token is explicitly attached (e.g. admin verification replay), reconcile into Firestore
      const hasBearer = Boolean((req.headers.authorization || '').trim().toLowerCase().startsWith('bearer '));
      if (hasBearer && customOrderId) {
        const actorRes = await resolveRequestActor(req);
        if (actorRes.ok && isStaffRole(actorRes.actor.role, ['owner', 'manager', 'receptionist']) && actorRes.actor.idToken) {
          if (eventType === 'payment.captured' || eventType === 'order.paid') {
            const paymentId = typeof eventEntity.id === 'string' ? eventEntity.id : '';
            const rzpOrderId = String(eventEntity.order_id || orderEntity.id || '');
            if (paymentId && rzpOrderId) {
              const activeSecret = keySecret || FALLBACK_TEST_SECRET;
              const sig = crypto.createHmac('sha256', activeSecret).update(`${rzpOrderId}|${paymentId}`).digest('hex');
              const outcome = await verifyGatewayPaymentPersistent({
                actor: actorRes.actor,
                orderId: customOrderId,
                razorpayOrderId: rzpOrderId,
                razorpayPaymentId: paymentId,
                razorpaySignature: sig,
                isLiveMerchant,
                rzpKeyId: keyId,
                rzpKeySecret: keySecret,
                fallbackTestSecret: FALLBACK_TEST_SECRET,
              });
              return res.status(outcome.statusCode).json(outcome.body);
            }
          } else if (eventType === 'payment.failed') {
            const orderDoc = await fsGetDoc('membershipOrders', customOrderId, actorRes.actor.idToken);
            if (orderDoc && orderDoc.data.status === 'pending_verification') {
              const failReason = sanitizeShortText(
                eventEntity.error_description || eventEntity.error_reason || 'Bank declined payment',
                240
              );
              await fsCommit(
                [
                  buildUpdateWrite(
                    'membershipOrders',
                    customOrderId,
                    { status: 'failed', failureReason: failReason, updatedAt: SERVER_TIMESTAMP },
                    orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
                  ),
                ],
                actorRes.actor.idToken
              );
              return res.status(200).json({ status: 'ok', event: eventType, reconciled: true, orderId: customOrderId });
            }
          }
        }
      }

      return res.status(501).json({
        received: true,
        signatureVerified: true,
        event: eventType,
        orderId: customOrderId || undefined,
        errorCode: 'STARTER_TIER_ADMIN_SDK_UNAVAILABLE',
        error:
          'Unauthenticated gateway webhooks cannot write directly to Firestore on Firebase Starter Tier without Admin SDK. Verify pending orders from Staff Portal or upgrade to Blaze tier.',
      });
    } catch (err: any) {
      const mapped = fsErrorToHttp(err);
      return res.status(mapped.statusCode).json({ error: mapped.error, errorCode: mapped.errorCode });
    }
  }
);

// Standard JSON parsers for remaining application API routes
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/**
 * 2. GATEWAY CONFIGURATION & STATUS
 */
app.get('/api/razorpay/config', (_req: Request, res: Response) => {
  const { keyId, isLiveMerchant: isConfigured } = getRazorpayConfig();
  res.json({
    onlineGatewayConfigured: true,
    gatewayLabel: isConfigured
      ? 'Razorpay Merchant Gateway (Live/Production)'
      : 'Razorpay Sandbox & Persistent Reconciliation',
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
 * 3. CREATE PAYMENT ORDER (PERSISTED IN FIRESTORE)
 */
app.post('/api/razorpay/create-order', async (req: Request, res: Response) => {
  try {
    const { uid, planId, memberName, memberContact, paymentMethod, autoPayConsent, branchId } = req.body || {};
    if (!uid || typeof uid !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid user id (uid)' });
    }
    const actorRes = await resolveRequestActor(req, { actorUid: uid });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ error: actorRes.error, errorCode: actorRes.errorCode });
    }
    const { keyId, keySecret, isLiveMerchant } = getRazorpayConfig();
    const outcome = await createOrderPersistent({
      actor: actorRes.actor,
      uid,
      planId: String(planId || ''),
      memberName: String(memberName || ''),
      memberContact: String(memberContact || ''),
      paymentMethod: String(paymentMethod || 'upi'),
      autoPayConsent: Boolean(autoPayConsent),
      branchId: typeof branchId === 'string' ? branchId : undefined,
      isLiveMerchant,
      rzpKeyId: keyId,
      rzpKeySecret: keySecret,
    });
    return res.status(outcome.statusCode).json(outcome.body);
  } catch (err: any) {
    console.error('[Create Order Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 4. SERVER-SIDE PAYMENT SIGNATURE VERIFICATION (PERSISTED IN FIRESTORE)
 */
app.post('/api/razorpay/verify-payment', async (req: Request, res: Response) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature, uid } = req.body || {};
    if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        success: false,
        error: 'Missing required payment verification parameters',
      });
    }
    const actorRes = await resolveRequestActor(req, { actorUid: typeof uid === 'string' ? uid : undefined });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, error: actorRes.error, errorCode: actorRes.errorCode });
    }
    const { keyId, keySecret, isLiveMerchant } = getRazorpayConfig();
    const result = await verifyGatewayPaymentPersistent({
      actor: actorRes.actor,
      orderId: String(orderId),
      razorpayOrderId: String(razorpayOrderId),
      razorpayPaymentId: String(razorpayPaymentId),
      razorpaySignature: String(razorpaySignature),
      uid: typeof uid === 'string' ? uid : undefined,
      isLiveMerchant,
      rzpKeyId: keyId,
      rzpKeySecret: keySecret,
      fallbackTestSecret: FALLBACK_TEST_SECRET,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Verify Payment Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 4b. SANDBOX SIGNED PAYMENT COMPLETION
 */
app.post('/api/razorpay/complete-sandbox-payment', async (req: Request, res: Response) => {
  if (getRazorpayConfig().isLiveMerchant) {
    return res.status(403).json({ error: 'Sandbox completion is disabled when live Razorpay keys are configured.' });
  }
  try {
    const { orderId, uid, planId, memberName, memberContact, paymentMethod } = req.body || {};
    if (!orderId || !uid) {
      return res.status(400).json({ error: 'Missing orderId or uid' });
    }
    const actorRes = await resolveRequestActor(req, { actorUid: String(uid) });
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ success: false, error: actorRes.error, errorCode: actorRes.errorCode });
    }
    const result = await completeSandboxPaymentPersistent({
      actor: actorRes.actor,
      orderId: String(orderId),
      uid: String(uid),
      planId: typeof planId === 'string' ? planId : undefined,
      memberName: typeof memberName === 'string' ? memberName : undefined,
      memberContact: typeof memberContact === 'string' ? memberContact : undefined,
      paymentMethod: typeof paymentMethod === 'string' ? paymentMethod : undefined,
      fallbackTestSecret: FALLBACK_TEST_SECRET,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Sandbox Payment Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
  }
});

/**
 * 5. GET ORDER RECONCILIATION STATUS (FROM FIRESTORE)
 */
app.get('/api/razorpay/status/:orderId', async (req: Request, res: Response) => {
  try {
    const actorRes = await resolveRequestActor(req);
    if (!actorRes.ok) {
      return res.status(actorRes.statusCode).json({ exists: false, isVerified: false, error: actorRes.error });
    }
    const { isLiveMerchant } = getRazorpayConfig();
    const result = await getOrderStatusPersistent({
      actor: actorRes.actor,
      orderId: req.params.orderId,
      isLiveMerchant,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ exists: false, isVerified: false, error: mapped.error });
  }
});

/**
 * 6. SIMULATION / WEBHOOK SIGNATURE TEST ENDPOINT
 */
app.post('/api/razorpay/simulate-webhook', async (req: Request, res: Response) => {
  try {
    const { eventType, orderId, uid, sendInvalidSignature, replayEventId } = req.body || {};
    const targetOrderId = sanitizeShortText(orderId, 128) || `ord_sim_${Date.now().toString(36)}`;
    const simulatedPayload = {
      entity: 'event',
      account_id: 'acc_gymrevolution_test',
      event: eventType || 'payment.captured',
      event_id: replayEventId || `evt_sim_${Date.now().toString(36)}`,
      payload: {
        payment: {
          entity: {
            id: `pay_sim_${Date.now().toString(36)}`,
            entity: 'payment',
            amount: 599900,
            currency: 'INR',
            status: eventType === 'payment.failed' ? 'failed' : 'captured',
            order_id: `order_sim_${Date.now().toString(36)}`,
            error_description: eventType === 'payment.failed' ? 'Payment was declined by issuing bank.' : undefined,
            notes: { orderId: targetOrderId, uid: uid || '' },
          },
        },
      },
      created_at: Math.floor(Date.now() / 1000),
    };

    const rawString = JSON.stringify(simulatedPayload);
    const { webhookSecret } = getRazorpayConfig();
    const activeSecret = webhookSecret || FALLBACK_TEST_SECRET;
    const computedSignature = sendInvalidSignature
      ? 'invalid_hmac_tampered_signature_hex_000000'
      : crypto.createHmac('sha256', activeSecret).update(Buffer.from(rawString)).digest('hex');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Razorpay-Signature': computedSignature,
    };
    if (typeof req.headers.authorization === 'string') {
      headers.Authorization = req.headers.authorization;
    }

    const webhookRes = await fetch(`http://127.0.0.1:${PORT}/api/webhooks/razorpay`, {
      method: 'POST',
      headers,
      body: rawString,
    });

    const responseJson = await webhookRes.json();
    return res.status(webhookRes.status).json({
      testResult: webhookRes.ok ? 'SUCCESS' : 'REJECTED_AS_EXPECTED',
      httpStatus: webhookRes.status,
      response: responseJson,
      simulatedEvent: simulatedPayload.event,
      simulatedEventId: simulatedPayload.event_id,
    });
  } catch (simErr: any) {
    console.error('[Simulate Webhook Error]', simErr);
    return res.status(500).json({ error: 'Simulation failed', message: simErr.message });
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
        typeof referenceNowMs === 'number' && Number.isFinite(referenceNowMs) ? referenceNowMs : undefined,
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
    if (!uid || !orderId) {
      return res.status(400).json({ success: false, error: 'Missing uid or orderId' });
    }
    const actorRes = await resolveRequestActor(req, { actorUid: String(uid) });
    if (actorRes.ok && actorRes.actor.idToken) {
      const orderDoc = await fsGetDoc('membershipOrders', String(orderId), actorRes.actor.idToken).catch(() => null);
      if (orderDoc && orderDoc.data.status === 'pending_verification') {
        await fsCommit(
          [
            buildUpdateWrite(
              'membershipOrders',
              String(orderId),
              {
                status: 'failed',
                failureReason: sanitizeShortText(reason, 240) || 'Payment failed or cancelled',
                ...(typeof paymentId === 'string' && paymentId.trim()
                  ? { razorpayPaymentId: sanitizeShortText(paymentId, 128) }
                  : {}),
                updatedAt: SERVER_TIMESTAMP,
              },
              orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : undefined
            ),
          ],
          actorRes.actor.idToken
        ).catch(() => undefined);
      }
    }
    const outcome = await membershipLifecycleEngine.recordFailedRenewalPayment({
      uid: String(uid),
      memberName: typeof memberName === 'string' ? memberName : undefined,
      planId: typeof planId === 'string' ? planId : 'plan-monthly',
      orderId: String(orderId),
      paymentId: typeof paymentId === 'string' ? paymentId : undefined,
      reason: typeof reason === 'string' ? reason : undefined,
      idToken: actorRes.ok ? actorRes.actor.idToken : undefined,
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
    return res.json({ success: true, synced: roles.length });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/attendance/sync', (_req: Request, res: Response) => {
  return res.json({ success: true, synced: 0, source: 'firestore' });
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
      branchId: typeof branchId === 'string' ? branchId : undefined,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
      idToken: actorRes.actor.idToken,
    });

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
      branchId: typeof branchId === 'string' ? branchId : undefined,
      nowMs: typeof nowMs === 'number' ? nowMs : undefined,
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
    const { isLiveMerchant } = getRazorpayConfig();
    const result = await fetchPaymentLedgerPersistent({ actor: actorRes.actor, isLiveMerchant });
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
    const { keyId, keySecret, isLiveMerchant } = getRazorpayConfig();
    const result = await verifyOrCancelOrderByStaffPersistent({
      actor: actorRes.actor,
      actorName: sanitizeShortText(actorName, 80) || actorRes.actor.role,
      orderId: safeOrderId,
      decision: decision === 'cancelled' ? 'cancelled' : 'verified',
      razorpayOrderId: typeof razorpayOrderId === 'string' ? razorpayOrderId : undefined,
      referenceNumber: typeof referenceNumber === 'string' ? referenceNumber : undefined,
      notes: typeof notes === 'string' ? notes : undefined,
      isLiveMerchant,
      rzpKeyId: keyId,
      rzpKeySecret: keySecret,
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

    const { keyId, keySecret, isLiveMerchant } = getRazorpayConfig();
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
      isLiveMerchant,
      rzpKeyId: keyId,
      rzpKeySecret: keySecret,
    });
    return res.status(result.statusCode).json(result.body);
  } catch (err: any) {
    console.error('[Refund/Adjustment Error]', err);
    const mapped = fsErrorToHttp(err);
    return res.status(mapped.statusCode).json({ success: false, error: mapped.error, errorCode: mapped.errorCode });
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
