import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Lock,
  LogOut,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import {
  formatAttendanceMethodLabel,
  formatVisitDurationMinutes,
} from '../../lib/membershipLifecycleService';
import {
  AttendanceRecord,
  ExpectedAttendancePlan,
} from '../../types/platform';

interface MemberAttendanceCalendarProps {
  userId?: string;
  attendanceRecords: AttendanceRecord[];
  activeCheckIn?: AttendanceRecord | null;
  expectedPlan?: ExpectedAttendancePlan | null;
  canCheckIn?: boolean;
  blockedReason?: string;
  onRequestCheckIn?: () => void;
  onRequestDepart?: () => void;
  onRequestRenew?: () => void;
  onPlanUpdated?: () => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_LABELS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function formatDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export const MemberAttendanceCalendar: React.FC<MemberAttendanceCalendarProps> = ({
  attendanceRecords,
  activeCheckIn,
  expectedPlan,
  canCheckIn = true,
  blockedReason,
  onRequestCheckIn,
  onRequestDepart,
  onRequestRenew,
}) => {
  const { businessProfile } = useGymPolicies();
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(
    () => formatDateKey(today.getFullYear(), today.getMonth(), today.getDate()),
    [today]
  );

  const [currentYear, setCurrentYear] = useState<number>(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  // Authoritative attendance records indexed by local calendar date
  const presentDaysMap = useMemo(() => {
    const result: Record<
      string,
      {
        time?: string;
        departureTime?: string;
        durationLabel?: string;
        location?: string;
        methodLabel?: string;
        isLiveInside?: boolean;
      }
    > = {};

    attendanceRecords.forEach((rec) => {
      const sourceIso = rec.checkInAtIso || rec.createdAtIso;
      if (!sourceIso) return;
      const d = new Date(sourceIso);
      if (Number.isNaN(d.getTime())) return;
      const key = formatDateKey(d.getFullYear(), d.getMonth(), d.getDate());
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const depStr = rec.departureAtIso
        ? new Date(rec.departureAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : undefined;
      result[key] = {
        time: timeStr,
        departureTime: depStr,
        durationLabel:
          rec.status === 'checked_out'
            ? formatVisitDurationMinutes(rec.durationMinutes, sourceIso)
            : 'In Gym',
        location: rec.locationStatus || rec.notes || businessProfile.gymName,
        methodLabel: formatAttendanceMethodLabel(rec.checkInMethod),
        isLiveInside: rec.status === 'checked_in',
      };
    });

    return result;
  }, [attendanceRecords, businessProfile.gymName]);

  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const monthStats = useMemo(() => {
    let presentCount = 0;
    let longestRun = 0;
    let currentRun = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      const key = formatDateKey(currentYear, currentMonth, day);
      if (presentDaysMap[key]) {
        presentCount += 1;
        currentRun += 1;
        if (currentRun > longestRun) longestRun = currentRun;
      } else {
        currentRun = 0;
      }
    }

    const totalCompletedMinutes = attendanceRecords.reduce((sum, rec) => {
      const sourceIso = rec.checkInAtIso || rec.createdAtIso;
      if (!sourceIso) return sum;
      const d = new Date(sourceIso);
      if (d.getFullYear() !== currentYear || d.getMonth() !== currentMonth) return sum;
      return sum + (typeof rec.durationMinutes === 'number' ? rec.durationMinutes : 0);
    }, 0);

    return {
      presentCount,
      longestRun,
      totalHoursLabel:
        totalCompletedMinutes > 0
          ? `${(totalCompletedMinutes / 60).toFixed(1)} hrs`
          : '—',
    };
  }, [currentYear, currentMonth, daysInMonth, presentDaysMap, attendanceRecords]);

  const todayEntry = presentDaysMap[todayKey];
  const isTodayPresent = Boolean(todayEntry);
  const isCheckedInNow = Boolean(activeCheckIn);

  const handleJumpToday = () => {
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
    setSelectedDateKey(todayKey);
  };

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
    setSelectedDateKey(null);
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
    setSelectedDateKey(null);
  };

  return (
    <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-1/4 h-72 w-72 rounded-full bg-[#DC2626]/[0.07] blur-3xl"
      />

      {/* Header & Month Controls */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#303030] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#221212] border border-[#DC2626]/30 text-[#EF4444]">
              <CalendarIcon className="h-4 w-4" />
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
              Verified Attendance Calendar
            </span>
          </div>
          <h2 className="mt-1.5 font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-[#FFFFFF]">
            Monthly Attendance Record
          </h2>
          <p className="mt-1 text-xs text-[#A3A3A3]">
            Verified check-ins from Reception QR, Online Check-In, and Front Desk sync automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleJumpToday}
            className="min-h-[38px] rounded-lg border border-[#303030] bg-[#101010] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#DC2626] hover:bg-[#222222] transition-colors cursor-pointer"
          >
            Today
          </button>
          <div className="flex items-center rounded-lg border border-[#303030] bg-[#101010] p-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 text-[#A3A3A3] hover:text-white rounded hover:bg-[#222222] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 sm:px-3 font-display text-xs sm:text-sm font-bold uppercase text-white min-w-[118px] sm:min-w-[136px] text-center whitespace-nowrap">
              {MONTH_NAMES[currentMonth]} {currentYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 text-[#A3A3A3] hover:text-white rounded hover:bg-[#222222] transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Membership Restriction Notice */}
      {!canCheckIn && (
        <div
          role="alert"
          className="relative z-10 rounded-xl border border-[#DC2626]/45 bg-[#221212] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 text-xs min-w-0">
            <Lock className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-bold uppercase tracking-wider text-white">
                Facility Check-In Restricted
              </p>
              <p className="text-[#FCA5A5] mt-0.5 leading-relaxed break-words">
                {blockedReason ||
                  'Your membership pass is not currently active. Renew or reinstate your membership to unlock check-ins.'}
              </p>
            </div>
          </div>
          {onRequestRenew && (
            <button
              type="button"
              onClick={onRequestRenew}
              className="shrink-0 w-full sm:w-auto min-h-[40px] rounded-lg bg-[#DC2626] px-4 py-2 font-display text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
            >
              Renew Membership
            </button>
          )}
        </div>
      )}

      {/* Today's Verified Status Banner */}
      <div
        className={`relative z-10 rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
          isCheckedInNow
            ? 'border-emerald-600/70 bg-emerald-950/35 text-emerald-200'
            : isTodayPresent
            ? 'border-emerald-700/60 bg-emerald-950/20 text-emerald-200'
            : 'border-[#303030] bg-[#101010] text-[#D4D4D4]'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-lg shrink-0 ${
              isTodayPresent
                ? 'bg-emerald-950/70 border border-emerald-700/60 text-emerald-400'
                : 'bg-[#221212] border border-[#DC2626]/30 text-[#EF4444]'
            }`}
          >
            {isTodayPresent ? <ShieldCheck className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FFFFFF]">
              Today&apos;s Attendance &middot;{' '}
              {today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </p>
            <p className="mt-0.5 text-xs sm:text-sm font-semibold text-white leading-snug break-words">
              {isCheckedInNow && activeCheckIn
                ? `Currently Inside · Checked in at ${new Date(
                    activeCheckIn.checkInAtIso || activeCheckIn.createdAtIso
                  ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${formatAttendanceMethodLabel(
                    activeCheckIn.checkInMethod
                  )})`
                : isTodayPresent
                ? `Completed Visit · Checked in ${todayEntry.time || 'today'}${
                    todayEntry.departureTime ? ` · Departed ${todayEntry.departureTime}` : ''
                  }${todayEntry.durationLabel ? ` (${todayEntry.durationLabel})` : ''}`
                : expectedPlan?.status === 'expected'
                ? `Expected Visit Scheduled (${expectedPlan.expectedArrivalTime}${
                    expectedPlan.expectedDepartureTime ? ` – ${expectedPlan.expectedDepartureTime}` : ''
                  }) · Check in on arrival`
                : !canCheckIn
                ? blockedReason || 'Check-in disabled until your membership pass is active.'
                : 'Not checked in today. Use Online Check-In above or scan the Reception Desk QR on arrival.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isCheckedInNow && onRequestDepart ? (
            <button
              type="button"
              onClick={onRequestDepart}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Depart Gym</span>
            </button>
          ) : !isTodayPresent && canCheckIn && onRequestCheckIn ? (
            <button
              type="button"
              onClick={onRequestCheckIn}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Check In Online</span>
            </button>
          ) : isTodayPresent ? (
            <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-950/60 border border-emerald-700/60 px-4 py-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>Checked In Today</span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Monthly Summary Strip */}
      <div className="relative z-10 rounded-xl border border-[#303030] bg-[#101010] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#303030] overflow-hidden">
        <div className="p-4">
          <div className="flex items-center justify-between text-emerald-400">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em]">Verified Visits</span>
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {monthStats.presentCount} <span className="text-xs font-normal text-[#A3A3A3]">Days</span>
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-[#EF4444]">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em]">Longest Month Streak</span>
            <Flame className="h-3.5 w-3.5 shrink-0" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {monthStats.longestRun} <span className="text-xs font-normal text-[#A3A3A3]">Days</span>
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-[#EF4444]">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em]">Time on Floor</span>
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {monthStats.totalHoursLabel}
          </p>
        </div>
      </div>

      {/* Calendar Grid (compact indicators on mobile, full timestamp badge on sm+) */}
      <div className="relative z-10 border border-[#303030] rounded-xl overflow-hidden bg-[#101010]">
        <div className="grid grid-cols-7 border-b border-[#303030] bg-[#222222]/60 text-center text-[9px] sm:text-[10px] font-bold tracking-wider text-[#A3A3A3] py-2.5">
          {DAY_LABELS.map((label) => (
            <div key={label}>
              <span className="sm:hidden">{label.slice(0, 1)}</span>
              <span className="hidden sm:inline">{label}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-[#303030]/60">
          {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
            <div
              key={`empty-${idx}`}
              className="min-h-[50px] sm:min-h-[88px] bg-[#0A0A0A]/70 p-1.5 sm:p-2 opacity-35"
            />
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dateKey = formatDateKey(currentYear, currentMonth, dayNum);
            const entry = presentDaysMap[dateKey];
            const isToday = dateKey === todayKey;
            const isSelected = dateKey === selectedDateKey;

            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => setSelectedDateKey(isSelected ? null : dateKey)}
                aria-label={`${MONTH_NAMES[currentMonth]} ${dayNum}${entry ? ', visited' : ''}`}
                className={`min-h-[50px] sm:min-h-[88px] p-1.5 sm:p-2.5 flex flex-col justify-between text-left transition-colors cursor-pointer relative ${
                  isSelected
                    ? 'bg-[#222222] ring-2 ring-inset ring-[#DC2626] z-10'
                    : 'hover:bg-[#181818]'
                } ${isToday ? 'bg-[#221414]' : 'bg-[#101010]'}`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`inline-flex items-center justify-center text-xs sm:text-sm font-bold font-display rounded-md tabular-nums ${
                      isToday ? 'bg-[#DC2626] text-white h-6 w-6' : 'text-[#D4D4D4]'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {isToday && (
                    <span className="text-[9px] font-bold tracking-wider text-[#EF4444] uppercase hidden sm:inline">
                      Today
                    </span>
                  )}
                </div>

                <div className="mt-1 w-full">
                  {entry ? (
                    <>
                      {/* Mobile compact indicator (no text clipping on 320px!) */}
                      <span
                        className={`sm:hidden flex items-center justify-center w-full`}
                        aria-hidden="true"
                      >
                        <span
                          className={`h-1.5 w-full max-w-[20px] rounded-full ${
                            entry.isLiveInside ? 'bg-emerald-400' : 'bg-emerald-500/80'
                          }`}
                        />
                      </span>
                      {/* Desktop/Tablet full timestamp badge */}
                      <span
                        className={`hidden sm:inline-flex w-full items-center gap-1 rounded border px-1.5 py-1 text-[10px] font-semibold truncate tabular-nums ${
                          entry.isLiveInside
                            ? 'bg-emerald-700/70 border-emerald-400 text-white'
                            : 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">{entry.time ? entry.time : 'Checked In'}</span>
                      </span>
                    </>
                  ) : (
                    <span className="text-[10px] text-[#404040] hidden sm:block">&middot;</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Inspection Detail */}
      {selectedDateKey && presentDaysMap[selectedDateKey] && (
        <div className="relative z-10 rounded-xl border border-[#303030] bg-[#222222] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="min-w-0">
            <p className="font-display text-sm font-bold uppercase text-white tabular-nums">
              Verified Visit &middot; {selectedDateKey}
            </p>
            <p className="text-emerald-300 mt-0.5 break-words tabular-nums">
              Checked in at {presentDaysMap[selectedDateKey].time} ({presentDaysMap[selectedDateKey].methodLabel || 'Club Entry'})
              {presentDaysMap[selectedDateKey].departureTime
                ? ` · Departed ${presentDaysMap[selectedDateKey].departureTime}`
                : ''}
              {presentDaysMap[selectedDateKey].durationLabel
                ? ` · ${presentDaysMap[selectedDateKey].durationLabel}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedDateKey(null)}
            className="text-[11px] font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>
      )}

      {/* Legend */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#303030] text-xs text-[#A3A3A3]">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" />
          <span>Verified Check-In (Tap any highlighted day for details)</span>
        </div>

        <div className="flex items-center gap-1.5 text-[#A3A3A3]">
          <MapPin className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
          <span>Optional GPS consent supported on Online Check-In</span>
        </div>
      </div>
    </div>
  );
};
