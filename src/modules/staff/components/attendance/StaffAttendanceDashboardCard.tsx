/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  QrCode,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  buildTodayStaffAttendanceOverview,
  DEFAULT_STAFF_ATTENDANCE_SETTINGS,
  evaluateDutyRecordMetrics,
  formatAttendanceTime,
  formatMinutesToDuration,
  getDutyRecordDateIso,
} from '../../../../lib/staffAttendanceService';
import { DEFAULT_GYM_TIMEZONE, formatIsoDateInTimezoneClient } from '../../../../lib/membershipLifecycleService';
import { StaffPortalSharedProps } from '../../types/staffPortal';
import { OptionalQrScannerModal } from '../../../../components/shared/OptionalQrScannerModal';

export const StaffAttendanceDashboardCard: React.FC<StaffPortalSharedProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  staffRoles = [],
  staffDutyRecords = [],
  staffAttendanceCorrections = [],
  staffAttendanceConfig,
  staffAttendanceBusy = false,
  members = [],
  onStaffCheckIn,
  onStaffCheckOut,
  onNavigateSection,
  onSetStatus,
  onSetError,
  onOpenMemberProfile,
}) => {
  const settings = staffAttendanceConfig || DEFAULT_STAFF_ATTENDANCE_SETTINGS;
  const timezone = DEFAULT_GYM_TIMEZONE;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionBusy, setActionBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const canViewTeamAttendance =
    staffRole === 'owner' ||
    (staffRole === 'manager' && Boolean(staffPermissions.viewStaffAttendance));

  const myActiveShift = useMemo(
    () =>
      staffDutyRecords.find(
        (r) => r.staffId === currentStaffUid && r.status === 'on_duty'
      ),
    [currentStaffUid, staffDutyRecords]
  );

  // Live elapsed timer tick every 30s only while user is active on duty
  useEffect(() => {
    if (!myActiveShift) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [myActiveShift]);

  const overview = useMemo(
    () =>
      buildTodayStaffAttendanceOverview({
        staffRoles,
        staffDutyRecords,
        corrections: staffAttendanceCorrections,
        settings,
        nowMs,
        timezone,
      }),
    [staffRoles, staffDutyRecords, staffAttendanceCorrections, settings, nowMs, timezone]
  );

  const todayIso = overview.todayIso || formatIsoDateInTimezoneClient(nowMs, timezone);

  const myRecords = useMemo(
    () =>
      staffDutyRecords
        .filter((r) => r.staffId === currentStaffUid)
        .sort((a, b) => b.clockInIso.localeCompare(a.clockInIso)),
    [currentStaffUid, staffDutyRecords]
  );

  const myTodayRecords = useMemo(
    () => myRecords.filter((r) => getDutyRecordDateIso(r, timezone) === todayIso),
    [myRecords, timezone, todayIso]
  );

  const myLatestToday = myTodayRecords[0];

  const myTodayWorkingMinutes = useMemo(() => {
    return myTodayRecords.reduce((sum, rec) => {
      const m = evaluateDutyRecordMetrics(rec, settings, nowMs, timezone);
      return sum + (m.workingMinutes || 0);
    }, 0);
  }, [myTodayRecords, settings, nowMs, timezone]);

  const handleQuickCheckIn = async () => {
    if (!onStaffCheckIn || actionBusy || staffAttendanceBusy) return;
    setActionBusy(true);
    try {
      const res = await onStaffCheckIn({
        shiftType: 'Morning Shift (06:00 - 14:00)',
        notes: 'Dashboard quick check-in',
        method: 'manual_terminal',
      });
      if (!res.success && res.error) {
        onSetError(res.error);
      } else if (res.success) {
        onSetStatus('Checked in successfully.');
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleQuickCheckOut = async () => {
    if (!onStaffCheckOut || actionBusy || staffAttendanceBusy) return;
    setActionBusy(true);
    try {
      const res = await onStaffCheckOut({
        recordId: myActiveShift?.recordId,
        notes: 'Dashboard quick check-out',
        method: 'manual_terminal',
      });
      if (!res.success && res.error) {
        onSetError(res.error);
      } else if (res.success) {
        onSetStatus('Shift check-out recorded.');
      }
    } finally {
      setActionBusy(false);
    }
  };

  const isCheckedIn = Boolean(myActiveShift);
  const isCheckedOutToday = !isCheckedIn && myLatestToday?.status === 'completed';

  return (
    <>
      {/* Compact, balanced secondary staff attendance bar */}
      <div className="rounded-xl border border-[#2B2B2B] bg-[#161616] p-3 sm:px-4 sm:py-2.5 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Left: Staff Personal Shift Status */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`relative flex h-2.5 w-2.5 rounded-full ${
                  isCheckedIn ? 'bg-emerald-500' : isCheckedOutToday ? 'bg-blue-400' : 'bg-neutral-500'
                }`}
              >
                {isCheckedIn && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
              </span>
              <span
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  isCheckedIn ? 'text-emerald-400' : isCheckedOutToday ? 'text-blue-300' : 'text-[#A3A3A3]'
                }`}
              >
                {isCheckedIn ? 'On Duty' : isCheckedOutToday ? 'Shift Complete' : 'Off Duty'}
              </span>
            </div>

            <span className="text-[#3A3A3A] hidden sm:inline">|</span>

            <div className="text-xs text-[#CCCCCC] truncate">
              {isCheckedIn ? (
                <span>
                  Clocked in at <strong className="text-white font-mono">{formatAttendanceTime(myActiveShift!.clockInIso)}</strong>{' '}
                  <span className="text-[#888888]">
                    ({formatMinutesToDuration(
                      evaluateDutyRecordMetrics(myActiveShift!, settings, nowMs, timezone).workingMinutes || 0
                    )}{' '}
                    elapsed)
                  </span>
                </span>
              ) : isCheckedOutToday ? (
                <span>
                  Completed today &middot;{' '}
                  <strong className="text-white font-mono">{formatMinutesToDuration(myTodayWorkingMinutes)}</strong> total
                </span>
              ) : (
                <span className="text-[#8C8C8C]">No active shift punch for today</span>
              )}
            </div>
          </div>

          {/* Right: Team Snapshot + Optional QR Scanner + Clock Action + Link */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Subtle Team Metric for Owner/Manager */}
            {canViewTeamAttendance && (
              <button
                type="button"
                onClick={() => onNavigateSection('staff-attendance')}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#2B2B2B] bg-[#1F1F1F] hover:border-[#3E3E3E] px-2.5 py-1 text-[11px] text-[#A3A3A3] hover:text-white cursor-pointer transition-colors"
                title="View full team attendance roster"
              >
                <Users className="h-3 w-3 text-[#EF4444]" />
                <span>
                  <strong className="text-white font-mono">{overview.presentCount}</strong>/
                  {overview.totalStaff} On Duty
                </span>
              </button>
            )}

            {/* Optional Common QR Scanner Button */}
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#1F1F1F] hover:border-[#DC2626] hover:bg-[#252525] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D4] hover:text-white cursor-pointer transition-colors whitespace-nowrap"
              title="Open QR Scanner to scan gym entrance QR or member ID"
            >
              <QrCode className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>Scan Gym QR</span>
            </button>

            {/* Quick Clock In / Out Toggle */}
            {isCheckedIn ? (
              <button
                type="button"
                disabled={actionBusy || staffAttendanceBusy}
                onClick={handleQuickCheckOut}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600/90 hover:bg-amber-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white disabled:opacity-50 cursor-pointer transition-colors"
              >
                <LogOut className="h-3 w-3" />
                <span>{actionBusy ? 'Clocking Out...' : 'Clock Out'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={actionBusy || staffAttendanceBusy}
                onClick={handleQuickCheckIn}
                className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white disabled:opacity-50 cursor-pointer transition-colors"
              >
                <LogIn className="h-3 w-3" />
                <span>{actionBusy ? 'Clocking In...' : 'Clock In'}</span>
              </button>
            )}

            {/* Direct Link to Dedicated Attendance Workspace */}
            <button
              type="button"
              onClick={() => onNavigateSection('staff-attendance')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8C8C8C] hover:text-white uppercase tracking-wider cursor-pointer ml-1 transition-colors"
            >
              <span>Manage</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Common Optional QR Scanner Modal (Camera requested strictly on open) */}
      <OptionalQrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        currentStaffUid={currentStaffUid}
        currentStaffName={currentStaffName}
        isStaffOnDuty={isCheckedIn}
        onStaffCheckIn={onStaffCheckIn}
        onStaffCheckOut={onStaffCheckOut}
        members={members}
        onOpenMemberProfile={onOpenMemberProfile}
        onSetStatus={onSetStatus}
        onSetError={onSetError}
      />
    </>
  );
};
