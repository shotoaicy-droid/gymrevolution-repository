/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { auth } from './firebase';
import type {
  MemberAccountStatus,
  MemberActivationAuditLogRecord,
  MemberActivationInviteRecord,
  MemberInvitationStatus,
  PhysicalMemberPaymentStatus,
  PhysicalMemberRecord,
  PhysicalMemberStatus,
} from '../types/platform';

async function getFreshBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const current = auth.currentUser;
  if (current) {
    try {
      const token = await current.getIdToken(true);
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Server will enforce auth
    }
  }
  return headers;
}

export function normalizePhoneE164Client(raw?: string | null): string {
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

export function formatMemberAccountStatus(status?: MemberAccountStatus, linkedUid?: string): {
  label: string;
  className: string;
} {
  const effective: MemberAccountStatus =
    status || (linkedUid ? 'active' : 'not_activated');
  switch (effective) {
    case 'active':
      return {
        label: 'Activated',
        className: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
      };
    case 'invitation_pending':
      return {
        label: 'Invitation Pending',
        className: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
      };
    case 'verification_pending':
      return {
        label: 'Verification Pending',
        className: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        className: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
      };
    case 'suspended':
      return {
        label: 'Account Suspended',
        className: 'border-red-500/35 bg-red-500/10 text-red-300',
      };
    case 'not_activated':
    default:
      return {
        label: 'Not Activated',
        className: 'border-white/15 bg-white/5 text-white/65',
      };
  }
}

export function formatInvitationStatus(status?: MemberInvitationStatus, linkedUid?: string): {
  label: string;
  className: string;
} {
  const effective: MemberInvitationStatus =
    linkedUid ? 'activated' : status || 'not_invited';
  switch (effective) {
    case 'activated':
      return {
        label: 'Activated',
        className: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
      };
    case 'sent':
      return {
        label: 'Invitation Sent',
        className: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
      };
    case 'expired':
      return {
        label: 'Expired',
        className: 'border-orange-500/35 bg-orange-500/10 text-orange-300',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        className: 'border-red-500/35 bg-red-500/10 text-red-300',
      };
    case 'not_invited':
    default:
      return {
        label: 'Not Invited',
        className: 'border-white/10 bg-white/[0.03] text-white/50',
      };
  }
}

export interface CreatePhysicalMemberPayload {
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
  status: PhysicalMemberStatus;
  paymentStatus?: PhysicalMemberPaymentStatus;
  paymentReference?: string;
  notes?: string;
}

export interface DuplicateMemberMatch {
  matchField: 'phone' | 'email' | 'memberId';
  member: Pick<
    PhysicalMemberRecord,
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

export async function checkPreRegisteredDuplicate(params: {
  phone?: string;
  email?: string;
  memberId?: string;
  excludeMemberId?: string;
}): Promise<{ success: boolean; duplicate?: DuplicateMemberMatch | null; error?: string }> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch('/api/members/physical/check-duplicate', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return { success: false, duplicate: null, error: data.error };
  }
  return { success: true, duplicate: (data.duplicate || null) as DuplicateMemberMatch | null };
}

export async function createPhysicalMemberServer(
  payload: CreatePhysicalMemberPayload
): Promise<{
  success: boolean;
  member?: PhysicalMemberRecord;
  duplicate?: DuplicateMemberMatch;
  errorCode?: string;
  error?: string;
}> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch('/api/members/physical', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      errorCode: data.errorCode,
      duplicate: data.duplicate as DuplicateMemberMatch | undefined,
      error: data.error || 'Could not create gym member record.',
    };
  }
  return { success: true, member: data.member as PhysicalMemberRecord };
}

export interface UpdatePhysicalMemberPayload {
  actorName: string;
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
  status?: PhysicalMemberStatus;
  accountStatus?: MemberAccountStatus;
  paymentStatus?: PhysicalMemberPaymentStatus;
  paymentReference?: string;
  notes?: string;
}

export async function updatePhysicalMemberServer(
  memberId: string,
  payload: UpdatePhysicalMemberPayload
): Promise<{
  success: boolean;
  member?: PhysicalMemberRecord;
  duplicate?: DuplicateMemberMatch;
  errorCode?: string;
  error?: string;
}> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch(`/api/members/physical/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      errorCode: data.errorCode,
      duplicate: data.duplicate as DuplicateMemberMatch | undefined,
      error: data.error || 'Could not update member profile.',
    };
  }
  return { success: true, member: data.member as PhysicalMemberRecord };
}

export async function fetchMemberAuditLogs(memberId: string): Promise<{
  success: boolean;
  logs: MemberActivationAuditLogRecord[];
  error?: string;
}> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch(`/api/members/physical/${encodeURIComponent(memberId)}/audit`, {
    method: 'GET',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return { success: false, logs: [], error: data.error || 'Could not load audit trail.' };
  }
  return { success: true, logs: (data.logs || []) as MemberActivationAuditLogRecord[] };
}

export async function importPhysicalMembersServer(params: {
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
}): Promise<{ success: boolean; imported?: PhysicalMemberRecord[]; skipped?: number; error?: string }> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch('/api/members/physical/import', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return { success: false, error: data.error || 'Could not import gym member records.' };
  }
  return {
    success: true,
    imported: (data.imported || []) as PhysicalMemberRecord[],
    skipped: Number(data.skipped || 0),
  };
}

export async function lookupMemberForActivation(params: {
  memberId: string;
  phone: string;
}): Promise<{
  success: boolean;
  eligible?: boolean;
  alreadyLinked?: boolean;
  memberId?: string;
  phoneMasked?: string;
  phoneE164?: string;
  error?: string;
  errorCode?: string;
}> {
  const res = await fetch('/api/members/activation/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      error: data.error || 'Could not verify those member details.',
      errorCode: data.errorCode,
    };
  }
  return { success: true, ...data };
}

export async function verifyActivationInvite(inviteToken: string): Promise<{
  success: boolean;
  valid?: boolean;
  status?: 'sent' | 'activated' | 'expired' | 'cancelled';
  memberId?: string;
  memberName?: string;
  phoneMasked?: string;
  expiresAtIso?: string;
  error?: string;
}> {
  const res = await fetch('/api/members/activation/verify-invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteToken }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      error: data.error || 'Invalid or expired activation link.',
    };
  }
  return { success: true, ...data };
}

export async function completeMemberActivation(params: {
  memberId?: string;
  inviteToken?: string;
  fullNameFallback?: string;
}): Promise<{
  success: boolean;
  memberId?: string;
  fullName?: string;
  membershipStatus?: string;
  planName?: string;
  expiryDateIso?: string;
  error?: string;
  errorCode?: string;
}> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch('/api/members/activation/complete', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      error: data.error || 'Unable to activate your membership account.',
      errorCode: data.errorCode,
    };
  }
  return { success: true, ...data };
}

export async function fetchMemberInvitations(): Promise<{
  success: boolean;
  invitations: MemberActivationInviteRecord[];
  smsProviderConfigured: boolean;
  error?: string;
}> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch('/api/members/invitations', { method: 'GET', headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      invitations: [],
      smsProviderConfigured: false,
      error: data.error || 'Could not load invitations.',
    };
  }
  return {
    success: true,
    invitations: (data.invitations || []) as MemberActivationInviteRecord[],
    smsProviderConfigured: Boolean(data.smsProviderConfigured),
  };
}

export async function createOrResendMemberInvitation(params: {
  actorName: string;
  memberId: string;
  expiryHours?: number;
}): Promise<{
  success: boolean;
  inviteId?: string;
  memberId?: string;
  memberName?: string;
  phoneMasked?: string;
  activationUrl?: string;
  expiresAtIso?: string;
  deliveryChannel?: string;
  deliveryStatus?: string;
  isResend?: boolean;
  error?: string;
}> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch('/api/members/invitations/create', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      error: data.error || 'Could not create activation invitation.',
    };
  }
  return { success: true, ...data };
}

export async function cancelMemberInvitation(params: {
  actorName: string;
  memberId: string;
  inviteId?: string;
}): Promise<{ success: boolean; error?: string }> {
  const headers = await getFreshBearerHeaders();
  const res = await fetch('/api/members/invitations/cancel', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      error: data.error || 'Could not cancel activation invitation.',
    };
  }
  return { success: true };
}

export async function syncClaimLookupIndex(params: {
  memberId: string;
  phone: string;
  linkedUid: string;
}): Promise<void> {
  const headers = await getFreshBearerHeaders();
  await fetch('/api/members/activation/sync-claim', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  }).catch(() => {});
}
