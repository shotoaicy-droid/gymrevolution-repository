import React, { useEffect, useMemo, useState } from 'react';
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
  Moon,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatAttendanceMethodLabel,
  formatVisitDurationMinutes,
} from '../../lib/membershipLifecycleService';
import {
  AttendanceRecord,
  AttendanceScheduleDay,
  DayAttendanceStatus,
  ExpectedAttendancePlan,
} from '../../types/platform';

interface MemberAttendanceCalendarProps {
  userId: string;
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
  userId,
  attendanceRecords,
  activeCheckIn,
  expectedPlan,
  canCheckIn = true,
  blockedReason,
  onRequestCheckIn,
  onRequestDepart,
  onRequestRenew,
  onPlanUpdated,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(
    () => formatDateKey(today.getFullYear(), today.getMonth(), today.getDate()),
    [today]
  );

  const [currentYear, setCurrentYear] = useState<number>(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  // Personal workout/rest-day planner map stored in localStorage per user (never counts as actual check-in)
  const storageKey = `gymrev_attendance_schedule_${userId}`;
  const [scheduleMap, setScheduleMap] = useState<Record<string, AttendanceScheduleDay>>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {
      // Ignore JSON parse errors
    }
    return {};
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        setScheduleMap(JSON.parse(stored));
      }
    } catch {
      // Ignore storage read errors
    }
  }, [attendanceRecords, storageKey]);

  const updateScheduleMap = (
    updater: (prev: Record<string, AttendanceScheduleDay>) => Record<string, AttendanceScheduleDay>
  ) => {
    setScheduleMap((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Merge user planning entries with authoritative Firestore attendanceRecords
  const mergedDayStatus = useMemo(() => {
    const result: Record<
      string,
      {
        status: DayAttendanceStatus;
        time?: string;
        departureTime?: string;
        durationLabel?: string;
        location?: string;
        methodLabel?: string;
        isLiveInside?: boolean;
      }
    > = {};

    // 1. Personal training/rest schedule selections ('planned' or 'absent' only)
    Object.entries(scheduleMap).forEach(([dateKey, item]) => {
      if (item.status === 'planned' || item.status === 'absent') {
        result[dateKey] = {
          status: item.status,
          time: item.checkInTime,
          location: item.locationStatus,
        };
      }
    });

    // 2. Authoritative Firestore attendance check-ins (highest authority)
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
        status: 'present',
        time: timeStr,
        departureTime: depStr,
        durationLabel:
          rec.status === 'checked_out'
            ? formatVisitDurationMinutes(rec.durationMinutes, sourceIso)
            : 'In Gym',
        location: rec.locationStatus || rec.notes || 'SP Ring Road Club',
        methodLabel: formatAttendanceMethodLabel(rec.checkInMethod),
        isLiveInside: rec.status === 'checked_in',
      };
    });

    return result;
  }, [scheduleMap, attendanceRecords]);

  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const monthStats = useMemo(() => {
    let presentCount = 0;
    let plannedCount = 0;
    let absentCount = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const key = formatDateKey(currentYear, currentMonth, day);
      const entry = mergedDayStatus[key];
      if (entry?.status === 'present') presentCount += 1;
      else if (entry?.status === 'planned') plannedCount += 1;
      else if (entry?.status === 'absent') absentCount += 1;
    }
    return {
      presentCount,
      plannedCount,
      absentCount,
      totalTracked: presentCount + plannedCount,
    };
  }, [currentYear, currentMonth, daysInMonth, mergedDayStatus]);

  const todayEntry = mergedDayStatus[todayKey];
  const isTodayPresent = todayEntry?.status === 'present';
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

  const handleSetPlanStatus = (status: 'planned' | 'absent' | 'clear') => {
    if (!selectedDateKey) return;
    if (status === 'clear') {
      updateScheduleMap((prev) => {
        const next = { ...prev };
        delete next[selectedDateKey];
        return next;
      });
    } else {
      const item: AttendanceScheduleDay = {
        dateStr: selectedDateKey,
        status,
        updatedAtIso: new Date().toISOString(),
      };
      updateScheduleMap((prev) => ({ ...prev, [selectedDateKey]: item }));
    }
    if (onPlanUpdated) onPlanUpdated();
    setSelectedDateKey(null);
  };

  return (
    <div className="rounded-2xl border border-[#262626] bg-[#121212] p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-[radial-gradient(circle,rgba(227,38,54,0.06)_0%,transparent_70%)] pointer-events-none" />

      {/* Header & Month Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#202020] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#19090A] text-[#E32636]">
              <CalendarIcon className="h-4 w-4" />
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#EF3340]">
              ATTENDANCE LOG &amp; TRAINING PLANNER
            </span>
          </div>
          <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-[#FFFFFF]">
            Member Attendance Calendar
          </h2>
          <p className="mt-1 text-xs text-[#A1A1A1]">
            Verified check-ins from Reception QR, Online Check-In, and Front Desk sync here automatically. Use calendar dates to plan upcoming workout or rest days.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleJumpToday}
            className="rounded-lg border border-[#2B2B2B] bg-[#161616] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#E32636] transition-colors cursor-pointer"
          >
            Today
          </button>
          <div className="flex items-center rounded-lg border border-[#2B2B2B] bg-[#161616] p-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 text-[#A1A1A1] hover:text-white rounded hover:bg-[#222222] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 font-display text-sm font-bold uppercase text-white min-w-[130px] text-center">
              {MONTH_NAMES[currentMonth]} {currentYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 text-[#A1A1A1] hover:text-white rounded hover:bg-[#222222] transition-colors cursor-pointer"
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
          className="rounded-xl border border-[#5C1A20] bg-[#19090A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 text-xs">
            <Lock className="h-4 w-4 text-[#EF3340] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold uppercase tracking-wider text-white">
                Facility Check-In Restricted
              </p>
              <p className="text-[#FCA5A5] mt-0.5 leading-relaxed">
                {blockedReason ||
                  'Your membership pass is not currently active. Renew or reinstate your membership to unlock check-ins.'}
              </p>
            </div>
          </div>
          {onRequestRenew && (
            <button
              type="button"
              onClick={onRequestRenew}
              className="shrink-0 rounded-lg bg-[#E32636] px-4 py-2 font-display text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#B91C2B] cursor-pointer"
            >
              Renew Membership
            </button>
          )}
        </div>
      )}

      {/* Today's Verified Status Banner */}
      <div
        className={`rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
          isCheckedInNow
            ? 'border-[#059669] bg-[#064E3B]/30 text-[#A7F3D0]'
            : isTodayPresent
            ? 'border-[#065F46] bg-[#064E3B]/15 text-[#A7F3D0]'
            : 'border-[#2B2B2B] bg-[#151213] text-[#D4D4D4]'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
              isTodayPresent ? 'bg-[#065F46] text-[#34D399]' : 'bg-[#19090A] text-[#EF3340]'
            }`}
          >
            {isTodayPresent ? <ShieldCheck className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[#FFFFFF]">
              TODAY&apos;S ATTENDANCE &middot;{' '}
              {today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </p>
            <p className="mt-0.5 text-xs sm:text-sm font-semibold text-white">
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
              className="inline-flex items-center gap-2 rounded-xl bg-[#E32636] hover:bg-[#B91C2B] px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-all cursor-pointer shadow-lg"
            >
              <LogOut className="h-4 w-4" />
              <span>Depart Gym</span>
            </button>
          ) : !isTodayPresent && canCheckIn && onRequestCheckIn ? (
            <button
              type="button"
              onClick={onRequestCheckIn}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white transition-all cursor-pointer shadow-lg"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Check In Online</span>
            </button>
          ) : isTodayPresent ? (
            <span className="inline-flex items-center gap-2 rounded-xl bg-emerald-950/60 border border-emerald-800 px-4 py-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>Checked In Today</span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Monthly Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] p-3.5">
          <div className="flex items-center justify-between text-[#34D399]">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Verified Visits</span>
            <CheckCircle2 className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {monthStats.presentCount} <span className="text-xs font-normal text-[#8E8E8E]">Days</span>
          </p>
        </div>

        <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] p-3.5">
          <div className="flex items-center justify-between text-[#EF3340]">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Planned Days</span>
            <Flame className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {monthStats.plannedCount} <span className="text-xs font-normal text-[#8E8E8E]">Days</span>
          </p>
        </div>

        <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] p-3.5">
          <div className="flex items-center justify-between text-[#A1A1A1]">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Rest / Away</span>
            <Moon className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {monthStats.absentCount} <span className="text-xs font-normal text-[#8E8E8E]">Days</span>
          </p>
        </div>

        <div className="rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] p-3.5">
          <div className="flex items-center justify-between text-[#E32636]">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Plan Adherence</span>
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {monthStats.totalTracked > 0
              ? `${Math.round((monthStats.presentCount / Math.max(1, monthStats.totalTracked)) * 100)}%`
              : '—'}
          </p>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="border border-[#222222] rounded-xl overflow-hidden bg-[#0A0A0A]">
        <div className="grid grid-cols-7 border-b border-[#222222] bg-[#111111] text-center text-[10px] font-bold tracking-wider text-[#8E8E8E] py-2.5">
          {DAY_LABELS.map((label) => (
            <div key={label}>{label}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-[#1C1C1C]">
          {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
            <div
              key={`empty-${idx}`}
              className="min-h-[85px] sm:min-h-[100px] bg-[#080808]/60 p-2 opacity-30"
            />
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dateKey = formatDateKey(currentYear, currentMonth, dayNum);
            const entry = mergedDayStatus[dateKey];
            const isToday = dateKey === todayKey;
            const isSelected = dateKey === selectedDateKey;

            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => setSelectedDateKey(isSelected ? null : dateKey)}
                className={`min-h-[85px] sm:min-h-[100px] p-2 sm:p-2.5 flex flex-col justify-between text-left transition-all cursor-pointer relative ${
                  isSelected
                    ? 'bg-[#1E1E1E] ring-2 ring-[#E32636] z-10'
                    : 'hover:bg-[#151515]'
                } ${isToday ? 'bg-[#150F10]' : 'bg-[#0B0B0B]'}`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`inline-flex items-center justify-center text-xs sm:text-sm font-bold font-display rounded-md ${
                      isToday ? 'bg-[#E32636] text-white h-6 w-6' : 'text-[#D4D4D4]'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {isToday && (
                    <span className="text-[9px] font-bold tracking-wider text-[#EF3340] uppercase hidden sm:inline">
                      Today
                    </span>
                  )}
                </div>

                <div className="mt-1 w-full">
                  {entry?.status === 'present' ? (
                    <span
                      className={`inline-flex w-full items-center gap-1 rounded border px-1.5 py-1 text-[10px] font-semibold truncate ${
                        entry.isLiveInside
                          ? 'bg-[#065F46] border-[#10B981] text-white'
                          : 'bg-[#064E3B] border-[#065F46] text-[#6EE7B7]'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">{entry.time ? entry.time : 'Checked In'}</span>
                    </span>
                  ) : entry?.status === 'planned' ? (
                    <span className="inline-flex w-full items-center gap-1 rounded bg-[#2B0E10] border border-[#451417] px-1.5 py-1 text-[10px] font-semibold text-[#F87171] truncate">
                      <Flame className="h-3 w-3 shrink-0 text-[#EF3340]" />
                      <span className="truncate">Planned</span>
                    </span>
                  ) : entry?.status === 'absent' ? (
                    <span className="inline-flex w-full items-center gap-1 rounded bg-[#1C1C1C] border border-[#2B2B2B] px-1.5 py-1 text-[10px] font-semibold text-[#A1A1A1] truncate">
                      <Moon className="h-3 w-3 shrink-0" />
                      <span className="truncate">Rest Day</span>
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#525252] hidden sm:block">&middot;&middot;&middot;</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Schedule Planner */}
      {selectedDateKey && (
        <div className="rounded-xl border border-[#2B2B2B] bg-[#141414] p-5 space-y-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#222222] pb-3">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-[#E32636]" />
              <h3 className="font-display text-sm font-bold uppercase text-white">
                Training Schedule Note · {selectedDateKey}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDateKey(null)}
              className="text-[#8E8E8E] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {mergedDayStatus[selectedDateKey]?.status === 'present' ? (
            <p className="text-xs text-[#6EE7B7]">
              Verified gym check-in recorded at {mergedDayStatus[selectedDateKey]?.time} (
              {mergedDayStatus[selectedDateKey]?.methodLabel || 'Club Entry'})
              {mergedDayStatus[selectedDateKey]?.departureTime
                ? ` · Departed ${mergedDayStatus[selectedDateKey]?.departureTime}`
                : ''}
              .
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleSetPlanStatus('planned')}
                className="flex items-center gap-2 rounded-lg border border-[#451417] bg-[#19090A] hover:bg-[#2B0E10] px-4 py-2 text-xs font-bold uppercase text-[#EF3340] transition-colors cursor-pointer"
              >
                <Flame className="h-4 w-4" />
                <span>Mark Workout Planned</span>
              </button>

              <button
                type="button"
                onClick={() => handleSetPlanStatus('absent')}
                className="flex items-center gap-2 rounded-lg border border-[#2B2B2B] bg-[#181818] hover:bg-[#222222] px-4 py-2 text-xs font-bold uppercase text-[#D4D4D4] transition-colors cursor-pointer"
              >
                <Moon className="h-4 w-4 text-[#8E8E8E]" />
                <span>Mark Rest Day</span>
              </button>

              {mergedDayStatus[selectedDateKey] && (
                <button
                  type="button"
                  onClick={() => handleSetPlanStatus('clear')}
                  className="flex items-center gap-1.5 rounded-lg border border-[#333333] px-3 py-2 text-xs text-[#8E8E8E] hover:text-[#EF3340] transition-colors cursor-pointer ml-auto"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Clear Plan</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#1C1C1C] text-xs text-[#8E8E8E]">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
            <span>Verified Check-In (Reception QR / Online / Front Desk)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
            <span>Planned Training Day</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#525252]" />
            <span>Rest Day</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[#A1A1A1]">
          <MapPin className="h-3.5 w-3.5 text-[#E32636]" />
          <span>Optional GPS consent supported on Online Check-In</span>
        </div>
      </div>
    </div>
  );
};
