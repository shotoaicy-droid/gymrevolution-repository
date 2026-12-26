/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { auth } from './firebase';
import {
  StaffAttendanceAuditRecord,
  StaffAttendanceCorrectionRequest,
  StaffAttendanceCorrectionType,
  StaffAttendanceMethod,
  StaffAttendanceSettingsConfig,
  StaffDutyAttendanceRecord,
  StaffPortalRole,
  StaffRoleRecord,
  WeekdayKey,
} from '../types/platform';
import { DEFAULT_GYM_TIMEZONE, formatIsoDateInTimezoneClient } from './membershipLifecycleService';
import { deduplicateStaffRoster, getStaffPortalRoleNormalized, isStaffAccountActive } from './staffManagementUtils';

export const DEFAULT_STAFF_ATTENDANCE_SETTINGS: StaffAttendanceSettingsConfig = {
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
  updatedBy: 'system',
};

export function normalizeStaffAttendanceSettings(
  raw?: Partial<StaffAttendanceSettingsConfig> | null
): StaffAttendanceSettingsConfig {
  const d = raw || {};
  const methods = Array.isArray(d.permittedMethods)
    ? d.permittedMethods.filter(
        (m): m is 'qr_common' | 'self_portal' | 'desk_manual' =>
          m === 'qr_common' || m === 'self_portal' || m === 'desk_manual'
      )
    : [];

  return {
    settingId: 'staffAttendanceConfig',
    reportingTime:
      typeof d.reportingTime === 'string' && /^\d{1,2}:\d{2}$/.test(d.reportingTime)
        ? d.reportingTime
        : DEFAULT_STAFF_ATTENDANCE_SETTINGS.reportingTime,
    operatingStartTime:
      typeof d.operatingStartTime === 'string' && /^\d{1,2}:\d{2}$/.test(d.operatingStartTime)
        ? d.operatingStartTime
        : DEFAULT_STAFF_ATTENDANCE_SETTINGS.operatingStartTime,
    operatingEndTime:
      typeof d.operatingEndTime === 'string' && /^\d{1,2}:\d{2}$/.test(d.operatingEndTime)
        ? d.operatingEndTime
        : DEFAULT_STAFF_ATTENDANCE_SETTINGS.operatingEndTime,
    lateThresholdMinutes:
      typeof d.lateThresholdMinutes === 'number' && Number.isFinite(d.lateThresholdMinutes)
        ? Math.max(0, Math.min(180, Math.round(d.lateThresholdMinutes)))
        : DEFAULT_STAFF_ATTENDANCE_SETTINGS.lateThresholdMinutes,
    expectedWorkingMinutes:
      typeof d.expectedWorkingMinutes === 'number' && Number.isFinite(d.expectedWorkingMinutes)
        ? Math.max(60, Math.min(960, Math.round(d.expectedWorkingMinutes)))
        : DEFAULT_STAFF_ATTENDANCE_SETTINGS.expectedWorkingMinutes,
    allowStaffCorrectionRequests:
      typeof d.allowStaffCorrectionRequests === 'boolean'
        ? d.allowStaffCorrectionRequests
        : DEFAULT_STAFF_ATTENDANCE_SETTINGS.allowStaffCorrectionRequests,
    requireCorrectionReason:
      typeof d.requireCorrectionReason === 'boolean'
        ? d.requireCorrectionReason
        : DEFAULT_STAFF_ATTENDANCE_SETTINGS.requireCorrectionReason,
    autoMarkMissedCheckoutHours:
      typeof d.autoMarkMissedCheckoutHours === 'number' && Number.isFinite(d.autoMarkMissedCheckoutHours)
        ? Math.max(6, Math.min(24, Math.round(d.autoMarkMissedCheckoutHours)))
        : DEFAULT_STAFF_ATTENDANCE_SETTINGS.autoMarkMissedCheckoutHours,
    permittedMethods: methods.length > 0 ? methods : [...DEFAULT_STAFF_ATTENDANCE_SETTINGS.permittedMethods],
    updatedBy: typeof d.updatedBy === 'string' && d.updatedBy ? d.updatedBy : 'system',
    updatedByName: typeof d.updatedByName === 'string' ? d.updatedByName : undefined,
    updatedAtIso: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : undefined,
  };
}

export function getStaffAttendanceMethodLabel(method?: StaffAttendanceMethod): string {
  switch (method) {
    case 'qr_common':
    case 'staff_qr_scan':
      return 'Common QR';
    case 'self_portal':
      return 'Staff Portal';
    case 'desk_manual':
    case 'manual_terminal':
      return 'Desk Supervisor';
    case 'owner_override':
      return 'Correction / Override';
    default:
      return 'Staff Portal';
  }
}

export function getCorrectionTypeLabel(type: StaffAttendanceCorrectionType): string {
  switch (type) {
    case 'missed_checkin':
      return 'Missed Check-In';
    case 'missed_checkout':
      return 'Missed Check-Out';
    case 'time_adjustment':
      return 'Time Adjustment';
    case 'late_excuse':
      return 'Late Excuse';
    case 'status_correction':
      return 'Status Correction';
  }
}

export function formatMinutesToDuration(minutes?: number): string {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) return '—';
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatAttendanceTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getDutyRecordDateIso(
  rec: Pick<StaffDutyAttendanceRecord, 'attendanceDateIso' | 'clockInIso'>,
  timezone = DEFAULT_GYM_TIMEZONE
): string {
  if (rec.attendanceDateIso && /^\d{4}-\d{2}-\d{2}$/.test(rec.attendanceDateIso)) {
    return rec.attendanceDateIso;
  }
  const ms = Date.parse(rec.clockInIso);
  if (!Number.isFinite(ms)) return rec.clockInIso.slice(0, 10);
  return formatIsoDateInTimezoneClient(ms, timezone);
}

function parseClockMinutes(clockStr: string | undefined, fallback: number): number {
  if (!clockStr) return fallback;
  const m = clockStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return fallback;
  return hh * 60 + mm;
}

function getLocalClockMinutes(tsMs: number, timeZone = DEFAULT_GYM_TIMEZONE): number {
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
    return (h % 24) * 60 + m;
  } catch {
    const d = new Date(tsMs);
    return d.getHours() * 60 + d.getMinutes();
  }
}

export interface EvaluatedDutyMetrics {
  dateIso: string;
  workingMinutes: number | undefined;
  lateMinutes: number;
  isLate: boolean;
  earlyDepartureMinutes: number;
  isEarlyDeparture: boolean;
  isIncompleteCheckout: boolean;
}

export function evaluateDutyRecordMetrics(
  rec: StaffDutyAttendanceRecord,
  settings: StaffAttendanceSettingsConfig,
  nowMs = Date.now(),
  timezone = DEFAULT_GYM_TIMEZONE
): EvaluatedDutyMetrics {
  const dateIso = getDutyRecordDateIso(rec, timezone);
  const todayIso = formatIsoDateInTimezoneClient(nowMs, timezone);
  const inMs = Date.parse(rec.clockInIso);

  const reportingMins = parseClockMinutes(settings.reportingTime, 360);
  const clockInMins = Number.isFinite(inMs) ? getLocalClockMinutes(inMs, timezone) : reportingMins;
  const computedLateDiff = clockInMins - reportingMins;
  const lateMinutes =
    typeof rec.lateMinutes === 'number'
      ? rec.lateMinutes
      : computedLateDiff > settings.lateThresholdMinutes
      ? computedLateDiff
      : 0;
  const isLate = typeof rec.isLate === 'boolean' ? rec.isLate : lateMinutes > 0;

  let workingMinutes: number | undefined =
    typeof rec.workingMinutes === 'number' ? rec.workingMinutes : undefined;

  if (workingMinutes === undefined && Number.isFinite(inMs)) {
    if (rec.clockOutIso) {
      const outMs = Date.parse(rec.clockOutIso);
      if (Number.isFinite(outMs) && outMs >= inMs) {
        workingMinutes = Math.round((outMs - inMs) / 60_000);
      }
    } else if (rec.status === 'on_duty' && dateIso === todayIso) {
      workingMinutes = Math.max(0, Math.round((nowMs - inMs) / 60_000));
    }
  }

  let earlyDepartureMinutes = typeof rec.earlyDepartureMinutes === 'number' ? rec.earlyDepartureMinutes : 0;
  let isEarlyDeparture = typeof rec.isEarlyDeparture === 'boolean' ? rec.isEarlyDeparture : false;
  if (
    rec.status === 'completed' &&
    typeof workingMinutes === 'number' &&
    rec.isEarlyDeparture === undefined
  ) {
    const shortfall = settings.expectedWorkingMinutes - workingMinutes;
    earlyDepartureMinutes = shortfall > 0 ? shortfall : 0;
    isEarlyDeparture = shortfall > 15;
  }

  const maxOpenMs = settings.autoMarkMissedCheckoutHours * 3600_000;
  const isIncompleteCheckout =
    rec.status === 'missed_checkout' ||
    (rec.status === 'on_duty' &&
      (dateIso < todayIso || (Number.isFinite(inMs) && nowMs - inMs >= maxOpenMs)));

  return {
    dateIso,
    workingMinutes,
    lateMinutes,
    isLate,
    earlyDepartureMinutes,
    isEarlyDeparture,
    isIncompleteCheckout,
  };
}

export type TodayDirectoryStatus = 'checked_in' | 'checked_out' | 'incomplete' | 'absent';

export interface StaffTodayDirectoryRow {
  staffUid: string;
  staffName: string;
  email: string;
  photoURL?: string;
  role: StaffPortalRole;
  designation: string;
  status: TodayDirectoryStatus;
  isLate: boolean;
  lateMinutes: number;
  isEarlyDeparture: boolean;
  earlyDepartureMinutes: number;
  clockInIso?: string;
  clockOutIso?: string;
  workingMinutes?: number;
  method?: StaffAttendanceMethod;
  record?: StaffDutyAttendanceRecord;
  unclosedPriorRecord?: StaffDutyAttendanceRecord;
  isCorrected: boolean;
}

export interface StaffAttendanceException {
  id: string;
  kind: 'missed_checkout' | 'late_arrival' | 'pending_correction' | 'absent_staff';
  staffUid: string;
  staffName: string;
  staffRole: StaffPortalRole;
  title: string;
  detail: string;
  recordId?: string;
  correctionId?: string;
  severity: 'high' | 'medium';
}

export interface TodayStaffAttendanceOverview {
  todayIso: string;
  totalStaff: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  checkedInCount: number;
  checkedOutCount: number;
  incompleteCount: number;
  totalWorkingMinutes: number;
  pendingCorrectionsCount: number;
  rows: StaffTodayDirectoryRow[];
  recentActivity: StaffDutyAttendanceRecord[];
  exceptions: StaffAttendanceException[];
}

export function buildTodayStaffAttendanceOverview(params: {
  staffRoles: StaffRoleRecord[];
  staffDutyRecords: StaffDutyAttendanceRecord[];
  corrections: StaffAttendanceCorrectionRequest[];
  settings: StaffAttendanceSettingsConfig;
  nowMs?: number;
  timezone?: string;
}): TodayStaffAttendanceOverview {
  const nowMs = params.nowMs ?? Date.now();
  const timezone = params.timezone || DEFAULT_GYM_TIMEZONE;
  const todayIso = formatIsoDateInTimezoneClient(nowMs, timezone);
  const activeRoster = deduplicateStaffRoster(params.staffRoles).filter((s) =>
    isStaffAccountActive(s)
  );

  // Include any staff found in duty records even if missing from staffRoles
  const seenUids = new Set(activeRoster.map((s) => s.uid));
  const syntheticRoster: StaffRoleRecord[] = [...activeRoster];
  for (const rec of params.staffDutyRecords) {
    if (getDutyRecordDateIso(rec, timezone) === todayIso && !seenUids.has(rec.staffId)) {
      seenUids.add(rec.staffId);
      syntheticRoster.push({
        uid: rec.staffId,
        displayName: rec.staffName,
        email: '',
        role: rec.role,
        active: true,
        specialty: rec.designation,
        photoURL: rec.photoURL,
      });
    }
  }

  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;
  let checkedInCount = 0;
  let checkedOutCount = 0;
  let incompleteCount = 0;
  let totalWorkingMinutes = 0;

  const exceptions: StaffAttendanceException[] = [];
  const rows: StaffTodayDirectoryRow[] = [];

  for (const staff of syntheticRoster) {
    const normalizedRole = getStaffPortalRoleNormalized(staff.role);
    const staffRecs = params.staffDutyRecords
      .filter((r) => r.staffId === staff.uid)
      .sort((a, b) => b.clockInIso.localeCompare(a.clockInIso));

    const todaysRecs = staffRecs.filter(
      (r) => getDutyRecordDateIso(r, timezone) === todayIso
    );
    const latestToday = todaysRecs[0];
    const unclosedPrior = staffRecs.find((r) => {
      const dIso = getDutyRecordDateIso(r, timezone);
      return dIso < todayIso && (r.status === 'on_duty' || r.status === 'missed_checkout');
    });

    if (unclosedPrior) {
      exceptions.push({
        id: `exc_prior_${unclosedPrior.recordId}`,
        kind: 'missed_checkout',
        staffUid: staff.uid,
        staffName: staff.displayName,
        staffRole: normalizedRole,
        title: 'Missed Check-Out (Prior Day)',
        detail: `${staff.displayName} checked in on ${getDutyRecordDateIso(unclosedPrior, timezone)} at ${formatAttendanceTime(unclosedPrior.clockInIso)} without checking out.`,
        recordId: unclosedPrior.recordId,
        severity: 'high',
      });
    }

    if (!latestToday) {
      absentCount += 1;
      if (unclosedPrior) incompleteCount += 1;
      rows.push({
        staffUid: staff.uid,
        staffName: staff.displayName,
        email: staff.email,
        photoURL: staff.photoURL,
        role: normalizedRole,
        designation: staff.specialty || normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1),
        status: 'absent',
        isLate: false,
        lateMinutes: 0,
        isEarlyDeparture: false,
        earlyDepartureMinutes: 0,
        unclosedPriorRecord: unclosedPrior,
        isCorrected: false,
      });
      continue;
    }

    presentCount += 1;
    const metrics = evaluateDutyRecordMetrics(latestToday, params.settings, nowMs, timezone);
    let todayStatus: TodayDirectoryStatus = 'checked_out';

    if (metrics.isIncompleteCheckout) {
      todayStatus = 'incomplete';
      incompleteCount += 1;
      exceptions.push({
        id: `exc_open_${latestToday.recordId}`,
        kind: 'missed_checkout',
        staffUid: staff.uid,
        staffName: staff.displayName,
        staffRole: normalizedRole,
        title: 'Incomplete / Open Check-In',
        detail: `${staff.displayName} checked in at ${formatAttendanceTime(latestToday.clockInIso)} and requires check-out verification.`,
        recordId: latestToday.recordId,
        severity: 'high',
      });
    } else if (latestToday.status === 'on_duty') {
      todayStatus = 'checked_in';
      checkedInCount += 1;
    } else {
      todayStatus = 'checked_out';
      checkedOutCount += 1;
    }

    if (metrics.isLate) {
      lateCount += 1;
      exceptions.push({
        id: `exc_late_${latestToday.recordId}`,
        kind: 'late_arrival',
        staffUid: staff.uid,
        staffName: staff.displayName,
        staffRole: normalizedRole,
        title: `Late Arrival (+${metrics.lateMinutes}m)`,
        detail: `${staff.displayName} checked in at ${formatAttendanceTime(latestToday.clockInIso)} (Reporting: ${params.settings.reportingTime}).`,
        recordId: latestToday.recordId,
        severity: 'medium',
      });
    }

    const totalForStaffToday = todaysRecs.reduce((acc, r) => {
      const m = evaluateDutyRecordMetrics(r, params.settings, nowMs, timezone);
      return acc + (m.workingMinutes || 0);
    }, 0);
    totalWorkingMinutes += totalForStaffToday;

    rows.push({
      staffUid: staff.uid,
      staffName: staff.displayName,
      email: staff.email,
      photoURL: latestToday.photoURL || staff.photoURL,
      role: normalizedRole,
      designation:
        latestToday.designation ||
        staff.specialty ||
        normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1),
      status: todayStatus,
      isLate: metrics.isLate,
      lateMinutes: metrics.lateMinutes,
      isEarlyDeparture: metrics.isEarlyDeparture,
      earlyDepartureMinutes: metrics.earlyDepartureMinutes,
      clockInIso: latestToday.clockInIso,
      clockOutIso: latestToday.clockOutIso,
      workingMinutes: totalForStaffToday,
      method: latestToday.verifiedMethod,
      record: latestToday,
      unclosedPriorRecord: unclosedPrior,
      isCorrected: Boolean(latestToday.isCorrected),
    });
  }

  const pendingCorrections = params.corrections.filter((c) => c.status === 'pending');
  for (const corr of pendingCorrections) {
    exceptions.push({
      id: `exc_corr_${corr.correctionId}`,
      kind: 'pending_correction',
      staffUid: corr.staffId,
      staffName: corr.staffName,
      staffRole: corr.staffRole,
      title: `Pending ${getCorrectionTypeLabel(corr.requestType)}`,
      detail: `${corr.staffName} (${corr.attendanceDateIso}): ${corr.reason}`,
      correctionId: corr.correctionId,
      recordId: corr.recordId,
      severity: 'high',
    });
  }

  const recentActivity = [...params.staffDutyRecords]
    .sort((a, b) => {
      const at = Date.parse(a.clockOutIso || a.clockInIso) || 0;
      const bt = Date.parse(b.clockOutIso || b.clockInIso) || 0;
      return bt - at;
    })
    .slice(0, 12);

  return {
    todayIso,
    totalStaff: syntheticRoster.length,
    presentCount,
    absentCount,
    lateCount,
    checkedInCount,
    checkedOutCount,
    incompleteCount,
    totalWorkingMinutes,
    pendingCorrectionsCount: pendingCorrections.length,
    rows,
    recentActivity,
    exceptions,
  };
}

export interface IndividualStaffHistorySummary {
  staffUid: string;
  staffName: string;
  startDateIso: string;
  endDateIso: string;
  expectedWorkingDays: number;
  presentDays: number;
  absentDays: number;
  lateArrivals: number;
  earlyDepartures: number;
  missedCheckouts: number;
  totalWorkingMinutes: number;
  averageWorkingMinutes: number;
  attendancePercentage: number;
  dailyRows: Array<{
    dateIso: string;
    record: StaffDutyAttendanceRecord;
    metrics: EvaluatedDutyMetrics;
  }>;
  weeklySummaries: Array<{
    weekLabel: string;
    presentDays: number;
    lateCount: number;
    missedCheckouts: number;
    totalWorkingMinutes: number;
  }>;
  monthlySummaries: Array<{
    monthKey: string;
    monthLabel: string;
    presentDays: number;
    lateCount: number;
    missedCheckouts: number;
    totalWorkingMinutes: number;
  }>;
}

function enumerateIsoDates(startIso: string, endIso: string): string[] {
  const start = new Date(`${startIso}T12:00:00Z`);
  const end = new Date(`${endIso}T12:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];
  const dates: string[] = [];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 370) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
}

function getWeekdayNameFromIso(dateIso: string): WeekdayKey {
  const d = new Date(`${dateIso}T12:00:00Z`);
  const names: WeekdayKey[] = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  return names[d.getUTCDay()];
}

export function computeIndividualStaffHistory(params: {
  staff: StaffRoleRecord;
  staffDutyRecords: StaffDutyAttendanceRecord[];
  settings: StaffAttendanceSettingsConfig;
  startDateIso: string;
  endDateIso: string;
  nowMs?: number;
  timezone?: string;
}): IndividualStaffHistorySummary {
  const nowMs = params.nowMs ?? Date.now();
  const timezone = params.timezone || DEFAULT_GYM_TIMEZONE;
  const scheduledDaysSet = new Set<WeekdayKey>(
    params.staff.weeklySchedule?.workingDays?.length
      ? params.staff.weeklySchedule.workingDays
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  );

  const rangeDates = enumerateIsoDates(params.startDateIso, params.endDateIso);
  const expectedWorkingDays = rangeDates.filter((d) =>
    scheduledDaysSet.has(getWeekdayNameFromIso(d))
  ).length;

  const filteredRecords = params.staffDutyRecords
    .filter((r) => {
      if (r.staffId !== params.staff.uid) return false;
      const dIso = getDutyRecordDateIso(r, timezone);
      return dIso >= params.startDateIso && dIso <= params.endDateIso;
    })
    .sort((a, b) => b.clockInIso.localeCompare(a.clockInIso));

  const presentDateSet = new Set<string>();
  let lateArrivals = 0;
  let earlyDepartures = 0;
  let missedCheckouts = 0;
  let totalWorkingMinutes = 0;

  const dailyRows: IndividualStaffHistorySummary['dailyRows'] = [];
  const weeklyMap = new Map<
    string,
    { presentDates: Set<string>; lateCount: number; missedCheckouts: number; totalWorkingMinutes: number }
  >();
  const monthlyMap = new Map<
    string,
    { presentDates: Set<string>; lateCount: number; missedCheckouts: number; totalWorkingMinutes: number }
  >();

  for (const rec of filteredRecords) {
    const metrics = evaluateDutyRecordMetrics(rec, params.settings, nowMs, timezone);
    dailyRows.push({ dateIso: metrics.dateIso, record: rec, metrics });
    presentDateSet.add(metrics.dateIso);

    if (metrics.isLate) lateArrivals += 1;
    if (metrics.isEarlyDeparture) earlyDepartures += 1;
    if (metrics.isIncompleteCheckout) missedCheckouts += 1;
    const mins = metrics.workingMinutes || 0;
    totalWorkingMinutes += mins;

    // Weekly bucket (Monday week start)
    const dt = new Date(`${metrics.dateIso}T12:00:00Z`);
    const dayOffset = (dt.getUTCDay() + 6) % 7;
    dt.setUTCDate(dt.getUTCDate() - dayOffset);
    const weekKey = `Week of ${dt.toISOString().slice(0, 10)}`;
    const wEntry = weeklyMap.get(weekKey) || {
      presentDates: new Set(),
      lateCount: 0,
      missedCheckouts: 0,
      totalWorkingMinutes: 0,
    };
    wEntry.presentDates.add(metrics.dateIso);
    if (metrics.isLate) wEntry.lateCount += 1;
    if (metrics.isIncompleteCheckout) wEntry.missedCheckouts += 1;
    wEntry.totalWorkingMinutes += mins;
    weeklyMap.set(weekKey, wEntry);

    const monthKey = metrics.dateIso.slice(0, 7);
    const mEntry = monthlyMap.get(monthKey) || {
      presentDates: new Set(),
      lateCount: 0,
      missedCheckouts: 0,
      totalWorkingMinutes: 0,
    };
    mEntry.presentDates.add(metrics.dateIso);
    if (metrics.isLate) mEntry.lateCount += 1;
    if (metrics.isIncompleteCheckout) mEntry.missedCheckouts += 1;
    mEntry.totalWorkingMinutes += mins;
    monthlyMap.set(monthKey, mEntry);
  }

  const presentDays = presentDateSet.size;
  const effectiveExpected = Math.max(expectedWorkingDays, presentDays, 1);
  const absentDays = Math.max(0, expectedWorkingDays - presentDays);
  const averageWorkingMinutes = presentDays > 0 ? Math.round(totalWorkingMinutes / presentDays) : 0;
  const attendancePercentage = Math.min(100, Math.round((presentDays / effectiveExpected) * 100));

  const weeklySummaries = Array.from(weeklyMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([weekLabel, v]) => ({
      weekLabel,
      presentDays: v.presentDates.size,
      lateCount: v.lateCount,
      missedCheckouts: v.missedCheckouts,
      totalWorkingMinutes: v.totalWorkingMinutes,
    }));

  const monthlySummaries = Array.from(monthlyMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([monthKey, v]) => ({
      monthKey,
      monthLabel: new Date(`${monthKey}-15T12:00:00Z`).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      }),
      presentDays: v.presentDates.size,
      lateCount: v.lateCount,
      missedCheckouts: v.missedCheckouts,
      totalWorkingMinutes: v.totalWorkingMinutes,
    }));

  return {
    staffUid: params.staff.uid,
    staffName: params.staff.displayName,
    startDateIso: params.startDateIso,
    endDateIso: params.endDateIso,
    expectedWorkingDays,
    presentDays,
    absentDays,
    lateArrivals,
    earlyDepartures,
    missedCheckouts,
    totalWorkingMinutes,
    averageWorkingMinutes,
    attendancePercentage,
    dailyRows,
    weeklySummaries,
    monthlySummaries,
  };
}

function sanitizeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const trimmed = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${trimmed.replace(/"/g, '""')}"`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map((h) => sanitizeCsvCell(h)).join(','),
    ...rows.map((r) => r.map((cell) => sanitizeCsvCell(cell)).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function apiStaffCheckIn(payload: {
  staffUid?: string;
  staffName: string;
  staffRole: StaffPortalRole;
  designation?: string;
  photoURL?: string;
  shiftType?: string;
  notes?: string;
  verifiedMethod: StaffAttendanceMethod;
  qrToken?: string;
  presenceCode?: string;
  actorName: string;
  branchId?: string;
  idempotencyKey?: string;
}): Promise<{
  success: boolean;
  record?: StaffDutyAttendanceRecord;
  auditRecord?: StaffAttendanceAuditRecord;
  error?: string;
  errorCode?: string;
}> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/staff-attendance/checkin', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return (await res.json()) as any;
}

export async function apiStaffCheckOut(payload: {
  staffUid?: string;
  recordId?: string;
  notes?: string;
  verifiedMethod: StaffAttendanceMethod;
  qrToken?: string;
  presenceCode?: string;
  actorName: string;
}): Promise<{
  success: boolean;
  record?: StaffDutyAttendanceRecord;
  auditRecord?: StaffAttendanceAuditRecord;
  error?: string;
  errorCode?: string;
}> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/staff-attendance/checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return (await res.json()) as any;
}

export async function apiSubmitAttendanceCorrection(payload: {
  staffName: string;
  recordId?: string;
  attendanceDateIso: string;
  requestType: StaffAttendanceCorrectionType;
  requestedClockInIso?: string;
  requestedClockOutIso?: string;
  reason: string;
  branchId?: string;
}): Promise<{
  success: boolean;
  correction?: StaffAttendanceCorrectionRequest;
  auditRecord?: StaffAttendanceAuditRecord;
  error?: string;
}> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/staff-attendance/corrections', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return (await res.json()) as any;
}

export async function apiReviewAttendanceCorrection(payload: {
  correctionId: string;
  decision: 'approved' | 'rejected';
  reviewNote?: string;
  overrideClockInIso?: string;
  overrideClockOutIso?: string;
  actorName: string;
}): Promise<{
  success: boolean;
  decision?: 'approved' | 'rejected';
  record?: StaffDutyAttendanceRecord;
  auditRecord?: StaffAttendanceAuditRecord;
  error?: string;
}> {
  const headers = await getBearerHeaders();
  const res = await fetch(
    `/api/staff-attendance/corrections/${encodeURIComponent(payload.correctionId)}/review`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }
  );
  return (await res.json()) as any;
}

export async function apiManualAdjustAttendance(payload: {
  recordId: string;
  status?: 'on_duty' | 'completed' | 'missed_checkout';
  clockInIso?: string;
  clockOutIso?: string;
  notes?: string;
  reason: string;
  actorName: string;
}): Promise<{
  success: boolean;
  record?: StaffDutyAttendanceRecord;
  auditRecord?: StaffAttendanceAuditRecord;
  error?: string;
}> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/staff-attendance/manual-adjust', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return (await res.json()) as any;
}
