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
import { FastMemberLookupPanel } from '../../../../components/attendance/FastMemberLookupPanel';
import { PermanentReceptionQrCard } from '../../../../components/attendance/PermanentReceptionQrCard';
import { getStoredScheduleSessions } from '../../../../data/scheduleData';
import {
  formatAttendanceMethodLabel,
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
import { StaffAttendanceDashboardCard } from '../attendance/StaffAttendanceDashboardCard';
import {
  AnnouncementSummaryWidget,
  TasksOverviewWidget,
} from '../widgets/OperationalOverviewWidgets';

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
  onOpenMemberProfile?: (memberUid: string) => void;
}

export const ReceptionistDashboardView: React.FC<ReceptionistDashboardViewProps> = (props) => {
  const {
    staffPermissions,
    members,
    orders,
    enquiries,
    attendanceRecords,
    expectedPlans = [],
    scheduleSessions,
    staffDutyRecords,
    announcements = [],
    announcementAcknowledgements = [],
    staffTasks = [],
    currentStaffUid,
    crowdConfig,
    paymentTransactions = [],
    renewalFollowUps = [],
    managedPlans = [],
    onDeskCheckIn,
    onRecordMemberDeparture,
    onVerifyOrder,
    onOpenReceptionQrDestination,
    onOpenMemberProfile,
    onNavigateSection,
  } = props;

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

      {/* Secondary Staff Shift & Attendance Quick Bar */}
      <StaffAttendanceDashboardCard {...props} />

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
                onClick={() => onNavigateSection('staff-attendance')}
                className="text-[11px] font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
              >
                Staff Attendance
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

        {/* Right: Reusable Fast Member Lookup & Live Check-In / Depart Roster */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => onNavigateSection('members')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#EF4444] hover:text-white transition-colors cursor-pointer"
            >
              <span>Open Full Members Directory</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <FastMemberLookupPanel
            members={members}
            attendanceRecords={attendanceRecords}
            canManageAttendance={Boolean(staffPermissions.viewAttendance)}
            title="Fast Member Status Lookup"
            subtitle="Search by name, phone number, or member ID to verify pass validity and record arrival or confirmed check-out."
            maxResults={6}
            onCheckIn={async (memberUid) => {
              const member = members.find((m) => m.uid === memberUid);
              if (!member) return { allowed: false, message: 'Member not found.' };
              const ok = await onDeskCheckIn(member);
              return {
                allowed: ok !== false,
                message:
                  ok !== false
                    ? `${member.displayName} checked in.`
                    : `Could not check in ${member.displayName}.`,
              };
            }}
            onDepart={async (memberUid, recordId) => {
              const ok = await onRecordMemberDeparture(memberUid, recordId);
              return {
                success: ok !== false,
                error: ok === false ? 'Could not complete check-out.' : undefined,
              };
            }}
            onOpenMemberProfile={(memberUid) => {
              if (onOpenMemberProfile) {
                onOpenMemberProfile(memberUid);
              } else {
                onNavigateSection('members');
              }
            }}
          />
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

      {/* Compact Announcements & Assigned Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AnnouncementSummaryWidget
          announcements={announcements}
          acknowledgements={announcementAcknowledgements}
          currentUid={currentStaffUid}
          staffRole="receptionist"
          viewerType="staff"
          onOpenAnnouncements={() => onNavigateSection('announcements')}
        />
        <TasksOverviewWidget
          staffTasks={staffTasks}
          staffRole="receptionist"
          staffPermissions={staffPermissions}
          currentStaffUid={currentStaffUid}
          onNavigateSection={onNavigateSection}
        />
      </div>
    </div>
  );
};
