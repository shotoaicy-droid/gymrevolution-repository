/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import {
  SERVER_TIMESTAMP,
  assertValidDocId,
  buildSetWrite,
  buildUpdateWrite,
  fsCommit,
  fsGetDoc,
  fsRunQuery,
} from './firestoreRest.ts';
import { DEFAULT_GYM_TIMEZONE, formatIsoDateInTimezone, isValidIsoDate, isValidTimezone } from './membershipUtils.ts';
import { sanitizeShortText } from './paymentStore.ts';
import type { ServerActorRole } from './requestAuth.ts';

export type StaffAttendanceMethod =
  | 'qr_common'
  | 'self_portal'
  | 'desk_manual'
  | 'owner_override'
  | 'staff_qr_scan'
  | 'manual_terminal';

export type StaffAttendanceCorrectionType =
  | 'missed_checkin'
  | 'missed_checkout'
  | 'time_adjustment'
  | 'late_excuse'
  | 'status_correction';

export type StaffAttendanceAuditAction =
  | 'check_in'
  | 'check_out'
  | 'qr_check_in'
  | 'qr_check_out'
  | 'correction_requested'
  | 'correction_approved'
  | 'correction_rejected'
  | 'manual_adjustment'
  | 'marked_missed_checkout';

export interface ServerStaffAttendanceConfig {
  settingId: 'staffAttendanceConfig';
  reportingTime: string;
  operatingStartTime: string;
  operatingEndTime: string;
  lateThresholdMinutes: number;
  expectedWorkingMinutes: number;
  allowStaffCorrectionRequests: boolean;
  requireCorrectionReason: boolean;
  autoMarkMissedCheckoutHours: number;
  permittedMethods: ('qr_common' | 'self_portal' | 'desk_manual')[];
  timezone: string;
}

const DEFAULT_STAFF_ATTENDANCE_CONFIG: ServerStaffAttendanceConfig = {
  settingId: 'staffAttendanceConfig',
  reportingTime: '06:00',
  operatingStartTime: '05:30',
  operatingEndTime: '22:00',
  lateThresholdMinutes: 15,
  expectedWorkingMinutes: 480,
  allowStaffCorrectionRequests: true,
  requireCorrectionReason: true,
  autoMarkMissedCheckoutHours: 14,
  permittedMethods: ['qr_common', 'self_portal', 'desk_manual'],
  timezone: DEFAULT_GYM_TIMEZONE,
};

function stripUndefinedFields(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function shortHash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 16);
}

function parseClockToMinutes(clockStr: string | undefined, fallbackMinutes: number): number {
  if (!clockStr || typeof clockStr !== 'string') return fallbackMinutes;
  const match = clockStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

function getMinutesOfDayInTimezone(tsMs: number, timeZone: string): number {
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(new Date(tsMs));
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return (Number.isFinite(h) ? h % 24 : 0) * 60 + (Number.isFinite(m) ? m : 0);
  } catch {
    const d = new Date(tsMs);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
  }
}

function computePunctualityMetrics(params: {
  clockInMs: number;
  clockOutMs?: number;
  config: ServerStaffAttendanceConfig;
}): {
  attendanceDateIso: string;
  lateMinutes: number;
  isLate: boolean;
  workingMinutes?: number;
  earlyDepartureMinutes?: number;
  isEarlyDeparture?: boolean;
} {
  const attendanceDateIso = formatIsoDateInTimezone(params.clockInMs, params.config.timezone);
  const reportingMins = parseClockToMinutes(params.config.reportingTime, 6 * 60);
  const clockInMins = getMinutesOfDayInTimezone(params.clockInMs, params.config.timezone);
  const rawLateDiff = clockInMins - reportingMins;
  const lateMinutes = rawLateDiff > params.config.lateThresholdMinutes ? Math.min(1440, rawLateDiff) : 0;
  const isLate = lateMinutes > 0;

  let workingMinutes: number | undefined;
  let earlyDepartureMinutes: number | undefined;
  let isEarlyDeparture: boolean | undefined;

  if (typeof params.clockOutMs === 'number' && params.clockOutMs >= params.clockInMs) {
    workingMinutes = Math.min(1440, Math.max(0, Math.round((params.clockOutMs - params.clockInMs) / 60_000)));
    const shortfall = params.config.expectedWorkingMinutes - workingMinutes;
    earlyDepartureMinutes = shortfall > 0 ? Math.min(1440, shortfall) : 0;
    isEarlyDeparture = shortfall > 15;
  }

  return {
    attendanceDateIso,
    lateMinutes,
    isLate,
    workingMinutes,
    earlyDepartureMinutes,
    isEarlyDeparture,
  };
}

function normalizeMethodForPolicy(
  method?: string
): 'qr_common' | 'self_portal' | 'desk_manual' | 'owner_override' {
  switch (method) {
    case 'qr_common':
    case 'staff_qr_scan':
      return 'qr_common';
    case 'desk_manual':
    case 'manual_terminal':
      return 'desk_manual';
    case 'owner_override':
      return 'owner_override';
    case 'self_portal':
    default:
      return 'self_portal';
  }
}

async function fetchServerStaffAttendanceConfig(idToken: string): Promise<ServerStaffAttendanceConfig> {
  const [attDoc, lifecycleDoc] = await Promise.all([
    fsGetDoc<Record<string, any>>('gymSettings', 'staffAttendanceConfig', idToken).catch(() => null),
    fsGetDoc<Record<string, any>>('gymSettings', 'membershipConfig', idToken).catch(() => null),
  ]);

  const rawTz = lifecycleDoc?.data?.timezone;
  const timezone = typeof rawTz === 'string' && isValidTimezone(rawTz) ? rawTz : DEFAULT_GYM_TIMEZONE;
  const d = attDoc?.data || {};
  const rawMethods = Array.isArray(d.permittedMethods)
    ? d.permittedMethods.filter(
        (m: unknown): m is 'qr_common' | 'self_portal' | 'desk_manual' =>
          m === 'qr_common' || m === 'self_portal' || m === 'desk_manual'
      )
    : [];

  return {
    settingId: 'staffAttendanceConfig',
    reportingTime:
      typeof d.reportingTime === 'string' && /^\d{1,2}:\d{2}$/.test(d.reportingTime)
        ? d.reportingTime
        : DEFAULT_STAFF_ATTENDANCE_CONFIG.reportingTime,
    operatingStartTime:
      typeof d.operatingStartTime === 'string' && /^\d{1,2}:\d{2}$/.test(d.operatingStartTime)
        ? d.operatingStartTime
        : DEFAULT_STAFF_ATTENDANCE_CONFIG.operatingStartTime,
    operatingEndTime:
      typeof d.operatingEndTime === 'string' && /^\d{1,2}:\d{2}$/.test(d.operatingEndTime)
        ? d.operatingEndTime
        : DEFAULT_STAFF_ATTENDANCE_CONFIG.operatingEndTime,
    lateThresholdMinutes:
      typeof d.lateThresholdMinutes === 'number' && Number.isFinite(d.lateThresholdMinutes)
        ? Math.max(0, Math.min(180, Math.round(d.lateThresholdMinutes)))
        : DEFAULT_STAFF_ATTENDANCE_CONFIG.lateThresholdMinutes,
    expectedWorkingMinutes:
      typeof d.expectedWorkingMinutes === 'number' && Number.isFinite(d.expectedWorkingMinutes)
        ? Math.max(60, Math.min(960, Math.round(d.expectedWorkingMinutes)))
        : DEFAULT_STAFF_ATTENDANCE_CONFIG.expectedWorkingMinutes,
    allowStaffCorrectionRequests:
      typeof d.allowStaffCorrectionRequests === 'boolean'
        ? d.allowStaffCorrectionRequests
        : DEFAULT_STAFF_ATTENDANCE_CONFIG.allowStaffCorrectionRequests,
    requireCorrectionReason:
      typeof d.requireCorrectionReason === 'boolean'
        ? d.requireCorrectionReason
        : DEFAULT_STAFF_ATTENDANCE_CONFIG.requireCorrectionReason,
    autoMarkMissedCheckoutHours:
      typeof d.autoMarkMissedCheckoutHours === 'number' && Number.isFinite(d.autoMarkMissedCheckoutHours)
        ? Math.max(6, Math.min(24, Math.round(d.autoMarkMissedCheckoutHours)))
        : DEFAULT_STAFF_ATTENDANCE_CONFIG.autoMarkMissedCheckoutHours,
    permittedMethods:
      rawMethods.length > 0 ? rawMethods : [...DEFAULT_STAFF_ATTENDANCE_CONFIG.permittedMethods],
    timezone,
  };
}

function mapStaffDutyDoc(doc: { id: string; data: Record<string, any> }) {
  const d = doc.data || {};
  return {
    recordId: String(d.recordId || doc.id),
    staffId: String(d.staffId || ''),
    staffName: String(d.staffName || 'Staff Member'),
    role: (d.role || 'receptionist') as 'owner' | 'manager' | 'receptionist' | 'trainer',
    designation: typeof d.designation === 'string' ? d.designation : undefined,
    photoURL: typeof d.photoURL === 'string' ? d.photoURL : undefined,
    attendanceDateIso: typeof d.attendanceDateIso === 'string' ? d.attendanceDateIso : undefined,
    clockInIso: String(d.clockInIso || ''),
    clockInMs: Date.parse(String(d.clockInIso || '')) || 0,
    clockOutIso: typeof d.clockOutIso === 'string' ? d.clockOutIso : undefined,
    originalClockInIso: typeof d.originalClockInIso === 'string' ? d.originalClockInIso : undefined,
    originalClockOutIso: typeof d.originalClockOutIso === 'string' ? d.originalClockOutIso : undefined,
    shiftType: String(d.shiftType || 'Standard Shift'),
    status: (d.status || 'on_duty') as 'on_duty' | 'completed' | 'missed_checkout',
    workingMinutes: typeof d.workingMinutes === 'number' ? d.workingMinutes : undefined,
    lateMinutes: typeof d.lateMinutes === 'number' ? d.lateMinutes : undefined,
    isLate: typeof d.isLate === 'boolean' ? d.isLate : undefined,
    earlyDepartureMinutes:
      typeof d.earlyDepartureMinutes === 'number' ? d.earlyDepartureMinutes : undefined,
    isEarlyDeparture: typeof d.isEarlyDeparture === 'boolean' ? d.isEarlyDeparture : undefined,
    isCorrected: typeof d.isCorrected === 'boolean' ? d.isCorrected : undefined,
    correctedByUid: typeof d.correctedByUid === 'string' ? d.correctedByUid : undefined,
    correctedByName: typeof d.correctedByName === 'string' ? d.correctedByName : undefined,
    correctedAtIso: typeof d.correctedAtIso === 'string' ? d.correctedAtIso : undefined,
    correctionReason: typeof d.correctionReason === 'string' ? d.correctionReason : undefined,
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    verifiedMethod: (d.verifiedMethod || 'self_portal') as StaffAttendanceMethod,
    terminalLocation: typeof d.terminalLocation === 'string' ? d.terminalLocation : undefined,
    branchId: typeof d.branchId === 'string' ? d.branchId : undefined,
    createdAtIso: typeof d.createdAtIso === 'string' ? d.createdAtIso : undefined,
    updatedAtIso: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : undefined,
    updatedAtMs: Date.parse(String(d.updatedAtIso || d.clockOutIso || d.clockInIso || '')) || 0,
  };
}

class StaffAttendanceEngine {
  private readonly staffLocks = new Map<string, Promise<unknown>>();

  private async withStaffLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.staffLocks.get(key) || Promise.resolve();
    const run = previous.catch(() => undefined).then(() => task());
    this.staffLocks.set(key, run);
    try {
      return await run;
    } finally {
      if (this.staffLocks.get(key) === run) {
        this.staffLocks.delete(key);
      }
    }
  }

  private async fetchStaffProfileSnapshot(staffUid: string, idToken: string): Promise<{
    name?: string;
    role?: 'owner' | 'manager' | 'receptionist' | 'trainer';
    designation?: string;
    photoURL?: string;
    branchId?: string;
  }> {
    try {
      const roleDoc = await fsGetDoc<Record<string, any>>('staffRoles', staffUid, idToken);
      if (!roleDoc) return {};
      const d = roleDoc.data || {};
      const rawRole = String(d.role || '').toLowerCase();
      const role: 'owner' | 'manager' | 'receptionist' | 'trainer' | undefined =
        rawRole === 'owner' || rawRole === 'admin'
          ? 'owner'
          : rawRole === 'manager'
          ? 'manager'
          : rawRole === 'trainer'
          ? 'trainer'
          : rawRole === 'receptionist' || rawRole === 'staff'
          ? 'receptionist'
          : undefined;
      return {
        name: typeof d.displayName === 'string' ? d.displayName : undefined,
        role,
        designation: typeof d.specialty === 'string' ? d.specialty : undefined,
        photoURL:
          typeof d.photoURL === 'string' && d.photoURL.length <= 950 ? d.photoURL : undefined,
        branchId: typeof d.primaryBranchId === 'string' ? d.primaryBranchId : undefined,
      };
    } catch {
      return {};
    }
  }

  private async findStaffRecords(staffId: string, idToken: string) {
    return fsRunQuery<Record<string, any>>(
      {
        from: [{ collectionId: 'staffDutyAttendance' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'staffId' },
            op: 'EQUAL',
            value: { stringValue: staffId },
          },
        },
        limit: 40,
      },
      idToken
    ).catch(() => []);
  }

  public async checkInStaff(params: {
    staffUid: string;
    staffName: string;
    staffRole: 'owner' | 'manager' | 'receptionist' | 'trainer';
    designation?: string;
    photoURL?: string;
    shiftType?: string;
    notes?: string;
    verifiedMethod?: StaffAttendanceMethod;
    terminalLocation?: string;
    branchId?: string;
    idempotencyKey?: string;
    actorUid: string;
    actorName: string;
    actorRole: ServerActorRole;
    isManagementAction?: boolean;
    idToken: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const staffId = assertValidDocId(params.staffUid, 'staff uid');

    return this.withStaffLock(staffId, async () => {
      const config = await fetchServerStaffAttendanceConfig(params.idToken);
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const todayIso = formatIsoDateInTimezone(nowMs, config.timezone);

      const normalizedMethod = normalizeMethodForPolicy(params.verifiedMethod);
      if (
        !params.isManagementAction &&
        normalizedMethod !== 'owner_override' &&
        !config.permittedMethods.includes(normalizedMethod)
      ) {
        return {
          statusCode: 403,
          body: {
            success: false,
            errorCode: 'METHOD_NOT_PERMITTED',
            error: `Check-in method "${normalizedMethod}" is disabled in Staff Attendance Settings.`,
          },
        };
      }

      const deterministicId = params.idempotencyKey
        ? `sduty_k_${shortHash(`${staffId}:${params.idempotencyKey}`)}`
        : createId('sduty');

      if (params.idempotencyKey) {
        const existingIdem = await fsGetDoc<Record<string, any>>(
          'staffDutyAttendance',
          deterministicId,
          params.idToken
        ).catch(() => null);
        if (existingIdem) {
          return {
            statusCode: 200,
            body: {
              success: true,
              persistedInFirestore: true,
              idempotentReplay: true,
              action: 'in',
              record: mapStaffDutyDoc(existingIdem),
            },
          };
        }
      }

      const staffDocs = await this.findStaffRecords(staffId, params.idToken);
      const existingActive = staffDocs.find((doc) => {
        if (doc.data?.status !== 'on_duty') return false;
        const cMs = Date.parse(String(doc.data?.clockInIso || ''));
        if (!Number.isFinite(cMs) || cMs <= 0) return false;
        const docDate =
          typeof doc.data?.attendanceDateIso === 'string' && doc.data.attendanceDateIso
            ? doc.data.attendanceDateIso
            : formatIsoDateInTimezone(cMs, config.timezone);
        return docDate === todayIso;
      });

      if (existingActive) {
        return {
          statusCode: 409,
          body: {
            success: false,
            errorCode: 'ALREADY_CHECKED_IN',
            error: 'Duplicate check-in blocked: you are already checked in for today.',
            activeRecord: mapStaffDutyDoc(existingActive),
          },
        };
      }

      const profileSnap = await this.fetchStaffProfileSnapshot(staffId, params.idToken);
      const safeName =
        sanitizeShortText(params.staffName || profileSnap.name || 'Staff Member', 80) ||
        'Staff Member';
      const safeDesignation = sanitizeShortText(
        params.designation || profileSnap.designation || '',
        80
      );
      const safePhotoURL =
        params.photoURL && params.photoURL.length <= 950
          ? params.photoURL
          : profileSnap.photoURL;
      const safeShift =
        sanitizeShortText(params.shiftType || 'Standard Shift', 80) || 'Standard Shift';
      const safeNotes = params.notes?.trim() ? sanitizeShortText(params.notes, 240) : undefined;
      const safeBranch = sanitizeShortText(
        params.branchId || profileSnap.branchId || '',
        128
      );
      const resolvedLocation =
        sanitizeShortText(
          params.terminalLocation ||
            (normalizedMethod === 'qr_common'
              ? 'Common Entrance QR'
              : normalizedMethod === 'desk_manual'
              ? 'Front Desk Supervisor Terminal'
              : 'Staff Portal Terminal'),
          120
        ) || 'Staff Portal Terminal';

      const metrics = computePunctualityMetrics({
        clockInMs: nowMs,
        config,
      });

      const auditId = createId('saud');
      const createPayload = stripUndefinedFields({
        recordId: deterministicId,
        staffId,
        staffName: safeName,
        role: profileSnap.role || params.staffRole,
        designation: safeDesignation || undefined,
        photoURL: safePhotoURL || undefined,
        attendanceDateIso: metrics.attendanceDateIso,
        clockInIso: nowIso,
        originalClockInIso: nowIso,
        shiftType: safeShift,
        status: 'on_duty',
        lateMinutes: metrics.lateMinutes,
        isLate: metrics.isLate,
        isCorrected: false,
        notes: safeNotes,
        verifiedMethod: normalizedMethod,
        terminalLocation: resolvedLocation,
        branchId: safeBranch || undefined,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
        updatedAt: SERVER_TIMESTAMP,
      });

      const auditPayload = stripUndefinedFields({
        auditId,
        recordId: deterministicId,
        staffId,
        staffName: safeName,
        action: normalizedMethod === 'qr_common' ? 'qr_check_in' : 'check_in',
        performedByUid: params.actorUid,
        performedByName: sanitizeShortText(params.actorName, 80) || safeName,
        performedByRole: params.actorRole,
        afterStatus: 'on_duty',
        afterClockInIso: nowIso,
        reason: safeNotes || (metrics.isLate ? `Checked in (${metrics.lateMinutes}m late)` : 'Shift check-in'),
        method: normalizedMethod,
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      });

      await fsCommit(
        [
          buildSetWrite('staffDutyAttendance', deterministicId, createPayload, { exists: false }),
          buildSetWrite('staffAttendanceAudit', auditId, auditPayload, { exists: false }),
        ],
        params.idToken
      );

      const record = mapStaffDutyDoc({ id: deterministicId, data: createPayload });
      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          action: 'in',
          record,
          auditRecord: { ...auditPayload, createdAt: undefined },
        },
      };
    });
  }

  public async checkOutStaff(params: {
    staffUid: string;
    recordId?: string;
    notes?: string;
    verifiedMethod?: StaffAttendanceMethod;
    actorUid: string;
    actorName: string;
    actorRole: ServerActorRole;
    idToken: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const staffId = assertValidDocId(params.staffUid, 'staff uid');

    return this.withStaffLock(staffId, async () => {
      const config = await fetchServerStaffAttendanceConfig(params.idToken);
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      let targetDoc: { id: string; data: Record<string, any>; updateTime?: string } | null = null;
      if (params.recordId) {
        const direct = await fsGetDoc<Record<string, any>>(
          'staffDutyAttendance',
          assertValidDocId(params.recordId, 'recordId'),
          params.idToken
        ).catch(() => null);
        if (direct && direct.data?.staffId === staffId && direct.data?.status === 'on_duty') {
          targetDoc = direct;
        }
      }

      if (!targetDoc) {
        const staffDocs = await this.findStaffRecords(staffId, params.idToken);
        const onDutyDocs = staffDocs
          .filter((d) => d.data?.status === 'on_duty')
          .sort((a, b) => {
            const ams = Date.parse(String(a.data?.clockInIso || '')) || 0;
            const bms = Date.parse(String(b.data?.clockInIso || '')) || 0;
            return bms - ams;
          });
        if (onDutyDocs.length > 0) {
          targetDoc = onDutyDocs[0];
        }
      }

      if (!targetDoc) {
        return {
          statusCode: 400,
          body: {
            success: false,
            errorCode: 'NO_ACTIVE_CHECKIN',
            error: 'Invalid check-out blocked: no active check-in session found to check out from.',
          },
        };
      }

      const existing = mapStaffDutyDoc(targetDoc);
      const clockInMs = Date.parse(existing.clockInIso);
      const metrics = computePunctualityMetrics({
        clockInMs: Number.isFinite(clockInMs) ? clockInMs : nowMs,
        clockOutMs: nowMs,
        config,
      });

      const mergedNotes = params.notes?.trim()
        ? sanitizeShortText(
            existing.notes ? `${existing.notes} · ${params.notes.trim()}` : params.notes.trim(),
            240
          )
        : undefined;

      const updateFields: Record<string, unknown> = {
        status: 'completed',
        clockOutIso: nowIso,
        workingMinutes: metrics.workingMinutes ?? 0,
        earlyDepartureMinutes: metrics.earlyDepartureMinutes ?? 0,
        isEarlyDeparture: metrics.isEarlyDeparture ?? false,
        updatedAtIso: nowIso,
        updatedAt: SERVER_TIMESTAMP,
      };
      if (!existing.originalClockOutIso) {
        updateFields.originalClockOutIso = nowIso;
      }
      if (mergedNotes !== undefined) {
        updateFields.notes = mergedNotes;
      }

      const normalizedMethod = normalizeMethodForPolicy(params.verifiedMethod);
      const auditId = createId('saud');
      const auditPayload = stripUndefinedFields({
        auditId,
        recordId: existing.recordId,
        staffId,
        staffName: existing.staffName,
        action: normalizedMethod === 'qr_common' ? 'qr_check_out' : 'check_out',
        performedByUid: params.actorUid,
        performedByName: sanitizeShortText(params.actorName, 80) || existing.staffName,
        performedByRole: params.actorRole,
        beforeStatus: existing.status,
        afterStatus: 'completed',
        beforeClockInIso: existing.clockInIso,
        afterClockInIso: existing.clockInIso,
        afterClockOutIso: nowIso,
        reason: params.notes?.trim() ? sanitizeShortText(params.notes, 240) : 'Shift check-out',
        method: normalizedMethod,
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      });

      await fsCommit(
        [
          buildUpdateWrite(
            'staffDutyAttendance',
            existing.recordId,
            updateFields,
            targetDoc.updateTime ? { updateTime: targetDoc.updateTime } : undefined
          ),
          buildSetWrite('staffAttendanceAudit', auditId, auditPayload, { exists: false }),
        ],
        params.idToken
      );

      const updatedRecord = {
        ...existing,
        status: 'completed' as const,
        clockOutIso: nowIso,
        originalClockOutIso: existing.originalClockOutIso || nowIso,
        workingMinutes: metrics.workingMinutes ?? 0,
        earlyDepartureMinutes: metrics.earlyDepartureMinutes ?? 0,
        isEarlyDeparture: metrics.isEarlyDeparture ?? false,
        notes: mergedNotes ?? existing.notes,
        updatedAtIso: nowIso,
        updatedAtMs: nowMs,
      };

      return {
        statusCode: 200,
        body: {
          success: true,
          persistedInFirestore: true,
          action: 'out',
          record: updatedRecord,
          auditRecord: { ...auditPayload, createdAt: undefined },
        },
      };
    });
  }

  public async toggleStaffAttendance(params: {
    staffUid: string;
    staffName: string;
    staffRole: 'owner' | 'manager' | 'receptionist' | 'trainer';
    shiftType?: string;
    notes?: string;
    verifiedMethod?: StaffAttendanceMethod;
    terminalLocation?: string;
    branchId?: string;
    idempotencyKey?: string;
    actorUid: string;
    actorName: string;
    actorRole: ServerActorRole;
    isManagementAction?: boolean;
    idToken: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const staffId = assertValidDocId(params.staffUid, 'staff uid');
    const config = await fetchServerStaffAttendanceConfig(params.idToken);
    const todayIso = formatIsoDateInTimezone(Date.now(), config.timezone);
    const staffDocs = await this.findStaffRecords(staffId, params.idToken);

    const activeToday = staffDocs.find((doc) => {
      if (doc.data?.status !== 'on_duty') return false;
      const cMs = Date.parse(String(doc.data?.clockInIso || ''));
      if (!Number.isFinite(cMs) || cMs <= 0) return false;
      const docDate =
        typeof doc.data?.attendanceDateIso === 'string' && doc.data.attendanceDateIso
          ? doc.data.attendanceDateIso
          : formatIsoDateInTimezone(cMs, config.timezone);
      return docDate === todayIso;
    });

    if (activeToday) {
      return this.checkOutStaff({
        staffUid: staffId,
        recordId: activeToday.id,
        notes: params.notes,
        verifiedMethod: params.verifiedMethod,
        actorUid: params.actorUid,
        actorName: params.actorName,
        actorRole: params.actorRole,
        idToken: params.idToken,
      });
    }

    return this.checkInStaff({
      staffUid: staffId,
      staffName: params.staffName,
      staffRole: params.staffRole,
      shiftType: params.shiftType,
      notes: params.notes,
      verifiedMethod: params.verifiedMethod,
      terminalLocation: params.terminalLocation,
      branchId: params.branchId,
      idempotencyKey: params.idempotencyKey,
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      isManagementAction: params.isManagementAction,
      idToken: params.idToken,
    });
  }

  public async submitCorrectionRequest(params: {
    staffUid: string;
    staffName: string;
    staffRole: 'owner' | 'manager' | 'receptionist' | 'trainer';
    recordId?: string;
    attendanceDateIso: string;
    requestType: StaffAttendanceCorrectionType;
    requestedClockInIso?: string;
    requestedClockOutIso?: string;
    reason: string;
    branchId?: string;
    idToken: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const staffId = assertValidDocId(params.staffUid, 'staff uid');
    const config = await fetchServerStaffAttendanceConfig(params.idToken);

    if (!config.allowStaffCorrectionRequests && params.staffRole !== 'owner') {
      return {
        statusCode: 403,
        body: {
          success: false,
          errorCode: 'CORRECTIONS_DISABLED',
          error: 'Staff correction requests are currently disabled by the Gym Owner.',
        },
      };
    }

    const safeReason = sanitizeShortText(params.reason, 400);
    if (!safeReason || safeReason.length < 5) {
      return {
        statusCode: 400,
        body: {
          success: false,
          errorCode: 'REASON_REQUIRED',
          error: 'Please enter a clear correction reason (minimum 5 characters).',
        },
      };
    }

    if (!isValidIsoDate(params.attendanceDateIso)) {
      return {
        statusCode: 400,
        body: {
          success: false,
          errorCode: 'INVALID_DATE',
          error: 'Valid attendance date (YYYY-MM-DD) is required.',
        },
      };
    }

    let originalClockInIso: string | undefined;
    let originalClockOutIso: string | undefined;
    let linkedRecordId: string | undefined;

    if (params.recordId) {
      const targetDoc = await fsGetDoc<Record<string, any>>(
        'staffDutyAttendance',
        assertValidDocId(params.recordId, 'recordId'),
        params.idToken
      ).catch(() => null);
      if (targetDoc && targetDoc.data?.staffId === staffId) {
        linkedRecordId = targetDoc.id;
        originalClockInIso =
          typeof targetDoc.data.originalClockInIso === 'string'
            ? targetDoc.data.originalClockInIso
            : typeof targetDoc.data.clockInIso === 'string'
            ? targetDoc.data.clockInIso
            : undefined;
        originalClockOutIso =
          typeof targetDoc.data.originalClockOutIso === 'string'
            ? targetDoc.data.originalClockOutIso
            : typeof targetDoc.data.clockOutIso === 'string'
            ? targetDoc.data.clockOutIso
            : undefined;
      }
    }

    const nowIso = new Date().toISOString();
    const correctionId = createId('scorr');
    const auditId = createId('saud');
    const safeName = sanitizeShortText(params.staffName || 'Staff Member', 80) || 'Staff Member';

    const correctionDoc = stripUndefinedFields({
      correctionId,
      staffId,
      staffName: safeName,
      staffRole: params.staffRole,
      recordId: linkedRecordId,
      attendanceDateIso: params.attendanceDateIso,
      requestType: params.requestType,
      requestedClockInIso: params.requestedClockInIso
        ? sanitizeShortText(params.requestedClockInIso, 40)
        : undefined,
      requestedClockOutIso: params.requestedClockOutIso
        ? sanitizeShortText(params.requestedClockOutIso, 40)
        : undefined,
      originalClockInIso,
      originalClockOutIso,
      reason: safeReason,
      status: 'pending',
      branchId: params.branchId ? sanitizeShortText(params.branchId, 128) : undefined,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      createdAt: SERVER_TIMESTAMP,
      updatedAt: SERVER_TIMESTAMP,
    });

    const auditDoc = stripUndefinedFields({
      auditId,
      recordId: linkedRecordId,
      correctionId,
      staffId,
      staffName: safeName,
      action: 'correction_requested',
      performedByUid: staffId,
      performedByName: safeName,
      performedByRole: params.staffRole,
      beforeClockInIso: originalClockInIso,
      afterClockInIso: correctionDoc.requestedClockInIso,
      beforeClockOutIso: originalClockOutIso,
      afterClockOutIso: correctionDoc.requestedClockOutIso,
      reason: safeReason,
      createdAtIso: nowIso,
      createdAt: SERVER_TIMESTAMP,
    });

    await fsCommit(
      [
        buildSetWrite('staffAttendanceCorrections', correctionId, correctionDoc, { exists: false }),
        buildSetWrite('staffAttendanceAudit', auditId, auditDoc, { exists: false }),
      ],
      params.idToken
    );

    return {
      statusCode: 200,
      body: {
        success: true,
        correction: { ...correctionDoc, createdAt: undefined, updatedAt: undefined },
        auditRecord: { ...auditDoc, createdAt: undefined },
      },
    };
  }

  public async reviewCorrectionRequest(params: {
    correctionId: string;
    decision: 'approved' | 'rejected';
    reviewNote?: string;
    overrideClockInIso?: string;
    overrideClockOutIso?: string;
    actorUid: string;
    actorName: string;
    actorRole: ServerActorRole;
    idToken: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const correctionId = assertValidDocId(params.correctionId, 'correctionId');
    const correctionSnap = await fsGetDoc<Record<string, any>>(
      'staffAttendanceCorrections',
      correctionId,
      params.idToken
    );

    if (!correctionSnap) {
      return {
        statusCode: 404,
        body: {
          success: false,
          errorCode: 'CORRECTION_NOT_FOUND',
          error: 'Correction request not found.',
        },
      };
    }

    const reqData = correctionSnap.data || {};
    if (reqData.status !== 'pending') {
      return {
        statusCode: 409,
        body: {
          success: false,
          errorCode: 'ALREADY_REVIEWED',
          error: `This correction request has already been ${reqData.status}.`,
        },
      };
    }

    const staffId = String(reqData.staffId || '');
    return this.withStaffLock(staffId, async () => {
      const config = await fetchServerStaffAttendanceConfig(params.idToken);
      const nowIso = new Date().toISOString();
      const safeActorName = sanitizeShortText(params.actorName, 80) || params.actorRole;
      const safeReviewNote = sanitizeShortText(
        params.reviewNote || (params.decision === 'approved' ? 'Approved by management' : 'Rejected'),
        400
      );

      const writes: any[] = [
        buildUpdateWrite(
          'staffAttendanceCorrections',
          correctionId,
          stripUndefinedFields({
            status: params.decision,
            reviewedByUid: params.actorUid,
            reviewedByName: safeActorName,
            reviewedByRole: params.actorRole,
            reviewedAtIso: nowIso,
            reviewNote: safeReviewNote,
            updatedAtIso: nowIso,
            updatedAt: SERVER_TIMESTAMP,
          }),
          correctionSnap.updateTime ? { updateTime: correctionSnap.updateTime } : undefined
        ),
      ];

      let updatedDutyRecord: Record<string, any> | undefined;
      let beforeStatus: string | undefined;
      let beforeIn: string | undefined;
      let beforeOut: string | undefined;
      let afterIn: string | undefined;
      let afterOut: string | undefined;
      let targetRecordId = typeof reqData.recordId === 'string' ? reqData.recordId : undefined;

      if (params.decision === 'approved') {
        const finalClockInIso =
          sanitizeShortText(
            params.overrideClockInIso || reqData.requestedClockInIso || '',
            40
          ) || undefined;
        const finalClockOutIso =
          sanitizeShortText(
            params.overrideClockOutIso || reqData.requestedClockOutIso || '',
            40
          ) || undefined;

        const existingRecordSnap = targetRecordId
          ? await fsGetDoc<Record<string, any>>('staffDutyAttendance', targetRecordId, params.idToken).catch(
              () => null
            )
          : null;

        if (existingRecordSnap) {
          const prev = mapStaffDutyDoc(existingRecordSnap);
          beforeStatus = prev.status;
          beforeIn = prev.clockInIso;
          beforeOut = prev.clockOutIso;

          const resolvedInIso = finalClockInIso || prev.clockInIso;
          const resolvedOutIso = finalClockOutIso || prev.clockOutIso;
          afterIn = resolvedInIso;
          afterOut = resolvedOutIso;

          const inMs = Date.parse(resolvedInIso);
          const outMs = resolvedOutIso ? Date.parse(resolvedOutIso) : undefined;
          const metrics = computePunctualityMetrics({
            clockInMs: Number.isFinite(inMs) ? inMs : Date.now(),
            clockOutMs: outMs && Number.isFinite(outMs) ? outMs : undefined,
            config,
          });
          const nextStatus: 'on_duty' | 'completed' = resolvedOutIso ? 'completed' : 'on_duty';

          const patch: Record<string, unknown> = stripUndefinedFields({
            status: nextStatus,
            clockInIso: resolvedInIso,
            clockOutIso: resolvedOutIso,
            // Preserve originals permanently if not yet recorded
            originalClockInIso: prev.originalClockInIso || prev.clockInIso,
            originalClockOutIso: prev.originalClockOutIso || prev.clockOutIso,
            workingMinutes: metrics.workingMinutes,
            lateMinutes: reqData.requestType === 'late_excuse' ? 0 : metrics.lateMinutes,
            isLate: reqData.requestType === 'late_excuse' ? false : metrics.isLate,
            earlyDepartureMinutes: metrics.earlyDepartureMinutes,
            isEarlyDeparture: metrics.isEarlyDeparture,
            isCorrected: true,
            correctedByUid: params.actorUid,
            correctedByName: safeActorName,
            correctedAtIso: nowIso,
            correctionReason: reqData.reason,
            updatedAtIso: nowIso,
            updatedAt: SERVER_TIMESTAMP,
          });

          writes.push(
            buildUpdateWrite(
              'staffDutyAttendance',
              prev.recordId,
              patch,
              existingRecordSnap.updateTime ? { updateTime: existingRecordSnap.updateTime } : undefined
            )
          );
          updatedDutyRecord = { ...prev, ...patch, updatedAt: undefined };
        } else {
          // Missed Check-In: create a new corrected attendance record while marking original baseline missing
          targetRecordId = createId('sduty');
          const resolvedInIso =
            finalClockInIso || `${reqData.attendanceDateIso}T09:00:00.000Z`;
          const resolvedOutIso = finalClockOutIso;
          afterIn = resolvedInIso;
          afterOut = resolvedOutIso;

          const inMs = Date.parse(resolvedInIso);
          const outMs = resolvedOutIso ? Date.parse(resolvedOutIso) : undefined;
          const metrics = computePunctualityMetrics({
            clockInMs: Number.isFinite(inMs) ? inMs : Date.now(),
            clockOutMs: outMs && Number.isFinite(outMs) ? outMs : undefined,
            config,
          });
          const profileSnap = await this.fetchStaffProfileSnapshot(staffId, params.idToken);

          const newRecordPayload = stripUndefinedFields({
            recordId: targetRecordId,
            staffId,
            staffName: String(reqData.staffName || profileSnap.name || 'Staff Member'),
            role: reqData.staffRole || profileSnap.role || 'receptionist',
            designation: profileSnap.designation,
            photoURL: profileSnap.photoURL,
            attendanceDateIso: String(reqData.attendanceDateIso || metrics.attendanceDateIso),
            clockInIso: resolvedInIso,
            clockOutIso: resolvedOutIso,
            shiftType: 'Corrected Shift',
            status: resolvedOutIso ? 'completed' : 'on_duty',
            workingMinutes: metrics.workingMinutes,
            lateMinutes: reqData.requestType === 'late_excuse' ? 0 : metrics.lateMinutes,
            isLate: reqData.requestType === 'late_excuse' ? false : metrics.isLate,
            earlyDepartureMinutes: metrics.earlyDepartureMinutes,
            isEarlyDeparture: metrics.isEarlyDeparture,
            isCorrected: true,
            correctedByUid: params.actorUid,
            correctedByName: safeActorName,
            correctedAtIso: nowIso,
            correctionReason: String(reqData.reason || 'Approved missed check-in correction'),
            notes: safeReviewNote,
            verifiedMethod: 'owner_override',
            terminalLocation: 'Approved Attendance Correction',
            branchId: reqData.branchId || profileSnap.branchId,
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
            createdAt: SERVER_TIMESTAMP,
            updatedAt: SERVER_TIMESTAMP,
          });

          writes.push(
            buildSetWrite('staffDutyAttendance', targetRecordId, newRecordPayload, { exists: false })
          );
          updatedDutyRecord = mapStaffDutyDoc({ id: targetRecordId, data: newRecordPayload });
        }
      }

      const auditId = createId('saud');
      const auditDoc = stripUndefinedFields({
        auditId,
        recordId: targetRecordId,
        correctionId,
        staffId,
        staffName: String(reqData.staffName || 'Staff Member'),
        action: params.decision === 'approved' ? 'correction_approved' : 'correction_rejected',
        performedByUid: params.actorUid,
        performedByName: safeActorName,
        performedByRole: params.actorRole,
        beforeStatus,
        afterStatus: updatedDutyRecord?.status,
        beforeClockInIso: beforeIn || reqData.originalClockInIso,
        afterClockInIso: afterIn,
        beforeClockOutIso: beforeOut || reqData.originalClockOutIso,
        afterClockOutIso: afterOut,
        reason: `${reqData.reason}${safeReviewNote ? ` — Review: ${safeReviewNote}` : ''}`.slice(0, 400),
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      });

      writes.push(buildSetWrite('staffAttendanceAudit', auditId, auditDoc, { exists: false }));

      await fsCommit(writes, params.idToken);

      return {
        statusCode: 200,
        body: {
          success: true,
          decision: params.decision,
          correctionId,
          record: updatedDutyRecord,
          auditRecord: { ...auditDoc, createdAt: undefined },
        },
      };
    });
  }

  public async manualAdjustAttendance(params: {
    recordId: string;
    status?: 'on_duty' | 'completed' | 'missed_checkout';
    clockInIso?: string;
    clockOutIso?: string;
    notes?: string;
    reason: string;
    actorUid: string;
    actorName: string;
    actorRole: ServerActorRole;
    idToken: string;
  }): Promise<{ statusCode: number; body: Record<string, any> }> {
    const recordId = assertValidDocId(params.recordId, 'recordId');
    const safeReason = sanitizeShortText(params.reason, 400);
    if (!safeReason || safeReason.length < 3) {
      return {
        statusCode: 400,
        body: {
          success: false,
          errorCode: 'REASON_REQUIRED',
          error: 'An audit reason is required whenever adjusting a staff attendance record.',
        },
      };
    }

    const existingSnap = await fsGetDoc<Record<string, any>>(
      'staffDutyAttendance',
      recordId,
      params.idToken
    );
    if (!existingSnap) {
      return {
        statusCode: 404,
        body: {
          success: false,
          errorCode: 'RECORD_NOT_FOUND',
          error: 'Staff attendance record not found.',
        },
      };
    }

    const prev = mapStaffDutyDoc(existingSnap);
    return this.withStaffLock(prev.staffId, async () => {
      const config = await fetchServerStaffAttendanceConfig(params.idToken);
      const nowIso = new Date().toISOString();
      const safeActorName = sanitizeShortText(params.actorName, 80) || params.actorRole;

      const nextClockInIso = params.clockInIso ? sanitizeShortText(params.clockInIso, 40) : prev.clockInIso;
      const nextClockOutIso = params.clockOutIso
        ? sanitizeShortText(params.clockOutIso, 40)
        : prev.clockOutIso;

      const inMs = Date.parse(nextClockInIso);
      const outMs = nextClockOutIso ? Date.parse(nextClockOutIso) : undefined;
      if (!Number.isFinite(inMs) || (outMs !== undefined && (!Number.isFinite(outMs) || outMs < inMs))) {
        return {
          statusCode: 400,
          body: {
            success: false,
            errorCode: 'INVALID_TIMESTAMPS',
            error: 'Check-out time cannot be earlier than check-in time.',
          },
        };
      }

      const nextStatus: 'on_duty' | 'completed' | 'missed_checkout' =
        params.status === 'missed_checkout'
          ? 'missed_checkout'
          : params.status === 'completed' || Boolean(nextClockOutIso)
          ? 'completed'
          : 'on_duty';

      const metrics = computePunctualityMetrics({
        clockInMs: inMs,
        clockOutMs: nextStatus === 'completed' ? outMs : undefined,
        config,
      });

      const patch = stripUndefinedFields({
        status: nextStatus,
        clockInIso: nextClockInIso,
        clockOutIso: nextStatus === 'missed_checkout' ? undefined : nextClockOutIso,
        originalClockInIso: prev.originalClockInIso || prev.clockInIso,
        originalClockOutIso: prev.originalClockOutIso || prev.clockOutIso,
        workingMinutes: nextStatus === 'completed' ? metrics.workingMinutes : prev.workingMinutes,
        lateMinutes: metrics.lateMinutes,
        isLate: metrics.isLate,
        earlyDepartureMinutes:
          nextStatus === 'completed' ? metrics.earlyDepartureMinutes : prev.earlyDepartureMinutes,
        isEarlyDeparture:
          nextStatus === 'completed' ? metrics.isEarlyDeparture : prev.isEarlyDeparture,
        isCorrected: true,
        correctedByUid: params.actorUid,
        correctedByName: safeActorName,
        correctedAtIso: nowIso,
        correctionReason: safeReason,
        notes: params.notes !== undefined ? sanitizeShortText(params.notes, 240) : prev.notes,
        updatedAtIso: nowIso,
        updatedAt: SERVER_TIMESTAMP,
      });

      const auditId = createId('saud');
      const auditDoc = stripUndefinedFields({
        auditId,
        recordId: prev.recordId,
        staffId: prev.staffId,
        staffName: prev.staffName,
        action:
          nextStatus === 'missed_checkout' ? 'marked_missed_checkout' : 'manual_adjustment',
        performedByUid: params.actorUid,
        performedByName: safeActorName,
        performedByRole: params.actorRole,
        beforeStatus: prev.status,
        afterStatus: nextStatus,
        beforeClockInIso: prev.clockInIso,
        afterClockInIso: nextClockInIso,
        beforeClockOutIso: prev.clockOutIso,
        afterClockOutIso: nextStatus === 'missed_checkout' ? undefined : nextClockOutIso,
        reason: safeReason,
        createdAtIso: nowIso,
        createdAt: SERVER_TIMESTAMP,
      });

      await fsCommit(
        [
          buildUpdateWrite(
            'staffDutyAttendance',
            prev.recordId,
            patch,
            existingSnap.updateTime ? { updateTime: existingSnap.updateTime } : undefined
          ),
          buildSetWrite('staffAttendanceAudit', auditId, auditDoc, { exists: false }),
        ],
        params.idToken
      );

      return {
        statusCode: 200,
        body: {
          success: true,
          record: { ...prev, ...patch, updatedAt: undefined },
          auditRecord: { ...auditDoc, createdAt: undefined },
        },
      };
    });
  }
}

export const staffAttendanceEngine = new StaffAttendanceEngine();
