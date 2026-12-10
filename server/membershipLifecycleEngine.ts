/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import fs from 'fs';

export type MembershipLifecycleStatus =
  | 'inactive'
  | 'pending_verification'
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'suspended'
  | 'cancelled';

export interface PlanCatalogEntry {
  planId: string;
  tierName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  durationDays: number;
}

export const MEMBERSHIP_PLAN_CATALOG: Record<string, PlanCatalogEntry> = {
  'plan-monthly': {
    planId: 'plan-monthly',
    tierName: 'Monthly Membership',
    durationLabel: '1 Month Term',
    priceDisplay: '₹2,000',
    amountInr: 2000,
    durationDays: 30,
  },
  'plan-annual': {
    planId: 'plan-annual',
    tierName: 'Annual Membership',
    durationLabel: '365-Day Access',
    priceDisplay: '₹5,999',
    amountInr: 5999,
    durationDays: 365,
  },
  'plan-female-annual': {
    planId: 'plan-female-annual',
    tierName: 'Female Annual Offer',
    durationLabel: '12 Months',
    priceDisplay: '₹4,999',
    amountInr: 4999,
    durationDays: 365,
  },
  'plan-couple': {
    planId: 'plan-couple',
    tierName: 'Couple Membership',
    durationLabel: '12 Months · 2 Persons',
    priceDisplay: '₹10,999',
    amountInr: 10999,
    durationDays: 365,
  },
  'plan-group': {
    planId: 'plan-group',
    tierName: 'Group Membership',
    durationLabel: '12 Months · 4 Persons',
    priceDisplay: '₹19,999',
    amountInr: 19999,
    durationDays: 365,
  },
};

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
  correctedBy?: string;
  correctionReason?: string;
  notes?: string;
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
  action: 'attendance_corrected';
  previousStatus?: 'checked_in' | 'checked_out';
  nextStatus: 'checked_in' | 'checked_out';
  previousMethod?: AttendanceCheckInMethod;
  nextMethod: AttendanceCheckInMethod;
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
  updatedAtMs: number;
}

interface PersistedLifecycleSnapshot {
  config: MembershipLifecycleConfig;
  memberships: EngineMembershipRecord[];
  history: MembershipHistoryRecord[];
  notifications: MembershipNotificationRecord[];
  attendanceRecords?: EngineAttendanceRecord[];
  attendanceAuditLogs?: EngineAttendanceAuditRecord[];
  expectedAttendancePlans?: EngineExpectedAttendancePlan[];
  staffDutyRecords?: EngineStaffDutyRecord[];
  managerManualAttendanceCorrection?: boolean;
  idempotencyEntries?: Array<[string, { statusCode: number; body: Record<string, any>; createdAtMs: number }]>;
  lastSweepAtMs?: number;
  lastSweepAtIso?: string;
}

const SNAPSHOT_FILE = '/tmp/gymrev-membership-lifecycle-state.json';

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function formatIsoDateInTimezone(ms: number, timezone: string): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'Asia/Kolkata';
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

export function getTimezoneOffsetMs(utcRefMs: number, timezone: string): number {
  const safeTz = isValidTimezone(timezone) ? timezone : 'Asia/Kolkata';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcRefMs));

  const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0');
  const wallAsUtcMs = Date.UTC(
    getNum('year'),
    getNum('month') - 1,
    getNum('day'),
    getNum('hour'),
    getNum('minute'),
    getNum('second')
  );
  // Align to whole seconds
  const roundedRefMs = Math.floor(utcRefMs / 1000) * 1000;
  return wallAsUtcMs - roundedRefMs;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function parseIsoDateToEndOfDayMs(dateIso: string, timezone: string): number {
  if (!isValidIsoDate(dateIso)) return 0;
  const [y, m, d] = dateIso.split('-').map(Number);
  const utcNoon = Date.UTC(y, m - 1, d, 12, 0, 0, 0);
  const offsetMs = getTimezoneOffsetMs(utcNoon, timezone);
  const wallEndOfDayMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999);
  return wallEndOfDayMs - offsetMs;
}

export function addDaysToIsoDate(dateIso: string, days: number): string {
  const safeBase = isValidIsoDate(dateIso) ? dateIso : formatIsoDateInTimezone(Date.now(), 'Asia/Kolkata');
  const [y, m, d] = safeBase.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  const ny = next.getUTCFullYear();
  const nm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(next.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function daysRemainingUntilExpiry(
  expiryDateIso: string,
  nowMs: number,
  timezone: string
): number {
  if (!isValidIsoDate(expiryDateIso)) return -1;
  const todayIso = formatIsoDateInTimezone(nowMs, timezone);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [ey, em, ed] = expiryDateIso.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const expiryUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((expiryUtc - todayUtc) / 86400000);
}

export function inferPlanDurationDays(
  planId: string,
  durationLabel?: string,
  explicitDurationDays?: number
): number {
  if (typeof explicitDurationDays === 'number' && Number.isFinite(explicitDurationDays) && explicitDurationDays > 0) {
    return Math.min(3650, Math.floor(explicitDurationDays));
  }
  if (MEMBERSHIP_PLAN_CATALOG[planId]) {
    return MEMBERSHIP_PLAN_CATALOG[planId].durationDays;
  }
  const lower = (durationLabel || '').toLowerCase();
  if (lower.includes('quarter')) {
    return 90;
  }
  if (lower.includes('half-year') || lower.includes('half year') || lower.includes('semi-annual')) {
    return 180;
  }
  if (lower.includes('week')) {
    const numMatch = lower.match(/(\d+)/);
    const weeks = numMatch ? Number(numMatch[1]) : 1;
    return Math.max(1, weeks) * 7;
  }
  if (lower.includes('day')) {
    const numMatch = lower.match(/(\d+)/);
    if (numMatch) {
      const n = Number(numMatch[1]);
      if (n > 0) return n;
    }
  }
  if (lower.includes('month')) {
    const numMatch = lower.match(/(\d+)/);
    const months = numMatch ? Number(numMatch[1]) : 1;
    if (months >= 12) return Math.round((months / 12) * 365);
    return Math.max(1, months) * 30;
  }
  if (lower.includes('year') || lower.includes('annual')) {
    const numMatch = lower.match(/(\d+)/);
    const years = numMatch ? Number(numMatch[1]) : 1;
    return Math.max(1, years) * 365;
  }
  return 365;
}

const DUPLICATE_CHECKIN_WINDOW_MS = 12 * 60 * 60 * 1000;

class MembershipLifecycleEngine {
  private memberships = new Map<string, EngineMembershipRecord>();
  private history: MembershipHistoryRecord[] = [];
  private notifications = new Map<string, MembershipNotificationRecord>(); // dedupeKey -> record
  private attendanceRecords: EngineAttendanceRecord[] = [];
  private attendanceAuditLogs: EngineAttendanceAuditRecord[] = [];
  private expectedAttendancePlans: EngineExpectedAttendancePlan[] = [];
  private staffDutyRecords: EngineStaffDutyRecord[] = [];
  private managerManualAttendanceCorrection = true;
  private idempotencyStore = new Map<
    string,
    { statusCode: number; body: Record<string, any>; createdAtMs: number }
  >();
  private memberLocks = new Map<string, Promise<void>>();
  private staffLocks = new Map<string, Promise<void>>();
  private config: MembershipLifecycleConfig = {
    timezone: 'Asia/Kolkata',
    expiringSoonDays: 7,
    reminderIntervalsDays: [7, 3, 0],
    sweepIntervalSeconds: 60,
    updatedAtIso: new Date().toISOString(),
  };
  private lastSweepAtMs = 0;
  private lastSweepAtIso = '';
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  private sweepRunning = false;

  constructor() {
    this.loadSnapshot();
    this.startScheduledSweeper();
  }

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

  private createId(prefix: string): string {
    return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  }

  private loadSnapshot(): void {
    try {
      if (!fs.existsSync(SNAPSHOT_FILE)) return;
      const raw = fs.readFileSync(SNAPSHOT_FILE, 'utf-8');
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<PersistedLifecycleSnapshot>;
      if (data.config) {
        this.config = {
          timezone: isValidTimezone(data.config.timezone) ? data.config.timezone : 'Asia/Kolkata',
          expiringSoonDays:
            typeof data.config.expiringSoonDays === 'number' && data.config.expiringSoonDays >= 1
              ? Math.min(60, Math.floor(data.config.expiringSoonDays))
              : 7,
          reminderIntervalsDays: Array.isArray(data.config.reminderIntervalsDays)
            ? Array.from(
                new Set(
                  data.config.reminderIntervalsDays
                    .map((n) => Math.floor(Number(n)))
                    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 60)
                )
              ).sort((a, b) => b - a)
            : [7, 3, 0],
          sweepIntervalSeconds:
            typeof data.config.sweepIntervalSeconds === 'number' && data.config.sweepIntervalSeconds >= 10
              ? Math.floor(data.config.sweepIntervalSeconds)
              : 60,
          updatedAtIso: data.config.updatedAtIso || new Date().toISOString(),
          updatedBy: data.config.updatedBy,
        };
      }
      if (Array.isArray(data.memberships)) {
        for (const m of data.memberships) {
          if (m && m.uid) {
            this.memberships.set(m.uid, m);
          }
        }
      }
      if (Array.isArray(data.history)) {
        this.history = data.history.slice(0, 1000);
      }
      if (Array.isArray(data.notifications)) {
        for (const n of data.notifications) {
          if (n && n.dedupeKey) {
            this.notifications.set(n.dedupeKey, n);
          }
        }
      }
      if (Array.isArray(data.attendanceRecords)) {
        this.attendanceRecords = data.attendanceRecords.slice(0, 2000).map((r) => ({
          ...r,
          status: r.status === 'checked_in' || r.status === 'checked_out' ? r.status : 'checked_out',
          checkInAtMs: typeof r.checkInAtMs === 'number' ? r.checkInAtMs : r.createdAtMs,
          checkInAtIso: r.checkInAtIso || r.createdAtIso,
        }));
      }
      if (Array.isArray(data.attendanceAuditLogs)) {
        this.attendanceAuditLogs = data.attendanceAuditLogs.slice(0, 1000);
      }
      if (Array.isArray(data.expectedAttendancePlans)) {
        this.expectedAttendancePlans = data.expectedAttendancePlans.slice(0, 1000);
      }
      if (Array.isArray(data.staffDutyRecords)) {
        this.staffDutyRecords = data.staffDutyRecords.slice(0, 1000);
      }
      if (typeof data.managerManualAttendanceCorrection === 'boolean') {
        this.managerManualAttendanceCorrection = data.managerManualAttendanceCorrection;
      }
      if (Array.isArray(data.idempotencyEntries)) {
        const cutoff = Date.now() - 24 * 3600 * 1000;
        for (const [k, v] of data.idempotencyEntries) {
          if (k && v && typeof v.createdAtMs === 'number' && v.createdAtMs > cutoff) {
            this.idempotencyStore.set(k, v);
          }
        }
      }
      if (typeof data.lastSweepAtMs === 'number') {
        this.lastSweepAtMs = data.lastSweepAtMs;
      }
      if (typeof data.lastSweepAtIso === 'string') {
        this.lastSweepAtIso = data.lastSweepAtIso;
      }
    } catch (err) {
      console.warn('[MembershipLifecycleEngine] Snapshot load skipped:', err);
    }
  }

  private saveSnapshot(): void {
    try {
      const now = Date.now();
      const cutoff = now - 24 * 3600 * 1000;
      for (const [k, v] of this.idempotencyStore.entries()) {
        if (v.createdAtMs < cutoff) this.idempotencyStore.delete(k);
      }
      const payload: PersistedLifecycleSnapshot = {
        config: this.config,
        memberships: Array.from(this.memberships.values()),
        history: this.history.slice(0, 1000),
        notifications: Array.from(this.notifications.values()).slice(-1500),
        attendanceRecords: this.attendanceRecords.slice(0, 2000),
        attendanceAuditLogs: this.attendanceAuditLogs.slice(0, 1000),
        expectedAttendancePlans: this.expectedAttendancePlans.slice(0, 1000),
        staffDutyRecords: this.staffDutyRecords.slice(0, 1000),
        managerManualAttendanceCorrection: this.managerManualAttendanceCorrection,
        idempotencyEntries: Array.from(this.idempotencyStore.entries()).slice(-1000),
        lastSweepAtMs: this.lastSweepAtMs,
        lastSweepAtIso: this.lastSweepAtIso,
      };
      fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(payload), 'utf-8');
    } catch {
      // Ignore snapshot write failures in restricted environments
    }
  }

  private startScheduledSweeper(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    const intervalMs = Math.max(10, this.config.sweepIntervalSeconds) * 1000;
    this.sweepTimer = setInterval(() => {
      try {
        this.runExpirySweep(Date.now());
      } catch (err) {
        console.error('[MembershipLifecycleEngine] Scheduled sweep error:', err);
      }
    }, intervalMs);
    if (typeof this.sweepTimer.unref === 'function') {
      this.sweepTimer.unref();
    }
  }

  private emitNotification(params: {
    dedupeKey: string;
    uid: string;
    audience: 'member' | 'staff';
    type: MembershipNotificationRecord['type'];
    title: string;
    detail: string;
    priority: MembershipNotificationRecord['priority'];
    nowMs: number;
  }): boolean {
    if (this.notifications.has(params.dedupeKey)) {
      return false;
    }
    const record: MembershipNotificationRecord = {
      notificationId: this.createId('mnotif'),
      dedupeKey: params.dedupeKey,
      uid: params.uid,
      audience: params.audience,
      type: params.type,
      title: params.title,
      detail: params.detail,
      priority: params.priority,
      createdAtMs: params.nowMs,
      createdAtIso: new Date(params.nowMs).toISOString(),
    };
    this.notifications.set(params.dedupeKey, record);
    return true;
  }

  private recordHistory(entry: Omit<MembershipHistoryRecord, 'historyId'>): MembershipHistoryRecord {
    const full: MembershipHistoryRecord = {
      historyId: this.createId('mhist'),
      ...entry,
    };
    this.history.unshift(full);
    if (this.history.length > 1000) {
      this.history.length = 1000;
    }
    return full;
  }

  private evaluateSingleMembershipLocked(record: EngineMembershipRecord, nowMs: number): {
    changed: boolean;
    transitionedToExpired: boolean;
    transitionedToExpiringSoon: boolean;
    remindersEmitted: number;
  } {
    let changed = false;
    let transitionedToExpired = false;
    let transitionedToExpiringSoon = false;
    let remindersEmitted = 0;

    const tz = record.timezone || this.config.timezone;
    if (!record.timezone) {
      record.timezone = tz;
      changed = true;
    }

    // Backfill expiryAtMs when expiryDateIso is present
    if (record.expiryDateIso && isValidIsoDate(record.expiryDateIso) && !record.expiryAtMs) {
      record.expiryAtMs = parseIsoDateToEndOfDayMs(record.expiryDateIso, tz);
      changed = true;
    }

    // Only active / expiring_soon passes undergo automatic time-based evaluation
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
          const nowIso = new Date(nowMs).toISOString();
          record.status = 'expired';
          record.expiryAtMs = effectiveExpiryMs;
          record.expiredAtMs = nowMs;
          record.expiredAtIso = nowIso;
          record.updatedAtMs = nowMs;
          record.updatedAtIso = nowIso;
          changed = true;
          transitionedToExpired = true;

          this.recordHistory({
            uid: record.uid,
            memberName: record.memberName,
            event: 'expired',
            planId: record.planId,
            planName: record.planName,
            previousStatus: prevStatus,
            nextStatus: 'expired',
            previousExpiryIso: record.expiryDateIso,
            nextExpiryIso: record.expiryDateIso,
            reason: `Automatic expiry sweep (${record.expiryDateIso} elapsed in ${tz})`,
            timestampMs: nowMs,
            timestampIso: nowIso,
          });

          const expKey = `exp_mem_${record.uid}_${record.expiryDateIso || 'unknown'}`;
          if (
            this.emitNotification({
              dedupeKey: expKey,
              uid: record.uid,
              audience: 'member',
              type: 'membership_expired',
              title: 'Membership Expired',
              detail: `Your ${record.planName} expired on ${record.expiryDateIso}. Attendance check-ins and class bookings are paused until you renew.`,
              priority: 'urgent',
              nowMs,
            })
          ) {
            remindersEmitted += 1;
          }

          this.emitNotification({
            dedupeKey: `staff_exp_${record.uid}_${record.expiryDateIso || 'unknown'}`,
            uid: record.uid,
            audience: 'staff',
            type: 'membership_expired',
            title: `Member Pass Expired: ${record.memberName}`,
            detail: `${record.memberName}'s ${record.planName} expired on ${record.expiryDateIso}. Check-in access is restricted until renewed.`,
            priority: 'important',
            nowMs,
          });
        } else if (record.expiryDateIso) {
          const daysLeft = daysRemainingUntilExpiry(record.expiryDateIso, nowMs, tz);
          const nextStatus: MembershipLifecycleStatus =
            daysLeft <= this.config.expiringSoonDays ? 'expiring_soon' : 'active';

          if (record.status !== nextStatus) {
            const prevStatus = record.status;
            const nowIso = new Date(nowMs).toISOString();
            record.status = nextStatus;
            record.updatedAtMs = nowMs;
            record.updatedAtIso = nowIso;
            changed = true;
            if (nextStatus === 'expiring_soon') {
              transitionedToExpiringSoon = true;
              this.recordHistory({
                uid: record.uid,
                memberName: record.memberName,
                event: 'expiring_soon',
                planId: record.planId,
                planName: record.planName,
                previousStatus: prevStatus,
                nextStatus: 'expiring_soon',
                previousExpiryIso: record.expiryDateIso,
                nextExpiryIso: record.expiryDateIso,
                reason: `Within ${this.config.expiringSoonDays}-day renewal window (${daysLeft} day(s) left)`,
                timestampMs: nowMs,
                timestampIso: nowIso,
              });
            }
          }

          // Deduplicated pre-expiry & on-expiry reminder intervals (e.g. [7, 3, 0])
          const sortedDesc = [...this.config.reminderIntervalsDays].sort((a, b) => b - a);
          for (let i = 0; i < sortedDesc.length; i++) {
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

              if (
                this.emitNotification({
                  dedupeKey,
                  uid: record.uid,
                  audience: 'member',
                  type: 'expiry_reminder',
                  title,
                  detail,
                  priority: daysLeft <= 3 ? 'urgent' : 'important',
                  nowMs,
                })
              ) {
                remindersEmitted += 1;
                changed = true;
              }

              this.emitNotification({
                dedupeKey: `staff_${dedupeKey}`,
                uid: record.uid,
                audience: 'staff',
                type: 'expiry_reminder',
                title: `Renewal Due (${daysLeft}d): ${record.memberName}`,
                detail: `${record.memberName}'s ${record.planName} expires on ${record.expiryDateIso}.`,
                priority: daysLeft <= 3 ? 'important' : 'normal',
                nowMs,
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
      remindersEmitted,
    };
  }

  public runExpirySweep(referenceNowMs?: number): {
    nowMs: number;
    nowIso: string;
    timezone: string;
    evaluatedCount: number;
    expiredTransitionCount: number;
    expiringSoonTransitionCount: number;
    remindersEmitted: number;
    idempotentNoOp: boolean;
  } {
    if (this.sweepRunning) {
      const nowMs = typeof referenceNowMs === 'number' ? referenceNowMs : Date.now();
      return {
        nowMs,
        nowIso: new Date(nowMs).toISOString(),
        timezone: this.config.timezone,
        evaluatedCount: 0,
        expiredTransitionCount: 0,
        expiringSoonTransitionCount: 0,
        remindersEmitted: 0,
        idempotentNoOp: true,
      };
    }

    this.sweepRunning = true;
    try {
      const nowMs =
        typeof referenceNowMs === 'number' && Number.isFinite(referenceNowMs)
          ? referenceNowMs
          : Date.now();
      let evaluatedCount = 0;
      let expiredTransitionCount = 0;
      let expiringSoonTransitionCount = 0;
      let remindersEmitted = 0;
      let anyChanged = false;

      for (const record of this.memberships.values()) {
        evaluatedCount += 1;
        const outcome = this.evaluateSingleMembershipLocked(record, nowMs);
        if (outcome.changed) anyChanged = true;
        if (outcome.transitionedToExpired) expiredTransitionCount += 1;
        if (outcome.transitionedToExpiringSoon) expiringSoonTransitionCount += 1;
        remindersEmitted += outcome.remindersEmitted;
      }

      this.lastSweepAtMs = nowMs;
      this.lastSweepAtIso = new Date(nowMs).toISOString();
      if (anyChanged || expiredTransitionCount > 0 || remindersEmitted > 0) {
        this.saveSnapshot();
      }

      return {
        nowMs,
        nowIso: this.lastSweepAtIso,
        timezone: this.config.timezone,
        evaluatedCount,
        expiredTransitionCount,
        expiringSoonTransitionCount,
        remindersEmitted,
        idempotentNoOp: !anyChanged && expiredTransitionCount === 0 && remindersEmitted === 0,
      };
    } finally {
      this.sweepRunning = false;
    }
  }

  public syncMemberships(
    records: Array<{
      uid: string;
      memberName?: string;
      memberEmail?: string;
      planId?: string;
      planName?: string;
      durationLabel?: string;
      priceDisplay?: string;
      status?: MembershipLifecycleStatus;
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
      timezone?: string;
      lastVerifiedOrderId?: string;
      autoPayConsent?: boolean;
      assignedTrainerId?: string;
      updatedAtIso?: string;
    }>
  ): { syncedCount: number; sweepResult: ReturnType<MembershipLifecycleEngine['runExpirySweep']> } {
    let syncedCount = 0;
    const nowMs = Date.now();

    for (const incoming of records) {
      if (!incoming || !incoming.uid) continue;
      const existing = this.memberships.get(incoming.uid);
      const tz = incoming.timezone && isValidTimezone(incoming.timezone)
        ? incoming.timezone
        : existing?.timezone || this.config.timezone;

      const incomingUpdatedMs = incoming.updatedAtIso ? Date.parse(incoming.updatedAtIso) || 0 : 0;

      // Avoid clobbering newer authoritative server transitions with stale client snapshots
      if (existing && existing.updatedAtMs > 0 && incomingUpdatedMs > 0 && incomingUpdatedMs < existing.updatedAtMs) {
        continue;
      }
      // If server already marked expired/suspended/cancelled/verified-renewed and incoming lacks newer timestamp, prefer server status unless incoming explicitly provides newer updatedAt
      if (
        existing &&
        incomingUpdatedMs === 0 &&
        existing.updatedAtMs > 0 &&
        (existing.status === 'expired' ||
          existing.status === 'suspended' ||
          existing.status === 'cancelled' ||
          (existing.lastVerifiedOrderId && existing.lastVerifiedOrderId !== incoming.lastVerifiedOrderId))
      ) {
        continue;
      }

      const planId = incoming.planId || existing?.planId || 'none';
      const catalogPlan = MEMBERSHIP_PLAN_CATALOG[planId];
      const expiryDateIso = incoming.expiryDateIso || existing?.expiryDateIso;
      const expiryAtMs =
        typeof incoming.expiryAtMs === 'number' && incoming.expiryAtMs > 0
          ? incoming.expiryAtMs
          : expiryDateIso && isValidIsoDate(expiryDateIso)
          ? parseIsoDateToEndOfDayMs(expiryDateIso, tz)
          : existing?.expiryAtMs;

      const merged: EngineMembershipRecord = {
        uid: incoming.uid,
        memberName: incoming.memberName || existing?.memberName || 'Gym Member',
        memberEmail: incoming.memberEmail ?? existing?.memberEmail,
        planId,
        planName: incoming.planName || catalogPlan?.tierName || existing?.planName || 'No Active Plan',
        durationLabel: incoming.durationLabel || catalogPlan?.durationLabel || existing?.durationLabel || '—',
        priceDisplay: incoming.priceDisplay || catalogPlan?.priceDisplay || existing?.priceDisplay || '—',
        status: incoming.status || existing?.status || 'inactive',
        startDateIso: incoming.startDateIso ?? existing?.startDateIso,
        expiryDateIso,
        expiryAtMs,
        expiredAtIso: incoming.expiredAtIso ?? existing?.expiredAtIso,
        expiredAtMs: incoming.expiredAtMs ?? existing?.expiredAtMs,
        suspendedAtIso: incoming.suspendedAtIso ?? existing?.suspendedAtIso,
        cancelledAtIso: incoming.cancelledAtIso ?? existing?.cancelledAtIso,
        suspensionReason: incoming.suspensionReason ?? existing?.suspensionReason,
        manualCorrectionReason: incoming.manualCorrectionReason ?? existing?.manualCorrectionReason,
        correctedBy: incoming.correctedBy ?? existing?.correctedBy,
        timezone: tz,
        lastVerifiedOrderId: incoming.lastVerifiedOrderId ?? existing?.lastVerifiedOrderId,
        autoPayConsent: incoming.autoPayConsent ?? existing?.autoPayConsent,
        assignedTrainerId: incoming.assignedTrainerId ?? existing?.assignedTrainerId,
        createdAtIso: existing?.createdAtIso || new Date(nowMs).toISOString(),
        updatedAtIso: incoming.updatedAtIso || new Date(nowMs).toISOString(),
        updatedAtMs: Math.max(nowMs, incomingUpdatedMs || 0),
      };

      this.memberships.set(incoming.uid, merged);
      syncedCount += 1;
    }

    const sweepResult = this.runExpirySweep(nowMs);
    this.saveSnapshot();
    return { syncedCount, sweepResult };
  }

  public previewRenewalWindow(params: {
    uid: string;
    planId: string;
    durationLabel?: string;
    currentStatus?: MembershipLifecycleStatus;
    currentStartDateIso?: string;
    currentExpiryDateIso?: string;
    nowMs?: number;
  }): {
    startDateIso: string;
    expiryDateIso: string;
    expiryAtMs: number;
    durationDays: number;
    preservedRemainingDays: boolean;
    timezone: string;
  } {
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    const tz = this.config.timezone;
    const todayIso = formatIsoDateInTimezone(nowMs, tz);
    const durationDays = inferPlanDurationDays(params.planId, params.durationLabel);

    const existing = this.memberships.get(params.uid);
    if (existing) {
      this.evaluateSingleMembershipLocked(existing, nowMs);
    }

    const refStatus = existing?.status || params.currentStatus;
    const refExpiryIso = existing?.expiryDateIso || params.currentExpiryDateIso;
    const refStartIso = existing?.startDateIso || params.currentStartDateIso;
    const refExpiryMs =
      existing?.expiryAtMs ||
      (refExpiryIso && isValidIsoDate(refExpiryIso) ? parseIsoDateToEndOfDayMs(refExpiryIso, tz) : 0);

    const hasUnexpiredActivePass =
      (refStatus === 'active' || refStatus === 'expiring_soon') &&
      Boolean(refExpiryIso && isValidIsoDate(refExpiryIso)) &&
      refExpiryMs > nowMs;

    if (hasUnexpiredActivePass && refExpiryIso) {
      const extendedExpiryIso = addDaysToIsoDate(refExpiryIso, durationDays);
      return {
        startDateIso: refStartIso && isValidIsoDate(refStartIso) ? refStartIso : todayIso,
        expiryDateIso: extendedExpiryIso,
        expiryAtMs: parseIsoDateToEndOfDayMs(extendedExpiryIso, tz),
        durationDays,
        preservedRemainingDays: true,
        timezone: tz,
      };
    }

    const freshExpiryIso = addDaysToIsoDate(todayIso, durationDays);
    return {
      startDateIso: todayIso,
      expiryDateIso: freshExpiryIso,
      expiryAtMs: parseIsoDateToEndOfDayMs(freshExpiryIso, tz),
      durationDays,
      preservedRemainingDays: false,
      timezone: tz,
    };
  }

  public applyVerifiedPaymentRenewal(params: {
    uid: string;
    memberName: string;
    planId: string;
    planName?: string;
    durationLabel?: string;
    priceDisplay?: string;
    orderId: string;
    paymentId?: string;
    autoPayConsent?: boolean;
    currentStatus?: MembershipLifecycleStatus;
    currentStartDateIso?: string;
    currentExpiryDateIso?: string;
    nowMs?: number;
  }): {
    record: EngineMembershipRecord;
    preservedRemainingDays: boolean;
    startDateIso: string;
    expiryDateIso: string;
    expiryAtMs: number;
    timezone: string;
  } {
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const existing = this.memberships.get(params.uid);
    const prevStatus = existing?.status || params.currentStatus;
    const prevExpiryIso = existing?.expiryDateIso || params.currentExpiryDateIso;

    // Idempotent check if same verified order already applied
    if (existing && existing.lastVerifiedOrderId === params.orderId && existing.expiryDateIso) {
      return {
        record: existing,
        preservedRemainingDays: false,
        startDateIso: existing.startDateIso || formatIsoDateInTimezone(nowMs, this.config.timezone),
        expiryDateIso: existing.expiryDateIso,
        expiryAtMs: existing.expiryAtMs || parseIsoDateToEndOfDayMs(existing.expiryDateIso, this.config.timezone),
        timezone: existing.timezone || this.config.timezone,
      };
    }

    const window = this.previewRenewalWindow({
      uid: params.uid,
      planId: params.planId,
      durationLabel: params.durationLabel,
      currentStatus: params.currentStatus,
      currentStartDateIso: params.currentStartDateIso,
      currentExpiryDateIso: params.currentExpiryDateIso,
      nowMs,
    });

    const catalog = MEMBERSHIP_PLAN_CATALOG[params.planId];
    const planName = params.planName || catalog?.tierName || existing?.planName || 'Membership Plan';
    const durationLabel = params.durationLabel || catalog?.durationLabel || existing?.durationLabel || `${window.durationDays} Days`;
    const priceDisplay = params.priceDisplay || catalog?.priceDisplay || existing?.priceDisplay || '—';

    const daysLeft = daysRemainingUntilExpiry(window.expiryDateIso, nowMs, window.timezone);
    const nextStatus: MembershipLifecycleStatus =
      daysLeft <= this.config.expiringSoonDays ? 'expiring_soon' : 'active';

    const updated: EngineMembershipRecord = {
      uid: params.uid,
      memberName: params.memberName || existing?.memberName || 'Gym Member',
      memberEmail: existing?.memberEmail,
      planId: params.planId,
      planName,
      durationLabel,
      priceDisplay,
      status: nextStatus,
      startDateIso: window.startDateIso,
      expiryDateIso: window.expiryDateIso,
      expiryAtMs: window.expiryAtMs,
      expiredAtIso: undefined,
      expiredAtMs: undefined,
      suspendedAtIso: undefined,
      cancelledAtIso: undefined,
      suspensionReason: undefined,
      timezone: window.timezone,
      lastVerifiedOrderId: params.orderId,
      autoPayConsent: params.autoPayConsent ?? existing?.autoPayConsent,
      assignedTrainerId: existing?.assignedTrainerId,
      createdAtIso: existing?.createdAtIso || nowIso,
      updatedAtIso: nowIso,
      updatedAtMs: nowMs,
    };

    this.memberships.set(params.uid, updated);

    const isRenewal = Boolean(existing && prevStatus && prevStatus !== 'inactive' && prevStatus !== 'pending_verification');
    this.recordHistory({
      uid: params.uid,
      memberName: updated.memberName,
      event: isRenewal ? 'renewed' : 'activated',
      planId: params.planId,
      planName,
      previousStatus: prevStatus,
      nextStatus,
      previousExpiryIso: prevExpiryIso,
      nextExpiryIso: window.expiryDateIso,
      orderId: params.orderId,
      paymentId: params.paymentId,
      reason: window.preservedRemainingDays
        ? `Renewed before expiry — remaining active days preserved (${prevExpiryIso} → ${window.expiryDateIso})`
        : `Activated via verified payment (${window.startDateIso} → ${window.expiryDateIso})`,
      timestampMs: nowMs,
      timestampIso: nowIso,
    });

    this.emitNotification({
      dedupeKey: `ren_${params.uid}_${params.orderId}`,
      uid: params.uid,
      audience: 'member',
      type: 'membership_renewed',
      title: isRenewal ? 'Membership Renewed' : 'Membership Activated',
      detail: window.preservedRemainingDays
        ? `${planName} renewed successfully! Your remaining active days were preserved and validity now runs until ${window.expiryDateIso}.`
        : `${planName} is now active from ${window.startDateIso} through ${window.expiryDateIso}. Attendance & class bookings are enabled.`,
      priority: 'important',
      nowMs,
    });

    this.saveSnapshot();
    return {
      record: updated,
      preservedRemainingDays: window.preservedRemainingDays,
      startDateIso: window.startDateIso,
      expiryDateIso: window.expiryDateIso,
      expiryAtMs: window.expiryAtMs,
      timezone: window.timezone,
    };
  }

  public recordFailedRenewalPayment(params: {
    uid: string;
    memberName?: string;
    planId: string;
    orderId: string;
    paymentId?: string;
    reason?: string;
    nowMs?: number;
  }): { preservedRecord: EngineMembershipRecord | null } {
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const existing = this.memberships.get(params.uid) || null;
    if (existing) {
      this.evaluateSingleMembershipLocked(existing, nowMs);
    }

    const catalog = MEMBERSHIP_PLAN_CATALOG[params.planId];
    const planName = catalog?.tierName || existing?.planName || 'Membership Plan';
    const currentStatus: MembershipLifecycleStatus = existing?.status || 'inactive';

    this.recordHistory({
      uid: params.uid,
      memberName: params.memberName || existing?.memberName || 'Gym Member',
      event: 'payment_failed',
      planId: params.planId,
      planName,
      previousStatus: currentStatus,
      nextStatus: currentStatus,
      previousExpiryIso: existing?.expiryDateIso,
      nextExpiryIso: existing?.expiryDateIso,
      orderId: params.orderId,
      paymentId: params.paymentId,
      reason: params.reason || 'Renewal payment failed — existing membership status preserved without changes',
      timestampMs: nowMs,
      timestampIso: nowIso,
    });

    this.emitNotification({
      dedupeKey: `fail_${params.uid}_${params.orderId}`,
      uid: params.uid,
      audience: 'member',
      type: 'renewal_payment_failed',
      title: 'Renewal Payment Failed',
      detail:
        existing && (existing.status === 'active' || existing.status === 'expiring_soon')
          ? `Your renewal payment for ${planName} did not go through (${params.reason || 'payment declined'}). Your existing pass remains active until ${existing.expiryDateIso}.`
          : `Your payment for ${planName} did not complete (${params.reason || 'payment declined'}). Membership was not activated.`,
      priority: 'urgent',
      nowMs,
    });

    this.saveSnapshot();
    return { preservedRecord: existing };
  }

  public adjustMembershipByStaff(params: {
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
    nowMs?: number;
  }): { statusCode: number; body: Record<string, any> } {
    const normalizedRole = String(params.staffRole || '').toLowerCase();
    if (!['owner', 'admin', 'manager'].includes(normalizedRole)) {
      return {
        statusCode: 403,
        body: {
          success: false,
          errorCode: 'UNAUTHORIZED_ROLE',
          error: 'Only authorized Owners or Managers can modify membership lifecycle states or expiry dates.',
        },
      };
    }

    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const tz = this.config.timezone;
    const todayIso = formatIsoDateInTimezone(nowMs, tz);

    let record = this.memberships.get(params.uid);
    if (!record) {
      const plan = MEMBERSHIP_PLAN_CATALOG[params.planId || 'plan-monthly'] || MEMBERSHIP_PLAN_CATALOG['plan-monthly'];
      record = {
        uid: params.uid,
        memberName: params.memberName || 'Gym Member',
        planId: plan.planId,
        planName: params.planName || plan.tierName,
        durationLabel: plan.durationLabel,
        priceDisplay: plan.priceDisplay,
        status: 'inactive',
        timezone: tz,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        updatedAtMs: nowMs,
      };
      this.memberships.set(params.uid, record);
    }

    this.evaluateSingleMembershipLocked(record, nowMs);
    const prevStatus = record.status;
    const prevExpiryIso = record.expiryDateIso;
    const reasonText = (params.reason || '').trim();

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
      record.correctedBy = `${params.staffName} (${normalizedRole})`;
      record.updatedAtIso = nowIso;
      record.updatedAtMs = nowMs;

      const hist = this.recordHistory({
        uid: record.uid,
        memberName: record.memberName,
        event: 'suspended',
        planId: record.planId,
        planName: record.planName,
        previousStatus: prevStatus,
        nextStatus: 'suspended',
        previousExpiryIso: prevExpiryIso,
        nextExpiryIso: record.expiryDateIso,
        performedByUid: params.staffUid,
        performedByName: params.staffName,
        performedByRole: normalizedRole,
        reason: reasonText,
        timestampMs: nowMs,
        timestampIso: nowIso,
      });

      this.emitNotification({
        dedupeKey: `adj_${record.uid}_${hist.historyId}`,
        uid: record.uid,
        audience: 'member',
        type: 'membership_suspended',
        title: 'Membership Suspended',
        detail: `Your ${record.planName} has been temporarily suspended by ${params.staffName}. Reason: ${reasonText}. Check-in and class access are paused.`,
        priority: 'urgent',
        nowMs,
      });
    } else if (params.action === 'cancel') {
      record.status = 'cancelled';
      record.cancelledAtIso = nowIso;
      record.suspensionReason = reasonText;
      record.correctedBy = `${params.staffName} (${normalizedRole})`;
      record.updatedAtIso = nowIso;
      record.updatedAtMs = nowMs;

      const hist = this.recordHistory({
        uid: record.uid,
        memberName: record.memberName,
        event: 'cancelled',
        planId: record.planId,
        planName: record.planName,
        previousStatus: prevStatus,
        nextStatus: 'cancelled',
        previousExpiryIso: prevExpiryIso,
        nextExpiryIso: record.expiryDateIso,
        performedByUid: params.staffUid,
        performedByName: params.staffName,
        performedByRole: normalizedRole,
        reason: reasonText,
        timestampMs: nowMs,
        timestampIso: nowIso,
      });

      this.emitNotification({
        dedupeKey: `adj_${record.uid}_${hist.historyId}`,
        uid: record.uid,
        audience: 'member',
        type: 'membership_cancelled',
        title: 'Membership Cancelled',
        detail: `Your ${record.planName} has been cancelled (${reasonText}). You can still view billing history or purchase a new pass anytime.`,
        priority: 'urgent',
        nowMs,
      });
    } else if (params.action === 'reinstate' || params.action === 'activate') {
      if (params.planId) {
        const cat = MEMBERSHIP_PLAN_CATALOG[params.planId];
        record.planId = params.planId;
        record.planName = params.planName || cat?.tierName || record.planName;
        record.durationLabel = params.durationLabel || cat?.durationLabel || record.durationLabel;
        record.priceDisplay = params.priceDisplay || cat?.priceDisplay || record.priceDisplay;
      }

      let nextExpiryIso = params.expiryDateIso && isValidIsoDate(params.expiryDateIso)
        ? params.expiryDateIso
        : record.expiryDateIso;

      if (!nextExpiryIso || parseIsoDateToEndOfDayMs(nextExpiryIso, tz) <= nowMs) {
        const days = typeof params.extendDays === 'number' && params.extendDays > 0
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
      record.correctedBy = `${params.staffName} (${normalizedRole})`;
      record.updatedAtIso = nowIso;
      record.updatedAtMs = nowMs;

      const daysLeft = daysRemainingUntilExpiry(nextExpiryIso, nowMs, tz);
      record.status = daysLeft <= this.config.expiringSoonDays ? 'expiring_soon' : 'active';

      const hist = this.recordHistory({
        uid: record.uid,
        memberName: record.memberName,
        event: params.action === 'reinstate' ? 'reinstated' : 'activated',
        planId: record.planId,
        planName: record.planName,
        previousStatus: prevStatus,
        nextStatus: record.status,
        previousExpiryIso: prevExpiryIso,
        nextExpiryIso,
        performedByUid: params.staffUid,
        performedByName: params.staffName,
        performedByRole: normalizedRole,
        reason: reasonText || `Reinstated by ${params.staffName}`,
        timestampMs: nowMs,
        timestampIso: nowIso,
      });

      this.emitNotification({
        dedupeKey: `adj_${record.uid}_${hist.historyId}`,
        uid: record.uid,
        audience: 'member',
        type: 'membership_reinstated',
        title: 'Membership Reinstated',
        detail: `Your ${record.planName} has been reinstated by ${params.staffName} and is valid until ${nextExpiryIso}.`,
        priority: 'important',
        nowMs,
      });
    } else if (params.action === 'extend' || params.action === 'manual_correct') {
      if (params.planId) {
        const cat = MEMBERSHIP_PLAN_CATALOG[params.planId];
        record.planId = params.planId;
        record.planName = params.planName || cat?.tierName || record.planName;
        record.durationLabel = params.durationLabel || cat?.durationLabel || record.durationLabel;
        record.priceDisplay = params.priceDisplay || cat?.priceDisplay || record.priceDisplay;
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
      record.correctedBy = `${params.staffName} (${normalizedRole})`;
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
        const daysLeft = daysRemainingUntilExpiry(nextExpiryIso, nowMs, tz);
        record.status = daysLeft <= this.config.expiringSoonDays ? 'expiring_soon' : 'active';
      }

      const hist = this.recordHistory({
        uid: record.uid,
        memberName: record.memberName,
        event: params.action === 'extend' ? 'renewed' : 'manual_correction',
        planId: record.planId,
        planName: record.planName,
        previousStatus: prevStatus,
        nextStatus: record.status,
        previousExpiryIso: prevExpiryIso,
        nextExpiryIso,
        performedByUid: params.staffUid,
        performedByName: params.staffName,
        performedByRole: normalizedRole,
        reason: reasonText || `Validity updated to ${nextExpiryIso}`,
        timestampMs: nowMs,
        timestampIso: nowIso,
      });

      this.emitNotification({
        dedupeKey: `adj_${record.uid}_${hist.historyId}`,
        uid: record.uid,
        audience: 'member',
        type: 'membership_corrected',
        title: 'Membership Validity Updated',
        detail: `Your ${record.planName} validity has been updated by ${params.staffName} (${prevExpiryIso || 'unset'} → ${nextExpiryIso}).`,
        priority: 'important',
        nowMs,
      });
    }

    this.saveSnapshot();
    return {
      statusCode: 200,
      body: {
        success: true,
        membership: record,
      },
    };
  }

  public validateAccessOrCheckIn(params: {
    uid: string;
    method?: string;
    fallbackStatus?: MembershipLifecycleStatus;
    fallbackExpiryDateIso?: string;
    fallbackPlanId?: string;
    fallbackMemberName?: string;
    nowMs?: number;
  }): {
    allowed: boolean;
    status: MembershipLifecycleStatus;
    errorCode?: string;
    reason?: string;
    membership: EngineMembershipRecord | null;
    daysRemaining: number | null;
  } {
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    let record = this.memberships.get(params.uid) || null;

    if (!record && params.fallbackStatus) {
      const tz = this.config.timezone;
      const expiryIso = params.fallbackExpiryDateIso;
      const expiryMs =
        expiryIso && isValidIsoDate(expiryIso) ? parseIsoDateToEndOfDayMs(expiryIso, tz) : undefined;
      record = {
        uid: params.uid,
        memberName: params.fallbackMemberName || 'Member',
        planId: params.fallbackPlanId || 'none',
        planName:
          MEMBERSHIP_PLAN_CATALOG[params.fallbackPlanId || '']?.tierName || 'Gym Membership',
        durationLabel:
          MEMBERSHIP_PLAN_CATALOG[params.fallbackPlanId || '']?.durationLabel || '—',
        priceDisplay:
          MEMBERSHIP_PLAN_CATALOG[params.fallbackPlanId || '']?.priceDisplay || '—',
        status: params.fallbackStatus,
        expiryDateIso: expiryIso,
        expiryAtMs: expiryMs,
        timezone: tz,
        createdAtIso: new Date(nowMs).toISOString(),
        updatedAtIso: new Date(nowMs).toISOString(),
        updatedAtMs: nowMs,
      };
      this.memberships.set(params.uid, record);
    }

    if (!record) {
      return {
        allowed: false,
        status: 'inactive',
        errorCode: 'NO_MEMBERSHIP',
        reason: 'No active membership pass found for this member.',
        membership: null,
        daysRemaining: null,
      };
    }

    const evalRes = this.evaluateSingleMembershipLocked(record, nowMs);
    if (evalRes.changed) {
      this.saveSnapshot();
    }

    const tz = record.timezone || this.config.timezone;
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

    const mapped = reasonMap[record.status];
    return {
      allowed: false,
      status: record.status,
      errorCode: mapped.code,
      reason: mapped.msg,
      membership: record,
      daysRemaining,
    };
  }

  public isMembershipActiveForUid(uid: string): boolean | null {
    const existing = this.memberships.get(uid);
    if (!existing) return null;
    const res = this.validateAccessOrCheckIn({ uid });
    return res.allowed;
  }

  public getMembership(uid: string): EngineMembershipRecord | null {
    const existing = this.memberships.get(uid);
    if (!existing) return null;
    if (this.evaluateSingleMembershipLocked(existing, Date.now()).changed) {
      this.saveSnapshot();
    }
    return existing;
  }

  public updateConfig(params: {
    timezone?: string;
    expiringSoonDays?: number;
    reminderIntervalsDays?: number[];
    sweepIntervalSeconds?: number;
    updatedBy?: string;
  }): MembershipLifecycleConfig {
    if (params.timezone && isValidTimezone(params.timezone)) {
      this.config.timezone = params.timezone;
    }
    if (typeof params.expiringSoonDays === 'number' && Number.isFinite(params.expiringSoonDays)) {
      this.config.expiringSoonDays = Math.min(60, Math.max(1, Math.floor(params.expiringSoonDays)));
    }
    if (Array.isArray(params.reminderIntervalsDays)) {
      this.config.reminderIntervalsDays = Array.from(
        new Set(
          params.reminderIntervalsDays
            .map((n) => Math.floor(Number(n)))
            .filter((n) => Number.isFinite(n) && n >= 0 && n <= 60)
        )
      ).sort((a, b) => b - a);
    }
    if (typeof params.sweepIntervalSeconds === 'number' && Number.isFinite(params.sweepIntervalSeconds)) {
      this.config.sweepIntervalSeconds = Math.min(3600, Math.max(10, Math.floor(params.sweepIntervalSeconds)));
      this.startScheduledSweeper();
    }
    this.config.updatedAtIso = new Date().toISOString();
    if (params.updatedBy) {
      this.config.updatedBy = params.updatedBy;
    }

    this.runExpirySweep(Date.now());
    this.saveSnapshot();
    return this.config;
  }

  public getState(uid?: string): {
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
  } {
    const nowMs = Date.now();
    this.runExpirySweep(nowMs);

    const all = Array.from(this.memberships.values());
    const counts: Record<MembershipLifecycleStatus, number> = {
      inactive: 0,
      pending_verification: 0,
      active: 0,
      expiring_soon: 0,
      expired: 0,
      suspended: 0,
      cancelled: 0,
    };
    for (const m of all) {
      counts[m.status] = (counts[m.status] || 0) + 1;
    }

    const memberRecord = uid ? all.find((m) => m.uid === uid) || null : null;
    const filteredHistory = uid
      ? this.history.filter((h) => h.uid === uid).slice(0, 100)
      : this.history.slice(0, 200);

    const allNotifs = Array.from(this.notifications.values()).sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
    const memberNotifications = uid
      ? allNotifs.filter((n) => n.audience === 'member' && n.uid === uid).slice(0, 50)
      : [];
    const staffNotifications = allNotifs.filter((n) => n.audience === 'staff').slice(0, 60);

    return {
      serverNowMs: nowMs,
      serverNowIso: new Date(nowMs).toISOString(),
      config: this.config,
      lastSweepAtMs: this.lastSweepAtMs,
      lastSweepAtIso: this.lastSweepAtIso,
      counts,
      memberships: all,
      memberRecord,
      history: filteredHistory,
      memberNotifications,
      staffNotifications,
    };
  }

  /**
   * Synchronizes recent attendance records (including departures & corrections) into the backend ledger.
   */
  public syncAttendanceRecords(
    records: Array<{
      recordId: string;
      uid: string;
      memberName: string;
      checkInMethod: AttendanceCheckInMethod;
      recordedBy: string;
      status?: 'checked_in' | 'checked_out';
      checkInAtMs?: number;
      checkInAtIso?: string;
      departureAtMs?: number;
      departureAtIso?: string;
      departureMethod?: AttendanceDepartureMethod;
      durationMinutes?: number;
      expectedArrivalTime?: string;
      expectedDepartureTime?: string;
      locationGranted?: boolean;
      locationStatus?: string;
      correctedBy?: string;
      correctionReason?: string;
      notes?: string;
      createdAtIso?: string;
      updatedAtIso?: string;
    }>
  ): void {
    const byId = new Map(this.attendanceRecords.map((r) => [r.recordId, r]));
    let changed = false;
    for (const rec of records) {
      if (!rec.recordId || !rec.uid) continue;
      const ms = rec.checkInAtMs || (rec.createdAtIso ? Date.parse(rec.createdAtIso) : NaN);
      if (!Number.isFinite(ms)) continue;

      const resolvedStatus: 'checked_in' | 'checked_out' =
        rec.departureAtIso || rec.status === 'checked_out'
          ? 'checked_out'
          : rec.status === 'checked_in'
          ? 'checked_in'
          : 'checked_out';

      const existing = byId.get(rec.recordId);
      if (existing) {
        // Sync departure or staff correction updates from Firestore
        if (
          existing.status !== resolvedStatus ||
          existing.departureAtIso !== rec.departureAtIso ||
          existing.checkInMethod !== rec.checkInMethod ||
          existing.notes !== rec.notes
        ) {
          existing.status = resolvedStatus;
          existing.checkInMethod = rec.checkInMethod || existing.checkInMethod;
          existing.checkInAtMs = rec.checkInAtMs ?? existing.checkInAtMs;
          existing.checkInAtIso = rec.checkInAtIso || existing.checkInAtIso;
          existing.departureAtMs = rec.departureAtMs ?? existing.departureAtMs;
          existing.departureAtIso = rec.departureAtIso ?? existing.departureAtIso;
          existing.departureMethod = rec.departureMethod ?? existing.departureMethod;
          existing.durationMinutes = rec.durationMinutes ?? existing.durationMinutes;
          existing.expectedArrivalTime = rec.expectedArrivalTime ?? existing.expectedArrivalTime;
          existing.expectedDepartureTime = rec.expectedDepartureTime ?? existing.expectedDepartureTime;
          existing.locationGranted = rec.locationGranted ?? existing.locationGranted;
          existing.locationStatus = rec.locationStatus ?? existing.locationStatus;
          existing.correctedBy = rec.correctedBy ?? existing.correctedBy;
          existing.correctionReason = rec.correctionReason ?? existing.correctionReason;
          existing.notes = rec.notes ?? existing.notes;
          existing.updatedAtIso = rec.updatedAtIso ?? existing.updatedAtIso;
          changed = true;
        }
        continue;
      }

      const createdItem: EngineAttendanceRecord = {
        recordId: rec.recordId,
        uid: rec.uid,
        memberName: rec.memberName || 'Member',
        checkInMethod: rec.checkInMethod || 'front_desk',
        recordedBy: rec.recordedBy || 'staff',
        recordedByRole: 'staff',
        status: resolvedStatus,
        checkInAtMs: ms,
        checkInAtIso: rec.checkInAtIso || new Date(ms).toISOString(),
        departureAtMs: rec.departureAtMs,
        departureAtIso: rec.departureAtIso,
        departureMethod: rec.departureMethod,
        durationMinutes: rec.durationMinutes,
        expectedArrivalTime: rec.expectedArrivalTime,
        expectedDepartureTime: rec.expectedDepartureTime,
        locationGranted: rec.locationGranted,
        locationStatus: rec.locationStatus,
        correctedBy: rec.correctedBy,
        correctionReason: rec.correctionReason,
        notes: rec.notes,
        createdAtMs: ms,
        createdAtIso: rec.createdAtIso || new Date(ms).toISOString(),
        updatedAtIso: rec.updatedAtIso,
      };
      this.attendanceRecords.push(createdItem);
      byId.set(rec.recordId, createdItem);
      changed = true;
    }
    if (changed) {
      this.attendanceRecords.sort((a, b) => b.createdAtMs - a.createdAtMs);
      this.saveSnapshot();
    }
  }

  public getRecentAttendanceForMember(uid: string): EngineAttendanceRecord[] {
    return this.attendanceRecords.filter((r) => r.uid === uid).slice(0, 30);
  }

  public setManagerManualAttendanceCorrection(allowed: boolean): void {
    this.managerManualAttendanceCorrection = Boolean(allowed);
    this.saveSnapshot();
  }

  public getAttendanceAuditLogs(): EngineAttendanceAuditRecord[] {
    return this.attendanceAuditLogs.slice(0, 500);
  }

  public getAttendanceOverviewState(params: { uid?: string; isStaff: boolean }): {
    serverNowMs: number;
    serverNowIso: string;
    timezone: string;
    activeSession: EngineAttendanceRecord | null;
    expectedPlan: EngineExpectedAttendancePlan | null;
    recentRecords: EngineAttendanceRecord[];
    expectedPlans: EngineExpectedAttendancePlan[];
    auditLogs: EngineAttendanceAuditRecord[];
  } {
    const nowMs = Date.now();
    const todayIso = formatIsoDateInTimezone(nowMs, this.config.timezone);
    const uid = params.uid || '';
    const memberRecords = uid ? this.attendanceRecords.filter((r) => r.uid === uid) : [];
    const activeSession = memberRecords.find((r) => r.status === 'checked_in') || null;
    const expectedPlan =
      uid
        ? this.expectedAttendancePlans.find(
            (p) => p.uid === uid && p.dateIso === todayIso && p.status !== 'cancelled'
          ) || null
        : null;

    return {
      serverNowMs: nowMs,
      serverNowIso: new Date(nowMs).toISOString(),
      timezone: this.config.timezone,
      activeSession,
      expectedPlan,
      recentRecords: (params.isStaff ? this.attendanceRecords : memberRecords).slice(0, 500),
      expectedPlans: params.isStaff
        ? this.expectedAttendancePlans.filter((p) => p.dateIso === todayIso).slice(0, 200)
        : expectedPlan
        ? [expectedPlan]
        : [],
      auditLogs: params.isStaff ? this.attendanceAuditLogs.slice(0, 250) : [],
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
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const uid = params.uid.trim();
    return this.withMemberLock(uid, () => {
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const dateIso = formatIsoDateInTimezone(nowMs, this.config.timezone);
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

      const existing = this.expectedAttendancePlans.find(
        (p) => p.uid === uid && p.dateIso === dateIso
      );

      if (existing) {
        existing.memberName = params.memberName.trim().slice(0, 80) || existing.memberName;
        if (arrival) existing.expectedArrivalTime = arrival;
        existing.expectedDepartureTime = departure;
        existing.status = params.status || 'expected';
        existing.notes = params.notes?.trim().slice(0, 240) || undefined;
        existing.updatedAtMs = nowMs;
        existing.updatedAtIso = nowIso;
        this.saveSnapshot();
        return { statusCode: 200, body: { success: true, plan: existing } };
      }

      const plan: EngineExpectedAttendancePlan = {
        planId: `exp_${uid.slice(0, 24)}_${dateIso.replace(/-/g, '')}`,
        uid,
        memberName: params.memberName.trim().slice(0, 80) || 'Gym Member',
        dateIso,
        expectedArrivalTime: arrival,
        expectedDepartureTime: departure,
        status: params.status || 'expected',
        notes: params.notes?.trim().slice(0, 240) || undefined,
        createdAtMs: nowMs,
        createdAtIso: nowIso,
        updatedAtMs: nowMs,
        updatedAtIso: nowIso,
      };
      this.expectedAttendancePlans.unshift(plan);
      if (this.expectedAttendancePlans.length > 1000) {
        this.expectedAttendancePlans = this.expectedAttendancePlans.slice(0, 1000);
      }
      this.saveSnapshot();
      return { statusCode: 200, body: { success: true, plan } };
    });
  }

  /**
   * Concurrency-safe, idempotent member attendance check-in.
   * Supports Permanent Reception QR, Member Online Check-In (with optional location/expected times),
   * Front Desk check-in, and Trainer Session check-in.
   */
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
    notes?: string;
    idempotencyKey?: string;
    fallbackStatus?: MembershipLifecycleStatus;
    fallbackExpiryDateIso?: string;
    fallbackPlanId?: string;
    nowMs?: number;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const uid = params.targetUid.trim();
    return this.withMemberLock(uid, () => {
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const idemStoreKey = params.idempotencyKey ? `att:${params.idempotencyKey}` : '';

      if (idemStoreKey && this.idempotencyStore.has(idemStoreKey)) {
        const cached = this.idempotencyStore.get(idemStoreKey)!;
        return {
          statusCode: cached.statusCode,
          body: { ...cached.body, idempotentReplay: true },
        };
      }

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
            error: 'Unauthorized check-in request. Members may only check themselves in via Reception QR or Online Attendance.',
          },
        };
      }

      const validation = this.validateAccessOrCheckIn({
        uid,
        method: params.checkInMethod,
        fallbackStatus: params.fallbackStatus,
        fallbackExpiryDateIso: params.fallbackExpiryDateIso,
        fallbackPlanId: params.fallbackPlanId,
        fallbackMemberName: params.memberName,
        nowMs,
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

      // Prevent duplicate active check-in if member is already inside (status === 'checked_in')
      const activeVisit = this.attendanceRecords.find(
        (r) => r.uid === uid && r.status === 'checked_in'
      );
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

      // Enforce 12-hour duplicate check-in window atomically under member lock
      const recentDuplicate = this.attendanceRecords.find(
        (r) =>
          r.uid === uid &&
          nowMs - r.createdAtMs >= 0 &&
          nowMs - r.createdAtMs < DUPLICATE_CHECKIN_WINDOW_MS
      );

      if (recentDuplicate) {
        const nextAllowedMs = recentDuplicate.createdAtMs + DUPLICATE_CHECKIN_WINDOW_MS;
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
              recentDuplicate.createdAtMs
            ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Next check-in allowed in ~${hoursRemaining}h (12-hour guard).`,
            existingRecordId: recentDuplicate.recordId,
            nextAllowedAtIso: new Date(nextAllowedMs).toISOString(),
          },
        };
      }

      // Carry over & mark any today expected plan as arrived
      const todayIso = formatIsoDateInTimezone(nowMs, this.config.timezone);
      const todayPlan = this.expectedAttendancePlans.find(
        (p) => p.uid === uid && p.dateIso === todayIso && p.status === 'expected'
      );
      if (todayPlan) {
        todayPlan.status = 'arrived';
        todayPlan.updatedAtMs = nowMs;
        todayPlan.updatedAtIso = nowIso;
      }

      const resolvedName =
        (params.memberName || '').trim() || validation.membership?.memberName || 'Gym Member';
      const defaultMethodLabel =
        params.checkInMethod === 'reception_qr'
          ? 'Reception Desk QR Check-In'
          : params.checkInMethod === 'online'
          ? 'Online Self Check-In'
          : params.checkInMethod === 'trainer_session'
          ? 'Trainer Session Check-In'
          : 'Front Desk Check-In';

      const record: EngineAttendanceRecord = {
        recordId: this.createId('att'),
        uid,
        memberName: resolvedName.slice(0, 80),
        checkInMethod: params.checkInMethod,
        recordedBy: params.actorUid,
        recordedByRole: params.actorRole,
        status: 'checked_in',
        checkInAtMs: nowMs,
        checkInAtIso: nowIso,
        expectedArrivalTime:
          params.expectedArrivalTime?.trim().slice(0, 16) || todayPlan?.expectedArrivalTime || undefined,
        expectedDepartureTime:
          params.expectedDepartureTime?.trim().slice(0, 16) || todayPlan?.expectedDepartureTime || undefined,
        locationGranted: typeof params.locationGranted === 'boolean' ? params.locationGranted : undefined,
        locationStatus: params.locationStatus?.trim().slice(0, 160) || undefined,
        notes: (params.notes || '').trim().slice(0, 240) || defaultMethodLabel,
        idempotencyKey: params.idempotencyKey,
        createdAtMs: nowMs,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      this.attendanceRecords.unshift(record);
      if (this.attendanceRecords.length > 2000) {
        this.attendanceRecords = this.attendanceRecords.slice(0, 2000);
      }

      const responseBody = {
        success: true,
        allowed: true,
        status: validation.status,
        record,
        membership: validation.membership,
        daysRemaining: validation.daysRemaining,
      };

      if (idemStoreKey) {
        this.idempotencyStore.set(idemStoreKey, {
          statusCode: 200,
          body: responseBody,
          createdAtMs: nowMs,
        });
      }

      this.saveSnapshot();
      return { statusCode: 200, body: responseBody };
    });
  }

  /**
   * Concurrency-safe, idempotent member departure logging.
   * Decrements floor occupancy ONLY on actual departure (never based on expected departure time).
   */
  public async performMemberDeparture(params: {
    targetUid: string;
    recordId?: string;
    departureMethod: AttendanceDepartureMethod;
    actorUid: string;
    actorRole: string;
    notes?: string;
    idempotencyKey?: string;
    nowMs?: number;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const uid = params.targetUid.trim();
    return this.withMemberLock(uid, () => {
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const idemStoreKey = params.idempotencyKey ? `dep:${params.idempotencyKey}` : '';

      if (idemStoreKey && this.idempotencyStore.has(idemStoreKey)) {
        const cached = this.idempotencyStore.get(idemStoreKey)!;
        return {
          statusCode: cached.statusCode,
          body: { ...cached.body, idempotentReplay: true },
        };
      }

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

      const targetRecord = params.recordId
        ? this.attendanceRecords.find((r) => r.recordId === params.recordId && r.uid === uid)
        : this.attendanceRecords.find((r) => r.uid === uid && r.status === 'checked_in');

      if (!targetRecord) {
        // Check if requested recordId exists and is already checked_out
        if (params.recordId) {
          const alreadyOut = this.attendanceRecords.find((r) => r.recordId === params.recordId);
          if (alreadyOut && alreadyOut.status === 'checked_out') {
            return {
              statusCode: 409,
              body: {
                success: false,
                errorCode: 'ALREADY_DEPARTED',
                error: 'Departure has already been recorded for this visit.',
                record: alreadyOut,
              },
            };
          }
        }
        return {
          statusCode: 404,
          body: {
            success: false,
            errorCode: 'NO_ACTIVE_CHECKIN',
            error: 'No active check-in session found to mark departure.',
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
      const durationMinutes = Math.max(1, Math.round(Math.max(60000, nowMs - checkInStartMs) / 60000));

      targetRecord.status = 'checked_out';
      targetRecord.departureAtMs = nowMs;
      targetRecord.departureAtIso = nowIso;
      targetRecord.departureMethod = params.departureMethod;
      targetRecord.durationMinutes = durationMinutes;
      targetRecord.updatedAtIso = nowIso;
      if (params.notes?.trim()) {
        targetRecord.notes = params.notes.trim().slice(0, 240);
      }

      const responseBody = {
        success: true,
        record: targetRecord,
      };

      if (idemStoreKey) {
        this.idempotencyStore.set(idemStoreKey, {
          statusCode: 200,
          body: responseBody,
          createdAtMs: nowMs,
        });
      }

      this.saveSnapshot();
      return { statusCode: 200, body: responseBody };
    });
  }

  /**
   * Owner / authorized Manager manual attendance correction (times, status, method, mandatory audit trail).
   */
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
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const normalizedRole = (params.actorRole || '').toLowerCase();
    const isOwner = normalizedRole === 'owner' || normalizedRole === 'admin';
    const isPermittedManager = normalizedRole === 'manager' && this.managerManualAttendanceCorrection;

    if (!isOwner && !isPermittedManager) {
      return {
        statusCode: 403,
        body: {
          success: false,
          errorCode: 'UNAUTHORIZED_CORRECTION',
          error: 'Only Owners or Managers with manual attendance correction permission can correct attendance records.',
        },
      };
    }

    const reasonText = (params.correctionReason || '').trim().slice(0, 240);
    if (reasonText.length < 3) {
      return {
        statusCode: 400,
        body: {
          success: false,
          errorCode: 'REASON_REQUIRED',
          error: 'A mandatory correction reason (at least 3 characters) is required for the attendance audit log.',
        },
      };
    }

    const existing = this.attendanceRecords.find((r) => r.recordId === params.recordId);
    if (!existing) {
      return {
        statusCode: 404,
        body: {
          success: false,
          errorCode: 'RECORD_NOT_FOUND',
          error: 'Attendance record not found in server ledger.',
        },
      };
    }

    const previousStatus = existing.status;
    const previousMethod = existing.checkInMethod;
    const previousCheckInAtIso = existing.checkInAtIso || existing.createdAtIso;
    const previousDepartureAtIso = existing.departureAtIso;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (params.checkInMethod) existing.checkInMethod = params.checkInMethod;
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
    }

    if (params.status === 'checked_in') {
      existing.status = 'checked_in';
      existing.departureAtMs = undefined;
      existing.departureAtIso = undefined;
      existing.departureMethod = undefined;
      existing.durationMinutes = undefined;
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
    }

    if (typeof params.notes === 'string') {
      existing.notes = params.notes.trim().slice(0, 240);
    }
    existing.correctedBy = params.actorUid;
    existing.correctionReason = reasonText;
    existing.updatedAtIso = nowIso;

    const auditLog: EngineAttendanceAuditRecord = {
      auditId: this.createId('attaud'),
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
      performedByName: (params.actorName || '').trim().slice(0, 80) || params.actorUid,
      performedByRole: normalizedRole,
      reason: reasonText,
      notes: existing.notes,
      createdAtIso: nowIso,
    };

    this.attendanceAuditLogs.unshift(auditLog);
    if (this.attendanceAuditLogs.length > 1000) {
      this.attendanceAuditLogs.length = 1000;
    }

    this.saveSnapshot();
    return { statusCode: 200, body: { success: true, record: existing, auditLog } };
  }

  /**
   * Concurrency-safe Staff Shift check-in / check-out (simplified non-QR staff attendance).
   */
  public async toggleStaffDutyShift(params: {
    staffUid: string;
    staffName: string;
    staffRole: 'owner' | 'manager' | 'receptionist' | 'trainer';
    shiftType: string;
    notes?: string;
    idempotencyKey?: string;
    nowMs?: number;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const staffId = params.staffUid.trim();
    return this.withStaffLock(staffId, () => {
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const idemStoreKey = params.idempotencyKey ? `stfduty:${params.idempotencyKey}` : '';

      if (idemStoreKey && this.idempotencyStore.has(idemStoreKey)) {
        const cached = this.idempotencyStore.get(idemStoreKey)!;
        return {
          statusCode: cached.statusCode,
          body: { ...cached.body, idempotentReplay: true },
        };
      }

      const todayIso = formatIsoDateInTimezone(nowMs, this.config.timezone);
      const activeShift = this.staffDutyRecords.find(
        (r) =>
          r.staffId === staffId &&
          r.status === 'on_duty' &&
          formatIsoDateInTimezone(r.clockInMs, this.config.timezone) === todayIso
      );

      const nowIso = new Date(nowMs).toISOString();
      let action: 'in' | 'out';
      let record: EngineStaffDutyRecord;

      if (activeShift) {
        action = 'out';
        activeShift.status = 'completed';
        activeShift.clockOutIso = nowIso;
        if (params.notes?.trim()) {
          activeShift.notes = activeShift.notes
            ? `${activeShift.notes} · ${params.notes.trim()}`
            : params.notes.trim();
        }
        activeShift.updatedAtMs = nowMs;
        record = activeShift;
      } else {
        action = 'in';
        record = {
          recordId: this.createId('sduty'),
          staffId,
          staffName: params.staffName.slice(0, 80),
          role: params.staffRole,
          clockInIso: nowIso,
          clockInMs: nowMs,
          shiftType: params.shiftType.slice(0, 80),
          status: 'on_duty',
          verifiedMethod: 'manual_terminal',
          terminalLocation: 'SP Ring Road Staff Portal',
          notes: params.notes?.trim().slice(0, 240) || undefined,
          updatedAtMs: nowMs,
        };
        this.staffDutyRecords.unshift(record);
      }

      const responseBody = {
        success: true,
        action,
        record,
      };

      if (idemStoreKey) {
        this.idempotencyStore.set(idemStoreKey, {
          statusCode: 200,
          body: responseBody,
          createdAtMs: nowMs,
        });
      }

      this.saveSnapshot();
      return { statusCode: 200, body: responseBody };
    });
  }
}

export const membershipLifecycleEngine = new MembershipLifecycleEngine();
