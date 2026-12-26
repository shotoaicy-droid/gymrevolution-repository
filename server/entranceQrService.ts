/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  buildSetWrite,
  fsCommit,
  fsGetDoc,
  SERVER_TIMESTAMP,
} from './firestoreRest.ts';
import { sanitizeShortText } from './paymentStore.ts';

export interface EntranceQrConfigData {
  settingId: 'entranceQrConfig';
  tokenId: string;
  version: number;
  presenceVerificationEnabled: boolean;
  presenceWindowSeconds: number;
  incompleteThresholdHours: number;
  updatedBy: string;
  updatedByName?: string;
  updatedAtIso?: string;
  regeneratedAtIso?: string;
}

export interface PresenceCodePayload {
  code: string;
  expiresAtMs: number;
  remainingSeconds: number;
  windowSeconds: number;
  tokenId: string;
  version: number;
  presenceVerificationEnabled: boolean;
}

const DEFAULT_TOKEN_ID = 'gr_entrance_main_v1';
const DEFAULT_WINDOW_SECONDS = 60;
const DEFAULT_INCOMPLETE_HOURS = 4;

// Never store this secret in Firestore; reuse QR_SIGNING_SECRET from .env.example or generate ephemeral CSPRNG secret.
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getPresenceSigningSecret(): string {
  const configured =
    process.env.QR_SIGNING_SECRET?.trim() || process.env.QR_PRESENCE_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

function generateTokenId(): string {
  return `gr_ent_${crypto.randomBytes(12).toString('hex')}`;
}

function computeSixDigitCode(tokenId: string, windowIndex: number): string {
  const hmac = crypto
    .createHmac('sha256', getPresenceSigningSecret())
    .update(`${tokenId}:${windowIndex}`)
    .digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const code = binary % 1_000_000;
  return String(code).padStart(6, '0');
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Lightweight in-memory cache of last known config to support immediate fallback reads
let cachedConfig: EntranceQrConfigData | null = null;

export function getDefaultEntranceQrConfig(actorUid = 'system'): EntranceQrConfigData {
  return {
    settingId: 'entranceQrConfig',
    tokenId: cachedConfig?.tokenId || DEFAULT_TOKEN_ID,
    version: cachedConfig?.version || 1,
    presenceVerificationEnabled:
      typeof cachedConfig?.presenceVerificationEnabled === 'boolean'
        ? cachedConfig.presenceVerificationEnabled
        : false,
    presenceWindowSeconds: cachedConfig?.presenceWindowSeconds || DEFAULT_WINDOW_SECONDS,
    incompleteThresholdHours: cachedConfig?.incompleteThresholdHours || DEFAULT_INCOMPLETE_HOURS,
    updatedBy: actorUid,
  };
}

export async function getEntranceQrConfigPersistent(
  idToken?: string
): Promise<EntranceQrConfigData> {
  if (!idToken) {
    return getDefaultEntranceQrConfig();
  }
  try {
    const doc = await fsGetDoc<Record<string, any>>('gymSettings', 'entranceQrConfig', idToken);
    if (!doc?.data || !doc.data.tokenId) {
      return getDefaultEntranceQrConfig();
    }
    const parsed: EntranceQrConfigData = {
      settingId: 'entranceQrConfig',
      tokenId: String(doc.data.tokenId),
      version: Math.max(1, Number(doc.data.version) || 1),
      presenceVerificationEnabled:
        typeof doc.data.presenceVerificationEnabled === 'boolean'
          ? doc.data.presenceVerificationEnabled
          : false,
      presenceWindowSeconds: Math.min(
        300,
        Math.max(15, Number(doc.data.presenceWindowSeconds) || DEFAULT_WINDOW_SECONDS)
      ),
      incompleteThresholdHours: Math.min(
        24,
        Math.max(1, Number(doc.data.incompleteThresholdHours) || DEFAULT_INCOMPLETE_HOURS)
      ),
      updatedBy: String(doc.data.updatedBy || ''),
      updatedByName: doc.data.updatedByName ? String(doc.data.updatedByName) : undefined,
      updatedAtIso: doc.data.updatedAtIso ? String(doc.data.updatedAtIso) : undefined,
      regeneratedAtIso: doc.data.regeneratedAtIso ? String(doc.data.regeneratedAtIso) : undefined,
    };
    cachedConfig = parsed;
    return parsed;
  } catch {
    return getDefaultEntranceQrConfig();
  }
}

export async function ensureOrUpdateEntranceQrConfig(params: {
  idToken: string;
  actorUid: string;
  actorName?: string;
  regenerateToken?: boolean;
  presenceVerificationEnabled?: boolean;
  presenceWindowSeconds?: number;
  incompleteThresholdHours?: number;
}): Promise<EntranceQrConfigData> {
  const existing = await fsGetDoc<Record<string, any>>(
    'gymSettings',
    'entranceQrConfig',
    params.idToken
  ).catch(() => null);

  const nowIso = new Date().toISOString();
  const currentVersion = existing?.data?.version ? Math.max(1, Number(existing.data.version)) : 0;
  const currentTokenId = existing?.data?.tokenId ? String(existing.data.tokenId) : '';

  const tokenId =
    params.regenerateToken || !currentTokenId ? generateTokenId() : currentTokenId;
  const version =
    params.regenerateToken || !currentTokenId ? currentVersion + 1 : Math.max(1, currentVersion);

  const presenceVerificationEnabled =
    typeof params.presenceVerificationEnabled === 'boolean'
      ? params.presenceVerificationEnabled
      : typeof existing?.data?.presenceVerificationEnabled === 'boolean'
      ? existing.data.presenceVerificationEnabled
      : true;

  const presenceWindowSeconds =
    typeof params.presenceWindowSeconds === 'number' && Number.isFinite(params.presenceWindowSeconds)
      ? Math.min(300, Math.max(15, Math.round(params.presenceWindowSeconds)))
      : Math.min(
          300,
          Math.max(15, Number(existing?.data?.presenceWindowSeconds) || DEFAULT_WINDOW_SECONDS)
        );

  const incompleteThresholdHours =
    typeof params.incompleteThresholdHours === 'number' &&
    Number.isFinite(params.incompleteThresholdHours)
      ? Math.min(24, Math.max(1, Math.round(params.incompleteThresholdHours)))
      : Math.min(
          24,
          Math.max(1, Number(existing?.data?.incompleteThresholdHours) || DEFAULT_INCOMPLETE_HOURS)
        );

  const regeneratedAtIso =
    params.regenerateToken || !existing?.data?.regeneratedAtIso
      ? nowIso
      : String(existing.data.regeneratedAtIso);

  const firestorePayload: Record<string, unknown> = {
    settingId: 'entranceQrConfig',
    tokenId,
    version,
    presenceVerificationEnabled,
    presenceWindowSeconds,
    incompleteThresholdHours,
    updatedBy: params.actorUid,
    updatedByName: sanitizeShortText(params.actorName, 80) || 'Owner',
    updatedAtIso: nowIso,
    regeneratedAtIso,
    updatedAt: SERVER_TIMESTAMP,
  };

  await fsCommit(
    [buildSetWrite('gymSettings', 'entranceQrConfig', firestorePayload)],
    params.idToken
  );

  const saved: EntranceQrConfigData = {
    settingId: 'entranceQrConfig',
    tokenId,
    version,
    presenceVerificationEnabled,
    presenceWindowSeconds,
    incompleteThresholdHours,
    updatedBy: params.actorUid,
    updatedByName: sanitizeShortText(params.actorName, 80) || 'Owner',
    updatedAtIso: nowIso,
    regeneratedAtIso,
  };
  cachedConfig = saved;
  return saved;
}

export function getActivePresenceCode(
  config: EntranceQrConfigData,
  nowMs = Date.now()
): PresenceCodePayload {
  const windowSeconds = Math.min(300, Math.max(15, config.presenceWindowSeconds || 60));
  const windowMs = windowSeconds * 1000;
  const windowIndex = Math.floor(nowMs / windowMs);
  const expiresAtMs = (windowIndex + 1) * windowMs;
  const remainingSeconds = Math.max(1, Math.ceil((expiresAtMs - nowMs) / 1000));

  return {
    code: computeSixDigitCode(config.tokenId, windowIndex),
    expiresAtMs,
    remainingSeconds,
    windowSeconds,
    tokenId: config.tokenId,
    version: config.version,
    presenceVerificationEnabled: config.presenceVerificationEnabled,
  };
}

export async function verifyEntranceQrAndPresence(params: {
  idToken: string;
  qrToken?: string;
  presenceCode?: string;
  nowMs?: number;
}): Promise<{
  ok: boolean;
  presenceVerified: boolean;
  qrTokenVersion: number;
  errorCode?: string;
  error?: string;
}> {
  const config = await getEntranceQrConfigPersistent(params.idToken);
  const providedToken = (params.qrToken || '').trim();

  if (!providedToken) {
    return {
      ok: false,
      presenceVerified: false,
      qrTokenVersion: config.version,
      errorCode: 'QR_TOKEN_REQUIRED',
      error: 'Please scan the official Gym Revolution entrance QR code to check in.',
    };
  }

  if (!constantTimeEquals(providedToken, config.tokenId)) {
    return {
      ok: false,
      presenceVerified: false,
      qrTokenVersion: config.version,
      errorCode: 'INVALID_QR_TOKEN',
      error:
        'This QR code is no longer active. Please scan the latest entrance QR displayed at reception.',
    };
  }

  if (!config.presenceVerificationEnabled) {
    return {
      ok: true,
      presenceVerified: false,
      qrTokenVersion: config.version,
    };
  }

  const normalizedCode = String(params.presenceCode || '').replace(/\D+/g, '');
  if (normalizedCode.length !== 6) {
    return {
      ok: false,
      presenceVerified: false,
      qrTokenVersion: config.version,
      errorCode: 'PRESENCE_CODE_REQUIRED',
      error: 'Enter the 6-digit gym verification code shown on the reception screen.',
    };
  }

  const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
  const windowMs = Math.min(300, Math.max(15, config.presenceWindowSeconds || 60)) * 1000;
  const currentWindow = Math.floor(nowMs / windowMs);
  const currentExpected = computeSixDigitCode(config.tokenId, currentWindow);
  const previousExpected = computeSixDigitCode(config.tokenId, currentWindow - 1);

  const valid =
    constantTimeEquals(normalizedCode, currentExpected) ||
    constantTimeEquals(normalizedCode, previousExpected);

  if (!valid) {
    return {
      ok: false,
      presenceVerified: false,
      qrTokenVersion: config.version,
      errorCode: 'INVALID_PRESENCE_CODE',
      error:
        'Verification code is incorrect or expired. Please check the current 6-digit code at reception and try again.',
    };
  }

  return {
    ok: true,
    presenceVerified: true,
    qrTokenVersion: config.version,
  };
}

export async function logAttendanceAttemptAuditBestEffort(params: {
  idToken?: string;
  uid: string;
  memberName: string;
  action: 'duplicate_attempt' | 'invalid_qr_attempt' | 'ineligible_attempt' | 'conflict_attempt';
  performedByUid: string;
  performedByName?: string;
  performedByRole: string;
  reason: string;
  recordId?: string;
  notes?: string;
}): Promise<void> {
  if (!params.idToken) return;
  try {
    const auditId = `aud_att_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const payload: Record<string, unknown> = {
      auditId,
      uid: params.uid,
      memberName: sanitizeShortText(params.memberName, 80) || 'Member',
      action: params.action,
      performedByUid: params.performedByUid,
      performedByName: sanitizeShortText(params.performedByName, 80) || 'User',
      performedByRole: sanitizeShortText(params.performedByRole, 32) || 'member',
      reason: sanitizeShortText(params.reason, 240) || 'Attendance check-in attempt blocked',
      createdAtIso: nowIso,
      createdAt: SERVER_TIMESTAMP,
    };
    if (params.recordId) {
      payload.recordId = sanitizeShortText(params.recordId, 128);
    }
    if (params.notes) {
      payload.notes = sanitizeShortText(params.notes, 240);
    }
    await fsCommit([buildSetWrite('attendanceAuditLogs', auditId, payload, { exists: false })], params.idToken);
  } catch {
    // Non-blocking audit logging; never break the primary attendance response
  }
}
