/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  MessageSquare,
  ShieldCheck,
  Users,
  Wallet,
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
    <div
      className="font-sans space-y-6"
      style={{ '--font-display': 'var(--font-sans)' } as React.CSSProperties}
    >
      {/* Quick Actions Row */}
      {(staffPermissions.viewAttendance || staffPermissions.viewEnquiries) && (
        <div className="flex flex-wrap items-center justify-start gap-2">
          {staffPermissions.viewAttendance && (
            <button
              type="button"
              onClick={() => onNavigateSection('attendance')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] cursor-pointer whitespace-nowrap transition-colors"
            >
              <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Attendance</span>
            </button>
          )}
          {staffPermissions.viewEnquiries && (
            <button
              type="button"
              onClick={() => onNavigateSection('enquiries')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#161616] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:border-[#444444] cursor-pointer whitespace-nowrap transition-colors"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Enquiries ({openEnquiries})</span>
            </button>
          )}
        </div>
      )}

      {/* Unified Hairline KPI Strip */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Today&apos;s Check-Ins
            </span>
            <ClipboardCheck className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {todayAttendance}
          </p>
          <p className="text-xs text-[#737373]">Logged today</p>
        </div>

        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Active Members
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {activeMembers}
          </p>
          <p className="text-xs text-[#737373] truncate">
            {expiringSoonCount} expiring · {expiringOrInactive} expired/restricted
          </p>
        </div>

        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Staff Roster
            </span>
            <Users className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {staffRoles.filter((s) => s.active).length}
          </p>
          <p className="text-xs text-[#737373]">Active coaches &amp; front desk</p>
        </div>

        {staffPermissions.viewFinancialReports ? (
          <div className="bg-[#121212] p-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
                Monthly Revenue
              </span>
              <CreditCard className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
            </div>
            <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
              {formatInr(monthlyRevenue)}
            </p>
            <p className="text-xs text-[#737373]">{pendingOrders} pending orders</p>
          </div>
        ) : (
          <div className="bg-[#121212] p-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
                Enquiries Open
              </span>
              <MessageSquare className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
            </div>
            <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
              {openEnquiries}
            </p>
            <p className="text-xs text-[#737373]">Requiring follow-up</p>
          </div>
        )}
      </div>

      {/* Membership Renewals & Dues Queue (Single-Layer Hairline Grid) */}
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
              sub: 'Due within 7–15 days',
              icon: Clock,
              iconActive: 'text-[#FBBF24]',
              accent: renewalMetrics.expiringSoonCount > 0 ? 'text-[#FCD34D]' : 'text-white',
              active: renewalMetrics.expiringSoonCount > 0,
            },
            {
              label: 'Expired Members',
              value: renewalMetrics.expiredCount,
              sub: 'Awaiting reactivation',
              icon: AlertTriangle,
              iconActive: 'text-[#EF4444]',
              accent: renewalMetrics.expiredCount > 0 ? 'text-[#FCA5A5]' : 'text-white',
              active: renewalMetrics.expiredCount > 0,
            },
            {
              label: 'Balance Due',
              value: renewalMetrics.pendingBalanceCount,
              sub: `${formatInr(renewalMetrics.pendingBalanceTotalInr)} total`,
              icon: Wallet,
              iconActive: 'text-[#FCD34D]',
              accent: renewalMetrics.pendingBalanceCount > 0 ? 'text-[#FCD34D]' : 'text-white',
              active: renewalMetrics.pendingBalanceCount > 0 || renewalMetrics.pendingBalanceTotalInr > 0,
            },
            {
              label: 'Follow-Ups Today',
              value: renewalMetrics.followUpsDueTodayCount,
              sub: 'Calls promised/due',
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

      {/* Live Crowd Management Module (exact Owner charts & occupancy card) */}
      <StaffCrowdModule
        attendanceRecords={attendanceRecords}
        classBookings={classBookings}
        scheduleSessions={scheduleSessions}
        expectedPlans={expectedPlans}
        crowdConfig={crowdConfig}
        canManageCrowd={staffPermissions.manageCrowdSettings}
        unifiedTypography
        onOpenSettings={
          staffPermissions.manageCrowdSettings ? () => onNavigateSection('settings') : undefined
        }
        onOpenAttendanceLedger={() => onNavigateSection('attendance')}
      />

      {/* Operations Grid: Today's Classes + Announcements / Recent Check-Ins */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Studio Schedule */}
        <div className="lg:col-span-5 rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Studio Classes</span>
            </h3>
            {staffPermissions.manageClasses && (
              <button
                type="button"
                onClick={() => onNavigateSection('classes')}
                className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
              >
                Manage
              </button>
            )}
          </div>
          <div className="divide-y divide-[#242424] border-t border-[#242424]">
            {(scheduleSessions.length > 0 ? scheduleSessions : getStoredScheduleSessions())
              .slice(0, 5)
              .map((cls) => {
                const booked = classBookings.filter(
                  (b) => b.status === 'booked' && b.classTitle === cls.className
                ).length;
                return (
                  <div
                    key={cls.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">{cls.className}</p>
                      <p className="text-[11px] text-[#737373]">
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

        {/* Announcements */}
        <div className="lg:col-span-7 rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Announcements</span>
            </h3>
            {staffPermissions.sendAnnouncements && (
              <button
                type="button"
                onClick={() => onNavigateSection('communication')}
                className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
              >
                Send Notice
              </button>
            )}
          </div>

          {announcements.length === 0 ? (
            <p className="border-t border-[#242424] pt-3 text-xs text-[#737373]">
              No announcements published yet.
            </p>
          ) : (
            <div className="border-t border-[#242424] divide-y divide-[#242424]">
              {announcements.slice(0, 4).map((ann) => (
                <div key={ann.announcementId} className="py-2.5 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white truncate">{ann.title}</p>
                    <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#737373] shrink-0">
                      {ann.audience.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[#A3A3A3] line-clamp-2">{ann.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
