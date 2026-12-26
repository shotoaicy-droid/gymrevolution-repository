/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  type FirestoreCommitWrite,
  type FirestoreDocResult,
  FirestoreRestError,
  SERVER_TIMESTAMP,
  assertValidDocId,
  buildSetWrite,
  buildUpdateWrite,
  fsCommit,
  fsGetDoc,
  fsListCollection,
  fsRunQuery,
  isValidFirestoreDocId,
} from './firestoreRest.ts';
import {
  DEFAULT_GYM_TIMEZONE,
  MEMBERSHIP_PLAN_CATALOG,
  type MembershipLifecycleStatus,
  type PlanCatalogEntry,
  addDaysToIsoDate,
  daysRemainingUntilExpiry,
  formatIsoDateInTimezone,
  getTimezoneOffsetMs,
  inferPlanDurationDays,
  isValidIsoDate,
  isValidTimezone,
  parseIsoDateToEndOfDayMs,
} from './membershipUtils.ts';

export {
  DEFAULT_GYM_TIMEZONE,
  MEMBERSHIP_PLAN_CATALOG,
  addDaysToIsoDate,
  daysRemainingUntilExpiry,
  formatIsoDateInTimezone,
  getTimezoneOffsetMs,
  inferPlanDurationDays,
  isValidIsoDate,
  isValidTimezone,
  parseIsoDateToEndOfDayMs,
};
export type { MembershipLifecycleStatus, PlanCatalogEntry };

export interface EngineMembershipRecord {
  uid: string;
  memberName: string;
  memberEmail?: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  status: MembershipLifecycleStatus;
  startDateIso?: string;
  expiryDateIso?: string;
  expiryAtMs?: number;
  expiredAtIso?: string;
  expiredAtMs?: number;
  suspendedAtIso?: string;
  cancelledAtIso?: string;
  suspensionReason?: string;
  manualCorrectionReason?: string;
  correctedBy?: string;
  timezone: string;
  lastVerifiedOrderId?: string;
  autoPayConsent?: boolean;
  assignedTrainerId?: string;
  branchId?: string;
  createdAtIso: string;
  updatedAtIso: string;
  updatedAtMs: number;
}

export interface MembershipHistoryRecord {
  historyId: string;
  uid: string;
  memberName: string;
  event:
    | 'activated'
    | 'renewed'
    | 'expiring_soon'
    | 'expired'
    | 'suspended'
    | 'cancelled'
    | 'reinstated'
    | 'manual_correction'
    | 'payment_failed';
  planId: string;
  planName: string;
  previousStatus?: MembershipLifecycleStatus;
  nextStatus: MembershipLifecycleStatus;
  previousExpiryIso?: string;
  nextExpiryIso?: string;
  orderId?: string;
  paymentId?: string;
  performedByUid?: string;
  performedByName?: string;
  performedByRole?: string;
  reason?: string;
  timestampMs: number;
  timestampIso: string;
}

export interface MembershipNotificationRecord {
  notificationId: string;
  dedupeKey: string;
  uid: string;
  audience: 'member' | 'staff';
  type:
    | 'expiry_reminder'
    | 'membership_expired'
    | 'membership_renewed'
    | 'membership_suspended'
    | 'membership_cancelled'
    | 'membership_reinstated'
    | 'membership_corrected'
    | 'renewal_payment_failed';
  title: string;
  detail: string;
  priority: 'normal' | 'important' | 'urgent';
  createdAtMs: number;
  createdAtIso: string;
}

export interface MembershipLifecycleConfig {
  timezone: string;
  expiringSoonDays: number;
  reminderIntervalsDays: number[];
  sweepIntervalSeconds: number;
  updatedAtIso: string;
  updatedBy?: string;
}

export type AttendanceCheckInMethod =
  | 'reception_qr'
  | 'online'
  | 'front_desk'
  | 'trainer_session'
  | 'qr_scan';

export type AttendanceDepartureMethod =
  | 'member_dashboard'
  | 'reception_qr'
  | 'staff_manual';

export interface EngineAttendanceRecord {
  recordId: string;
  uid: string;
  memberName: string;
  checkInMethod: AttendanceCheckInMethod;
  recordedBy: string;
  recordedByRole: string;
  status: 'checked_in' | 'checked_out';
  checkInAtMs: number;
  checkInAtIso: string;
  departureAtMs?: number;
  departureAtIso?: string;
  departureMethod?: AttendanceDepartureMethod;
  durationMinutes?: number;
  expectedArrivalTime?: string;
  expectedDepartureTime?: string;
  locationGranted?: boolean;
  locationStatus?: string;
  presenceVerified?: boolean;
  qrTokenVersion?: number;
  correctedBy?: string;
  correctionReason?: string;
  notes?: string;
  branchId?: string;
  idempotencyKey?: string;
  createdAtMs: number;
  createdAtIso: string;
  updatedAtIso?: string;
}

export interface EngineAttendanceAuditRecord {
  auditId: string;
  recordId: string;
  uid: string;
  memberName: string;
  action:
    | 'attendance_corrected'
    | 'duplicate_attempt'
    | 'invalid_qr_attempt'
    | 'ineligible_attempt'
    | 'conflict_attempt';
  previousStatus?: 'checked_in' | 'checked_out';
  nextStatus?: 'checked_in' | 'checked_out';
  previousMethod?: AttendanceCheckInMethod;
  nextMethod?: AttendanceCheckInMethod;
  previousCheckInAtIso?: string;
  nextCheckInAtIso?: string;
  previousDepartureAtIso?: string;
  nextDepartureAtIso?: string;
  performedByUid: string;
  performedByName: string;
  performedByRole: string;
  reason: string;
  notes?: string;
  createdAtIso: string;
}

export interface EngineExpectedAttendancePlan {
  planId: string;
  uid: string;
  memberName: string;
  dateIso: string;
  expectedArrivalTime: string;
  expectedDepartureTime?: string;
  status: 'expected' | 'arrived' | 'cancelled';
  notes?: string;
  createdAtMs: number;
  createdAtIso: string;
  updatedAtMs: number;
  updatedAtIso: string;
}

export interface EngineStaffDutyRecord {
  recordId: string;
  staffId: string;
  staffName: string;
  role: 'owner' | 'manager' | 'receptionist' | 'trainer';
  clockInIso: string;
  clockInMs: number;
  clockOutIso?: string;
  shiftType: string;
  status: 'on_duty' | 'completed';
  notes?: string;
  verifiedMethod: 'staff_qr_scan' | 'manual_terminal';
  terminalLocation?: string;
  branchId?: string;
  updatedAtMs: number;
}

const DUPLICATE_CHECKIN_WINDOW_MS = 12 * 60 * 60 * 1000;

const DEFAULT_LIFECYCLE_CONFIG: MembershipLifecycleConfig = {
  timezone: DEFAULT_GYM_TIMEZONE,
  expiringSoonDays: 7,
  reminderIntervalsDays: [7, 3, 0],
  sweepIntervalSeconds: 60,
  updatedAtIso: '',
};

function stripUndefinedFields(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeShortText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function shortHash(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex').slice(0, 20);
}

function sanitizeDocIdToken(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  if (isValidFirestoreDocId(cleaned)) return cleaned;
  return `${fallbackPrefix}_${shortHash(raw)}`;
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function toTimestampMs(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function mapFirestoreMembership(
  doc: FirestoreDocResult<Record<string, any>>,
  defaultTz: string,
  userNameMap?: Map<string, { displayName?: string; email?: string }>
): EngineMembershipRecord {
  const d = doc.data || {};
  const uid = String(d.uid || doc.id);
  const userMeta = userNameMap?.get(uid);
  const tz = typeof d.timezone === 'string' && isValidTimezone(d.timezone) ? d.timezone : defaultTz;
  const createdAtIso =
    typeof doc.createTime === 'string' && doc.createTime
      ? doc.createTime
      : typeof d.createdAt === 'string'
      ? d.createdAt
      : new Date().toISOString();
  const updatedAtIso =
    typeof doc.updateTime === 'string' && doc.updateTime
      ? doc.updateTime
      : typeof d.updatedAt === 'string'
      ? d.updatedAt
      : createdAtIso;
  return {
    uid,
    memberName:
      sanitizeShortText(d.memberName, 80) ||
      sanitizeShortText(userMeta?.displayName, 80) ||
      'Gym Member',
    memberEmail:
      typeof d.memberEmail === 'string'
        ? d.memberEmail
        : userMeta?.email,
    planId: String(d.planId || 'none'),
    planName: String(d.planName || MEMBERSHIP_PLAN_CATALOG[String(d.planId || '')]?.tierName || 'No Active Plan'),
    durationLabel: String(d.durationLabel || '—'),
    priceDisplay: String(d.priceDisplay || '—'),
    status: (d.status as MembershipLifecycleStatus) || 'inactive',
    startDateIso: typeof d.startDateIso === 'string' ? d.startDateIso : undefined,
    expiryDateIso: typeof d.expiryDateIso === 'string' ? d.expiryDateIso : undefined,
    expiryAtMs:
      typeof d.expiryAtMs === 'number' && d.expiryAtMs > 0
        ? d.expiryAtMs
        : typeof d.expiryDateIso === 'string' && isValidIsoDate(d.expiryDateIso)
        ? parseIsoDateToEndOfDayMs(d.expiryDateIso, tz)
        : undefined,
    expiredAtIso: typeof d.expiredAtIso === 'string' ? d.expiredAtIso : undefined,
    expiredAtMs: typeof d.expiredAtMs === 'number' ? d.expiredAtMs : undefined,
    suspendedAtIso: typeof d.suspendedAtIso === 'string' ? d.suspendedAtIso : undefined,
    cancelledAtIso: typeof d.cancelledAtIso === 'string' ? d.cancelledAtIso : undefined,
    suspensionReason: typeof d.suspensionReason === 'string' ? d.suspensionReason : undefined,
    manualCorrectionReason:
      typeof d.manualCorrectionReason === 'string' ? d.manualCorrectionReason : undefined,
    correctedBy: typeof d.correctedBy === 'string' ? d.correctedBy : undefined,
    timezone: tz,
    lastVerifiedOrderId: typeof d.lastVerifiedOrderId === 'string' ? d.lastVerifiedOrderId : undefined,
    autoPayConsent: typeof d.autoPayConsent === 'boolean' ? d.autoPayConsent : undefined,
    assignedTrainerId: typeof d.assignedTrainerId === 'string' ? d.assignedTrainerId : undefined,
    branchId: typeof d.branchId === 'string' ? d.branchId : undefined,
    createdAtIso,
    updatedAtIso,
    updatedAtMs: toTimestampMs(updatedAtIso, Date.now()),
  };
}

function mapFirestoreAttendanceRecord(doc: FirestoreDocResult<Record<string, any>>): EngineAttendanceRecord {
  const d = doc.data || {};
  const createdAtIso =
    typeof d.createdAtIso === 'string' && d.createdAtIso
      ? d.createdAtIso
      : typeof d.createdAt === 'string' && d.createdAt
      ? d.createdAt
      : typeof doc.createTime === 'string'
      ? doc.createTime
      : new Date().toISOString();
  const checkInAtMs =
    typeof d.checkInAtMs === 'number' && Number.isFinite(d.checkInAtMs)
      ? d.checkInAtMs
      : toTimestampMs(d.checkInAtIso || createdAtIso, Date.now());
  const checkInAtIso =
    typeof d.checkInAtIso === 'string' && d.checkInAtIso ? d.checkInAtIso : createdAtIso;
  const resolvedStatus: 'checked_in' | 'checked_out' =
    d.departureAtIso || d.status === 'checked_out'
      ? 'checked_out'
      : d.status === 'checked_in'
      ? 'checked_in'
      : 'checked_out';

  return {
    recordId: String(d.recordId || doc.id),
    uid: String(d.uid || ''),
    memberName: String(d.memberName || 'Gym Member'),
    checkInMethod: (d.checkInMethod as AttendanceCheckInMethod) || 'front_desk',
    recordedBy: String(d.recordedBy || ''),
    recordedByRole: String(d.recordedByRole || 'staff'),
    status: resolvedStatus,
    checkInAtMs,
    checkInAtIso,
    departureAtMs:
      typeof d.departureAtMs === 'number' && Number.isFinite(d.departureAtMs)
        ? d.departureAtMs
        : typeof d.departureAtIso === 'string' && d.departureAtIso
        ? toTimestampMs(d.departureAtIso)
        : undefined,
    departureAtIso: typeof d.departureAtIso === 'string' ? d.departureAtIso : undefined,
    departureMethod: d.departureMethod as AttendanceDepartureMethod | undefined,
    durationMinutes:
      typeof d.durationMinutes === 'number' ? d.durationMinutes : undefined,
    expectedArrivalTime:
      typeof d.expectedArrivalTime === 'string' ? d.expectedArrivalTime : undefined,
    expectedDepartureTime:
      typeof d.expectedDepartureTime === 'string' ? d.expectedDepartureTime : undefined,
    locationGranted:
      typeof d.locationGranted === 'boolean' ? d.locationGranted : undefined,
    locationStatus: typeof d.locationStatus === 'string' ? d.locationStatus : undefined,
    presenceVerified:
      typeof d.presenceVerified === 'boolean' ? d.presenceVerified : undefined,
    qrTokenVersion:
      typeof d.qrTokenVersion === 'number' && Number.isFinite(d.qrTokenVersion)
        ? d.qrTokenVersion
        : undefined,
    correctedBy: typeof d.correctedBy === 'string' ? d.correctedBy : undefined,
    correctionReason: typeof d.correctionReason === 'string' ? d.correctionReason : undefined,
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    branchId: typeof d.branchId === 'string' ? d.branchId : undefined,
    createdAtMs: toTimestampMs(createdAtIso, checkInAtMs),
    createdAtIso,
    updatedAtIso:
      typeof d.updatedAtIso === 'string'
        ? d.updatedAtIso
        : typeof doc.updateTime === 'string'
        ? doc.updateTime
        : undefined,
  };
}

function mapFirestoreExpectedPlan(doc: FirestoreDocResult<Record<string, any>>): EngineExpectedAttendancePlan {
  const d = doc.data || {};
  const createdAtIso =
    typeof d.createdAtIso === 'string' && d.createdAtIso
      ? d.createdAtIso
      : typeof d.createdAt === 'string'
      ? d.createdAt
      : doc.createTime || new Date().toISOString();
  const updatedAtIso =
    typeof d.updatedAtIso === 'string' && d.updatedAtIso
      ? d.updatedAtIso
      : typeof d.updatedAt === 'string'
      ? d.updatedAt
      : doc.updateTime || createdAtIso;
  return {
    planId: String(d.planId || doc.id),
    uid: String(d.uid || ''),
    memberName: String(d.memberName || 'Gym Member'),
    dateIso: String(d.dateIso || ''),
    expectedArrivalTime: String(d.expectedArrivalTime || ''),
    expectedDepartureTime:
      typeof d.expectedDepartureTime === 'string' ? d.expectedDepartureTime : undefined,
    status: (d.status as EngineExpectedAttendancePlan['status']) || 'expected',
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    createdAtMs: toTimestampMs(createdAtIso, Date.now()),
    createdAtIso,
    updatedAtMs: toTimestampMs(updatedAtIso, Date.now()),
    updatedAtIso,
  };
}

function mapFirestoreAuditLog(doc: FirestoreDocResult<Record<string, any>>): EngineAttendanceAuditRecord {
  const d = doc.data || {};
  const validActions = new Set([
    'attendance_corrected',
    'duplicate_attempt',
    'invalid_qr_attempt',
    'ineligible_attempt',
    'conflict_attempt',
  ]);
  const rawAction = String(d.action || 'attendance_corrected');
  return {
    auditId: String(d.auditId || doc.id),
    recordId: String(d.recordId || ''),
    uid: String(d.uid || ''),
    memberName: String(d.memberName || 'Member'),
    action: (validActions.has(rawAction)
      ? rawAction
      : 'attendance_corrected') as EngineAttendanceAuditRecord['action'],
    previousStatus: d.previousStatus as 'checked_in' | 'checked_out' | undefined,
    nextStatus: d.nextStatus as 'checked_in' | 'checked_out' | undefined,
    previousMethod: d.previousMethod as AttendanceCheckInMethod | undefined,
    nextMethod: d.nextMethod as AttendanceCheckInMethod | undefined,
    previousCheckInAtIso:
      typeof d.previousCheckInAtIso === 'string' ? d.previousCheckInAtIso : undefined,
    nextCheckInAtIso: typeof d.nextCheckInAtIso === 'string' ? d.nextCheckInAtIso : undefined,
    previousDepartureAtIso:
      typeof d.previousDepartureAtIso === 'string' ? d.previousDepartureAtIso : undefined,
    nextDepartureAtIso:
      typeof d.nextDepartureAtIso === 'string' ? d.nextDepartureAtIso : undefined,
    performedByUid: String(d.performedByUid || ''),
    performedByName: String(d.performedByName || ''),
    performedByRole: String(d.performedByRole || ''),
    reason: String(d.reason || ''),
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    createdAtIso:
      typeof d.createdAtIso === 'string' && d.createdAtIso
        ? d.createdAtIso
        : doc.createTime || new Date().toISOString(),
  };
}

function mapFirestoreStaffDuty(doc: FirestoreDocResult<Record<string, any>>): EngineStaffDutyRecord {
  const d = doc.data || {};
  const clockInIso = String(d.clockInIso || doc.createTime || new Date().toISOString());
  const clockInMs = toTimestampMs(clockInIso, Date.now());
  const updatedAtMs = toTimestampMs(doc.updateTime || d.updatedAt, clockInMs);
  return {
    recordId: String(d.recordId || doc.id),
    staffId: String(d.staffId || ''),
    staffName: String(d.staffName || 'Staff Member'),
    role: (d.role as EngineStaffDutyRecord['role']) || 'receptionist',
    clockInIso,
    clockInMs,
    clockOutIso: typeof d.clockOutIso === 'string' ? d.clockOutIso : undefined,
    shiftType: String(d.shiftType || 'Morning Shift (06:00 - 14:00)'),
    status: d.status === 'completed' ? 'completed' : 'on_duty',
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    verifiedMethod: d.verifiedMethod === 'staff_qr_scan' ? 'staff_qr_scan' : 'manual_terminal',
    terminalLocation: typeof d.terminalLocation === 'string' ? d.terminalLocation : undefined,
    branchId: typeof d.branchId === 'string' ? d.branchId : undefined,
    updatedAtMs,
  };
}

function mapFirestoreHistory(doc: FirestoreDocResult<Record<string, any>>): MembershipHistoryRecord {
  const d = doc.data || {};
  const timestampIso =
    typeof d.timestampIso === 'string' && d.timestampIso
      ? d.timestampIso
      : doc.createTime || new Date().toISOString();
  return {
    historyId: String(d.historyId || doc.id),
    uid: String(d.uid || ''),
    memberName: String(d.memberName || 'Member'),
    event: (d.event as MembershipHistoryRecord['event']) || 'activated',
    planId: String(d.planId || ''),
    planName: String(d.planName || ''),
    previousStatus: d.previousStatus as MembershipLifecycleStatus | undefined,
    nextStatus: (d.nextStatus as MembershipLifecycleStatus) || 'active',
    previousExpiryIso: typeof d.previousExpiryIso === 'string' ? d.previousExpiryIso : undefined,
    nextExpiryIso: typeof d.nextExpiryIso === 'string' ? d.nextExpiryIso : undefined,
    orderId: typeof d.orderId === 'string' ? d.orderId : undefined,
    paymentId: typeof d.paymentId === 'string' ? d.paymentId : undefined,
    performedByUid: typeof d.performedByUid === 'string' ? d.performedByUid : undefined,
    performedByName: typeof d.performedByName === 'string' ? d.performedByName : undefined,
    performedByRole: typeof d.performedByRole === 'string' ? d.performedByRole : undefined,
    reason: typeof d.reason === 'string' ? d.reason : undefined,
    timestampMs: typeof d.timestampMs === 'number' ? d.timestampMs : toTimestampMs(timestampIso, Date.now()),
    timestampIso,
  };
}

function mapFirestoreNotification(doc: FirestoreDocResult<Record<string, any>>): MembershipNotificationRecord {
  const d = doc.data || {};
  const createdAtIso =
    typeof d.createdAtIso === 'string' && d.createdAtIso
      ? d.createdAtIso
      : doc.createTime || new Date().toISOString();
  return {
    notificationId: String(d.notificationId || doc.id),
    dedupeKey: String(d.dedupeKey || doc.id),
    uid: String(d.uid || ''),
    audience: d.audience === 'staff' ? 'staff' : 'member',
    type: (d.type as MembershipNotificationRecord['type']) || 'expiry_reminder',
    title: String(d.title || ''),
    detail: String(d.detail || ''),
    priority:
      d.priority === 'urgent' || d.priority === 'important' ? d.priority : 'normal',
    createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : toTimestampMs(createdAtIso, Date.now()),
    createdAtIso,
  };
}

async function fetchLifecycleConfig(idToken?: string): Promise<MembershipLifecycleConfig> {
  if (!idToken) return { ...DEFAULT_LIFECYCLE_CONFIG };
  try {
    const doc = await fsGetDoc<Record<string, any>>('gymSettings', 'membershipConfig', idToken);
    if (!doc) return { ...DEFAULT_LIFECYCLE_CONFIG };
    const d = doc.data;
    return {
      timezone: isValidTimezone(String(d.timezone || '')) ? String(d.timezone) : DEFAULT_GYM_TIMEZONE,
      expiringSoonDays:
        typeof d.expiringSoonDays === 'number' && Number.isFinite(d.expiringSoonDays)
          ? Math.min(30, Math.max(1, Math.floor(d.expiringSoonDays)))
          : 7,
      reminderIntervalsDays: Array.isArray(d.reminderIntervalsDays)
        ? Array.from(
            new Set(
              d.reminderIntervalsDays
                .map((n: unknown) => Math.floor(Number(n)))
                .filter((n: number) => Number.isFinite(n) && n >= 0 && n <= 60)
            )
          )
            .sort((a, b) => b - a)
            .slice(0, 10)
        : [7, 3, 0],
      sweepIntervalSeconds: 60,
      updatedAtIso:
        typeof doc.updateTime === 'string'
          ? doc.updateTime
          : typeof d.updatedAt === 'string'
          ? d.updatedAt
          : '',
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
    };
  } catch {
    return { ...DEFAULT_LIFECYCLE_CONFIG };
  }
}

async function resolveCanonicalPlan(
  planId: string,
  idToken?: string
): Promise<PlanCatalogEntry | undefined> {
  if (idToken && isValidFirestoreDocId(planId)) {
    try {
      const doc = await fsGetDoc<Record<string, any>>('membershipPlans', planId, idToken);
      if (doc && doc.data) {
        return {
          planId: String(doc.data.planId || doc.id),
          tierName: String(doc.data.tierName || 'Membership Plan'),
          durationLabel: String(doc.data.durationLabel || 'Active Term'),
          priceDisplay: String(doc.data.priceDisplay || '—'),
          amountInr: Number(doc.data.amountInr || 0),
          durationDays: inferPlanDurationDays(
            planId,
            doc.data.durationLabel,
            typeof doc.data.durationDays === 'number' ? doc.data.durationDays : undefined
          ),
        };
      }
    } catch {
      // Fallback to static catalog
    }
  }
  return MEMBERSHIP_PLAN_CATALOG[planId];
}

async function isManagerManualCorrectionAllowed(idToken?: string): Promise<boolean> {
  if (!idToken) return false;
  try {
    const doc = await fsGetDoc<Record<string, any>>('gymSettings', 'managerPermissions', idToken);
    const perms = doc?.data?.permissions;
    if (perms && typeof perms.manualAttendanceCorrection === 'boolean') {
      return perms.manualAttendanceCorrection;
    }
    return false;
  } catch {
    return false;
  }
}

interface PendingNotificationDraft {
  notificationId: string;
  dedupeKey: string;
  uid: string;
  audience: 'member' | 'staff';
  type: MembershipNotificationRecord['type'];
  title: string;
  detail: string;
  priority: MembershipNotificationRecord['priority'];
  createdAtMs: number;
  createdAtIso: string;
}

interface EvaluatedMembershipTransition {
  changed: boolean;
  transitionedToExpired: boolean;
  transitionedToExpiringSoon: boolean;
  updatePayload?: Record<string, unknown>;
  historyEntry?: MembershipHistoryRecord;
  notifications: PendingNotificationDraft[];
}

function evaluateSingleMembershipPure(
  record: EngineMembershipRecord,
  config: MembershipLifecycleConfig,
  nowMs: number
): EvaluatedMembershipTransition {
  const tz = record.timezone || config.timezone;
  const nowIso = new Date(nowMs).toISOString();
  const notifications: PendingNotificationDraft[] = [];
  let changed = false;
  let transitionedToExpired = false;
  let transitionedToExpiringSoon = false;
  let historyEntry: MembershipHistoryRecord | undefined;
  let updatePayload: Record<string, unknown> | undefined;

  if (record.status === 'active' || record.status === 'expiring_soon') {
    const effectiveExpiryMs =
      typeof record.expiryAtMs === 'number' && record.expiryAtMs > 0
        ? record.expiryAtMs
        : record.expiryDateIso && isValidIsoDate(record.expiryDateIso)
        ? parseIsoDateToEndOfDayMs(record.expiryDateIso, tz)
        : undefined;

    if (typeof effectiveExpiryMs === 'number') {
      if (nowMs > effectiveExpiryMs) {
        const prevStatus = record.status;
        record.status = 'expired';
        record.expiryAtMs = effectiveExpiryMs;
        record.expiredAtMs = nowMs;
        record.expiredAtIso = nowIso;
        record.updatedAtMs = nowMs;
        record.updatedAtIso = nowIso;
        changed = true;
        transitionedToExpired = true;

        updatePayload = {
          status: 'expired',
          expiryAtMs: effectiveExpiryMs,
          expiredAtMs: nowMs,
          expiredAtIso: nowIso,
          updatedAt: SERVER_TIMESTAMP,
        };

        const expTag = sanitizeDocIdToken(`${record.uid}_${record.expiryDateIso || 'na'}`, 'exp');
        historyEntry = {
          historyId: `mhist_exp_${shortHash(expTag)}`,
          uid: record.uid,
          memberName: record.memberName,
          event: 'expired',
          planId: record.planId,
          planName: record.planName,
          previousStatus: prevStatus,
          nextStatus: 'expired',
          previousExpiryIso: record.expiryDateIso,
          nextExpiryIso: record.expiryDateIso,
          reason: `Automatic expiry sweep (${record.expiryDateIso || 'term'} elapsed in ${tz})`,
          timestampMs: nowMs,
          timestampIso: nowIso,
        };

        const memDedupe = `exp_mem_${record.uid}_${record.expiryDateIso || 'unknown'}`;
        notifications.push({
          notificationId: `mnotif_${shortHash(memDedupe)}`,
          dedupeKey: memDedupe,
          uid: record.uid,
          audience: 'member',
          type: 'membership_expired',
          title: 'Membership Expired',
          detail: `Your ${record.planName} expired on ${record.expiryDateIso}. Attendance check-ins and class bookings are paused until you renew.`,
          priority: 'urgent',
          createdAtMs: nowMs,
          createdAtIso: nowIso,
        });

        const staffDedupe = `staff_exp_${record.uid}_${record.expiryDateIso || 'unknown'}`;
        notifications.push({
          notificationId: `mnotif_${shortHash(staffDedupe)}`,
          dedupeKey: staffDedupe,
          uid: record.uid,
          audience: 'staff',
          type: 'membership_expired',
          title: `Member Pass Expired: ${record.memberName}`,
          detail: `${record.memberName}'s ${record.planName} expired on ${record.expiryDateIso}. Check-in access is restricted until renewed.`,
          priority: 'important',
          createdAtMs: nowMs,
          createdAtIso: nowIso,
        });
      } else if (record.expiryDateIso && isValidIsoDate(record.expiryDateIso)) {
        const daysLeft = daysRemainingUntilExpiry(record.expiryDateIso, nowMs, tz);
        const nextStatus: MembershipLifecycleStatus =
          daysLeft <= config.expiringSoonDays ? 'expiring_soon' : 'active';

        if (record.status !== nextStatus) {
          const prevStatus = record.status;
          record.status = nextStatus;
          record.updatedAtMs = nowMs;
          record.updatedAtIso = nowIso;
          changed = true;
          updatePayload = {
            status: nextStatus,
            updatedAt: SERVER_TIMESTAMP,
          };
          if (nextStatus === 'expiring_soon') {
            transitionedToExpiringSoon = true;
            const soonTag = `${record.uid}_${record.expiryDateIso}`;
            historyEntry = {
              historyId: `mhist_soon_${shortHash(soonTag)}`,
              uid: record.uid,
              memberName: record.memberName,
              event: 'expiring_soon',
              planId: record.planId,
              planName: record.planName,
              previousStatus: prevStatus,
              nextStatus: 'expiring_soon',
              previousExpiryIso: record.expiryDateIso,
              nextExpiryIso: record.expiryDateIso,
              reason: `Within ${config.expiringSoonDays}-day renewal window (${daysLeft} day(s) left)`,
              timestampMs: nowMs,
              timestampIso: nowIso,
            };
          }
        }

        const sortedDesc = [...config.reminderIntervalsDays].sort((a, b) => b - a);
        for (let i = 0; i < sortedDesc.length; i += 1) {
          const interval = sortedDesc[i];
          const nextSmaller = i + 1 < sortedDesc.length ? sortedDesc[i + 1] : -1;
          const matchesWindow =
            interval === 0
              ? daysLeft === 0
              : daysLeft <= interval && daysLeft > Math.max(0, nextSmaller);

          if (matchesWindow) {
            const dedupeKey = `rem_${record.uid}_${record.expiryDateIso}_${interval}d`;
            const title =
              daysLeft === 0
                ? 'Membership Expires Today'
                : `Membership Expiring in ${daysLeft} Day${daysLeft === 1 ? '' : 's'}`;
            const detail =
              daysLeft === 0
                ? `Your ${record.planName} expires tonight at 11:59 PM (${tz}). Renew now to keep uninterrupted gym & class access.`
                : `Your ${record.planName} expires on ${record.expiryDateIso} (${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining). Renew early to extend directly from your current expiry date.`;

            notifications.push({
              notificationId: `mnotif_${shortHash(dedupeKey)}`,
              dedupeKey,
              uid: record.uid,
              audience: 'member',
              type: 'expiry_reminder',
              title,
              detail,
              priority: daysLeft <= 3 ? 'urgent' : 'important',
              createdAtMs: nowMs,
              createdAtIso: nowIso,
            });

            const staffDedupe = `staff_${dedupeKey}`;
            notifications.push({
              notificationId: `mnotif_${shortHash(staffDedupe)}`,
              dedupeKey: staffDedupe,
              uid: record.uid,
              audience: 'staff',
              type: 'expiry_reminder',
              title: `Renewal Due (${daysLeft}d): ${record.memberName}`,
              detail: `${record.memberName}'s ${record.planName} expires on ${record.expiryDateIso}.`,
              priority: daysLeft <= 3 ? 'important' : 'normal',
              createdAtMs: nowMs,
              createdAtIso: nowIso,
            });
          }
        }
      }
    }
  }

  return {
    changed,
    transitionedToExpired,
    transitionedToExpiringSoon,
    updatePayload,
    historyEntry,
    notifications,
  };
}

async function appendUniqueHistoryAndNotifications(params: {
  idToken: string;
  writes: FirestoreCommitWrite[];
  historyEntries: MembershipHistoryRecord[];
  notifications: PendingNotificationDraft[];
}): Promise<{ emittedNotifications: number }> {
  let emittedNotifications = 0;

  for (const h of params.historyEntries) {
    const exists = await fsGetDoc('membershipHistory', h.historyId, params.idToken).catch(() => null);
    if (!exists) {
      params.writes.push(
        buildSetWrite(
          'membershipHistory',
          h.historyId,
          stripUndefinedFields({
            ...h,
            createdAt: SERVER_TIMESTAMP,
          }),
          { exists: false }
        )
      );
    }
  }

  for (const n of params.notifications) {
    const exists = await fsGetDoc('membershipNotifications', n.notificationId, params.idToken).catch(() => null);
    if (!exists) {
      params.writes.push(
        buildSetWrite(
          'membershipNotifications',
          n.notificationId,
          stripUndefinedFields({
            ...n,
            createdAt: SERVER_TIMESTAMP,
          }),
          { exists: false }
        )
      );
      if (n.audience === 'member') {
        emittedNotifications += 1;
      }
    }
  }

  return { emittedNotifications };
}

class MembershipLifecycleEngine {
  private memberLocks = new Map<string, Promise<void>>();
  private staffLocks = new Map<string, Promise<void>>();

  private withMemberLock<T>(uid: string, fn: () => Promise<T> | T): Promise<T> {
    const prev = this.memberLocks.get(uid) || Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => next);
    this.memberLocks.set(uid, tail);
    return prev.then(fn).finally(() => {
      release();
      if (this.memberLocks.get(uid) === tail) {
        this.memberLocks.delete(uid);
      }
    });
  }

  private withStaffLock<T>(staffUid: string, fn: () => Promise<T> | T): Promise<T> {
    const prev = this.staffLocks.get(staffUid) || Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => next);
    this.staffLocks.set(staffUid, tail);
    return prev.then(fn).finally(() => {
      release();
      if (this.staffLocks.get(staffUid) === tail) {
        this.staffLocks.delete(staffUid);
      }
    });
  }

  public async runExpirySweep(params: {
    referenceNowMs?: number;
    idToken?: string;
    actorUid?: string;
    isStaff?: boolean;
  } = {}): Promise<{
    nowMs: number;
    nowIso: string;
    timezone: string;
    evaluatedCount: number;
    expiredTransitionCount: number;
    expiringSoonTransitionCount: number;
    remindersEmitted: number;
    idempotentNoOp: boolean;
    persistedInFirestore: boolean;
  }> {
    const nowMs =
      typeof params.referenceNowMs === 'number' && Number.isFinite(params.referenceNowMs)
        ? params.referenceNowMs
        : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const config = await fetchLifecycleConfig(params.idToken);

    if (!params.idToken) {
      return {
        nowMs,
        nowIso,
        timezone: config.timezone,
        evaluatedCount: 0,
        expiredTransitionCount: 0,
        expiringSoonTransitionCount: 0,
        remindersEmitted: 0,
        idempotentNoOp: true,
        persistedInFirestore: false,
      };
    }

    let rawMemDocs: FirestoreDocResult<Record<string, any>>[] = [];
    if (params.isStaff) {
      rawMemDocs = await fsListCollection<Record<string, any>>('memberships', params.idToken, {
        pageSize: 300,
        maxPages: 4,
      }).catch(() => []);
    } else if (params.actorUid && isValidFirestoreDocId(params.actorUid)) {
      const one = await fsGetDoc<Record<string, any>>('memberships', params.actorUid, params.idToken).catch(
        () => null
      );
      if (one) rawMemDocs = [one];
    }

    let evaluatedCount = 0;
    let expiredTransitionCount = 0;
    let expiringSoonTransitionCount = 0;
    const writes: FirestoreCommitWrite[] = [];
    const historyToEmit: MembershipHistoryRecord[] = [];
    const notificationsToEmit: PendingNotificationDraft[] = [];

    for (const doc of rawMemDocs) {
      const record = mapFirestoreMembership(doc, config.timezone);
      evaluatedCount += 1;
      const evalOutcome = evaluateSingleMembershipPure(record, config, nowMs);
      if (evalOutcome.updatePayload && params.isStaff) {
        writes.push(
          buildUpdateWrite(
            'memberships',
            record.uid,
            evalOutcome.updatePayload,
            doc.updateTime ? { updateTime: doc.updateTime } : undefined
          )
        );
      }
      if (evalOutcome.transitionedToExpired) expiredTransitionCount += 1;
      if (evalOutcome.transitionedToExpiringSoon) expiringSoonTransitionCount += 1;
      if (evalOutcome.historyEntry && params.isStaff) {
        historyToEmit.push(evalOutcome.historyEntry);
      }
      if (params.isStaff && evalOutcome.notifications.length > 0) {
        notificationsToEmit.push(...evalOutcome.notifications);
      }
    }

    let remindersEmitted = 0;
    if (params.isStaff && (historyToEmit.length > 0 || notificationsToEmit.length > 0)) {
      const uniqueRes = await appendUniqueHistoryAndNotifications({
        idToken: params.idToken,
        writes,
        historyEntries: historyToEmit,
        notifications: notificationsToEmit,
      });
      remindersEmitted = uniqueRes.emittedNotifications;
    }

    let persistedInFirestore = false;
    if (writes.length > 0 && params.isStaff) {
      try {
        // Batch commits in chunks of 400 to respect Firestore commit limits
        for (let i = 0; i < writes.length; i += 400) {
          await fsCommit(writes.slice(i, i + 400), params.idToken);
        }
        persistedInFirestore = true;
      } catch (err) {
        console.warn('[Expiry Sweep Firestore Write Warning]', err);
      }
    }

    return {
      nowMs,
      nowIso,
      timezone: config.timezone,
      evaluatedCount,
      expiredTransitionCount,
      expiringSoonTransitionCount,
      remindersEmitted,
      idempotentNoOp:
        writes.length === 0 && expiredTransitionCount === 0 && remindersEmitted === 0,
      persistedInFirestore,
    };
  }

  public async syncMemberships(params: {
    idToken?: string;
    uid?: string;
    isStaff?: boolean;
  }): Promise<{ syncedCount: number; sweepResult: Awaited<ReturnType<MembershipLifecycleEngine['runExpirySweep']>> }> {
    const sweepResult = await this.runExpirySweep({
      idToken: params.idToken,
      actorUid: params.uid,
      isStaff: params.isStaff,
    });
    return {
      syncedCount: sweepResult.evaluatedCount,
      sweepResult,
    };
  }

  public async recordFailedRenewalPayment(params: {
    uid: string;
    memberName?: string;
    planId: string;
    orderId: string;
    paymentId?: string;
    reason?: string;
    nowMs?: number;
    idToken?: string;
  }): Promise<{ preservedRecord: EngineMembershipRecord | null; persistedInFirestore: boolean }> {
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const config = await fetchLifecycleConfig(params.idToken);

    if (!params.idToken) {
      return { preservedRecord: null, persistedInFirestore: false };
    }

    const uid = assertValidDocId(params.uid, 'member uid');
    const existingDoc = await fsGetDoc<Record<string, any>>('memberships', uid, params.idToken).catch(
      () => null
    );
    const existing = existingDoc ? mapFirestoreMembership(existingDoc, config.timezone) : null;
    if (existing) {
      evaluateSingleMembershipPure(existing, config, nowMs);
    }

    const catalog = await resolveCanonicalPlan(params.planId, params.idToken);
    const planName = catalog?.tierName || existing?.planName || 'Membership Plan';
    const currentStatus: MembershipLifecycleStatus = existing?.status || 'inactive';

    const histId = `mhist_fail_${shortHash(`${uid}_${params.orderId}`)}`;
    const dedupeKey = `fail_${uid}_${params.orderId}`;
    const notifId = `mnotif_${shortHash(dedupeKey)}`;

    const writes: FirestoreCommitWrite[] = [];
    const { emittedNotifications: _ } = await appendUniqueHistoryAndNotifications({
      idToken: params.idToken,
      writes,
      historyEntries: [
        {
          historyId: histId,
          uid,
          memberName: sanitizeShortText(params.memberName, 80) || existing?.memberName || 'Gym Member',
          event: 'payment_failed',
          planId: sanitizeShortText(params.planId, 64) || 'plan-monthly',
          planName: sanitizeShortText(planName, 120),
          previousStatus: currentStatus,
          nextStatus: currentStatus,
          previousExpiryIso: existing?.expiryDateIso,
          nextExpiryIso: existing?.expiryDateIso,
          orderId: sanitizeShortText(params.orderId, 128),
          paymentId: params.paymentId ? sanitizeShortText(params.paymentId, 128) : undefined,
          reason:
            sanitizeShortText(params.reason, 240) ||
            'Renewal payment failed — existing membership status preserved without changes',
          timestampMs: nowMs,
          timestampIso: nowIso,
        },
      ],
      notifications: [
        {
          notificationId: notifId,
          dedupeKey,
          uid,
          audience: 'member',
          type: 'renewal_payment_failed',
          title: 'Renewal Payment Failed',
          detail:
            existing && (existing.status === 'active' || existing.status === 'expiring_soon')
              ? `Your renewal payment for ${planName} did not go through (${params.reason || 'payment declined'}). Your existing pass remains active until ${existing.expiryDateIso}.`
              : `Your payment for ${planName} did not complete (${params.reason || 'payment declined'}). Membership was not activated.`,
          priority: 'urgent',
          createdAtMs: nowMs,
          createdAtIso: nowIso,
        },
      ],
    });

    let persistedInFirestore = false;
    if (writes.length > 0) {
      try {
        await fsCommit(writes, params.idToken);
        persistedInFirestore = true;
      } catch (err) {
        console.warn('[Record Failed Payment Lifecycle Warning]', err);
      }
    }

    return { preservedRecord: existing, persistedInFirestore };
  }

  public async adjustMembershipByStaff(params: {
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
    nowMs?: number;
    idToken?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const normalizedRole = String(params.staffRole || '').toLowerCase();
    if (!['owner', 'admin', 'manager'].includes(normalizedRole)) {
      return {
        statusCode: 403,
        body: {
          success: false,
          errorCode: 'UNAUTHORIZED_ROLE',
          error: 'Only authorized Owners or Managers can modify membership lifecycle states.',
        },
      };
    }

    if ((params.action === 'suspend' || params.action === 'cancel' || params.action === 'manual_correct') &&
        !['owner', 'admin', 'manager'].includes(normalizedRole)) {
      return {
        statusCode: 403,
        body: {
          success: false,
          errorCode: 'UNAUTHORIZED_ROLE',
          error: 'Only authorized Owners or Managers can suspend, cancel, or manually correct memberships.',
        },
      };
    }

    const reasonText = sanitizeShortText(params.reason, 240);
    if ((params.action === 'suspend' || params.action === 'cancel' || params.action === 'manual_correct') && !reasonText) {
      return {
        statusCode: 400,
        body: {
          success: false,
          errorCode: 'REASON_REQUIRED',
          error: `A staff audit reason is required when performing "${params.action}".`,
        },
      };
    }

    if (!params.idToken) {
      return {
        statusCode: 401,
        body: {
          success: false,
          errorCode: 'AUTH_REQUIRED',
          error: 'Authenticated Firebase session is required to modify memberships.',
        },
      };
    }

    const uid = assertValidDocId(params.uid, 'member uid');
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const config = await fetchLifecycleConfig(params.idToken);
    const tz = config.timezone;
    const todayIso = formatIsoDateInTimezone(nowMs, tz);

    const [existingDoc, userDoc] = await Promise.all([
      fsGetDoc<Record<string, any>>('memberships', uid, params.idToken),
      fsGetDoc<Record<string, any>>('users', uid, params.idToken).catch(() => null),
    ]);

    const defaultPlan = await resolveCanonicalPlan(params.planId || 'plan-monthly', params.idToken);
    const resolvedMemberName =
      sanitizeShortText(params.memberName, 80) ||
      sanitizeShortText(userDoc?.data?.displayName, 80) ||
      'Gym Member';

    let record: EngineMembershipRecord = existingDoc
      ? mapFirestoreMembership(
          existingDoc,
          tz,
          new Map([[uid, { displayName: resolvedMemberName, email: userDoc?.data?.email }]])
        )
      : {
          uid,
          memberName: resolvedMemberName,
          planId: defaultPlan?.planId || 'plan-monthly',
          planName: sanitizeShortText(params.planName, 120) || defaultPlan?.tierName || 'Membership Plan',
          durationLabel: sanitizeShortText(params.durationLabel, 64) || defaultPlan?.durationLabel || '30 Days',
          priceDisplay: sanitizeShortText(params.priceDisplay, 64) || defaultPlan?.priceDisplay || '₹2,000',
          status: 'inactive',
          timezone: tz,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          updatedAtMs: nowMs,
        };

    evaluateSingleMembershipPure(record, config, nowMs);
    const prevStatus = record.status;
    const prevExpiryIso = record.expiryDateIso;

    let histEvent: MembershipHistoryRecord['event'] = 'manual_correction';
    let histReason = reasonText || `Updated by ${params.staffName}`;
    let notifType: MembershipNotificationRecord['type'] = 'membership_corrected';
    let notifTitle = 'Membership Updated';
    let notifDetail = '';
    let notifPriority: MembershipNotificationRecord['priority'] = 'important';
    const fieldsToDelete: string[] = [];

    if (params.action === 'suspend') {
      if (record.status === 'cancelled') {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'INVALID_TRANSITION',
            error: 'Cancelled memberships cannot be suspended. Reinstate or activate the membership first.',
          },
        };
      }
      record.status = 'suspended';
      record.suspendedAtIso = nowIso;
      record.suspensionReason = reasonText;
      record.correctedBy = params.staffUid;
      record.manualCorrectionReason = reasonText;
      record.updatedAtIso = nowIso;
      record.updatedAtMs = nowMs;

      histEvent = 'suspended';
      histReason = reasonText;
      notifType = 'membership_suspended';
      notifTitle = 'Membership Suspended';
      notifDetail = `Your ${record.planName} has been temporarily suspended by ${params.staffName}. Reason: ${reasonText}. Check-in and class access are paused.`;
      notifPriority = 'urgent';
    } else if (params.action === 'cancel') {
      record.status = 'cancelled';
      record.cancelledAtIso = nowIso;
      record.suspensionReason = reasonText;
      record.correctedBy = params.staffUid;
      record.manualCorrectionReason = reasonText;
      record.updatedAtIso = nowIso;
      record.updatedAtMs = nowMs;

      histEvent = 'cancelled';
      histReason = reasonText;
      notifType = 'membership_cancelled';
      notifTitle = 'Membership Cancelled';
      notifDetail = `Your ${record.planName} has been cancelled (${reasonText}). You can still view billing history or purchase a new pass anytime.`;
      notifPriority = 'urgent';
    } else if (params.action === 'reinstate' || params.action === 'activate') {
      if (params.planId) {
        const cat = await resolveCanonicalPlan(params.planId, params.idToken);
        record.planId = sanitizeShortText(params.planId, 64);
        record.planName = sanitizeShortText(params.planName, 120) || cat?.tierName || record.planName;
        record.durationLabel = sanitizeShortText(params.durationLabel, 64) || cat?.durationLabel || record.durationLabel;
        record.priceDisplay = sanitizeShortText(params.priceDisplay, 64) || cat?.priceDisplay || record.priceDisplay;
      }

      let nextExpiryIso =
        params.expiryDateIso && isValidIsoDate(params.expiryDateIso)
          ? params.expiryDateIso
          : record.expiryDateIso;

      if (!nextExpiryIso || parseIsoDateToEndOfDayMs(nextExpiryIso, tz) <= nowMs) {
        const days =
          typeof params.extendDays === 'number' && params.extendDays > 0
            ? Math.floor(params.extendDays)
            : inferPlanDurationDays(record.planId, record.durationLabel, params.durationDays);
        nextExpiryIso = addDaysToIsoDate(todayIso, days);
      }

      record.startDateIso =
        params.startDateIso && isValidIsoDate(params.startDateIso)
          ? params.startDateIso
          : record.startDateIso || todayIso;
      record.expiryDateIso = nextExpiryIso;
      record.expiryAtMs = parseIsoDateToEndOfDayMs(nextExpiryIso, tz);
      record.expiredAtIso = undefined;
      record.expiredAtMs = undefined;
      record.suspendedAtIso = undefined;
      record.cancelledAtIso = undefined;
      record.suspensionReason = undefined;
      record.manualCorrectionReason = reasonText || 'Reinstated by management';
      record.correctedBy = params.staffUid;
      record.updatedAtIso = nowIso;
      record.updatedAtMs = nowMs;
      fieldsToDelete.push('expiredAtIso', 'expiredAtMs', 'suspendedAtIso', 'cancelledAtIso', 'suspensionReason');

      const daysLeft = daysRemainingUntilExpiry(nextExpiryIso, nowMs, tz);
      record.status = daysLeft <= config.expiringSoonDays ? 'expiring_soon' : 'active';

      histEvent = params.action === 'reinstate' ? 'reinstated' : 'activated';
      histReason = reasonText || `Reinstated by ${params.staffName}`;
      notifType = 'membership_reinstated';
      notifTitle = 'Membership Reinstated';
      notifDetail = `Your ${record.planName} has been reinstated by ${params.staffName} and is valid until ${nextExpiryIso}.`;
    } else if (params.action === 'extend' || params.action === 'manual_correct') {
      if (params.planId) {
        const cat = await resolveCanonicalPlan(params.planId, params.idToken);
        record.planId = sanitizeShortText(params.planId, 64);
        record.planName = sanitizeShortText(params.planName, 120) || cat?.tierName || record.planName;
        record.durationLabel = sanitizeShortText(params.durationLabel, 64) || cat?.durationLabel || record.durationLabel;
        record.priceDisplay = sanitizeShortText(params.priceDisplay, 64) || cat?.priceDisplay || record.priceDisplay;
      }

      let nextExpiryIso: string;
      if (params.expiryDateIso) {
        if (!isValidIsoDate(params.expiryDateIso)) {
          return {
            statusCode: 400,
            body: { success: false, errorCode: 'INVALID_DATE', error: 'Expiry date must be YYYY-MM-DD.' },
          };
        }
        nextExpiryIso = params.expiryDateIso;
      } else {
        const extendDays = Math.floor(Number(params.extendDays || 0));
        if (!Number.isFinite(extendDays) || extendDays <= 0) {
          return {
            statusCode: 400,
            body: {
              success: false,
              errorCode: 'INVALID_EXTENSION',
              error: 'Provide either a valid expiryDateIso or a positive extendDays value.',
            },
          };
        }
        const baseIso =
          record.expiryDateIso &&
          isValidIsoDate(record.expiryDateIso) &&
          parseIsoDateToEndOfDayMs(record.expiryDateIso, tz) > nowMs
            ? record.expiryDateIso
            : todayIso;
        nextExpiryIso = addDaysToIsoDate(baseIso, extendDays);
      }

      if (params.startDateIso && isValidIsoDate(params.startDateIso)) {
        record.startDateIso = params.startDateIso;
      } else if (!record.startDateIso) {
        record.startDateIso = todayIso;
      }

      record.expiryDateIso = nextExpiryIso;
      record.expiryAtMs = parseIsoDateToEndOfDayMs(nextExpiryIso, tz);
      record.manualCorrectionReason = reasonText || `Extended by ${params.staffName}`;
      record.correctedBy = params.staffUid;
      record.updatedAtIso = nowIso;
      record.updatedAtMs = nowMs;

      if (record.expiryAtMs <= nowMs) {
        record.status = 'expired';
        record.expiredAtIso = nowIso;
        record.expiredAtMs = nowMs;
      } else {
        record.expiredAtIso = undefined;
        record.expiredAtMs = undefined;
        record.suspendedAtIso = undefined;
        record.cancelledAtIso = undefined;
        record.suspensionReason = undefined;
        fieldsToDelete.push('expiredAtIso', 'expiredAtMs', 'suspendedAtIso', 'cancelledAtIso', 'suspensionReason');
        const daysLeft = daysRemainingUntilExpiry(nextExpiryIso, nowMs, tz);
        record.status = daysLeft <= config.expiringSoonDays ? 'expiring_soon' : 'active';
      }

      histEvent = params.action === 'extend' ? 'renewed' : 'manual_correction';
      histReason = reasonText || `Validity updated to ${nextExpiryIso}`;
      notifType = 'membership_corrected';
      notifTitle = 'Membership Validity Updated';
      notifDetail = `Your ${record.planName} validity has been updated by ${params.staffName} (${prevExpiryIso || 'unset'} → ${nextExpiryIso}).`;
    }

    const memFirestoreFields = stripUndefinedFields({
      uid: record.uid,
      planId: record.planId,
      planName: record.planName,
      durationLabel: record.durationLabel,
      priceDisplay: record.priceDisplay,
      status: record.status,
      startDateIso: record.startDateIso,
      expiryDateIso: record.expiryDateIso,
      expiryAtMs: record.expiryAtMs,
      expiredAtIso: record.expiredAtIso,
      expiredAtMs: record.expiredAtMs,
      suspendedAtIso: record.suspendedAtIso,
      cancelledAtIso: record.cancelledAtIso,
      suspensionReason: record.suspensionReason,
      manualCorrectionReason: record.manualCorrectionReason,
      correctedBy: params.staffUid,
      timezone: record.timezone || tz,
      branchId: params.branchId ? sanitizeShortText(params.branchId, 128) : record.branchId,
      updatedAt: SERVER_TIMESTAMP,
    });

    const histId = createId('mhist');
    const dedupeKey = `adj_${record.uid}_${histId}`;
    const notifId = `mnotif_${shortHash(dedupeKey)}`;

    const writes: FirestoreCommitWrite[] = [
      existingDoc
        ? buildUpdateWrite(
            'memberships',
            uid,
            memFirestoreFields,
            existingDoc.updateTime ? { updateTime: existingDoc.updateTime } : undefined,
            fieldsToDelete
          )
        : buildSetWrite(
            'memberships',
            uid,
            {
              ...memFirestoreFields,
              autoPayConsent: false,
              createdAt: SERVER_TIMESTAMP,
            },
            { exists: false }
          ),
      buildSetWrite(
        'membershipHistory',
        histId,
        stripUndefinedFields({
          historyId: histId,
          uid: record.uid,
          memberName: record.memberName,
          event: histEvent,
          planId: record.planId,
          planName: record.planName,
          previousStatus: prevStatus,
          nextStatus: record.status,
          previousExpiryIso: prevExpiryIso,
          nextExpiryIso: record.expiryDateIso,
          performedByUid: params.staffUid,
          performedByName: sanitizeShortText(params.staffName, 80) || normalizedRole,
          performedByRole: normalizedRole,
          reason: histReason,
          timestampMs: nowMs,
          timestampIso: nowIso,
          createdAt: SERVER_TIMESTAMP,
        }),
        { exists: false }
      ),
      buildSetWrite(
        'membershipNotifications',
        notifId,
        {
          notificationId: notifId,
          dedupeKey,
          uid: record.uid,
          audience: 'member',
          type: notifType,
          title: notifTitle,
          detail: notifDetail,
          priority: notifPriority,
          createdAtMs: nowMs,
          createdAtIso: nowIso,
          createdAt: SERVER_TIMESTAMP,
        },
        { exists: false }
      ),
    ];

    await fsCommit(writes, params.idToken);

    return {
      statusCode: 200,
      body: {
        success: true,
        persistedInFirestore: true,
        membership: record,
      },
    };
  }

  public async validateAccessOrCheckIn(params: {
    uid: string;
    method?: string;
    nowMs?: number;
    idToken?: string;
  }): Promise<{
    allowed: boolean;
    status: MembershipLifecycleStatus;
    errorCode?: string;
    reason?: string;
    membership: EngineMembershipRecord | null;
    daysRemaining: number | null;
  }> {
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    const config = await fetchLifecycleConfig(params.idToken);

    if (!params.idToken || !isValidFirestoreDocId(params.uid)) {
      return {
        allowed: false,
        status: 'inactive',
        errorCode: 'NO_MEMBERSHIP',
        reason: 'No active membership pass found for this member.',
        membership: null,
        daysRemaining: null,
      };
    }

    const [memDoc, userDoc] = await Promise.all([
      fsGetDoc<Record<string, any>>('memberships', params.uid, params.idToken).catch(() => null),
      fsGetDoc<Record<string, any>>('users', params.uid, params.idToken).catch(() => null),
    ]);

    if (!memDoc) {
      return {
        allowed: false,
        status: 'inactive',
        errorCode: 'NO_MEMBERSHIP',
        reason: 'No active membership pass found for this member.',
        membership: null,
        daysRemaining: null,
      };
    }

    const userMap = new Map<string, { displayName?: string; email?: string }>();
    if (userDoc?.data) {
      userMap.set(params.uid, {
        displayName: userDoc.data.displayName,
        email: userDoc.data.email,
      });
    }

    const record = mapFirestoreMembership(memDoc, config.timezone, userMap);
    evaluateSingleMembershipPure(record, config, nowMs);

    const tz = record.timezone || config.timezone;
    const daysRemaining =
      record.expiryDateIso && isValidIsoDate(record.expiryDateIso)
        ? daysRemainingUntilExpiry(record.expiryDateIso, nowMs, tz)
        : null;

    if (record.status === 'active' || record.status === 'expiring_soon') {
      return {
        allowed: true,
        status: record.status,
        membership: record,
        daysRemaining,
      };
    }

    const reasonMap: Record<MembershipLifecycleStatus, { code: string; msg: string }> = {
      expired: {
        code: 'MEMBERSHIP_EXPIRED',
        msg: `Membership expired${record.expiryDateIso ? ` on ${record.expiryDateIso}` : ''}. Please renew before checking in or booking services.`,
      },
      suspended: {
        code: 'MEMBERSHIP_SUSPENDED',
        msg: `Membership is suspended${record.suspensionReason ? `: ${record.suspensionReason}` : ''}. Contact management to reinstate.`,
      },
      cancelled: {
        code: 'MEMBERSHIP_CANCELLED',
        msg: 'Membership has been cancelled. Purchase a new plan to restore gym access.',
      },
      pending_verification: {
        code: 'MEMBERSHIP_PENDING',
        msg: 'Membership payment is awaiting verification. Access activates immediately once verified.',
      },
      inactive: {
        code: 'MEMBERSHIP_INACTIVE',
        msg: 'No active membership pass. Select a membership plan to unlock check-in access.',
      },
      active: { code: 'OK', msg: '' },
      expiring_soon: { code: 'OK', msg: '' },
    };

    const mapped = reasonMap[record.status] || reasonMap.inactive;
    return {
      allowed: false,
      status: record.status,
      errorCode: mapped.code,
      reason: mapped.msg,
      membership: record,
      daysRemaining,
    };
  }

  public async isMembershipActiveForUid(uid: string, idToken?: string): Promise<boolean | null> {
    if (!idToken || !isValidFirestoreDocId(uid)) return null;
    const res = await this.validateAccessOrCheckIn({ uid, idToken });
    if (!res.membership) return null;
    return res.allowed;
  }

  public async getMembership(uid: string, idToken?: string): Promise<EngineMembershipRecord | null> {
    if (!idToken || !isValidFirestoreDocId(uid)) return null;
    const res = await this.validateAccessOrCheckIn({ uid, idToken });
    return res.membership;
  }

  public async updateConfig(params: {
    timezone?: string;
    expiringSoonDays?: number;
    reminderIntervalsDays?: number[];
    sweepIntervalSeconds?: number;
    updatedBy?: string;
    idToken?: string;
    isStaff?: boolean;
  }): Promise<MembershipLifecycleConfig & { persistedInFirestore?: boolean }> {
    const current = await fetchLifecycleConfig(params.idToken);
    const nextTimezone =
      params.timezone && isValidTimezone(params.timezone) ? params.timezone : current.timezone;
    const nextExpiringSoonDays =
      typeof params.expiringSoonDays === 'number' && Number.isFinite(params.expiringSoonDays)
        ? Math.min(30, Math.max(1, Math.floor(params.expiringSoonDays)))
        : current.expiringSoonDays;
    const nextIntervals = Array.isArray(params.reminderIntervalsDays)
      ? Array.from(
          new Set(
            params.reminderIntervalsDays
              .map((n) => Math.floor(Number(n)))
              .filter((n) => Number.isFinite(n) && n >= 0 && n <= 60)
          )
        )
          .sort((a, b) => b - a)
          .slice(0, 10)
      : current.reminderIntervalsDays;

    const nowIso = new Date().toISOString();
    const updatedBy = sanitizeShortText(params.updatedBy, 128) || 'system';
    const nextConfig: MembershipLifecycleConfig = {
      timezone: nextTimezone,
      expiringSoonDays: nextExpiringSoonDays,
      reminderIntervalsDays: nextIntervals,
      sweepIntervalSeconds: 60,
      updatedAtIso: nowIso,
      updatedBy,
    };

    let persistedInFirestore = false;
    if (params.idToken) {
      await fsCommit(
        [
          buildSetWrite('gymSettings', 'membershipConfig', {
            settingId: 'membershipConfig',
            timezone: nextTimezone,
            expiringSoonDays: nextExpiringSoonDays,
            reminderIntervalsDays: nextIntervals,
            updatedBy,
            updatedAt: SERVER_TIMESTAMP,
          }),
        ],
        params.idToken
      );
      persistedInFirestore = true;
      await this.runExpirySweep({
        idToken: params.idToken,
        actorUid: updatedBy,
        isStaff: params.isStaff,
      }).catch(() => undefined);
    }

    return {
      ...nextConfig,
      persistedInFirestore,
    };
  }

  public async getState(params: {
    uid?: string;
    idToken?: string;
    isStaff?: boolean;
  } = {}): Promise<{
    serverNowMs: number;
    serverNowIso: string;
    config: MembershipLifecycleConfig;
    lastSweepAtMs: number;
    lastSweepAtIso: string;
    counts: Record<MembershipLifecycleStatus, number>;
    memberships: EngineMembershipRecord[];
    memberRecord: EngineMembershipRecord | null;
    history: MembershipHistoryRecord[];
    memberNotifications: MembershipNotificationRecord[];
    staffNotifications: MembershipNotificationRecord[];
  }> {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const config = await fetchLifecycleConfig(params.idToken);

    const counts: Record<MembershipLifecycleStatus, number> = {
      inactive: 0,
      pending_verification: 0,
      active: 0,
      expiring_soon: 0,
      expired: 0,
      suspended: 0,
      cancelled: 0,
    };

    if (!params.idToken) {
      return {
        serverNowMs: nowMs,
        serverNowIso: nowIso,
        config,
        lastSweepAtMs: nowMs,
        lastSweepAtIso: nowIso,
        counts,
        memberships: [],
        memberRecord: null,
        history: [],
        memberNotifications: [],
        staffNotifications: [],
      };
    }

    const uid = params.uid && isValidFirestoreDocId(params.uid) ? params.uid : undefined;
    const userNameMap = new Map<string, { displayName?: string; email?: string }>();

    if (params.isStaff) {
      const userDocs = await fsListCollection<Record<string, any>>('users', params.idToken, {
        pageSize: 300,
        maxPages: 4,
      }).catch(() => []);
      for (const u of userDocs) {
        userNameMap.set(u.id, {
          displayName: u.data?.displayName,
          email: u.data?.email,
        });
      }
    } else if (uid) {
      const u = await fsGetDoc<Record<string, any>>('users', uid, params.idToken).catch(() => null);
      if (u) {
        userNameMap.set(u.id, {
          displayName: u.data?.displayName,
          email: u.data?.email,
        });
      }
    }

    // Run evaluation / expiry transitions first if staff
    if (params.isStaff) {
      await this.runExpirySweep({
        referenceNowMs: nowMs,
        idToken: params.idToken,
        actorUid: uid,
        isStaff: true,
      }).catch(() => undefined);
    }

    let memberships: EngineMembershipRecord[] = [];
    if (params.isStaff) {
      const memDocs = await fsListCollection<Record<string, any>>('memberships', params.idToken, {
        pageSize: 300,
        maxPages: 4,
      }).catch(() => []);
      memberships = memDocs.map((d) => {
        const rec = mapFirestoreMembership(d, config.timezone, userNameMap);
        evaluateSingleMembershipPure(rec, config, nowMs);
        return rec;
      });
    } else if (uid) {
      const one = await fsGetDoc<Record<string, any>>('memberships', uid, params.idToken).catch(() => null);
      if (one) {
        const rec = mapFirestoreMembership(one, config.timezone, userNameMap);
        evaluateSingleMembershipPure(rec, config, nowMs);
        memberships = [rec];
      }
    }

    for (const m of memberships) {
      counts[m.status] = (counts[m.status] || 0) + 1;
    }

    const memberRecord = uid ? memberships.find((m) => m.uid === uid) || null : null;

    // Fetch history & notifications
    let historyDocs: FirestoreDocResult<Record<string, any>>[] = [];
    let notifDocs: FirestoreDocResult<Record<string, any>>[] = [];

    if (params.isStaff) {
      [historyDocs, notifDocs] = await Promise.all([
        fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'membershipHistory' }],
            orderBy: [{ field: { fieldPath: 'timestampMs' }, direction: 'DESCENDING' }],
            limit: 200,
          },
          params.idToken
        ).catch(() => []),
        fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'membershipNotifications' }],
            orderBy: [{ field: { fieldPath: 'createdAtMs' }, direction: 'DESCENDING' }],
            limit: 200,
          },
          params.idToken
        ).catch(() => []),
      ]);
    } else if (uid) {
      [historyDocs, notifDocs] = await Promise.all([
        fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'membershipHistory' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: uid },
              },
            },
            limit: 100,
          },
          params.idToken
        ).catch(() => []),
        fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'membershipNotifications' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: uid },
              },
            },
            limit: 80,
          },
          params.idToken
        ).catch(() => []),
      ]);
    }

    const history = historyDocs
      .map(mapFirestoreHistory)
      .filter((h) => (uid && !params.isStaff ? h.uid === uid : true))
      .sort((a, b) => b.timestampMs - a.timestampMs)
      .slice(0, 200);

    const allNotifs = notifDocs
      .map(mapFirestoreNotification)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const memberNotifications = uid
      ? allNotifs.filter((n) => n.audience === 'member' && n.uid === uid).slice(0, 50)
      : [];
    const staffNotifications = params.isStaff
      ? allNotifs.filter((n) => n.audience === 'staff').slice(0, 60)
      : [];

    return {
      serverNowMs: nowMs,
      serverNowIso: nowIso,
      config,
      lastSweepAtMs: nowMs,
      lastSweepAtIso: nowIso,
      counts,
      memberships,
      memberRecord,
      history,
      memberNotifications,
      staffNotifications,
    };
  }

  public async getAttendanceAuditLogs(idToken?: string): Promise<EngineAttendanceAuditRecord[]> {
    if (!idToken) return [];
    const docs = await fsRunQuery<Record<string, any>>(
      {
        from: [{ collectionId: 'attendanceAuditLogs' }],
        orderBy: [{ field: { fieldPath: 'createdAtIso' }, direction: 'DESCENDING' }],
        limit: 250,
      },
      idToken
    ).catch(async () =>
      fsListCollection<Record<string, any>>('attendanceAuditLogs', idToken, {
        pageSize: 250,
        maxPages: 1,
      }).catch(() => [])
    );
    return docs
      .map(mapFirestoreAuditLog)
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      .slice(0, 250);
  }

  public async getAttendanceOverviewState(params: {
    uid?: string;
    isStaff: boolean;
    idToken?: string;
  }): Promise<{
    serverNowMs: number;
    serverNowIso: string;
    timezone: string;
    activeSession: EngineAttendanceRecord | null;
    expectedPlan: EngineExpectedAttendancePlan | null;
    recentRecords: EngineAttendanceRecord[];
    expectedPlans: EngineExpectedAttendancePlan[];
    auditLogs: EngineAttendanceAuditRecord[];
    occupancyCount: number;
  }> {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const config = await fetchLifecycleConfig(params.idToken);
    const todayIso = formatIsoDateInTimezone(nowMs, config.timezone);

    if (!params.idToken) {
      return {
        serverNowMs: nowMs,
        serverNowIso: nowIso,
        timezone: config.timezone,
        activeSession: null,
        expectedPlan: null,
        recentRecords: [],
        expectedPlans: [],
        auditLogs: [],
        occupancyCount: 0,
      };
    }

    const uid = params.uid && isValidFirestoreDocId(params.uid) ? params.uid : '';

    let attDocs: FirestoreDocResult<Record<string, any>>[] = [];
    let expDocs: FirestoreDocResult<Record<string, any>>[] = [];
    let auditLogs: EngineAttendanceAuditRecord[] = [];

    if (params.isStaff) {
      [attDocs, expDocs, auditLogs] = await Promise.all([
        fsListCollection<Record<string, any>>('attendanceRecords', params.idToken, {
          pageSize: 300,
          maxPages: 2,
        }).catch(() => []),
        fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'expectedAttendancePlans' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'dateIso' },
                op: 'EQUAL',
                value: { stringValue: todayIso },
              },
            },
            limit: 200,
          },
          params.idToken
        ).catch(() => []),
        this.getAttendanceAuditLogs(params.idToken),
      ]);
    } else if (uid) {
      const todayPlanId = `exp_${uid.slice(0, 24)}_${todayIso.replace(/-/g, '')}`;
      const [memberAttDocs, onePlan] = await Promise.all([
        fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'attendanceRecords' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: uid },
              },
            },
            limit: 120,
          },
          params.idToken
        ).catch(() => []),
        fsGetDoc<Record<string, any>>('expectedAttendancePlans', todayPlanId, params.idToken).catch(
          () => null
        ),
      ]);
      attDocs = memberAttDocs;
      if (onePlan) expDocs = [onePlan];
    }

    const mappedAtt = attDocs
      .map(mapFirestoreAttendanceRecord)
      .sort((a, b) => b.checkInAtMs - a.checkInAtMs);

    const memberRecords = uid ? mappedAtt.filter((r) => r.uid === uid) : [];
    const activeSession = memberRecords.find((r) => r.status === 'checked_in') || null;
    const mappedPlans = expDocs.map(mapFirestoreExpectedPlan);
    const expectedPlan =
      uid
        ? mappedPlans.find(
            (p) => p.uid === uid && p.dateIso === todayIso && p.status !== 'cancelled'
          ) || null
        : null;

    const activeFloorUids = new Set(
      mappedAtt.filter((r) => r.status === 'checked_in').map((r) => r.uid)
    );

    return {
      serverNowMs: nowMs,
      serverNowIso: nowIso,
      timezone: config.timezone,
      activeSession,
      expectedPlan,
      recentRecords: (params.isStaff ? mappedAtt : memberRecords).slice(0, 500),
      expectedPlans: params.isStaff
        ? mappedPlans.filter((p) => p.dateIso === todayIso).slice(0, 200)
        : expectedPlan
        ? [expectedPlan]
        : [],
      auditLogs: params.isStaff ? auditLogs.slice(0, 250) : [],
      occupancyCount: activeFloorUids.size,
    };
  }

  public async upsertExpectedAttendancePlan(params: {
    uid: string;
    memberName: string;
    expectedArrivalTime: string;
    expectedDepartureTime?: string;
    status?: 'expected' | 'cancelled';
    notes?: string;
    nowMs?: number;
    idToken?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const uid = assertValidDocId(params.uid, 'user id');
    const arrival = (params.expectedArrivalTime || '').trim().slice(0, 16);
    const departure = (params.expectedDepartureTime || '').trim().slice(0, 16) || undefined;

    if (params.status !== 'cancelled' && !arrival) {
      return {
        statusCode: 400,
        body: {
          success: false,
          errorCode: 'MISSING_EXPECTED_ARRIVAL',
          error: 'Please choose an expected arrival time.',
        },
      };
    }

    if (!params.idToken) {
      return {
        statusCode: 401,
        body: {
          success: false,
          errorCode: 'AUTH_REQUIRED',
          error: 'Authenticated Firebase session required to save expected visit schedule.',
        },
      };
    }

    return this.withMemberLock(uid, async () => {
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const config = await fetchLifecycleConfig(params.idToken);
      const dateIso = formatIsoDateInTimezone(nowMs, config.timezone);
      const planId = `exp_${uid.slice(0, 24)}_${dateIso.replace(/-/g, '')}`;
      const existingDoc = await fsGetDoc<Record<string, any>>(
        'expectedAttendancePlans',
        planId,
        params.idToken
      ).catch(() => null);

      const safeName = sanitizeShortText(params.memberName, 80) || 'Gym Member';
      const nextStatus: EngineExpectedAttendancePlan['status'] =
        params.status === 'cancelled' ? 'cancelled' : 'expected';
      const safeArrival = arrival || String(existingDoc?.data?.expectedArrivalTime || '06:00');
      const safeNotes = sanitizeShortText(params.notes, 240) || undefined;

      const payload: Record<string, unknown> = stripUndefinedFields({
        planId,
        uid,
        memberName: safeName,
        dateIso,
        expectedArrivalTime: safeArrival,
        expectedDepartureTime: departure,
        status: nextStatus,
        notes: safeNotes,
        updatedAtIso: nowIso,
        updatedAt: SERVER_TIMESTAMP,
      });

      const write = existingDoc
        ? buildUpdateWrite(
            'expectedAttendancePlans',
            planId,
            payload,
            existingDoc.updateTime ? { updateTime: existingDoc.updateTime } : undefined
          )
        : buildSetWrite(
            'expectedAttendancePlans',
            planId,
            {
              ...payload,
              createdAtIso: nowIso,
              createdAt: SERVER_TIMESTAMP,
            },
            { exists: false }
          );

      await fsCommit([write], params.idToken!);

      const resultPlan: EngineExpectedAttendancePlan = {
        planId,
        uid,
        memberName: safeName,
        dateIso,
        expectedArrivalTime: safeArrival,
        expectedDepartureTime: departure,
        status: nextStatus,
        notes: safeNotes,
        createdAtMs: existingDoc ? toTimestampMs(existingDoc.createTime, nowMs) : nowMs,
        createdAtIso: existingDoc?.data?.createdAtIso || existingDoc?.createTime || nowIso,
        updatedAtMs: nowMs,
        updatedAtIso: nowIso,
      };

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          plan: resultPlan,
        },
      };
    });
  }

  public async performMemberAttendanceCheckIn(params: {
    targetUid: string;
    memberName?: string;
    checkInMethod: AttendanceCheckInMethod;
    actorUid: string;
    actorRole: string;
    expectedArrivalTime?: string;
    expectedDepartureTime?: string;
    locationGranted?: boolean;
    locationStatus?: string;
    presenceVerified?: boolean;
    qrTokenVersion?: number;
    notes?: string;
    idempotencyKey?: string;
    branchId?: string;
    nowMs?: number;
    idToken?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const uid = assertValidDocId(params.targetUid, 'member uid');
    const normalizedActorRole = (params.actorRole || '').toLowerCase();
    const allowedStaffRoles = ['owner', 'admin', 'manager', 'receptionist', 'trainer', 'staff'];
    const isStaffCaller = allowedStaffRoles.includes(normalizedActorRole);
    const isMemberSelfAction =
      params.actorUid === uid &&
      (params.checkInMethod === 'reception_qr' || params.checkInMethod === 'online');

    if (!isStaffCaller && !isMemberSelfAction) {
      return {
        statusCode: 403,
        body: {
          success: false,
          allowed: false,
          errorCode: 'UNAUTHORIZED_CHECKIN',
          error:
            'Unauthorized check-in request. Members may only check themselves in via Reception QR or Online Attendance.',
        },
      };
    }

    if (!params.idToken) {
      return {
        statusCode: 401,
        body: {
          success: false,
          allowed: false,
          errorCode: 'AUTH_REQUIRED',
          error: 'Authenticated Firebase session is required for check-in.',
        },
      };
    }

    return this.withMemberLock(uid, async () => {
      const idToken = params.idToken!;
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const nowIso = new Date(nowMs).toISOString();

      // 1. Deterministic idempotency check in Firestore via deterministic recordId
      const deterministicRecordId = params.idempotencyKey
        ? `att_k_${shortHash(`${uid}:${params.idempotencyKey}`)}`
        : createId('att');

      if (params.idempotencyKey) {
        const existingIdemDoc = await fsGetDoc<Record<string, any>>(
          'attendanceRecords',
          deterministicRecordId,
          idToken
        ).catch(() => null);
        if (existingIdemDoc) {
          return {
            statusCode: 200,
            body: {
              success: true,
              allowed: true,
              persistedInFirestore: true,
              idempotentReplay: true,
              record: mapFirestoreAttendanceRecord(existingIdemDoc),
            },
          };
        }
      }

      // 2. Validate membership eligibility against persisted Firestore membership document
      const validation = await this.validateAccessOrCheckIn({
        uid,
        method: params.checkInMethod,
        nowMs,
        idToken,
      });

      if (!validation.allowed) {
        return {
          statusCode: 403,
          body: {
            success: false,
            allowed: false,
            status: validation.status,
            errorCode: validation.errorCode || 'MEMBERSHIP_INACTIVE',
            error: validation.reason || 'Membership is not eligible for floor check-in.',
            membership: validation.membership,
          },
        };
      }

      // 3. Query existing attendance records for member + 12h lock doc in Firestore
      const config = await fetchLifecycleConfig(idToken);
      const todayIso = formatIsoDateInTimezone(nowMs, config.timezone);
      const todayPlanId = `exp_${uid.slice(0, 24)}_${todayIso.replace(/-/g, '')}`;

      const [memberAttDocs, lockDoc, todayPlanDoc] = await Promise.all([
        fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'attendanceRecords' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: uid },
              },
            },
            limit: 40,
          },
          idToken
        ).catch(() => []),
        fsGetDoc<Record<string, any>>('attendanceCheckInLocks', uid, idToken).catch(() => null),
        fsGetDoc<Record<string, any>>('expectedAttendancePlans', todayPlanId, idToken).catch(() => null),
      ]);

      const memberVisits = memberAttDocs
        .map(mapFirestoreAttendanceRecord)
        .sort((a, b) => b.checkInAtMs - a.checkInAtMs);

      const activeVisit = memberVisits.find((r) => r.status === 'checked_in');
      if (activeVisit) {
        return {
          statusCode: 409,
          body: {
            success: false,
            allowed: false,
            errorCode: 'ALREADY_CHECKED_IN',
            error: `Already checked in since ${new Date(activeVisit.checkInAtMs).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}. Record your departure before checking in again.`,
            activeRecord: activeVisit,
          },
        };
      }

      const lockCheckInMs = lockDoc?.data?.lastCheckInAt
        ? toTimestampMs(lockDoc.data.lastCheckInAt, 0)
        : 0;
      const recentVisit = memberVisits.find(
        (r) => nowMs - r.createdAtMs >= 0 && nowMs - r.createdAtMs < DUPLICATE_CHECKIN_WINDOW_MS
      );
      const lastGuardMs = Math.max(lockCheckInMs, recentVisit?.createdAtMs || 0);

      if (lastGuardMs > 0 && nowMs - lastGuardMs < DUPLICATE_CHECKIN_WINDOW_MS) {
        const nextAllowedMs = lastGuardMs + DUPLICATE_CHECKIN_WINDOW_MS;
        const hoursRemaining = Math.max(
          0.1,
          Math.round(((nextAllowedMs - nowMs) / 3600000) * 10) / 10
        );
        return {
          statusCode: 409,
          body: {
            success: false,
            allowed: false,
            errorCode: 'DUPLICATE_CHECKIN_12H',
            error: `Duplicate check-in blocked: Already checked in at ${new Date(
              lastGuardMs
            ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Next check-in allowed in ~${hoursRemaining}h (12-hour guard).`,
            existingRecordId: recentVisit?.recordId || lockDoc?.data?.lastRecordId,
            nextAllowedAtIso: new Date(nextAllowedMs).toISOString(),
          },
        };
      }

      const resolvedName =
        sanitizeShortText(params.memberName, 80) ||
        validation.membership?.memberName ||
        'Gym Member';
      const defaultMethodLabel =
        params.checkInMethod === 'reception_qr'
          ? 'Reception Desk QR Check-In'
          : params.checkInMethod === 'online'
          ? 'Online Self Check-In'
          : params.checkInMethod === 'trainer_session'
          ? 'Trainer Session Check-In'
          : 'Front Desk Check-In';

      const safeNotes = sanitizeShortText(params.notes, 240) || defaultMethodLabel;
      const expArrival =
        sanitizeShortText(params.expectedArrivalTime, 16) ||
        (todayPlanDoc?.data?.expectedArrivalTime
          ? String(todayPlanDoc.data.expectedArrivalTime)
          : undefined);
      const expDeparture =
        sanitizeShortText(params.expectedDepartureTime, 16) ||
        (todayPlanDoc?.data?.expectedDepartureTime
          ? String(todayPlanDoc.data.expectedDepartureTime)
          : undefined);

      // Strictly adheres to firestore.rules isValidAttendanceRecord hasOnly
      const recordFirestorePayload = stripUndefinedFields({
        recordId: deterministicRecordId,
        uid,
        memberName: resolvedName,
        checkInMethod: params.checkInMethod,
        recordedBy: params.actorUid,
        status: 'checked_in',
        checkInAtMs: nowMs,
        checkInAtIso: nowIso,
        expectedArrivalTime: expArrival,
        expectedDepartureTime: expDeparture,
        locationGranted:
          typeof params.locationGranted === 'boolean' ? params.locationGranted : undefined,
        locationStatus: params.locationStatus
          ? sanitizeShortText(params.locationStatus, 160)
          : undefined,
        presenceVerified:
          typeof params.presenceVerified === 'boolean' ? params.presenceVerified : undefined,
        qrTokenVersion:
          typeof params.qrTokenVersion === 'number' && Number.isFinite(params.qrTokenVersion)
            ? params.qrTokenVersion
            : undefined,
        notes: safeNotes,
        branchId: params.branchId ? sanitizeShortText(params.branchId, 128) : undefined,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
        updatedAt: SERVER_TIMESTAMP,
      });

      const lockPayload = {
        uid,
        lastRecordId: deterministicRecordId,
        recordedBy: params.actorUid,
        lastCheckInAt: SERVER_TIMESTAMP,
        updatedAt: SERVER_TIMESTAMP,
      };

      const writes: FirestoreCommitWrite[] = [
        buildSetWrite('attendanceRecords', deterministicRecordId, recordFirestorePayload, {
          exists: false,
        }),
        lockDoc
          ? buildUpdateWrite(
              'attendanceCheckInLocks',
              uid,
              lockPayload,
              lockDoc.updateTime ? { updateTime: lockDoc.updateTime } : { exists: true }
            )
          : buildSetWrite('attendanceCheckInLocks', uid, lockPayload, { exists: false }),
      ];

      if (todayPlanDoc && todayPlanDoc.data?.status === 'expected') {
        writes.push(
          buildUpdateWrite(
            'expectedAttendancePlans',
            todayPlanDoc.id,
            {
              status: 'arrived',
              updatedAtIso: nowIso,
              updatedAt: SERVER_TIMESTAMP,
            },
            todayPlanDoc.updateTime ? { updateTime: todayPlanDoc.updateTime } : undefined
          )
        );
      }

      try {
        await fsCommit(writes, idToken);
      } catch (err) {
        if (err instanceof FirestoreRestError) {
          if (
            err.firestoreStatus === 'ALREADY_EXISTS' ||
            err.firestoreStatus === 'ABORTED' ||
            err.firestoreStatus === 'FAILED_PRECONDITION' ||
            err.httpStatus === 409
          ) {
            return {
              statusCode: 409,
              body: {
                success: false,
                allowed: false,
                errorCode: 'DUPLICATE_CHECKIN_12H',
                error:
                  'Simultaneous or duplicate check-in blocked atomically by Firestore attendance lock.',
              },
            };
          }
          if (err.firestoreStatus === 'PERMISSION_DENIED') {
            return {
              statusCode: 409,
              body: {
                success: false,
                allowed: false,
                errorCode: 'DUPLICATE_CHECKIN_12H',
                error:
                  'Check-in rejected by Firestore 12-hour duplicate guard or membership status rule.',
              },
            };
          }
        }
        throw err;
      }

      const record: EngineAttendanceRecord = {
        recordId: deterministicRecordId,
        uid,
        memberName: resolvedName,
        checkInMethod: params.checkInMethod,
        recordedBy: params.actorUid,
        recordedByRole: params.actorRole,
        status: 'checked_in',
        checkInAtMs: nowMs,
        checkInAtIso: nowIso,
        expectedArrivalTime: expArrival,
        expectedDepartureTime: expDeparture,
        locationGranted:
          typeof params.locationGranted === 'boolean' ? params.locationGranted : undefined,
        locationStatus: params.locationStatus
          ? sanitizeShortText(params.locationStatus, 160)
          : undefined,
        presenceVerified:
          typeof params.presenceVerified === 'boolean' ? params.presenceVerified : undefined,
        qrTokenVersion:
          typeof params.qrTokenVersion === 'number' && Number.isFinite(params.qrTokenVersion)
            ? params.qrTokenVersion
            : undefined,
        notes: safeNotes,
        branchId: params.branchId ? sanitizeShortText(params.branchId, 128) : undefined,
        createdAtMs: nowMs,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      return {
        statusCode: 200,
        body: {
          success: true,
          allowed: true,
          persistedInFirestore: true,
          status: validation.status,
          record,
          membership: validation.membership,
          daysRemaining: validation.daysRemaining,
        },
      };
    });
  }

  public async performMemberDeparture(params: {
    targetUid: string;
    recordId?: string;
    departureMethod: AttendanceDepartureMethod;
    actorUid: string;
    actorRole: string;
    notes?: string;
    idempotencyKey?: string;
    confirmImmediateDeparture?: boolean;
    nowMs?: number;
    idToken?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const uid = assertValidDocId(params.targetUid, 'member uid');
    const normalizedActorRole = (params.actorRole || '').toLowerCase();
    const allowedStaffRoles = ['owner', 'admin', 'manager', 'receptionist', 'trainer', 'staff'];
    const isStaffCaller = allowedStaffRoles.includes(normalizedActorRole);
    const isMemberSelf =
      params.actorUid === uid &&
      (params.departureMethod === 'member_dashboard' || params.departureMethod === 'reception_qr');

    if (!isStaffCaller && !isMemberSelf) {
      return {
        statusCode: 403,
        body: {
          success: false,
          errorCode: 'UNAUTHORIZED_DEPARTURE',
          error: 'Unauthorized departure request.',
        },
      };
    }

    if (!params.idToken) {
      return {
        statusCode: 401,
        body: {
          success: false,
          errorCode: 'AUTH_REQUIRED',
          error: 'Authenticated Firebase session is required to record departure.',
        },
      };
    }

    return this.withMemberLock(uid, async () => {
      const idToken = params.idToken!;
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const nowIso = new Date(nowMs).toISOString();

      let targetDoc: FirestoreDocResult<Record<string, any>> | null = null;
      if (params.recordId && isValidFirestoreDocId(params.recordId)) {
        targetDoc = await fsGetDoc<Record<string, any>>(
          'attendanceRecords',
          params.recordId,
          idToken
        ).catch(() => null);
      } else {
        const openDocs = await fsRunQuery<Record<string, any>>(
          {
            from: [{ collectionId: 'attendanceRecords' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'uid' },
                op: 'EQUAL',
                value: { stringValue: uid },
              },
            },
            limit: 30,
          },
          idToken
        ).catch(() => []);
        targetDoc = openDocs.find((d) => d.data?.status === 'checked_in') || null;
      }

      if (!targetDoc) {
        return {
          statusCode: 404,
          body: {
            success: false,
            errorCode: 'NO_ACTIVE_CHECKIN',
            error: 'No active check-in session found to mark departure.',
          },
        };
      }

      const targetRecord = mapFirestoreAttendanceRecord(targetDoc);
      if (targetRecord.uid !== uid) {
        return {
          statusCode: 403,
          body: {
            success: false,
            errorCode: 'UNAUTHORIZED_DEPARTURE',
            error: 'Attendance record belongs to a different member.',
          },
        };
      }

      if (targetRecord.status === 'checked_out') {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'ALREADY_DEPARTED',
            error: 'Departure has already been recorded for this visit.',
            record: targetRecord,
          },
        };
      }

      const checkInStartMs = targetRecord.checkInAtMs || targetRecord.createdAtMs;
      const elapsedSinceCheckInMs = nowMs - checkInStartMs;
      if (
        !isStaffCaller &&
        !params.confirmImmediateDeparture &&
        elapsedSinceCheckInMs >= 0 &&
        elapsedSinceCheckInMs < 60_000
      ) {
        const secondsAgo = Math.max(1, Math.round(elapsedSinceCheckInMs / 1000));
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'IMMEDIATE_DEPARTURE_CONFIRM_REQUIRED',
            error: `You checked in just ${secondsAgo}s ago. Please confirm if you really want to check out now.`,
            record: targetRecord,
          },
        };
      }
      const durationMinutes = Math.max(
        1,
        Math.round(Math.max(60000, nowMs - checkInStartMs) / 60000)
      );

      // Members' update rule does not allow modifying `notes` on departure; staff rules allow `notes`.
      const updatePayload: Record<string, unknown> = {
        status: 'checked_out',
        departureAtMs: nowMs,
        departureAtIso: nowIso,
        departureMethod: params.departureMethod,
        durationMinutes,
        updatedAtIso: nowIso,
        updatedAt: SERVER_TIMESTAMP,
      };
      if (isStaffCaller && params.notes?.trim()) {
        updatePayload.notes = sanitizeShortText(params.notes, 240);
      }

      await fsCommit(
        [
          buildUpdateWrite(
            'attendanceRecords',
            targetRecord.recordId,
            updatePayload,
            targetDoc.updateTime ? { updateTime: targetDoc.updateTime } : undefined
          ),
        ],
        idToken
      );

      targetRecord.status = 'checked_out';
      targetRecord.departureAtMs = nowMs;
      targetRecord.departureAtIso = nowIso;
      targetRecord.departureMethod = params.departureMethod;
      targetRecord.durationMinutes = durationMinutes;
      targetRecord.updatedAtIso = nowIso;
      if (typeof updatePayload.notes === 'string') {
        targetRecord.notes = updatePayload.notes;
      }

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          record: targetRecord,
        },
      };
    });
  }

  public async correctMemberAttendanceRecord(params: {
    recordId: string;
    actorUid: string;
    actorName?: string;
    actorRole: string;
    checkInMethod?: AttendanceCheckInMethod;
    status?: 'checked_in' | 'checked_out';
    checkInAtIso?: string;
    departureAtIso?: string;
    notes?: string;
    correctionReason?: string;
    idToken?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const normalizedRole = (params.actorRole || '').toLowerCase();
    const isOwner = normalizedRole === 'owner' || normalizedRole === 'admin';
    const managerAllowed =
      normalizedRole === 'manager' && (await isManagerManualCorrectionAllowed(params.idToken));

    if (!isOwner && !managerAllowed) {
      return {
        statusCode: 403,
        body: {
          success: false,
          errorCode: 'UNAUTHORIZED_CORRECTION',
          error:
            'Only Owners or Managers with manual attendance correction permission can correct attendance records.',
        },
      };
    }

    const reasonText = sanitizeShortText(params.correctionReason, 240);
    if (reasonText.length < 3) {
      return {
        statusCode: 400,
        body: {
          success: false,
          errorCode: 'REASON_REQUIRED',
          error:
            'A mandatory correction reason (at least 3 characters) is required for the attendance audit log.',
        },
      };
    }

    if (!params.idToken) {
      return {
        statusCode: 401,
        body: {
          success: false,
          errorCode: 'AUTH_REQUIRED',
          error: 'Authenticated Firebase session is required to correct attendance records.',
        },
      };
    }

    const recordId = assertValidDocId(params.recordId, 'attendance recordId');
    const existingDoc = await fsGetDoc<Record<string, any>>(
      'attendanceRecords',
      recordId,
      params.idToken
    );

    if (!existingDoc) {
      return {
        statusCode: 404,
        body: {
          success: false,
          errorCode: 'RECORD_NOT_FOUND',
          error: 'Attendance record not found in Firestore.',
        },
      };
    }

    const existing = mapFirestoreAttendanceRecord(existingDoc);
    const previousStatus = existing.status;
    const previousMethod = existing.checkInMethod;
    const previousCheckInAtIso = existing.checkInAtIso || existing.createdAtIso;
    const previousDepartureAtIso = existing.departureAtIso;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const patch: Record<string, unknown> = {};
    const deleteFields: string[] = [];

    if (params.checkInMethod) {
      existing.checkInMethod = params.checkInMethod;
      patch.checkInMethod = params.checkInMethod;
    }
    if (params.checkInAtIso) {
      const parsedIn = Date.parse(params.checkInAtIso);
      if (!Number.isFinite(parsedIn)) {
        return {
          statusCode: 400,
          body: {
            success: false,
            errorCode: 'INVALID_CHECKIN_TIME',
            error: 'Check-in datetime is invalid.',
          },
        };
      }
      existing.checkInAtMs = parsedIn;
      existing.checkInAtIso = new Date(parsedIn).toISOString();
      patch.checkInAtMs = parsedIn;
      patch.checkInAtIso = existing.checkInAtIso;
    }

    if (params.status === 'checked_in') {
      existing.status = 'checked_in';
      existing.departureAtMs = undefined;
      existing.departureAtIso = undefined;
      existing.departureMethod = undefined;
      existing.durationMinutes = undefined;
      patch.status = 'checked_in';
      deleteFields.push('departureAtMs', 'departureAtIso', 'departureMethod', 'durationMinutes');
    } else if (params.status === 'checked_out' || params.departureAtIso) {
      const parsedOut = params.departureAtIso ? Date.parse(params.departureAtIso) : nowMs;
      if (!Number.isFinite(parsedOut)) {
        return {
          statusCode: 400,
          body: {
            success: false,
            errorCode: 'INVALID_DEPARTURE_TIME',
            error: 'Departure datetime is invalid.',
          },
        };
      }
      const inMs = existing.checkInAtMs || existing.createdAtMs;
      if (parsedOut < inMs) {
        return {
          statusCode: 400,
          body: {
            success: false,
            errorCode: 'DEPARTURE_BEFORE_CHECKIN',
            error: 'Departure time cannot be earlier than check-in time.',
          },
        };
      }
      existing.status = 'checked_out';
      existing.departureAtMs = parsedOut;
      existing.departureAtIso = new Date(parsedOut).toISOString();
      existing.departureMethod = existing.departureMethod || 'staff_manual';
      existing.durationMinutes = Math.max(
        1,
        Math.round(Math.max(60000, parsedOut - inMs) / 60000)
      );
      patch.status = 'checked_out';
      patch.departureAtMs = parsedOut;
      patch.departureAtIso = existing.departureAtIso;
      patch.departureMethod = existing.departureMethod;
      patch.durationMinutes = existing.durationMinutes;
    }

    if (typeof params.notes === 'string') {
      existing.notes = sanitizeShortText(params.notes, 240);
      patch.notes = existing.notes;
    }
    existing.correctedBy = params.actorUid;
    existing.correctionReason = reasonText;
    existing.updatedAtIso = nowIso;

    patch.correctedBy = params.actorUid;
    patch.correctionReason = reasonText;
    patch.updatedAtIso = nowIso;
    patch.updatedAt = SERVER_TIMESTAMP;

    const auditId = createId('attaud');
    const auditLog: EngineAttendanceAuditRecord = {
      auditId,
      recordId: existing.recordId,
      uid: existing.uid,
      memberName: existing.memberName,
      action: 'attendance_corrected',
      previousStatus,
      nextStatus: existing.status,
      previousMethod,
      nextMethod: existing.checkInMethod,
      previousCheckInAtIso,
      nextCheckInAtIso: existing.checkInAtIso,
      previousDepartureAtIso,
      nextDepartureAtIso: existing.departureAtIso,
      performedByUid: params.actorUid,
      performedByName: sanitizeShortText(params.actorName, 80) || params.actorUid,
      performedByRole: normalizedRole,
      reason: reasonText,
      notes: existing.notes,
      createdAtIso: nowIso,
    };

    await fsCommit(
      [
        buildUpdateWrite(
          'attendanceRecords',
          recordId,
          patch,
          existingDoc.updateTime ? { updateTime: existingDoc.updateTime } : undefined,
          deleteFields
        ),
        buildSetWrite(
          'attendanceAuditLogs',
          auditId,
          stripUndefinedFields({
            ...auditLog,
            createdAt: SERVER_TIMESTAMP,
          }),
          { exists: false }
        ),
      ],
      params.idToken
    );

    return {
      statusCode: 200,
      body: {
        success: true,
        persistedInFirestore: true,
        record: existing,
        auditLog,
      },
    };
  }

  public async toggleStaffDutyShift(params: {
    staffUid: string;
    staffName: string;
    staffRole: 'owner' | 'manager' | 'receptionist' | 'trainer';
    shiftType: string;
    notes?: string;
    verifiedMethod?: 'staff_qr_scan' | 'manual_terminal';
    terminalLocation?: string;
    idempotencyKey?: string;
    branchId?: string;
    nowMs?: number;
    idToken?: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const staffId = assertValidDocId(params.staffUid, 'staff uid');

    if (!params.idToken) {
      return {
        statusCode: 401,
        body: {
          success: false,
          errorCode: 'AUTH_REQUIRED',
          error: 'Authenticated Firebase session is required to record staff duty shift.',
        },
      };
    }

    return this.withStaffLock(staffId, async () => {
      const idToken = params.idToken!;
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const config = await fetchLifecycleConfig(idToken);
      const todayIso = formatIsoDateInTimezone(nowMs, config.timezone);

      const deterministicId = params.idempotencyKey
        ? `sduty_k_${shortHash(`${staffId}:${params.idempotencyKey}`)}`
        : createId('sduty');

      if (params.idempotencyKey) {
        const existingIdem = await fsGetDoc<Record<string, any>>(
          'staffDutyAttendance',
          deterministicId,
          idToken
        ).catch(() => null);
        if (existingIdem) {
          const mapped = mapFirestoreStaffDuty(existingIdem);
          return {
            statusCode: 200,
            body: {
              success: true,
              persistedInFirestore: true,
              idempotentReplay: true,
              action: mapped.status === 'completed' ? 'out' : 'in',
              record: mapped,
            },
          };
        }
      }

      const staffDocs = await fsRunQuery<Record<string, any>>(
        {
          from: [{ collectionId: 'staffDutyAttendance' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'staffId' },
              op: 'EQUAL',
              value: { stringValue: staffId },
            },
          },
          limit: 30,
        },
        idToken
      ).catch(() => []);

      const activeDoc = staffDocs.find((d) => {
        if (d.data?.status !== 'on_duty') return false;
        const cMs = toTimestampMs(d.data?.clockInIso, 0);
        return cMs > 0 && formatIsoDateInTimezone(cMs, config.timezone) === todayIso;
      });

      let action: 'in' | 'out';
      let record: EngineStaffDutyRecord;

      if (activeDoc) {
        action = 'out';
        const existingShift = mapFirestoreStaffDuty(activeDoc);
        const mergedNotes = params.notes?.trim()
          ? sanitizeShortText(
              existingShift.notes
                ? `${existingShift.notes} · ${params.notes.trim()}`
                : params.notes.trim(),
              240
            )
          : undefined;

        await fsCommit(
          [
            buildUpdateWrite(
              'staffDutyAttendance',
              existingShift.recordId,
              stripUndefinedFields({
                status: 'completed',
                clockOutIso: nowIso,
                notes: mergedNotes,
                updatedAt: SERVER_TIMESTAMP,
              }),
              activeDoc.updateTime ? { updateTime: activeDoc.updateTime } : undefined
            ),
          ],
          idToken
        );

        record = {
          ...existingShift,
          status: 'completed',
          clockOutIso: nowIso,
          notes: mergedNotes ?? existingShift.notes,
          updatedAtMs: nowMs,
        };
      } else {
        action = 'in';
        const safeName = sanitizeShortText(params.staffName, 80) || 'Staff Member';
        const safeShift =
          sanitizeShortText(params.shiftType, 80) || 'Morning Shift (06:00 - 14:00)';
        const safeNotes = params.notes?.trim()
          ? sanitizeShortText(params.notes, 240)
          : undefined;
        const safeBranch = params.branchId ? sanitizeShortText(params.branchId, 128) : undefined;

        const resolvedMethod: 'staff_qr_scan' | 'manual_terminal' =
          params.verifiedMethod === 'staff_qr_scan' ? 'staff_qr_scan' : 'manual_terminal';
        const resolvedLocation =
          sanitizeShortText(
            params.terminalLocation ||
              (resolvedMethod === 'staff_qr_scan'
                ? 'Common Entrance QR'
                : 'SP Ring Road Staff Portal'),
            120
          ) || 'Common Entrance QR';

        // Strictly adheres to firestore.rules isValidStaffDutyAttendance hasOnly
        const createPayload = stripUndefinedFields({
          recordId: deterministicId,
          staffId,
          staffName: safeName,
          role: params.staffRole,
          clockInIso: nowIso,
          shiftType: safeShift,
          status: 'on_duty',
          notes: safeNotes,
          verifiedMethod: resolvedMethod,
          terminalLocation: resolvedLocation,
          branchId: safeBranch,
          createdAt: SERVER_TIMESTAMP,
          updatedAt: SERVER_TIMESTAMP,
        });

        await fsCommit(
          [buildSetWrite('staffDutyAttendance', deterministicId, createPayload, { exists: false })],
          idToken
        );

        record = {
          recordId: deterministicId,
          staffId,
          staffName: safeName,
          role: params.staffRole,
          clockInIso: nowIso,
          clockInMs: nowMs,
          shiftType: safeShift,
          status: 'on_duty',
          notes: safeNotes,
          verifiedMethod: resolvedMethod,
          terminalLocation: resolvedLocation,
          branchId: safeBranch,
          updatedAtMs: nowMs,
        };
      }

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          action,
          record,
        },
      };
    });
  }
}

export const membershipLifecycleEngine = new MembershipLifecycleEngine();
