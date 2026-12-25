/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  History,
  LogOut,
  MapPin,
  QrCode,
  Search,
   ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ConfirmActionModal } from '../../../../components/attendance/ConfirmActionModal';
import { PermanentReceptionQrCard } from '../../../../components/attendance/PermanentReceptionQrCard';
import {
  AnimatedStatNumber,
  AnimatedStatusBadge,
  MotionAlertBanner,
  MotionButton,
  MotionModalShell,
} from '../../../../components/ui/MotionPrimitives';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import {
  computeMemberVisitSummaries,
  countUniqueMembers,
  filterAttendanceRecordsByDateRange,
  getDatePresetBounds,
  summarizeDailyAttendance,
  summarizeMonthlyAttendance,
  summarizeWeeklyAttendance,
  AttendanceDatePreset,
} from '../../../../lib/attendanceAnalytics';
import {
  fetchEntranceQrConfigApi,
  formatAttendanceMethodLabel,
  formatIsoDateInTimezoneClient,
  formatVisitDurationMinutes,
  getMembershipStatusBadgeClass,
  isMembershipAccessAllowed,
} from '../../../../lib/membershipLifecycleService';
import {
  ALL_WEEKDAYS,
  formatWeekdayShortList,
  normalizeWeeklySchedule,
} from '../../../../lib/staffManagementUtils';
import {
  AttendanceAuditRecord,
  AttendanceCheckInMethod,
  AttendanceRecord,
  AttendanceStatus,
  StaffDutyAttendanceRecord,
  StaffRoleRecord,
  StaffScheduleChangeRequest,
  StaffShiftType,
  WeekdayKey,
} from '../../../../types/platform';
import { isTodayIso, StaffPortalSharedProps } from '../../types/staffPortal';
import { StaffCrowdModule } from '../StaffCrowdModule';

interface StaffAttendanceSectionProps extends StaffPortalSharedProps {
  staffDutyRecords: StaffDutyAttendanceRecord[];
  attendanceAuditLogs?: AttendanceAuditRecord[];
  onManualStaffClockToggle: (
    staff: StaffRoleRecord,
    shiftType: StaffShiftType,
    notes?: string
  ) => Promise<{ ok: boolean; error?: string } | void>;
  onStaffSelfCheckIn?: (input?: {
    notes?: string;
    verifiedMethod?: 'staff_qr_scan' | 'manual_terminal';
    qrToken?: string;
    presenceCode?: string;
  }) => Promise<{ ok: boolean; error?: string } | void>;
  onStaffSelfCheckOut?: (input?: {
    verifiedMethod?: 'staff_qr_scan' | 'manual_terminal';
    qrToken?: string;
    presenceCode?: string;
  }) => Promise<{ ok: boolean; error?: string } | void>;
  qrSource?: string;
  qrToken?: string;
  onCorrectStaffAttendanceRecord?: (
    recordId: string,
    clockInIso: string,
    clockOutIso?: string,
    status?: 'on_duty' | 'completed',
    notes?: string
  ) => Promise<void>;
  onLogSessionAttendance: (
    memberUid: string,
    method: AttendanceCheckInMethod,
    notes: string
  ) => Promise<boolean | void>;
  onRecordMemberDeparture?: (
    memberUid: string,
    recordId?: string
  ) => Promise<boolean | void>;
  onCorrectAttendanceRecord: (input: {
    recordId: string;
    checkInMethod: AttendanceCheckInMethod;
    status: AttendanceStatus;
    checkInAtIso?: string;
    departureAtIso?: string;
    notes: string;
    correctionReason?: string;
  }) => Promise<{ ok: boolean; error?: string } | void>;
  onOpenReceptionQrDestination?: () => void;
  onOpenMemberProfile?: (uid: string) => void;
  scheduleRequests?: StaffScheduleChangeRequest[];
  onSubmitScheduleRequest?: (input: {
    requestedDays: WeekdayKey[];
    requestedStartTime: string;
    requestedEndTime: string;
    reason: string;
  }) => Promise<void>;
  controlledSubTab?: AttendanceSubTab;
  hideInternalSubTabBar?: boolean;
  onSubTabChange?: (tab: AttendanceSubTab) => void;
  visibleSubTabs?: AttendanceSubTab[];
}

export type AttendanceSubTab = 'members' | 'occupancy' | 'reception_qr' | 'reports' | 'staff_shift';

function toLocalDatetimeInput(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
    dt.getHours()
  )}:${pad(dt.getMinutes())}`;
}

export const StaffAttendanceSection: React.FC<StaffAttendanceSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  members,
  attendanceRecords,
  attendanceAuditLogs = [],
  expectedPlans = [],
  classBookings,
  scheduleSessions,
  crowdConfig,
  staffRoles,
  staffDutyRecords,
  globalSearch,
  onNavigateSection,
  onManualStaffClockToggle,
  onStaffSelfCheckIn,
  onStaffSelfCheckOut,
  onCorrectStaffAttendanceRecord,
  onLogSessionAttendance,
  onRecordMemberDeparture,
  onCorrectAttendanceRecord,
  onOpenReceptionQrDestination,
  onOpenMemberProfile,
  scheduleRequests = [],
  onSubmitScheduleRequest,
  controlledSubTab,
  hideInternalSubTabBar = false,
  onSubTabChange,
  visibleSubTabs,
  qrSource = '',
  qrToken = '',
}) => {
  const { policies, businessProfile } = useGymPolicies();
  const [internalSubTab, setInternalSubTab] = useState<AttendanceSubTab>(
    controlledSubTab || 'members'
  );
  const subTab: AttendanceSubTab = controlledSubTab || internalSubTab;
  const setSubTab = (next: AttendanceSubTab) => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
  };

  // Date Filtering & Presets
  const [datePreset, setDatePreset] = useState<AttendanceDatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Member Assisted Check-In State
  const [selectedMemberUid, setSelectedMemberUid] = useState('');
  const [assistedMethod, setAssistedMethod] = useState<AttendanceCheckInMethod>('front_desk');
  const [assistedNote, setAssistedNote] = useState('');
  const [assistedBusy, setAssistedBusy] = useState(false);

  // Member Ledger Filter & Search
  const [memberFilter, setMemberFilter] = useState<
    'all' | 'checked_in' | 'checked_out' | 'reception_qr' | 'online' | 'front_desk' | 'trainer_session'
  >('all');
  const [membershipStatusFilter, setMembershipStatusFilter] = useState<string>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [departingRecordId, setDepartingRecordId] = useState<string | null>(null);

  // Member Attendance History Modal (Drawer) State
  const [historyModalUid, setHistoryModalUid] = useState<string | null>(null);

  // Member Record Correction Modal
  const [editingMemberRecord, setEditingMemberRecord] = useState<AttendanceRecord | null>(null);
  const [editMemberMethod, setEditMemberMethod] = useState<AttendanceCheckInMethod>('front_desk');
  const [editMemberStatus, setEditMemberStatus] = useState<AttendanceStatus>('checked_in');
  const [editMemberCheckIn, setEditMemberCheckIn] = useState('');
  const [editMemberDeparture, setEditMemberDeparture] = useState('');
  const [editMemberNotes, setEditMemberNotes] = useState('');
  const [editMemberReason, setEditMemberReason] = useState('');
  const [editMemberError, setEditMemberError] = useState('');
  const [pendingDepartRec, setPendingDepartRec] = useState<AttendanceRecord | null>(null);
  const [editMemberBusy, setEditMemberBusy] = useState(false);

  // Staff Shift Check-In / Correction State
  const [selfNotes, setSelfNotes] = useState('');
  const [selfPresenceCode, setSelfPresenceCode] = useState('');
  const [selfQrError, setSelfQrError] = useState('');
  const [selfQrSuccess, setSelfQrSuccess] = useState('');
  const [selfQrPresenceRequired, setSelfQrPresenceRequired] = useState(false);
  const [confirmStaffClockOutOpen, setConfirmStaffClockOutOpen] = useState(false);
  const [selfBusy, setSelfBusy] = useState(false);
  const [staffDutyFilter, setStaffDutyFilter] = useState<'all' | 'on_duty' | 'completed'>('all');

  const isStaffQrScanEntry = qrSource === 'entrance_qr' && Boolean(qrToken.trim());

  useEffect(() => {
    if (subTab !== 'staff_shift') return;
    let active = true;
    fetchEntranceQrConfigApi()
      .then((res) => {
        if (active && res?.config) {
          setSelfQrPresenceRequired(Boolean(res.config.presenceVerificationEnabled));
        }
      })
      .catch(() => {
        // Default to fast optional flow when config fetch fails
      });
    return () => {
      active = false;
    };
  }, [subTab]);
  const [editingStaffRecord, setEditingStaffRecord] = useState<StaffDutyAttendanceRecord | null>(null);
  const [editClockIn, setEditClockIn] = useState('');
  const [editClockOut, setEditClockOut] = useState('');
  const [editStatus, setEditStatus] = useState<'on_duty' | 'completed'>('on_duty');
  const [editStaffNotes, setEditStaffNotes] = useState('');
  const [editStaffBusy, setEditStaffBusy] = useState(false);

  // My Weekly Schedule Change Request State
  const [schedReqOpen, setSchedReqOpen] = useState(false);
  const [schedReqDays, setSchedReqDays] = useState<WeekdayKey[]>(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
  const [schedReqStart, setSchedReqStart] = useState('10:00');
  const [schedReqEnd, setSchedReqEnd] = useState('18:00');
  const [schedReqReason, setSchedReqReason] = useState('');
  const [schedReqBusy, setSchedReqBusy] = useState(false);

  const combinedSearch = (ledgerSearch || globalSearch).trim().toLowerCase();
  const todayDateStr = formatIsoDateInTimezoneClient(Date.now());

  // Date preset range
  const { fromIso, toIso } = useMemo(
    () => getDatePresetBounds(datePreset, customFrom, customTo),
    [datePreset, customFrom, customTo]
  );

  const scopedAttendanceRecords = useMemo(
    () => filterAttendanceRecordsByDateRange(attendanceRecords, fromIso, toIso),
    [attendanceRecords, fromIso, toIso]
  );

  // KPI metrics for attendance
  const currentlyInsideRecords = useMemo(
    () => attendanceRecords.filter((r) => r.status === 'checked_in'),
    [attendanceRecords]
  );
  const todayMemberRecords = useMemo(
    () => attendanceRecords.filter((r) => isTodayIso(r.checkInAtIso || r.createdAtIso)),
    [attendanceRecords]
  );
  const uniqueVisitorsTodayCount = useMemo(
    () => countUniqueMembers(todayMemberRecords),
    [todayMemberRecords]
  );
  const uniqueVisitorsScopedCount = useMemo(
    () => countUniqueMembers(scopedAttendanceRecords),
    [scopedAttendanceRecords]
  );
  const receptionQrTodayCount = todayMemberRecords.filter(
    (r) => r.checkInMethod === 'reception_qr' || r.checkInMethod === 'qr_scan'
  ).length;
  const onlineTodayCount = todayMemberRecords.filter((r) => r.checkInMethod === 'online').length;
  const activeExpectedToday = useMemo(
    () => expectedPlans.filter((p) => p.dateIso === todayDateStr && p.status !== 'cancelled'),
    [expectedPlans, todayDateStr]
  );

  const filteredMemberRecords = useMemo(() => {
    return scopedAttendanceRecords.filter((r) => {
      if (memberFilter === 'checked_in' && r.status !== 'checked_in') return false;
      if (memberFilter === 'checked_out' && r.status === 'checked_in') return false;
      if (
        memberFilter === 'reception_qr' &&
        r.checkInMethod !== 'reception_qr' &&
        r.checkInMethod !== 'qr_scan'
      ) {
        return false;
      }
      if (memberFilter === 'online' && r.checkInMethod !== 'online') return false;
      if (memberFilter === 'front_desk' && r.checkInMethod !== 'front_desk') return false;
      if (memberFilter === 'trainer_session' && r.checkInMethod !== 'trainer_session') return false;

      const memberMatch = members.find((m) => m.uid === r.uid);
      if (membershipStatusFilter !== 'all') {
        const memberStatus = memberMatch?.membershipStatus || 'inactive';
        if (memberStatus !== membershipStatusFilter) return false;
      }

      if (!combinedSearch) return true;
      return (
        r.memberName.toLowerCase().includes(combinedSearch) ||
        r.uid.toLowerCase().includes(combinedSearch) ||
        (r.notes || '').toLowerCase().includes(combinedSearch) ||
        (memberMatch?.phone || '').toLowerCase().includes(combinedSearch)
      );
    });
  }, [scopedAttendanceRecords, memberFilter, membershipStatusFilter, combinedSearch, members]);

  // Selected member preview in assisted check-in
  const selectedMemberRow = useMemo(
    () => members.find((m) => m.uid === selectedMemberUid),
    [members, selectedMemberUid]
  );
  const selectedMemberEligible = selectedMemberRow
    ? isMembershipAccessAllowed({
        status: selectedMemberRow.membershipStatus,
        expiryDateIso: selectedMemberRow.expiryDateIso,
        expiryAtMs: selectedMemberRow.expiryAtMs,
        timezone: selectedMemberRow.timezone,
      })
    : false;

  // Expected vs Actual comparisons for today
  const expectedComparisonRows = useMemo(() => {
    return activeExpectedToday.map((plan) => {
      const actualRec = todayMemberRecords.find((r) => r.uid === plan.uid);
      return {
        plan,
        actualRec,
      };
    });
  }, [activeExpectedToday, todayMemberRecords]);

  // Reports Summaries
  const dailySummaryRows = useMemo(
    () => summarizeDailyAttendance(scopedAttendanceRecords),
    [scopedAttendanceRecords]
  );
  const weeklySummaryRows = useMemo(
    () => summarizeWeeklyAttendance(scopedAttendanceRecords),
    [scopedAttendanceRecords]
  );
  const monthlySummaryRows = useMemo(
    () => summarizeMonthlyAttendance(scopedAttendanceRecords),
    [scopedAttendanceRecords]
  );
  const visitSummaries = useMemo(
    () =>
      computeMemberVisitSummaries({
        records: attendanceRecords,
        members,
        fromIso,
        toIso,
      }),
    [attendanceRecords, members, fromIso, toIso]
  );

  // Staff Shift current state
  const myTodayRecord = staffDutyRecords.find(
    (r) => r.staffId === currentStaffUid && isTodayIso(r.clockInIso)
  );
  const isPresent = Boolean(myTodayRecord && myTodayRecord.status === 'on_duty');
  const isCheckedOut = Boolean(myTodayRecord && myTodayRecord.status === 'completed');

  const handleAssistedCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberUid || assistedBusy) return;
    setAssistedBusy(true);
    try {
      const ok = await onLogSessionAttendance(
        selectedMemberUid,
        assistedMethod,
        assistedNote.trim() || `${formatAttendanceMethodLabel(assistedMethod)} check-in`
      );
      if (ok !== false) {
        setAssistedNote('');
        setSelectedMemberUid('');
      }
    } finally {
      setAssistedBusy(false);
    }
  };

  const handleManualDepart = async (rec: AttendanceRecord) => {
    if (!onRecordMemberDeparture || departingRecordId) return;
    setDepartingRecordId(rec.recordId);
    try {
      await onRecordMemberDeparture(rec.uid, rec.recordId);
    } finally {
      setDepartingRecordId(null);
      setPendingDepartRec(null);
    }
  };

  const handleSaveMemberCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMemberRecord || editMemberBusy) return;
    const reason = editMemberReason.trim();
    if (reason.length < 3) {
      setEditMemberError('Please enter a mandatory correction reason (at least 3 characters) for the audit log.');
      return;
    }
    setEditMemberError('');
    setEditMemberBusy(true);
    try {
      const res = await onCorrectAttendanceRecord({
        recordId: editingMemberRecord.recordId,
        checkInMethod: editMemberMethod,
        status: editMemberStatus,
        checkInAtIso: editMemberCheckIn ? new Date(editMemberCheckIn).toISOString() : undefined,
        departureAtIso: editMemberDeparture
          ? new Date(editMemberDeparture).toISOString()
          : undefined,
        notes: editMemberNotes.trim(),
        correctionReason: reason,
      });
      if (res && res.ok === false) {
        setEditMemberError('Could not save attendance correction. Please verify the timestamps and reason.');
        return;
      }
      setEditingMemberRecord(null);
    } finally {
      setEditMemberBusy(false);
    }
  };

  const handleSelfCheckIn = async () => {
    if (selfBusy || isPresent) return;
    setSelfQrError('');
    setSelfQrSuccess('');
    const useQr = isStaffQrScanEntry;
    const cleanCode = selfPresenceCode.replace(/\D+/g, '').slice(0, 6);
    if (useQr && selfQrPresenceRequired && cleanCode.length !== 6) {
      setSelfQrError('Enter the 6-digit verification code currently displayed on the reception screen.');
      return;
    }
    setSelfBusy(true);
    try {
      const res = await onStaffSelfCheckIn?.({
        notes: selfNotes.trim() || undefined,
        verifiedMethod: useQr ? 'staff_qr_scan' : 'manual_terminal',
        qrToken: useQr ? qrToken.trim() : undefined,
        presenceCode: useQr && selfQrPresenceRequired ? cleanCode : undefined,
      });
      if (res && !res.ok) {
        setSelfQrError(res.error || 'Could not record shift check-in.');
        return;
      }
      setSelfNotes('');
      setSelfPresenceCode('');
      setSelfQrSuccess(
        useQr
          ? 'Shift check-in recorded via Common Entrance QR.'
          : 'Shift check-in recorded.'
      );
    } finally {
      setSelfBusy(false);
    }
  };

  const handleSelfCheckOut = async () => {
    if (selfBusy || !isPresent) return;
    setSelfQrError('');
    setSelfQrSuccess('');
    const useQr = isStaffQrScanEntry;
    const cleanCode = selfPresenceCode.replace(/\D+/g, '').slice(0, 6);
    if (useQr && selfQrPresenceRequired && cleanCode.length !== 6) {
      setConfirmStaffClockOutOpen(false);
      setSelfQrError('Enter the 6-digit verification code currently displayed on the reception screen.');
      return;
    }
    setSelfBusy(true);
    try {
      const res = await onStaffSelfCheckOut?.({
        verifiedMethod: useQr ? 'staff_qr_scan' : 'manual_terminal',
        qrToken: useQr ? qrToken.trim() : undefined,
        presenceCode: useQr && selfQrPresenceRequired ? cleanCode : undefined,
      });
      if (res && !res.ok) {
        setSelfQrError(res.error || 'Could not record shift check-out.');
        return;
      }
      setSelfPresenceCode('');
      setSelfQrSuccess(
        useQr
          ? 'Shift check-out recorded via Common Entrance QR.'
          : 'Shift check-out recorded.'
      );
    } finally {
      setSelfBusy(false);
      setConfirmStaffClockOutOpen(false);
    }
  };

  const handleSaveStaffCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaffRecord || !onCorrectStaffAttendanceRecord) return;
    setEditStaffBusy(true);
    try {
      await onCorrectStaffAttendanceRecord(
        editingStaffRecord.recordId,
        editClockIn ? new Date(editClockIn).toISOString() : editingStaffRecord.clockInIso,
        editClockOut ? new Date(editClockOut).toISOString() : undefined,
        editStatus,
        editStaffNotes.trim() || undefined
      );
      setEditingStaffRecord(null);
    } finally {
      setEditStaffBusy(false);
    }
  };

  const exportCsv = (filename: string, headers: string[], rows: string[][]) => {
    const csvContent = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredStaffDuty = staffDutyRecords.filter((rec) =>
    staffDutyFilter === 'all' ? true : rec.status === staffDutyFilter
  );
  const canManageStaffAttendance =
    staffRole === 'owner' || staffRole === 'manager' || staffPermissions.manageStaff;

  const historyTargetMember = members.find((m) => m.uid === historyModalUid);
  const historyTargetRecords = historyModalUid
    ? attendanceRecords.filter((r) => r.uid === historyModalUid)
    : [];

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Bar */}
      {!hideInternalSubTabBar && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF4444]">
              GYM REVOLUTION · ATTENDANCE &amp; OCCUPANCY CONTROL
            </p>
            <h2 className="font-display text-xl font-bold uppercase text-white mt-0.5">
              {visibleSubTabs && visibleSubTabs.length <= 2
                ? 'Attendance Audit Logs & Staff Shift Log'
                : 'Member Check-Ins, Live Occupancy, Reports & Audit Logs'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#303030] bg-[#181818] p-1">
            {[
              { id: 'members' as const, label: 'Member Ledger', icon: ClipboardCheck },
              { id: 'occupancy' as const, label: `Occupancy (${currentlyInsideRecords.length})`, icon: Activity },
              { id: 'reception_qr' as const, label: 'Reception Desk QR', icon: QrCode },
              { id: 'reports' as const, label: 'Reports & Audit Log', icon: Calendar },
              { id: 'staff_shift' as const, label: 'Staff Shift Log', icon: ShieldCheck },
            ]
              .filter((tab) => !visibleSubTabs || visibleSubTabs.includes(tab.id))
              .map((tab) => {
                const Icon = tab.icon;
                const active = subTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSubTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                      active ? 'bg-[#DC2626] text-white' : 'text-[#9E9E9E] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Global Date Presets Bar for Ledger & Reports */}
      {(subTab === 'members' || subTab === 'reports') && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#A3A3A3] uppercase font-bold tracking-wider">Date Scope:</span>
            {[
              { id: 'all' as const, label: 'All Dates' },
              { id: 'today' as const, label: 'Today' },
              { id: 'yesterday' as const, label: 'Yesterday' },
              { id: 'this_week' as const, label: 'This Week' },
              { id: 'this_month' as const, label: 'This Month' },
              { id: 'custom' as const, label: 'Custom Range' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDatePreset(p.id)}
                className={`rounded-lg px-2.5 py-1 font-semibold uppercase transition-colors cursor-pointer ${
                  datePreset === p.id
                    ? 'border border-[#EF4444] bg-[#1C0A0C] text-white'
                    : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {datePreset === 'custom' && (
            <div className="flex items-center gap-2 font-mono">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="Start date filter"
                className="h-8 rounded border border-[#303030] bg-[#101010] px-2 text-white text-xs"
              />
              <span className="text-[#A3A3A3]">→</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="End date filter"
                className="h-8 rounded border border-[#303030] bg-[#101010] px-2 text-white text-xs"
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 1: MEMBER ATTENDANCE LEDGER & ASSISTED CHECK-IN */}
      {subTab === 'members' && (
        <div className="space-y-6">
          {/* Live Club Opening Hours & Holiday Closure Strip */}
          {(() => {
            const weekdayKeys: WeekdayKey[] = [
              'Sunday',
              'Monday',
              'Tuesday',
              'Wednesday',
              'Thursday',
              'Friday',
              'Saturday',
            ];
            const todayName = weekdayKeys[new Date().getDay()];
            const todayKey = todayName.toLowerCase() as keyof typeof policies.operatingHours;
            const isOpenDay =
              !policies.weeklyOperatingDays || policies.weeklyOperatingDays.includes(todayName);
            const todayHoursText = isOpenDay
              ? policies.operatingHours[todayKey] || 'Open'
              : 'Closed (Scheduled Off Day)';
            const todayIso = formatIsoDateInTimezoneClient(Date.now());
            const todayHoliday = policies.holidayClosures?.find((h) => h.dateIso === todayIso);

            return (
              <div className="rounded-xl border border-[#303030] bg-[#181818] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-[#D4D4D8]">
                  <Clock className="h-4 w-4 text-[#EF4444] shrink-0" />
                  <span className="font-semibold text-white">{businessProfile.gymName}</span>
                  <span className="text-[#A3A3A3]">
                    · {todayName} Hours:{' '}
                    <strong className={isOpenDay ? 'text-[#34D399]' : 'text-[#F87171]'}>
                      {todayHoursText}
                    </strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {todayHoliday && (
                    <span className="rounded border border-[#7F1D1D] bg-[#1C0A0C] px-2.5 py-0.5 text-[11px] font-semibold text-[#FCA5A5]">
                      Today&apos;s Holiday Closure: {todayHoliday.title}
                    </span>
                  )}
                  {!todayHoliday && policies.specialHours && policies.specialHours.length > 0 && (
                    <span className="rounded border border-[#303030] bg-[#181818] px-2.5 py-0.5 text-[11px] text-[#FACC15]">
                      {policies.specialHours[0].label} ({policies.specialHours[0].dateOrRange}):{' '}
                      {policies.specialHours[0].hours}
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Currently Inside Gym
              </p>
              <p className="font-display text-3xl font-bold text-[#34D399] tabular-nums">
                <AnimatedStatNumber value={currentlyInsideRecords.length} />
              </p>
              <p className="text-[11px] text-[#A3A3A3]">
                of {crowdConfig.safeCapacity || 80} safe floor capacity
              </p>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Unique Visitors Today
              </p>
              <p className="font-display text-3xl font-bold text-white tabular-nums">
                <AnimatedStatNumber value={uniqueVisitorsTodayCount} />
              </p>
              <p className="text-[11px] text-[#A3A3A3]">
                <AnimatedStatNumber value={todayMemberRecords.length} /> total check-in events
              </p>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Unique Visitors (Scoped)
              </p>
              <p className="font-display text-3xl font-bold text-white tabular-nums">
                <AnimatedStatNumber value={uniqueVisitorsScopedCount} />
              </p>
              <p className="text-[11px] text-[#A3A3A3]">{scopedAttendanceRecords.length} total records in scope</p>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Reception QR / Online Today
              </p>
              <p className="font-display text-3xl font-bold text-[#FBBF24] tabular-nums">
                <AnimatedStatNumber value={receptionQrTodayCount} />{' '}
                <span className="text-sm font-normal text-[#A3A3A3]">
                  / <AnimatedStatNumber value={onlineTodayCount} />
                </span>
              </p>
              <p className="text-[11px] text-[#A3A3A3]">Desk QR scans vs online self-check-ins</p>
            </div>
          </div>

          {/* Assisted Check-In Bar & Membership Validity Preview Card */}
          <form
            onSubmit={handleAssistedCheckInSubmit}
            className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold uppercase text-white">
                  Front-Desk &amp; Coach Assisted Check-In
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Select a member to instantly inspect membership validity, active status, and enforce the 12-hour duplicate check-in lock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('reception_qr')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 text-[#EF4444]" />
                <span>View Desk QR Poster</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
              <div className="md:col-span-5">
                <select
                  required
                  value={selectedMemberUid}
                  onChange={(e) => setSelectedMemberUid(e.target.value)}
                  aria-label="Select member to check in"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                >
                  <option value="">Select member...</option>
                  {members.map((m) => {
                    const alreadyIn = currentlyInsideRecords.some((r) => r.uid === m.uid);
                    const eligible = isMembershipAccessAllowed({
                      status: m.membershipStatus,
                      expiryDateIso: m.expiryDateIso,
                      expiryAtMs: m.expiryAtMs,
                      timezone: m.timezone,
                    });
                    return (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} ({m.phone || m.email || m.uid.slice(0, 6)}) —{' '}
                        {alreadyIn ? 'Already Inside' : eligible ? m.membershipStatus : `Blocked: ${m.membershipStatus}`}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={assistedMethod}
                  onChange={(e) => setAssistedMethod(e.target.value as AttendanceCheckInMethod)}
                  aria-label="Check-in method"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                >
                  <option value="front_desk">Front Desk Check-In</option>
                  <option value="trainer_session">Trainer Coaching Session</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <input
                  type="text"
                  value={assistedNote}
                  onChange={(e) => setAssistedNote(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white placeholder:text-[#737373]"
                />
              </div>

              <div className="md:col-span-2">
                <MotionButton
                  type="submit"
                  disabled={assistedBusy || !selectedMemberUid || !selectedMemberEligible}
                  className="w-full h-10 rounded-lg bg-[#DC2626] font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {assistedBusy ? 'Saving...' : 'Check In'}
                </MotionButton>
              </div>
            </div>

            {selectedMemberRow && (
              <div className="rounded-lg border border-[#303030] bg-[#101010] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-white">
                    {selectedMemberRow.displayName}{' '}
                    <span className="text-[#A3A3A3] font-normal font-mono">({selectedMemberRow.phone || 'No phone'})</span>
                  </p>
                  <p className="text-[#A3A3A3]">
                    Plan: <strong className="text-white">{selectedMemberRow.planName || 'Standard Membership'}</strong> &middot; Expiry:{' '}
                    <span className="font-mono text-white">{selectedMemberRow.expiryDateIso || 'Not set'}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[10px] font-bold uppercase border ${getMembershipStatusBadgeClass(
                      selectedMemberRow.membershipStatus
                    )}`}
                  >
                    {selectedMemberRow.membershipStatus.replace('_', ' ')}
                  </span>
                  <span
                    className={`rounded px-2.5 py-1 text-[10px] font-bold uppercase ${
                      selectedMemberEligible
                        ? 'bg-[#064E3B] text-[#34D399] border border-[#065F46]'
                        : 'bg-[#451A03] text-[#FBBF24] border border-[#78350F]'
                    }`}
                  >
                    {selectedMemberEligible ? 'Access Allowed' : 'Access Restricted'}
                  </span>
                </div>
              </div>
            )}
          </form>

          {/* Full Member Attendance Ledger */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Member Attendance Ledger ({filteredMemberRecords.length})
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Filter non-departed check-ins, inspect visit durations, record manual departures, or correct entries.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
                  <input
                    type="search"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search member or note..."
                    className="h-9 w-48 rounded-lg border border-[#303030] bg-[#101010] pl-8 pr-3 text-xs text-white placeholder:text-[#737373]"
                  />
                </div>

                <select
                  value={membershipStatusFilter}
                  onChange={(e) => setMembershipStatusFilter(e.target.value)}
                  aria-label="Filter by membership status"
                  className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                >
                  <option value="all">All Membership Statuses</option>
                  <option value="active">Active</option>
                  <option value="expiring_soon">Expiring Soon</option>
                  <option value="expired">Expired</option>
                  <option value="suspended">Suspended</option>
                  <option value="pending_verification">Pending Verification</option>
                </select>

                <select
                  value={memberFilter}
                  onChange={(e) => setMemberFilter(e.target.value as typeof memberFilter)}
                  aria-label="Filter attendance check-in records"
                  className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                >
                  <option value="all">All Check-Ins ({scopedAttendanceRecords.length})</option>
                  <option value="checked_in">
                    Inside Gym — Not Departed ({currentlyInsideRecords.length})
                  </option>
                  <option value="checked_out">Departed Sessions</option>
                  <option value="reception_qr">Reception Desk QR</option>
                  <option value="online">Online Check-In</option>
                  <option value="front_desk">Front Desk</option>
                  <option value="trainer_session">Trainer Session</option>
                </select>
              </div>
            </div>

            {filteredMemberRecords.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#A3A3A3]">
                No attendance records match the current filter and date scope.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#303030] bg-[#101010]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Membership Status</th>
                      <th className="py-3 px-4">Floor Status</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Check-In</th>
                      <th className="py-3 px-4">Departure</th>
                      <th className="py-3 px-4">Duration</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303030]/70">
                    {filteredMemberRecords.slice(0, 75).map((rec) => {
                      const checkInIso = rec.checkInAtIso || rec.createdAtIso;
                      const isInside = rec.status === 'checked_in';
                      const checkInMs = checkInIso ? Date.parse(checkInIso) : 0;
                      const longStayInside =
                        isInside && checkInMs > 0 && Date.now() - checkInMs > 3 * 3600 * 1000;
                      const dateLabel = checkInIso ? checkInIso.slice(0, 10) : '—';
                      const inTimeLabel = checkInIso
                        ? new Date(checkInIso).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—';
                      const outTimeLabel = rec.departureAtIso
                        ? new Date(rec.departureAtIso).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : isInside
                        ? 'Still Inside'
                        : 'Not Recorded';
                      const durationLabel = isInside
                        ? formatVisitDurationMinutes(undefined, checkInIso)
                        : formatVisitDurationMinutes(rec.durationMinutes);

                      const memberMatch = members.find((m) => m.uid === rec.uid);
                      const memStatus = memberMatch?.membershipStatus || 'active';

                      return (
                        <tr
                          key={rec.recordId}
                          className={`hover:bg-[#181818] ${
                            longStayInside ? 'bg-[#1D1508]/40' : ''
                          }`}
                        >
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setHistoryModalUid(rec.uid)}
                              className="font-semibold text-white hover:text-[#EF4444] text-left cursor-pointer"
                            >
                              {rec.memberName}
                            </button>
                            {rec.notes && (
                              <p className="text-[11px] text-[#A3A3A3] truncate max-w-[180px]">
                                {rec.notes}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase border ${getMembershipStatusBadgeClass(
                                memStatus
                              )}`}
                            >
                              {memStatus.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                longStayInside
                                  ? 'border border-[#78350F] bg-[#451A03]/60 text-[#FCD34D]'
                                  : isInside
                                  ? 'border border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                  : 'border border-[#303030] bg-[#171717] text-[#A3A3A3]'
                              }`}
                            >
                              {longStayInside
                                ? 'Inside (3h+)'
                                : isInside
                                ? 'Inside Gym'
                                : 'Departed'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[#D4D4D4] whitespace-nowrap">
                            {formatAttendanceMethodLabel(rec.checkInMethod)}
                          </td>
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            <span className="text-white">{inTimeLabel}</span>
                            <span className="block text-[10px] text-[#A3A3A3]">{dateLabel}</span>
                          </td>
                          <td className="py-3 px-4 font-mono text-[#D4D4D4] whitespace-nowrap">
                            {outTimeLabel}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#A3A3A3] whitespace-nowrap">
                            {durationLabel}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => setHistoryModalUid(rec.uid)}
                                title="View Member Attendance History"
                                className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2 py-1 text-[10px] font-semibold text-[#D4D4D4] hover:text-white hover:border-[#EF4444] cursor-pointer"
                              >
                                <History className="h-3 w-3 text-[#EF4444]" />
                                <span>History</span>
                              </button>
                              {isInside && onRecordMemberDeparture && (
                                <button
                                  type="button"
                                  disabled={departingRecordId === rec.recordId}
                                  onClick={() => setPendingDepartRec(rec)}
                                  className="inline-flex items-center gap-1 rounded border border-[#5C1A20] bg-[#1C0A0C] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#FCA5A5] hover:bg-[#351014] cursor-pointer disabled:opacity-50"
                                >
                                  <LogOut className="h-3 w-3" />
                                  <span>
                                    {departingRecordId === rec.recordId ? '...' : 'Depart'}
                                  </span>
                                </button>
                              )}
                              {(staffRole === 'owner' || staffPermissions.manualAttendanceCorrection) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMemberRecord(rec);
                                    setEditMemberMethod(rec.checkInMethod);
                                    setEditMemberStatus(rec.status || 'checked_out');
                                    setEditMemberCheckIn(
                                      toLocalDatetimeInput(rec.checkInAtIso || rec.createdAtIso)
                                    );
                                    setEditMemberDeparture(toLocalDatetimeInput(rec.departureAtIso));
                                    setEditMemberNotes(rec.notes || '');
                                    setEditMemberReason(rec.correctionReason || '');
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#171717] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#D4D4D4] hover:text-white hover:border-[#DC2626] cursor-pointer"
                                >
                                  <Edit3 className="h-3 w-3 text-[#EF4444]" />
                                  <span>Correct</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Expected vs Actual Visit Comparison */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-[#F59E0B]" />
                  <span>
                    Expected vs Actual Visits Today ({expectedComparisonRows.length})
                  </span>
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Member-submitted expected arrival/departure windows compared against actual check-in and departure timestamps.
                </p>
              </div>
              <span className="rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#FBBF24]">
                Forecast vs Reality
              </span>
            </div>

            {expectedComparisonRows.length === 0 ? (
              <p className="text-xs text-[#A3A3A3] py-3">
                No expected visit schedules submitted by members for today yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#303030] bg-[#101010]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                      <th className="py-2.5 px-4">Member</th>
                      <th className="py-2.5 px-4">Expected Window</th>
                      <th className="py-2.5 px-4">Plan Status</th>
                      <th className="py-2.5 px-4">Actual Check-In</th>
                      <th className="py-2.5 px-4">Actual Departure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303030]/70">
                    {expectedComparisonRows.map(({ plan, actualRec }) => (
                      <tr key={plan.planId} className="hover:bg-[#181818]">
                        <td className="py-2.5 px-4 font-semibold text-white">{plan.memberName}</td>
                        <td className="py-2.5 px-4 font-mono text-[#D4D4D4]">
                          {plan.expectedArrivalTime} → {plan.expectedDepartureTime || 'Not set'}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              plan.status === 'arrived' || actualRec
                                ? 'border border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                : 'border border-[#593D10] bg-[#211808] text-[#FCD34D]'
                            }`}
                          >
                            {plan.status === 'arrived' || actualRec ? 'Arrived' : 'Expected (Not Checked In)'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#A3A3A3]">
                          {actualRec?.checkInAtIso || actualRec?.createdAtIso
                            ? new Date(actualRec.checkInAtIso || actualRec.createdAtIso).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Not Checked In'}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#A3A3A3]">
                          {actualRec?.departureAtIso
                            ? new Date(actualRec.departureAtIso).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : actualRec?.status === 'checked_in'
                            ? 'Still Inside'
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LIVE OCCUPANCY & DEMAND */}
      {subTab === 'occupancy' && (
        <StaffCrowdModule
          attendanceRecords={attendanceRecords}
          classBookings={classBookings}
          scheduleSessions={scheduleSessions}
          expectedPlans={expectedPlans}
          crowdConfig={crowdConfig}
          canManageCrowd={staffPermissions.manageCrowdSettings}
          onOpenSettings={
            staffPermissions.manageCrowdSettings ? () => onNavigateSection('settings') : undefined
          }
          onRecordMemberDeparture={onRecordMemberDeparture}
          onOpenAttendanceLedger={() => setSubTab('members')}
        />
      )}

      {/* TAB 3: COMMON ENTRANCE QR (MEMBERS & STAFF) */}
      {subTab === 'reception_qr' && (
        <PermanentReceptionQrCard
          isOwner={staffRole === 'owner'}
          actorName={currentStaffName}
          canViewPresenceCode={Boolean(
            staffRole === 'owner' ||
              staffRole === 'receptionist' ||
              staffPermissions.viewAttendance
          )}
          onPreviewAttendance={onOpenReceptionQrDestination}
        />
      )}

      {/* TAB 4: ATTENDANCE REPORTS & AUDIT LOG */}
      {subTab === 'reports' && (
        <div className="space-y-6">
          {/* Summary Rollups */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Daily Summary Table */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#EF4444]" />
                  <span>Daily Attendance Summary</span>
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'daily-attendance-report.csv',
                      ['Date', 'Total Check-Ins', 'Unique Members', 'Desk QR', 'Online', 'Front Desk', 'Trainer'],
                      dailySummaryRows.map((r) => [
                        r.dateIso,
                        String(r.totalCheckIns),
                        String(r.uniqueMembers),
                        String(r.qrCount),
                        String(r.onlineCount),
                        String(r.deskCount),
                        String(r.trainerCount),
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold text-white hover:border-[#EF4444] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>CSV</span>
                </button>
              </div>

              {dailySummaryRows.length === 0 ? (
                <p className="text-xs text-[#A3A3A3] py-4">No daily attendance rollups in range.</p>
              ) : (
                <div className="max-h-64 overflow-x-auto overflow-y-auto rounded-lg border border-[#303030] bg-[#101010]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Check-Ins</th>
                        <th className="py-2 px-3">Unique</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303030]/70">
                      {dailySummaryRows.slice(0, 15).map((row) => (
                        <tr key={row.dateIso} className="hover:bg-[#181818]">
                          <td className="py-2 px-3 font-mono text-white">{row.dateIso}</td>
                          <td className="py-2 px-3 font-mono text-[#34D399] font-bold">{row.totalCheckIns}</td>
                          <td className="py-2 px-3 font-mono text-[#D4D4D4]">{row.uniqueMembers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Weekly Summary Table */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#F59E0B]" />
                  <span>Weekly Summary</span>
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'weekly-attendance-report.csv',
                      ['Week Start', 'Week End', 'Total Check-Ins', 'Unique Members', 'Active Days'],
                      weeklySummaryRows.map((r) => [
                        r.weekStartIso,
                        r.weekEndIso,
                        String(r.totalCheckIns),
                        String(r.uniqueMembers),
                        String(r.activeDays),
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold text-white hover:border-[#F59E0B] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>CSV</span>
                </button>
              </div>

              {weeklySummaryRows.length === 0 ? (
                <p className="text-xs text-[#A3A3A3] py-4">No weekly rollups in range.</p>
              ) : (
                <div className="max-h-64 overflow-x-auto overflow-y-auto rounded-lg border border-[#303030] bg-[#101010]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        <th className="py-2 px-3">Week Start</th>
                        <th className="py-2 px-3">Check-Ins</th>
                        <th className="py-2 px-3">Unique</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303030]/70">
                      {weeklySummaryRows.slice(0, 15).map((row) => (
                        <tr key={row.weekStartIso} className="hover:bg-[#181818]">
                          <td className="py-2 px-3 font-mono text-white">{row.weekStartIso}</td>
                          <td className="py-2 px-3 font-mono text-[#34D399] font-bold">{row.totalCheckIns}</td>
                          <td className="py-2 px-3 font-mono text-[#D4D4D4]">{row.uniqueMembers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Monthly Summary Table */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#10B981]" />
                  <span>Monthly Summary</span>
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'monthly-attendance-report.csv',
                      ['Month', 'Total Check-Ins', 'Unique Members', 'Active Days'],
                      monthlySummaryRows.map((r) => [
                        r.monthKey,
                        String(r.totalCheckIns),
                        String(r.uniqueMembers),
                        String(r.activeDays),
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold text-white hover:border-[#10B981] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>CSV</span>
                </button>
              </div>

              {monthlySummaryRows.length === 0 ? (
                <p className="text-xs text-[#A3A3A3] py-4">No monthly rollups in range.</p>
              ) : (
                <div className="max-h-64 overflow-x-auto overflow-y-auto rounded-lg border border-[#303030] bg-[#101010]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        <th className="py-2 px-3">Month</th>
                        <th className="py-2 px-3">Check-Ins</th>
                        <th className="py-2 px-3">Unique</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303030]/70">
                      {monthlySummaryRows.slice(0, 15).map((row) => (
                        <tr key={row.monthKey} className="hover:bg-[#181818]">
                          <td className="py-2 px-3 font-mono text-white">{row.monthKey}</td>
                          <td className="py-2 px-3 font-mono text-[#34D399] font-bold">{row.totalCheckIns}</td>
                          <td className="py-2 px-3 font-mono text-[#D4D4D4]">{row.uniqueMembers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Frequent Visitors & Low Attendance Members */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Frequent Visitors */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                <Users className="h-4 w-4 text-[#34D399]" />
                <span>Frequent Visitors (Top Ranked)</span>
              </h3>

              {visitSummaries.frequentVisitors.length === 0 ? (
                <p className="text-xs text-[#A3A3A3] py-4">No visitor rankings available for this date scope.</p>
              ) : (
                <div className="max-h-72 overflow-x-auto overflow-y-auto rounded-lg border border-[#303030] bg-[#101010]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        <th className="py-2.5 px-3">Member</th>
                        <th className="py-2.5 px-3">Visits</th>
                        <th className="py-2.5 px-3">Days</th>
                        <th className="py-2.5 px-3 text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303030]/70">
                      {visitSummaries.frequentVisitors.slice(0, 20).map((row) => (
                        <tr key={row.uid} className="hover:bg-[#181818]">
                          <td className="py-2.5 px-3 font-semibold text-white">
                            {row.memberName}
                            <span className="block text-[10px] text-[#A3A3A3] font-normal">{row.planName}</span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#34D399] font-bold">{row.visitCount}</td>
                          <td className="py-2.5 px-3 font-mono text-[#D4D4D4]">{row.distinctDays}</td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => setHistoryModalUid(row.uid)}
                                className="rounded border border-[#303030] bg-[#181818] px-2 py-1 text-[10px] text-white hover:border-[#EF4444] cursor-pointer"
                              >
                                History
                              </button>
                              {onOpenMemberProfile && (
                                <button
                                  type="button"
                                  onClick={() => onOpenMemberProfile(row.uid)}
                                  className="rounded bg-[#DC2626] px-2 py-1 text-[10px] text-white hover:bg-[#EF4444] cursor-pointer"
                                >
                                  Profile
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Low Attendance Active Members */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#FBBF24]" />
                <span>Low Attendance Active Members (&le; 1 visit)</span>
              </h3>

              {visitSummaries.lowAttendanceMembers.length === 0 ? (
                <p className="text-xs text-[#A3A3A3] py-4">No low-attendance members found in active status.</p>
              ) : (
                <div className="max-h-72 overflow-x-auto overflow-y-auto rounded-lg border border-[#303030] bg-[#101010]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        <th className="py-2.5 px-3">Member</th>
                        <th className="py-2.5 px-3">Visits</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303030]/70">
                      {visitSummaries.lowAttendanceMembers.slice(0, 20).map((row) => (
                        <tr key={row.uid} className="hover:bg-[#181818]">
                          <td className="py-2.5 px-3 font-semibold text-white">
                            {row.memberName}
                            <span className="block text-[10px] text-[#A3A3A3] font-normal">
                              Expires: {row.expiryDateIso || '—'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#FBBF24] font-bold">{row.visitCount}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex rounded px-1.5 py-0.5 text-[9px] font-bold uppercase border ${getMembershipStatusBadgeClass(
                                row.membershipStatus
                              )}`}
                            >
                              {row.membershipStatus.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => setHistoryModalUid(row.uid)}
                                className="rounded border border-[#303030] bg-[#181818] px-2 py-1 text-[10px] text-white hover:border-[#EF4444] cursor-pointer"
                              >
                                History
                              </button>
                              {onOpenMemberProfile && (
                                <button
                                  type="button"
                                  onClick={() => onOpenMemberProfile(row.uid)}
                                  className="rounded bg-[#DC2626] px-2 py-1 text-[10px] text-white hover:bg-[#EF4444] cursor-pointer"
                                >
                                  Profile
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Immutable Attendance Correction Audit Log Viewer */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#EF4444]" />
                  <span>Attendance Correction Audit Log ({attendanceAuditLogs.length})</span>
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Append-only immutable audit trail recording every attendance record correction, previous state, new state, staff actor, and mandatory reason.
                </p>
              </div>
            </div>

            {attendanceAuditLogs.length === 0 ? (
              <p className="text-xs text-[#A3A3A3] py-6 text-center">
                No attendance corrections logged yet.
              </p>
            ) : (
              <div className="max-h-80 overflow-x-auto overflow-y-auto rounded-lg border border-[#303030] bg-[#101010]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Staff Actor</th>
                      <th className="py-3 px-4">Changes</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303030]/70">
                    {attendanceAuditLogs.map((log) => (
                      <tr key={log.auditId} className="hover:bg-[#181818]">
                        <td className="py-3 px-4 font-semibold text-white">
                          {log.memberName}
                          <span className="block text-[10px] font-mono text-[#A3A3A3]">{log.uid}</span>
                        </td>
                        <td className="py-3 px-4 text-[#D4D4D4]">
                          {log.performedByName}
                          <span className="block text-[10px] uppercase text-[#EF4444]">({log.performedByRole})</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#A3A3A3]">
                          Status: <span className="text-white">{log.previousStatus || '—'}</span> →{' '}
                          <span className="text-[#34D399]">{log.nextStatus}</span>
                          <span className="block text-[10px] text-[#A3A3A3]">
                            Method: {log.previousMethod || '—'} → {log.nextMethod}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-white italic max-w-[220px]">
                          &ldquo;{log.reason}&rdquo;
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#A3A3A3]">
                          {log.createdAtIso ? log.createdAtIso.replace('T', ' ').slice(0, 19) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: STAFF DUTY SHIFT CHECK IN / OUT & LEDGER (PRESERVED) */}
      {subTab === 'staff_shift' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
                  STAFF DUTY ATTENDANCE DESK
                </span>
                <h2 className="font-display text-xl font-bold uppercase text-white mt-1">
                  My Attendance &amp; Shift Control
                </h2>
                <p className="text-xs text-[#A3A3A3] mt-0.5">
                  Welcome back, <span className="text-white font-semibold">{currentStaffName}</span> ({staffRole.toUpperCase()}). Record your daily shift presence.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <AnimatedStatusBadge
                  statusKey={isPresent ? 'present' : isCheckedOut ? 'checked_out' : 'idle'}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase ${
                    isPresent
                      ? 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399]'
                      : isCheckedOut
                      ? 'border-[#303030] bg-[#222222] text-[#A3A3A3]'
                      : 'border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isPresent ? 'bg-[#10B981]' : isCheckedOut ? 'bg-[#737373]' : 'bg-[#F59E0B]'
                    }`}
                  />
                  <span>
                    {isPresent ? 'Present (On Duty)' : isCheckedOut ? 'Checked Out' : 'Not Checked In'}
                  </span>
                </AnimatedStatusBadge>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Today&apos;s Date
                </span>
                <p className="font-mono text-sm font-semibold text-white">{todayDateStr}</p>
              </div>

              <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Check-In Time
                </span>
                <p className="font-mono text-sm font-semibold text-white">
                  {myTodayRecord?.clockInIso
                    ? new Date(myTodayRecord.clockInIso).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—'}
                </p>
              </div>

              <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Check-Out Time
                </span>
                <p className="font-mono text-sm font-semibold text-white">
                  {myTodayRecord?.clockOutIso
                    ? new Date(myTodayRecord.clockOutIso).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : isPresent
                    ? 'Active Shift'
                    : '—'}
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {!isCheckedOut && (
                isStaffQrScanEntry ? (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                        <QrCode className="h-4 w-4" />
                        <span>Entrance QR Shortcut</span>
                      </span>
                      <span className="text-[11px] text-emerald-200/80">
                        {isPresent ? 'Tap Check Out below' : 'Tap Check In below'}
                      </span>
                    </div>

                    {selfQrPresenceRequired && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="staff-qr-presence-code"
                          className="block text-[10px] font-bold uppercase tracking-wider text-[#D4D4D4]"
                        >
                          6-Digit Reception Verification Code (Optional Security)
                        </label>
                        <input
                          id="staff-qr-presence-code"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={selfPresenceCode}
                          onChange={(e) => {
                            setSelfPresenceCode(e.target.value.replace(/\D+/g, '').slice(0, 6));
                            if (selfQrError) setSelfQrError('');
                          }}
                          placeholder="Enter 6-digit code from reception screen"
                          className="w-full sm:max-w-xs h-11 rounded-lg border border-zinc-700 bg-[#09090B] px-3.5 text-center font-mono text-lg font-bold tracking-[0.35em] text-white placeholder:text-xs placeholder:tracking-normal placeholder:font-sans placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#A3A3A3] flex items-center gap-1.5">
                    <QrCode className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
                    <span>QR scanning is optional — you can check in/out directly below, or scan the entrance QR anytime for a quick shortcut.</span>
                  </p>
                )
              )}

              {!isPresent && !isCheckedOut && (
                <input
                  type="text"
                  value={selfNotes}
                  onChange={(e) => setSelfNotes(e.target.value)}
                  placeholder="Optional check-in note (e.g. Morning opening shift)..."
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white placeholder:text-[#737373]"
                />
              )}

              <MotionAlertBanner
                visible={Boolean(selfQrError)}
                bannerKey="self-qr-error"
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
              >
                {selfQrError}
              </MotionAlertBanner>

              <MotionAlertBanner
                visible={Boolean(selfQrSuccess)}
                bannerKey="self-qr-success"
                className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300 flex items-center gap-2"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{selfQrSuccess}</span>
              </MotionAlertBanner>

              <div className="flex flex-wrap items-center gap-3">
                {!isPresent && !isCheckedOut && (
                  <MotionButton
                    type="button"
                    disabled={selfBusy}
                    onClick={() => void handleSelfCheckIn()}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-5 py-2.5 text-xs font-bold uppercase text-black hover:bg-[#34D399] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>{selfBusy ? 'Checking In...' : 'Check In Now'}</span>
                  </MotionButton>
                )}

                {isPresent && (
                  <MotionButton
                    type="button"
                    disabled={selfBusy}
                    onClick={() => setConfirmStaffClockOutOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-5 py-2.5 text-xs font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{selfBusy ? 'Checking Out...' : 'Check Out Now'}</span>
                  </MotionButton>
                )}

                {isCheckedOut && (
                  <p className="text-xs text-[#10B981] font-semibold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>You have successfully completed your shift attendance for today.</span>
                  </p>
                )}
              </div>
            </div>

            <ConfirmActionModal
              open={confirmStaffClockOutOpen}
              title="Confirm Shift Check-Out"
              description={`Clock out your shift now, ${currentStaffName}? This will finalize your shift attendance for today.`}
              confirmLabel="Confirm Check-Out"
              variant="warning"
              busy={selfBusy}
              onCancel={() => setConfirmStaffClockOutOpen(false)}
              onConfirm={() => void handleSelfCheckOut()}
            />
          </div>

          {onSubmitScheduleRequest && (() => {
            const myStaffDoc = staffRoles.find((s) => s.uid === currentStaffUid);
            const mySched = normalizeWeeklySchedule(myStaffDoc?.weeklySchedule);
            const myRequests = scheduleRequests.filter((r) => r.staffUid === currentStaffUid);
            return (
              <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
                      MY WORKING SCHEDULE
                    </span>
                    <h3 className="font-display text-lg font-bold uppercase text-white mt-0.5">
                      {formatWeekdayShortList(mySched.workingDays)} · {mySched.startTime} – {mySched.endTime}
                    </h3>
                    {mySched.notes && (
                      <p className="text-xs text-[#A3A3A3] mt-0.5">{mySched.notes}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSchedReqOpen((v) => !v)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#171717] px-3 text-xs font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                  >
                    <CalendarClock className="h-4 w-4 text-[#EF4444]" />
                    <span>{schedReqOpen ? 'Close Request Form' : 'Request Schedule Change'}</span>
                  </button>
                </div>

                {schedReqOpen && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!schedReqReason.trim()) return;
                      setSchedReqBusy(true);
                      try {
                        await onSubmitScheduleRequest({
                          requestedDays: schedReqDays.length > 0 ? schedReqDays : ['Monday'],
                          requestedStartTime: schedReqStart,
                          requestedEndTime: schedReqEnd,
                          reason: schedReqReason.trim(),
                        });
                        setSchedReqReason('');
                        setSchedReqOpen(false);
                      } finally {
                        setSchedReqBusy(false);
                      }
                    }}
                    className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_WEEKDAYS.map((day) => {
                        const active = schedReqDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() =>
                              setSchedReqDays((prev) =>
                                prev.includes(day)
                                  ? prev.filter((d) => d !== day)
                                  : ALL_WEEKDAYS.filter((w) => prev.includes(w) || w === day)
                              )
                            }
                            className={`h-7 rounded px-2.5 text-[10px] font-bold uppercase cursor-pointer ${
                              active
                                ? 'bg-[#DC2626] text-white'
                                : 'border border-[#303030] bg-[#181818] text-[#A3A3A3]'
                            }`}
                          >
                            {day.slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="time"
                        value={schedReqStart}
                        onChange={(e) => setSchedReqStart(e.target.value)}
                        aria-label="Requested start time"
                        className="h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                      />
                      <input
                        type="time"
                        value={schedReqEnd}
                        onChange={(e) => setSchedReqEnd(e.target.value)}
                        aria-label="Requested end time"
                        className="h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                      />
                      <input
                        type="text"
                        required
                        value={schedReqReason}
                        onChange={(e) => setSchedReqReason(e.target.value)}
                        placeholder="Reason for schedule change..."
                        className="h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={schedReqBusy}
                        className="h-8 rounded-lg bg-[#DC2626] px-4 text-[11px] font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                      >
                        {schedReqBusy ? 'Submitting...' : 'Submit Request'}
                      </button>
                    </div>
                  </form>
                )}

                {myRequests.length > 0 && (
                  <div className="space-y-1.5 text-xs">
                    {myRequests.slice(0, 3).map((req) => (
                      <div
                        key={req.requestId}
                        className="rounded border border-[#303030] bg-[#101010] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="text-[#D4D4D4]">
                          {formatWeekdayShortList(req.requestedDays)} ({req.requestedStartTime} – {req.requestedEndTime}) — {req.reason}
                        </span>
                        <span className="rounded border border-[#303030] bg-[#181818] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          {req.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#EF4444]" />
                  <span>Staff Attendance History Ledger ({filteredStaffDuty.length})</span>
                </h3>
                <p className="text-xs text-[#A3A3A3] mt-0.5">
                  Complete staff shift presence logs. Owners and managers can review and correct records when necessary.
                </p>
              </div>

              <select
                value={staffDutyFilter}
                onChange={(e) => setStaffDutyFilter(e.target.value as typeof staffDutyFilter)}
                aria-label="Filter staff attendance status"
                className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
              >
                <option value="all">All Records ({staffDutyRecords.length})</option>
                <option value="on_duty">Present (On Duty)</option>
                <option value="completed">Checked Out</option>
              </select>
            </div>

            {filteredStaffDuty.length === 0 ? (
              <p className="text-xs text-[#A3A3A3] py-6 text-center">
                No staff attendance records logged yet. Staff can check in using the interface above.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#303030] bg-[#101010]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                      <th className="py-3 px-4">Staff Name</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Check-In Time</th>
                      <th className="py-3 px-4">Check-Out Time</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Status</th>
                      {canManageStaffAttendance && <th className="py-3 px-4 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303030]/70">
                    {filteredStaffDuty.slice(0, 50).map((rec) => {
                      const dateLabel = rec.clockInIso ? rec.clockInIso.slice(0, 10) : '—';
                      const clockInTime = rec.clockInIso
                        ? new Date(rec.clockInIso).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—';
                      const clockOutTime = rec.clockOutIso
                        ? new Date(rec.clockOutIso).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : rec.status === 'on_duty'
                        ? 'Active (Present)'
                        : '—';

                      return (
                        <tr key={rec.recordId} className="hover:bg-[#181818]">
                          <td className="py-3 px-4 font-semibold text-white">{rec.staffName}</td>
                          <td className="py-3 px-4 uppercase text-[11px] text-[#A3A3A3]">{rec.role}</td>
                          <td className="py-3 px-4 font-mono text-white">{dateLabel}</td>
                          <td className="py-3 px-4 font-mono text-[#34D399]">{clockInTime}</td>
                          <td className="py-3 px-4 font-mono text-[#D4D4D4]">{clockOutTime}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                rec.verifiedMethod === 'staff_qr_scan'
                                  ? 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                  : 'border border-zinc-700 bg-zinc-800/70 text-zinc-300'
                              }`}
                            >
                              {rec.verifiedMethod === 'staff_qr_scan' ? 'QR Scan' : 'Manual'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                rec.status === 'on_duty'
                                  ? 'border border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                  : 'border border-[#303030] bg-[#171717] text-[#A3A3A3]'
                              }`}
                            >
                              {rec.status === 'on_duty' ? 'Present' : 'Checked Out'}
                            </span>
                          </td>
                          {canManageStaffAttendance && (
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStaffRecord(rec);
                                  setEditClockIn(toLocalDatetimeInput(rec.clockInIso));
                                  setEditClockOut(toLocalDatetimeInput(rec.clockOutIso));
                                  setEditStatus(rec.status === 'on_duty' ? 'on_duty' : 'completed');
                                  setEditStaffNotes(rec.notes || '');
                                }}
                                className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#171717] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#D4D4D4] hover:text-white hover:border-[#DC2626] cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3 text-[#EF4444]" />
                                <span>Correct</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MEMBER ATTENDANCE HISTORY DRAWER / MODAL */}
      <MotionModalShell
        open={Boolean(historyModalUid)}
        onClose={() => setHistoryModalUid(null)}
        maxWidthClass="max-w-2xl"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <div>
                <h3 className="font-display text-base font-bold uppercase text-white">
                  Member Attendance History &amp; Profile
                </h3>
                <p className="text-[#A3A3A3]">
                  {historyTargetMember?.displayName || 'Gym Member'} &middot; Total Visits recorded:{' '}
                  <span className="text-[#34D399] font-bold">{historyTargetRecords.length}</span>
                </p>
              </div>
              <MotionButton
                type="button"
                onClick={() => setHistoryModalUid(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>

            <div className="space-y-3">
              {historyTargetRecords.length === 0 ? (
                <p className="text-xs text-[#A3A3A3] py-8 text-center">
                  No attendance visits recorded for this member yet.
                </p>
              ) : (
                <div className="max-h-80 overflow-x-auto overflow-y-auto rounded-lg border border-[#303030] bg-[#101010]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Check-In</th>
                        <th className="py-2.5 px-3">Departure</th>
                        <th className="py-2.5 px-3">Method</th>
                        <th className="py-2.5 px-3">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303030]/70">
                      {historyTargetRecords.map((r) => {
                        const inIso = r.checkInAtIso || r.createdAtIso;
                        return (
                          <tr key={r.recordId} className="hover:bg-[#181818]">
                            <td className="py-2.5 px-3 font-mono text-white">
                              {inIso ? inIso.slice(0, 10) : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#34D399]">
                              {inIso
                                ? new Date(inIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#D4D4D4]">
                              {r.departureAtIso
                                ? new Date(r.departureAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                : r.status === 'checked_in'
                                ? 'Still Inside'
                                : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-[#A3A3A3]">
                              {formatAttendanceMethodLabel(r.checkInMethod)}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#A3A3A3]">
                              {r.status === 'checked_in'
                                ? formatVisitDurationMinutes(undefined, inIso)
                                : formatVisitDurationMinutes(r.durationMinutes)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#303030]">
              {onOpenMemberProfile && historyTargetMember && (
                <MotionButton
                  type="button"
                  onClick={() => {
                    const uid = historyModalUid;
                    setHistoryModalUid(null);
                    if (uid) onOpenMemberProfile(uid);
                  }}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                >
                  Open Full Member Profile
                </MotionButton>
              )}
              <MotionButton
                type="button"
                onClick={() => setHistoryModalUid(null)}
                className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                Close
              </MotionButton>
            </div>
      </MotionModalShell>

      {/* Member Attendance Correction Modal */}
      <MotionModalShell
        open={Boolean(editingMemberRecord)}
        onClose={() => setEditingMemberRecord(null)}
        busy={editMemberBusy}
        maxWidthClass="max-w-md"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        {editingMemberRecord && (
          <>
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="font-display text-base font-bold uppercase text-white">
                Correct Member Attendance Record
              </h3>
              <MotionButton
                type="button"
                disabled={editMemberBusy}
                onClick={() => setEditingMemberRecord(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>

            <form onSubmit={handleSaveMemberCorrection} className="space-y-3.5">
              <p className="text-[#A3A3A3]">
                Member: <strong className="text-white">{editingMemberRecord.memberName}</strong>
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Status
                  </label>
                  <select
                    value={editMemberStatus}
                    onChange={(e) => setEditMemberStatus(e.target.value as AttendanceStatus)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    <option value="checked_in">Inside Gym (Checked In)</option>
                    <option value="checked_out">Departed (Checked Out)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Check-In Method
                  </label>
                  <select
                    value={editMemberMethod}
                    onChange={(e) =>
                      setEditMemberMethod(e.target.value as AttendanceCheckInMethod)
                    }
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    <option value="reception_qr">Reception Desk QR</option>
                    <option value="online">Online Check-In</option>
                    <option value="front_desk">Front Desk</option>
                    <option value="trainer_session">Trainer Session</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Check-In Datetime
                </label>
                <input
                  type="datetime-local"
                  value={editMemberCheckIn}
                  onChange={(e) => setEditMemberCheckIn(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Departure Datetime (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={editMemberDeparture}
                  onChange={(e) => setEditMemberDeparture(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Correction Audit Reason <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={editMemberReason}
                  onChange={(e) => {
                    setEditMemberReason(e.target.value);
                    if (editMemberError) setEditMemberError('');
                  }}
                  placeholder="Mandatory audit reason (min 3 chars)..."
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
                <MotionAlertBanner
                  visible={Boolean(editMemberError)}
                  bannerKey="staff-att-member-err"
                  role="alert"
                  className="text-[11px] font-semibold text-red-400 mt-1"
                >
                  {editMemberError}
                </MotionAlertBanner>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Notes</label>
                <input
                  type="text"
                  value={editMemberNotes}
                  onChange={(e) => setEditMemberNotes(e.target.value)}
                  placeholder="Optional attendance note..."
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <MotionButton
                  type="button"
                  disabled={editMemberBusy}
                  onClick={() => setEditingMemberRecord(null)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={editMemberBusy || editMemberReason.trim().length < 3}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {editMemberBusy ? 'Saving...' : 'Save Correction'}
                </MotionButton>
              </div>
            </form>
          </>
        )}
      </MotionModalShell>

      {/* Manual Staff Attendance Correction Modal (Owner / Manager) */}
      <MotionModalShell
        open={Boolean(editingStaffRecord)}
        onClose={() => setEditingStaffRecord(null)}
        busy={editStaffBusy}
        maxWidthClass="max-w-md"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        {editingStaffRecord && (
          <>
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="font-display text-base font-bold uppercase text-white">
                Correct Staff Attendance Record
              </h3>
              <MotionButton
                type="button"
                disabled={editStaffBusy}
                onClick={() => setEditingStaffRecord(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>

            <form onSubmit={handleSaveStaffCorrection} className="space-y-3.5">
              <p className="text-[#A3A3A3]">
                Staff Member:{' '}
                <strong className="text-white">{editingStaffRecord.staffName}</strong> (
                {editingStaffRecord.role})
              </p>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Check-In Datetime
                </label>
                <input
                  type="datetime-local"
                  required
                  value={editClockIn}
                  onChange={(e) => setEditClockIn(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Check-Out Datetime (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={editClockOut}
                  onChange={(e) => setEditClockOut(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'on_duty' | 'completed')}
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                >
                  <option value="on_duty">Present (On Duty)</option>
                  <option value="completed">Checked Out</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Correction Audit Note
                </label>
                <input
                  type="text"
                  value={editStaffNotes}
                  onChange={(e) => setEditStaffNotes(e.target.value)}
                  placeholder="Reason for correction..."
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <MotionButton
                  type="button"
                  disabled={editStaffBusy}
                  onClick={() => setEditingStaffRecord(null)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={editStaffBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {editStaffBusy ? 'Saving...' : 'Save Correction'}
                </MotionButton>
              </div>
            </form>
          </>
        )}
      </MotionModalShell>
      <ConfirmActionModal
        open={Boolean(pendingDepartRec)}
        title="Confirm Member Check-Out"
        description={`Mark ${pendingDepartRec?.memberName || 'this member'} as departed from the gym? This immediately updates live gym occupancy.`}
        confirmLabel="Confirm Check-Out"
        variant="warning"
        busy={Boolean(pendingDepartRec && departingRecordId === pendingDepartRec.recordId)}
        details={
          pendingDepartRec
            ? [
                { label: 'Member', value: pendingDepartRec.memberName },
                {
                  label: 'Checked In At',
                  value: new Date(
                    pendingDepartRec.checkInAtIso || pendingDepartRec.createdAtIso
                  ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                },
              ]
            : undefined
        }
        onCancel={() => setPendingDepartRec(null)}
        onConfirm={() => {
          if (pendingDepartRec) void handleManualDepart(pendingDepartRec);
        }}
      />
    </div>
  );
};
