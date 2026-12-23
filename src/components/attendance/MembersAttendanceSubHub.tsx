/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  History,
  LogOut,
  Search,
  ShieldAlert,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import type {
  AttendanceAuditRecord,
  AttendanceCheckInMethod,
  AttendanceRecord,
  AttendanceStatus,
} from '../../types/platform';
import type { MemberDirectoryRow } from '../../modules/staff/types/staffPortal';
import {
  addDaysToIsoDateClient,
  DEFAULT_GYM_TIMEZONE,
  formatAttendanceMethodLabel,
  formatIsoDateInTimezoneClient,
  formatVisitDurationMinutes,
  getShortMethodBadgeLabel,
  isAttendanceSessionIncomplete,
  isQrAttendanceMethod,
} from '../../lib/membershipLifecycleService';
import {
  computeAttendanceInsights,
  computeMemberVisitSummaries,
  filterAttendanceRecordsByDateRange,
  getAttendanceRecordDateIso,
  summarizeDailyAttendance,
  summarizeMonthlyAttendance,
  summarizeWeeklyAttendance,
} from '../../lib/attendanceAnalytics';
import { ConfirmActionModal } from './ConfirmActionModal';
import { FastMemberLookupPanel } from './FastMemberLookupPanel';
import {
  AnimatedStatNumber,
  GR_EASE,
  GR_TIMING,
  MotionAlertBanner,
  MotionButton,
  MotionModalShell,
  MotionPageSection,
} from '../ui/MotionPrimitives';

export type MembersAttendanceTabId = 'live' | 'history' | 'exceptions' | 'analytics';

interface MembersAttendanceSubHubProps {
  mode: MembersAttendanceTabId;
  members: MemberDirectoryRow[];
  attendanceRecords: AttendanceRecord[];
  attendanceAuditLogs: AttendanceAuditRecord[];
  canManageAttendance: boolean;
  canCorrectAttendance: boolean;
  canViewAnalytics: boolean;
  canExportCsv: boolean;
  incompleteThresholdHours?: number;
  onCheckIn: (memberUid: string, method: 'front_desk') => Promise<{ allowed: boolean; message: string } | void>;
  onDepart: (memberUid: string, recordId?: string) => Promise<{ success: boolean; error?: string } | void>;
  onCorrectAttendance?: (input: {
    recordId: string;
    checkInMethod?: AttendanceCheckInMethod;
    status?: AttendanceStatus;
    checkInAtIso?: string;
    departureAtIso?: string;
    notes?: string;
    correctionReason: string;
  }) => Promise<{ ok: boolean } | void>;
  onOpenMemberProfile: (memberUid: string) => void;
}

type HistoryRangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'all' | 'custom';

function getInitials(name?: string): string {
  const parts = (name || 'M').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'M').slice(0, 2).toUpperCase();
}

function toDatetimeLocal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const MembersAttendanceSubHub: React.FC<MembersAttendanceSubHubProps> = ({
  mode,
  members,
  attendanceRecords,
  attendanceAuditLogs,
  canManageAttendance,
  canCorrectAttendance,
  canViewAnalytics,
  canExportCsv,
  incompleteThresholdHours = 4,
  onCheckIn,
  onDepart,
  onCorrectAttendance,
  onOpenMemberProfile,
}) => {
  const prefersReduced = useReducedMotion();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (mode !== 'live' && mode !== 'exceptions') return;
    const id = window.setInterval(() => setTick((n) => n + 1), 30000);
    return () => window.clearInterval(id);
  }, [mode]);

  const memberByUid = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);
  const todayIso = useMemo(() => formatIsoDateInTimezoneClient(Date.now(), DEFAULT_GYM_TIMEZONE), []);

  // Depart Confirmation State
  const [confirmDepartRec, setConfirmDepartRec] = useState<AttendanceRecord | null>(null);
  const [departBusyId, setDepartBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // History Filters
  const [rangePreset, setRangePreset] = useState<HistoryRangePreset>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | 'qr' | 'staff' | 'online'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed' | 'incomplete'>('all');

  // Analytics Scope
  const [analyticsScope, setAnalyticsScope] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [analyticsRange, setAnalyticsRange] = useState<'7d' | '30d' | 'all'>('30d');

  // Manual Correction Modal
  const [editingRec, setEditingRec] = useState<AttendanceRecord | null>(null);
  const [editMethod, setEditMethod] = useState<AttendanceCheckInMethod>('front_desk');
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('checked_out');
  const [editCheckIn, setEditCheckIn] = useState('');
  const [editDeparture, setEditDeparture] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const openCorrectionModal = (rec: AttendanceRecord) => {
    setEditingRec(rec);
    setEditMethod(rec.checkInMethod || 'front_desk');
    setEditStatus(rec.status || 'checked_out');
    setEditCheckIn(toDatetimeLocal(rec.checkInAtIso || rec.createdAtIso));
    setEditDeparture(toDatetimeLocal(rec.departureAtIso || new Date().toISOString()));
    setEditReason('');
    setEditNotes(rec.notes || '');
    setEditError('');
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRec || !onCorrectAttendance || editBusy) return;
    if (editReason.trim().length < 3) {
      setEditError('Please enter a mandatory correction reason (at least 3 characters).');
      return;
    }
    setEditError('');
    setEditBusy(true);
    try {
      const res = await onCorrectAttendance({
        recordId: editingRec.recordId,
        checkInMethod: editMethod,
        status: editStatus,
        checkInAtIso: editCheckIn ? new Date(editCheckIn).toISOString() : undefined,
        departureAtIso:
          editStatus === 'checked_out' && editDeparture
            ? new Date(editDeparture).toISOString()
            : undefined,
        notes: editNotes.trim(),
        correctionReason: editReason.trim(),
      });
      if (res && res.ok === false) {
        setEditError('Could not save attendance correction. Please verify timestamps and permissions.');
        return;
      }
      setFeedback({ type: 'ok', text: `Attendance updated for ${editingRec.memberName} and logged in the audit trail.` });
      setEditingRec(null);
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmedDepart = async () => {
    if (!confirmDepartRec) return;
    setDepartBusyId(confirmDepartRec.recordId);
    setFeedback(null);
    try {
      const res = await onDepart(confirmDepartRec.uid, confirmDepartRec.recordId);
      if (res && !res.success) {
        setFeedback({ type: 'err', text: res.error || 'Could not record departure.' });
      } else {
        setFeedback({ type: 'ok', text: `${confirmDepartRec.memberName} checked out.` });
      }
    } finally {
      setDepartBusyId(null);
      setConfirmDepartRec(null);
    }
  };

  // Live Active Records
  const liveSessions = useMemo(() => {
    return attendanceRecords
      .filter((r) => r.status === 'checked_in' && !r.departureAtIso)
      .sort((a, b) => (b.checkInAtIso || b.createdAtIso).localeCompare(a.checkInAtIso || a.createdAtIso));
  }, [attendanceRecords]);

  const incompleteSessions = useMemo(() => {
    return liveSessions.filter((r) => isAttendanceSessionIncomplete(r, incompleteThresholdHours));
  }, [liveSessions, incompleteThresholdHours]);

  const todayVisitsCount = useMemo(() => {
    return attendanceRecords.filter((r) => getAttendanceRecordDateIso(r, DEFAULT_GYM_TIMEZONE) === todayIso).length;
  }, [attendanceRecords, todayIso]);

  // History Filtered Records
  const historyBounds = useMemo(() => {
    switch (rangePreset) {
      case 'today':
        return { fromIso: todayIso, toIso: todayIso };
      case 'yesterday': {
        const y = addDaysToIsoDateClient(todayIso, -1);
        return { fromIso: y, toIso: y };
      }
      case '7d':
        return { fromIso: addDaysToIsoDateClient(todayIso, -6), toIso: todayIso };
      case '30d':
        return { fromIso: addDaysToIsoDateClient(todayIso, -29), toIso: todayIso };
      case 'custom':
        return { fromIso: customFrom || undefined, toIso: customTo || undefined };
      case 'all':
      default:
        return {};
    }
  }, [rangePreset, todayIso, customFrom, customTo]);

  const filteredHistory = useMemo(() => {
    const dated = filterAttendanceRecordsByDateRange(
      attendanceRecords,
      historyBounds.fromIso,
      historyBounds.toIso,
      DEFAULT_GYM_TIMEZONE
    );
    const q = historySearch.trim().toLowerCase();
    return dated
      .filter((r) => {
        if (q) {
          const member = memberByUid.get(r.uid);
          const hit =
            r.memberName.toLowerCase().includes(q) ||
            r.uid.toLowerCase().includes(q) ||
            Boolean(member?.phone && member.phone.toLowerCase().includes(q));
          if (!hit) return false;
        }
        if (methodFilter === 'qr' && !isQrAttendanceMethod(r.checkInMethod)) return false;
        if (methodFilter === 'online' && r.checkInMethod !== 'online') return false;
        if (
          methodFilter === 'staff' &&
          r.checkInMethod !== 'front_desk' &&
          r.checkInMethod !== 'trainer_session'
        ) {
          return false;
        }
        const inc = isAttendanceSessionIncomplete(r, incompleteThresholdHours);
        const isActive = r.status === 'checked_in' && !r.departureAtIso;
        if (statusFilter === 'active' && (!isActive || inc)) return false;
        if (statusFilter === 'incomplete' && !inc) return false;
        if (statusFilter === 'completed' && isActive) return false;
        return true;
      })
      .sort((a, b) => (b.checkInAtIso || b.createdAtIso).localeCompare(a.checkInAtIso || a.createdAtIso));
  }, [attendanceRecords, historyBounds, historySearch, memberByUid, methodFilter, statusFilter, incompleteThresholdHours]);

  const handleExportCsv = () => {
    if (!filteredHistory.length) return;
    const headers = ['Date', 'Member Name', 'Member ID', 'Method', 'Check-In', 'Check-Out', 'Duration (min)', 'Status', 'Presence Verified', 'Notes'];
    const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredHistory.map((r) => {
      const inc = isAttendanceSessionIncomplete(r, incompleteThresholdHours);
      const statusLabel = r.status === 'checked_in' && !r.departureAtIso ? (inc ? 'Incomplete' : 'Active') : 'Completed';
      return [
        getAttendanceRecordDateIso(r, DEFAULT_GYM_TIMEZONE),
        r.memberName,
        r.uid,
        formatAttendanceMethodLabel(r.checkInMethod),
        r.checkInAtIso || r.createdAtIso,
        r.departureAtIso || '',
        r.durationMinutes ?? '',
        statusLabel,
        typeof r.presenceVerified === 'boolean' ? (r.presenceVerified ? 'Yes' : 'No') : '',
        r.notes || '',
      ]
        .map(escape)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gym-revolution-attendance-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Attempt exceptions from audit log
  const attemptEvents = useMemo(() => {
    return attendanceAuditLogs
      .filter((log) => log.action !== 'attendance_corrected')
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }, [attendanceAuditLogs]);

  const correctionLogs = useMemo(() => {
    return attendanceAuditLogs
      .filter((log) => log.action === 'attendance_corrected')
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }, [attendanceAuditLogs]);

  // Analytics data
  const analyticsBounds = useMemo(() => {
    if (analyticsRange === '7d') return { fromIso: addDaysToIsoDateClient(todayIso, -6), toIso: todayIso };
    if (analyticsRange === '30d') return { fromIso: addDaysToIsoDateClient(todayIso, -29), toIso: todayIso };
    return {};
  }, [analyticsRange, todayIso]);

  const insights = useMemo(() => {
    return computeAttendanceInsights({
      records: attendanceRecords,
      members,
      fromIso: analyticsBounds.fromIso,
      toIso: analyticsBounds.toIso,
      timezone: DEFAULT_GYM_TIMEZONE,
    });
  }, [attendanceRecords, members, analyticsBounds]);

  const visitSummaries = useMemo(() => {
    return computeMemberVisitSummaries({
      records: attendanceRecords,
      members,
      fromIso: analyticsBounds.fromIso,
      toIso: analyticsBounds.toIso,
      timezone: DEFAULT_GYM_TIMEZONE,
    });
  }, [attendanceRecords, members, analyticsBounds]);

  const trendSeries = useMemo(() => {
    const scoped = filterAttendanceRecordsByDateRange(
      attendanceRecords,
      analyticsBounds.fromIso,
      analyticsBounds.toIso,
      DEFAULT_GYM_TIMEZONE
    );
    if (analyticsScope === 'weekly') {
      return summarizeWeeklyAttendance(scoped, DEFAULT_GYM_TIMEZONE)
        .slice(0, 8)
        .reverse()
        .map((w) => ({ label: w.weekStartIso.slice(5), count: w.totalCheckIns, unique: w.uniqueMembers }));
    }
    if (analyticsScope === 'monthly') {
      return summarizeMonthlyAttendance(scoped, DEFAULT_GYM_TIMEZONE)
        .slice(0, 12)
        .reverse()
        .map((m) => ({ label: m.monthKey, count: m.totalCheckIns, unique: m.uniqueMembers }));
    }
    return summarizeDailyAttendance(scoped, DEFAULT_GYM_TIMEZONE)
      .slice(0, 14)
      .reverse()
      .map((d) => ({ label: d.dateIso.slice(5), count: d.totalCheckIns, unique: d.uniqueMembers }));
  }, [attendanceRecords, analyticsBounds, analyticsScope]);

  const maxTrendCount = Math.max(1, ...trendSeries.map((t) => t.count));
  const maxDayCount = Math.max(1, ...insights.busiestDays.map((d) => d.count));
  const maxHourCount = Math.max(1, ...insights.busiestHours.map((h) => h.count));

  return (
    <div className="space-y-5">
      <MotionAlertBanner
        visible={Boolean(feedback)}
        bannerKey={feedback ? `hub-fb-${feedback.type}-${feedback.text}` : 'hub-fb-none'}
        className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between gap-2 ${
          feedback?.type === 'ok'
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
            : 'border-red-500/35 bg-red-500/10 text-red-300'
        }`}
      >
        <span>{feedback?.text}</span>
        <button
          type="button"
          onClick={() => setFeedback(null)}
          className="opacity-70 hover:opacity-100 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </MotionAlertBanner>

      <AnimatePresence mode="wait" initial={false}>
      {/* ---------------- LIVE ATTENDANCE ---------------- */}
      {mode === 'live' && (
        <MotionPageSection sectionKey="attendance-mode-live" className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Currently Inside</p>
                <p className="text-2xl font-black text-white tabular-nums">
                  <AnimatedStatNumber value={liveSessions.length} />
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#E50914]/15 border border-[#E50914]/30 flex items-center justify-center text-[#E50914]">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Visits Today</p>
                <p className="text-2xl font-black text-white tabular-nums">
                  <AnimatedStatNumber value={todayVisitsCount} />
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Incomplete (&gt;{incompleteThresholdHours}h)</p>
                <p className="text-2xl font-black text-white tabular-nums">
                  <AnimatedStatNumber value={incompleteSessions.length} />
                </p>
              </div>
            </div>
          </div>

          <FastMemberLookupPanel
            members={members}
            attendanceRecords={attendanceRecords}
            canManageAttendance={canManageAttendance}
            incompleteThresholdHours={incompleteThresholdHours}
            title="Quick Check-In & Lookup"
            subtitle="Find a member by name, phone, or ID to check them in or confirm check-out."
            onCheckIn={onCheckIn}
            onDepart={onDepart}
            onOpenMemberProfile={onOpenMemberProfile}
          />

          <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Members Currently Inside ({liveSessions.length})</span>
              </h3>
              <span className="text-[11px] text-zinc-400">
                Active sessions stay open until checked out — never auto-closed.
              </span>
            </div>

            {liveSessions.length === 0 ? (
              <div className="rounded-xl bg-[#09090B] border border-dashed border-zinc-800 py-10 text-center space-y-1">
                <p className="text-sm font-bold text-white">No members currently checked in</p>
                <p className="text-xs text-zinc-400">Use the entrance QR or Fast Member Lookup above to check someone in.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                <AnimatePresence initial={false}>
                {liveSessions.map((rec) => {
                  const member = memberByUid.get(rec.uid);
                  const incomplete = isAttendanceSessionIncomplete(rec, incompleteThresholdHours);
                  const methodBadge = getShortMethodBadgeLabel(rec.checkInMethod);
                  return (
                    <motion.div
                      key={rec.recordId}
                      layout="position"
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                      whileHover={prefersReduced ? undefined : { y: -2 }}
                      transition={{ duration: GR_TIMING.base, ease: GR_EASE }}
                      className={`group rounded-xl border p-4 bg-[#09090B] flex flex-col gap-3 transition-colors ${
                        incomplete ? 'border-amber-500/45' : 'border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {member?.photoURL ? (
                          <img
                            src={member.photoURL}
                            alt={rec.memberName}
                            className="w-11 h-11 rounded-full object-cover border border-zinc-700 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-zinc-800 border border-zinc-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                            {getInitials(rec.memberName)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenMemberProfile(rec.uid)}
                            className="text-sm font-black text-white hover:text-[#E50914] transition-colors truncate block text-left"
                          >
                            {rec.memberName}
                          </button>
                          <p className="text-xs text-zinc-400 truncate">
                            {member?.planName || 'Member'}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                methodBadge === 'QR'
                                  ? 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                                  : methodBadge === 'Online'
                                  ? 'border-purple-500/35 bg-purple-500/10 text-purple-300'
                                  : 'border-zinc-600 bg-zinc-800 text-zinc-200'
                              }`}
                            >
                              {methodBadge}
                            </span>
                            {incomplete && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border border-amber-500/40 bg-amber-500/15 text-amber-300 inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Incomplete
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] rounded-lg bg-[#141417] border border-zinc-800/80 p-2.5">
                        <div>
                          <span className="text-zinc-500 block">Checked In</span>
                          <span className="text-white font-bold font-mono tabular-nums">
                            {new Date(rec.checkInAtIso || rec.createdAtIso).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Elapsed</span>
                          <span
                            className={`font-bold font-mono tabular-nums ${
                              incomplete ? 'text-amber-300' : 'text-emerald-400'
                            }`}
                          >
                            {formatVisitDurationMinutes(undefined, rec.checkInAtIso || rec.createdAtIso)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <MotionButton
                          type="button"
                          onClick={() => onOpenMemberProfile(rec.uid)}
                          className="flex-1 py-2 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-bold text-zinc-200 transition-colors cursor-pointer"
                        >
                          Profile
                        </MotionButton>
                        {canManageAttendance && (
                          <MotionButton
                            type="button"
                            disabled={departBusyId === rec.recordId}
                            onClick={() => setConfirmDepartRec(rec)}
                            className="flex-1 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 hover:bg-amber-500/25 text-amber-300 text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Check Out</span>
                          </MotionButton>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </div>
            )}
          </div>
        </MotionPageSection>
      )}

      {/* ---------------- ATTENDANCE HISTORY ---------------- */}
      {mode === 'history' && (
        <MotionPageSection sectionKey="attendance-mode-history" className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#E50914]" />
                <span>Attendance History ({filteredHistory.length})</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Unified log of both Entrance QR and Staff-assisted check-ins and departures.
              </p>
            </div>
            {canExportCsv && (
              <button
                type="button"
                disabled={filteredHistory.length === 0}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-700 bg-[#09090B] hover:border-[#E50914] text-xs font-bold uppercase tracking-wider text-white transition-colors disabled:opacity-40 self-start sm:self-auto"
              >
                <Download className="w-3.5 h-3.5 text-[#E50914]" />
                <span>Export CSV</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom' },
              ] as Array<{ id: HistoryRangePreset; label: string }>
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setRangePreset(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  rangePreset === btn.id
                    ? 'bg-[#E50914] border-[#E50914] text-white'
                    : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {rangePreset === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2 text-zinc-400">
                <span>From</span>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="rounded-lg bg-[#09090B] border border-zinc-700 px-3 py-1.5 text-white"
                />
              </label>
              <label className="flex items-center gap-2 text-zinc-400">
                <span>To</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="rounded-lg bg-[#09090B] border border-zinc-700 px-3 py-1.5 text-white"
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search member name, phone, or ID..."
                className="w-full rounded-xl bg-[#09090B] border border-zinc-800 pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
              />
            </div>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
              className="md:col-span-3 rounded-xl bg-[#09090B] border border-zinc-800 px-3 py-2 text-xs text-white focus:border-[#E50914] focus:outline-none"
            >
              <option value="all">All Methods</option>
              <option value="qr">Entrance QR</option>
              <option value="staff">Staff Recorded</option>
              <option value="online">Online Self Check-In</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="md:col-span-3 rounded-xl bg-[#09090B] border border-zinc-800 px-3 py-2 text-xs text-white focus:border-[#E50914] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active (Inside)</option>
              <option value="completed">Completed</option>
              <option value="incomplete">Incomplete (&gt;{incompleteThresholdHours}h)</option>
            </select>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="rounded-xl bg-[#09090B] border border-dashed border-zinc-800 py-10 text-center space-y-1">
              <p className="text-sm font-bold text-white">No attendance records match these filters</p>
              <p className="text-xs text-zinc-400">Adjust the date range or search criteria to see more records.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredHistory.slice(0, 80).map((rec) => {
                const member = memberByUid.get(rec.uid);
                const isActive = rec.status === 'checked_in' && !rec.departureAtIso;
                const incomplete = isAttendanceSessionIncomplete(rec, incompleteThresholdHours);
                const methodBadge = getShortMethodBadgeLabel(rec.checkInMethod);
                return (
                  <div
                    key={rec.recordId}
                    className={`rounded-xl border bg-[#09090B] p-4 space-y-2.5 ${
                      incomplete ? 'border-amber-500/40' : 'border-zinc-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {member?.photoURL ? (
                          <img
                            src={member.photoURL}
                            alt={rec.memberName}
                            className="w-9 h-9 rounded-full object-cover border border-zinc-700 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-zinc-800 border border-zinc-700 text-white font-black text-[11px] flex items-center justify-center shrink-0">
                            {getInitials(rec.memberName)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onOpenMemberProfile(rec.uid)}
                            className="text-xs font-black text-white hover:text-[#E50914] truncate block text-left"
                          >
                            {rec.memberName}
                          </button>
                          <p className="text-[11px] text-zinc-500 tabular-nums">
                            {getAttendanceRecordDateIso(rec, DEFAULT_GYM_TIMEZONE)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            methodBadge === 'QR'
                              ? 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                              : methodBadge === 'Online'
                              ? 'border-purple-500/35 bg-purple-500/10 text-purple-300'
                              : 'border-zinc-600 bg-zinc-800 text-zinc-200'
                          }`}
                        >
                          {methodBadge}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            incomplete
                              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                              : isActive
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                          }`}
                        >
                          {incomplete ? 'Incomplete' : isActive ? 'Active' : 'Completed'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300 border-t border-zinc-800/80 pt-2">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3 h-3 text-zinc-500" />
                        In:{' '}
                        {new Date(rec.checkInAtIso || rec.createdAtIso).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {' · Out: '}
                        {rec.departureAtIso
                          ? new Date(rec.departureAtIso).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </span>
                      <span className="font-bold text-zinc-200 tabular-nums">
                        {formatVisitDurationMinutes(
                          rec.durationMinutes,
                          isActive ? rec.checkInAtIso || rec.createdAtIso : undefined
                        )}
                      </span>
                    </div>

                    {(canManageAttendance && isActive) || (canCorrectAttendance && onCorrectAttendance) ? (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        {canManageAttendance && isActive && (
                          <button
                            type="button"
                            onClick={() => setConfirmDepartRec(rec)}
                            className="px-2.5 py-1 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-300 text-[10px] font-bold uppercase hover:bg-amber-500/20"
                          >
                            Check Out
                          </button>
                        )}
                        {canCorrectAttendance && onCorrectAttendance && (
                          <button
                            type="button"
                            onClick={() => openCorrectionModal(rec)}
                            className="px-2.5 py-1 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white hover:border-[#E50914] text-[10px] font-bold uppercase inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            Correct
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </MotionPageSection>
      )}

      {/* ---------------- EXCEPTIONS & AUDIT ---------------- */}
      {mode === 'exceptions' && (
        <MotionPageSection sectionKey="attendance-mode-exceptions" className="space-y-5">
          {/* Incomplete Sessions */}
          <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>Incomplete Sessions ({incompleteSessions.length})</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Sessions open longer than {incompleteThresholdHours} hours are flagged here for manual review — they are never auto-checked out.
              </p>
            </div>

            {incompleteSessions.length === 0 ? (
              <div className="rounded-xl bg-[#09090B] border border-dashed border-zinc-800 py-8 text-center text-xs text-zinc-400">
                No incomplete sessions right now.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {incompleteSessions.map((rec) => (
                  <div key={rec.recordId} className="rounded-xl border border-amber-500/40 bg-[#09090B] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-black text-white">{rec.memberName}</p>
                        <p className="text-xs text-zinc-400 tabular-nums">
                          Checked in {getAttendanceRecordDateIso(rec, DEFAULT_GYM_TIMEZONE)} at{' '}
                          {new Date(rec.checkInAtIso || rec.createdAtIso).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-300 text-[10px] font-bold uppercase tabular-nums">
                        {formatVisitDurationMinutes(undefined, rec.checkInAtIso || rec.createdAtIso)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {canManageAttendance && (
                        <button
                          type="button"
                          onClick={() => setConfirmDepartRec(rec)}
                          className="flex-1 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-black uppercase hover:bg-amber-500/25"
                        >
                          Check Out Now
                        </button>
                      )}
                      {canCorrectAttendance && onCorrectAttendance && (
                        <button
                          type="button"
                          onClick={() => openCorrectionModal(rec)}
                          className="flex-1 py-2 rounded-lg border border-zinc-700 bg-zinc-900 text-white text-xs font-bold uppercase hover:border-[#E50914]"
                        >
                          Correct Time
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Blocked Duplicate / Invalid / Ineligible Attempts */}
          <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#E50914]" />
                <span>Blocked &amp; Exception Attempts ({attemptEvents.length})</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Immutable log of blocked duplicate scans, invalid QR/verification codes, and ineligible membership attempts.
              </p>
            </div>

            {attemptEvents.length === 0 ? (
              <div className="rounded-xl bg-[#09090B] border border-dashed border-zinc-800 py-8 text-center text-xs text-zinc-400">
                No blocked attendance attempts recorded.
              </div>
            ) : (
              <div className="space-y-2.5">
                {attemptEvents.slice(0, 40).map((evt) => (
                  <div key={evt.auditId} className="rounded-xl border border-zinc-800 bg-[#09090B] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white">{evt.memberName}</span>
                        <span className="px-2 py-0.5 rounded-full border border-red-500/35 bg-red-500/10 text-red-300 text-[10px] font-bold uppercase">
                          {evt.action.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-zinc-400 break-words">{evt.reason}</p>
                    </div>
                    <span className="text-[11px] text-zinc-500 shrink-0 tabular-nums">
                      {evt.createdAtIso ? new Date(evt.createdAtIso).toLocaleString() : '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Immutable Manual Corrections Audit Trail */}
          <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Manual Correction Audit Trail ({correctionLogs.length})</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Every authorized correction permanently saves original values, updated values, mandatory reason, actor, and timestamp.
              </p>
            </div>

            {correctionLogs.length === 0 ? (
              <div className="rounded-xl bg-[#09090B] border border-dashed border-zinc-800 py-8 text-center text-xs text-zinc-400">
                No manual corrections recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {correctionLogs.slice(0, 40).map((log) => (
                  <div key={log.auditId} className="rounded-xl border border-zinc-800 bg-[#09090B] p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-white">{log.memberName}</span>
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        {log.createdAtIso ? new Date(log.createdAtIso).toLocaleString() : '—'}
                      </span>
                    </div>
                    <p className="text-zinc-300">
                      <span className="text-zinc-500">Reason:</span> {log.reason}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] rounded-lg bg-[#141417] border border-zinc-800/80 p-2.5">
                      <div>
                        <span className="text-zinc-500 block">Before</span>
                        <span className="text-zinc-300">
                          {log.previousStatus || '—'} · {formatAttendanceMethodLabel(log.previousMethod)}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">After</span>
                        <span className="text-emerald-300 font-semibold">
                          {log.nextStatus || '—'} · {formatAttendanceMethodLabel(log.nextMethod)}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Updated by <span className="text-zinc-300 font-semibold">{log.performedByName}</span> ({log.performedByRole})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MotionPageSection>
      )}

      {/* ---------------- ANALYTICS (MANAGEMENT / OWNER) ---------------- */}
      {mode === 'analytics' && canViewAnalytics && (
        <MotionPageSection sectionKey="attendance-mode-analytics" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#E50914]" />
                <span>Attendance Analytics</span>
              </h3>
              <p className="text-xs text-zinc-400">Computed directly from real Firestore attendance records.</p>
            </div>
            <div className="flex items-center gap-2">
              {(['7d', '30d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAnalyticsRange(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    analyticsRange === r
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#141417] border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  {r === '7d' ? '7 Days' : r === '30d' ? '30 Days' : 'All Time'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Total Visits</p>
              <p className="text-2xl font-black text-white mt-1 tabular-nums">{insights.totalVisitsInScope}</p>
              <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                {insights.uniqueMembersInScope} unique members
              </p>
            </div>
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Avg Visit Duration</p>
              <p className="text-2xl font-black text-white mt-1 tabular-nums">
                {insights.averageDurationMinutes !== null
                  ? formatVisitDurationMinutes(insights.averageDurationMinutes)
                  : '—'}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                {insights.completedSessionCount} completed sessions
              </p>
            </div>
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Peak Day &amp; Hour</p>
              <p className="text-lg font-black text-white mt-1">
                {insights.peakDayLabel || '—'}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                {insights.peakHourLabel ? `Busiest at ${insights.peakHourLabel}` : 'No peak data yet'}
              </p>
            </div>
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Check-In Split</p>
              <p className="text-lg font-black text-white mt-1 tabular-nums">
                {insights.qrCheckInCount} QR / {insights.staffCheckInCount} Staff
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">Unified attendance stream</p>
            </div>
          </div>

          {/* Trend Bars */}
          <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-white">Attendance Trend</h4>
              <div className="flex items-center gap-1.5">
                {(['daily', 'weekly', 'monthly'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setAnalyticsScope(s)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize border ${
                      analyticsScope === s
                        ? 'border-[#E50914] bg-[#E50914]/15 text-white'
                        : 'border-zinc-800 bg-[#09090B] text-zinc-400'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            {trendSeries.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500">No attendance data in this period yet.</div>
            ) : (
              <div className="h-44 flex items-end gap-2 pt-4">
                {trendSeries.map((pt) => (
                  <div key={pt.label} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-bold text-zinc-300 tabular-nums">{pt.count}</span>
                    <div className="w-full max-w-[38px] rounded-t-md bg-zinc-800 h-28 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-[#E50914] rounded-t-md transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        style={{ height: `${Math.max(6, (pt.count / maxTrendCount) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-zinc-500 truncate max-w-full">{pt.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Busiest Days */}
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-white">Busiest Days of Week</h4>
              <div className="space-y-2">
                {insights.busiestDays.map((d) => (
                  <div key={d.dayLabel} className="flex items-center gap-3 text-xs">
                    <span className="w-9 font-bold text-zinc-400">{d.dayLabel}</span>
                    <div className="flex-1 h-2.5 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-[#E50914] rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        style={{ width: d.count > 0 ? `${Math.max(4, (d.count / maxDayCount) * 100)}%` : '0%' }}
                      />
                    </div>
                    <span className="w-8 text-right font-bold text-white tabular-nums">{d.count}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Busiest Hours */}
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-white">Busiest Hours</h4>
              <div className="h-36 flex items-end gap-1 pt-2 overflow-x-auto">
                {insights.busiestHours.map((h) => (
                  <div key={h.hour} className="flex-1 min-w-[18px] flex flex-col items-center gap-1">
                    <div className="w-full rounded-t bg-zinc-800 h-24 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-emerald-500 rounded-t transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        style={{ height: h.count > 0 ? `${Math.max(6, (h.count / maxHourCount) * 100)}%` : '0%' }}
                        title={`${h.label}: ${h.count} visits`}
                      />
                    </div>
                    <span className="text-[9px] text-zinc-500">{h.hour % 3 === 0 ? h.label.replace(' ', '') : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Most Active Members */}
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-white">Most Active Members</h4>
              {visitSummaries.frequentVisitors.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">No visits recorded in this period.</p>
              ) : (
                <div className="space-y-2.5">
                  {visitSummaries.frequentVisitors.slice(0, 6).map((m) => (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => onOpenMemberProfile(m.uid)}
                      className="w-full flex items-center justify-between gap-3 rounded-xl bg-[#09090B] border border-zinc-800 hover:border-zinc-600 p-3 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-zinc-800 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                          {getInitials(m.memberName)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{m.memberName}</p>
                          <p className="text-[10px] text-zinc-500 truncate">{m.planName}</p>
                        </div>
                      </div>
                      <span className="text-xs font-black text-emerald-400 tabular-nums shrink-0">
                        {m.visitCount} visits
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Declining / Inactive Active Members */}
            <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-amber-400" />
                <span>Inactive / Declining Active Members</span>
              </h4>
              {insights.decliningOrInactiveMembers.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">No inactive or declining active members detected.</p>
              ) : (
                <div className="space-y-2.5">
                  {insights.decliningOrInactiveMembers.slice(0, 6).map((m) => (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => onOpenMemberProfile(m.uid)}
                      className="w-full flex items-center justify-between gap-3 rounded-xl bg-[#09090B] border border-zinc-800 hover:border-zinc-600 p-3 text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{m.memberName}</p>
                        <p className="text-[10px] text-zinc-500 truncate">
                          {m.status === 'inactive_14d'
                            ? '0 visits in last 14 days'
                            : `Dropped ${m.previous14DaysVisits} → ${m.last14DaysVisits} visits`}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border shrink-0 ${
                          m.status === 'inactive_14d'
                            ? 'border-red-500/35 bg-red-500/10 text-red-300'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        {m.status === 'inactive_14d' ? 'Inactive' : 'Declining'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </MotionPageSection>
      )}
      </AnimatePresence>

      {/* Departure Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(confirmDepartRec)}
        title="Confirm Member Check-Out"
        description={`Mark ${confirmDepartRec?.memberName || 'this member'} as checked out? Live occupancy will update immediately.`}
        confirmLabel="Confirm Check-Out"
        variant="warning"
        busy={Boolean(confirmDepartRec && departBusyId === confirmDepartRec.recordId)}
        details={
          confirmDepartRec
            ? [
                { label: 'Member', value: confirmDepartRec.memberName },
                {
                  label: 'Checked In At',
                  value: new Date(
                    confirmDepartRec.checkInAtIso || confirmDepartRec.createdAtIso
                  ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                },
                {
                  label: 'Elapsed',
                  value: formatVisitDurationMinutes(
                    undefined,
                    confirmDepartRec.checkInAtIso || confirmDepartRec.createdAtIso
                  ),
                },
              ]
            : undefined
        }
        onCancel={() => setConfirmDepartRec(null)}
        onConfirm={() => void handleConfirmedDepart()}
      />

      {/* Manual Correction Modal */}
      <MotionModalShell
        open={Boolean(editingRec)}
        onClose={() => setEditingRec(null)}
        busy={editBusy}
        zIndexClass="z-[105]"
        maxWidthClass="max-w-lg"
        panelClassName="rounded-2xl border border-zinc-800 bg-[#141417] p-6 shadow-2xl"
      >
        {editingRec && (
          <form onSubmit={handleSaveCorrection} className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-white uppercase">Correct Attendance Record</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {editingRec.memberName} · Every edit writes an immutable audit log.
                </p>
              </div>
              <MotionButton
                type="button"
                disabled={editBusy}
                onClick={() => setEditingRec(null)}
                className="text-zinc-500 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </MotionButton>
            </div>

            <MotionAlertBanner
              visible={Boolean(editError)}
              bannerKey="hub-correction-error"
              role="alert"
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300"
            >
              {editError}
            </MotionAlertBanner>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-zinc-400 font-bold">Status</span>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as AttendanceStatus)}
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-700 px-3 py-2 text-white"
                >
                  <option value="checked_in">Active (Checked In)</option>
                  <option value="checked_out">Completed (Checked Out)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400 font-bold">Method</span>
                <select
                  value={editMethod}
                  onChange={(e) => setEditMethod(e.target.value as AttendanceCheckInMethod)}
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-700 px-3 py-2 text-white"
                >
                  <option value="reception_qr">Entrance QR</option>
                  <option value="front_desk">Staff (Front Desk)</option>
                  <option value="trainer_session">Trainer Session</option>
                  <option value="online">Online Self Check-In</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400 font-bold">Check-In Time</span>
                <input
                  type="datetime-local"
                  value={editCheckIn}
                  onChange={(e) => setEditCheckIn(e.target.value)}
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-700 px-3 py-2 text-white"
                />
              </label>
              {editStatus === 'checked_out' && (
                <label className="space-y-1">
                  <span className="text-zinc-400 font-bold">Departure Time</span>
                  <input
                    type="datetime-local"
                    value={editDeparture}
                    onChange={(e) => setEditDeparture(e.target.value)}
                    className="w-full rounded-lg bg-[#09090B] border border-zinc-700 px-3 py-2 text-white"
                  />
                </label>
              )}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-zinc-400 font-bold">Mandatory Correction Reason *</span>
              <input
                type="text"
                required
                minLength={3}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="e.g., Member forgot to scan out after evening workout"
                className="w-full rounded-lg bg-[#09090B] border border-zinc-700 px-3 py-2 text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-zinc-400 font-bold">Notes (Optional)</span>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full rounded-lg bg-[#09090B] border border-zinc-700 px-3 py-2 text-white"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <MotionButton
                type="button"
                disabled={editBusy}
                onClick={() => setEditingRec(null)}
                className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </MotionButton>
              <MotionButton
                type="submit"
                disabled={editBusy}
                className="px-4 py-2 rounded-xl bg-[#E50914] hover:bg-red-600 text-xs font-black uppercase text-white disabled:opacity-50 cursor-pointer"
              >
                {editBusy ? 'Saving...' : 'Save Correction'}
              </MotionButton>
            </div>
          </form>
        )}
      </MotionModalShell>
    </div>
  );
};
