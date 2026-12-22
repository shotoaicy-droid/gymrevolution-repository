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
  X,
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
      {/* Front-Desk Architectural Metrics Strip */}
      <div className="overflow-hidden rounded-xl border border-[#303030] bg-[#181818]">
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 divide-y min-[420px]:divide-y-0 min-[420px]:[&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+3)]:border-t-0 divide-[#303030] min-[420px]:[&>*:nth-child(even)]:border-l lg:[&>*:not(:first-child)]:border-l border-[#303030]">
          <div className="relative p-5 space-y-1 bg-gradient-to-b from-[#222222]/55 to-transparent border-[#303030]">
            <div className="absolute top-0 inset-x-0 h-[2px] bg-[#DC2626]" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-wider truncate">
                Today&apos;s Check-Ins
              </span>
              <UserCheck className="h-4 w-4 text-[#EF4444] shrink-0" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{todayCheckIns}</p>
            <p className="text-[11px] text-[#A3A3A3]">
              {pendingExpectedToday} pending expected arrival(s)
            </p>
          </div>

          <div className="p-5 space-y-1 border-[#303030]">
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-wider truncate">
                Currently Inside
              </span>
              <Activity className="h-4 w-4 text-[#10B981] shrink-0" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">
              {currentFloorCount}{' '}
              <span className="text-sm font-normal text-[#A3A3A3]">/ {safeCap}</span>
            </p>
            <p className="text-[11px] text-[#A3A3A3]">{occupancyPct}% capacity utilized</p>
          </div>

          <div className="p-5 space-y-1 border-[#303030]">
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-wider truncate">
                Pending Payments
              </span>
              <CreditCard className="h-4 w-4 text-[#F59E0B] shrink-0" />
            </div>
            <p className="font-display text-3xl font-bold text-[#FCD34D] tabular-nums">
              {pendingOrders.length}
            </p>
            <p className="text-[11px] text-[#A3A3A3]">Need reception confirmation</p>
          </div>

          <div className="p-5 space-y-1 border-[#303030]">
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-wider truncate">Open Enquiries</span>
              <MessageSquare className="h-4 w-4 text-[#EF4444] shrink-0" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">
              {openEnquiries.length}
            </p>
            <p className="text-[11px] text-[#A3A3A3] truncate">
              {enquiries.filter((e) => e.status === 'trial_scheduled').length} trials ·{' '}
              {expiringSoonMembers.length} expiring soon
            </p>
          </div>
        </div>
      </div>

      {/* Front-Desk Renewals & Balance Due Follow-Up */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#303030] pb-3">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#EF4444] shrink-0" />
              <span>Front-Desk Renewals &amp; Dues Follow-Up</span>
            </h3>
            <p className="text-[11px] text-[#A3A3A3] mt-0.5">
              Live desk queue for expiring passes, overdue accounts, and scheduled member calls.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] hover:border-[#DC2626] px-3 py-1.5 text-xs font-semibold uppercase text-white cursor-pointer whitespace-nowrap"
          >
            <span>Open Follow-Up Queue</span>
            <ChevronRight className="h-3.5 w-3.5 text-[#EF4444]" />
          </button>
        </div>

        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-lg border border-[#303030] bg-[#101010] hover:border-[#F59E0B] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#A3A3A3]">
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
            className="rounded-lg border border-[#303030] bg-[#101010] hover:border-[#DC2626] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#A3A3A3]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Expired Passes</span>
              <AlertTriangle className="h-3.5 w-3.5 text-[#EF4444]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#FCA5A5] tabular-nums">
              {renewalMetrics.expiredCount}
            </p>
            <p className="text-[10px] text-[#7A7A7A]">Awaiting renewal</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-lg border border-[#303030] bg-[#101010] hover:border-[#FCD34D] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#A3A3A3]">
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
            className="rounded-lg border border-[#303030] bg-[#101010] hover:border-[#3B82F6] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#A3A3A3]">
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start">
        {/* Left: Permanent Printable Reception Desk QR + On-Duty Staff Roster */}
        <div className="lg:col-span-5 space-y-4">
          <PermanentReceptionQrCard
            compact
            onPreviewAttendance={onOpenReceptionQrDestination}
          />

          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                <span>Staff On Duty Now ({onDutyStaff.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('attendance')}
                className="text-[11px] font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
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
        <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-5 sm:p-6 space-y-5">
          {/* Header Row */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF4444]">
                Front Desk Check-In
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-white">
                Fast Member Status Lookup
              </h2>
              <p className="text-xs text-[#A3A3A3]">
                Search by name, phone, or email to verify pass validity and record arrival or departure.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('members')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#EF4444] hover:text-white transition-colors cursor-pointer shrink-0 pt-0.5"
            >
              <span>Full Directory</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Dedicated Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8E8E8E]" />
              <input
                type="search"
                value={quickLookup}
                onChange={(e) => setQuickLookup(e.target.value)}
                placeholder="Search member name, phone, or email..."
                aria-label="Fast member status lookup search"
                className="w-full h-11 rounded-xl border border-[#303030] bg-[#101010] pl-10 pr-10 text-xs sm:text-sm text-white placeholder:text-[#737373] focus:outline-none focus:border-[#DC2626] transition-colors"
              />
              {quickLookup && (
                <button
                  type="button"
                  onClick={() => setQuickLookup('')}
                  aria-label="Clear lookup search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-md text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <span className="text-[11px] font-medium text-[#8E8E8E] whitespace-nowrap shrink-0 tabular-nums px-1">
              Showing {lookupResults.length} of {members.length}
            </span>
          </div>

          {/* Spacious Member Result Cards */}
          <div className="space-y-3">
            {lookupResults.length === 0 ? (
              <div className="rounded-xl border border-[#303030] bg-[#101010] px-5 py-8 text-center space-y-2">
                <p className="text-sm font-medium text-white">No matching members found</p>
                <p className="text-xs text-[#8E8E8E]">
                  Try searching with a different name, phone number, or email address.
                </p>
              </div>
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
                    className={`rounded-xl border px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition-colors ${
                      activeRecord
                        ? 'border-emerald-500/30 bg-[#101914] hover:bg-[#132019]'
                        : 'border-[#303030] bg-[#101010] hover:bg-[#161515]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border text-xs font-bold shrink-0 ${
                          activeRecord
                            ? 'border-emerald-500/40 bg-emerald-950/70 text-[#34D399]'
                            : 'border-[#303030] bg-[#222222] text-white'
                        }`}
                      >
                        {m.displayName.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-white truncate">{m.displayName}</p>
                          {activeRecord ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-950/80 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#34D399] shrink-0">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              <span>Inside · {formatAttendanceMethodLabel(activeRecord.checkInMethod)}</span>
                            </span>
                          ) : latestTodayRecord ? (
                            <span className="rounded-md bg-[#222222] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#A3A3A3] shrink-0">
                              Departed Today
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-[#A3A3A3] truncate">
                          {m.phone || 'No phone'}
                          <span className="mx-1.5 text-[#525252]">&middot;</span>
                          <span className="text-[#D4D4D4]">{m.planName}</span>
                          {m.expiryDateIso ? (
                            <>
                              <span className="mx-1.5 text-[#525252]">&middot;</span>
                              <span className="tabular-nums">Exp {m.expiryDateIso}</span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-1 sm:pt-0 border-t border-white/[0.05] sm:border-t-0">
                      <span
                        className={`rounded-md border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${getMembershipStatusBadgeClass(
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
                              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#164E35] bg-[#0B2218] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6EE7B7] hover:bg-[#113825] hover:border-emerald-500/50 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                            >
                              {deskBusyUid === m.uid ? 'Checking In...' : 'Check In'}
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
                              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#5C1A20] bg-[#1C0A0C] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#FCA5A5] hover:bg-[#351014] hover:border-[#DC2626]/60 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                            >
                              <LogOut className="h-3.5 w-3.5" />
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7">
        {/* Pending Payment Assist */}
        <div className="lg:col-span-6 rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#F59E0B]" />
              <span>Pending Front-Desk &amp; UPI Payments ({pendingOrders.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('payments')}
              className="text-xs font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
            >
              View Ledger
            </button>
          </div>
          {pendingOrders.length === 0 ? (
            <p className="text-xs text-[#A3A3A3]">No pending payment approvals at the desk.</p>
          ) : (
            <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010]">
              {pendingOrders.slice(0, 5).map((ord) => (
                <div
                  key={ord.orderId}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">
                      {ord.memberName} &middot; {formatInr(ord.amountInr)}
                    </p>
                    <p className="text-[11px] text-[#A3A3A3]">
                      {ord.planName} &middot; {ord.paymentMethod.replace('_', ' ')}
                    </p>
                  </div>
                  {staffPermissions.verifyPayments && (
                    <button
                      type="button"
                      onClick={() => void onVerifyOrder(ord, 'verified')}
                      className="rounded-md bg-[#DC2626] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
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
        <div className="lg:col-span-6 rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#EF4444]" />
              <span>Recent Check-Ins &amp; Today&apos;s Classes</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('enquiries')}
              className="text-xs font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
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
            <div className="rounded-lg border border-[#303030] bg-[#101010] p-3 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Recent Check-Ins
              </p>
              {attendanceRecords.slice(0, 4).map((r) => (
                <div key={r.recordId} className="flex items-center justify-between text-xs">
                  <span className="text-white truncate pr-2">
                    {r.memberName}{' '}
                    <span className="text-[10px] text-[#A3A3A3]">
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

            <div className="rounded-lg border border-[#303030] bg-[#101010] p-3 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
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
