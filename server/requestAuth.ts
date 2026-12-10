/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import type { Request } from 'express';

const FIREBASE_PROJECT_ID = 'encouraging-dolphin-rw1xt';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const OWNER_EMAIL = 'vikramakhade10@gmail.com';

export type ServerActorRole = 'member' | 'trainer' | 'receptionist' | 'manager' | 'owner';

export interface VerifiedActorContext {
  uid: string;
  email?: string;
  emailVerified: boolean;
  role: ServerActorRole;
  authSource: 'firebase_id_token' | 'session_context';
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;
const staffRoleRegistry = new Map<string, { role: ServerActorRole; active: boolean; email?: string }>();

export function syncStaffRolesRegistry(
  roles: Array<{ uid: string; role: string; active: boolean; email?: string }>
): void {
  for (const r of roles) {
    if (!r || !r.uid) continue;
    const normalized = normalizeRole(r.role);
    staffRoleRegistry.set(r.uid, {
      role: normalized,
      active: Boolean(r.active),
      email: r.email?.toLowerCase(),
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
): Promise<{ uid: string; email?: string; emailVerified: boolean }> {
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
  };
}

/**
 * Resolves caller identity and authority.
 * - If Authorization: Bearer <idToken> is provided, verifies RS256 cryptographic signature strictly.
 * - Falls back to session context headers/body when no Firebase token is attached (preview/dev/test mode),
 *   while validating actorRole against synced staff registry if present.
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
      if (verified.email === OWNER_EMAIL && verified.emailVerified) {
        resolvedRole = 'owner';
      } else if (staffRoleRegistry.has(verified.uid)) {
        const reg = staffRoleRegistry.get(verified.uid)!;
        if (reg.active) resolvedRole = reg.role;
      } else if (fallback?.actorRole) {
        // When Firestore staffRoles hasn't synced to Express yet during boot, only accept explicit staff role if verified email matches known staff
        for (const reg of staffRoleRegistry.values()) {
          if (reg.active && reg.email && verified.email && reg.email === verified.email && verified.emailVerified) {
            resolvedRole = reg.role;
            break;
          }
        }
      }
      return {
        ok: true,
        actor: {
          uid: verified.uid,
          email: verified.email,
          emailVerified: verified.emailVerified,
          role: resolvedRole,
          authSource: 'firebase_id_token',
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

  const headerUid = typeof req.headers['x-actor-uid'] === 'string' ? req.headers['x-actor-uid'].trim() : '';
  const headerRole = typeof req.headers['x-actor-role'] === 'string' ? req.headers['x-actor-role'].trim() : '';
  const actorUid = (headerUid || fallback?.actorUid || '').trim();
  if (!actorUid) {
    return {
      ok: false,
      statusCode: 401,
      errorCode: 'AUTH_REQUIRED',
      error: 'Caller identity (Authorization Bearer token or actorUid) is required.',
    };
  }

  const reg = staffRoleRegistry.get(actorUid);
  const isPreviewDemoUid = actorUid.startsWith('demo_') || actorUid === 'staff_system';
  const role: ServerActorRole = reg
    ? reg.active
      ? reg.role
      : 'member'
    : isPreviewDemoUid
    ? normalizeRole(headerRole || fallback?.actorRole)
    : 'member';

  return {
    ok: true,
    actor: {
      uid: actorUid,
      emailVerified: true,
      role,
      authSource: 'session_context',
    },
  };
}

export function isStaffRole(role: ServerActorRole, allowed: ServerActorRole[] = ['owner', 'manager', 'receptionist', 'trainer']): boolean {
  return allowed.includes(role);
}
