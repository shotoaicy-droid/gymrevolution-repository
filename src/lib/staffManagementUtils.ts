/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  StaffDutyAttendanceRecord,
  StaffEmploymentStatus,
  StaffPermissionSet,
  StaffPortalRole,
  StaffRoleRecord,
  StaffWeeklySchedule,
  WeekdayKey,
} from '../types/platform';
import { formatIsoDateInTimezoneClient, DEFAULT_GYM_TIMEZONE } from './membershipLifecycleService';

export const ALL_WEEKDAYS: WeekdayKey[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const DEFAULT_STAFF_WEEKLY_SCHEDULE: StaffWeeklySchedule = {
  workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  startTime: '06:00',
  endTime: '14:00',
};

export interface StaffOverviewMetrics {
  totalStaff: number;
  activeStaff: number;
  inactiveStaff: number;
  presentTodayCount: number;
  absentTodayCount: number;
}

export interface TodayStaffAttendanceSummary {
  status: 'on_duty' | 'completed' | 'absent';
  latestRecord: StaffDutyAttendanceRecord | null;
  checkInTimeLabel: string;
  checkOutTimeLabel: string;
  attendanceDateIso: string;
}

export function resolveStaffEmploymentStatus(staff: Pick<StaffRoleRecord, 'active' | 'employmentStatus'>): StaffEmploymentStatus {
  if (!staff.active) return 'inactive';
  if (staff.employmentStatus === 'on_leave') return 'on_leave';
  if (staff.employmentStatus === 'inactive') return 'inactive';
  return 'active';
}

export function isStaffAccountActive(staff: Pick<StaffRoleRecord, 'active' | 'employmentStatus'>): boolean {
  return Boolean(staff.active) && staff.employmentStatus !== 'inactive';
}

export function getStaffPortalRoleNormalized(rawRole: StaffRoleRecord['role']): StaffPortalRole {
  if (rawRole === 'admin' || rawRole === 'owner') return 'owner';
  if (rawRole === 'manager') return 'manager';
  if (rawRole === 'trainer') return 'trainer';
  return 'receptionist';
}

/**
 * Deduplicates staff records sharing the same normalized email while preferring active / signed-in accounts
 * so pre-registered records never duplicate a staff member after they sign in.
 */
export function deduplicateStaffRoster(staffRoles: StaffRoleRecord[]): StaffRoleRecord[] {
  const byEmail = new Map<string, StaffRoleRecord>();
  const noEmailRows: StaffRoleRecord[] = [];

  for (const row of staffRoles) {
    const emailKey = (row.email || '').trim().toLowerCase();
    if (!emailKey) {
      noEmailRows.push(row);
      continue;
    }
    const existing = byEmail.get(emailKey);
    if (!existing) {
      byEmail.set(emailKey, row);
      continue;
    }
    const existingIsPlaceholder = existing.uid.startsWith('staff_') || existing.uid.startsWith('trainer_');
    const candidateIsPlaceholder = row.uid.startsWith('staff_') || row.uid.startsWith('trainer_');

    if (existingIsPlaceholder && !candidateIsPlaceholder) {
      byEmail.set(emailKey, {
        ...existing,
        ...row,
        phone: row.phone || existing.phone,
        photoURL: row.photoURL || existing.photoURL,
        address: row.address || existing.address,
        emergencyContactName: row.emergencyContactName || existing.emergencyContactName,
        emergencyContactPhone: row.emergencyContactPhone || existing.emergencyContactPhone,
        joiningDate: row.joiningDate || existing.joiningDate,
        responsibilities: row.responsibilities || existing.responsibilities,
        specialty: row.specialty || existing.specialty,
        qualifications: row.qualifications || existing.qualifications,
        weeklySchedule: row.weeklySchedule || existing.weeklySchedule,
      });
    } else if (!existingIsPlaceholder && candidateIsPlaceholder) {
      byEmail.set(emailKey, {
        ...row,
        ...existing,
        phone: existing.phone || row.phone,
        photoURL: existing.photoURL || row.photoURL,
        address: existing.address || row.address,
        emergencyContactName: existing.emergencyContactName || row.emergencyContactName,
        emergencyContactPhone: existing.emergencyContactPhone || row.emergencyContactPhone,
        joiningDate: existing.joiningDate || row.joiningDate,
        responsibilities: existing.responsibilities || row.responsibilities,
        specialty: existing.specialty || row.specialty,
        qualifications: existing.qualifications || row.qualifications,
        weeklySchedule: existing.weeklySchedule || row.weeklySchedule,
      });
    } else if (!existing.active && row.active && existingIsPlaceholder === candidateIsPlaceholder) {
      byEmail.set(emailKey, row);
    }
  }

  return [...byEmail.values(), ...noEmailRows].sort((a, b) =>
    a.displayName.localeCompare(b.displayName)
  );
}

export function getTodayStaffAttendanceForMember(
  staffUid: string,
  staffDutyRecords: StaffDutyAttendanceRecord[],
  nowMs = Date.now(),
  timezone = DEFAULT_GYM_TIMEZONE
): TodayStaffAttendanceSummary {
  const todayIso = formatIsoDateInTimezoneClient(nowMs, timezone);
  const todaysRecords = staffDutyRecords
    .filter((rec) => {
      if (rec.staffId !== staffUid || !rec.clockInIso) return false;
      const ms = Date.parse(rec.clockInIso);
      if (!Number.isFinite(ms)) return rec.clockInIso.slice(0, 10) === todayIso;
      return formatIsoDateInTimezoneClient(ms, timezone) === todayIso;
    })
    .sort((a, b) => b.clockInIso.localeCompare(a.clockInIso));

  const latest = todaysRecords[0] || null;
  if (!latest) {
    return {
      status: 'absent',
      latestRecord: null,
      checkInTimeLabel: '—',
      checkOutTimeLabel: '—',
      attendanceDateIso: todayIso,
    };
  }

  const checkInTimeLabel = latest.clockInIso
    ? new Date(latest.clockInIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—';
  const checkOutTimeLabel = latest.clockOutIso
    ? new Date(latest.clockOutIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : latest.status === 'on_duty'
    ? 'Active Shift'
    : '—';

  return {
    status: latest.status === 'on_duty' ? 'on_duty' : 'completed',
    latestRecord: latest,
    checkInTimeLabel,
    checkOutTimeLabel,
    attendanceDateIso: todayIso,
  };
}

export function hasActiveShiftCheckIn(
  staffUid: string,
  staffDutyRecords: StaffDutyAttendanceRecord[],
  nowMs = Date.now(),
  timezone = DEFAULT_GYM_TIMEZONE
): StaffDutyAttendanceRecord | null {
  const summary = getTodayStaffAttendanceForMember(staffUid, staffDutyRecords, nowMs, timezone);
  if (summary.latestRecord && summary.latestRecord.status === 'on_duty') {
    return summary.latestRecord;
  }
  return null;
}

export function computeStaffOverviewMetrics(
  staffRoles: StaffRoleRecord[],
  staffDutyRecords: StaffDutyAttendanceRecord[],
  nowMs = Date.now(),
  timezone = DEFAULT_GYM_TIMEZONE
): StaffOverviewMetrics {
  const roster = deduplicateStaffRoster(staffRoles);
  let activeStaff = 0;
  let inactiveStaff = 0;
  let presentTodayCount = 0;
  let absentTodayCount = 0;

  for (const staff of roster) {
    const isActive = isStaffAccountActive(staff);
    if (isActive) {
      activeStaff += 1;
      const todayAtt = getTodayStaffAttendanceForMember(
        staff.uid,
        staffDutyRecords,
        nowMs,
        timezone
      );
      if (todayAtt.status === 'on_duty' || todayAtt.status === 'completed') {
        presentTodayCount += 1;
      } else {
        absentTodayCount += 1;
      }
    } else {
      inactiveStaff += 1;
    }
  }

  return {
    totalStaff: roster.length,
    activeStaff,
    inactiveStaff,
    presentTodayCount,
    absentTodayCount,
  };
}

export function canAccessStaffSalary(
  actorRole: StaffPortalRole,
  actorPerms: StaffPermissionSet
): boolean {
  return actorRole === 'owner' || Boolean(actorPerms.viewStaffSalary);
}

export function canModifyStaffTarget(
  actorRole: StaffPortalRole,
  actorPerms: StaffPermissionSet,
  targetStaff: Pick<StaffRoleRecord, 'role'>,
  updates: Partial<Pick<StaffRoleRecord, 'role' | 'active' | 'employmentStatus'>>
): { allowed: boolean; reason?: string } {
  const isActorOwner = actorRole === 'owner';
  const isTargetOwner = targetStaff.role === 'owner' || targetStaff.role === 'admin';
  const isUpdatingRoleOrAccess =
    updates.role !== undefined ||
    updates.active !== undefined ||
    updates.employmentStatus !== undefined;

  if (!isActorOwner && !actorPerms.manageStaff) {
    return {
      allowed: false,
      reason: 'Your role does not have permission to modify staff accounts.',
    };
  }

  if (isTargetOwner && !isActorOwner) {
    return {
      allowed: false,
      reason: 'Only the Owner can modify Owner accounts.',
    };
  }

  if ((updates.role === 'owner' || updates.role === 'admin') && !isActorOwner) {
    return {
      allowed: false,
      reason: 'Managers cannot grant themselves or other staff Owner permissions.',
    };
  }

  if (isUpdatingRoleOrAccess && !isActorOwner && !actorPerms.manageStaff) {
    return {
      allowed: false,
      reason: 'Insufficient permissions to change role or staff access status.',
    };
  }

  return { allowed: true };
}

export function normalizeWeeklySchedule(raw?: Partial<StaffWeeklySchedule> | null): StaffWeeklySchedule {
  const rawDays = Array.isArray(raw?.workingDays) ? raw.workingDays : DEFAULT_STAFF_WEEKLY_SCHEDULE.workingDays;
  const workingDays = rawDays.filter((d): d is WeekdayKey => ALL_WEEKDAYS.includes(d as WeekdayKey));
  return {
    workingDays: workingDays.length > 0 ? workingDays : DEFAULT_STAFF_WEEKLY_SCHEDULE.workingDays,
    startTime: typeof raw?.startTime === 'string' && raw.startTime.trim() ? raw.startTime.trim() : '06:00',
    endTime: typeof raw?.endTime === 'string' && raw.endTime.trim() ? raw.endTime.trim() : '14:00',
    notes: typeof raw?.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    updatedAtIso: typeof raw?.updatedAtIso === 'string' ? raw.updatedAtIso : undefined,
  };
}

export function formatWeekdayShortList(days: WeekdayKey[]): string {
  if (!days || days.length === 0) return 'Unscheduled';
  if (days.length === 7) return 'All 7 Days';
  return days.map((d) => d.slice(0, 3)).join(', ');
}
