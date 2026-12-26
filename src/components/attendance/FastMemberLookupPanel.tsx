/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LogOut,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import type { AttendanceRecord } from '../../types/platform';
import type { MemberDirectoryRow } from '../../modules/staff/types/staffPortal';
import {
  formatMembershipStatusLabel,
  formatVisitDurationMinutes,
  getMembershipStatusBadgeClass,
  isAttendanceSessionIncomplete,
} from '../../lib/membershipLifecycleService';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  AnimatedStatusBadge,
  GR_EASE,
  GR_TIMING,
  MotionAlertBanner,
  MotionButton,
} from '../ui/MotionPrimitives';

export interface FastMemberLookupPanelProps {
  members: MemberDirectoryRow[];
  attendanceRecords: AttendanceRecord[];
  canManageAttendance: boolean;
  incompleteThresholdHours?: number;
  title?: string;
  subtitle?: string;
  maxResults?: number;
  onCheckIn?: (memberUid: string, method: 'front_desk') => Promise<{ allowed: boolean; message: string } | void>;
  onDepart?: (memberUid: string, recordId?: string) => Promise<{ success: boolean; error?: string } | void>;
  onOpenMemberProfile: (memberUid: string) => void;
}

function getInitials(name?: string): string {
  const parts = (name || 'M')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'M').slice(0, 2).toUpperCase();
}

export const FastMemberLookupPanel: React.FC<FastMemberLookupPanelProps> = ({
  members,
  attendanceRecords,
  canManageAttendance,
  incompleteThresholdHours = 4,
  title = 'Fast Member Lookup',
  subtitle = 'Search by name, phone number, or member ID for instant status & check-in/out.',
  maxResults = 6,
  onCheckIn,
  onDepart,
  onOpenMemberProfile,
}) => {
  const prefersReduced = useReducedMotion();
  const [query, setQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDepart, setConfirmDepart] = useState<{
    member: MemberDirectoryRow;
    record: AttendanceRecord;
  } | null>(null);

  const activeByUid = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendanceRecords) {
      if (r.status === 'checked_in' && !r.departureAtIso && !map.has(r.uid)) {
        map.set(r.uid, r);
      }
    }
    return map;
  }, [attendanceRecords]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/\D+/g, '');
    return members
      .map((m) => {
        const phoneClean = (m.phone || '').replace(/\D+/g, '');
        const matchByPhone =
          Boolean(digits && digits.length >= 3 && phoneClean.includes(digits)) ||
          Boolean(m.phone && m.phone.toLowerCase().includes(q));
        const matchByName = m.displayName.toLowerCase().includes(q);
        const matchById = m.uid.toLowerCase().includes(q);
        if (!matchByPhone && !matchByName && !matchById) return null;
        return {
          member: m,
          matchLabel: matchByPhone ? 'Phone' : matchById ? 'ID' : 'Name',
          score: matchByPhone ? 3 : matchById ? 2 : 1,
        };
      })
      .filter((x): x is { member: MemberDirectoryRow; matchLabel: string; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score)
      .slice(0, maxResults);
  }, [members, query, maxResults]);

  const handleCheckInClick = async (member: MemberDirectoryRow) => {
    if (!onCheckIn) return;
    setBusyUid(member.uid);
    setFeedback(null);
    try {
      const res = await onCheckIn(member.uid, 'front_desk');
      if (res) {
        setFeedback({
          type: res.allowed ? 'ok' : 'err',
          text: res.message,
        });
      }
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmDepart = async () => {
    if (!confirmDepart || !onDepart) return;
    const { member, record } = confirmDepart;
    setBusyUid(member.uid);
    setFeedback(null);
    try {
      const res = await onDepart(member.uid, record.recordId);
      if (res && !res.success) {
        setFeedback({
          type: 'err',
          text: res.error || `Could not check out ${member.displayName}.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `${member.displayName} checked out.`,
        });
      }
    } finally {
      setBusyUid(null);
      setConfirmDepart(null);
    }
  };

  return (
    <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
            <Search className="w-4 h-4 text-[#E50914]" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">{subtitle}</p>
        </div>
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setFeedback(null);
            }}
            className="text-xs font-bold text-zinc-400 hover:text-white inline-flex items-center gap-1 self-start sm:self-auto"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (feedback) setFeedback(null);
          }}
          placeholder="Type member name, phone number, or member ID..."
          className="w-full rounded-xl bg-[#09090B] border border-zinc-700 focus:border-[#E50914] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-colors"
        />
      </div>

      <MotionAlertBanner
        visible={Boolean(feedback)}
        bannerKey={feedback ? `lookup-fb-${feedback.type}-${feedback.text}` : 'lookup-fb-empty'}
        className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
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
          aria-label="Dismiss message"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </MotionAlertBanner>

      <AnimatePresence mode="wait">
        {query.trim() && matches.length === 0 && (
          <motion.div
            key="lookup-empty"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: GR_TIMING.fast, ease: GR_EASE }}
            className="rounded-xl bg-[#09090B] border border-dashed border-zinc-800 px-4 py-6 text-center text-xs text-zinc-400"
          >
            No members found matching <span className="text-white font-semibold">"{query.trim()}"</span>.
          </motion.div>
        )}
      </AnimatePresence>

      {matches.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {matches.map(({ member, matchLabel }, idx) => {
            const statusLabel = formatMembershipStatusLabel(member.membershipStatus);
            const statusBadgeClass = getMembershipStatusBadgeClass(member.membershipStatus);
            const activeVisit = activeByUid.get(member.uid);
            const incomplete = activeVisit
              ? isAttendanceSessionIncomplete(activeVisit, incompleteThresholdHours)
              : false;
            const isBusy = busyUid === member.uid;
            const eligible =
              member.membershipStatus === 'active' || member.membershipStatus === 'expiring_soon';

            return (
              <motion.div
                key={member.uid}
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={prefersReduced ? undefined : { y: -2 }}
                transition={{
                  duration: GR_TIMING.base,
                  delay: prefersReduced ? 0 : Math.min(idx, 5) * 0.025,
                  ease: GR_EASE,
                }}
                className="group rounded-xl bg-[#09090B] border border-zinc-800 hover:border-zinc-600 p-4 flex flex-col gap-3 transition-colors"
              >
                <div className="flex items-start gap-3">
                  {member.photoURL ? (
                    <div className="w-11 h-11 rounded-full border border-zinc-700 overflow-hidden shrink-0">
                      <img
                        src={member.photoURL}
                        alt={member.displayName}
                        className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05]"
                      />
                    </div>
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-zinc-800 border border-zinc-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                      {getInitials(member.displayName)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenMemberProfile(member.uid)}
                        className="text-sm font-black text-white hover:text-[#E50914] transition-colors truncate text-left cursor-pointer"
                      >
                        {member.displayName}
                      </button>
                      <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider shrink-0">
                        {matchLabel}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      {member.phone || member.email || member.uid}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <AnimatedStatusBadge
                        statusKey={member.membershipStatus}
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${statusBadgeClass}`}
                      >
                        {statusLabel}
                      </AnimatedStatusBadge>
                      {activeVisit && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${
                            incomplete
                              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                              : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {incomplete ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          <span>
                            {incomplete ? 'Incomplete' : 'Inside'}{' '}
                            {formatVisitDurationMinutes(undefined, activeVisit.checkInAtIso || activeVisit.createdAtIso)}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-400">
                  <span className="truncate">
                    {member.planName || 'No Plan'}
                    {member.expiryDateIso ? ` · Exp ${member.expiryDateIso}` : ''}
                  </span>
                  {activeVisit && (
                    <span className="inline-flex items-center gap-1 text-zinc-300 shrink-0">
                      <Clock className="w-3 h-3 text-zinc-500" />
                      {new Date(activeVisit.checkInAtIso || activeVisit.createdAtIso).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <MotionButton
                    type="button"
                    onClick={() => onOpenMemberProfile(member.uid)}
                    className="flex-1 min-w-[96px] px-3 py-2 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-bold text-zinc-200 transition-colors cursor-pointer"
                  >
                    View Profile
                  </MotionButton>

                  {canManageAttendance && activeVisit && onDepart && (
                    <MotionButton
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDepart({ member, record: activeVisit })}
                      className="flex-1 min-w-[110px] px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 hover:bg-amber-500/25 text-amber-300 text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Check Out</span>
                    </MotionButton>
                  )}

                  {canManageAttendance && !activeVisit && onCheckIn && (
                    <MotionButton
                      type="button"
                      disabled={isBusy || !eligible}
                      onClick={() => void handleCheckInClick(member)}
                      title={
                        eligible
                          ? 'Record staff check-in'
                          : 'Membership must be active or expiring soon to check in'
                      }
                      className="flex-1 min-w-[110px] px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>{isBusy ? 'Saving...' : 'Check In'}</span>
                    </MotionButton>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(confirmDepart)}
        title="Confirm Member Check-Out"
        description={`Mark ${confirmDepart?.member.displayName || 'this member'} as departed from the gym? This updates live occupancy immediately.`}
        confirmLabel="Confirm Check-Out"
        variant="warning"
        busy={Boolean(confirmDepart && busyUid === confirmDepart.member.uid)}
        details={
          confirmDepart
            ? [
                { label: 'Member', value: confirmDepart.member.displayName },
                {
                  label: 'Checked In At',
                  value: new Date(
                    confirmDepart.record.checkInAtIso || confirmDepart.record.createdAtIso
                  ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                },
                {
                  label: 'Elapsed Time',
                  value: formatVisitDurationMinutes(
                    undefined,
                    confirmDepart.record.checkInAtIso || confirmDepart.record.createdAtIso
                  ),
                },
              ]
            : undefined
        }
        onCancel={() => setConfirmDepart(null)}
        onConfirm={() => void handleConfirmDepart()}
      />
    </div>
  );
};
