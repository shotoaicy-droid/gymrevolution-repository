/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileCheck2,
  History,
  LogIn,
  LogOut,
  QrCode,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_GYM_TIMEZONE,
  fetchEntranceQrConfigApi,
  formatIsoDateInTimezoneClient,
} from '../../../../lib/membershipLifecycleService';
import {
  buildTodayStaffAttendanceOverview,
  computeIndividualStaffHistory,
  DEFAULT_STAFF_ATTENDANCE_SETTINGS,
  evaluateDutyRecordMetrics,
  exportRowsToCsv,
  formatAttendanceTime,
  formatMinutesToDuration,
  getCorrectionTypeLabel,
  getDutyRecordDateIso,
  getStaffAttendanceMethodLabel,
} from '../../../../lib/staffAttendanceService';
import { deduplicateStaffRoster, isStaffAccountActive } from '../../../../lib/staffManagementUtils';
import {
  StaffAttendanceCorrectionType,
  StaffAttendanceMethod,
  StaffAttendanceSettingsConfig,
  StaffDutyAttendanceRecord,
  StaffPermissionSet,
  StaffRoleRecord,
} from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';
import { OptionalQrScannerModal } from '../../../../components/shared/OptionalQrScannerModal';

export interface StaffAttendanceWorkspaceProps extends StaffPortalSharedProps {
  qrSource?: string;
  qrToken?: string;
  openQrFlow?: boolean;
  managerPermissionsConfig?: StaffPermissionSet;
  onSaveManagerPermissions?: (next: StaffPermissionSet) => Promise<void>;
}

type WorkspaceTab = 'overview' | 'history' | 'reports' | 'corrections' | 'settings';
type DirectoryFilter =
  | 'all'
  | 'checked_in'
  | 'present'
  | 'late'
  | 'checked_out'
  | 'incomplete'
  | 'absent';
type ReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'staff_wise'
  | 'late_arrivals'
  | 'working_hours'
  | 'absences';

function toLocalDatetimeInput(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
    dt.getHours()
  )}:${pad(dt.getMinutes())}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StaffAttendanceWorkspace: React.FC<StaffAttendanceWorkspaceProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  staffRoles = [],
  staffDutyRecords = [],
  staffAttendanceCorrections = [],
  staffAttendanceAudit = [],
  staffAttendanceConfig,
  staffAttendanceBusy = false,
  systemConfig,
  managerPermissionsConfig,
  qrSource = '',
  qrToken = '',
  openQrFlow = false,
  onStaffCheckIn,
  onStaffCheckOut,
  onSubmitStaffAttendanceCorrection,
  onReviewStaffAttendanceCorrection,
  onManualAdjustStaffAttendance,
  onSaveStaffAttendanceConfig,
  onSaveManagerPermissions,
  members = [],
  onOpenMemberProfile,
  onSetStatus,
  onSetError,
}) => {
  const settings = staffAttendanceConfig || DEFAULT_STAFF_ATTENDANCE_SETTINGS;
  const timezone = DEFAULT_GYM_TIMEZONE;

  const isOwner = staffRole === 'owner';
  const canViewTeam = isOwner || Boolean(staffPermissions.viewStaffAttendance);
  const canManageTeam = isOwner || Boolean(staffPermissions.manageStaffAttendance);
  const canApproveCorrections =
    isOwner || Boolean(staffPermissions.approveStaffAttendanceCorrections);
  const canExportReports =
    isOwner || Boolean(staffPermissions.exportStaffAttendanceReports);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localBusy, setLocalBusy] = useState(false);

  // Personal Punch State
  const [shiftType, setShiftType] = useState('Morning Shift (06:00 - 14:00)');
  const [punchNote, setPunchNote] = useState('');
  const [qrVerificationOpen, setQrVerificationOpen] = useState(
    Boolean(qrToken || qrSource === 'entrance_qr' || openQrFlow)
  );
  const [manualQrToken, setManualQrToken] = useState(qrToken || '');
  const [presenceCodeInput, setPresenceCodeInput] = useState('');
  const [requiresPresenceCode, setRequiresPresenceCode] = useState(false);
  const [scannerModalOpen, setScannerModalOpen] = useState(false);

  // Directory Filter State
  const [dirFilter, setDirFilter] = useState<DirectoryFilter>('all');
  const [dirSearch, setDirSearch] = useState('');

  // Manual Adjust Modal State
  const [adjustRecord, setAdjustRecord] = useState<StaffDutyAttendanceRecord | null>(null);
  const [adjustStatus, setAdjustStatus] = useState<'on_duty' | 'completed' | 'missed_checkout'>(
    'completed'
  );
  const [adjustClockIn, setAdjustClockIn] = useState('');
  const [adjustClockOut, setAdjustClockOut] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // History Tab State
  const [historyStaffUid, setHistoryStaffUid] = useState(currentStaffUid);
  const [historyView, setHistoryView] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [historyStartDate, setHistoryStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  });
  const [historyEndDate, setHistoryEndDate] = useState(() =>
    formatIsoDateInTimezoneClient(Date.now(), timezone)
  );

  // Reports Tab State
  const [reportType, setReportType] = useState<ReportType>('staff_wise');
  const [reportStartDate, setReportStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  });
  const [reportEndDate, setReportEndDate] = useState(() =>
    formatIsoDateInTimezoneClient(Date.now(), timezone)
  );
  const [reportStaffFilter, setReportStaffFilter] = useState<string>('all');

  // Corrections Form State
  const [corrDateIso, setCorrDateIso] = useState(() =>
    formatIsoDateInTimezoneClient(Date.now(), timezone)
  );
  const [corrType, setCorrType] = useState<StaffAttendanceCorrectionType>('missed_checkout');
  const [corrRecordId, setCorrRecordId] = useState('');
  const [corrInLocal, setCorrInLocal] = useState('');
  const [corrOutLocal, setCorrOutLocal] = useState('');
  const [corrReason, setCorrReason] = useState('');

  // Correction Review Modal / Inline State
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewOverrideIn, setReviewOverrideIn] = useState('');
  const [reviewOverrideOut, setReviewOverrideOut] = useState('');

  // Settings Tab State (Owner)
  const [draftSettings, setDraftSettings] = useState<StaffAttendanceSettingsConfig>(settings);
  const [draftManagerAttendancePerms, setDraftManagerAttendancePerms] = useState({
    viewStaffAttendance: Boolean(managerPermissionsConfig?.viewStaffAttendance ?? true),
    manageStaffAttendance: Boolean(managerPermissionsConfig?.manageStaffAttendance ?? true),
    approveStaffAttendanceCorrections: Boolean(
      managerPermissionsConfig?.approveStaffAttendanceCorrections ?? true
    ),
    exportStaffAttendanceReports: Boolean(
      managerPermissionsConfig?.exportStaffAttendanceReports ?? true
    ),
  });

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (managerPermissionsConfig) {
      setDraftManagerAttendancePerms({
        viewStaffAttendance: Boolean(managerPermissionsConfig.viewStaffAttendance),
        manageStaffAttendance: Boolean(managerPermissionsConfig.manageStaffAttendance),
        approveStaffAttendanceCorrections: Boolean(
          managerPermissionsConfig.approveStaffAttendanceCorrections
        ),
        exportStaffAttendanceReports: Boolean(managerPermissionsConfig.exportStaffAttendanceReports),
      });
    }
  }, [managerPermissionsConfig]);

  useEffect(() => {
    if (!canViewTeam) {
      setHistoryStaffUid(currentStaffUid);
    }
  }, [canViewTeam, currentStaffUid]);

  useEffect(() => {
    if (qrToken || qrSource === 'entrance_qr' || openQrFlow) {
      setQrVerificationOpen(true);
      if (qrToken) setManualQrToken(qrToken);
    }
  }, [qrToken, qrSource, openQrFlow]);

  useEffect(() => {
    if (!qrVerificationOpen) return;
    let active = true;
    void fetchEntranceQrConfigApi().then((res) => {
      if (!active || !res?.config) return;
      setRequiresPresenceCode(Boolean(res.config.presenceVerificationEnabled));
      if (!manualQrToken && res.config.tokenId) {
        setManualQrToken(res.config.tokenId);
      }
    });
    return () => {
      active = false;
    };
  }, [qrVerificationOpen, manualQrToken]);

  const myActiveShift = useMemo(
    () =>
      staffDutyRecords.find((r) => r.staffId === currentStaffUid && r.status === 'on_duty'),
    [currentStaffUid, staffDutyRecords]
  );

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
  const myTodayMinutes = useMemo(
    () =>
      myTodayRecords.reduce((sum, rec) => {
        const m = evaluateDutyRecordMetrics(rec, settings, nowMs, timezone);
        return sum + (m.workingMinutes || 0);
      }, 0),
    [myTodayRecords, settings, nowMs, timezone]
  );

  const activeRoster = useMemo(() => {
    const deduped = deduplicateStaffRoster(staffRoles).filter((s) => isStaffAccountActive(s));
    const hasSelf = deduped.some((s) => s.uid === currentStaffUid);
    if (!hasSelf && currentStaffUid) {
      deduped.unshift({
        uid: currentStaffUid,
        displayName: currentStaffName,
        email: '',
        role: staffRole,
        active: true,
      });
    }
    return deduped;
  }, [staffRoles, currentStaffUid, currentStaffName, staffRole]);

  const filteredDirectoryRows = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return overview.rows.filter((row) => {
      if (q) {
        const matchesText =
          row.staffName.toLowerCase().includes(q) ||
          row.designation.toLowerCase().includes(q) ||
          row.role.toLowerCase().includes(q);
        if (!matchesText) return false;
      }
      switch (dirFilter) {
        case 'checked_in':
          return row.status === 'checked_in';
        case 'present':
          return row.status !== 'absent';
        case 'late':
          return row.isLate;
        case 'checked_out':
          return row.status === 'checked_out';
        case 'incomplete':
          return row.status === 'incomplete' || Boolean(row.unclosedPriorRecord);
        case 'absent':
          return row.status === 'absent';
        default:
          return true;
      }
    });
  }, [overview.rows, dirFilter, dirSearch]);

  const selectedHistoryStaff: StaffRoleRecord = useMemo(() => {
    const found = activeRoster.find((s) => s.uid === historyStaffUid);
    return (
      found || {
        uid: currentStaffUid,
        displayName: currentStaffName,
        email: '',
        role: staffRole,
        active: true,
        updatedAtIso: new Date().toISOString(),
      }
    );
  }, [activeRoster, historyStaffUid, currentStaffUid, currentStaffName, staffRole]);

  const historySummary = useMemo(
    () =>
      computeIndividualStaffHistory({
        staff: selectedHistoryStaff,
        staffDutyRecords,
        settings,
        startDateIso: historyStartDate,
        endDateIso: historyEndDate,
        nowMs,
        timezone,
      }),
    [selectedHistoryStaff, staffDutyRecords, settings, historyStartDate, historyEndDate, nowMs, timezone]
  );

  // Reports computation
  const reportRecords = useMemo(() => {
    return staffDutyRecords
      .filter((r) => {
        const dIso = getDutyRecordDateIso(r, timezone);
        if (dIso < reportStartDate || dIso > reportEndDate) return false;
        if (reportStaffFilter !== 'all' && r.staffId !== reportStaffFilter) return false;
        return true;
      })
      .sort((a, b) => b.clockInIso.localeCompare(a.clockInIso));
  }, [staffDutyRecords, reportStartDate, reportEndDate, reportStaffFilter, timezone]);

  const staffWiseSummaries = useMemo(() => {
    const targetStaff =
      reportStaffFilter === 'all'
        ? activeRoster
        : activeRoster.filter((s) => s.uid === reportStaffFilter);
    return targetStaff.map((s) =>
      computeIndividualStaffHistory({
        staff: s,
        staffDutyRecords,
        settings,
        startDateIso: reportStartDate,
        endDateIso: reportEndDate,
        nowMs,
        timezone,
      })
    );
  }, [activeRoster, reportStaffFilter, staffDutyRecords, settings, reportStartDate, reportEndDate, nowMs, timezone]);

  const dailyReportRows = useMemo(() => {
    const byDate = new Map<
      string,
      {
        dateIso: string;
        punches: number;
        staffIds: Set<string>;
        lateCount: number;
        incompleteCount: number;
        totalWorkingMinutes: number;
      }
    >();
    for (const r of reportRecords) {
      const m = evaluateDutyRecordMetrics(r, settings, nowMs, timezone);
      const entry = byDate.get(m.dateIso) || {
        dateIso: m.dateIso,
        punches: 0,
        staffIds: new Set<string>(),
        lateCount: 0,
        incompleteCount: 0,
        totalWorkingMinutes: 0,
      };
      entry.punches += 1;
      entry.staffIds.add(r.staffId);
      if (m.isLate) entry.lateCount += 1;
      if (m.isIncompleteCheckout) entry.incompleteCount += 1;
      entry.totalWorkingMinutes += m.workingMinutes || 0;
      byDate.set(m.dateIso, entry);
    }
    return Array.from(byDate.values()).sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [reportRecords, settings, nowMs, timezone]);

  const weeklyReportRows = useMemo(() => {
    const byWeek = new Map<
      string,
      {
        weekLabel: string;
        shifts: number;
        staffIds: Set<string>;
        lateCount: number;
        incompleteCount: number;
        totalWorkingMinutes: number;
      }
    >();
    for (const r of reportRecords) {
      const m = evaluateDutyRecordMetrics(r, settings, nowMs, timezone);
      const dt = new Date(`${m.dateIso}T12:00:00Z`);
      const dayOffset = (dt.getUTCDay() + 6) % 7;
      dt.setUTCDate(dt.getUTCDate() - dayOffset);
      const weekLabel = `Week of ${dt.toISOString().slice(0, 10)}`;
      const entry = byWeek.get(weekLabel) || {
        weekLabel,
        shifts: 0,
        staffIds: new Set<string>(),
        lateCount: 0,
        incompleteCount: 0,
        totalWorkingMinutes: 0,
      };
      entry.shifts += 1;
      entry.staffIds.add(r.staffId);
      if (m.isLate) entry.lateCount += 1;
      if (m.isIncompleteCheckout) entry.incompleteCount += 1;
      entry.totalWorkingMinutes += m.workingMinutes || 0;
      byWeek.set(weekLabel, entry);
    }
    return Array.from(byWeek.values()).sort((a, b) => b.weekLabel.localeCompare(a.weekLabel));
  }, [reportRecords, settings, nowMs, timezone]);

  const monthlyReportRows = useMemo(() => {
    const byMonth = new Map<
      string,
      {
        monthKey: string;
        shifts: number;
        staffIds: Set<string>;
        lateCount: number;
        incompleteCount: number;
        totalWorkingMinutes: number;
      }
    >();
    for (const r of reportRecords) {
      const m = evaluateDutyRecordMetrics(r, settings, nowMs, timezone);
      const monthKey = m.dateIso.slice(0, 7);
      const entry = byMonth.get(monthKey) || {
        monthKey,
        shifts: 0,
        staffIds: new Set<string>(),
        lateCount: 0,
        incompleteCount: 0,
        totalWorkingMinutes: 0,
      };
      entry.shifts += 1;
      entry.staffIds.add(r.staffId);
      if (m.isLate) entry.lateCount += 1;
      if (m.isIncompleteCheckout) entry.incompleteCount += 1;
      entry.totalWorkingMinutes += m.workingMinutes || 0;
      byMonth.set(monthKey, entry);
    }
    return Array.from(byMonth.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [reportRecords, settings, nowMs, timezone]);

  const lateReportRows = useMemo(
    () =>
      reportRecords
        .map((r) => ({ r, m: evaluateDutyRecordMetrics(r, settings, nowMs, timezone) }))
        .filter((item) => item.m.isLate),
    [reportRecords, settings, nowMs, timezone]
  );

  const pendingCorrections = useMemo(
    () => staffAttendanceCorrections.filter((c) => c.status === 'pending'),
    [staffAttendanceCorrections]
  );

  const busy = localBusy || staffAttendanceBusy;

  const handlePersonalPunch = async (action: 'in' | 'out', useQr: boolean) => {
    if (busy) return;
    if (useQr && requiresPresenceCode && !presenceCodeInput.trim()) {
      onSetError('Please enter the 6-digit gym desk presence code shown near the QR poster.');
      return;
    }
    setLocalBusy(true);
    try {
      const method: StaffAttendanceMethod = useQr ? 'qr_common' : 'self_portal';
      if (action === 'in') {
        if (!onStaffCheckIn) return;
        const res = await onStaffCheckIn({
          shiftType,
          notes: punchNote.trim() || (useQr ? 'Checked in via Common QR' : 'Portal check-in'),
          method,
          qrToken: useQr ? manualQrToken.trim() || 'ENTRANCE_QR' : undefined,
          presenceCode: useQr ? presenceCodeInput.trim() || undefined : undefined,
        });
        if (!res.success && res.error) {
          onSetError(res.error);
        } else if (res.success) {
          onSetStatus(
            useQr ? 'Checked in via Common Entrance QR.' : 'Shift check-in recorded.'
          );
          setPunchNote('');
        }
      } else {
        if (!onStaffCheckOut) return;
        const res = await onStaffCheckOut({
          recordId: myActiveShift?.recordId,
          notes: punchNote.trim() || (useQr ? 'Checked out via Common QR' : 'Portal check-out'),
          method,
          qrToken: useQr ? manualQrToken.trim() || 'ENTRANCE_QR' : undefined,
          presenceCode: useQr ? presenceCodeInput.trim() || undefined : undefined,
        });
        if (!res.success && res.error) {
          onSetError(res.error);
        } else if (res.success) {
          onSetStatus(
            useQr ? 'Checked out via Common Entrance QR.' : 'Shift check-out completed.'
          );
          setPunchNote('');
        }
      }
    } finally {
      setLocalBusy(false);
    }
  };

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustRecord || !onManualAdjustStaffAttendance || busy) return;
    if (!adjustReason.trim()) {
      onSetError('Please enter an audit reason before modifying attendance.');
      return;
    }
    setLocalBusy(true);
    try {
      const res = await onManualAdjustStaffAttendance({
        recordId: adjustRecord.recordId,
        status: adjustStatus,
        clockInIso: adjustClockIn ? new Date(adjustClockIn).toISOString() : undefined,
        clockOutIso: adjustClockOut ? new Date(adjustClockOut).toISOString() : undefined,
        notes: adjustNotes.trim() || undefined,
        reason: adjustReason.trim(),
      });
      if (res.success) {
        onSetStatus(`Updated attendance for ${adjustRecord.staffName} with audit log.`);
        setAdjustRecord(null);
        setAdjustReason('');
      } else if (res.error) {
        onSetError(res.error);
      }
    } finally {
      setLocalBusy(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitStaffAttendanceCorrection || busy) return;
    if (settings.requireCorrectionReason && !corrReason.trim()) {
      onSetError('Please explain the reason for your attendance correction request.');
      return;
    }
    setLocalBusy(true);
    try {
      const res = await onSubmitStaffAttendanceCorrection({
        recordId: corrRecordId || undefined,
        attendanceDateIso: corrDateIso,
        requestType: corrType,
        requestedClockInIso: corrInLocal ? new Date(corrInLocal).toISOString() : undefined,
        requestedClockOutIso: corrOutLocal ? new Date(corrOutLocal).toISOString() : undefined,
        reason: corrReason.trim() || 'Requested schedule verification',
      });
      if (res.success) {
        onSetStatus('Attendance correction request submitted for management review.');
        setCorrReason('');
        setCorrInLocal('');
        setCorrOutLocal('');
        setCorrRecordId('');
      } else if (res.error) {
        onSetError(res.error);
      }
    } finally {
      setLocalBusy(false);
    }
  };

  const handleReviewCorrection = async (
    correctionId: string,
    decision: 'approved' | 'rejected'
  ) => {
    if (!onReviewStaffAttendanceCorrection || busy) return;
    setLocalBusy(true);
    try {
      const res = await onReviewStaffAttendanceCorrection({
        correctionId,
        decision,
        reviewNote: reviewNote.trim() || undefined,
        overrideClockInIso: reviewOverrideIn
          ? new Date(reviewOverrideIn).toISOString()
          : undefined,
        overrideClockOutIso: reviewOverrideOut
          ? new Date(reviewOverrideOut).toISOString()
          : undefined,
      });
      if (res.success) {
        onSetStatus(
          decision === 'approved'
            ? 'Correction approved; original timestamps preserved in audit history.'
            : 'Correction request rejected.'
        );
        setReviewingId(null);
        setReviewNote('');
        setReviewOverrideIn('');
        setReviewOverrideOut('');
      } else if (res.error) {
        onSetError(res.error);
      }
    } finally {
      setLocalBusy(false);
    }
  };

  const handleExportActiveReportCsv = () => {
    if (!canExportReports) {
      onSetError('You do not have permission to export attendance reports.');
      return;
    }
    const stamp = `${reportStartDate}_to_${reportEndDate}`;
    if (reportType === 'daily') {
      exportRowsToCsv(
        `staff-attendance-daily-${stamp}.csv`,
        ['Date', 'Present Staff', 'Total Shifts', 'Late Arrivals', 'Incomplete Check-Outs', 'Total Working Hours'],
        dailyReportRows.map((d) => [
          d.dateIso,
          d.staffIds.size,
          d.punches,
          d.lateCount,
          d.incompleteCount,
          formatMinutesToDuration(d.totalWorkingMinutes),
        ])
      );
    } else if (reportType === 'weekly') {
      exportRowsToCsv(
        `staff-attendance-weekly-${stamp}.csv`,
        ['Week', 'Active Staff', 'Total Shifts', 'Late Arrivals', 'Incomplete', 'Total Working Hours'],
        weeklyReportRows.map((w) => [
          w.weekLabel,
          w.staffIds.size,
          w.shifts,
          w.lateCount,
          w.incompleteCount,
          formatMinutesToDuration(w.totalWorkingMinutes),
        ])
      );
    } else if (reportType === 'monthly') {
      exportRowsToCsv(
        `staff-attendance-monthly-${stamp}.csv`,
        ['Month', 'Active Staff', 'Total Shifts', 'Late Arrivals', 'Incomplete', 'Total Working Hours'],
        monthlyReportRows.map((m) => [
          m.monthKey,
          m.staffIds.size,
          m.shifts,
          m.lateCount,
          m.incompleteCount,
          formatMinutesToDuration(m.totalWorkingMinutes),
        ])
      );
    } else if (reportType === 'late_arrivals') {
      exportRowsToCsv(
        `staff-attendance-late-${stamp}.csv`,
        ['Date', 'Staff Name', 'Role', 'Check-In Time', 'Reporting Baseline', 'Minutes Late', 'Method'],
        lateReportRows.map(({ r, m }) => [
          m.dateIso,
          r.staffName,
          r.role,
          formatAttendanceTime(r.clockInIso),
          settings.reportingTime,
          m.lateMinutes,
          getStaffAttendanceMethodLabel(r.verifiedMethod),
        ])
      );
    } else if (reportType === 'working_hours') {
      exportRowsToCsv(
        `staff-attendance-hours-${stamp}.csv`,
        ['Staff Name', 'Present Days', 'Total Hours', 'Avg Hours/Day', 'Expected/Day', 'Early Departures'],
        staffWiseSummaries.map((s) => [
          s.staffName,
          s.presentDays,
          formatMinutesToDuration(s.totalWorkingMinutes),
          formatMinutesToDuration(s.averageWorkingMinutes),
          formatMinutesToDuration(settings.expectedWorkingMinutes),
          s.earlyDepartures,
        ])
      );
    } else if (reportType === 'absences') {
      exportRowsToCsv(
        `staff-attendance-absences-${stamp}.csv`,
        ['Staff Name', 'Expected Working Days', 'Present Days', 'Absences', 'Missed Check-Outs', 'Attendance %'],
        staffWiseSummaries.map((s) => [
          s.staffName,
          s.expectedWorkingDays,
          s.presentDays,
          s.absentDays,
          s.missedCheckouts,
          `${s.attendancePercentage}%`,
        ])
      );
    } else {
      exportRowsToCsv(
        `staff-attendance-staffwise-${stamp}.csv`,
        [
          'Staff Name',
          'Expected Days',
          'Present Days',
          'Absent Days',
          'Attendance %',
          'Late Arrivals',
          'Early Departures',
          'Missed Check-Outs',
          'Total Working Hours',
          'Avg Working Hours',
        ],
        staffWiseSummaries.map((s) => [
          s.staffName,
          s.expectedWorkingDays,
          s.presentDays,
          s.absentDays,
          `${s.attendancePercentage}%`,
          s.lateArrivals,
          s.earlyDepartures,
          s.missedCheckouts,
          formatMinutesToDuration(s.totalWorkingMinutes),
          formatMinutesToDuration(s.averageWorkingMinutes),
        ])
      );
    }
    onSetStatus('Attendance report exported as CSV.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || busy) return;
    setLocalBusy(true);
    try {
      if (onSaveStaffAttendanceConfig) {
        const res = await onSaveStaffAttendanceConfig(draftSettings);
        if (!res.success && res.error) {
          onSetError(res.error);
          return;
        }
      }
      if (onSaveManagerPermissions && managerPermissionsConfig) {
        await onSaveManagerPermissions({
          ...managerPermissionsConfig,
          ...draftManagerAttendancePerms,
        });
      }
      onSetStatus('Staff attendance rules and manager permissions saved.');
    } finally {
      setLocalBusy(false);
    }
  };

  const openCorrectionForRecord = (rec: StaffDutyAttendanceRecord) => {
    setCorrDateIso(getDutyRecordDateIso(rec, timezone));
    setCorrRecordId(rec.recordId);
    setCorrType(rec.status === 'on_duty' || rec.status === 'missed_checkout' ? 'missed_checkout' : 'time_adjustment');
    setCorrInLocal(toLocalDatetimeInput(rec.clockInIso));
    setCorrOutLocal(toLocalDatetimeInput(rec.clockOutIso));
    setActiveTab('corrections');
  };

  const visibleTabs: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Daily Operations', icon: <UserCheck className="h-3.5 w-3.5" /> },
    { id: 'history', label: 'Attendance History', icon: <History className="h-3.5 w-3.5" /> },
    ...(canViewTeam
      ? [
          {
            id: 'reports' as const,
            label: 'Reports & CSV',
            icon: <BarChart3 className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    {
      id: 'corrections',
      label:
        pendingCorrections.length > 0 && canApproveCorrections
          ? `Corrections & Audit (${pendingCorrections.length})`
          : 'Corrections & Audit',
      icon: <FileCheck2 className="h-3.5 w-3.5" />,
    },
    ...(isOwner
      ? [
          {
            id: 'settings' as const,
            label: 'Attendance Settings',
            icon: <Settings className="h-3.5 w-3.5" />,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Workspace Tab Strip */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === t.id
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[#A3A3A3] hover:bg-[#222222] hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="text-[11px] text-[#A3A3A3] px-2 tabular-nums">
          Reporting {settings.reportingTime} · Grace {settings.lateThresholdMinutes}m · Target{' '}
          {formatMinutesToDuration(settings.expectedWorkingMinutes)}
        </div>
      </div>

      {/* Common Entrance QR Verification Banner */}
      {qrVerificationOpen && (
        <div className="rounded-xl border border-[#451417] bg-[#1A0D0E] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#DC2626]/40 bg-[#2A1012] text-[#EF4444]">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-white">
                  Common Gym Entrance QR Attendance
                </h3>
                <p className="text-xs text-[#D4D4D4] mt-0.5">
                  {qrToken
                    ? 'Common Entrance QR token detected. Confirm below to record your verified server-timestamped punch.'
                    : 'Use your reception desk entrance QR scan or code to verify on-site arrival or departure.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQrVerificationOpen(false)}
              className="rounded-lg border border-[#303030] bg-[#181818] p-1.5 text-[#A3A3A3] hover:text-white cursor-pointer"
              aria-label="Close QR panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                Entrance QR Token
              </label>
              <input
                type="text"
                value={manualQrToken}
                onChange={(e) => setManualQrToken(e.target.value)}
                placeholder="ENTRANCE_QR"
                className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs font-mono text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            {requiresPresenceCode && (
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#FCD34D]">
                  Desk 6-Digit Presence Code
                </label>
                <input
                  type="text"
                  maxLength={8}
                  value={presenceCodeInput}
                  onChange={(e) => setPresenceCodeInput(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="h-9 w-full rounded-lg border border-[#613E0E] bg-[#101010] px-3 text-xs font-mono text-white focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-center gap-2">
              {myActiveShift ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePersonalPunch('out', true)}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#1E3A2A] bg-[#0B2218] hover:bg-[#103324] px-4 text-xs font-bold uppercase text-[#6EE7B7] cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{busy ? 'Checking Out...' : 'Check Out via Common QR'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePersonalPunch('in', true)}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-xs font-bold uppercase text-white cursor-pointer disabled:opacity-50"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{busy ? 'Checking In...' : 'Check In via Common QR'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: OVERVIEW & LIVE BOARD */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Personal Check-In / Check-Out Action Panel */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B2B2B] pb-3.5">
              <div>
                <h2 className="font-display text-base font-bold uppercase text-white">
                  Personal Attendance Punch · {currentStaffName}
                </h2>
                <p className="text-xs text-[#A3A3A3]">
                  Server-timestamped arrival and departure tracking. Duplicate check-ins and invalid check-outs are blocked automatically.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setScannerModalOpen(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#1F1F1F] hover:border-[#DC2626] hover:bg-[#252525] px-3.5 py-1.5 text-xs font-semibold uppercase text-white cursor-pointer whitespace-nowrap transition-colors"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>Scan Gym QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrVerificationOpen((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#101010] hover:border-[#DC2626] px-3 py-1.5 text-xs font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer whitespace-nowrap transition-colors"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>{qrVerificationOpen ? 'Hide Manual Token' : 'Manual Token'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-3 rounded-lg border border-[#2B2B2B] bg-[#101010] p-3.5 space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8C8C8C]">
                  Today&apos;s Status &amp; Hours
                </p>
                <p className="font-display text-xl font-bold text-white tabular-nums">
                  {myActiveShift
                    ? `Checked In · ${formatMinutesToDuration(
                        myTodayMinutes ||
                          evaluateDutyRecordMetrics(myActiveShift, settings, nowMs, timezone)
                            .workingMinutes ||
                          0
                      )}`
                    : myLatestToday?.status === 'completed'
                    ? `Completed · ${formatMinutesToDuration(myTodayMinutes)}`
                    : 'Not Checked In'}
                </p>
                <p className="text-[11px] text-[#A3A3A3] tabular-nums">
                  {myActiveShift
                    ? `Arrival: ${formatAttendanceTime(myActiveShift.clockInIso)}`
                    : myLatestToday
                    ? `In ${formatAttendanceTime(myLatestToday.clockInIso)} · Out ${formatAttendanceTime(
                        myLatestToday.clockOutIso
                      )}`
                    : `Expected Reporting: ${settings.reportingTime}`}
                </p>
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Shift Schedule
                </label>
                <select
                  value={shiftType}
                  onChange={(e) => setShiftType(e.target.value)}
                  disabled={Boolean(myActiveShift)}
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none disabled:opacity-60"
                >
                  <option value="Morning Shift (06:00 - 14:00)">Morning Shift (06:00 - 14:00)</option>
                  <option value="Evening Shift (14:00 - 22:00)">Evening Shift (14:00 - 22:00)</option>
                  <option value="Split Shift (Morning & Evening)">Split Shift (Morning &amp; Evening)</option>
                  <option value="Full Day Operations">Full Day Operations</option>
                </select>
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Shift Note (Optional)
                </label>
                <input
                  type="text"
                  value={punchNote}
                  onChange={(e) => setPunchNote(e.target.value)}
                  placeholder="Floor coverage, opening, coaching..."
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3 flex items-center gap-2">
                {myActiveShift ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePersonalPunch('out', false)}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#1E3A2A] bg-[#0B2218] hover:bg-[#103324] px-4 text-xs font-bold uppercase tracking-wider text-[#6EE7B7] cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{busy ? 'Saving...' : 'Check Out Now'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePersonalPunch('in', false)}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-xs font-bold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>{busy ? 'Saving...' : 'Check In Now'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Management Team Operations Summary + Directory */}
          {canViewTeam && (
            <div className="space-y-5">
              {/* 7-Card Operations Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {[
                  {
                    label: 'Present Today',
                    value: String(overview.presentCount),
                    sub: `${overview.totalStaff} total staff`,
                    tone: 'border-[#164E35]/70 bg-[#101B16] text-[#6EE7B7]',
                  },
                  {
                    label: 'Absent Today',
                    value: String(overview.absentCount),
                    sub: 'No check-in yet',
                    tone: 'border-[#5C1A20]/70 bg-[#1C0F11] text-[#FCA5A5]',
                  },
                  {
                    label: 'Late Arrivals',
                    value: String(overview.lateCount),
                    sub: `>${settings.reportingTime} +${settings.lateThresholdMinutes}m`,
                    tone: 'border-[#613E0E]/70 bg-[#1A140B] text-[#FCD34D]',
                  },
                  {
                    label: 'Checked In',
                    value: String(overview.checkedInCount),
                    sub: 'Currently on floor',
                    tone: 'border-[#2B2B2B] bg-[#181818] text-white',
                  },
                  {
                    label: 'Checked Out',
                    value: String(overview.checkedOutCount),
                    sub: 'Completed today',
                    tone: 'border-[#2B2B2B] bg-[#181818] text-[#93C5FD]',
                  },
                  {
                    label: 'Incomplete',
                    value: String(overview.incompleteCount),
                    sub: 'Missed check-outs',
                    tone:
                      overview.incompleteCount > 0
                        ? 'border-[#613E0E] bg-[#1A140B] text-[#FCD34D]'
                        : 'border-[#2B2B2B] bg-[#181818] text-[#A3A3A3]',
                  },
                  {
                    label: 'Team Hours',
                    value: formatMinutesToDuration(overview.totalWorkingMinutes),
                    sub: 'Worked today',
                    tone: 'border-[#2B2B2B] bg-[#181818] text-white',
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className={`rounded-lg border p-3.5 space-y-1 ${kpi.tone}`}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                      {kpi.label}
                    </p>
                    <p className="font-display text-2xl font-bold tabular-nums">{kpi.value}</p>
                    <p className="text-[10px] text-[#8C8C8C] truncate">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              {/* Filter & Search Bar */}
              <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['all', `All (${overview.rows.length})`],
                        ['checked_in', `Checked In (${overview.checkedInCount})`],
                        ['present', `Present (${overview.presentCount})`],
                        ['late', `Late (${overview.lateCount})`],
                        ['checked_out', `Checked Out (${overview.checkedOutCount})`],
                        ['incomplete', `Incomplete (${overview.incompleteCount})`],
                        ['absent', `Absent (${overview.absentCount})`],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setDirFilter(id)}
                        className={`rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider cursor-pointer whitespace-nowrap transition-colors ${
                          dirFilter === id
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#101010] text-[#A3A3A3] border border-[#2B2B2B] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full lg:w-64 shrink-0">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7A7A7A]" />
                    <input
                      type="text"
                      value={dirSearch}
                      onChange={(e) => setDirSearch(e.target.value)}
                      placeholder="Search staff or designation..."
                      className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] pl-8 pr-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Staff Attendance Directory Table (Desktop) */}
                <div className="hidden md:block overflow-x-auto rounded-lg border border-[#2B2B2B] bg-[#101010]">
                  <table className="w-full text-left text-xs min-w-[820px]">
                    <thead className="border-b border-[#2B2B2B] bg-[#141414] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                      <tr>
                        <th className="px-4 py-3">Staff Member</th>
                        <th className="px-3 py-3">Designation</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3">Check-In</th>
                        <th className="px-3 py-3">Check-Out</th>
                        <th className="px-3 py-3">Working Duration</th>
                        <th className="px-3 py-3">Method &amp; Audit</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]">
                      {filteredDirectoryRows.map((row) => (
                        <tr key={row.staffUid} className="hover:bg-[#171717]">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              {row.photoURL ? (
                                <img
                                  src={row.photoURL}
                                  alt={row.staffName}
                                  referrerPolicy="no-referrer"
                                  className="h-8 w-8 rounded-lg object-cover border border-[#303030] shrink-0"
                                />
                              ) : (
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#303030] bg-[#1F1F1F] text-[11px] font-bold text-white">
                                  {getInitials(row.staffName)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate">{row.staffName}</p>
                                <p className="text-[10px] uppercase text-[#8C8C8C]">{row.role}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[#D4D4D4]">{row.designation}</td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  row.status === 'checked_in'
                                    ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                    : row.status === 'checked_out'
                                    ? 'border-[#1E3A5F] bg-[#0C192C] text-[#93C5FD]'
                                    : row.status === 'incomplete'
                                    ? 'border-[#613E0E] bg-[#241606] text-[#FCD34D]'
                                    : 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]'
                                }`}
                              >
                                {row.status.replace('_', ' ')}
                              </span>
                              {row.isLate && (
                                <span className="rounded border border-[#613E0E] bg-[#241606] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#FCD34D] tabular-nums">
                                  +{row.lateMinutes}m late
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 font-mono text-[#D4D4D4] tabular-nums">
                            {formatAttendanceTime(row.clockInIso)}
                          </td>
                          <td className="px-3 py-3 font-mono text-[#D4D4D4] tabular-nums">
                            {formatAttendanceTime(row.clockOutIso)}
                          </td>
                          <td className="px-3 py-3 font-mono font-semibold text-white tabular-nums">
                            {formatMinutesToDuration(row.workingMinutes)}
                          </td>
                          <td className="px-3 py-3 text-[11px] text-[#A3A3A3]">
                            <div>{row.record ? getStaffAttendanceMethodLabel(row.method) : '—'}</div>
                            {row.isCorrected && row.record && (
                              <div className="text-[10px] text-[#FCD34D] tabular-nums">
                                Corrected · Orig In {formatAttendanceTime(row.record.originalClockInIso || row.record.clockInIso)}
                              </div>
                            )}
                            {row.unclosedPriorRecord && (
                              <div className="text-[10px] text-[#FCA5A5]">
                                Open prior shift ({getDutyRecordDateIso(row.unclosedPriorRecord, timezone)})
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canManageTeam && row.status === 'absent' && onStaffCheckIn && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void onStaffCheckIn({
                                      targetStaffUid: row.staffUid,
                                      targetStaffName: row.staffName,
                                      targetStaffRole: row.role,
                                      method: 'desk_manual',
                                      notes: 'Supervisor desk check-in',
                                    })
                                  }
                                  className="rounded border border-[#164E35] bg-[#0B2218] px-2.5 py-1 text-[10px] font-bold uppercase text-[#6EE7B7] hover:bg-[#103324] cursor-pointer"
                                >
                                  Check In
                                </button>
                              )}
                              {canManageTeam &&
                                (row.status === 'checked_in' || row.status === 'incomplete') &&
                                row.record &&
                                onStaffCheckOut && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void onStaffCheckOut({
                                        targetStaffUid: row.staffUid,
                                        recordId: row.record!.recordId,
                                        method: 'desk_manual',
                                        notes: 'Supervisor desk check-out',
                                      })
                                    }
                                    className="rounded border border-[#1E3A5F] bg-[#0C192C] px-2.5 py-1 text-[10px] font-bold uppercase text-[#93C5FD] hover:bg-[#142742] cursor-pointer"
                                  >
                                    Check Out
                                  </button>
                                )}
                              {canManageTeam && (row.record || row.unclosedPriorRecord) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = row.record || row.unclosedPriorRecord!;
                                    setAdjustRecord(target);
                                    setAdjustStatus(
                                      target.status === 'on_duty' ? 'completed' : target.status
                                    );
                                    setAdjustClockIn(toLocalDatetimeInput(target.clockInIso));
                                    setAdjustClockOut(
                                      toLocalDatetimeInput(
                                        target.clockOutIso || new Date().toISOString()
                                      )
                                    );
                                    setAdjustNotes(target.notes || '');
                                  }}
                                  className="rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer"
                                >
                                  Adjust
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setHistoryStaffUid(row.staffUid);
                                  setActiveTab('history');
                                }}
                                className="rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                              >
                                History
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredDirectoryRows.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-xs text-[#8C8C8C]">
                            No staff records match your current filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List */}
                <div className="md:hidden space-y-2.5">
                  {filteredDirectoryRows.map((row) => (
                    <div
                      key={row.staffUid}
                      className="rounded-lg border border-[#2B2B2B] bg-[#101010] p-3.5 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {row.photoURL ? (
                            <img
                              src={row.photoURL}
                              alt={row.staffName}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-lg object-cover border border-[#303030] shrink-0"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#303030] bg-[#1F1F1F] text-xs font-bold text-white">
                              {getInitials(row.staffName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{row.staffName}</p>
                            <p className="text-[11px] text-[#A3A3A3] truncate">
                              {row.designation} · {row.role}
                            </p>
                          </div>
                        </div>
                        <span className="rounded border border-[#303030] bg-[#181818] px-2 py-0.5 text-[10px] font-bold uppercase text-white shrink-0">
                          {row.status.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] border-t border-[#222222] pt-2 tabular-nums">
                        <div>
                          <span className="block text-[10px] text-[#8C8C8C]">In</span>
                          <span className="font-mono text-white">{formatAttendanceTime(row.clockInIso)}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#8C8C8C]">Out</span>
                          <span className="font-mono text-white">{formatAttendanceTime(row.clockOutIso)}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#8C8C8C]">Duration</span>
                          <span className="font-mono text-white">{formatMinutesToDuration(row.workingMinutes)}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {canManageTeam && row.status === 'absent' && onStaffCheckIn && (
                          <button
                            type="button"
                            onClick={() =>
                              void onStaffCheckIn({
                                targetStaffUid: row.staffUid,
                                targetStaffName: row.staffName,
                                targetStaffRole: row.role,
                                method: 'desk_manual',
                              })
                            }
                            className="rounded border border-[#164E35] bg-[#0B2218] px-3 py-1.5 text-[10px] font-bold uppercase text-[#6EE7B7]"
                          >
                            Check In
                          </button>
                        )}
                        {canManageTeam && row.status === 'checked_in' && row.record && onStaffCheckOut && (
                          <button
                            type="button"
                            onClick={() =>
                              void onStaffCheckOut({
                                targetStaffUid: row.staffUid,
                                recordId: row.record!.recordId,
                                method: 'desk_manual',
                              })
                            }
                            className="rounded border border-[#1E3A5F] bg-[#0C192C] px-3 py-1.5 text-[10px] font-bold uppercase text-[#93C5FD]"
                          >
                            Check Out
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setHistoryStaffUid(row.staffUid);
                            setActiveTab('history');
                          }}
                          className="rounded border border-[#303030] bg-[#181818] px-3 py-1.5 text-[10px] font-semibold uppercase text-white"
                        >
                          History
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* For Non-Management Roles: Highlight Personal Recent Shifts Directly on Overview */}
          {!canViewTeam && (
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold uppercase text-white">
                  My Recent Shifts
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="text-xs font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
                >
                  View Full History
                </button>
              </div>
              {myRecords.length === 0 ? (
                <p className="text-xs text-[#A3A3A3]">No shift punches recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#242424] rounded-lg border border-[#2B2B2B] bg-[#101010]">
                  {myRecords.slice(0, 7).map((rec) => {
                    const m = evaluateDutyRecordMetrics(rec, settings, nowMs, timezone);
                    return (
                      <div
                        key={rec.recordId}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <p className="font-mono font-semibold text-white tabular-nums">
                            {m.dateIso} · {rec.shiftType}
                          </p>
                          <p className="text-[11px] text-[#A3A3A3] tabular-nums">
                            In {formatAttendanceTime(rec.clockInIso)} · Out{' '}
                            {formatAttendanceTime(rec.clockOutIso)} ·{' '}
                            {getStaffAttendanceMethodLabel(rec.verifiedMethod)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono font-semibold text-white tabular-nums">
                            {formatMinutesToDuration(m.workingMinutes)}
                          </span>
                          <button
                            type="button"
                            onClick={() => openCorrectionForRecord(rec)}
                            className="rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer"
                          >
                            Request Correction
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INDIVIDUAL ATTENDANCE HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-5">
          {/* Filters */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-end gap-3">
            {canViewTeam && (
              <div className="space-y-1 min-w-[200px] flex-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Staff Member
                </label>
                <select
                  value={historyStaffUid}
                  onChange={(e) => setHistoryStaffUid(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                >
                  {activeRoster.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.displayName} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                From Date
              </label>
              <input
                type="date"
                value={historyStartDate}
                onChange={(e) => setHistoryStartDate(e.target.value)}
                className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                To Date
              </label>
              <input
                type="date"
                value={historyEndDate}
                onChange={(e) => setHistoryEndDate(e.target.value)}
                className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-[#303030] bg-[#101010] p-1">
              {(['daily', 'weekly', 'monthly'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setHistoryView(mode)}
                  className={`rounded px-3 py-1.5 text-[11px] font-semibold uppercase cursor-pointer ${
                    historyView === mode
                      ? 'bg-[#DC2626] text-white'
                      : 'text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* 8 Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {[
              { label: 'Attendance %', val: `${historySummary.attendancePercentage}%` },
              { label: 'Present Days', val: String(historySummary.presentDays) },
              { label: 'Absences', val: String(historySummary.absentDays) },
              { label: 'Total Hours', val: formatMinutesToDuration(historySummary.totalWorkingMinutes) },
              { label: 'Avg Hours/Day', val: formatMinutesToDuration(historySummary.averageWorkingMinutes) },
              { label: 'Late Arrivals', val: String(historySummary.lateArrivals) },
              { label: 'Early Departures', val: String(historySummary.earlyDepartures) },
              { label: 'Missed Check-Out', val: String(historySummary.missedCheckouts) },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-lg border border-[#303030] bg-[#181818] p-3 space-y-1"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] truncate">
                  {card.label}
                </p>
                <p className="font-display text-xl font-bold text-white tabular-nums">{card.val}</p>
              </div>
            ))}
          </div>

          {/* Daily / Weekly / Monthly History View */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] overflow-x-auto">
            {historyView === 'daily' && (
              <table className="w-full text-left text-xs min-w-[740px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-3 py-3">Check-In</th>
                    <th className="px-3 py-3">Check-Out</th>
                    <th className="px-3 py-3">Duration</th>
                    <th className="px-3 py-3">Method</th>
                    <th className="px-3 py-3">Flags &amp; Preserved Originals</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {historySummary.dailyRows.map(({ dateIso, record, metrics }) => (
                    <tr key={record.recordId} className="hover:bg-[#1E1E1E]">
                      <td className="px-4 py-3 font-mono font-semibold text-white tabular-nums">
                        {dateIso}
                      </td>
                      <td className="px-3 py-3 font-mono text-[#D4D4D4] tabular-nums">
                        {formatAttendanceTime(record.clockInIso)}
                      </td>
                      <td className="px-3 py-3 font-mono text-[#D4D4D4] tabular-nums">
                        {formatAttendanceTime(record.clockOutIso)}
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-white tabular-nums">
                        {formatMinutesToDuration(metrics.workingMinutes)}
                      </td>
                      <td className="px-3 py-3 text-[#A3A3A3]">
                        {getStaffAttendanceMethodLabel(record.verifiedMethod)}
                      </td>
                      <td className="px-3 py-3 space-x-1">
                        {metrics.isLate && (
                          <span className="rounded border border-[#613E0E] bg-[#241606] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#FCD34D]">
                            Late +{metrics.lateMinutes}m
                          </span>
                        )}
                        {metrics.isEarlyDeparture && (
                          <span className="rounded border border-[#613E0E] bg-[#241606] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#FCD34D]">
                            Early Out -{metrics.earlyDepartureMinutes}m
                          </span>
                        )}
                        {metrics.isIncompleteCheckout && (
                          <span className="rounded border border-[#5C1A20] bg-[#210B0D] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#FCA5A5]">
                            Missed Check-Out
                          </span>
                        )}
                        {record.isCorrected && (
                          <span className="text-[10px] text-[#93C5FD] tabular-nums">
                            Orig: {formatAttendanceTime(record.originalClockInIso)} /{' '}
                            {formatAttendanceTime(record.originalClockOutIso)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {record.staffId === currentStaffUid && (
                          <button
                            type="button"
                            onClick={() => openCorrectionForRecord(record)}
                            className="rounded border border-[#303030] bg-[#101010] px-2.5 py-1 text-[10px] font-semibold uppercase text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer"
                          >
                            Correction
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {historySummary.dailyRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#8C8C8C]">
                        No attendance records found in this date range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {historyView === 'weekly' && (
              <table className="w-full text-left text-xs min-w-[540px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-3">Week</th>
                    <th className="px-3 py-3">Present Days</th>
                    <th className="px-3 py-3">Late Arrivals</th>
                    <th className="px-3 py-3">Missed Check-Outs</th>
                    <th className="px-4 py-3 text-right">Total Working Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {historySummary.weeklySummaries.map((w) => (
                    <tr key={w.weekLabel}>
                      <td className="px-4 py-3 font-semibold text-white">{w.weekLabel}</td>
                      <td className="px-3 py-3 tabular-nums">{w.presentDays}</td>
                      <td className="px-3 py-3 tabular-nums">{w.lateCount}</td>
                      <td className="px-3 py-3 tabular-nums">{w.missedCheckouts}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-white tabular-nums">
                        {formatMinutesToDuration(w.totalWorkingMinutes)}
                      </td>
                    </tr>
                  ))}
                  {historySummary.weeklySummaries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#8C8C8C]">
                        No weekly attendance summaries in this range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {historyView === 'monthly' && (
              <table className="w-full text-left text-xs min-w-[540px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-3 py-3">Present Days</th>
                    <th className="px-3 py-3">Late Arrivals</th>
                    <th className="px-3 py-3">Missed Check-Outs</th>
                    <th className="px-4 py-3 text-right">Total Working Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {historySummary.monthlySummaries.map((m) => (
                    <tr key={m.monthKey}>
                      <td className="px-4 py-3 font-semibold text-white">{m.monthLabel}</td>
                      <td className="px-3 py-3 tabular-nums">{m.presentDays}</td>
                      <td className="px-3 py-3 tabular-nums">{m.lateCount}</td>
                      <td className="px-3 py-3 tabular-nums">{m.missedCheckouts}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-white tabular-nums">
                        {formatMinutesToDuration(m.totalWorkingMinutes)}
                      </td>
                    </tr>
                  ))}
                  {historySummary.monthlySummaries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#8C8C8C]">
                        No monthly attendance summaries in this range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REPORTS & CSV EXPORT */}
      {activeTab === 'reports' && canViewTeam && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['staff_wise', 'Staff-Wise'],
                    ['daily', 'Daily'],
                    ['weekly', 'Weekly'],
                    ['monthly', 'Monthly'],
                    ['late_arrivals', 'Late Arrivals'],
                    ['working_hours', 'Working Hours'],
                    ['absences', 'Absences'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setReportType(id)}
                    className={`rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                      reportType === id
                        ? 'bg-[#DC2626] text-white'
                        : 'border border-[#2B2B2B] bg-[#101010] text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {canExportReports && (
                <button
                  type="button"
                  onClick={handleExportActiveReportCsv}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3.5 py-1.5 text-xs font-bold uppercase text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-end gap-3 border-t border-[#2B2B2B] pt-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  From
                </label>
                <input
                  type="date"
                  value={reportStartDate}
                  onChange={(e) => setReportStartDate(e.target.value)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  To
                </label>
                <input
                  type="date"
                  value={reportEndDate}
                  onChange={(e) => setReportEndDate(e.target.value)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                />
              </div>
              <div className="space-y-1 min-w-[190px]">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Filter Staff
                </label>
                <select
                  value={reportStaffFilter}
                  onChange={(e) => setReportStaffFilter(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                >
                  <option value="all">All Active Staff</option>
                  {activeRoster.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.displayName} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#303030] bg-[#181818] overflow-x-auto">
            {reportType === 'daily' && (
              <table className="w-full text-left text-xs min-w-[580px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-3 py-3">Present Staff</th>
                    <th className="px-3 py-3">Total Punches</th>
                    <th className="px-3 py-3">Late Arrivals</th>
                    <th className="px-3 py-3">Incomplete</th>
                    <th className="px-4 py-3 text-right">Total Working Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {dailyReportRows.map((d) => (
                    <tr key={d.dateIso}>
                      <td className="px-4 py-3 font-mono font-semibold text-white tabular-nums">{d.dateIso}</td>
                      <td className="px-3 py-3 tabular-nums">{d.staffIds.size}</td>
                      <td className="px-3 py-3 tabular-nums">{d.punches}</td>
                      <td className="px-3 py-3 tabular-nums text-[#FCD34D]">{d.lateCount}</td>
                      <td className="px-3 py-3 tabular-nums text-[#FCA5A5]">{d.incompleteCount}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-white tabular-nums">
                        {formatMinutesToDuration(d.totalWorkingMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportType === 'weekly' && (
              <table className="w-full text-left text-xs min-w-[580px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-3">Week</th>
                    <th className="px-3 py-3">Active Staff</th>
                    <th className="px-3 py-3">Total Shifts</th>
                    <th className="px-3 py-3">Late</th>
                    <th className="px-3 py-3">Incomplete</th>
                    <th className="px-4 py-3 text-right">Total Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {weeklyReportRows.map((w) => (
                    <tr key={w.weekLabel}>
                      <td className="px-4 py-3 font-semibold text-white">{w.weekLabel}</td>
                      <td className="px-3 py-3 tabular-nums">{w.staffIds.size}</td>
                      <td className="px-3 py-3 tabular-nums">{w.shifts}</td>
                      <td className="px-3 py-3 tabular-nums text-[#FCD34D]">{w.lateCount}</td>
                      <td className="px-3 py-3 tabular-nums text-[#FCA5A5]">{w.incompleteCount}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-white tabular-nums">
                        {formatMinutesToDuration(w.totalWorkingMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportType === 'monthly' && (
              <table className="w-full text-left text-xs min-w-[580px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-3 py-3">Active Staff</th>
                    <th className="px-3 py-3">Total Shifts</th>
                    <th className="px-3 py-3">Late</th>
                    <th className="px-3 py-3">Incomplete</th>
                    <th className="px-4 py-3 text-right">Total Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {monthlyReportRows.map((m) => (
                    <tr key={m.monthKey}>
                      <td className="px-4 py-3 font-mono font-semibold text-white tabular-nums">{m.monthKey}</td>
                      <td className="px-3 py-3 tabular-nums">{m.staffIds.size}</td>
                      <td className="px-3 py-3 tabular-nums">{m.shifts}</td>
                      <td className="px-3 py-3 tabular-nums text-[#FCD34D]">{m.lateCount}</td>
                      <td className="px-3 py-3 tabular-nums text-[#FCA5A5]">{m.incompleteCount}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-white tabular-nums">
                        {formatMinutesToDuration(m.totalWorkingMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportType === 'late_arrivals' && (
              <table className="w-full text-left text-xs min-w-[620px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-3 py-3">Staff Member</th>
                    <th className="px-3 py-3">Check-In</th>
                    <th className="px-3 py-3">Reporting</th>
                    <th className="px-3 py-3">Late By</th>
                    <th className="px-4 py-3">Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {lateReportRows.map(({ r, m }) => (
                    <tr key={r.recordId}>
                      <td className="px-4 py-3 font-mono text-white tabular-nums">{m.dateIso}</td>
                      <td className="px-3 py-3 font-semibold text-white">{r.staffName}</td>
                      <td className="px-3 py-3 font-mono tabular-nums">{formatAttendanceTime(r.clockInIso)}</td>
                      <td className="px-3 py-3 font-mono text-[#A3A3A3] tabular-nums">{settings.reportingTime}</td>
                      <td className="px-3 py-3 font-mono font-bold text-[#FCD34D] tabular-nums">+{m.lateMinutes}m</td>
                      <td className="px-4 py-3 text-[#A3A3A3]">{getStaffAttendanceMethodLabel(r.verifiedMethod)}</td>
                    </tr>
                  ))}
                  {lateReportRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#8C8C8C]">
                        No late arrivals in this date range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {(reportType === 'staff_wise' ||
              reportType === 'working_hours' ||
              reportType === 'absences') && (
              <table className="w-full text-left text-xs min-w-[740px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-3">Staff Name</th>
                    <th className="px-3 py-3">Expected</th>
                    <th className="px-3 py-3">Present</th>
                    <th className="px-3 py-3">Absent</th>
                    <th className="px-3 py-3">Attendance %</th>
                    <th className="px-3 py-3">Late</th>
                    <th className="px-3 py-3">Early Out</th>
                    <th className="px-3 py-3">Missed Out</th>
                    <th className="px-3 py-3">Total Hours</th>
                    <th className="px-4 py-3 text-right">Avg / Day</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {staffWiseSummaries.map((s) => (
                    <tr key={s.staffUid}>
                      <td className="px-4 py-3 font-semibold text-white">{s.staffName}</td>
                      <td className="px-3 py-3 tabular-nums">{s.expectedWorkingDays}</td>
                      <td className="px-3 py-3 tabular-nums text-[#6EE7B7]">{s.presentDays}</td>
                      <td className="px-3 py-3 tabular-nums text-[#FCA5A5]">{s.absentDays}</td>
                      <td className="px-3 py-3 font-mono font-bold text-white tabular-nums">
                        {s.attendancePercentage}%
                      </td>
                      <td className="px-3 py-3 tabular-nums text-[#FCD34D]">{s.lateArrivals}</td>
                      <td className="px-3 py-3 tabular-nums">{s.earlyDepartures}</td>
                      <td className="px-3 py-3 tabular-nums text-[#FCA5A5]">{s.missedCheckouts}</td>
                      <td className="px-3 py-3 font-mono font-semibold text-white tabular-nums">
                        {formatMinutesToDuration(s.totalWorkingMinutes)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#D4D4D4] tabular-nums">
                        {formatMinutesToDuration(s.averageWorkingMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CORRECTIONS & AUDIT HISTORY */}
      {activeTab === 'corrections' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Request Form */}
            {(settings.allowStaffCorrectionRequests || isOwner) && (
              <form
                onSubmit={(e) => void handleSubmitCorrection(e)}
                className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-5 space-y-3.5"
              >
                <div className="border-b border-[#2B2B2B] pb-3">
                  <h3 className="font-display text-sm font-bold uppercase text-white">
                    Request Attendance Correction
                  </h3>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                    Original attendance timestamps are permanently preserved when a request is approved.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={corrDateIso}
                      onChange={(e) => setCorrDateIso(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                      Correction Type
                    </label>
                    <select
                      value={corrType}
                      onChange={(e) =>
                        setCorrType(e.target.value as StaffAttendanceCorrectionType)
                      }
                      className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                    >
                      <option value="missed_checkout">Missed Check-Out</option>
                      <option value="missed_checkin">Missed Check-In</option>
                      <option value="time_adjustment">Time Adjustment</option>
                      <option value="late_excuse">Late Arrival Excuse</option>
                      <option value="status_correction">Status Correction</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                    Link Existing Shift (Optional)
                  </label>
                  <select
                    value={corrRecordId}
                    onChange={(e) => setCorrRecordId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                  >
                    <option value="">Create / Match by Date</option>
                    {myRecords.slice(0, 15).map((r) => (
                      <option key={r.recordId} value={r.recordId}>
                        {getDutyRecordDateIso(r, timezone)} · In {formatAttendanceTime(r.clockInIso)} (
                        {r.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                      Requested Check-In
                    </label>
                    <input
                      type="datetime-local"
                      value={corrInLocal}
                      onChange={(e) => setCorrInLocal(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                      Requested Check-Out
                    </label>
                    <input
                      type="datetime-local"
                      value={corrOutLocal}
                      onChange={(e) => setCorrOutLocal(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                    Reason {settings.requireCorrectionReason ? '(Required)' : '(Optional)'}
                  </label>
                  <textarea
                    rows={3}
                    required={settings.requireCorrectionReason}
                    value={corrReason}
                    onChange={(e) => setCorrReason(e.target.value)}
                    placeholder="Explain what happened and exact departure/arrival time..."
                    className="w-full rounded-lg border border-[#303030] bg-[#101010] p-2.5 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-xs font-bold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Submitting...' : 'Submit Correction Request'}
                </button>
              </form>
            )}

            {/* Approval Queue & Requests */}
            <div
              className={`${
                settings.allowStaffCorrectionRequests || isOwner ? 'lg:col-span-7' : 'lg:col-span-12'
              } rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-5 space-y-4`}
            >
              <div className="flex items-center justify-between border-b border-[#2B2B2B] pb-3">
                <h3 className="font-display text-sm font-bold uppercase text-white">
                  {canApproveCorrections
                    ? `Correction Requests Queue (${staffAttendanceCorrections.length})`
                    : `My Correction Requests (${staffAttendanceCorrections.length})`}
                </h3>
                {pendingCorrections.length > 0 && (
                  <span className="rounded border border-[#613E0E] bg-[#241606] px-2 py-0.5 text-[10px] font-bold uppercase text-[#FCD34D] tabular-nums">
                    {pendingCorrections.length} Pending
                  </span>
                )}
              </div>

              {staffAttendanceCorrections.length === 0 ? (
                <p className="text-xs text-[#8C8C8C]">
                  No correction requests submitted yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {staffAttendanceCorrections.map((req) => (
                    <div
                      key={req.correctionId}
                      className="rounded-lg border border-[#2B2B2B] bg-[#101010] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-white">
                            {req.staffName} · {getCorrectionTypeLabel(req.requestType)}
                          </p>
                          <p className="text-[11px] text-[#A3A3A3] tabular-nums">
                            Date: {req.attendanceDateIso}
                            {req.requestedClockInIso
                              ? ` · Req In ${formatAttendanceTime(req.requestedClockInIso)}`
                              : ''}
                            {req.requestedClockOutIso
                              ? ` · Req Out ${formatAttendanceTime(req.requestedClockOutIso)}`
                              : ''}
                          </p>
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            req.status === 'approved'
                              ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                              : req.status === 'rejected'
                              ? 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]'
                              : 'border-[#613E0E] bg-[#241606] text-[#FCD34D]'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>

                      <p className="text-[#D4D4D4]">{req.reason}</p>
                      {req.reviewNote && (
                        <p className="text-[11px] text-[#93C5FD]">
                          Reviewer Note ({req.reviewedByName}): {req.reviewNote}
                        </p>
                      )}

                      {req.status === 'pending' && canApproveCorrections && (
                        <div className="border-t border-[#222222] pt-2.5 space-y-2">
                          {reviewingId === req.correctionId ? (
                            <div className="space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="datetime-local"
                                  value={reviewOverrideIn}
                                  onChange={(e) => setReviewOverrideIn(e.target.value)}
                                  placeholder="Optional override Check-In"
                                  className="h-8 rounded border border-[#303030] bg-[#181818] px-2 text-xs text-white"
                                />
                                <input
                                  type="datetime-local"
                                  value={reviewOverrideOut}
                                  onChange={(e) => setReviewOverrideOut(e.target.value)}
                                  placeholder="Optional override Check-Out"
                                  className="h-8 rounded border border-[#303030] bg-[#181818] px-2 text-xs text-white"
                                />
                              </div>
                              <input
                                type="text"
                                value={reviewNote}
                                onChange={(e) => setReviewNote(e.target.value)}
                                placeholder="Reviewer remark (saved to audit log)..."
                                className="h-8 w-full rounded border border-[#303030] bg-[#181818] px-2.5 text-xs text-white"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReviewCorrection(req.correctionId, 'approved')
                                  }
                                  className="rounded border border-[#164E35] bg-[#0B2218] px-3 py-1 text-[11px] font-bold uppercase text-[#6EE7B7] cursor-pointer"
                                >
                                  Confirm Approval
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReviewCorrection(req.correctionId, 'rejected')
                                  }
                                  className="rounded border border-[#5C1A20] bg-[#210B0D] px-3 py-1 text-[11px] font-bold uppercase text-[#FCA5A5] cursor-pointer"
                                >
                                  Reject Request
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReviewingId(null)}
                                  className="rounded border border-[#303030] bg-[#181818] px-3 py-1 text-[11px] uppercase text-[#A3A3A3] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingId(req.correctionId);
                                setReviewOverrideIn(toLocalDatetimeInput(req.requestedClockInIso));
                                setReviewOverrideOut(toLocalDatetimeInput(req.requestedClockOutIso));
                                setReviewNote('');
                              }}
                              className="rounded border border-[#303030] bg-[#181818] px-3 py-1 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                            >
                              Review &amp; Decide
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Permanent Audit Trail */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] overflow-hidden">
            <div className="border-b border-[#2B2B2B] px-4 sm:px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold uppercase text-white">
                Permanent Attendance Audit Trail ({staffAttendanceAudit.length})
              </h3>
              <span className="text-[11px] text-[#8C8C8C]">Append-only record of punches &amp; edits</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-3 py-2.5">Action</th>
                    <th className="px-3 py-2.5">Staff Member</th>
                    <th className="px-3 py-2.5">Recorded By</th>
                    <th className="px-3 py-2.5">Before &rarr; After</th>
                    <th className="px-4 py-2.5">Reason / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]">
                  {staffAttendanceAudit.slice(0, 60).map((aud) => (
                    <tr key={aud.auditId} className="hover:bg-[#1E1E1E]">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[#A3A3A3] tabular-nums whitespace-nowrap">
                        {aud.createdAtIso.slice(0, 10)} {formatAttendanceTime(aud.createdAtIso)}
                      </td>
                      <td className="px-3 py-2.5 font-semibold uppercase text-white">
                        {aud.action.replace(/_/g, ' ')}
                      </td>
                      <td className="px-3 py-2.5 text-white">{aud.staffName}</td>
                      <td className="px-3 py-2.5 text-[#D4D4D4]">
                        {aud.performedByName} ({aud.performedByRole})
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-[#A3A3A3] tabular-nums">
                        {aud.beforeClockInIso || aud.beforeClockOutIso
                          ? `${formatAttendanceTime(aud.beforeClockInIso)}–${formatAttendanceTime(
                              aud.beforeClockOutIso
                            )} -> `
                          : ''}
                        {aud.afterClockInIso || aud.afterClockOutIso
                          ? `${formatAttendanceTime(aud.afterClockInIso)}–${formatAttendanceTime(
                              aud.afterClockOutIso
                            )}`
                          : aud.afterStatus || 'Recorded'}
                      </td>
                      <td className="px-4 py-2.5 text-[#D4D4D4]">{aud.reason || '—'}</td>
                    </tr>
                  ))}
                  {staffAttendanceAudit.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#8C8C8C]">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ATTENDANCE SETTINGS (OWNER ONLY) */}
      {activeTab === 'settings' && isOwner && (
        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div className="border-b border-[#2B2B2B] pb-3">
              <h3 className="font-display text-base font-bold uppercase text-white">
                Owner Attendance Policy &amp; Shift Thresholds
              </h3>
              <p className="text-xs text-[#A3A3A3] mt-0.5">
                Configure reporting baseline, gym hours, lateness tolerance, and permitted check-in methods.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Reporting Time
                </label>
                <input
                  type="time"
                  value={draftSettings.reportingTime}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, reportingTime: e.target.value }))
                  }
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Gym Open Time
                </label>
                <input
                  type="time"
                  value={draftSettings.operatingStartTime}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      operatingStartTime: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Gym Close Time
                </label>
                <input
                  type="time"
                  value={draftSettings.operatingEndTime}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, operatingEndTime: e.target.value }))
                  }
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Late Threshold (Minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={draftSettings.lateThresholdMinutes}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      lateThresholdMinutes: Number(e.target.value) || 0,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Expected Shift (Minutes)
                </label>
                <input
                  type="number"
                  min={60}
                  max={960}
                  value={draftSettings.expectedWorkingMinutes}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      expectedWorkingMinutes: Number(e.target.value) || 480,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Missed Out After (Hours)
                </label>
                <input
                  type="number"
                  min={6}
                  max={24}
                  value={draftSettings.autoMarkMissedCheckoutHours}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      autoMarkMissedCheckoutHours: Number(e.target.value) || 14,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-[#2B2B2B] pt-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                Correction Policy &amp; Permitted Attendance Methods
              </p>
              <label className="flex items-center gap-2.5 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.allowStaffCorrectionRequests}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      allowStaffCorrectionRequests: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#DC2626]"
                />
                <span>Allow staff to submit attendance correction requests</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.requireCorrectionReason}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      requireCorrectionReason: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#DC2626]"
                />
                <span>Require mandatory written reason on correction requests</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                {(
                  [
                    ['qr_common', 'Common Entrance QR'],
                    ['self_portal', 'Staff Portal Punch'],
                    ['desk_manual', 'Supervisor Desk Entry'],
                  ] as const
                ).map(([mId, label]) => {
                  const checked = draftSettings.permittedMethods.includes(mId);
                  return (
                    <label
                      key={mId}
                      className="flex items-center gap-2 rounded-lg border border-[#303030] bg-[#101010] px-3 py-2 text-xs text-white cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setDraftSettings((prev) => {
                            const next = e.target.checked
                              ? Array.from(new Set([...prev.permittedMethods, mId]))
                              : prev.permittedMethods.filter((x) => x !== mId);
                            return {
                              ...prev,
                              permittedMethods:
                                next.length > 0 ? next : ['qr_common'],
                            };
                          });
                        }}
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-5 text-xs font-bold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Attendance Settings'}
            </button>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3.5">
            <div className="border-b border-[#2B2B2B] pb-3">
              <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#EF4444]" />
                <span>Manager Attendance Permissions</span>
              </h3>
              <p className="text-xs text-[#A3A3A3] mt-0.5">
                Assign exact staff attendance capabilities granted to the Manager role.
              </p>
            </div>

            {(
              [
                [
                  'viewStaffAttendance',
                  'View Team Staff Attendance',
                  'View daily dashboard team summary, directory, and individual histories.',
                ],
                [
                  'manageStaffAttendance',
                  'Manage & Adjust Staff Shifts',
                  'Manually check staff in/out or correct timestamps with audit trail.',
                ],
                [
                  'approveStaffAttendanceCorrections',
                  'Approve Correction Requests',
                  'Approve or reject staff attendance correction requests.',
                ],
                [
                  'exportStaffAttendanceReports',
                  'Export Attendance Reports (CSV)',
                  'Download Daily, Weekly, Monthly, and Staff-Wise CSV reports.',
                ],
              ] as const
            ).map(([key, title, desc]) => (
              <label
                key={key}
                className="flex items-start justify-between gap-3 rounded-lg border border-[#2B2B2B] bg-[#101010] p-3 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-semibold text-white">{title}</p>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">{desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={draftManagerAttendancePerms[key]}
                  onChange={(e) =>
                    setDraftManagerAttendancePerms((prev) => ({
                      ...prev,
                      [key]: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 accent-[#DC2626] shrink-0"
                />
              </label>
            ))}
          </div>
        </form>
      )}

      {/* Supervisor Adjustment Modal */}
      {adjustRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSubmitAdjustment(e)}
            className="w-full max-w-md rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#2B2B2B] pb-3">
              <div>
                <h3 className="font-display text-sm font-bold uppercase text-white">
                  Adjust Attendance · {adjustRecord.staffName}
                </h3>
                <p className="text-[11px] text-[#FCD34D]">
                  Original timestamps are preserved in history and audit logs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustRecord(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                Shift Status
              </label>
              <select
                value={adjustStatus}
                onChange={(e) =>
                  setAdjustStatus(
                    e.target.value as 'on_duty' | 'completed' | 'missed_checkout'
                  )
                }
                className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
              >
                <option value="on_duty">On Duty (Checked In)</option>
                <option value="completed">Completed (Checked Out)</option>
                <option value="missed_checkout">Missed Check-Out</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Check-In Time
                </label>
                <input
                  type="datetime-local"
                  value={adjustClockIn}
                  onChange={(e) => setAdjustClockIn(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Check-Out Time
                </label>
                <input
                  type="datetime-local"
                  value={adjustClockOut}
                  onChange={(e) => setAdjustClockOut(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                Shift Note
              </label>
              <input
                type="text"
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                Audit Reason (Required)
              </label>
              <textarea
                rows={2}
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Reason for adjusting this attendance record..."
                className="w-full rounded-lg border border-[#303030] bg-[#101010] p-2.5 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustRecord(null)}
                className="rounded-lg border border-[#303030] bg-[#101010] px-4 py-2 text-xs font-semibold uppercase text-[#D4D4D4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-xs font-bold uppercase text-white cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Optional Common QR Scanner Modal */}
      <OptionalQrScannerModal
        isOpen={scannerModalOpen}
        onClose={() => setScannerModalOpen(false)}
        currentStaffUid={currentStaffUid}
        currentStaffName={currentStaffName}
        isStaffOnDuty={Boolean(myActiveShift)}
        onStaffCheckIn={onStaffCheckIn}
        onStaffCheckOut={onStaffCheckOut}
        members={members}
        onOpenMemberProfile={onOpenMemberProfile}
        onSetStatus={onSetStatus}
        onSetError={onSetError}
      />
    </div>
  );
};
