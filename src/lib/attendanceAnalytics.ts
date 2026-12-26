/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  addDaysToIsoDateClient,
  DEFAULT_GYM_TIMEZONE,
  evaluateEffectiveMembershipStatus,
  formatIsoDateInTimezoneClient,
} from './membershipLifecycleService';
import type { AttendanceRecord, MembershipLifecycleStatus } from '../types/platform';
import type { MemberDirectoryRow } from '../modules/staff/types/staffPortal';

export type AttendanceDatePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'custom';

export interface DailyAttendanceSummaryRow {
  dateIso: string;
  totalCheckIns: number;
  uniqueMembers: number;
  qrCount: number;
  onlineCount: number;
  deskCount: number;
  trainerCount: number;
}

export interface WeeklyAttendanceSummaryRow {
  weekStartIso: string;
  weekEndIso: string;
  totalCheckIns: number;
  uniqueMembers: number;
  activeDays: number;
}

export interface MonthlyAttendanceSummaryRow {
  monthKey: string;
  totalCheckIns: number;
  uniqueMembers: number;
  activeDays: number;
}

export interface MemberAttendanceSummaryRow {
  uid: string;
  memberName: string;
  phone?: string;
  planName: string;
  expiryDateIso?: string;
  membershipStatus: MembershipLifecycleStatus;
  visitCount: number;
  distinctDays: number;
  lastCheckInIso?: string;
}

export function getAttendanceRecordTimestampMs(record: Pick<AttendanceRecord, 'checkInAtMs' | 'checkInAtIso' | 'createdAtIso'>): number {
  if (typeof record.checkInAtMs === 'number' && Number.isFinite(record.checkInAtMs) && record.checkInAtMs > 0) {
    return record.checkInAtMs;
  }
  const iso = record.checkInAtIso || record.createdAtIso;
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getAttendanceRecordDateIso(
  record: Pick<AttendanceRecord, 'checkInAtMs' | 'checkInAtIso' | 'createdAtIso'>,
  timezone = DEFAULT_GYM_TIMEZONE
): string {
  const ms = getAttendanceRecordTimestampMs(record);
  if (ms > 0) {
    return formatIsoDateInTimezoneClient(ms, timezone);
  }
  const fallback = record.checkInAtIso || record.createdAtIso || '';
  return /^\d{4}-\d{2}-\d{2}/.test(fallback) ? fallback.slice(0, 10) : '';
}

export function getMondayOfIsoDate(dateIso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return dateIso;
  const [y, m, d] = dateIso.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = (utcDay + 6) % 7;
  return addDaysToIsoDateClient(dateIso, -offsetFromMonday);
}

export function getDatePresetBounds(
  preset: AttendanceDatePreset,
  customFrom?: string,
  customTo?: string,
  nowMs = Date.now(),
  timezone = DEFAULT_GYM_TIMEZONE
): { fromIso?: string; toIso?: string } {
  const todayIso = formatIsoDateInTimezoneClient(nowMs, timezone);
  switch (preset) {
    case 'today':
      return { fromIso: todayIso, toIso: todayIso };
    case 'yesterday': {
      const yest = addDaysToIsoDateClient(todayIso, -1);
      return { fromIso: yest, toIso: yest };
    }
    case 'this_week': {
      const monday = getMondayOfIsoDate(todayIso);
      const sunday = addDaysToIsoDateClient(monday, 6);
      return { fromIso: monday, toIso: sunday };
    }
    case 'this_month': {
      const monthPrefix = todayIso.slice(0, 7);
      return { fromIso: `${monthPrefix}-01`, toIso: `${monthPrefix}-31` };
    }
    case 'custom':
      return {
        fromIso: customFrom && /^\d{4}-\d{2}-\d{2}$/.test(customFrom) ? customFrom : undefined,
        toIso: customTo && /^\d{4}-\d{2}-\d{2}$/.test(customTo) ? customTo : undefined,
      };
    case 'all':
    default:
      return {};
  }
}

export function filterAttendanceRecordsByDateRange<
  T extends Pick<AttendanceRecord, 'checkInAtMs' | 'checkInAtIso' | 'createdAtIso'>
>(
  records: T[],
  fromIso?: string,
  toIso?: string,
  timezone = DEFAULT_GYM_TIMEZONE
): T[] {
  if (!fromIso && !toIso) return records;
  return records.filter((rec) => {
    const recDate = getAttendanceRecordDateIso(rec, timezone);
    if (!recDate) return false;
    if (fromIso && recDate < fromIso) return false;
    if (toIso && recDate > toIso) return false;
    return true;
  });
}

export function countUniqueMembers(records: Array<Pick<AttendanceRecord, 'uid'>>): number {
  const set = new Set<string>();
  for (const r of records) {
    if (r.uid) set.add(r.uid);
  }
  return set.size;
}

export function summarizeDailyAttendance(
  records: AttendanceRecord[],
  timezone = DEFAULT_GYM_TIMEZONE
): DailyAttendanceSummaryRow[] {
  const map = new Map<
    string,
    {
      totalCheckIns: number;
      uids: Set<string>;
      qrCount: number;
      onlineCount: number;
      deskCount: number;
      trainerCount: number;
    }
  >();

  for (const rec of records) {
    const dateIso = getAttendanceRecordDateIso(rec, timezone);
    if (!dateIso) continue;
    let bucket = map.get(dateIso);
    if (!bucket) {
      bucket = {
        totalCheckIns: 0,
        uids: new Set<string>(),
        qrCount: 0,
        onlineCount: 0,
        deskCount: 0,
        trainerCount: 0,
      };
      map.set(dateIso, bucket);
    }
    bucket.totalCheckIns += 1;
    if (rec.uid) bucket.uids.add(rec.uid);
    if (rec.checkInMethod === 'reception_qr' || rec.checkInMethod === 'qr_scan') {
      bucket.qrCount += 1;
    } else if (rec.checkInMethod === 'online') {
      bucket.onlineCount += 1;
    } else if (rec.checkInMethod === 'trainer_session') {
      bucket.trainerCount += 1;
    } else {
      bucket.deskCount += 1;
    }
  }

  return Array.from(map.entries())
    .map(([dateIso, b]) => ({
      dateIso,
      totalCheckIns: b.totalCheckIns,
      uniqueMembers: b.uids.size,
      qrCount: b.qrCount,
      onlineCount: b.onlineCount,
      deskCount: b.deskCount,
      trainerCount: b.trainerCount,
    }))
    .sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}

export function summarizeWeeklyAttendance(
  records: AttendanceRecord[],
  timezone = DEFAULT_GYM_TIMEZONE
): WeeklyAttendanceSummaryRow[] {
  const map = new Map<
    string,
    {
      weekStartIso: string;
      weekEndIso: string;
      totalCheckIns: number;
      uids: Set<string>;
      days: Set<string>;
    }
  >();

  for (const rec of records) {
    const dateIso = getAttendanceRecordDateIso(rec, timezone);
    if (!dateIso) continue;
    const weekStartIso = getMondayOfIsoDate(dateIso);
    let bucket = map.get(weekStartIso);
    if (!bucket) {
      bucket = {
        weekStartIso,
        weekEndIso: addDaysToIsoDateClient(weekStartIso, 6),
        totalCheckIns: 0,
        uids: new Set<string>(),
        days: new Set<string>(),
      };
      map.set(weekStartIso, bucket);
    }
    bucket.totalCheckIns += 1;
    if (rec.uid) bucket.uids.add(rec.uid);
    bucket.days.add(dateIso);
  }

  return Array.from(map.values())
    .map((b) => ({
      weekStartIso: b.weekStartIso,
      weekEndIso: b.weekEndIso,
      totalCheckIns: b.totalCheckIns,
      uniqueMembers: b.uids.size,
      activeDays: b.days.size,
    }))
    .sort((a, b) => b.weekStartIso.localeCompare(a.weekStartIso));
}

export function summarizeMonthlyAttendance(
  records: AttendanceRecord[],
  timezone = DEFAULT_GYM_TIMEZONE
): MonthlyAttendanceSummaryRow[] {
  const map = new Map<
    string,
    {
      totalCheckIns: number;
      uids: Set<string>;
      days: Set<string>;
    }
  >();

  for (const rec of records) {
    const dateIso = getAttendanceRecordDateIso(rec, timezone);
    if (!dateIso || dateIso.length < 7) continue;
    const monthKey = dateIso.slice(0, 7);
    let bucket = map.get(monthKey);
    if (!bucket) {
      bucket = {
        totalCheckIns: 0,
        uids: new Set<string>(),
        days: new Set<string>(),
      };
      map.set(monthKey, bucket);
    }
    bucket.totalCheckIns += 1;
    if (rec.uid) bucket.uids.add(rec.uid);
    bucket.days.add(dateIso);
  }

  return Array.from(map.entries())
    .map(([monthKey, b]) => ({
      monthKey,
      totalCheckIns: b.totalCheckIns,
      uniqueMembers: b.uids.size,
      activeDays: b.days.size,
    }))
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}

export function computeMemberVisitSummaries(params: {
  records: AttendanceRecord[];
  members: MemberDirectoryRow[];
  fromIso?: string;
  toIso?: string;
  lowAttendanceThreshold?: number;
  timezone?: string;
  nowMs?: number;
}): {
  frequentVisitors: MemberAttendanceSummaryRow[];
  lowAttendanceMembers: MemberAttendanceSummaryRow[];
} {
  const tz = params.timezone || DEFAULT_GYM_TIMEZONE;
  const nowMs = params.nowMs ?? Date.now();
  const threshold = typeof params.lowAttendanceThreshold === 'number' ? params.lowAttendanceThreshold : 1;

  const scopedRecords = filterAttendanceRecordsByDateRange(
    params.records,
    params.fromIso,
    params.toIso,
    tz
  );

  // Track last overall check-in across all records (helpful context for low attendance members)
  const overallLastIsoByUid = new Map<string, string>();
  for (const r of params.records) {
    if (!r.uid) continue;
    const iso = r.checkInAtIso || r.createdAtIso;
    if (!iso) continue;
    const prev = overallLastIsoByUid.get(r.uid);
    if (!prev || iso > prev) {
      overallLastIsoByUid.set(r.uid, iso);
    }
  }

  const visitStatsByUid = new Map<
    string,
    { count: number; days: Set<string>; lastIso?: string; fallbackName: string }
  >();

  for (const r of scopedRecords) {
    if (!r.uid) continue;
    const dateIso = getAttendanceRecordDateIso(r, tz);
    const iso = r.checkInAtIso || r.createdAtIso;
    let stat = visitStatsByUid.get(r.uid);
    if (!stat) {
      stat = {
        count: 0,
        days: new Set<string>(),
        lastIso: iso,
        fallbackName: r.memberName || 'Member',
      };
      visitStatsByUid.set(r.uid, stat);
    }
    stat.count += 1;
    if (dateIso) stat.days.add(dateIso);
    if (iso && (!stat.lastIso || iso > stat.lastIso)) {
      stat.lastIso = iso;
    }
  }

  const memberByUid = new Map(params.members.map((m) => [m.uid, m]));
  const frequentVisitors: MemberAttendanceSummaryRow[] = [];

  for (const [uid, stat] of visitStatsByUid.entries()) {
    const member = memberByUid.get(uid);
    const effectiveStatus: MembershipLifecycleStatus = member
      ? evaluateEffectiveMembershipStatus({
          rawStatus: member.membershipStatus,
          expiryDateIso: member.expiryDateIso,
          expiryAtMs: member.expiryAtMs,
          timezone: member.timezone || tz,
          nowMs,
        })
      : 'inactive';
    frequentVisitors.push({
      uid,
      memberName: member?.displayName || stat.fallbackName,
      phone: member?.phone,
      planName: member?.planName || '—',
      expiryDateIso: member?.expiryDateIso,
      membershipStatus: effectiveStatus,
      visitCount: stat.count,
      distinctDays: stat.days.size,
      lastCheckInIso: stat.lastIso,
    });
  }

  frequentVisitors.sort((a, b) => {
    if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
    if (b.distinctDays !== a.distinctDays) return b.distinctDays - a.distinctDays;
    return (b.lastCheckInIso || '').localeCompare(a.lastCheckInIso || '');
  });

  const lowAttendanceMembers: MemberAttendanceSummaryRow[] = [];
  for (const member of params.members) {
    const effectiveStatus = evaluateEffectiveMembershipStatus({
      rawStatus: member.membershipStatus,
      expiryDateIso: member.expiryDateIso,
      expiryAtMs: member.expiryAtMs,
      timezone: member.timezone || tz,
      nowMs,
    });
    if (effectiveStatus !== 'active' && effectiveStatus !== 'expiring_soon') {
      continue;
    }
    const stat = visitStatsByUid.get(member.uid);
    const visitCount = stat?.count || 0;
    if (visitCount <= threshold) {
      lowAttendanceMembers.push({
        uid: member.uid,
        memberName: member.displayName,
        phone: member.phone,
        planName: member.planName || 'Membership',
        expiryDateIso: member.expiryDateIso,
        membershipStatus: effectiveStatus,
        visitCount,
        distinctDays: stat?.days.size || 0,
        lastCheckInIso: stat?.lastIso || overallLastIsoByUid.get(member.uid),
      });
    }
  }

  lowAttendanceMembers.sort((a, b) => {
    if (a.visitCount !== b.visitCount) return a.visitCount - b.visitCount;
    return a.memberName.localeCompare(b.memberName);
  });

  return {
    frequentVisitors,
    lowAttendanceMembers,
  };
}

export interface BusiestDayRow {
  dayLabel: string;
  dayIndex: number;
  count: number;
}

export interface BusiestHourRow {
  hour: number;
  label: string;
  count: number;
}

export interface DecliningMemberRow {
  uid: string;
  memberName: string;
  phone?: string;
  planName: string;
  last14DaysVisits: number;
  previous14DaysVisits: number;
  lastCheckInIso?: string;
  status: 'inactive_14d' | 'declining';
}

export interface AttendanceInsightsResult {
  averageDurationMinutes: number | null;
  completedSessionCount: number;
  totalVisitsInScope: number;
  uniqueMembersInScope: number;
  qrCheckInCount: number;
  staffCheckInCount: number;
  busiestDays: BusiestDayRow[];
  busiestHours: BusiestHourRow[];
  peakDayLabel: string | null;
  peakHourLabel: string | null;
  decliningOrInactiveMembers: DecliningMemberRow[];
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatHourShort(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

export function computeAttendanceInsights(params: {
  records: AttendanceRecord[];
  members: MemberDirectoryRow[];
  fromIso?: string;
  toIso?: string;
  timezone?: string;
  nowMs?: number;
}): AttendanceInsightsResult {
  const tz = params.timezone || DEFAULT_GYM_TIMEZONE;
  const nowMs = params.nowMs ?? Date.now();
  const scoped = filterAttendanceRecordsByDateRange(params.records, params.fromIso, params.toIso, tz);

  let durationSum = 0;
  let durationCount = 0;
  let qrCheckInCount = 0;
  let staffCheckInCount = 0;
  const dayCounts = new Array(7).fill(0);
  const hourCounts = new Array(24).fill(0);

  const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' });
  const hourFmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false });

  for (const r of scoped) {
    if (r.checkInMethod === 'reception_qr' || r.checkInMethod === 'qr_scan') {
      qrCheckInCount += 1;
    } else if (r.checkInMethod === 'front_desk' || r.checkInMethod === 'trainer_session') {
      staffCheckInCount += 1;
    }

    if (r.status === 'checked_out' && typeof r.durationMinutes === 'number' && r.durationMinutes > 0 && r.durationMinutes <= 720) {
      durationSum += r.durationMinutes;
      durationCount += 1;
    } else if (r.departureAtMs && r.checkInAtMs && r.departureAtMs > r.checkInAtMs) {
      const mins = Math.round((r.departureAtMs - r.checkInAtMs) / 60000);
      if (mins > 0 && mins <= 720) {
        durationSum += mins;
        durationCount += 1;
      }
    }

    const ms = getAttendanceRecordTimestampMs(r);
    if (ms > 0) {
      const d = new Date(ms);
      const shortDay = dayFmt.format(d);
      const idx = WEEKDAY_LABELS.findIndex((label) => shortDay.startsWith(label));
      if (idx >= 0) dayCounts[idx] += 1;

      const hrRaw = Number(hourFmt.format(d));
      if (Number.isFinite(hrRaw)) {
        const hr = hrRaw === 24 ? 0 : Math.min(23, Math.max(0, hrRaw));
        hourCounts[hr] += 1;
      }
    }
  }

  // Order Mon..Sun for nicer reading
  const monToSunOrder = [1, 2, 3, 4, 5, 6, 0];
  const busiestDays: BusiestDayRow[] = monToSunOrder.map((idx) => ({
    dayLabel: WEEKDAY_LABELS[idx],
    dayIndex: idx,
    count: dayCounts[idx],
  }));

  const busiestHours: BusiestHourRow[] = hourCounts
    .map((count, hour) => ({
      hour,
      label: formatHourShort(hour),
      count,
    }))
    .filter((row) => row.count > 0 || (row.hour >= 5 && row.hour <= 22));

  const topDay = busiestDays.reduce<BusiestDayRow | null>(
    (best, cur) => (cur.count > 0 && (!best || cur.count > best.count) ? cur : best),
    null
  );
  const topHour = busiestHours.reduce<BusiestHourRow | null>(
    (best, cur) => (cur.count > 0 && (!best || cur.count > best.count) ? cur : best),
    null
  );

  // Declining / inactive active members comparing last 14d vs previous 14d across ALL records
  const fourteenDaysMs = 14 * 86400000;
  const last14Start = nowMs - fourteenDaysMs;
  const prev14Start = nowMs - 2 * fourteenDaysMs;

  const last14ByUid = new Map<string, number>();
  const prev14ByUid = new Map<string, number>();
  const lastIsoByUid = new Map<string, string>();

  for (const r of params.records) {
    if (!r.uid) continue;
    const ms = getAttendanceRecordTimestampMs(r);
    const iso = r.checkInAtIso || r.createdAtIso;
    if (iso && (!lastIsoByUid.get(r.uid) || iso > lastIsoByUid.get(r.uid)!)) {
      lastIsoByUid.set(r.uid, iso);
    }
    if (ms >= last14Start && ms <= nowMs) {
      last14ByUid.set(r.uid, (last14ByUid.get(r.uid) || 0) + 1);
    } else if (ms >= prev14Start && ms < last14Start) {
      prev14ByUid.set(r.uid, (prev14ByUid.get(r.uid) || 0) + 1);
    }
  }

  const decliningOrInactiveMembers: DecliningMemberRow[] = [];
  for (const m of params.members) {
    const eff = evaluateEffectiveMembershipStatus({
      rawStatus: m.membershipStatus,
      expiryDateIso: m.expiryDateIso,
      expiryAtMs: m.expiryAtMs,
      timezone: m.timezone || tz,
      nowMs,
    });
    if (eff !== 'active' && eff !== 'expiring_soon') continue;
    const recent = last14ByUid.get(m.uid) || 0;
    const prev = prev14ByUid.get(m.uid) || 0;
    if (recent === 0) {
      decliningOrInactiveMembers.push({
        uid: m.uid,
        memberName: m.displayName,
        phone: m.phone,
        planName: m.planName || 'Membership',
        last14DaysVisits: 0,
        previous14DaysVisits: prev,
        lastCheckInIso: lastIsoByUid.get(m.uid),
        status: 'inactive_14d',
      });
    } else if (prev >= 3 && recent <= Math.floor(prev / 2)) {
      decliningOrInactiveMembers.push({
        uid: m.uid,
        memberName: m.displayName,
        phone: m.phone,
        planName: m.planName || 'Membership',
        last14DaysVisits: recent,
        previous14DaysVisits: prev,
        lastCheckInIso: lastIsoByUid.get(m.uid),
        status: 'declining',
      });
    }
  }

  decliningOrInactiveMembers.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'inactive_14d' ? -1 : 1;
    if (a.last14DaysVisits !== b.last14DaysVisits) return a.last14DaysVisits - b.last14DaysVisits;
    return b.previous14DaysVisits - a.previous14DaysVisits;
  });

  return {
    averageDurationMinutes: durationCount > 0 ? Math.round(durationSum / durationCount) : null,
    completedSessionCount: durationCount,
    totalVisitsInScope: scoped.length,
    uniqueMembersInScope: countUniqueMembers(scoped),
    qrCheckInCount,
    staffCheckInCount,
    busiestDays,
    busiestHours,
    peakDayLabel: topDay?.dayLabel || null,
    peakHourLabel: topHour?.label || null,
    decliningOrInactiveMembers,
  };
}
