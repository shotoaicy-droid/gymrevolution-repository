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
  LogOut,
  MessageSquare,
  Search,
  ShieldCheck,
  UserCheck,
  Wallet,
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
    <div
      className="font-sans space-y-6"
      style={{ '--font-display': 'var(--font-sans)' } as React.CSSProperties}
    >
      {/* Unified Hairline KPI Strip */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Today&apos;s Check-Ins
            </span>
            <UserCheck className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {todayCheckIns}
          </p>
          <p className="text-xs text-[#737373]">
            {pendingExpectedToday} pending expected arrival(s)
          </p>
        </div>

        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Currently Inside
            </span>
            <Activity className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {currentFloorCount}{' '}
            <span className="text-sm font-normal text-[#737373]">/ {safeCap}</span>
          </p>
          <p className="text-xs text-[#737373]">{occupancyPct}% capacity utilized</p>
        </div>

        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Pending Payments
            </span>
            <CreditCard className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p
            className={`text-[24px] leading-tight font-semibold tabular-nums ${
              pendingOrders.length > 0 ? 'text-[#FCD34D]' : 'text-white'
            }`}
          >
            {pendingOrders.length}
          </p>
          <p className="text-xs text-[#737373]">Need reception confirmation</p>
        </div>

        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Open Enquiries
            </span>
            <MessageSquare className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {openEnquiries.length}
          </p>
          <p className="text-xs text-[#737373] truncate">
            {enquiries.filter((e) => e.status === 'trial_scheduled').length} trials ·{' '}
            {expiringSoonMembers.length} expiring soon
          </p>
        </div>
      </div>

      {/* Front-Desk Renewals & Balance Due Follow-Up (Single-Layer Hairline Grid) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-start">
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="group inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#262626] bg-[#141414] hover:border-[#404040] hover:bg-[#1C1C1C] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Open Follow-Up Queue</span>
            <ChevronRight className="h-3.5 w-3.5 text-[#8A8A8A] group-hover:text-white transition-colors" strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
          {[
            {
              label: 'Expiring Soon',
              value: renewalMetrics.expiringSoonCount,
              sub: 'Desk renewal reminder',
              icon: Clock,
              iconActive: 'text-[#FBBF24]',
              accent: renewalMetrics.expiringSoonCount > 0 ? 'text-[#FCD34D]' : 'text-white',
              active: renewalMetrics.expiringSoonCount > 0,
            },
            {
              label: 'Expired Passes',
              value: renewalMetrics.expiredCount,
              sub: 'Awaiting renewal',
              icon: AlertTriangle,
              iconActive: 'text-[#EF4444]',
              accent: renewalMetrics.expiredCount > 0 ? 'text-[#FCA5A5]' : 'text-white',
              active: renewalMetrics.expiredCount > 0,
            },
            {
              label: 'Balance Due',
              value: renewalMetrics.pendingBalanceCount,
              sub: `${formatInr(renewalMetrics.pendingBalanceTotalInr)} total due`,
              icon: Wallet,
              iconActive: 'text-[#FCD34D]',
              accent: renewalMetrics.pendingBalanceCount > 0 ? 'text-[#FCD34D]' : 'text-white',
              active: renewalMetrics.pendingBalanceCount > 0 || renewalMetrics.pendingBalanceTotalInr > 0,
            },
            {
              label: 'Follow-Ups Today',
              value: renewalMetrics.followUpsDueTodayCount,
              sub: 'Promised/scheduled calls',
              icon: Calendar,
              iconActive: 'text-[#60A5FA]',
              accent: renewalMetrics.followUpsDueTodayCount > 0 ? 'text-[#93C5FD]' : 'text-white',
              active: renewalMetrics.followUpsDueTodayCount > 0,
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.label}
                type="button"
                onClick={() => onNavigateSection('memberships')}
                className="group bg-[#121212] hover:bg-[#181818] px-4 py-3.5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EF4444]/60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      tile.active ? tile.iconActive : 'text-[#A3A3A3] group-hover:text-white'
                    }`}
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{tile.label}</p>
                    <p className="text-xs text-[#737373] truncate tabular-nums">{tile.sub}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-[20px] leading-tight font-semibold tabular-nums ${tile.accent}`}>
                    {tile.value}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#525252] group-hover:text-white group-hover:translate-x-0.5 transition-all" strokeWidth={1.75} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Front-Desk Workspace: Full-Width Fast Member Lookup */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              Fast Member Status Lookup
            </h2>
            <p className="text-xs text-[#A3A3A3]">
              Search by name, phone, or email to verify pass validity and record arrival or departure.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('members')}
            className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer shrink-0 pt-0.5"
          >
            <span>Full Directory</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={quickLookup}
              onChange={(e) => setQuickLookup(e.target.value)}
              placeholder="Search member name, phone, or email..."
              aria-label="Fast member status lookup search"
              className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] pl-9 pr-9 text-xs text-white placeholder:text-[#737373] focus:outline-none focus:border-[#DC2626] transition-colors"
            />
            {quickLookup && (
              <button
                type="button"
                onClick={() => setQuickLookup('')}
                aria-label="Clear lookup search"
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-md text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
          <span className="text-[11px] font-medium text-[#737373] whitespace-nowrap shrink-0 tabular-nums">
            Showing {lookupResults.length} of {members.length}
          </span>
        </div>

        {/* Member Result List */}
        <div className="divide-y divide-[#242424] border-t border-[#242424]">
          {lookupResults.length === 0 ? (
            <div className="py-7 text-center space-y-1">
              <p className="text-xs font-medium text-white">No matching members found</p>
              <p className="text-xs text-[#737373]">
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
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#171717] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border text-[11px] font-semibold shrink-0 ${
                        activeRecord
                          ? 'border-emerald-800/60 bg-emerald-950/35 text-emerald-300'
                          : 'border-[#2A2A2A] bg-[#1A1A1A] text-[#E5E5E5]'
                      }`}
                    >
                      {m.displayName.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-white truncate">{m.displayName}</p>
                        {activeRecord ? (
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-emerald-300 shrink-0">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            <span>Inside · {formatAttendanceMethodLabel(activeRecord.checkInMethod)}</span>
                          </span>
                        ) : latestTodayRecord ? (
                          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#737373] shrink-0">
                            Departed Today
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-[#737373] truncate">
                        {m.phone || 'No phone'} ·{' '}
                        <span className="text-[#A3A3A3]">{m.planName}</span>
                        {m.expiryDateIso ? ` · Exp ${m.expiryDateIso}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${getMembershipStatusBadgeClass(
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
                            className="inline-flex h-8 items-center justify-center rounded-lg bg-[#DC2626] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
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
                            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#161616] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5E5E5] hover:border-[#444444] hover:text-white transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                          >
                            <LogOut className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                            <span>{deskBusyUid === m.uid ? 'Departing...' : 'Depart'}</span>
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

      {/* Compact Row Below: Reception Desk QR + Staff On Duty */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7">
          <PermanentReceptionQrCard
            compact
            onPreviewAttendance={onOpenReceptionQrDestination}
          />
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#242424] pb-3">
              <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
                <span>Staff On Duty Now ({onDutyStaff.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('attendance')}
                className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Full Attendance
              </button>
            </div>
            {onDutyStaff.length === 0 ? (
              <p className="text-xs text-[#737373] py-4 text-center">
                No staff currently checked in on shift.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {onDutyStaff.map((s) => (
                  <span
                    key={s.recordId}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#2E2E2E] bg-[#121212] px-2.5 py-1 text-[11px] text-[#E5E5E5]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    <span className="font-medium">{s.staffName.split(' (')[0]}</span>
                    <span className="text-[10px] text-[#737373] uppercase">{s.role}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Pending Payments + Recent Check-Ins & Studio Classes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Pending Payments ({pendingOrders.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('payments')}
              className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
            >
              View Ledger
            </button>
          </div>
          {pendingOrders.length === 0 ? (
            <p className="text-xs text-[#737373] py-2">No pending payment approvals at the desk.</p>
          ) : (
            <div className="divide-y divide-[#242424] rounded-lg border border-[#262626] bg-[#121212]">
              {pendingOrders.slice(0, 5).map((ord) => (
                <div
                  key={ord.orderId}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">
                      {ord.memberName} · <span className="tabular-nums">{formatInr(ord.amountInr)}</span>
                    </p>
                    <p className="text-[11px] text-[#737373] truncate">
                      {ord.planName} · {ord.paymentMethod.replace('_', ' ')}
                    </p>
                  </div>
                  {staffPermissions.verifyPayments && (
                    <button
                      type="button"
                      onClick={() => void onVerifyOrder(ord, 'verified')}
                      className="h-8 rounded-lg bg-[#DC2626] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer shrink-0"
                    >
                      Confirm &amp; Activate
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-4">
          {(expiryOrInactiveMembers.length > 0 || expiringSoonMembers.length > 0) && (
            <div className="flex items-start gap-2 rounded-lg border border-[#262626] bg-[#161616] px-3.5 py-2.5 text-xs text-[#D4D4D4]">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#A3A3A3] mt-0.5" strokeWidth={1.75} />
              <span>
                {expiringSoonMembers.length} expiring soon · {expiryOrInactiveMembers.length}{' '}
                inactive, expired, or restricted memberships — remind eligible members at desk to renew.
              </span>
            </div>
          )}

          {/* Separate Card 1: Recent Check-Ins */}
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold tracking-tight text-white flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Recent Check-Ins</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('enquiries')}
                className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
              >
                Enquiries ({openEnquiries.length})
              </button>
            </div>
            <div className="divide-y divide-[#242424] border-t border-[#242424]">
              {attendanceRecords.slice(0, 4).map((r) => (
                <div key={r.recordId} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-white truncate">
                    {r.memberName}{' '}
                    <span className="text-[10px] text-[#737373]">
                      ({r.status === 'checked_in' ? 'In' : 'Out'})
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-[#737373] tabular-nums shrink-0">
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
                <p className="pt-2.5 text-xs text-[#737373]">No check-ins yet.</p>
              )}
            </div>
          </div>

          {/* Separate Card 2: Group Studio Slots */}
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-3">
            <h3 className="text-[14px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Group Studio Slots</span>
            </h3>
            <div className="divide-y divide-[#242424] border-t border-[#242424]">
              {(scheduleSessions.length > 0 ? scheduleSessions : getStoredScheduleSessions())
                .slice(0, 4)
                .map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#D4D4D4] truncate">{s.className}</span>
                    <span className="text-[11px] text-[#737373] shrink-0 tabular-nums">{s.slotLabel}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
