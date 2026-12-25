/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Gauge,
  LogOut,
  MapPin,
  Settings2,
  Users,
} from 'lucide-react';
import { getStoredScheduleSessions } from '../../../data/scheduleData';
import {
  formatAttendanceMethodLabel,
  formatIsoDateInTimezoneClient,
  formatVisitDurationMinutes,
} from '../../../lib/membershipLifecycleService';
import {
  AttendanceRecord,
  ClassBookingRecord,
  CrowdManagementConfig,
  ExpectedAttendancePlan,
  ScheduleSession,
} from '../../../types/platform';
import { isTodayIso } from '../types/staffPortal';

interface StaffCrowdModuleProps {
  attendanceRecords: AttendanceRecord[];
  classBookings: ClassBookingRecord[];
  scheduleSessions?: ScheduleSession[];
  expectedPlans?: ExpectedAttendancePlan[];
  crowdConfig: CrowdManagementConfig;
  canManageCrowd: boolean;
  onOpenSettings?: () => void;
  onRecordMemberDeparture?: (memberUid: string, recordId?: string) => Promise<boolean | void>;
  onOpenAttendanceLedger?: () => void;
  unifiedTypography?: boolean;
}

const HOURLY_SLOTS = [
  { hour: 6, label: '6 AM', baseline: 18 },
  { hour: 7, label: '7 AM', baseline: 34 },
  { hour: 8, label: '8 AM', baseline: 42 },
  { hour: 9, label: '9 AM', baseline: 29 },
  { hour: 12, label: '12 PM', baseline: 22 },
  { hour: 17, label: '5 PM', baseline: 38 },
  { hour: 18, label: '6 PM', baseline: 52 },
  { hour: 19, label: '7 PM', baseline: 61 },
  { hour: 20, label: '8 PM', baseline: 48 },
  { hour: 21, label: '9 PM', baseline: 25 },
];

export const StaffCrowdModule: React.FC<StaffCrowdModuleProps> = ({
  attendanceRecords,
  classBookings,
  scheduleSessions,
  expectedPlans = [],
  crowdConfig,
  canManageCrowd,
  onOpenSettings,
  onRecordMemberDeparture,
  onOpenAttendanceLedger,
  unifiedTypography = false,
}) => {
  const [departingRecordId, setDepartingRecordId] = useState<string | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const safeCap = Math.max(10, crowdConfig.safeCapacity || 80);
  const warnThreshold = Math.min(95, Math.max(40, crowdConfig.warningThresholdPercent || 75));
  const critThreshold = Math.min(100, Math.max(50, crowdConfig.criticalThresholdPercent || 90));

  // Live occupancy strictly tracks non-departed check-ins (status === 'checked_in').
  // Never auto-expires based on time cutoff or expected departure time.
  const insideRecords = useMemo(() => {
    return [...attendanceRecords]
      .filter((r) => r.status === 'checked_in')
      .sort((a, b) => (b.checkInAtIso || b.createdAtIso).localeCompare(a.checkInAtIso || a.createdAtIso));
  }, [attendanceRecords]);

  const todayRecords = useMemo(
    () => attendanceRecords.filter((r) => isTodayIso(r.checkInAtIso || r.createdAtIso)),
    [attendanceRecords]
  );

  const todayDateIso = formatIsoDateInTimezoneClient(Date.now());
  const todayExpectedPlans = useMemo(
    () => expectedPlans.filter((p) => p.dateIso === todayDateIso && p.status !== 'cancelled'),
    [expectedPlans, todayDateIso]
  );
  const pendingExpectedPlans = todayExpectedPlans.filter((p) => p.status === 'expected');
  const arrivedExpectedCount = todayExpectedPlans.filter((p) => p.status === 'arrived').length;

  const activeFloorCount = insideRecords.length;
  const occupancyPct = Math.min(100, Math.round((activeFloorCount / safeCap) * 100));
  const availableSpots = Math.max(0, safeCap - activeFloorCount);

  const crowdStatus: { label: string; colorClass: string; badgeClass: string } =
    occupancyPct >= crowdConfig.criticalThresholdPercent
      ? {
          label: 'Near Full',
          colorClass: 'text-[#EF4444]',
          badgeClass: 'border-[#DC2626]/50 bg-[#2A0E0E] text-[#FCA5A5]',
        }
      : occupancyPct >= crowdConfig.warningThresholdPercent
      ? {
          label: 'Busy',
          colorClass: 'text-[#F59E0B]',
          badgeClass: 'border-amber-700/60 bg-amber-950/60 text-[#FCD34D]',
        }
      : {
          label: 'Normal',
          colorClass: 'text-[#10B981]',
          badgeClass: 'border-emerald-800/70 bg-emerald-950/50 text-[#6EE7B7]',
        };

  // Actual hourly check-ins today (never mixed with synthetic baseline numbers)
  const hourCounts = useMemo(() => {
    return HOURLY_SLOTS.map((slot) => {
      const actualCount = todayRecords.filter((r) => {
        const ts = r.checkInAtIso || r.createdAtIso;
        if (!ts) return false;
        const h = new Date(ts).getHours();
        return h === slot.hour;
      }).length;
      const expectedInHour = pendingExpectedPlans.filter((p) => {
        const parsedHour = Number((p.expectedArrivalTime || '').split(':')[0]);
        return Number.isFinite(parsedHour) && parsedHour === slot.hour;
      }).length;
      const typicalBaseline = Math.round((slot.baseline / 100) * safeCap);
      return {
        ...slot,
        actualCount,
        expectedInHour,
        typicalBaseline,
      };
    });
  }, [todayRecords, pendingExpectedPlans, safeCap]);

  const maxActualOrExpected = Math.max(
    1,
    ...hourCounts.map((h) => Math.max(h.actualCount, h.expectedInHour))
  );

  // 7-day actual daily visit counts strictly from recorded attendance
  const last7DaysActual = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const dt = new Date();
      dt.setDate(dt.getDate() - (6 - idx));
      const dayLabel = dt.toLocaleDateString('en-IN', { weekday: 'short' });
      const count = attendanceRecords.filter((rec) => {
        const ts = rec.checkInAtIso || rec.createdAtIso;
        if (!ts) return false;
        const rd = new Date(ts);
        return (
          rd.getFullYear() === dt.getFullYear() &&
          rd.getMonth() === dt.getMonth() &&
          rd.getDate() === dt.getDate()
        );
      }).length;
      return { dayLabel, count };
    });
  }, [attendanceRecords]);
  const max7Day = Math.max(1, ...last7DaysActual.map((d) => d.count));

  const activeSessions =
    scheduleSessions && scheduleSessions.length > 0
      ? scheduleSessions
      : getStoredScheduleSessions();
  const todaySampleSlots = activeSessions.slice(0, 3);

  const handleManualDepart = async (rec: AttendanceRecord) => {
    if (!onRecordMemberDeparture || departingRecordId) return;
    setDepartingRecordId(rec.recordId);
    try {
      await onRecordMemberDeparture(rec.uid, rec.recordId);
    } finally {
      setDepartingRecordId(null);
    }
  };

  return (
    <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
      {/* Header */}
      {unifiedTypography ? (
        <div className="space-y-2 border-b border-[#303030] pb-4">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
              Occupancy &amp; Floor Capacity Monitor
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              Live Gym Occupancy, Active Floor Roster &amp; Peak Demand
            </h2>
            <span
              className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap shrink-0 ${crowdStatus.badgeClass}`}
            >
              Status: {crowdStatus.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
            <p className="text-xs text-[#A3A3A3] min-w-0">
              Occupancy increases only on check-in and decreases only when an actual departure is recorded against {safeCap} safe spots.
            </p>
            {(onOpenAttendanceLedger || (canManageCrowd && onOpenSettings)) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenAttendanceLedger && (
                  <button
                    type="button"
                    onClick={onOpenAttendanceLedger}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:border-[#DC2626] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <span>Attendance Ledger</span>
                  </button>
                )}
                {canManageCrowd && onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Settings2 className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                    <span>Capacity Rules</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#303030] pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#EF4444] shrink-0" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
                Occupancy &amp; Floor Capacity Monitor
              </span>
            </div>
            <h2 className="font-display text-xl font-bold uppercase text-white mt-1">
              Live Gym Occupancy, Active Floor Roster &amp; Peak Demand
            </h2>
            <p className="text-xs text-[#A3A3A3] mt-0.5">
              Occupancy increases only on check-in and decreases only when an actual departure is recorded against {safeCap} safe spots.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-md border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${crowdStatus.badgeClass}`}
            >
              Status: {crowdStatus.label}
            </span>
            {onOpenAttendanceLedger && (
              <button
                type="button"
                onClick={onOpenAttendanceLedger}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] px-3 text-[11px] font-semibold uppercase tracking-wider text-white hover:border-[#DC2626] cursor-pointer whitespace-nowrap transition-colors"
              >
                <span>Attendance Ledger</span>
              </button>
            )}
            {canManageCrowd && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] px-3 text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer whitespace-nowrap transition-colors"
              >
                <Settings2 className="h-3.5 w-3.5 text-[#EF4444]" />
                <span>Capacity Rules</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Alert Banner when busy/critical */}
      {occupancyPct >= crowdConfig.warningThresholdPercent && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#DC2626]/40 bg-[#220E10] px-4 py-3 text-xs text-[#FCA5A5]">
          <AlertTriangle className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-white">
              Occupancy Alert: Facility at {occupancyPct}% of safe threshold
            </p>
            <p className="text-[#FCA5A5]/90 mt-0.5">
              Consider reminding departing members to tap Depart at the desk QR or review non-departed sessions below.
            </p>
          </div>
        </div>
      )}

      {/* 4 Live Occupancy KPIs — Architectural Strip */}
      <div className="overflow-hidden rounded-lg border border-[#303030] bg-[#101010]">
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 divide-y min-[420px]:divide-y-0 min-[420px]:[&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+3)]:border-t-0 divide-[#303030] min-[420px]:[&>*:nth-child(even)]:border-l lg:[&>*:not(:first-child)]:border-l border-[#303030]">
          <div className="p-4 border-[#303030]">
            <p
              className={
                unifiedTypography
                  ? 'text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]'
                  : 'text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]'
              }
            >
              Currently Inside
            </p>
            <p
              className={`mt-1.5 tabular-nums text-white ${
                unifiedTypography
                  ? 'text-[20px] leading-tight font-semibold'
                  : 'font-display text-2xl font-bold'
              }`}
            >
              {activeFloorCount} <span className="text-xs font-normal text-[#A3A3A3]">/ {safeCap}</span>
            </p>
            <p className={unifiedTypography ? 'text-xs text-[#7A7A7A] mt-1' : 'text-[10px] text-[#A3A3A3] mt-0.5'}>
              Non-departed checked-in members
            </p>
          </div>

          <div className="p-4 border-[#303030]">
            <p
              className={
                unifiedTypography
                  ? 'text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]'
                  : 'text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]'
              }
            >
              Available Spots
            </p>
            <p
              className={`mt-1.5 tabular-nums text-white ${
                unifiedTypography
                  ? 'text-[20px] leading-tight font-semibold'
                  : 'font-display text-2xl font-bold'
              }`}
            >
              {availableSpots}
            </p>
            <p className={unifiedTypography ? 'text-xs text-[#7A7A7A] mt-1' : 'text-[10px] text-[#A3A3A3] mt-0.5'}>
              Frees only upon departure
            </p>
          </div>

          <div className="p-4 border-[#303030]">
            <p
              className={
                unifiedTypography
                  ? 'text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]'
                  : 'text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]'
              }
            >
              Floor Utilization
            </p>
            <p
              className={`mt-1.5 tabular-nums ${
                unifiedTypography
                  ? 'text-[20px] leading-tight font-semibold'
                  : 'font-display text-2xl font-bold'
              } ${crowdStatus.colorClass}`}
            >
              {occupancyPct}%
            </p>
            <p className={unifiedTypography ? 'text-xs text-[#7A7A7A] mt-1' : 'text-[10px] text-[#A3A3A3] mt-0.5'}>
              {crowdStatus.label} ({crowdConfig.warningThresholdPercent}% warn)
            </p>
          </div>

          <div className="p-4 border-[#303030]">
            <p
              className={
                unifiedTypography
                  ? 'text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]'
                  : 'text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]'
              }
            >
              Today Actual vs Expected
            </p>
            <p
              className={`mt-1.5 tabular-nums text-white ${
                unifiedTypography
                  ? 'text-[20px] leading-tight font-semibold'
                  : 'font-display text-2xl font-bold'
              }`}
            >
              {todayRecords.length}{' '}
              <span className="text-xs font-normal text-[#A3A3A3]">
                / {pendingExpectedPlans.length} pending
              </span>
            </p>
            <p className={unifiedTypography ? 'text-xs text-[#7A7A7A] mt-1' : 'text-[10px] text-[#A3A3A3] mt-0.5'}>
              {arrivedExpectedCount} planned visit(s) arrived today
            </p>
          </div>
        </div>
      </div>

      {/* Currently Inside Roster (Non-Departed) */}
      <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
            <Users
              className={`h-3.5 w-3.5 shrink-0 ${
                unifiedTypography ? 'text-[#A3A3A3]' : 'text-[#10B981]'
              }`}
              strokeWidth={1.75}
            />
            <span>Members Currently Inside ({insideRecords.length})</span>
          </h3>
          <span className="text-[10px] uppercase tracking-wider text-[#A3A3A3]">
            Live Actual Floor Roster
          </span>
        </div>

        {insideRecords.length === 0 ? (
          <p className="text-xs text-[#A3A3A3] py-3">
            No members are currently checked in on the gym floor.
          </p>
        ) : (
          <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#181818] max-h-64 overflow-y-auto">
            {insideRecords.map((rec) => {
              const checkInIso = rec.checkInAtIso || rec.createdAtIso;
              const checkInTimeLabel = checkInIso
                ? new Date(checkInIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Just now';
              const elapsedLabel = formatVisitDurationMinutes(undefined, checkInIso);

              return (
                <div
                  key={rec.recordId}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">{rec.memberName}</span>
                      <span className="rounded border border-[#164E35] bg-[#0B2218] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#6EE7B7]">
                        {formatAttendanceMethodLabel(rec.checkInMethod)}
                      </span>
                      {rec.expectedDepartureTime && (
                        <span className="rounded border border-[#303030] bg-[#222222] px-1.5 py-0.5 text-[10px] text-[#D4D4D4]">
                          Est. depart {rec.expectedDepartureTime}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#A3A3A3] flex flex-wrap items-center gap-2">
                      <span>In at {checkInTimeLabel} ({elapsedLabel} elapsed)</span>
                      {rec.locationStatus && (
                        <span className="inline-flex items-center gap-1 text-[#A3A3A3]">
                          <MapPin className="h-3 w-3 text-[#EF4444]" />
                          {rec.locationStatus}
                        </span>
                      )}
                    </p>
                  </div>

                  {onRecordMemberDeparture && (
                    <button
                      type="button"
                      disabled={departingRecordId === rec.recordId}
                      onClick={() => void handleManualDepart(rec)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#DC2626]/40 bg-[#220E10] px-2.5 py-1 text-[10px] font-bold uppercase text-[#FCA5A5] hover:bg-[#351116] hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      <LogOut className="h-3 w-3" />
                      <span>{departingRecordId === rec.recordId ? 'Updating...' : 'Record Depart'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Actual Hourly Demand + Expected Comparison + Zone Allocation */}
      {unifiedTypography ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Actual Hourly Check-Ins vs Forecasted Expected Arrivals */}
          <div className="lg:col-span-7 rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-5">
            {(() => {
              const yMax = Math.max(4, Math.ceil(maxActualOrExpected / 2) * 2);
              const yMid = Math.round(yMax / 2);
              const total7Day = last7DaysActual.reduce((sum, d) => sum + d.count, 0);
              const currentHour = new Date().getHours();
              const max7DayScale = Math.max(4, Math.ceil(max7Day / 2) * 2);

              return (
                <>
                  {/* Hourly Chart Header */}
                  <div className="min-w-0">
                    <h3 className="text-[13px] font-semibold tracking-tight text-white flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
                      <span>Today&apos;s Hourly Check-Ins vs Expected</span>
                    </h3>
                    <p className="text-xs text-[#8A8A8A] mt-0.5">
                      Hover any slot to inspect actual check-ins and forecast arrivals.
                    </p>
                  </div>

                  {/* Clean Open-Canvas Bar Chart with Floating Hover Tooltip */}
                  <div className="overflow-x-auto pb-1">
                    <div className="relative min-w-[400px] pl-8 pt-10">
                      {/* Minimal solid horizontal hairlines */}
                      <div
                        className="pointer-events-none absolute inset-x-0 top-10 bottom-7 flex flex-col justify-between"
                        aria-hidden="true"
                      >
                        {[yMax, yMid, 0].map((tick) => (
                          <div key={tick} className="flex items-center gap-3">
                            <span className="w-5 text-right text-[10px] text-[#5C5C5C] tabular-nums">
                              {tick}
                            </span>
                            <div
                              className={`flex-1 border-t ${
                                tick === 0 ? 'border-[#2E2E2E]' : 'border-[#1F1F1F]'
                              }`}
                            />
                          </div>
                        ))}
                      </div>

                      {/* Bar columns */}
                      <div className="relative z-10 grid grid-cols-10 h-40 items-end">
                        {hourCounts.map((slot, idx) => {
                          const isHovered = hoveredHour === slot.hour;
                          const isNow = slot.hour === currentHour;
                          const actualPct =
                            slot.actualCount > 0
                              ? Math.max(6, Math.round((slot.actualCount / yMax) * 100))
                              : 0;
                          const expectedPct =
                            slot.expectedInHour > 0
                              ? Math.max(6, Math.round((slot.expectedInHour / yMax) * 100))
                              : 0;
                          const tooltipAlign =
                            idx <= 1
                              ? 'left-0'
                              : idx >= hourCounts.length - 2
                              ? 'right-0'
                              : 'left-1/2 -translate-x-1/2';

                          return (
                            <button
                              key={slot.hour}
                              type="button"
                              onMouseEnter={() => setHoveredHour(slot.hour)}
                              onMouseLeave={() => setHoveredHour(null)}
                              onFocus={() => setHoveredHour(slot.hour)}
                              onBlur={() => setHoveredHour(null)}
                              aria-label={`${slot.label}: ${slot.actualCount} actual, ${slot.expectedInHour} expected`}
                              className="group relative flex flex-col items-center h-full justify-end cursor-default focus:outline-none"
                            >
                              {/* Floating tooltip on hover (no time label) */}
                              {isHovered && (
                                <div
                                  className={`pointer-events-none absolute -top-9 z-20 ${tooltipAlign} whitespace-nowrap rounded-lg border border-[#323232] bg-[#1B1B1B]/95 backdrop-blur px-2.5 py-1.5 shadow-xl shadow-black/50`}
                                >
                                  <div className="flex items-center gap-3 text-[11px] tabular-nums">
                                    <span className="inline-flex items-center gap-1.5 text-[#E5E5E5]">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                                      Actual <strong className="font-semibold text-white">{slot.actualCount}</strong>
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 text-[#E5E5E5]">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                                      Expected <strong className="font-semibold text-white">{slot.expectedInHour}</strong>
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Column hover wash */}
                              <div className="relative w-full flex-1 flex items-end justify-center gap-1 px-1 rounded-t-md transition-colors group-hover:bg-white/[0.04]">
                                <div
                                  className={`w-2.5 rounded-t-full transition-all duration-300 ease-out ${
                                    actualPct > 0
                                      ? 'bg-gradient-to-t from-[#B91C1C] to-[#EF4444] group-hover:brightness-110'
                                      : 'h-[2px] rounded-full bg-[#2F2F2F] group-hover:bg-[#5A5A5A]'
                                  }`}
                                  style={actualPct > 0 ? { height: `${actualPct}%` } : undefined}
                                />
                                {expectedPct > 0 && (
                                  <div
                                    className="w-2.5 rounded-t-full bg-gradient-to-t from-[#D97706] to-[#FBBF24] transition-all duration-300 ease-out group-hover:brightness-110"
                                    style={{ height: `${expectedPct}%` }}
                                  />
                                )}
                              </div>

                              <span
                                className={`mt-2.5 h-4 text-[10px] whitespace-nowrap tabular-nums transition-colors ${
                                  isHovered || isNow
                                    ? 'text-white font-semibold'
                                    : 'text-[#6E6E6E]'
                                }`}
                              >
                                {slot.label.replace(' ', '')}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 7-Day Actual Attendance Volume — matching open-canvas style */}
                  <div className="border-t border-[#222222] pt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold tracking-tight text-white flex items-center gap-2">
                        <BarChart3 className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
                        <span>Weekly Attendance Volume</span>
                      </span>
                      <span className="text-[11px] text-[#7A7A7A] tabular-nums">
                        {total7Day} visit{total7Day === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="relative pt-8">
                      {/* Baseline hairline */}
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-6 border-t border-[#2E2E2E]"
                        aria-hidden="true"
                      />
                      <div className="relative z-10 grid grid-cols-7 h-20 items-end">
                        {last7DaysActual.map((day, idx) => {
                          const isTodayBar = idx === last7DaysActual.length - 1;
                          const isHovered = hoveredDayIdx === idx;
                          const hPct =
                            day.count > 0
                              ? Math.max(10, Math.round((day.count / max7DayScale) * 100))
                              : 0;
                          const tooltipAlign =
                            idx === 0
                              ? 'left-0'
                              : idx === last7DaysActual.length - 1
                              ? 'right-0'
                              : 'left-1/2 -translate-x-1/2';

                          return (
                            <button
                              key={`${day.dayLabel}_${idx}`}
                              type="button"
                              onMouseEnter={() => setHoveredDayIdx(idx)}
                              onMouseLeave={() => setHoveredDayIdx(null)}
                              onFocus={() => setHoveredDayIdx(idx)}
                              onBlur={() => setHoveredDayIdx(null)}
                              aria-label={`${day.dayLabel}: ${day.count} visits`}
                              className="group relative flex flex-col items-center h-full justify-end cursor-default focus:outline-none"
                            >
                              {isHovered && (
                                <div
                                  className={`pointer-events-none absolute -top-7 z-20 ${tooltipAlign} whitespace-nowrap rounded-md border border-[#323232] bg-[#1B1B1B]/95 backdrop-blur px-2 py-1 text-[11px] font-medium text-white shadow-xl shadow-black/50 tabular-nums`}
                                >
                                  {day.count} visit{day.count === 1 ? '' : 's'}
                                </div>
                              )}
                              <div className="w-full flex-1 flex items-end justify-center rounded-t-md transition-colors group-hover:bg-white/[0.04]">
                                <div
                                  className={`w-4 rounded-t-full transition-all duration-300 ease-out ${
                                    hPct > 0
                                      ? isTodayBar
                                        ? 'bg-gradient-to-t from-[#B91C1C] to-[#EF4444]'
                                        : 'bg-gradient-to-t from-[#737373] to-[#F5F5F5]'
                                      : 'h-[2px] rounded-full bg-[#2F2F2F] group-hover:bg-[#5A5A5A]'
                                  }`}
                                  style={hPct > 0 ? { height: `${hPct}%` } : undefined}
                                />
                              </div>
                              <span
                                className={`mt-2 h-4 text-[11px] tabular-nums transition-colors ${
                                  isTodayBar || isHovered
                                    ? 'text-white font-semibold'
                                    : 'text-[#6E6E6E]'
                                }`}
                              >
                                {day.dayLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Floor Capacity & Studio Booking Snapshot */}
          <div className="lg:col-span-5 rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-5 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold tracking-tight text-white flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
                <span>Total Gym Occupancy</span>
              </h3>
              <span className="text-[11px] text-[#7A7A7A]">Live Headcount</span>
            </div>

            {/* Semi-circular arc occupancy gauge (no nested box) */}
            {(() => {
              const r = 82;
              const cx = 110;
              const cy = 104;
              const arcLen = Math.PI * r;
              const strokeOffset = arcLen * (1 - occupancyPct / 100);
              const pointAt = (pct: number) => {
                const theta = Math.PI * (1 - Math.max(0, Math.min(100, pct)) / 100);
                return { x: cx + r * Math.cos(theta), y: cy - r * Math.sin(theta) };
              };
              const warnPt = pointAt(warnThreshold);
              const critPt = pointAt(critThreshold);
              const arcColor =
                occupancyPct >= critThreshold
                  ? '#EF4444'
                  : occupancyPct >= warnThreshold
                  ? '#F59E0B'
                  : '#10B981';

              return (
                <div className="flex flex-col items-center pt-1">
                  <div className="relative w-full max-w-[240px]">
                    <svg viewBox="0 0 220 116" className="w-full h-auto overflow-visible" aria-hidden="true">
                      {/* Background track */}
                      <path
                        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
                        fill="none"
                        stroke="#222222"
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                      {/* Active progress arc */}
                      {occupancyPct > 0 && (
                        <path
                          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
                          fill="none"
                          stroke={arcColor}
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={arcLen}
                          strokeDashoffset={strokeOffset}
                          className="transition-all duration-700 ease-out"
                        />
                      )}
                      {/* Warn & Critical threshold dots on the arc */}
                      <circle cx={warnPt.x} cy={warnPt.y} r="3" fill="#F59E0B" />
                      <circle cx={critPt.x} cy={critPt.y} r="3" fill="#EF4444" />
                    </svg>
                    <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex flex-col items-center text-center">
                      <span className="text-[32px] leading-none font-bold tracking-tight text-white tabular-nums">
                        {occupancyPct}%
                      </span>
                      <span className="mt-1.5 text-xs text-[#8A8A8A] tabular-nums">
                        {activeFloorCount} / {safeCap} on floor
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-5 text-[11px] text-[#7A7A7A] tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                      Warn {warnThreshold}%
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                      Critical {critThreshold}%
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="border-t border-[#222222] pt-4 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]">
                Studio Booking Snapshot
              </p>
              <div className="space-y-3">
                {todaySampleSlots.map((slot) => {
                  const bookedCount = classBookings.filter(
                    (b) => b.status === 'booked' && b.classTitle === slot.className
                  ).length;
                  const cap = slot.maxCapacity || 20;
                  const pct = Math.min(100, Math.round((bookedCount / cap) * 100));
                  return (
                    <div key={slot.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="min-w-0 truncate">
                          <span className="text-[#E5E5E5] font-medium">{slot.className}</span>
                          {slot.slotLabel && (
                            <span className="ml-1.5 text-[11px] text-[#666666] tabular-nums">
                              {slot.slotLabel}
                            </span>
                          )}
                        </div>
                        <span className="text-[#8A8A8A] tabular-nums shrink-0">
                          {bookedCount} / {cap}
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-[#1F1F1F] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#B91C1C] to-[#EF4444] transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#222222] pt-4 mt-auto">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-2.5">
                Typical Traffic Windows
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-[#242424] bg-[#171717] px-3 py-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7A7A7A]">
                    Peak
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold text-white tabular-nums">
                    6 PM – 8 PM
                  </span>
                </div>
                <div className="rounded-lg border border-[#242424] bg-[#171717] px-3 py-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7A7A7A]">
                    Quiet
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold text-white tabular-nums">
                    12 PM – 4 PM
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Actual Hourly Check-Ins vs Forecasted Expected Arrivals */}
          <div className="lg:col-span-7 rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
                  <span>Today&apos;s Actual Hourly Check-Ins vs Expected Visits</span>
                </h3>
                <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                  Red bars show actual checked-in visits; amber bars show pending expected arrivals (forecast only).
                </p>
              </div>
              <div className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-[#A3A3A3] shrink-0">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-[#DC2626]" /> Actual
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-[#F59E0B]" /> Expected
                </span>
              </div>
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="h-36 min-w-[380px] flex items-end gap-2 pt-3">
                {hourCounts.map((slot) => {
                  const actualPct = slot.actualCount > 0 ? Math.max(10, Math.round((slot.actualCount / maxActualOrExpected) * 100)) : 4;
                  const expectedPct = slot.expectedInHour > 0 ? Math.max(10, Math.round((slot.expectedInHour / maxActualOrExpected) * 100)) : 0;
                  return (
                    <div key={slot.hour} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="text-[10px] font-mono text-[#A3A3A3] tabular-nums">
                        {slot.actualCount}
                        {slot.expectedInHour > 0 ? `+${slot.expectedInHour}` : ''}
                      </span>
                      <div className="w-full flex-1 flex items-end gap-0.5 justify-center">
                        <div
                          className={`w-1/2 rounded-t transition-all ${
                            slot.actualCount > 0 ? 'bg-[#DC2626]' : 'bg-[#222222]'
                          }`}
                          style={{ height: `${actualPct}%` }}
                          title={`${slot.label}: ${slot.actualCount} actual check-in(s)`}
                        />
                        {slot.expectedInHour > 0 && (
                          <div
                            className="w-1/2 rounded-t bg-[#F59E0B] transition-all"
                            style={{ height: `${expectedPct}%` }}
                            title={`${slot.label}: ${slot.expectedInHour} expected arrival(s) (forecast)`}
                          />
                        )}
                      </div>
                      <span className="text-[10px] text-[#A3A3A3] whitespace-nowrap">
                        {slot.label.replace(' ', '')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 7-Day Actual Attendance Trend */}
            <div className="border-t border-[#303030] pt-3 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold uppercase tracking-wider text-[#D4D4D4] flex items-center gap-1.5">
                  <BarChart3 className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>7-Day Actual Attendance Volume</span>
                </span>
                <span className="text-[10px] text-[#A3A3A3]">Actual visits only</span>
              </div>
              <div className="grid grid-cols-7 gap-2 h-20 items-end pt-1">
                {last7DaysActual.map((day, idx) => {
                  const hPct = day.count > 0 ? Math.max(14, Math.round((day.count / max7Day) * 100)) : 8;
                  return (
                    <div key={`${day.dayLabel}_${idx}`} className="flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[9px] font-mono text-[#A3A3A3] tabular-nums">{day.count}</span>
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t ${day.count > 0 ? 'bg-white/85' : 'bg-[#222222]'}`}
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-[#A3A3A3]">{day.dayLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Floor Capacity & Studio Booking Snapshot */}
          <div className="lg:col-span-5 rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#EF4444]" />
                <span>Total Gym Occupancy</span>
              </h3>
              <span className="text-[10px] text-[#A3A3A3]">Live Floor Headcount</span>
            </div>

            <div className="rounded-lg border border-[#303030] bg-[#181818] p-3.5 space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-[#D4D4D4]">Active Floor Capacity</span>
                <span className="font-mono text-xs font-bold text-white tabular-nums shrink-0">
                  {activeFloorCount} / {safeCap} ({occupancyPct}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#222222] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    occupancyPct >= critThreshold
                      ? 'bg-[#DC2626]'
                      : occupancyPct >= warnThreshold
                      ? 'bg-[#D97706]'
                      : 'bg-[#10B981]'
                  }`}
                  style={{ width: `${occupancyPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#A3A3A3]">
                <span>Warning threshold: {warnThreshold}%</span>
                <span>Critical threshold: {critThreshold}%</span>
              </div>
            </div>

            <div className="border-t border-[#303030] pt-3 space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                Studio Booking Snapshot
              </p>
              {todaySampleSlots.map((slot) => {
                const bookedCount = classBookings.filter(
                  (b) => b.status === 'booked' && b.classTitle === slot.className
                ).length;
                return (
                  <div key={slot.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-[#D4D4D4] truncate pr-2">{slot.className}</span>
                    <span className="font-mono text-[#A3A3A3] tabular-nums shrink-0">
                      {bookedCount} / {slot.maxCapacity || 20} booked
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-[#303030] pt-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] mb-1">
                Typical Baseline Peak Reference (Historical Reference Only)
              </p>
              <p className="text-[11px] text-[#A3A3A3]">
                Peak evening reference: 6 PM – 8 PM · Quiet mid-day window: 12 PM – 4 PM. Live counts above reflect actual check-ins only.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
