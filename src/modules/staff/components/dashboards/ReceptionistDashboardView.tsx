/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Calendar,
  ChevronRight,
  Clock,
  CreditCard,
  DollarSign,
  LogOut,
  MessageSquare,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PermanentReceptionQrCard } from '../../../../components/attendance/PermanentReceptionQrCard';
import { getStoredScheduleSessions } from '../../../../data/scheduleData';
import {
  formatAttendanceMethodLabel,
  formatMembershipStatusLabel,
  getMembershipStatusBadgeClass,
  isMembershipAccessAllowed,
} from '../../../../lib/membershipLifecycleService';
import { computeRenewalDashboardCounts } from '../../../../lib/renewalFollowUpService';
import { isOpenOrderStatus } from '../../../../lib/paymentService';
import { MembershipOrder, StaffDutyAttendanceRecord } from '../../../../types/platform';
import {
  formatInr,
  isTodayIso,
  MemberDirectoryRow,
  StaffPortalSharedProps,
} from '../../types/staffPortal';

interface ReceptionistDashboardViewProps extends StaffPortalSharedProps {
  staffDutyRecords: StaffDutyAttendanceRecord[];
  onDeskCheckIn: (member: MemberDirectoryRow) => Promise<boolean | void>;
  onRecordMemberDeparture: (memberUid: string, recordId?: string) => Promise<boolean | void>;
  onVerifyOrder: (
    order: MembershipOrder,
    decision: 'verified' | 'rejected' | 'cancelled',
    verifiedUtr?: string,
    rejectedReason?: string
  ) => Promise<void>;
  onOpenReceptionQrDestination?: () => void;
}

export const ReceptionistDashboardView: React.FC<ReceptionistDashboardViewProps> = ({
  staffPermissions,
  members,
  orders,
  enquiries,
  attendanceRecords,
  expectedPlans = [],
  scheduleSessions,
  staffDutyRecords,
  crowdConfig,
  paymentTransactions = [],
  renewalFollowUps = [],
  managedPlans = [],
  onDeskCheckIn,
  onRecordMemberDeparture,
  onVerifyOrder,
  onOpenReceptionQrDestination,
  onNavigateSection,
}) => {
  const [quickLookup, setQuickLookup] = useState('');
  const [deskBusyUid, setDeskBusyUid] = useState<string | null>(null);

  const renewalMetrics = computeRenewalDashboardCounts(
    members,
    orders,
    paymentTransactions,
    renewalFollowUps,
    managedPlans
  );

  const todayCheckIns = attendanceRecords.filter((a) =>
    isTodayIso(a.checkInAtIso || a.createdAtIso)
  ).length;
  // Live floor count comes strictly from non-departed check-ins
  const currentFloorCount = attendanceRecords.filter((a) => a.status === 'checked_in').length;
  const safeCap = Math.max(10, crowdConfig.safeCapacity || 80);
  const occupancyPct = Math.min(100, Math.round((currentFloorCount / safeCap) * 100));
  const pendingExpectedToday = expectedPlans.filter((p) => p.status === 'expected').length;

  const onDutyStaff = staffDutyRecords.filter((r) => r.status === 'on_duty');
  const pendingOrders = orders.filter((o) => isOpenOrderStatus(o.status));
  const openEnquiries = enquiries.filter(
    (e) =>
      e.status === 'new' ||
      e.status === 'contacted' ||
      e.status === 'interested' ||
      e.status === 'trial_scheduled'
  );
  const expiringSoonMembers = members.filter((m) => m.membershipStatus === 'expiring_soon');
  const expiryOrInactiveMembers = members.filter(
    (m) =>
      m.membershipStatus === 'expired' ||
      m.membershipStatus === 'inactive' ||
      m.membershipStatus === 'suspended' ||
      m.membershipStatus === 'cancelled'
  );

  const lookupResults = members
    .filter((m) => {
      const q = quickLookup.trim().toLowerCase();
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
      );
    })
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Front-Desk Top Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Today&apos;s Check-Ins
            </span>
            <UserCheck className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">{todayCheckIns}</p>
          <p className="text-[11px] text-[#7A7A7A]">
            {pendingExpectedToday} pending expected arrival(s)
          </p>
        </div>

        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Currently Inside
            </span>
            <Activity className="h-4 w-4 text-[#10B981]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {currentFloorCount}{' '}
            <span className="text-sm font-normal text-[#7A7A7A]">/ {safeCap}</span>
          </p>
          <p className="text-[11px] text-[#7A7A7A]">{occupancyPct}% capacity utilized</p>
        </div>

        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Pending Payments
            </span>
            <CreditCard className="h-4 w-4 text-[#F59E0B]" />
          </div>
          <p className="font-display text-3xl font-bold text-[#FCD34D] tabular-nums">
            {pendingOrders.length}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">Need reception confirmation</p>
        </div>

        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Open Enquiries</span>
            <MessageSquare className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {openEnquiries.length}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">
            {enquiries.filter((e) => e.status === 'trial_scheduled').length} trials &middot;{' '}
            {expiringSoonMembers.length} expiring soon
          </p>
        </div>
      </div>

      {/* Front-Desk Renewals & Balance Due Follow-Up */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E1E1E] pb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#EF3340]" />
              <span>Front-Desk Renewals &amp; Dues Follow-Up</span>
            </h3>
            <p className="text-[11px] text-[#8E8E8E] mt-0.5">
              Live desk queue for expiring passes, overdue accounts, and scheduled member calls.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] hover:border-[#EF3340] px-3 py-1.5 text-xs font-semibold uppercase text-white cursor-pointer"
          >
            <span>Open Follow-Up Queue</span>
            <ChevronRight className="h-3.5 w-3.5 text-[#EF3340]" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-lg border border-[#262626] bg-[#0A0A0A] hover:border-[#F59E0B] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Expiring Soon</span>
              <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#FBBF24] tabular-nums">
              {renewalMetrics.expiringSoonCount}
            </p>
            <p className="text-[10px] text-[#7A7A7A]">Desk renewal reminder</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-lg border border-[#262626] bg-[#0A0A0A] hover:border-[#EF3340] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Expired Passes</span>
              <AlertTriangle className="h-3.5 w-3.5 text-[#EF3340]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#FCA5A5] tabular-nums">
              {renewalMetrics.expiredCount}
            </p>
            <p className="text-[10px] text-[#7A7A7A]">Awaiting renewal</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-lg border border-[#262626] bg-[#0A0A0A] hover:border-[#FCD34D] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Balance Due</span>
              <DollarSign className="h-3.5 w-3.5 text-[#FCD34D]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#FCD34D] tabular-nums">
              {renewalMetrics.pendingBalanceCount}
            </p>
            <p className="text-[10px] text-[#FCD34D]/80 font-mono truncate">
              {formatInr(renewalMetrics.pendingBalanceTotalInr)} total due
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-lg border border-[#262626] bg-[#0A0A0A] hover:border-[#3B82F6] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Follow-Ups Today</span>
              <Calendar className="h-3.5 w-3.5 text-[#93C5FD]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#93C5FD] tabular-nums">
              {renewalMetrics.followUpsDueTodayCount}
            </p>
            <p className="text-[10px] text-[#7A7A7A]">Promised/scheduled calls</p>
          </button>
        </div>
      </div>

      {/* Primary Front-Desk Workspace: Permanent Reception Desk QR + Fast Member Lookup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Permanent Printable Reception Desk QR + On-Duty Staff Roster */}
        <div className="lg:col-span-5 space-y-4">
          <PermanentReceptionQrCard
            compact
            onPreviewAttendance={onOpenReceptionQrDestination}
          />

          <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                <span>Staff On Duty Now ({onDutyStaff.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('attendance')}
                className="text-[11px] font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
              >
                Full Attendance Hub
              </button>
            </div>
            {onDutyStaff.length === 0 ? (
              <p className="text-xs text-[#7A7A7A]">No staff currently checked in on shift.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {onDutyStaff.map((s) => (
                  <span
                    key={s.recordId}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#164E35] bg-[#0B2218] px-2.5 py-1 text-[11px] text-[#6EE7B7]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                    <span className="font-semibold">{s.staffName.split(' (')[0]}</span>
                    <span className="text-[10px] opacity-80 uppercase">({s.role})</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Fast Member Status Lookup & Live Check-In / Depart Roster */}
        <div className="lg:col-span-7 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold uppercase text-white">
                Fast Member Status Lookup
              </h2>
              <p className="text-[11px] text-[#8E8E8E]">
                Live check-in and departure controls synchronized with Firestore attendance records.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
              <input
                type="search"
                value={quickLookup}
                onChange={(e) => setQuickLookup(e.target.value)}
                placeholder="Search name, phone, email..."
                className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] pl-8 pr-3 text-xs text-white placeholder:text-[#555555] focus:outline-none focus:border-[#E11D2E]"
              />
            </div>
          </div>

          <div className="divide-y divide-[#1E1E1E] rounded-lg border border-[#202020] bg-[#0B0B0B]">
            {lookupResults.length === 0 ? (
              <p className="p-4 text-xs text-[#8E8E8E]">No members match your lookup.</p>
            ) : (
              lookupResults.map((m) => {
                const activeRecord = attendanceRecords.find(
                  (a) => a.uid === m.uid && a.status === 'checked_in'
                );
                const latestTodayRecord = attendanceRecords.find(
                  (a) => a.uid === m.uid && isTodayIso(a.checkInAtIso || a.createdAtIso)
                );
                const eligible = isMembershipAccessAllowed({
                  status: m.membershipStatus,
                  expiryDateIso: m.expiryDateIso,
                  expiryAtMs: m.expiryAtMs,
                  timezone: m.timezone,
                });

                return (
                  <div
                    key={m.uid}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {m.photoURL ? (
                        <img
                          src={m.photoURL}
                          alt={m.displayName}
                          className="h-9 w-9 rounded-full object-cover border border-[#333] shrink-0"
                        />
                      ) : (
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E11D2E] text-xs font-bold text-white shrink-0">
                          {m.displayName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-white truncate">{m.displayName}</p>
                          {activeRecord ? (
                            <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase bg-[#064E3B]/60 text-[#34D399]">
                              Inside Gym ({formatAttendanceMethodLabel(activeRecord.checkInMethod)})
                            </span>
                          ) : latestTodayRecord ? (
                            <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase bg-[#262626] text-[#A3A3A3]">
                              Departed Today
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-[#8E8E8E] truncate">
                          {m.phone || 'No phone'} &middot; {m.planName}
                          {m.expiryDateIso ? ` · Exp ${m.expiryDateIso}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getMembershipStatusBadgeClass(
                          m.membershipStatus
                        )}`}
                      >
                        {formatMembershipStatusLabel(m.membershipStatus)}
                      </span>
                      {staffPermissions.viewAttendance && (
                        <>
                          {!activeRecord ? (
                            <button
                              type="button"
                              disabled={deskBusyUid === m.uid || !eligible}
                              onClick={async () => {
                                if (deskBusyUid) return;
                                setDeskBusyUid(m.uid);
                                try {
                                  await onDeskCheckIn(m);
                                } finally {
                                  setDeskBusyUid(null);
                                }
                              }}
                              className="rounded-md border border-[#164E35] bg-[#0B2218] px-2.5 py-1 text-[11px] font-semibold uppercase text-[#6EE7B7] hover:bg-[#113825] cursor-pointer disabled:opacity-40"
                            >
                              {deskBusyUid === m.uid ? 'Checking In...' : 'Check In (Desk)'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={deskBusyUid === m.uid}
                              onClick={async () => {
                                if (deskBusyUid) return;
                                setDeskBusyUid(m.uid);
                                try {
                                  await onRecordMemberDeparture(m.uid, activeRecord.recordId);
                                } finally {
                                  setDeskBusyUid(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[#5C1A20] bg-[#1C0A0C] px-2.5 py-1 text-[11px] font-semibold uppercase text-[#FCA5A5] hover:bg-[#351014] cursor-pointer disabled:opacity-40"
                            >
                              <LogOut className="h-3 w-3" />
                              <span>{deskBusyUid === m.uid ? 'Departing...' : 'Record Depart'}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Pending Payment Verification + Expiry Alerts + Today's Classes + Enquiries */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pending Payment Assist */}
        <div className="lg:col-span-6 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#F59E0B]" />
              <span>Pending Front-Desk &amp; UPI Payments ({pendingOrders.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('payments')}
              className="text-xs font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
            >
              View Ledger
            </button>
          </div>
          {pendingOrders.length === 0 ? (
            <p className="text-xs text-[#8E8E8E]">No pending payment approvals at the desk.</p>
          ) : (
            <div className="divide-y divide-[#1E1E1E] rounded-lg border border-[#202020] bg-[#0B0B0B]">
              {pendingOrders.slice(0, 5).map((ord) => (
                <div
                  key={ord.orderId}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">
                      {ord.memberName} &middot; {formatInr(ord.amountInr)}
                    </p>
                    <p className="text-[11px] text-[#8E8E8E]">
                      {ord.planName} &middot; {ord.paymentMethod.replace('_', ' ')}
                    </p>
                  </div>
                  {staffPermissions.verifyPayments && (
                    <button
                      type="button"
                      onClick={() => void onVerifyOrder(ord, 'verified')}
                      className="rounded-md bg-[#E11D2E] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:bg-[#DC2626] cursor-pointer"
                    >
                      Confirm &amp; Activate
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Today's Classes & Recent Check-In History */}
        <div className="lg:col-span-6 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#EF3340]" />
              <span>Recent Check-Ins &amp; Today&apos;s Classes</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('enquiries')}
              className="text-xs font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
            >
              Enquiries ({openEnquiries.length})
            </button>
          </div>

          {(expiryOrInactiveMembers.length > 0 || expiringSoonMembers.length > 0) && (
            <div className="flex items-center gap-2 rounded-lg border border-[#452F0F] bg-[#1A1308] px-3.5 py-2.5 text-xs text-[#FCD34D]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {expiringSoonMembers.length} expiring soon &middot; {expiryOrInactiveMembers.length}{' '}
                inactive, expired, or restricted memberships — remind eligible members at desk to renew.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-[#202020] bg-[#0B0B0B] p-3 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                Recent Check-Ins
              </p>
              {attendanceRecords.slice(0, 4).map((r) => (
                <div key={r.recordId} className="flex items-center justify-between text-xs">
                  <span className="text-white truncate pr-2">
                    {r.memberName}{' '}
                    <span className="text-[10px] text-[#8E8E8E]">
                      ({r.status === 'checked_in' ? 'In' : 'Out'})
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-[#7A7A7A] tabular-nums shrink-0">
                    {r.checkInAtIso || r.createdAtIso
                      ? new Date(r.checkInAtIso || r.createdAtIso).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Now'}
                  </span>
                </div>
              ))}
              {attendanceRecords.length === 0 && (
                <p className="text-[11px] text-[#7A7A7A]">No check-ins yet.</p>
              )}
            </div>

            <div className="rounded-lg border border-[#202020] bg-[#0B0B0B] p-3 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                Group Studio Slots
              </p>
              {(scheduleSessions.length > 0 ? scheduleSessions : getStoredScheduleSessions())
                .slice(0, 4)
                .map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-xs">
                    <span className="text-[#D4D4D4] truncate pr-2">{s.className}</span>
                    <span className="text-[10px] text-[#7A7A7A] shrink-0">{s.slotLabel}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
