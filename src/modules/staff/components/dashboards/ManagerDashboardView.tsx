/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  DollarSign,
  AlertTriangle,
  MessageSquare,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { getStoredScheduleSessions } from '../../../../data/scheduleData';
import { formatAttendanceMethodLabel } from '../../../../lib/membershipLifecycleService';
import { isOpenOrderStatus } from '../../../../lib/paymentService';
import { computeRenewalDashboardCounts } from '../../../../lib/renewalFollowUpService';
import { formatInr, isTodayIso, StaffPortalSharedProps } from '../../types/staffPortal';
import { StaffCrowdModule } from '../StaffCrowdModule';

export const ManagerDashboardView: React.FC<StaffPortalSharedProps> = ({
  staffPermissions,
  members,
  orders,
  enquiries,
  attendanceRecords,
  expectedPlans = [],
  classBookings,
  scheduleSessions,
  staffRoles,
  announcements,
  crowdConfig,
  paymentTransactions = [],
  renewalFollowUps = [],
  managedPlans = [],
  onNavigateSection,
}) => {
  const activeMembers = members.filter(
    (m) => m.membershipStatus === 'active' || m.membershipStatus === 'expiring_soon'
  ).length;
  const expiringSoonCount = members.filter((m) => m.membershipStatus === 'expiring_soon').length;
  const expiringOrInactive = members.filter(
    (m) =>
      m.membershipStatus === 'expired' ||
      m.membershipStatus === 'inactive' ||
      m.membershipStatus === 'suspended' ||
      m.membershipStatus === 'cancelled'
  ).length;
  const todayAttendance = attendanceRecords.filter((a) => isTodayIso(a.createdAtIso)).length;
  const openEnquiries = enquiries.filter(
    (e) =>
      e.status === 'new' ||
      e.status === 'contacted' ||
      e.status === 'interested' ||
      e.status === 'trial_scheduled'
  ).length;
  const pendingOrders = orders.filter((o) => isOpenOrderStatus(o.status)).length;
  const monthlyRevenue = orders
    .filter((o) => o.status === 'verified' && o.createdAtIso)
    .filter((o) => {
      const d = new Date(o.createdAtIso);
      const n = new Date();
      return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
    })
    .reduce((sum, o) => sum + (o.amountInr || 0), 0);

  const renewalMetrics = computeRenewalDashboardCounts(
    members,
    orders,
    paymentTransactions,
    renewalFollowUps,
    managedPlans
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#EF3340]">
            OPERATIONS CONTROL · MANAGER ACCESS
          </p>
          <h2 className="font-display text-2xl font-bold uppercase text-white mt-0.5">
            Daily Club Operations &amp; Floor Management
          </h2>
          <p className="text-xs text-[#8E8E8E] mt-1">
            Modules displayed below reflect permissions granted by the Club Owner.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {staffPermissions.viewAttendance && (
            <button
              type="button"
              onClick={() => onNavigateSection('attendance')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-3.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer whitespace-nowrap"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Attendance &amp; Occupancy</span>
            </button>
          )}
          {staffPermissions.viewEnquiries && (
            <button
              type="button"
              onClick={() => onNavigateSection('enquiries')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3.5 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#EF3340]" />
              <span>Enquiries ({openEnquiries})</span>
            </button>
          )}
        </div>
      </div>

      {/* Permission-Aware Operational KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Today&apos;s Check-Ins</span>
            <ClipboardCheck className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">{todayAttendance}</p>
          <p className="text-[11px] text-[#7A7A7A]">Logged today</p>
        </div>

        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Active Members</span>
            <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">{activeMembers}</p>
          <p className="text-[11px] text-[#7A7A7A]">
            {expiringSoonCount} expiring soon &middot; {expiringOrInactive} expired/restricted
          </p>
        </div>

        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Staff Roster</span>
            <Users className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {staffRoles.filter((s) => s.active).length}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">Active coaches &amp; front desk</p>
        </div>

        {staffPermissions.viewFinancialReports ? (
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Monthly Revenue</span>
              <CreditCard className="h-4 w-4 text-[#10B981]" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">
              {formatInr(monthlyRevenue)}
            </p>
            <p className="text-[11px] text-[#7A7A7A]">{pendingOrders} pending orders</p>
          </div>
        ) : (
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Enquiries Open</span>
              <MessageSquare className="h-4 w-4 text-[#EF3340]" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{openEnquiries}</p>
            <p className="text-[11px] text-[#7A7A7A]">Requiring follow-up</p>
          </div>
        )}
      </div>

      {/* Renewals & Dues Follow-Up System */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E1E1E] pb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#EF3340]" />
              <span>Membership Renewals &amp; Dues Queue</span>
            </h3>
            <p className="text-[11px] text-[#8E8E8E] mt-0.5">
              Track expiring passes, expired members, pending balance collections, and calls due today.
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
            <p className="text-[10px] text-[#7A7A7A]">Due within 7–15 days</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-lg border border-[#262626] bg-[#0A0A0A] hover:border-[#EF3340] p-3.5 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Expired Members</span>
              <AlertTriangle className="h-3.5 w-3.5 text-[#EF3340]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#FCA5A5] tabular-nums">
              {renewalMetrics.expiredCount}
            </p>
            <p className="text-[10px] text-[#7A7A7A]">Awaiting reactivation</p>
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
              {formatInr(renewalMetrics.pendingBalanceTotalInr)} total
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
            <p className="text-[10px] text-[#7A7A7A]">Calls promised/due</p>
          </button>
        </div>
      </div>

      {/* Crowd Management (Owner permission controlled) */}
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
        onOpenAttendanceLedger={() => onNavigateSection('attendance')}
      />

      {/* Operations Grid: Today's Classes + Enquiries / Notices + Staff Team */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Today's Studio Schedule */}
        <div className="lg:col-span-5 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#EF3340]" />
              <span>Studio Classes</span>
            </h3>
            {staffPermissions.manageClasses && (
              <button
                type="button"
                onClick={() => onNavigateSection('classes')}
                className="text-xs font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
              >
                Manage
              </button>
            )}
          </div>
          <div className="divide-y divide-[#1E1E1E] rounded-lg border border-[#202020] bg-[#0B0B0B]">
            {(scheduleSessions.length > 0 ? scheduleSessions : getStoredScheduleSessions()).slice(0, 5).map((cls) => {
              const booked = classBookings.filter(
                (b) => b.status === 'booked' && b.classTitle === cls.className
              ).length;
              return (
                <div key={cls.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{cls.className}</p>
                    <p className="text-[11px] text-[#8E8E8E]">
                      {cls.day} &middot; {cls.slotLabel}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[#D4D4D4] tabular-nums shrink-0">
                    {booked} booked
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Notifications & Staff Attendance Activity */}
        <div className="lg:col-span-7 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#EF3340]" />
              <span>Announcements &amp; Recent Member Check-Ins</span>
            </h3>
            {staffPermissions.sendAnnouncements && (
              <button
                type="button"
                onClick={() => onNavigateSection('communication')}
                className="text-xs font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
              >
                Send Notice
              </button>
            )}
          </div>

          {announcements.length > 0 && (
            <div className="rounded-lg border border-[#2A181A] bg-[#170D0E] p-3.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF3340]">
                Latest Announcement &middot; {announcements[0].audience.replace('_', ' ')}
              </p>
              <p className="text-xs font-semibold text-white">{announcements[0].title}</p>
              <p className="text-[11px] text-[#C4C4C4] line-clamp-2">{announcements[0].message}</p>
            </div>
          )}

          <div className="divide-y divide-[#1E1E1E] rounded-lg border border-[#202020] bg-[#0B0B0B]">
            {attendanceRecords.length === 0 ? (
              <p className="p-4 text-xs text-[#8E8E8E]">No check-ins logged today.</p>
            ) : (
              attendanceRecords.slice(0, 6).map((rec) => (
                <div key={rec.recordId} className="px-4 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-white">{rec.memberName}</p>
                    <p className="text-[11px] text-[#8E8E8E]">
                      {formatAttendanceMethodLabel(rec.checkInMethod)} &middot; {rec.notes || 'Entry recorded'}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[#7A7A7A] tabular-nums">
                    {rec.createdAtIso ? new Date(rec.createdAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Logged'}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#7A7A7A]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#EF3340]" />
            <span>
              Owner controls whether Manager can access Financials, Staff Creation, or Crowd Config in Settings.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
