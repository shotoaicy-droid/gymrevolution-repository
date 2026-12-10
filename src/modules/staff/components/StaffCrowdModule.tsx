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
}) => {
  const [departingRecordId, setDepartingRecordId] = useState<string | null>(null);
  const safeCap = Math.max(10, crowdConfig.safeCapacity || 80);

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
          colorClass: 'text-[#EF3340]',
          badgeClass: 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]',
        }
      : occupancyPct >= crowdConfig.warningThresholdPercent
      ? {
          label: 'Busy',
          colorClass: 'text-[#F59E0B]',
          badgeClass: 'border-[#593D10] bg-[#211808] text-[#FCD34D]',
        }
      : {
          label: 'Normal',
          colorClass: 'text-[#10B981]',
          badgeClass: 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]',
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

  // Zone distribution from currently checked-in athletes
  const zones = [
    {
      name: 'Strength Floor',
      capacity: crowdConfig.zoneCapacities?.strengthFloor || 35,
      estimatedLoad: Math.round(activeFloorCount * 0.42),
    },
    {
      name: 'Cardio Zone',
      capacity: crowdConfig.zoneCapacities?.cardioZone || 20,
      estimatedLoad: Math.round(activeFloorCount * 0.24),
    },
    {
      name: 'Functional Turf',
      capacity: crowdConfig.zoneCapacities?.functionalTurf || 15,
      estimatedLoad: Math.round(activeFloorCount * 0.18),
    },
    {
      name: 'Group Studio',
      capacity: crowdConfig.zoneCapacities?.groupStudio || 20,
      estimatedLoad: Math.min(
        crowdConfig.zoneCapacities?.groupStudio || 20,
        classBookings.filter((b) => b.status === 'booked').length
      ),
    },
  ];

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
    <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1E1E1E] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#EF3340]" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#EF3340]">
              OCCUPANCY &amp; FLOOR CAPACITY MONITOR
            </span>
          </div>
          <h2 className="font-display text-xl font-bold uppercase text-white mt-1">
            Live Gym Occupancy, Active Floor Roster &amp; Peak Demand
          </h2>
          <p className="text-xs text-[#8E8E8E] mt-0.5">
            Occupancy increases only on check-in and decreases only when an actual departure is recorded against {safeCap} safe spots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${crowdStatus.badgeClass}`}
          >
            Status: {crowdStatus.label}
          </span>
          {onOpenAttendanceLedger && (
            <button
              type="button"
              onClick={onOpenAttendanceLedger}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3 text-[11px] font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] cursor-pointer"
            >
              <span>Attendance Ledger</span>
            </button>
          )}
          {canManageCrowd && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3 text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D4] hover:border-[#E11D2E] hover:text-white cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5 text-[#EF3340]" />
              <span>Capacity Rules</span>
            </button>
          )}
        </div>
      </div>

      {/* Alert Banner when busy/critical */}
      {occupancyPct >= crowdConfig.warningThresholdPercent && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#5C1A20] bg-[#1C0A0C] px-4 py-3 text-xs text-[#FCA5A5]">
          <AlertTriangle className="h-4 w-4 text-[#EF3340] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-white">
              Occupancy Alert: Facility at {occupancyPct}% of safe threshold
            </p>
            <p className="text-[#D4A5A9] mt-0.5">
              Consider reminding departing members to tap Depart at the desk QR or review non-departed sessions below.
            </p>
          </div>
        </div>
      )}

      {/* 4 Live Occupancy KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
            Currently Inside
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {activeFloorCount} <span className="text-sm font-normal text-[#7A7A7A]">/ {safeCap}</span>
          </p>
          <p className="text-[10px] text-[#7A7A7A] mt-0.5">Non-departed checked-in members</p>
        </div>

        <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
            Available Spots
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {availableSpots}
          </p>
          <p className="text-[10px] text-[#7A7A7A] mt-0.5">Frees only upon departure</p>
        </div>

        <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
            Floor Utilization
          </p>
          <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${crowdStatus.colorClass}`}>
            {occupancyPct}%
          </p>
          <p className="text-[10px] text-[#7A7A7A] mt-0.5">
            {crowdStatus.label} ({crowdConfig.warningThresholdPercent}% warn)
          </p>
        </div>

        <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
            Today Actual vs Expected
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {todayRecords.length}{' '}
            <span className="text-sm font-normal text-[#7A7A7A]">
              / {pendingExpectedPlans.length} pending
            </span>
          </p>
          <p className="text-[10px] text-[#7A7A7A] mt-0.5">
            {arrivedExpectedCount} planned visit(s) arrived today
          </p>
        </div>
      </div>

      {/* Currently Inside Roster (Non-Departed) */}
      <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-[#10B981]" />
            <span>Members Currently Inside ({insideRecords.length})</span>
          </h3>
          <span className="text-[10px] uppercase tracking-wider text-[#8E8E8E]">
            Live Actual Floor Roster
          </span>
        </div>

        {insideRecords.length === 0 ? (
          <p className="text-xs text-[#8E8E8E] py-3">
            No members are currently checked in on the gym floor.
          </p>
        ) : (
          <div className="divide-y divide-[#1A1A1A] rounded-lg border border-[#1E1E1E] bg-[#101010] max-h-64 overflow-y-auto">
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
                        <span className="rounded border border-[#2C2C2C] bg-[#181818] px-1.5 py-0.5 text-[10px] text-[#D4D4D4]">
                          Est. depart {rec.expectedDepartureTime}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#8E8E8E] flex flex-wrap items-center gap-2">
                      <span>In at {checkInTimeLabel} ({elapsedLabel} elapsed)</span>
                      {rec.locationStatus && (
                        <span className="inline-flex items-center gap-1 text-[#A3A3A3]">
                          <MapPin className="h-3 w-3 text-[#EF3340]" />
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
                      className="inline-flex items-center gap-1 rounded-md border border-[#5C1A20] bg-[#1C0A0C] px-2.5 py-1 text-[10px] font-bold uppercase text-[#FCA5A5] hover:bg-[#2F1115] hover:text-white cursor-pointer disabled:opacity-50"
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Actual Hourly Check-Ins vs Forecasted Expected Arrivals */}
        <div className="lg:col-span-7 rounded-lg border border-[#222222] bg-[#0B0B0B] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#EF3340]" />
                <span>Today&apos;s Actual Hourly Check-Ins vs Expected Visits</span>
              </h3>
              <p className="text-[11px] text-[#7A7A7A] mt-0.5">
                Red bars show actual checked-in visits; amber bars show pending expected arrivals (forecast only).
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-[#E11D2E]" /> Actual
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-[#F59E0B]" /> Expected
              </span>
            </div>
          </div>

          <div className="h-36 flex items-end gap-2 pt-3">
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
                        slot.actualCount > 0 ? 'bg-[#E11D2E]' : 'bg-[#222222]'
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
                  <span className="text-[10px] text-[#8E8E8E] whitespace-nowrap">
                    {slot.label.replace(' ', '')}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 7-Day Actual Attendance Trend */}
          <div className="border-t border-[#1C1C1C] pt-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold uppercase tracking-wider text-[#D4D4D4] flex items-center gap-1.5">
                <BarChart3 className="h-3.5 w-3.5 text-[#EF3340]" />
                <span>7-Day Actual Attendance Volume</span>
              </span>
              <span className="text-[10px] text-[#7A7A7A]">Actual visits only</span>
            </div>
            <div className="grid grid-cols-7 gap-2 h-20 items-end pt-1">
              {last7DaysActual.map((day, idx) => {
                const hPct = day.count > 0 ? Math.max(14, Math.round((day.count / max7Day) * 100)) : 8;
                return (
                  <div key={`${day.dayLabel}_${idx}`} className="flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[9px] font-mono text-[#9E9E9E] tabular-nums">{day.count}</span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t ${day.count > 0 ? 'bg-white/85' : 'bg-[#202020]'}`}
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-[#8E8E8E]">{day.dayLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Zone Occupancy & Class Capacity */}
        <div className="lg:col-span-5 rounded-lg border border-[#222222] bg-[#0B0B0B] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#EF3340]" />
              <span>Zone Capacity Allocation</span>
            </h3>
            <span className="text-[10px] text-[#7A7A7A]">From {activeFloorCount} Inside</span>
          </div>

          <div className="space-y-2.5">
            {zones.map((z) => {
              const pct = Math.min(100, Math.round((z.estimatedLoad / Math.max(1, z.capacity)) * 100));
              return (
                <div key={z.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#D4D4D4] font-medium">{z.name}</span>
                    <span className="font-mono text-[11px] text-[#9E9E9E] tabular-nums">
                      {z.estimatedLoad} / {z.capacity} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#1C1C1C] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 80 ? 'bg-[#E11D2E]' : pct >= 55 ? 'bg-[#D97706]' : 'bg-[#10B981]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[#1D1D1D] pt-3 space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
              Studio Booking Snapshot
            </p>
            {todaySampleSlots.map((slot) => {
              const bookedCount = classBookings.filter(
                (b) => b.status === 'booked' && b.classTitle === slot.className
              ).length;
              return (
                <div key={slot.id} className="flex items-center justify-between text-[11px]">
                  <span className="text-[#C4C4C4] truncate pr-2">{slot.className}</span>
                  <span className="font-mono text-[#8E8E8E] tabular-nums shrink-0">
                    {bookedCount} / {slot.maxCapacity || 20} booked
                  </span>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[#1D1D1D] pt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E] mb-1">
              Typical Baseline Peak Reference (Historical Reference Only)
            </p>
            <p className="text-[11px] text-[#9E9E9E]">
              Peak evening reference: 6 PM – 8 PM &middot; Quiet mid-day window: 12 PM – 4 PM. Live counts above reflect actual check-ins only.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
