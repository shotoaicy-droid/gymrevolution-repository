/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { fetchWithTimeout, generateIdempotencyKey } from './apiClient';
import type {
  AttendanceAuditRecord,
  AttendanceCheckInMethod,
  AttendanceDepartureMethod,
  AttendanceRecord,
  ExpectedAttendancePlan,
  MembershipHistoryRecord,
  MembershipLifecycleConfig,
  MembershipLifecycleStatus,
  MembershipNotificationRecord,
  MembershipRecord,
  StaffDutyAttendanceRecord,
  StaffPortalRole,
  StaffShiftType,
} from '../types/platform';

export const DEFAULT_GYM_TIMEZONE = 'Asia/Kolkata';

export function isValidTimezoneClient(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function formatIsoDateInTimezoneClient(ms: number, timezone = DEFAULT_GYM_TIMEZONE): string {
  const safeTz = isValidTimezoneClient(timezone) ? timezone : DEFAULT_GYM_TIMEZONE;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms));

  const y = parts.find((p) => p.type === 'year')?.value || '1970';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

export function isValidIsoDateClient(dateStr?: string): dateStr is string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function parseIsoDateToEndOfDayMsClient(
  dateIso: string,
  timezone = DEFAULT_GYM_TIMEZONE
): number {
  if (!isValidIsoDateClient(dateIso)) return 0;
  const safeTz = isValidTimezoneClient(timezone) ? timezone : DEFAULT_GYM_TIMEZONE;
  const [y, m, d] = dateIso.split('-').map(Number);
  const utcNoon = Date.UTC(y, m - 1, d, 12, 0, 0, 0);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcNoon));
  const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0');
  const wallAsUtcMs = Date.UTC(
    getNum('year'),
    getNum('month') - 1,
    getNum('day'),
    getNum('hour'),
    getNum('minute'),
    getNum('second')
  );
  const offsetMs = wallAsUtcMs - Math.floor(utcNoon / 1000) * 1000;
  return Date.UTC(y, m - 1, d, 23, 59, 59, 999) - offsetMs;
}

export function addDaysToIsoDateClient(dateIso: string, days: number): string {
  const safeBase = isValidIsoDateClient(dateIso)
    ? dateIso
    : formatIsoDateInTimezoneClient(Date.now(), DEFAULT_GYM_TIMEZONE);
  const [y, m, d] = safeBase.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(
    next.getUTCDate()
  ).padStart(2, '0')}`;
}

export function computeDaysRemainingClient(
  expiryDateIso?: string,
  timezone = DEFAULT_GYM_TIMEZONE,
  nowMs = Date.now()
): number | null {
  if (!isValidIsoDateClient(expiryDateIso)) return null;
  const todayIso = formatIsoDateInTimezoneClient(nowMs, timezone);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [ey, em, ed] = expiryDateIso.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

export function inferPlanDurationDaysClient(
  planId: string,
  durationLabel?: string,
  explicitDurationDays?: number
): number {
  if (
    typeof explicitDurationDays === 'number' &&
    Number.isFinite(explicitDurationDays) &&
    explicitDurationDays > 0
  ) {
    return Math.min(3650, Math.floor(explicitDurationDays));
  }
  if (planId === 'plan-monthly') return 30;
  if (
    planId === 'plan-annual' ||
    planId === 'plan-female-annual' ||
    planId === 'plan-couple' ||
    planId === 'plan-group'
  ) {
    return 365;
  }
  const lower = (durationLabel || '').toLowerCase();
  if (lower.includes('quarter')) {
    return 90;
  }
  if (lower.includes('half-year') || lower.includes('half year') || lower.includes('semi-annual')) {
    return 180;
  }
  if (lower.includes('week')) {
    const m = lower.match(/(\d+)/);
    return Math.max(1, m ? Number(m[1]) : 1) * 7;
  }
  if (lower.includes('day')) {
    const m = lower.match(/(\d+)/);
    if (m && Number(m[1]) > 0) return Number(m[1]);
  }
  if (lower.includes('month')) {
    const m = lower.match(/(\d+)/);
    const months = m ? Number(m[1]) : 1;
    if (months >= 12) return Math.round((months / 12) * 365);
    return Math.max(1, months) * 30;
  }
  if (lower.includes('year') || lower.includes('annual')) {
    const m = lower.match(/(\d+)/);
    const years = m ? Number(m[1]) : 1;
    return Math.max(1, years) * 365;
  }
  return 365;
}

export function evaluateEffectiveMembershipStatus(params: {
  rawStatus?: string;
  expiryDateIso?: string;
  expiryAtMs?: number;
  timezone?: string;
  expiringSoonDays?: number;
  nowMs?: number;
}): MembershipLifecycleStatus {
  const {
    rawStatus,
    expiryDateIso,
    expiryAtMs,
    timezone = DEFAULT_GYM_TIMEZONE,
    expiringSoonDays = 7,
    nowMs = Date.now(),
  } = params;

  if (
    rawStatus === 'suspended' ||
    rawStatus === 'cancelled' ||
    rawStatus === 'pending_verification' ||
    rawStatus === 'inactive' ||
    rawStatus === 'expired'
  ) {
    return rawStatus;
  }

  if (rawStatus !== 'active' && rawStatus !== 'expiring_soon') {
    return 'inactive';
  }

  const effectiveExpiryMs =
    typeof expiryAtMs === 'number' && expiryAtMs > 0
      ? expiryAtMs
      : isValidIsoDateClient(expiryDateIso)
      ? parseIsoDateToEndOfDayMsClient(expiryDateIso, timezone)
      : 0;

  if (effectiveExpiryMs > 0 && nowMs > effectiveExpiryMs) {
    return 'expired';
  }

  if (isValidIsoDateClient(expiryDateIso)) {
    const daysLeft = computeDaysRemainingClient(expiryDateIso, timezone, nowMs);
    if (daysLeft !== null && daysLeft <= expiringSoonDays) {
      return 'expiring_soon';
    }
  }

  return 'active';
}

export function isMembershipAccessAllowed(
  membership: { status: MembershipLifecycleStatus | 'frozen'; expiryDateIso?: string; expiryAtMs?: number; timezone?: string } | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!membership) return false;
  if (membership.status === 'frozen') return false;
  const effective = evaluateEffectiveMembershipStatus({
    rawStatus: membership.status,
    expiryDateIso: membership.expiryDateIso,
    expiryAtMs: membership.expiryAtMs,
    timezone: membership.timezone,
    nowMs,
  });
  return effective === 'active' || effective === 'expiring_soon';
}

export function calculateRenewalWindowClient(params: {
  currentStatus?: MembershipLifecycleStatus | 'frozen';
  currentStartDateIso?: string;
  currentExpiryDateIso?: string;
  currentExpiryAtMs?: number;
  planId: string;
  durationLabel?: string;
  durationDays?: number;
  timezone?: string;
  nowMs?: number;
}): {
  startDateIso: string;
  expiryDateIso: string;
  expiryAtMs: number;
  preservedRemainingDays: boolean;
} {
  const tz = params.timezone || DEFAULT_GYM_TIMEZONE;
  const nowMs = params.nowMs || Date.now();
  const todayIso = formatIsoDateInTimezoneClient(nowMs, tz);
  const days = inferPlanDurationDaysClient(params.planId, params.durationLabel, params.durationDays);

  const effectiveStatus = evaluateEffectiveMembershipStatus({
    rawStatus: params.currentStatus,
    expiryDateIso: params.currentExpiryDateIso,
    expiryAtMs: params.currentExpiryAtMs,
    timezone: tz,
    nowMs,
  });

  if (
    (effectiveStatus === 'active' || effectiveStatus === 'expiring_soon') &&
    isValidIsoDateClient(params.currentExpiryDateIso)
  ) {
    const nextExpiryIso = addDaysToIsoDateClient(params.currentExpiryDateIso, days);
    return {
      startDateIso: isValidIsoDateClient(params.currentStartDateIso)
        ? params.currentStartDateIso
        : todayIso,
      expiryDateIso: nextExpiryIso,
      expiryAtMs: parseIsoDateToEndOfDayMsClient(nextExpiryIso, tz),
      preservedRemainingDays: true,
    };
  }

  const freshExpiryIso = addDaysToIsoDateClient(todayIso, days);
  return {
    startDateIso: todayIso,
    expiryDateIso: freshExpiryIso,
    expiryAtMs: parseIsoDateToEndOfDayMsClient(freshExpiryIso, tz),
    preservedRemainingDays: false,
  };
}

export function formatMembershipStatusLabel(status: MembershipLifecycleStatus | 'frozen'): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'expiring_soon':
      return 'Expiring Soon';
    case 'expired':
      return 'Expired';
    case 'frozen':
      return 'Frozen';
    case 'suspended':
      return 'Suspended';
    case 'cancelled':
      return 'Cancelled';
    case 'pending_verification':
      return 'Pending Verification';
    default:
      return 'Inactive';
  }
}

export function getMembershipStatusBadgeClass(status: MembershipLifecycleStatus | 'frozen'): string {
  switch (status) {
    case 'active':
      return 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]';
    case 'expiring_soon':
      return 'border-[#92400E] bg-[#2D1A06] text-[#FBBF24]';
    case 'pending_verification':
      return 'border-[#593D10] bg-[#211808] text-[#FCD34D]';
    case 'frozen':
      return 'border-[#1E40AF] bg-[#0F172A] text-[#93C5FD]';
    case 'suspended':
      return 'border-[#9A3412] bg-[#2A1008] text-[#FB923C]';
    case 'cancelled':
    case 'expired':
    case 'inactive':
    default:
      return 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]';
  }
}

export interface MembershipLifecycleStateResponse {
  serverNowMs: number;
  serverNowIso: string;
  config: MembershipLifecycleConfig;
  lastSweepAtMs: number;
  lastSweepAtIso: string;
  counts: Record<MembershipLifecycleStatus, number>;
  memberships: Array<Record<string, any>>;
  memberRecord: Record<string, any> | null;
  history: MembershipHistoryRecord[];
  memberNotifications: MembershipNotificationRecord[];
  staffNotifications: MembershipNotificationRecord[];
}

export async function fetchMembershipLifecycleState(
  uid?: string
): Promise<MembershipLifecycleStateResponse | null> {
  const qs = uid ? `?uid=${encodeURIComponent(uid)}` : '';
  const res = await fetchWithTimeout<MembershipLifecycleStateResponse>(`/api/memberships/state${qs}`, {
    method: 'GET',
    timeoutMs: 8000,
  });
  return res.ok ? res.data : null;
}

export async function syncMembershipsWithServer(
  memberships: Array<Partial<MembershipRecord> & { uid: string; memberName?: string; memberEmail?: string }>,
  uid?: string
): Promise<MembershipLifecycleStateResponse | null> {
  const res = await fetchWithTimeout<MembershipLifecycleStateResponse & { success?: boolean }>(
    '/api/memberships/sync',
    {
      method: 'POST',
      body: JSON.stringify({ memberships, uid }),
      timeoutMs: 10000,
    }
  );
  return res.ok ? res.data : null;
}

export async function syncStaffRolesWithServer(
  roles: Array<{
    uid: string;
    role: string;
    active: boolean;
    email?: string;
    primaryBranchId?: string;
    assignedBranchIds?: string[];
  }>,
  options?: {
    managerManualAttendanceCorrection?: boolean;
    multiBranchEnabled?: boolean;
  }
): Promise<void> {
  await fetchWithTimeout('/api/auth/sync-staff-roles', {
    method: 'POST',
    body: JSON.stringify({
      roles,
      ...(typeof options?.managerManualAttendanceCorrection === 'boolean'
        ? { managerManualAttendanceCorrection: options.managerManualAttendanceCorrection }
        : {}),
      ...(typeof options?.multiBranchEnabled === 'boolean'
        ? { multiBranchEnabled: options.multiBranchEnabled }
        : {}),
    }),
    timeoutMs: 6000,
  });
}

export async function syncAttendanceRecordsWithServer(_records: AttendanceRecord[]): Promise<void> {
  // No-op: attendance records are persisted directly in Firestore.
  return;
}

export async function runMembershipExpirySweepApi(referenceNowMs?: number): Promise<{
  success: boolean;
  persistedInFirestore?: boolean;
  evaluatedCount?: number;
  expiredTransitionCount?: number;
  expiringSoonTransitionCount?: number;
  remindersEmitted?: number;
  idempotentNoOp?: boolean;
  timezone?: string;
}> {
  const res = await fetchWithTimeout<any>('/api/memberships/run-expiry-sweep', {
    method: 'POST',
    body: JSON.stringify(typeof referenceNowMs === 'number' ? { referenceNowMs } : {}),
    timeoutMs: 10000,
  });
  return res.ok ? res.data : { success: false };
}

export async function saveMembershipLifecycleConfigApi(input: {
  timezone?: string;
  expiringSoonDays?: number;
  reminderIntervalsDays?: number[];
  updatedBy?: string;
}): Promise<{ success: boolean; persistedInFirestore?: boolean; config?: MembershipLifecycleConfig }> {
  const res = await fetchWithTimeout<any>('/api/memberships/config', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 10000,
  });
  return res.ok ? res.data : { success: false };
}

export async function adjustMemberMembershipApi(input: {
  uid: string;
  memberName?: string;
  action: 'suspend' | 'cancel' | 'reinstate' | 'extend' | 'manual_correct' | 'activate';
  staffUid: string;
  staffName: string;
  staffRole: string;
  reason?: string;
  planId?: string;
  planName?: string;
  durationLabel?: string;
  priceDisplay?: string;
  durationDays?: number;
  startDateIso?: string;
  expiryDateIso?: string;
  extendDays?: number;
  branchId?: string;
}): Promise<{ success: boolean; persistedInFirestore?: boolean; membership?: Record<string, any>; error?: string }> {
  const res = await fetchWithTimeout<any>('/api/memberships/staff/adjust', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 10000,
  });
  if (res.networkError) return { success: false, error: res.errorMessage };
  return res.data;
}

export async function validateCheckInApi(input: {
  uid: string;
  method?: string;
  fallbackStatus?: MembershipLifecycleStatus | 'frozen';
  fallbackExpiryDateIso?: string;
  fallbackPlanId?: string;
  fallbackMemberName?: string;
}): Promise<{
  allowed: boolean;
  status: MembershipLifecycleStatus;
  errorCode?: string;
  reason?: string;
  daysRemaining?: number | null;
  networkError?: boolean;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/validate-checkin', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 8000,
  });
  if (res.networkError) {
    return {
      allowed: false,
      status: input.fallbackStatus === 'frozen' ? 'suspended' : (input.fallbackStatus || 'inactive'),
      errorCode: res.timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
      reason: res.errorMessage,
      networkError: true,
    };
  }
  return res.data;
}

export async function fetchAttendanceStateApi(params?: {
  uid?: string;
  role?: string;
}): Promise<{
  success: boolean;
  serverNowMs?: number;
  serverNowIso?: string;
  timezone?: string;
  activeSession?: AttendanceRecord | null;
  expectedPlan?: ExpectedAttendancePlan | null;
  recentRecords?: AttendanceRecord[];
  expectedPlans?: ExpectedAttendancePlan[];
  auditLogs?: AttendanceAuditRecord[];
} | null> {
  const qs = new URLSearchParams();
  if (params?.uid) qs.set('uid', params.uid);
  if (params?.role) qs.set('role', params.role);
  const queryStr = qs.toString();
  const res = await fetchWithTimeout<any>(`/api/attendance/state${queryStr ? `?${queryStr}` : ''}`, {
    method: 'GET',
    timeoutMs: 8000,
  });
  return res.ok ? res.data : null;
}

export async function saveExpectedVisitPlanApi(input: {
  targetUid?: string;
  memberName?: string;
  expectedArrivalTime: string;
  expectedDepartureTime?: string;
  status?: 'expected' | 'cancelled';
  notes?: string;
  actorUid: string;
  actorRole: string;
}): Promise<{
  success: boolean;
  persistedInFirestore?: boolean;
  plan?: ExpectedAttendancePlan;
  error?: string;
  networkError?: boolean;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/expected-visit', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 8000,
  });
  if (res.networkError) {
    return { success: false, networkError: true, error: res.errorMessage };
  }
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function performMemberCheckInApi(input: {
  targetUid?: string;
  memberName?: string;
  checkInMethod: AttendanceCheckInMethod;
  expectedArrivalTime?: string;
  expectedDepartureTime?: string;
  locationGranted?: boolean;
  locationStatus?: string;
  notes?: string;
  idempotencyKey?: string;
  qrToken?: string;
  presenceCode?: string;
  actorUid: string;
  actorName?: string;
  actorRole: string;
  fallbackStatus?: MembershipLifecycleStatus | 'frozen';
  fallbackExpiryDateIso?: string;
  fallbackPlanId?: string;
  branchId?: string;
}): Promise<{
  success: boolean;
  allowed: boolean;
  persistedInFirestore?: boolean;
  status?: MembershipLifecycleStatus;
  errorCode?: string;
  error?: string;
  networkError?: boolean;
  timedOut?: boolean;
  idempotentReplay?: boolean;
  activeRecord?: AttendanceRecord;
  nextAllowedAtIso?: string;
  record?: AttendanceRecord;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/checkin', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      idempotencyKey: input.idempotencyKey || generateIdempotencyKey('att'),
    }),
    timeoutMs: 10000,
  });
  if (res.networkError) {
    return {
      success: false,
      allowed: false,
      networkError: true,
      timedOut: res.timedOut,
      errorCode: res.timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
      error: res.errorMessage,
    };
  }
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    allowed: Boolean(res.data?.allowed && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function performMemberDepartureApi(input: {
  targetUid?: string;
  recordId?: string;
  departureMethod: AttendanceDepartureMethod;
  notes?: string;
  idempotencyKey?: string;
  confirmImmediateDeparture?: boolean;
  actorUid: string;
  actorRole: string;
  branchId?: string;
}): Promise<{
  success: boolean;
  persistedInFirestore?: boolean;
  record?: AttendanceRecord;
  errorCode?: string;
  error?: string;
  networkError?: boolean;
  timedOut?: boolean;
  idempotentReplay?: boolean;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/depart', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      idempotencyKey: input.idempotencyKey || generateIdempotencyKey('dep'),
    }),
    timeoutMs: 10000,
  });
  if (res.networkError) {
    return {
      success: false,
      networkError: true,
      timedOut: res.timedOut,
      errorCode: res.timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
      error: res.errorMessage,
    };
  }
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function correctAttendanceRecordApi(input: {
  recordId: string;
  checkInMethod?: AttendanceCheckInMethod;
  status?: 'checked_in' | 'checked_out';
  checkInAtIso?: string;
  departureAtIso?: string;
  notes?: string;
  correctionReason?: string;
  actorUid: string;
  actorName?: string;
  actorRole: string;
  branchId?: string;
}): Promise<{
  success: boolean;
  persistedInFirestore?: boolean;
  record?: AttendanceRecord;
  auditLog?: AttendanceAuditRecord;
  error?: string;
  networkError?: boolean;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/correct', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 10000,
  });
  if (res.networkError) {
    return { success: false, networkError: true, error: res.errorMessage };
  }
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export async function toggleStaffDutyShiftApi(input: {
  staffUid?: string;
  staffName?: string;
  staffRole?: StaffPortalRole;
  shiftType: StaffShiftType;
  notes?: string;
  verifiedMethod?: 'staff_qr_scan' | 'manual_terminal';
  qrToken?: string;
  presenceCode?: string;
  actorName?: string;
  idempotencyKey?: string;
  actorUid: string;
  actorRole: string;
  branchId?: string;
}): Promise<{
  success: boolean;
  persistedInFirestore?: boolean;
  action?: 'in' | 'out';
  record?: StaffDutyAttendanceRecord;
  errorCode?: string;
  error?: string;
  networkError?: boolean;
  timedOut?: boolean;
  idempotentReplay?: boolean;
}> {
  const res = await fetchWithTimeout<any>('/api/staff-duty/toggle', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      idempotencyKey: input.idempotencyKey || generateIdempotencyKey('stfduty'),
    }),
    timeoutMs: 10000,
  });
  if (res.networkError) {
    return {
      success: false,
      networkError: true,
      timedOut: res.timedOut,
      errorCode: res.timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
      error: res.errorMessage,
    };
  }
  return {
    ...res.data,
    success: Boolean(res.data?.success && res.ok),
    error: res.data?.error || res.errorMessage,
  };
}

export function formatAttendanceMethodLabel(method?: string): string {
  switch (method) {
    case 'reception_qr':
      return 'Reception QR';
    case 'online':
      return 'Online Check-In';
    case 'front_desk':
      return 'Front Desk';
    case 'trainer_session':
      return 'Trainer Session';
    case 'qr_scan':
      return 'Legacy QR';
    default:
      return 'Gym Check-In';
  }
}

export function formatVisitDurationMinutes(mins?: number, startIso?: string, nowMs = Date.now()): string {
  let resolved = typeof mins === 'number' && mins >= 0 ? mins : undefined;
  if (resolved === undefined && startIso) {
    const startMs = Date.parse(startIso);
    if (Number.isFinite(startMs)) {
      resolved = Math.max(1, Math.round(Math.max(0, nowMs - startMs) / 60000));
    }
  }
  if (resolved === undefined) return '—';
  const hrs = Math.floor(resolved / 60);
  const rem = resolved % 60;
  if (hrs > 0) return `${hrs}h ${rem}m`;
  return `${rem}m`;
}

export async function recordFailedRenewalPaymentApi(input: {
  uid: string;
  memberName?: string;
  planId?: string;
  orderId: string;
  paymentId?: string;
  reason?: string;
}): Promise<void> {
  await fetchWithTimeout('/api/memberships/record-failed-payment', {
    method: 'POST',
    body: JSON.stringify(input),
    timeoutMs: 6000,
  });
}

export async function fetchEntranceQrConfigApi(): Promise<{
  success: boolean;
  config?: {
    tokenId: string;
    version: number;
    presenceVerificationEnabled: boolean;
    presenceWindowSeconds: number;
    incompleteThresholdHours: number;
    updatedAtIso?: string;
    regeneratedAtIso?: string;
  };
  error?: string;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/qr-config', {
    method: 'GET',
    timeoutMs: 8000,
  });
  if (res.networkError || !res.ok) {
    return {
      success: false,
      error: res.data?.error || res.errorMessage || 'Failed to load entrance QR settings.',
    };
  }
  return {
    success: Boolean(res.data?.success),
    config: res.data?.config,
  };
}

export async function updateEntranceQrConfigApi(input: {
  presenceVerificationEnabled?: boolean;
  presenceWindowSeconds?: number;
  incompleteThresholdHours?: number;
  actorName?: string;
}): Promise<{
  success: boolean;
  config?: {
    tokenId: string;
    version: number;
    presenceVerificationEnabled: boolean;
    presenceWindowSeconds: number;
    incompleteThresholdHours: number;
    updatedAtIso?: string;
    regeneratedAtIso?: string;
  };
  error?: string;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/qr-config', {
    method: 'PATCH',
    body: JSON.stringify(input),
    timeoutMs: 8000,
  });
  if (res.networkError || !res.ok) {
    return {
      success: false,
      error: res.data?.error || res.errorMessage || 'Failed to update entrance QR settings.',
    };
  }
  return {
    success: Boolean(res.data?.success),
    config: res.data?.config,
  };
}

export async function regenerateEntranceQrConfigApi(input?: {
  actorName?: string;
}): Promise<{
  success: boolean;
  config?: {
    tokenId: string;
    version: number;
    presenceVerificationEnabled: boolean;
    presenceWindowSeconds: number;
    incompleteThresholdHours: number;
    updatedAtIso?: string;
    regeneratedAtIso?: string;
  };
  error?: string;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/qr-config/regenerate', {
    method: 'POST',
    body: JSON.stringify(input || {}),
    timeoutMs: 8000,
  });
  if (res.networkError || !res.ok) {
    return {
      success: false,
      error: res.data?.error || res.errorMessage || 'Failed to regenerate entrance QR code.',
    };
  }
  return {
    success: Boolean(res.data?.success),
    config: res.data?.config,
  };
}

export async function fetchPresenceCodeApi(): Promise<{
  success: boolean;
  code?: string;
  expiresAtMs?: number;
  remainingSeconds?: number;
  windowSeconds?: number;
  tokenId?: string;
  version?: number;
  presenceVerificationEnabled?: boolean;
  error?: string;
}> {
  const res = await fetchWithTimeout<any>('/api/attendance/presence-code', {
    method: 'GET',
    timeoutMs: 8000,
  });
  if (res.networkError || !res.ok) {
    return {
      success: false,
      error: res.data?.error || res.errorMessage || 'Unable to load verification code.',
    };
  }
  return {
    success: Boolean(res.data?.success),
    ...res.data,
  };
}

export function isAttendanceSessionIncomplete(
  record: Pick<AttendanceRecord, 'status' | 'checkInAtMs' | 'checkInAtIso' | 'createdAtIso' | 'departureAtIso'>,
  thresholdHours = 4,
  nowMs = Date.now()
): boolean {
  const isOpen = record.status === 'checked_in' && !record.departureAtIso;
  if (!isOpen) return false;
  const startMs =
    typeof record.checkInAtMs === 'number' && Number.isFinite(record.checkInAtMs) && record.checkInAtMs > 0
      ? record.checkInAtMs
      : Date.parse(record.checkInAtIso || record.createdAtIso || '');
  if (!Number.isFinite(startMs) || startMs <= 0) return false;
  return nowMs - startMs >= thresholdHours * 3600 * 1000;
}

export function isQrAttendanceMethod(method?: string): boolean {
  return method === 'reception_qr' || method === 'qr_scan';
}

export function getShortMethodBadgeLabel(method?: string): 'QR' | 'Staff' | 'Online' {
  if (method === 'reception_qr' || method === 'qr_scan') return 'QR';
  if (method === 'online') return 'Online';
  return 'Staff';
}
