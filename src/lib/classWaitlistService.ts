/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { fetchWithTimeout, generateIdempotencyKey } from './apiClient';
import type {
  ClassBookingRecord,
  ClassLiveSummary,
  ClassNotificationRecord,
  ClassPromotionHistoryRecord,
  ClassWaitlistEntry,
  ScheduleSession,
} from '../types/platform';

export interface ClassEngineStateResponse {
  serverNowMs: number;
  serverNowIso: string;
  globalPromotionWindowSeconds: number;
  classes: ClassLiveSummary[];
  userBookings: Array<{
    bookingId: string;
    classId: string;
    uid: string;
    memberName: string;
    classTitle: string;
    dayLabel: string;
    slotLabel: string;
    status: 'booked' | 'cancelled';
    createdAtIso: string;
  }>;
  userWaitlistEntries: ClassWaitlistEntry[];
  userNotifications: ClassNotificationRecord[];
  promotionHistory: ClassPromotionHistoryRecord[];
  persistedInFirestore?: boolean;
}

export interface ClassActionResult {
  success: boolean;
  persistedInFirestore?: boolean;
  error?: string;
  errorCode?: string;
  networkError?: boolean;
  timedOut?: boolean;
  idempotentReplay?: boolean;
  alreadyCancelled?: boolean;
  alreadyLeft?: boolean;
  wasPromoted?: boolean;
  status?: string;
  booking?: {
    bookingId: string;
    classId: string;
    uid: string;
    memberName: string;
    classTitle: string;
    dayLabel: string;
    slotLabel: string;
    status: 'booked' | 'cancelled';
  };
  waitlistEntry?: ClassWaitlistEntry;
  promotedEntries?: ClassWaitlistEntry[];
  summary?: ClassLiveSummary;
}

function mapNetworkFailure(res: { networkError: boolean; timedOut: boolean; errorMessage?: string }): ClassActionResult {
  return {
    success: false,
    networkError: res.networkError,
    timedOut: res.timedOut,
    errorCode: res.timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
    error: res.errorMessage || 'Network connection error. Please retry.',
  };
}

export async function fetchClassWaitlistState(uid?: string): Promise<ClassEngineStateResponse | null> {
  const query = uid ? `?uid=${encodeURIComponent(uid)}` : '';
  const res = await fetchWithTimeout<ClassEngineStateResponse>(`/api/classes/state${query}`, {
    method: 'GET',
    timeoutMs: 8000,
  });
  if (!res.ok) return null;
  return res.data;
}

export async function syncScheduleAndBookingsWithServer(params: {
  sessions: ScheduleSession[];
  bookings?: ClassBookingRecord[];
  uid?: string;
}): Promise<ClassEngineStateResponse | null> {
  const res = await fetchWithTimeout<ClassEngineStateResponse & { success?: boolean }>('/api/classes/sync', {
    method: 'POST',
    body: JSON.stringify(params),
    timeoutMs: 10000,
  });
  if (!res.ok) return null;
  return res.data;
}

export async function bookGroupClassApi(params: {
  classId: string;
  uid: string;
  memberName: string;
  isVerified: boolean;
  membershipActive: boolean;
  bookingId?: string;
  joinWaitlistIfFull?: boolean;
  idempotencyKey?: string;
  actorUid?: string;
  actorRole?: string;
}): Promise<ClassActionResult> {
  const res = await fetchWithTimeout<ClassActionResult>('/api/classes/book', {
    method: 'POST',
    body: JSON.stringify({
      ...params,
      actorUid: params.actorUid || params.uid,
      idempotencyKey: params.idempotencyKey || generateIdempotencyKey('book'),
    }),
    timeoutMs: 10000,
  });
  if (res.networkError) return mapNetworkFailure(res);
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function joinClassWaitlistApi(params: {
  classId: string;
  uid: string;
  memberName: string;
  isVerified: boolean;
  membershipActive: boolean;
  idempotencyKey?: string;
  actorUid?: string;
  actorRole?: string;
}): Promise<ClassActionResult> {
  const res = await fetchWithTimeout<ClassActionResult>('/api/classes/waitlist/join', {
    method: 'POST',
    body: JSON.stringify({
      ...params,
      actorUid: params.actorUid || params.uid,
      idempotencyKey: params.idempotencyKey || generateIdempotencyKey('wjoin'),
    }),
    timeoutMs: 10000,
  });
  if (res.networkError) return mapNetworkFailure(res);
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function leaveClassWaitlistApi(params: {
  classId: string;
  uid: string;
  entryId?: string;
  actorUid?: string;
  actorRole?: string;
}): Promise<ClassActionResult> {
  const res = await fetchWithTimeout<ClassActionResult>('/api/classes/waitlist/leave', {
    method: 'POST',
    body: JSON.stringify({ ...params, actorUid: params.actorUid || params.uid }),
    timeoutMs: 10000,
  });
  if (res.networkError) return mapNetworkFailure(res);
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function cancelClassBookingApi(params: {
  bookingId?: string;
  classId?: string;
  uid?: string;
  cancelledBy: 'member' | 'staff';
  idempotencyKey?: string;
  actorUid?: string;
  actorRole?: string;
}): Promise<ClassActionResult> {
  const res = await fetchWithTimeout<ClassActionResult>('/api/classes/cancel-booking', {
    method: 'POST',
    body: JSON.stringify({
      ...params,
      actorUid: params.actorUid || params.uid,
      actorRole: params.actorRole || 'member',
      idempotencyKey: params.idempotencyKey || generateIdempotencyKey('cancel'),
    }),
    timeoutMs: 10000,
  });
  if (res.networkError) return mapNetworkFailure(res);
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function acceptSeatPromotionApi(params: {
  classId: string;
  uid: string;
  promotionId?: string;
  membershipActive: boolean;
  idempotencyKey?: string;
  actorUid?: string;
  actorRole?: string;
}): Promise<ClassActionResult> {
  const res = await fetchWithTimeout<ClassActionResult>('/api/classes/accept-promotion', {
    method: 'POST',
    body: JSON.stringify({
      ...params,
      actorUid: params.actorUid || params.uid,
      idempotencyKey: params.idempotencyKey || generateIdempotencyKey('promo_acc'),
    }),
    timeoutMs: 10000,
  });
  if (res.networkError) return mapNetworkFailure(res);
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function declineSeatPromotionApi(params: {
  classId: string;
  uid: string;
  promotionId?: string;
  actorUid?: string;
  actorRole?: string;
}): Promise<ClassActionResult> {
  const res = await fetchWithTimeout<ClassActionResult>('/api/classes/decline-promotion', {
    method: 'POST',
    body: JSON.stringify({ ...params, actorUid: params.actorUid || params.uid }),
    timeoutMs: 10000,
  });
  if (res.networkError) return mapNetworkFailure(res);
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function staffUpsertClassApi(
  session: ScheduleSession,
  actor?: { actorUid?: string; actorRole?: string }
): Promise<boolean> {
  const res = await fetchWithTimeout('/api/classes/staff/upsert-class', {
    method: 'POST',
    body: JSON.stringify({ ...session, ...(actor || {}) }),
    timeoutMs: 10000,
  });
  return res.ok;
}

export async function staffDeleteClassApi(
  classId: string,
  actor?: { actorUid?: string; actorRole?: string }
): Promise<boolean> {
  const res = await fetchWithTimeout(`/api/classes/staff/class/${encodeURIComponent(classId)}`, {
    method: 'DELETE',
    headers: {
      ...(actor?.actorUid ? { 'x-actor-uid': actor.actorUid } : {}),
      ...(actor?.actorRole ? { 'x-actor-role': actor.actorRole } : {}),
    },
    timeoutMs: 10000,
  });
  return res.ok;
}

export async function staffCancelEntireClassApi(params: {
  classId: string;
  reason?: string;
  actorUid?: string;
  actorRole?: string;
}): Promise<{
  success: boolean;
  alreadyCancelled?: boolean;
  cancelledBookingsCount?: number;
  cancelledWaitlistCount?: number;
  summary?: ClassLiveSummary;
  error?: string;
  networkError?: boolean;
}> {
  const res = await fetchWithTimeout<any>('/api/classes/staff/cancel-class', {
    method: 'POST',
    body: JSON.stringify(params),
    timeoutMs: 10000,
  });
  if (res.networkError) {
    return { success: false, networkError: true, error: res.errorMessage };
  }
  return res.data;
}

export async function staffUpdateClassSettingsApi(params: {
  classId: string;
  maxCapacity?: number;
  promotionWindowSeconds?: number;
  status?: 'active' | 'cancelled';
  actorUid?: string;
  actorRole?: string;
}): Promise<ClassActionResult> {
  const res = await fetchWithTimeout<ClassActionResult>('/api/classes/staff/update-class-settings', {
    method: 'POST',
    body: JSON.stringify(params),
    timeoutMs: 10000,
  });
  if (res.networkError) return mapNetworkFailure(res);
  return res.data;
}

export async function setGlobalPromotionConfigApi(
  promotionWindowSeconds: number,
  actor?: { actorUid?: string; actorRole?: string }
): Promise<{ success: boolean; globalPromotionWindowSeconds?: number; error?: string }> {
  const res = await fetchWithTimeout<any>('/api/classes/config', {
    method: 'POST',
    body: JSON.stringify({ promotionWindowSeconds, ...(actor || {}) }),
    timeoutMs: 10000,
  });
  if (res.networkError) return { success: false, error: res.errorMessage };
  return res.data;
}

export function formatPromotionCountdown(offerExpiresAtMs?: number, nowMs = Date.now()): string {
  if (!offerExpiresAtMs) return '00:00';
  const remainingSec = Math.max(0, Math.floor((offerExpiresAtMs - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
