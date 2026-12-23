/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  buildSetWrite,
  buildUpdateWrite,
  fsCommit,
  fsGetDoc,
  fsListCollection,
  SERVER_TIMESTAMP,
} from './firestoreRest.ts';
import type { VerifiedActorContext } from './requestAuth.ts';
import { sanitizeShortText } from './paymentStore.ts';

export type MemberAccountStatus =
  | 'not_activated'
  | 'invitation_pending'
  | 'verification_pending'
  | 'active'
  | 'rejected'
  | 'suspended';
export type MemberInvitationStatus = 'not_invited' | 'sent' | 'activated' | 'expired' | 'cancelled';
export type PhysicalMembershipStatus =
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'frozen'
  | 'suspended'
  | 'cancelled';
export type PhysicalMemberPaymentStatus =
  | 'not_recorded'
  | 'unpaid'
  | 'pending_verification'
  | 'partial'
  | 'verified';

export interface StoredPhysicalMemberDoc {
  memberId: string;
  fullName: string;
  phone: string;
  phoneE164?: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  photoURL?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  preferredGoal?: string;
  planId?: string;
  planName: string;
  membershipType?: string;
  durationLabel: string;
  startDateIso: string;
  expiryDateIso: string;
  status: PhysicalMembershipStatus;
  paymentStatus?: PhysicalMemberPaymentStatus;
  paymentReference?: string;
  notes?: string;
  linkedUid?: string;
  accountStatus?: MemberAccountStatus;
  activatedAtIso?: string;
  invitationStatus?: MemberInvitationStatus;
  activeInvitationId?: string;
  invitedAtIso?: string;
  invitedByUid?: string;
  invitedByName?: string;
  createdByUid?: string;
  createdByName?: string;
  createdAtIso?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export interface DuplicateMemberMatchServer {
  matchField: 'phone' | 'email' | 'memberId';
  member: Pick<
    StoredPhysicalMemberDoc,
    | 'memberId'
    | 'fullName'
    | 'phone'
    | 'email'
    | 'planName'
    | 'status'
    | 'accountStatus'
    | 'expiryDateIso'
    | 'linkedUid'
  >;
}

export interface StoredActivationInviteDoc {
  inviteId: string;
  memberId: string;
  memberName?: string;
  phoneMasked: string;
  status: 'sent' | 'activated' | 'expired' | 'cancelled';
  expiresAtMs: number;
  expiresAtIso: string;
  createdAtIso: string;
  createdByUid: string;
  createdByName?: string;
  createdByRole?: string;
  deliveryChannel?: 'link_manual' | 'sms' | 'whatsapp_manual';
  deliveryStatus?: 'pending_manual_share' | 'sms_not_configured' | 'sent' | 'failed';
  usedAtIso?: string;
  linkedUid?: string;
  cancelledAtIso?: string;
  cancelledByUid?: string;
}

export class ActivationServiceError extends Error {
  statusCode: number;
  errorCode: string;
  duplicate?: DuplicateMemberMatchServer;

  constructor(
    statusCode: number,
    errorCode: string,
    message: string,
    duplicate?: DuplicateMemberMatchServer
  ) {
    super(message);
    this.name = 'ActivationServiceError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.duplicate = duplicate;
  }
}

const MEMBER_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_INVITE_EXPIRY_HOURS = 72;
const LOOKUP_SALT = 'gymrev_member_lookup_v1';

const rateBuckets = new Map<string, { count: number; resetAtMs: number }>();

export function assertRateLimit(bucketKey: string, maxRequests: number, windowMs: number): void {
  const now = Date.now();
  const entry = rateBuckets.get(bucketKey);
  if (!entry || now >= entry.resetAtMs) {
    rateBuckets.set(bucketKey, { count: 1, resetAtMs: now + windowMs });
    return;
  }
  if (entry.count >= maxRequests) {
    throw new ActivationServiceError(
      429,
      'RATE_LIMITED',
      'Too many attempts. Please wait a few minutes before trying again.'
    );
  }
  entry.count += 1;
}

export function normalizePhoneE164Server(raw?: string | null): string {
  const cleaned = String(raw || '').trim().replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : '';
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return '';
}

export function maskPhone(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  const last4 = digits.slice(-4);
  const cc = phoneE164.startsWith('+91') ? '+91 ' : '';
  return `${cc}******${last4}`;
}

export function normalizeMemberIdInput(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_\-]/g, '')
    .slice(0, 64);
}

export function computeLookupHash(memberId: string, phoneE164: string): string {
  const normalizedId = normalizeMemberIdInput(memberId);
  const normalizedPhone = normalizePhoneE164Server(phoneE164);
  return crypto
    .createHash('sha256')
    .update(`${LOOKUP_SALT}:${normalizedId}|${normalizedPhone}`)
    .digest('hex');
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function formatSequentialMemberId(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  return `GR-${String(safeSeq).padStart(6, '0')}`;
}

export function generateUniqueMemberIdCandidate(): string {
  const year = new Date().getFullYear();
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += MEMBER_ID_ALPHABET[bytes[i] % MEMBER_ID_ALPHABET.length];
  }
  return `GR-${year}-${suffix}`;
}

function generateAuditLogId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function isValidMemberStatus(raw: string): PhysicalMembershipStatus {
  if (
    raw === 'active' ||
    raw === 'expiring_soon' ||
    raw === 'expired' ||
    raw === 'frozen' ||
    raw === 'suspended' ||
    raw === 'cancelled'
  ) {
    return raw;
  }
  return 'active';
}

function isValidAccountStatus(raw?: string): MemberAccountStatus | undefined {
  if (
    raw === 'not_activated' ||
    raw === 'invitation_pending' ||
    raw === 'verification_pending' ||
    raw === 'active' ||
    raw === 'rejected' ||
    raw === 'suspended'
  ) {
    return raw;
  }
  return undefined;
}

function isValidPaymentStatus(raw?: string): PhysicalMemberPaymentStatus | undefined {
  if (
    raw === 'not_recorded' ||
    raw === 'unpaid' ||
    raw === 'pending_verification' ||
    raw === 'partial' ||
    raw === 'verified'
  ) {
    return raw;
  }
  return undefined;
}

function sanitizeOptionalPhotoUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 120000) {
    throw new ActivationServiceError(
      400,
      'PHOTO_TOO_LARGE',
      'Profile photo is too large. Please upload a smaller image (under ~90 KB).'
    );
  }
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed) ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }
  throw new ActivationServiceError(
    400,
    'INVALID_PHOTO_URL',
    'Profile photo must be a valid image upload (JPG, PNG, WebP) or HTTPS image URL.'
  );
}

function getLast10Digits(phoneRaw?: string | null): string {
  const digits = String(phoneRaw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function toDuplicateSummary(
  matchField: 'phone' | 'email' | 'memberId',
  pm: StoredPhysicalMemberDoc
): DuplicateMemberMatchServer {
  return {
    matchField,
    member: {
      memberId: pm.memberId,
      fullName: pm.fullName,
      phone: pm.phone,
      email: pm.email,
      planName: pm.planName,
      status: pm.status,
      accountStatus: pm.accountStatus || (pm.linkedUid ? 'active' : 'not_activated'),
      expiryDateIso: pm.expiryDateIso,
      linkedUid: pm.linkedUid,
    },
  };
}

export async function findDuplicatePhysicalMember(params: {
  idToken: string;
  phone?: string;
  email?: string;
  memberId?: string;
  excludeMemberId?: string;
  cachedDocs?: Array<{ id: string; data: StoredPhysicalMemberDoc }>;
}): Promise<DuplicateMemberMatchServer | null> {
  const docs =
    params.cachedDocs ||
    (await fsListCollection<StoredPhysicalMemberDoc>('physicalMembers', params.idToken));
  const exclude = normalizeMemberIdInput(params.excludeMemberId);
  const checkMemberId = normalizeMemberIdInput(params.memberId);
  const checkPhoneE164 = normalizePhoneE164Server(params.phone);
  const checkLast10 = checkPhoneE164 ? getLast10Digits(checkPhoneE164) : '';
  const checkEmail = String(params.email || '').trim().toLowerCase();

  for (const d of docs) {
    const pm = d.data;
    if (!pm) continue;
    const pmId = normalizeMemberIdInput(pm.memberId || d.id);
    if (exclude && pmId === exclude) continue;

    if (checkMemberId && pmId === checkMemberId) {
      return toDuplicateSummary('memberId', { ...pm, memberId: d.id });
    }
    if (checkPhoneE164) {
      const existingE164 = normalizePhoneE164Server(pm.phoneE164 || pm.phone);
      const existingLast10 = getLast10Digits(existingE164 || pm.phone);
      if (
        (existingE164 && existingE164 === checkPhoneE164) ||
        (checkLast10 && checkLast10.length === 10 && existingLast10 === checkLast10)
      ) {
        return toDuplicateSummary('phone', { ...pm, memberId: d.id });
      }
    }
    if (checkEmail && pm.email && pm.email.trim().toLowerCase() === checkEmail) {
      return toDuplicateSummary('email', { ...pm, memberId: d.id });
    }
  }
  return null;
}

export function isSmsProviderConfigured(): boolean {
  return Boolean(
    process.env.SMS_PROVIDER_API_KEY?.trim() && process.env.SMS_PROVIDER_SENDER_ID?.trim()
  );
}

function buildPublicOrigin(reqOrigin?: string): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  if (reqOrigin && /^https?:\/\//i.test(reqOrigin)) {
    return reqOrigin.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export async function createPhysicalMemberWithAutoId(params: {
  actor: VerifiedActorContext;
  actorName: string;
  fullName: string;
  phone: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  photoURL?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  preferredGoal?: string;
  planId?: string;
  planName: string;
  membershipType?: string;
  durationLabel: string;
  startDateIso: string;
  expiryDateIso: string;
  status: string;
  paymentStatus?: string;
  paymentReference?: string;
  notes?: string;
}): Promise<{ member: StoredPhysicalMemberDoc }> {
  const { actor } = params;
  if (!actor.idToken) {
    throw new ActivationServiceError(401, 'AUTH_REQUIRED', 'Authentication token required.');
  }

  const fullName = sanitizeShortText(params.fullName, 80);
  const phoneE164 = normalizePhoneE164Server(params.phone);
  const planName = sanitizeShortText(params.planName, 120);
  const durationLabel = sanitizeShortText(params.durationLabel, 64) || '1 Month';
  const startDateIso =
    sanitizeShortText(params.startDateIso, 32) || new Date().toISOString().slice(0, 10);
  const expiryDateIso = sanitizeShortText(params.expiryDateIso, 32);
  const email = params.email ? sanitizeShortText(params.email, 160).toLowerCase() : '';
  const dateOfBirth = params.dateOfBirth ? sanitizeShortText(params.dateOfBirth, 20) : '';
  const gender = params.gender ? sanitizeShortText(params.gender, 30) : '';
  const photoURL = sanitizeOptionalPhotoUrl(params.photoURL);
  const address = params.address ? sanitizeShortText(params.address, 300) : '';
  const emergencyContactName = params.emergencyContactName
    ? sanitizeShortText(params.emergencyContactName, 80)
    : '';
  const emergencyContactPhone = params.emergencyContactPhone
    ? sanitizeShortText(params.emergencyContactPhone, 24)
    : '';
  const preferredGoal = params.preferredGoal ? sanitizeShortText(params.preferredGoal, 80) : '';
  const planId = params.planId ? sanitizeShortText(params.planId, 64) : '';
  const membershipType = params.membershipType ? sanitizeShortText(params.membershipType, 64) : '';
  const paymentStatus = isValidPaymentStatus(params.paymentStatus) || 'not_recorded';
  const paymentReference = params.paymentReference
    ? sanitizeShortText(params.paymentReference, 120)
    : '';
  const notes = params.notes ? sanitizeShortText(params.notes, 600) : '';
  const status = isValidMemberStatus(params.status);

  if (!fullName || !phoneE164 || !planName || !expiryDateIso) {
    throw new ActivationServiceError(
      400,
      'INVALID_INPUT',
      'Full name, valid mobile number, plan name, and expiry date are required.'
    );
  }

  // Load existing physicalMembers once for duplicate check and initial sequential seed
  const existingDocs = await fsListCollection<StoredPhysicalMemberDoc>(
    'physicalMembers',
    actor.idToken
  );
  const duplicate = await findDuplicatePhysicalMember({
    idToken: actor.idToken,
    phone: phoneE164,
    email: email || undefined,
    cachedDocs: existingDocs,
  });
  if (duplicate) {
    const label = duplicate.matchField === 'phone' ? 'mobile number' : 'email address';
    throw new ActivationServiceError(
      409,
      'DUPLICATE_MEMBER',
      `A member profile already exists with this ${label} (${duplicate.member.memberId} — ${duplicate.member.fullName}). Please review or update the existing record instead of creating a duplicate.`,
      duplicate
    );
  }

  let maxExistingSeq = 0;
  for (const doc of existingDocs) {
    const match = /^GR-(\d{6,})$/.exec(String(doc.id || doc.data?.memberId || ''));
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxExistingSeq) {
        maxExistingSeq = parsed;
      }
    }
  }

  const nowIso = new Date().toISOString();
  const masked = maskPhone(phoneE164);
  const actorDisplay = sanitizeShortText(params.actorName, 80) || actor.role;

  // Atomic optimistic-concurrency loop using memberIdCounters/global updateTime precondition
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const counterRes = await fsGetDoc<{ counterId: string; seq: number }>(
      'memberIdCounters',
      'global',
      actor.idToken
    ).catch(() => null);

    const currentSeq =
      counterRes?.data && typeof counterRes.data.seq === 'number' && counterRes.data.seq >= 0
        ? counterRes.data.seq
        : 0;
    const nextSeq = Math.max(currentSeq, maxExistingSeq) + 1;
    const memberId = formatSequentialMemberId(nextSeq);
    const lookupId = computeLookupHash(memberId, phoneE164);
    const logId = generateAuditLogId('act_pre');

    const memberDoc: StoredPhysicalMemberDoc = {
      memberId,
      fullName,
      phone: phoneE164,
      phoneE164,
      ...(email ? { email } : {}),
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(gender ? { gender } : {}),
      ...(photoURL ? { photoURL } : {}),
      ...(address ? { address } : {}),
      ...(emergencyContactName ? { emergencyContactName } : {}),
      ...(emergencyContactPhone ? { emergencyContactPhone } : {}),
      ...(preferredGoal ? { preferredGoal } : {}),
      ...(planId ? { planId } : {}),
      planName,
      ...(membershipType ? { membershipType } : {}),
      durationLabel,
      startDateIso,
      expiryDateIso,
      status,
      paymentStatus,
      ...(paymentReference ? { paymentReference } : {}),
      ...(notes ? { notes } : {}),
      accountStatus: 'not_activated',
      invitationStatus: 'not_invited',
      createdByUid: actor.uid,
      createdByName: actorDisplay,
      createdAtIso: nowIso,
      updatedByUid: actor.uid,
      updatedByName: actorDisplay,
      updatedAtIso: nowIso,
    };

    const counterPrecondition = counterRes?.updateTime
      ? { updateTime: counterRes.updateTime }
      : { exists: false };

    try {
      await fsCommit(
        [
          buildSetWrite(
            'memberIdCounters',
            'global',
            {
              counterId: 'global',
              seq: nextSeq,
              updatedAt: SERVER_TIMESTAMP,
            },
            counterPrecondition
          ),
          buildSetWrite(
            'physicalMembers',
            memberId,
            {
              ...memberDoc,
              updatedAt: SERVER_TIMESTAMP,
            },
            { exists: false }
          ),
          buildSetWrite('memberActivationLookup', lookupId, {
            lookupId,
            memberId,
            phoneMasked: masked,
            alreadyLinked: false,
            accountStatus: 'not_activated',
            updatedAt: SERVER_TIMESTAMP,
          }),
          buildSetWrite('memberActivationAuditLogs', logId, {
            logId,
            action: 'member_preregistered',
            memberId,
            actorUid: actor.uid,
            actorName: actorDisplay,
            actorRole: actor.role,
            note: `Pre-registered member profile ${memberId} for ${fullName} (online account: Not Activated)`,
            details: `Plan: ${planName} | Status: ${status} | Payment status: ${paymentStatus}`,
            createdAtIso: nowIso,
            createdAt: SERVER_TIMESTAMP,
          }),
        ],
        actor.idToken
      );
      return { member: memberDoc };
    } catch (err: any) {
      const msg = String(err?.firestoreStatus || err?.message || '');
      if (
        msg.includes('ALREADY_EXISTS') ||
        msg.includes('FAILED_PRECONDITION') ||
        msg.includes('ABORTED')
      ) {
        maxExistingSeq = Math.max(maxExistingSeq, nextSeq);
        await new Promise((r) => setTimeout(r, 25 + Math.floor(Math.random() * 50)));
        continue;
      }
      throw err;
    }
  }

  throw new ActivationServiceError(
    500,
    'MEMBER_ID_GENERATION_FAILED',
    'Could not allocate a unique sequential Member ID after multiple attempts. Please retry.'
  );
}

export async function updatePhysicalMemberProfile(params: {
  actor: VerifiedActorContext;
  actorName: string;
  memberId: string;
  updates: {
    fullName?: string;
    phone?: string;
    email?: string;
    dateOfBirth?: string;
    gender?: string;
    photoURL?: string;
    address?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    preferredGoal?: string;
    planId?: string;
    planName?: string;
    membershipType?: string;
    durationLabel?: string;
    startDateIso?: string;
    expiryDateIso?: string;
    status?: string;
    accountStatus?: string;
    paymentStatus?: string;
    paymentReference?: string;
    notes?: string;
  };
}): Promise<{ member: StoredPhysicalMemberDoc }> {
  const { actor } = params;
  if (!actor.idToken) {
    throw new ActivationServiceError(401, 'AUTH_REQUIRED', 'Authentication token required.');
  }
  const memberId = normalizeMemberIdInput(params.memberId);
  if (!memberId) {
    throw new ActivationServiceError(400, 'INVALID_MEMBER_ID', 'Member ID is required.');
  }

  const existingRes = await fsGetDoc<StoredPhysicalMemberDoc>(
    'physicalMembers',
    memberId,
    actor.idToken
  );
  if (!existingRes?.data) {
    throw new ActivationServiceError(404, 'MEMBER_NOT_FOUND', 'Gym member record not found.');
  }
  const existing = existingRes.data;
  const u = params.updates || {};
  const patch: Record<string, unknown> = {};
  const changedFields: string[] = [];

  if (u.fullName !== undefined) {
    const val = sanitizeShortText(u.fullName, 80);
    if (!val) {
      throw new ActivationServiceError(400, 'INVALID_INPUT', 'Full name cannot be empty.');
    }
    if (val !== existing.fullName) {
      patch.fullName = val;
      changedFields.push('fullName');
    }
  }

  let nextPhoneE164 = normalizePhoneE164Server(existing.phoneE164 || existing.phone);
  let phoneChanged = false;
  if (u.phone !== undefined) {
    const val = normalizePhoneE164Server(u.phone);
    if (!val) {
      throw new ActivationServiceError(400, 'INVALID_PHONE', 'Please enter a valid mobile number.');
    }
    if (val !== nextPhoneE164) {
      const dup = await findDuplicatePhysicalMember({
        idToken: actor.idToken,
        phone: val,
        excludeMemberId: memberId,
      });
      if (dup) {
        throw new ActivationServiceError(
          409,
          'DUPLICATE_MEMBER',
          `That mobile number is already assigned to ${dup.member.memberId} (${dup.member.fullName}).`,
          dup
        );
      }
      patch.phone = val;
      patch.phoneE164 = val;
      nextPhoneE164 = val;
      phoneChanged = true;
      changedFields.push('phone');
    }
  }

  if (u.email !== undefined) {
    const val = sanitizeShortText(u.email, 160).toLowerCase();
    if (val && val !== (existing.email || '').toLowerCase()) {
      const dup = await findDuplicatePhysicalMember({
        idToken: actor.idToken,
        email: val,
        excludeMemberId: memberId,
      });
      if (dup) {
        throw new ActivationServiceError(
          409,
          'DUPLICATE_MEMBER',
          `That email address is already assigned to ${dup.member.memberId} (${dup.member.fullName}).`,
          dup
        );
      }
    }
    if (val !== (existing.email || '')) {
      patch.email = val;
      changedFields.push('email');
    }
  }

  const optionalShortMap: Array<[keyof typeof u, number]> = [
    ['dateOfBirth', 20],
    ['gender', 30],
    ['address', 300],
    ['emergencyContactName', 80],
    ['emergencyContactPhone', 24],
    ['preferredGoal', 80],
    ['planId', 64],
    ['planName', 120],
    ['membershipType', 64],
    ['durationLabel', 64],
    ['startDateIso', 32],
    ['expiryDateIso', 32],
    ['paymentReference', 120],
    ['notes', 600],
  ];

  for (const [key, maxLen] of optionalShortMap) {
    if (u[key] !== undefined) {
      const val = sanitizeShortText(String(u[key] || ''), maxLen);
      const prev = String((existing as any)[key] || '');
      if (val !== prev) {
        patch[key] = val;
        changedFields.push(key);
      }
    }
  }

  if (u.photoURL !== undefined) {
    const nextPhoto = sanitizeOptionalPhotoUrl(u.photoURL);
    if (nextPhoto !== (existing.photoURL || '')) {
      patch.photoURL = nextPhoto;
      changedFields.push('photoURL');
    }
  }

  let statusChanged = false;
  if (u.status !== undefined) {
    const nextStatus = isValidMemberStatus(u.status);
    if (nextStatus !== existing.status) {
      patch.status = nextStatus;
      statusChanged = true;
      changedFields.push(`status:${existing.status}->${nextStatus}`);
    }
  }

  if (u.accountStatus !== undefined) {
    const nextAcc = isValidAccountStatus(u.accountStatus);
    if (nextAcc && nextAcc !== (existing.accountStatus || 'not_activated')) {
      patch.accountStatus = nextAcc;
      statusChanged = true;
      changedFields.push(`accountStatus:${existing.accountStatus || 'not_activated'}->${nextAcc}`);
    }
  }

  if (u.paymentStatus !== undefined) {
    const nextPay = isValidPaymentStatus(u.paymentStatus);
    if (nextPay && nextPay !== (existing.paymentStatus || 'not_recorded')) {
      patch.paymentStatus = nextPay;
      changedFields.push(`paymentStatus:${nextPay}`);
    }
  }

  if (changedFields.length === 0) {
    return { member: { ...existing, memberId } };
  }

  const nowIso = new Date().toISOString();
  const actorDisplay = sanitizeShortText(params.actorName, 80) || actor.role;
  patch.updatedByUid = actor.uid;
  patch.updatedByName = actorDisplay;
  patch.updatedAtIso = nowIso;
  patch.updatedAt = SERVER_TIMESTAMP;

  const logId = generateAuditLogId('act_upd');
  const writes = [
    buildUpdateWrite('physicalMembers', memberId, patch),
    buildSetWrite('memberActivationAuditLogs', logId, {
      logId,
      action: statusChanged ? 'member_status_updated' : 'member_profile_updated',
      memberId,
      actorUid: actor.uid,
      actorName: actorDisplay,
      actorRole: actor.role,
      note: `Updated member ${memberId}: ${changedFields.join(', ')}`.slice(0, 300),
      details: `Fields updated: ${changedFields.join(', ')}`.slice(0, 500),
      createdAtIso: nowIso,
      createdAt: SERVER_TIMESTAMP,
    }),
  ];

  // Keep lookup hash index synchronized when phone or accountStatus changes
  if (nextPhoneE164 && (phoneChanged || u.accountStatus !== undefined)) {
    const lookupId = computeLookupHash(memberId, nextPhoneE164);
    const effectiveAcc = (patch.accountStatus as MemberAccountStatus) || existing.accountStatus || 'not_activated';
    writes.push(
      buildSetWrite('memberActivationLookup', lookupId, {
        lookupId,
        memberId,
        phoneMasked: maskPhone(nextPhoneE164),
        alreadyLinked: Boolean(existing.linkedUid),
        accountStatus: effectiveAcc,
        updatedAt: SERVER_TIMESTAMP,
      })
    );
  }

  await fsCommit(writes, actor.idToken);

  const merged: StoredPhysicalMemberDoc = {
    ...existing,
    ...(patch as Partial<StoredPhysicalMemberDoc>),
    memberId,
  };
  return { member: merged };
}

export async function listMemberAuditLogs(
  actor: VerifiedActorContext,
  memberId: string
): Promise<Array<Record<string, any>>> {
  if (!actor.idToken) {
    throw new ActivationServiceError(401, 'AUTH_REQUIRED', 'Authentication token required.');
  }
  const normalizedId = normalizeMemberIdInput(memberId);
  if (!normalizedId) {
    throw new ActivationServiceError(400, 'INVALID_MEMBER_ID', 'Member ID is required.');
  }
  const docs = await fsListCollection<Record<string, any>>(
    'memberActivationAuditLogs',
    actor.idToken
  );
  return docs
    .map((d) => ({ ...(d.data as Record<string, any>), logId: String(d.data?.logId || d.id) }) as Record<string, any>)
    .filter((l) => normalizeMemberIdInput(l.memberId) === normalizedId)
    .sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')));
}

export async function importPhysicalMembersWithAutoIds(params: {
  actor: VerifiedActorContext;
  actorName: string;
  rows: Array<{
    memberId?: string;
    fullName: string;
    phone: string;
    email?: string;
    planName: string;
    durationLabel: string;
    startDateIso: string;
    expiryDateIso: string;
    status?: string;
  }>;
}): Promise<{ imported: StoredPhysicalMemberDoc[]; skipped: number }> {
  const { actor } = params;
  if (!actor.idToken) {
    throw new ActivationServiceError(401, 'AUTH_REQUIRED', 'Authentication token required.');
  }
  const imported: StoredPhysicalMemberDoc[] = [];
  let skipped = 0;
  const nowIso = new Date().toISOString();

  const existingDocs = await fsListCollection<StoredPhysicalMemberDoc>(
    'physicalMembers',
    actor.idToken
  );

  for (const row of params.rows.slice(0, 100)) {
    const fullName = sanitizeShortText(row.fullName, 80);
    const phoneE164 = normalizePhoneE164Server(row.phone);
    const planName = sanitizeShortText(row.planName, 120) || 'Offline Plan';
    const durationLabel = sanitizeShortText(row.durationLabel, 64) || '1 Month';
    const startDateIso = sanitizeShortText(row.startDateIso, 32) || nowIso.slice(0, 10);
    const expiryDateIso = sanitizeShortText(row.expiryDateIso, 32) || nowIso.slice(0, 10);
    const status = isValidMemberStatus(row.status || 'active');
    const email = row.email ? sanitizeShortText(row.email, 160).toLowerCase() : '';

    if (!fullName || !phoneE164) {
      skipped += 1;
      continue;
    }

    const providedId = normalizeMemberIdInput(row.memberId);
    const dup = await findDuplicatePhysicalMember({
      idToken: actor.idToken,
      phone: phoneE164,
      email: email || undefined,
      memberId: providedId && providedId.length >= 3 ? providedId : undefined,
      cachedDocs: existingDocs,
    });
    if (dup) {
      skipped += 1;
      continue;
    }

    if (providedId && providedId.length >= 3 && /^[A-Z0-9_\-]+$/.test(providedId)) {
      const memberDoc: StoredPhysicalMemberDoc = {
        memberId: providedId,
        fullName,
        phone: phoneE164,
        phoneE164,
        ...(email ? { email } : {}),
        planName,
        durationLabel,
        startDateIso,
        expiryDateIso,
        status,
        paymentStatus: 'not_recorded',
        accountStatus: 'not_activated',
        invitationStatus: 'not_invited',
        createdByUid: actor.uid,
        createdByName: sanitizeShortText(params.actorName, 80) || actor.role,
        createdAtIso: nowIso,
      };
      const lookupId = computeLookupHash(providedId, phoneE164);
      await fsCommit(
        [
          buildSetWrite(
            'physicalMembers',
            providedId,
            { ...memberDoc, updatedAt: SERVER_TIMESTAMP },
            { exists: false }
          ),
          buildSetWrite('memberActivationLookup', lookupId, {
            lookupId,
            memberId: providedId,
            phoneMasked: maskPhone(phoneE164),
            alreadyLinked: false,
            accountStatus: 'not_activated',
            updatedAt: SERVER_TIMESTAMP,
          }),
        ],
        actor.idToken
      );
      existingDocs.push({ id: providedId, path: `physicalMembers/${providedId}`, data: memberDoc });
      imported.push(memberDoc);
    } else {
      try {
        const res = await createPhysicalMemberWithAutoId({
          actor,
          actorName: params.actorName,
          fullName,
          phone: phoneE164,
          email: email || undefined,
          planName,
          durationLabel,
          startDateIso,
          expiryDateIso,
          status,
        });
        existingDocs.push({
          id: res.member.memberId,
          path: `physicalMembers/${res.member.memberId}`,
          data: res.member,
        });
        imported.push(res.member);
      } catch {
        skipped += 1;
      }
    }
  }

  return { imported, skipped };
}

export async function lookupMemberForActivation(params: {
  memberId: string;
  phone: string;
  ipKey: string;
}): Promise<{
  eligible: boolean;
  alreadyLinked: boolean;
  memberId: string;
  phoneMasked: string;
  phoneE164: string;
  accountStatus: MemberAccountStatus;
}> {
  assertRateLimit(`lookup:${params.ipKey}`, 15, 15 * 60_000);
  const memberId = normalizeMemberIdInput(params.memberId);
  const phoneE164 = normalizePhoneE164Server(params.phone);

  if (!memberId || !phoneE164) {
    throw new ActivationServiceError(
      400,
      'INVALID_INPUT',
      'Please enter your gym-generated Member ID and registered mobile number.'
    );
  }

  const lookupId = computeLookupHash(memberId, phoneE164);
  const doc = await fsGetDoc<{
    lookupId: string;
    memberId: string;
    phoneMasked: string;
    alreadyLinked: boolean;
    accountStatus: MemberAccountStatus;
  }>('memberActivationLookup', lookupId);

  if (!doc || !doc.data) {
    throw new ActivationServiceError(
      404,
      'DETAILS_NOT_MATCHED',
      'We could not verify those details. Please check your Member ID and registered mobile number, or contact gym reception for assistance.'
    );
  }

  if (doc.data.alreadyLinked || doc.data.accountStatus === 'active') {
    return {
      eligible: false,
      alreadyLinked: true,
      memberId: doc.data.memberId,
      phoneMasked: doc.data.phoneMasked,
      phoneE164,
      accountStatus: 'active',
    };
  }

  if (doc.data.accountStatus === 'suspended') {
    throw new ActivationServiceError(
      403,
      'ACCOUNT_SUSPENDED',
      'This online account is suspended. Please contact gym reception for assistance.'
    );
  }

  return {
    eligible: true,
    alreadyLinked: false,
    memberId: doc.data.memberId,
    phoneMasked: doc.data.phoneMasked,
    phoneE164,
    accountStatus: doc.data.accountStatus,
  };
}

export async function verifyActivationInvite(params: {
  inviteToken: string;
  ipKey: string;
}): Promise<{
  valid: boolean;
  status: 'sent' | 'activated' | 'expired' | 'cancelled';
  memberId: string;
  memberName?: string;
  phoneMasked: string;
  expiresAtIso: string;
}> {
  assertRateLimit(`invite_verify:${params.ipKey}`, 25, 15 * 60_000);
  const rawToken = String(params.inviteToken || '').trim();
  if (!rawToken || rawToken.length < 20) {
    throw new ActivationServiceError(
      400,
      'INVALID_INVITE',
      'This activation link is invalid. Please request a new invitation from gym reception.'
    );
  }

  const inviteId = hashInviteToken(rawToken);
  const doc = await fsGetDoc<StoredActivationInviteDoc>('memberActivationInvites', inviteId);
  if (!doc || !doc.data) {
    throw new ActivationServiceError(
      404,
      'INVITE_NOT_FOUND',
      'This activation link was not found or has been revoked. Please contact gym reception.'
    );
  }

  const inv = doc.data;
  const expired = inv.expiresAtMs <= Date.now();
  const effectiveStatus = inv.status === 'sent' && expired ? 'expired' : inv.status;

  if (effectiveStatus === 'activated') {
    return {
      valid: false,
      status: 'activated',
      memberId: inv.memberId,
      memberName: inv.memberName,
      phoneMasked: inv.phoneMasked,
      expiresAtIso: inv.expiresAtIso,
    };
  }

  if (effectiveStatus === 'cancelled') {
    return {
      valid: false,
      status: 'cancelled',
      memberId: inv.memberId,
      memberName: inv.memberName,
      phoneMasked: inv.phoneMasked,
      expiresAtIso: inv.expiresAtIso,
    };
  }

  if (effectiveStatus === 'expired') {
    return {
      valid: false,
      status: 'expired',
      memberId: inv.memberId,
      memberName: inv.memberName,
      phoneMasked: inv.phoneMasked,
      expiresAtIso: inv.expiresAtIso,
    };
  }

  return {
    valid: true,
    status: 'sent',
    memberId: inv.memberId,
    memberName: inv.memberName,
    phoneMasked: inv.phoneMasked,
    expiresAtIso: inv.expiresAtIso,
  };
}

export async function completeMemberActivation(params: {
  actor: VerifiedActorContext;
  memberId?: string;
  inviteToken?: string;
  fullNameFallback?: string;
}): Promise<{
  memberId: string;
  fullName: string;
  membershipStatus: PhysicalMembershipStatus;
  accountStatus: MemberAccountStatus;
  planName: string;
  expiryDateIso: string;
  method: 'self_activation' | 'staff_invitation';
  alreadyLinkedToSelf?: boolean;
}> {
  const { actor } = params;
  if (!actor.idToken) {
    throw new ActivationServiceError(401, 'AUTH_REQUIRED', 'Authentication token required.');
  }

  const verifiedPhoneE164 = normalizePhoneE164Server(actor.phoneNumber);
  if (!verifiedPhoneE164) {
    throw new ActivationServiceError(
      403,
      'PHONE_OTP_REQUIRED',
      'Please verify your registered mobile number via OTP before activating your membership.'
    );
  }

  let targetMemberId = normalizeMemberIdInput(params.memberId);
  let inviteId: string | undefined;
  let inviteDoc: StoredActivationInviteDoc | undefined;
  let method: 'self_activation' | 'staff_invitation' = 'self_activation';

  if (params.inviteToken && params.inviteToken.trim()) {
    method = 'staff_invitation';
    inviteId = hashInviteToken(params.inviteToken);
    const invRes = await fsGetDoc<StoredActivationInviteDoc>(
      'memberActivationInvites',
      inviteId,
      actor.idToken
    );
    if (!invRes?.data) {
      throw new ActivationServiceError(
        404,
        'INVITE_NOT_FOUND',
        'This activation link is invalid or has been revoked.'
      );
    }
    inviteDoc = invRes.data;
    if (inviteDoc.status === 'activated') {
      throw new ActivationServiceError(
        409,
        'INVITE_ALREADY_USED',
        'This activation invitation has already been used. Please sign in to your account.'
      );
    }
    if (inviteDoc.status === 'cancelled') {
      throw new ActivationServiceError(
        410,
        'INVITE_CANCELLED',
        'This activation invitation was cancelled. Please contact gym reception for a new one.'
      );
    }
    if (inviteDoc.expiresAtMs <= Date.now()) {
      throw new ActivationServiceError(
        410,
        'INVITE_EXPIRED',
        'This activation link has expired. Please contact gym reception for a new invitation.'
      );
    }
    targetMemberId = normalizeMemberIdInput(inviteDoc.memberId);
  }

  if (!targetMemberId) {
    throw new ActivationServiceError(400, 'MEMBER_ID_REQUIRED', 'Member ID is required.');
  }

  // Enforce 1 Firebase UID <-> 1 Physical Member Record
  const existingUidLink = await fsGetDoc<{ uid: string; memberId: string }>(
    'memberUidLinks',
    actor.uid,
    actor.idToken
  ).catch(() => null);
  if (existingUidLink?.data && existingUidLink.data.memberId !== targetMemberId) {
    throw new ActivationServiceError(
      409,
      'UID_ALREADY_LINKED',
      `This login account is already linked to Member ID ${existingUidLink.data.memberId}. Please use a different account or contact gym reception.`
    );
  }

  // Read physicalMembers/{memberId} using caller ID token (Firestore rule verifies phone_number matches!)
  const pmRes = await fsGetDoc<StoredPhysicalMemberDoc>(
    'physicalMembers',
    targetMemberId,
    actor.idToken
  ).catch((err: any) => {
    if (err?.firestoreStatus === 'PERMISSION_DENIED' || err?.httpStatus === 403) {
      throw new ActivationServiceError(
        403,
        'PHONE_MISMATCH',
        'The verified mobile number does not match the mobile number registered with this Member ID. Contact gym reception to update your registered number.'
      );
    }
    throw err;
  });

  if (!pmRes?.data) {
    throw new ActivationServiceError(
      404,
      'MEMBER_NOT_FOUND',
      'We could not find a matching gym member record.'
    );
  }

  const pm = pmRes.data;
  const storedPhoneE164 = normalizePhoneE164Server(pm.phoneE164 || pm.phone);
  if (!storedPhoneE164 || storedPhoneE164 !== verifiedPhoneE164) {
    throw new ActivationServiceError(
      403,
      'PHONE_MISMATCH',
      'The verified mobile number does not match the mobile number on file for this Member ID.'
    );
  }

  if (pm.linkedUid && pm.linkedUid !== actor.uid) {
    throw new ActivationServiceError(
      409,
      'ALREADY_LINKED',
      'This gym membership is already linked to an online account. Please log in instead or contact gym reception.'
    );
  }

  if (pm.linkedUid === actor.uid) {
    return {
      memberId: pm.memberId,
      fullName: pm.fullName,
      membershipStatus: pm.status,
      accountStatus: 'active',
      planName: pm.planName,
      expiryDateIso: pm.expiryDateIso,
      method,
      alreadyLinkedToSelf: true,
    };
  }

  const nowIso = new Date().toISOString();
  const parsedExpiryMs = Date.parse(`${pm.expiryDateIso}T23:59:59+05:30`);
  const expiryAtMs = Number.isFinite(parsedExpiryMs) ? parsedExpiryMs : Date.now();
  const lookupId = computeLookupHash(pm.memberId, storedPhoneE164);
  const logId = generateAuditLogId('act_ok');

  const [existingMembership, existingProfile] = await Promise.all([
    fsGetDoc<Record<string, any>>('memberships', actor.uid, actor.idToken).catch(() => null),
    fsGetDoc<Record<string, any>>('users', actor.uid, actor.idToken).catch(() => null),
  ]);

  const writes = [
    buildSetWrite(
      'memberUidLinks',
      actor.uid,
      {
        uid: actor.uid,
        memberId: pm.memberId,
        method,
        linkedAtIso: nowIso,
        updatedAt: SERVER_TIMESTAMP,
      },
      { exists: false }
    ),
    buildUpdateWrite('physicalMembers', pm.memberId, {
      linkedUid: actor.uid,
      accountStatus: 'active',
      activatedAtIso: nowIso,
      invitationStatus: method === 'staff_invitation' ? 'activated' : pm.invitationStatus || 'not_invited',
      activeInvitationId: inviteId || '',
      updatedAt: SERVER_TIMESTAMP,
    }),
    buildUpdateWrite('memberActivationLookup', lookupId, {
      alreadyLinked: true,
      accountStatus: 'active',
      updatedAt: SERVER_TIMESTAMP,
    }),
    buildSetWrite('memberActivationAuditLogs', logId, {
      logId,
      action: method === 'staff_invitation' ? 'member_activated_invite' : 'member_activated_self',
      memberId: pm.memberId,
      actorUid: actor.uid,
      actorName: sanitizeShortText(pm.fullName || params.fullNameFallback || 'Member', 80),
      actorRole: 'member',
      targetUid: actor.uid,
      ...(inviteId ? { inviteId } : {}),
      note:
        method === 'staff_invitation'
          ? `Member activated via staff invitation and phone OTP (${maskPhone(verifiedPhoneE164)})`
          : `Member self-activated via Member ID and phone OTP (${maskPhone(verifiedPhoneE164)})`,
      createdAtIso: nowIso,
      createdAt: SERVER_TIMESTAMP,
    }),
  ];

  if (existingMembership?.data) {
    writes.push(
      buildUpdateWrite('memberships', actor.uid, {
        planId: 'physical-member',
        planName: pm.planName,
        durationLabel: pm.durationLabel,
        priceDisplay: 'Verified Gym Record',
        status: pm.status,
        autoPayConsent: false,
        startDateIso: pm.startDateIso,
        expiryDateIso: pm.expiryDateIso,
        expiryAtMs,
        timezone: 'Asia/Kolkata',
        updatedAt: SERVER_TIMESTAMP,
      })
    );
  } else {
    writes.push(
      buildSetWrite('memberships', actor.uid, {
        uid: actor.uid,
        planId: 'physical-member',
        planName: pm.planName,
        durationLabel: pm.durationLabel,
        priceDisplay: 'Verified Gym Record',
        status: pm.status,
        autoPayConsent: false,
        startDateIso: pm.startDateIso,
        expiryDateIso: pm.expiryDateIso,
        expiryAtMs,
        timezone: 'Asia/Kolkata',
        createdAt: SERVER_TIMESTAMP,
        updatedAt: SERVER_TIMESTAMP,
      })
    );
  }

  if (inviteId && inviteDoc) {
    writes.push(
      buildUpdateWrite('memberActivationInvites', inviteId, {
        status: 'activated',
        usedAtIso: nowIso,
        linkedUid: actor.uid,
        updatedAt: SERVER_TIMESTAMP,
      })
    );
  }

  if (existingProfile?.data) {
    writes.push(
      buildUpdateWrite('users', actor.uid, {
        memberId: pm.memberId,
        accountStatus: 'active',
        phone: storedPhoneE164,
        updatedAt: SERVER_TIMESTAMP,
      })
    );
  } else {
    writes.push(
      buildSetWrite('users', actor.uid, {
        uid: actor.uid,
        displayName: sanitizeShortText(pm.fullName || params.fullNameFallback || 'Gym Member', 80),
        email: actor.email || pm.email || '',
        phone: storedPhoneE164,
        memberId: pm.memberId,
        accountStatus: 'active',
        profileCompleted: false,
        waiverAccepted: false,
        createdAt: SERVER_TIMESTAMP,
        updatedAt: SERVER_TIMESTAMP,
      })
    );
  }

  await fsCommit(writes, actor.idToken);

  return {
    memberId: pm.memberId,
    fullName: pm.fullName,
    membershipStatus: pm.status,
    accountStatus: 'active',
    planName: pm.planName,
    expiryDateIso: pm.expiryDateIso,
    method,
  };
}

export async function createOrResendMemberInvitation(params: {
  actor: VerifiedActorContext;
  actorName: string;
  memberId: string;
  origin?: string;
  expiryHours?: number;
}): Promise<{
  inviteId: string;
  memberId: string;
  memberName: string;
  phoneMasked: string;
  activationUrl: string;
  expiresAtIso: string;
  deliveryChannel: 'link_manual';
  deliveryStatus: 'sms_not_configured';
  isResend: boolean;
}> {
  const { actor } = params;
  if (!actor.idToken) {
    throw new ActivationServiceError(401, 'AUTH_REQUIRED', 'Authentication token required.');
  }
  const memberId = normalizeMemberIdInput(params.memberId);
  if (!memberId) {
    throw new ActivationServiceError(400, 'INVALID_MEMBER_ID', 'Member ID is required.');
  }

  const pmRes = await fsGetDoc<StoredPhysicalMemberDoc>('physicalMembers', memberId, actor.idToken);
  if (!pmRes?.data) {
    throw new ActivationServiceError(404, 'MEMBER_NOT_FOUND', 'Gym member record not found.');
  }
  const pm = pmRes.data;

  if (pm.linkedUid) {
    throw new ActivationServiceError(
      409,
      'ALREADY_ACTIVATED',
      'This member already has an activated online account.'
    );
  }

  const phoneE164 = normalizePhoneE164Server(pm.phoneE164 || pm.phone);
  if (!phoneE164) {
    throw new ActivationServiceError(
      400,
      'INVALID_PHONE',
      'This member record does not have a valid registered mobile number. Please update the phone number first.'
    );
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const clampedHours = Math.max(1, Math.min(168, Number(params.expiryHours) || DEFAULT_INVITE_EXPIRY_HOURS));
  const expiresAtMs = nowMs + clampedHours * 60 * 60_000;
  const expiresAtIso = new Date(expiresAtMs).toISOString();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const inviteId = hashInviteToken(rawToken);
  const phoneMasked = maskPhone(phoneE164);
  const lookupId = computeLookupHash(memberId, phoneE164);
  const isResend = Boolean(pm.activeInvitationId && pm.invitationStatus === 'sent');

  const smsReady = isSmsProviderConfigured();
  const deliveryStatus: 'sms_not_configured' = 'sms_not_configured';

  const writes = [];

  // Cancel any previous active invite before issuing the replacement token
  if (pm.activeInvitationId && pm.activeInvitationId.length === 64) {
    const prevInv = await fsGetDoc<StoredActivationInviteDoc>(
      'memberActivationInvites',
      pm.activeInvitationId,
      actor.idToken
    ).catch(() => null);
    if (prevInv?.data && prevInv.data.status === 'sent') {
      writes.push(
        buildUpdateWrite('memberActivationInvites', pm.activeInvitationId, {
          status: 'cancelled',
          cancelledAtIso: nowIso,
          cancelledByUid: actor.uid,
          updatedAt: SERVER_TIMESTAMP,
        })
      );
    }
  }

  const actorDisplay = sanitizeShortText(params.actorName, 80) || actor.role;
  const logId = generateAuditLogId('act_inv');

  writes.push(
    buildSetWrite('memberActivationInvites', inviteId, {
      inviteId,
      memberId,
      memberName: sanitizeShortText(pm.fullName, 80),
      phoneMasked,
      status: 'sent',
      expiresAtMs,
      expiresAtIso,
      createdAtIso: nowIso,
      createdByUid: actor.uid,
      createdByName: actorDisplay,
      createdByRole: actor.role,
      deliveryChannel: 'link_manual',
      deliveryStatus,
      updatedAt: SERVER_TIMESTAMP,
    }),
    buildUpdateWrite('physicalMembers', memberId, {
      phoneE164,
      accountStatus: 'invitation_pending',
      invitationStatus: 'sent',
      activeInvitationId: inviteId,
      invitedAtIso: nowIso,
      invitedByUid: actor.uid,
      invitedByName: actorDisplay,
      updatedAt: SERVER_TIMESTAMP,
    }),
    buildSetWrite('memberActivationLookup', lookupId, {
      lookupId,
      memberId,
      phoneMasked,
      alreadyLinked: false,
      accountStatus: 'invitation_pending',
      updatedAt: SERVER_TIMESTAMP,
    }),
    buildSetWrite('memberActivationAuditLogs', logId, {
      logId,
      action: isResend ? 'invite_resent' : 'invite_created',
      memberId,
      actorUid: actor.uid,
      actorName: actorDisplay,
      actorRole: actor.role,
      inviteId,
      note: smsReady
        ? `Invitation created (SMS provider keys detected but outbound send hook not wired).`
        : `Single-use activation link generated for manual share (SMS provider not configured).`,
      createdAtIso: nowIso,
      createdAt: SERVER_TIMESTAMP,
    })
  );

  await fsCommit(writes, actor.idToken);

  const origin = buildPublicOrigin(params.origin);
  const activationUrl = `${origin}/activate?invite=${encodeURIComponent(rawToken)}`;

  return {
    inviteId,
    memberId,
    memberName: pm.fullName,
    phoneMasked,
    activationUrl,
    expiresAtIso,
    deliveryChannel: 'link_manual',
    deliveryStatus,
    isResend,
  };
}

export async function cancelMemberInvitation(params: {
  actor: VerifiedActorContext;
  actorName: string;
  memberId: string;
  inviteId?: string;
}): Promise<{ memberId: string; inviteId?: string; status: 'cancelled' }> {
  const { actor } = params;
  if (!actor.idToken) {
    throw new ActivationServiceError(401, 'AUTH_REQUIRED', 'Authentication token required.');
  }
  const memberId = normalizeMemberIdInput(params.memberId);
  if (!memberId) {
    throw new ActivationServiceError(400, 'INVALID_MEMBER_ID', 'Member ID is required.');
  }

  const pmRes = await fsGetDoc<StoredPhysicalMemberDoc>('physicalMembers', memberId, actor.idToken);
  if (!pmRes?.data) {
    throw new ActivationServiceError(404, 'MEMBER_NOT_FOUND', 'Gym member record not found.');
  }
  const pm = pmRes.data;
  const targetInviteId = params.inviteId || pm.activeInvitationId;
  const nowIso = new Date().toISOString();
  const actorDisplay = sanitizeShortText(params.actorName, 80) || actor.role;

  const writes = [
    buildUpdateWrite('physicalMembers', memberId, {
      accountStatus: pm.linkedUid ? 'active' : 'not_activated',
      invitationStatus: pm.linkedUid ? 'activated' : 'cancelled',
      activeInvitationId: '',
      updatedAt: SERVER_TIMESTAMP,
    }),
    buildSetWrite('memberActivationAuditLogs', generateAuditLogId('act_can'), {
      logId: generateAuditLogId('act_can'),
      action: 'invite_cancelled',
      memberId,
      actorUid: actor.uid,
      actorName: actorDisplay,
      actorRole: actor.role,
      ...(targetInviteId ? { inviteId: targetInviteId } : {}),
      note: 'Staff cancelled pending member activation invitation.',
      createdAtIso: nowIso,
      createdAt: SERVER_TIMESTAMP,
    }),
  ];

  // Keep audit log docId consistent with field logId
  const fixedLogWrite = writes[1];
  if (fixedLogWrite.update) {
    const parts = fixedLogWrite.update.name.split('/');
    const docLogId = parts[parts.length - 1];
    fixedLogWrite.update.fields.logId = { stringValue: docLogId };
  }

  if (targetInviteId && targetInviteId.length === 64) {
    const invDoc = await fsGetDoc<StoredActivationInviteDoc>(
      'memberActivationInvites',
      targetInviteId,
      actor.idToken
    ).catch(() => null);
    if (invDoc?.data && invDoc.data.status === 'sent') {
      writes.push(
        buildUpdateWrite('memberActivationInvites', targetInviteId, {
          status: 'cancelled',
          cancelledAtIso: nowIso,
          cancelledByUid: actor.uid,
          updatedAt: SERVER_TIMESTAMP,
        })
      );
    }
  }

  const phoneE164 = normalizePhoneE164Server(pm.phoneE164 || pm.phone);
  if (phoneE164 && !pm.linkedUid) {
    const lookupId = computeLookupHash(memberId, phoneE164);
    writes.push(
      buildUpdateWrite('memberActivationLookup', lookupId, {
        alreadyLinked: false,
        accountStatus: 'not_activated',
        updatedAt: SERVER_TIMESTAMP,
      })
    );
  }

  await fsCommit(writes, actor.idToken);

  return { memberId, inviteId: targetInviteId, status: 'cancelled' };
}

export async function listMemberInvitations(actor: VerifiedActorContext): Promise<{
  invitations: StoredActivationInviteDoc[];
  smsProviderConfigured: boolean;
}> {
  if (!actor.idToken) {
    throw new ActivationServiceError(401, 'AUTH_REQUIRED', 'Authentication token required.');
  }
  const docs = await fsListCollection<StoredActivationInviteDoc>(
    'memberActivationInvites',
    actor.idToken
  );
  const now = Date.now();
  const invitations = docs
    .map((d) => {
      const inv = d.data;
      const effectiveStatus = inv.status === 'sent' && inv.expiresAtMs <= now ? 'expired' : inv.status;
      return {
        ...inv,
        inviteId: d.id,
        status: effectiveStatus,
      };
    })
    .sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')));

  return {
    invitations,
    smsProviderConfigured: isSmsProviderConfigured(),
  };
}

export async function syncLookupIndexOnClaimApproval(params: {
  actor: VerifiedActorContext;
  memberId: string;
  phone: string;
  linkedUid: string;
}): Promise<void> {
  const { actor } = params;
  if (!actor.idToken) return;
  const phoneE164 = normalizePhoneE164Server(params.phone);
  if (!phoneE164) return;
  const memberId = normalizeMemberIdInput(params.memberId);
  const lookupId = computeLookupHash(memberId, phoneE164);
  const nowIso = new Date().toISOString();
  const logId = generateAuditLogId('act_clm');
  await fsCommit(
    [
      buildSetWrite('memberActivationLookup', lookupId, {
        lookupId,
        memberId,
        phoneMasked: maskPhone(phoneE164),
        alreadyLinked: true,
        accountStatus: 'active',
        updatedAt: SERVER_TIMESTAMP,
      }),
      buildSetWrite(
        'memberUidLinks',
        params.linkedUid,
        {
          uid: params.linkedUid,
          memberId,
          method: 'claim_approval',
          linkedAtIso: nowIso,
          updatedAt: SERVER_TIMESTAMP,
        },
        { exists: false }
      ),
      buildSetWrite('memberActivationAuditLogs', logId, {
        logId,
        action: 'activation_claim_linked',
        memberId,
        actorUid: actor.uid,
        actorRole: actor.role,
        targetUid: params.linkedUid,
        note: 'Linked via front-desk manual membership claim approval.',
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      }),
    ],
    actor.idToken
  ).catch(() => {
    // Non-blocking fallback when claim already linked
  });
}
