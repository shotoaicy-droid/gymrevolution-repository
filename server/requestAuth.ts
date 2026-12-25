/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import type { Request } from 'express';
import { fsGetDoc } from './firestoreRest.ts';

const FIREBASE_PROJECT_ID = 'encouraging-dolphin-rw1xt';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const OWNER_EMAIL = 'vikramakhade10@gmail.com';
const ROLE_CACHE_TTL_MS = 60_000;

export type ServerActorRole = 'member' | 'trainer' | 'receptionist' | 'manager' | 'owner';

export type StaffPermissionKey =
  | 'viewDashboard'
  | 'viewMembers'
  | 'editMembers'
  | 'preRegisterMembers'
  | 'inviteMembers'
  | 'viewAttendance'
  | 'manualAttendanceCorrection'
  | 'viewStaffAttendance'
  | 'manageStaffAttendance'
  | 'approveStaffAttendanceCorrections'
  | 'exportStaffAttendanceReports'
  | 'viewMemberships'
  | 'manageMemberships'
  | 'viewPayments'
  | 'verifyPayments'
  | 'viewClasses'
  | 'manageClasses'
  | 'viewTrainers'
  | 'manageTrainers'
  | 'viewGymContent'
  | 'manageGymContent'
  | 'viewEnquiries'
  | 'manageEnquiries'
  | 'viewCommunication'
  | 'sendAnnouncements'
  | 'manageTasks'
  | 'manageSupportRequests'
  | 'viewReports'
  | 'viewFinancialReports'
  | 'viewStaff'
  | 'manageStaff'
  | 'viewStaffSalary'
  | 'viewInventory'
  | 'manageInventory'
  | 'manageSettings'
  | 'manageCrowdSettings';

export const DEFAULT_SERVER_MANAGER_PERMISSIONS: Record<StaffPermissionKey, boolean> = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: true,
  preRegisterMembers: true,
  inviteMembers: true,
  viewAttendance: true,
  manualAttendanceCorrection: false,
  viewStaffAttendance: true,
  manageStaffAttendance: false,
  approveStaffAttendanceCorrections: false,
  exportStaffAttendanceReports: true,
  viewMemberships: true,
  manageMemberships: true,
  viewPayments: true,
  verifyPayments: false,
  viewClasses: true,
  manageClasses: true,
  viewTrainers: true,
  manageTrainers: true,
  viewGymContent: true,
  manageGymContent: true,
  viewEnquiries: true,
  manageEnquiries: true,
  viewCommunication: true,
  sendAnnouncements: true,
  manageTasks: true,
  manageSupportRequests: true,
  viewReports: true,
  viewFinancialReports: false,
  viewStaff: true,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: true,
  manageInventory: true,
  manageSettings: false,
  manageCrowdSettings: true,
};

const RECEPTIONIST_SERVER_PERMISSIONS: Record<StaffPermissionKey, boolean> = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: true,
  preRegisterMembers: true,
  inviteMembers: true,
  viewAttendance: true,
  manualAttendanceCorrection: false,
  viewStaffAttendance: false,
  manageStaffAttendance: false,
  approveStaffAttendanceCorrections: false,
  exportStaffAttendanceReports: false,
  viewMemberships: true,
  manageMemberships: false,
  viewPayments: true,
  verifyPayments: true,
  viewClasses: true,
  manageClasses: false,
  viewTrainers: true,
  manageTrainers: false,
  viewGymContent: true,
  manageGymContent: false,
  viewEnquiries: true,
  manageEnquiries: true,
  viewCommunication: true,
  sendAnnouncements: false,
  manageTasks: false,
  manageSupportRequests: false,
  viewReports: false,
  viewFinancialReports: false,
  viewStaff: false,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: false,
  manageInventory: false,
  manageSettings: false,
  manageCrowdSettings: false,
};

const TRAINER_SERVER_PERMISSIONS: Record<StaffPermissionKey, boolean> = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: false,
  preRegisterMembers: false,
  inviteMembers: false,
  viewAttendance: false,
  manualAttendanceCorrection: false,
  viewStaffAttendance: false,
  manageStaffAttendance: false,
  approveStaffAttendanceCorrections: false,
  exportStaffAttendanceReports: false,
  viewMemberships: false,
  manageMemberships: false,
  viewPayments: false,
  verifyPayments: false,
  viewClasses: true,
  manageClasses: false,
  viewTrainers: true,
  manageTrainers: false,
  viewGymContent: false,
  manageGymContent: false,
  viewEnquiries: false,
  manageEnquiries: false,
  viewCommunication: true,
  sendAnnouncements: false,
  manageTasks: false,
  manageSupportRequests: false,
  viewReports: false,
  viewFinancialReports: false,
  viewStaff: false,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: false,
  manageInventory: false,
  manageSettings: false,
  manageCrowdSettings: false,
};

export interface VerifiedActorContext {
  uid: string;
  email?: string;
  emailVerified: boolean;
  phoneNumber?: string;
  role: ServerActorRole;
  authSource: 'firebase_id_token' | 'session_context';
  idToken?: string;
  primaryBranchId?: string;
  assignedBranchIds?: string[];
  managerPermissions?: Partial<Record<StaffPermissionKey, boolean>>;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;
let multiBranchModeEnabled = false;
let multiBranchSyncedAtMs = 0;
let cachedManagerPermissions: Partial<Record<StaffPermissionKey, boolean>> | null = null;
let managerPermissionsSyncedAtMs = 0;

const staffRoleRegistry = new Map<
  string,
  {
    role: ServerActorRole;
    active: boolean;
    email?: string;
    primaryBranchId?: string;
    assignedBranchIds?: string[];
    cachedAtMs: number;
  }
>();

export function setMultiBranchModeEnabled(enabled: boolean): void {
  multiBranchModeEnabled = Boolean(enabled);
  multiBranchSyncedAtMs = Date.now();
}

export function isMultiBranchModeEnabled(): boolean {
  return multiBranchModeEnabled;
}

export function syncStaffRolesRegistry(
  roles: Array<{
    uid: string;
    role: string;
    active: boolean;
    email?: string;
    primaryBranchId?: string;
    assignedBranchIds?: string[];
  }>
): void {
  const now = Date.now();
  for (const r of roles) {
    if (!r || !r.uid) continue;
    const normalized = normalizeRole(r.role);
    // Owner privileges must always be resolved directly from verified token email or Firestore
    if (normalized === 'owner') continue;
    const cleanedAssigned = Array.isArray(r.assignedBranchIds)
      ? r.assignedBranchIds
          .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
          .map((b) => b.trim())
      : undefined;
    staffRoleRegistry.set(r.uid, {
      role: normalized,
      active: Boolean(r.active),
      email: r.email?.toLowerCase(),
      primaryBranchId:
        typeof r.primaryBranchId === 'string' && r.primaryBranchId.trim()
          ? r.primaryBranchId.trim()
          : undefined,
      assignedBranchIds: cleanedAssigned && cleanedAssigned.length > 0 ? cleanedAssigned : undefined,
      cachedAtMs: now,
    });
  }
}

export function normalizeRole(raw?: string): ServerActorRole {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'owner' || val === 'admin') return 'owner';
  if (val === 'manager') return 'manager';
  if (val === 'receptionist' || val === 'staff') return 'receptionist';
  if (val === 'trainer') return 'trainer';
  return 'member';
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAtMs) {
    return certCache.certs;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to load Firebase verification certificates (HTTP ${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  certCache = {
    certs,
    expiresAtMs: now + ttlSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((segment.length + 3) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

export async function verifyFirebaseIdToken(
  token: string
): Promise<{ uid: string; email?: string; emailVerified: boolean; phoneNumber?: string }> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT format');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    phone_number?: string;
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported JWT algorithm or missing kid');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unrecognized Firebase signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigBuf = Buffer.from(
    sigB64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((sigB64.length + 3) % 4),
    'base64'
  );
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Invalid Firebase ID token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid Firebase ID token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid Firebase ID token issuer');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing Firebase subject uid');
  }
  if (typeof payload.exp !== 'number' || nowSec >= payload.exp) {
    throw new Error('Firebase ID token expired');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined,
    emailVerified: Boolean(payload.email_verified),
    phoneNumber: typeof payload.phone_number === 'string' ? payload.phone_number : undefined,
  };
}

async function resolveStaffRoleFromFirestore(
  uid: string,
  idToken: string
): Promise<{
  role: ServerActorRole;
  active: boolean;
  email?: string;
  primaryBranchId?: string;
  assignedBranchIds?: string[];
} | null> {
  const cached = staffRoleRegistry.get(uid);
  const now = Date.now();
  if (cached && now - cached.cachedAtMs < ROLE_CACHE_TTL_MS) {
    return cached;
  }

  try {
    const doc = await fsGetDoc<{
      uid?: string;
      email?: string;
      role?: string;
      active?: boolean;
      primaryBranchId?: string;
      assignedBranchIds?: string[];
    }>('staffRoles', uid, idToken);

    if (!doc) {
      staffRoleRegistry.delete(uid);
      return null;
    }

    const entry = {
      role: normalizeRole(doc.data.role),
      active: Boolean(doc.data.active),
      email: typeof doc.data.email === 'string' ? doc.data.email.toLowerCase() : undefined,
      primaryBranchId:
        typeof doc.data.primaryBranchId === 'string' && doc.data.primaryBranchId.trim()
          ? doc.data.primaryBranchId.trim()
          : undefined,
      assignedBranchIds: Array.isArray(doc.data.assignedBranchIds)
        ? doc.data.assignedBranchIds
            .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
            .map((b) => b.trim())
        : undefined,
      cachedAtMs: now,
    };
    staffRoleRegistry.set(uid, entry);
    return entry;
  } catch {
    staffRoleRegistry.delete(uid);
    return null;
  }
}

async function refreshMultiBranchSettingFromFirestore(idToken: string): Promise<void> {
  const now = Date.now();
  if (now - multiBranchSyncedAtMs < ROLE_CACHE_TTL_MS) {
    return;
  }
  try {
    const doc = await fsGetDoc<{ multiBranchEnabled?: boolean }>(
      'gymSettings',
      'systemConfig',
      idToken
    );
    if (doc && typeof doc.data?.multiBranchEnabled === 'boolean') {
      multiBranchModeEnabled = doc.data.multiBranchEnabled;
    }
    multiBranchSyncedAtMs = now;
  } catch {
    // Keep existing value if caller is a non-staff user without read access to systemConfig
  }
}

async function refreshManagerPermissionsFromFirestore(
  idToken: string
): Promise<Partial<Record<StaffPermissionKey, boolean>>> {
  const now = Date.now();
  if (cachedManagerPermissions && now - managerPermissionsSyncedAtMs < ROLE_CACHE_TTL_MS) {
    return cachedManagerPermissions;
  }
  try {
    const doc = await fsGetDoc<{ permissions?: Record<string, unknown> }>(
      'gymSettings',
      'managerPermissions',
      idToken
    );
    const raw = doc?.data?.permissions;
    const normalized: Partial<Record<StaffPermissionKey, boolean>> = {
      ...DEFAULT_SERVER_MANAGER_PERMISSIONS,
    };
    if (raw && typeof raw === 'object') {
      for (const key of Object.keys(DEFAULT_SERVER_MANAGER_PERMISSIONS) as StaffPermissionKey[]) {
        if (typeof raw[key] === 'boolean') {
          normalized[key] = raw[key] as boolean;
        }
      }
    }
    cachedManagerPermissions = normalized;
    managerPermissionsSyncedAtMs = now;
    return normalized;
  } catch {
    return cachedManagerPermissions || { ...DEFAULT_SERVER_MANAGER_PERMISSIONS };
  }
}

/**
 * Resolves caller identity and authority.
 * - Requires a valid Authorization: Bearer <idToken> header; verifies RS256 cryptographic signature
 *   strictly and hydrates role & branch assignments directly from Firestore REST (`staffRoles/{uid}`).
 */
export async function resolveRequestActor(
  req: Request,
  fallback?: { actorUid?: string; actorRole?: string }
): Promise<
  | { ok: true; actor: VerifiedActorContext }
  | { ok: false; statusCode: number; errorCode: string; error: string }
> {
  const authHeader = (req.headers.authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const verified = await verifyFirebaseIdToken(token);
      let resolvedRole: ServerActorRole = 'member';
      let resolvedPrimaryBranchId: string | undefined;
      let resolvedAssignedBranchIds: string[] | undefined;

      if (verified.email === OWNER_EMAIL && verified.emailVerified) {
        resolvedRole = 'owner';
      } else {
        const firestoreRole = await resolveStaffRoleFromFirestore(verified.uid, token);
        if (firestoreRole && firestoreRole.active && verified.emailVerified) {
          resolvedRole = firestoreRole.role;
          resolvedPrimaryBranchId = firestoreRole.primaryBranchId;
          resolvedAssignedBranchIds = firestoreRole.assignedBranchIds;
        }
      }

      let managerPermissions: Partial<Record<StaffPermissionKey, boolean>> | undefined;
      if (resolvedRole !== 'member') {
        await refreshMultiBranchSettingFromFirestore(token);
        if (resolvedRole === 'manager') {
          managerPermissions = await refreshManagerPermissionsFromFirestore(token);
        }
      }

      return {
        ok: true,
        actor: {
          uid: verified.uid,
          email: verified.email,
          emailVerified: verified.emailVerified,
          phoneNumber: verified.phoneNumber,
          role: resolvedRole,
          authSource: 'firebase_id_token',
          idToken: token,
          primaryBranchId: resolvedPrimaryBranchId,
          assignedBranchIds: resolvedAssignedBranchIds,
          managerPermissions,
        },
      };
    } catch (err: any) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'INVALID_AUTH_TOKEN',
        error: err?.message || 'Authentication token rejected.',
      };
    }
  }

  return {
    ok: false,
    statusCode: 401,
    errorCode: 'AUTH_REQUIRED',
    error: 'A valid Firebase Authorization Bearer token is required.',
  };
}

export function isStaffRole(role: ServerActorRole, allowed: ServerActorRole[] = ['owner', 'manager', 'receptionist', 'trainer']): boolean {
  return allowed.includes(role);
}

export function hasActorStaffPermission(
  actor: Pick<VerifiedActorContext, 'role' | 'managerPermissions'>,
  permissionKey: StaffPermissionKey
): boolean {
  if (actor.role === 'owner') return true;
  if (actor.role === 'manager') {
    const perms = actor.managerPermissions || DEFAULT_SERVER_MANAGER_PERMISSIONS;
    if (typeof perms[permissionKey] === 'boolean') {
      return perms[permissionKey] === true;
    }
    return DEFAULT_SERVER_MANAGER_PERMISSIONS[permissionKey] === true;
  }
  if (actor.role === 'receptionist') {
    return RECEPTIONIST_SERVER_PERMISSIONS[permissionKey] === true;
  }
  if (actor.role === 'trainer') {
    return TRAINER_SERVER_PERMISSIONS[permissionKey] === true;
  }
  return false;
}

export function canActorAccessBranch(
  actor: Pick<VerifiedActorContext, 'role' | 'primaryBranchId' | 'assignedBranchIds'>,
  recordBranchId?: string | null
): boolean {
  if (actor.role === 'owner') return true;
  if (!multiBranchModeEnabled) return true;
  if (!recordBranchId || !recordBranchId.trim()) return true;
  const target = recordBranchId.trim();
  const allowed = new Set<string>();
  if (actor.primaryBranchId) allowed.add(actor.primaryBranchId);
  if (Array.isArray(actor.assignedBranchIds)) {
    for (const id of actor.assignedBranchIds) {
      if (typeof id === 'string' && id.trim()) allowed.add(id.trim());
    }
  }
  if (allowed.size === 0) {
    return target === 'branch_main';
  }
  return allowed.has(target);
}
