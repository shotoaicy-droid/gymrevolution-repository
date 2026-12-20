/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  Filter,
  Layers,
  Megaphone,
  MessageSquare,
  Phone,
  RefreshCw,
  Shield,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  X,
  DollarSign,
} from 'lucide-react';
import { formatAttendanceMethodLabel } from '../../../../lib/membershipLifecycleService';
import { isOpenOrderStatus } from '../../../../lib/paymentService';
import { computeRenewalDashboardCounts } from '../../../../lib/renewalFollowUpService';
import { formatInr, isTodayIso, StaffPortalSharedProps } from '../../types/staffPortal';
import { StaffCrowdModule } from '../StaffCrowdModule';

interface OwnerDashboardViewProps extends StaffPortalSharedProps {
  onOpenTeamSettingsTab?: () => void;
  onOpenUpiSettings?: () => void;
}

type TimeFilter = 'today' | 'this_week' | 'this_month' | 'custom';
type ActivityTab = 'all' | 'checkins' | 'payments' | 'registrations' | 'enquiries';
type AlertsTab = 'expiring_soon' | 'expired' | 'pending_dues';

export const OwnerDashboardView: React.FC<OwnerDashboardViewProps> = ({
  staffRole,
  members = [],
  orders = [],
  enquiries = [],
  attendanceRecords = [],
  expectedPlans = [],
  classBookings = [],
  scheduleSessions = [],
  staffRoles = [],
  crowdConfig,
  paymentTransactions = [],
  renewalFollowUps = [],
  managedPlans = [],
  onNavigateSection,
  onOpenUpiSettings,
}) => {
  // Permission Guard: Only authorized owners should access executive financial and business records
  if (staffRole !== 'owner') {
    return (
      <div className="rounded-2xl border border-rose-950/60 bg-[#160B0D] p-8 text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-full bg-rose-950/80 border border-rose-800 flex items-center justify-center text-[#EF3340]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h3 className="font-display text-xl font-bold uppercase text-white">
          Executive Access Restricted
        </h3>
        <p className="text-xs text-[#C4C4C4] max-w-md mx-auto">
          Confidential financial and executive analytics are restricted to authorized Club Owners only.
          Operational metrics are available in your respective role dashboard.
        </p>
        <button
          type="button"
          onClick={() => onNavigateSection('attendance')}
          className="rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-5 py-2.5 text-xs font-bold uppercase text-white cursor-pointer"
        >
          Return to Operational Terminal
        </button>
      </div>
    );
  }

  // Filter States
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('this_month');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Activity & Alert Tabs
  const [activityTab, setActivityTab] = useState<ActivityTab>('all');
  const [alertsTab, setAlertsTab] = useState<AlertsTab>('expiring_soon');

  // Filter evaluation helper
  const isInFilterRange = (isoString?: string): boolean => {
    if (!isoString) return false;
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return false;
    const now = new Date();

    if (timeFilter === 'today') {
      return isTodayIso(isoString);
    }
    if (timeFilter === 'this_week') {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      return d >= sevenDaysAgo && d <= now;
    }
    if (timeFilter === 'this_month') {
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }
    if (timeFilter === 'custom') {
      const start = customStartDate ? new Date(customStartDate) : new Date(0);
      const end = customEndDate ? new Date(customEndDate) : new Date();
      end.setHours(23, 59, 59, 999);
      return d >= start && d <= end;
    }
    return true;
  };

  // 1. Total Active Members
  const totalMembers = members.length;
  const activeMembers = members.filter(
    (m) => m.membershipStatus === 'active' || m.membershipStatus === 'expiring_soon'
  );
  const activeMembersCount = activeMembers.length;
  const expiringSoonMembers = members.filter((m) => m.membershipStatus === 'expiring_soon');
  const expiredMembers = members.filter((m) => m.membershipStatus === 'expired');
  const expiredOrInactiveCount = members.filter(
    (m) =>
      m.membershipStatus === 'expired' ||
      m.membershipStatus === 'inactive' ||
      m.membershipStatus === 'suspended' ||
      m.membershipStatus === 'cancelled'
  ).length;

  // Renewal and dues follow-up real-time metrics
  const renewalMetrics = useMemo(() => {
    return computeRenewalDashboardCounts(
      members,
      orders,
      paymentTransactions,
      renewalFollowUps,
      managedPlans
    );
  }, [members, orders, paymentTransactions, renewalFollowUps, managedPlans]);

  // 2. New Members This Month (or selected period)
  const newMembersInPeriod = members.filter((m) => isInFilterRange(m.joinedAtIso));
  const newMembersToday = members.filter((m) => isTodayIso(m.joinedAtIso));

  // 3. Today's Attendance & Period Attendance
  const todayAttendanceRecords = attendanceRecords.filter((a) => isTodayIso(a.createdAtIso));
  const todayAttendanceCount = todayAttendanceRecords.length;
  const periodAttendanceCount = attendanceRecords.filter((a) => isInFilterRange(a.createdAtIso)).length;

  // 4. Today's Payment Collections (Verified)
  const verifiedOrders = orders.filter((o) => o.status === 'verified');
  const todayVerifiedOrders = verifiedOrders.filter((o) => isTodayIso(o.createdAtIso));
  const todayCollectionsInr = todayVerifiedOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0);

  // 5. Monthly Revenue (or Filter Period Revenue)
  const now = new Date();
  const monthlyRevenueInr = verifiedOrders
    .filter((o) => {
      if (!o.createdAtIso) return false;
      const d = new Date(o.createdAtIso);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    })
    .reduce((sum, o) => sum + (o.amountInr || 0), 0);

  const periodRevenueInr = verifiedOrders
    .filter((o) => isInFilterRange(o.createdAtIso))
    .reduce((sum, o) => sum + (o.amountInr || 0), 0);

  const totalLifetimeRevenueInr = verifiedOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0);

  // 6. Pending Member Payments (open Direct UPI or pending verification orders)
  const pendingOrdersList = orders.filter((o) => isOpenOrderStatus(o.status));
  const pendingRevenueInr = pendingOrdersList.reduce((sum, o) => sum + (o.amountInr || 0), 0);

  // 7. Memberships Expiring Soon
  const expiringSoonCount = expiringSoonMembers.length;

  // 8. Total Enquiries & Conversions
  const totalEnquiriesCount = enquiries.length;
  const newEnquiriesCount = enquiries.filter((e) => e.status === 'new').length;
  const convertedEnquiriesCount = enquiries.filter((e) => e.status === 'converted').length;

  // Revenue Breakdown by Payment Method
  const revenueByMethod = useMemo(() => {
    let upi = 0;
    let frontDesk = 0;
    let card = 0;

    verifiedOrders.forEach((o) => {
      const amt = o.amountInr || 0;
      if (o.paymentMethod === 'upi') upi += amt;
      else if (o.paymentMethod === 'front_desk') frontDesk += amt;
      else card += amt;
    });

    const total = upi + frontDesk + card || 1;
    return {
      upi,
      frontDesk,
      card,
      upiPct: Math.round((upi / total) * 100),
      frontDeskPct: Math.round((frontDesk / total) * 100),
      cardPct: Math.round((card / total) * 100),
    };
  }, [verifiedOrders]);

  // Membership Sales Breakdown by Plan
  const planSalesBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    activeMembers.forEach((m) => {
      const pName = m.planName || 'Standard Access';
      map[pName] = (map[pName] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [activeMembers]);

  // Last 7 Days Attendance Trend
  const last7DaysTrend = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const dt = new Date();
      dt.setDate(dt.getDate() - (6 - idx));
      const dayStr = dt.toLocaleDateString('en-IN', { weekday: 'short' });
      const count = attendanceRecords.filter((rec) => {
        if (!rec.createdAtIso) return false;
        const rd = new Date(rec.createdAtIso);
        return (
          rd.getFullYear() === dt.getFullYear() &&
          rd.getMonth() === dt.getMonth() &&
          rd.getDate() === dt.getDate()
        );
      }).length;
      return { dayStr, count };
    });
  }, [attendanceRecords]);
  const maxDayAtt = Math.max(1, ...last7DaysTrend.map((d) => d.count));

  // Last 6 Months Revenue Trajectory
  const last6MonthsRevenue = useMemo(() => {
    return Array.from({ length: 6 }, (_, idx) => {
      const dt = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
      const label = dt.toLocaleDateString('en-IN', { month: 'short' });
      const rev = verifiedOrders
        .filter((o) => {
          if (!o.createdAtIso) return false;
          const od = new Date(o.createdAtIso);
          return od.getFullYear() === dt.getFullYear() && od.getMonth() === dt.getMonth();
        })
        .reduce((acc, o) => acc + (o.amountInr || 0), 0);
      return { label, rev };
    });
  }, [now, verifiedOrders]);
  const maxMonthRev = Math.max(1000, ...last6MonthsRevenue.map((m) => m.rev));

  // Today's Activity Feed Items
  const activityItems = useMemo(() => {
    const list: Array<{
      id: string;
      type: 'checkin' | 'payment' | 'registration' | 'enquiry';
      title: string;
      meta: string;
      timeIso: string;
      badgeText?: string;
      badgeType?: 'green' | 'amber' | 'red' | 'gray';
      actionSection: StaffPortalSharedProps['staffRole'] extends any ? Parameters<StaffPortalSharedProps['onNavigateSection']>[0] : never;
    }> = [];

    // Check-ins
    attendanceRecords.slice(0, 8).forEach((a) => {
      const methodLabel = formatAttendanceMethodLabel(a.checkInMethod);
      list.push({
        id: `att_${a.recordId}`,
        type: 'checkin',
        title: `${a.memberName} ${a.status === 'checked_in' ? 'checked in' : 'visited gym'}`,
        meta: `Method: ${methodLabel} · ${a.notes || 'Gym Floor Entry'}`,
        timeIso: a.checkInAtIso || a.createdAtIso,
        badgeText: a.status === 'checked_in' ? `Inside · ${methodLabel}` : methodLabel,
        badgeType: 'green',
        actionSection: 'attendance',
      });
    });

    // Payments
    orders.slice(0, 8).forEach((o) => {
      list.push({
        id: `ord_${o.orderId}`,
        type: 'payment',
        title: `${o.memberName} · ${o.planName}`,
        meta: `${formatInr(o.amountInr)} via ${o.paymentMethod.toUpperCase()} · Status: ${o.status.replace('_', ' ')}`,
        timeIso: o.createdAtIso,
        badgeText: o.status === 'verified' ? 'Verified' : 'Pending',
        badgeType: o.status === 'verified' ? 'green' : 'amber',
        actionSection: 'payments',
      });
    });

    // Registrations
    members
      .filter((m) => m.joinedAtIso)
      .slice(0, 6)
      .forEach((m) => {
        list.push({
          id: `reg_${m.uid}`,
          type: 'registration',
          title: `New Member: ${m.displayName}`,
          meta: `Plan: ${m.planName} · Phone: ${m.phone || 'Not given'}`,
          timeIso: m.joinedAtIso || '',
          badgeText: 'New Signup',
          badgeType: 'green',
          actionSection: 'members',
        });
      });

    // Enquiries
    enquiries.slice(0, 6).forEach((e) => {
      list.push({
        id: `enq_${e.enquiryId}`,
        type: 'enquiry',
        title: `Enquiry from ${e.name}`,
        meta: `Interest: ${e.interest} · ${e.phone} · Status: ${e.status}`,
        timeIso: e.createdAtIso,
        badgeText: e.status === 'new' ? 'New Lead' : e.status,
        badgeType: e.status === 'new' ? 'amber' : 'gray',
        actionSection: 'enquiries',
      });
    });

    list.sort((a, b) => (b.timeIso || '').localeCompare(a.timeIso || ''));
    return list;
  }, [attendanceRecords, orders, members, enquiries]);

  const filteredActivityItems = useMemo(() => {
    if (activityTab === 'all') return activityItems.slice(0, 8);
    if (activityTab === 'checkins') return activityItems.filter((i) => i.type === 'checkin').slice(0, 8);
    if (activityTab === 'payments') return activityItems.filter((i) => i.type === 'payment').slice(0, 8);
    if (activityTab === 'registrations') return activityItems.filter((i) => i.type === 'registration').slice(0, 8);
    return activityItems.filter((i) => i.type === 'enquiry').slice(0, 8);
  }, [activityItems, activityTab]);

  return (
    <div className="space-y-6">
      {/* 1. Executive Header & Date Filters */}
      <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-5 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#E11D2E] animate-pulse" />
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#EF3340]">
                GYM REVOLUTION · EXECUTIVE COMMAND CENTER
              </p>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white mt-1">
              Owner Business Dashboard
            </h2>
            <p className="text-xs text-[#A1A1A1] mt-1">
              Live Indian gym business metrics, collections, dues, membership alerts, and attendance streams.
            </p>
          </div>

          {/* Time Filter Controls */}
          <div className="flex flex-wrap items-center gap-2 bg-[#161616] border border-[#262626] p-1.5 rounded-xl self-start lg:self-auto">
            {(['today', 'this_week', 'this_month', 'custom'] as const).map((filterOpt) => (
              <button
                key={filterOpt}
                type="button"
                onClick={() => setTimeFilter(filterOpt)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  timeFilter === filterOpt
                    ? 'bg-[#E11D2E] text-white shadow-md shadow-[#E11D2E]/25'
                    : 'text-[#8E8E8E] hover:text-white'
                }`}
              >
                {filterOpt === 'today'
                  ? 'Today'
                  : filterOpt === 'this_week'
                  ? 'This Week'
                  : filterOpt === 'this_month'
                  ? 'This Month'
                  : 'Custom'}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Range Picker */}
        {timeFilter === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#1C1C1C] text-xs">
            <span className="text-[#8E8E8E] font-semibold uppercase text-[10px]">Date Range:</span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="rounded-lg border border-[#2A2A2A] bg-[#0A0A0A] px-2.5 py-1 text-xs text-white"
              />
              <span className="text-[#8E8E8E]">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="rounded-lg border border-[#2A2A2A] bg-[#0A0A0A] px-2.5 py-1 text-xs text-white"
              />
            </div>
          </div>
        )}

        {/* Quick Actions Bar */}
        <div className="pt-4 border-t border-[#1C1C1C] flex flex-wrap items-center gap-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#737373] mr-1 hidden sm:inline">
            Quick Actions:
          </span>
          <button
            type="button"
            onClick={() => onNavigateSection('members')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E11D2E] hover:bg-[#DC2626] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#E11D2E]/25 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Add Member</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('payments')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2C2C] bg-[#181818] hover:border-[#E11D2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
          >
            <CreditCard className="h-3.5 w-3.5 text-[#EF3340]" />
            <span>Record Payment</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('attendance')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2C2C] bg-[#181818] hover:border-[#E11D2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-[#EF3340]" />
            <span>Check Attendance</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2C2C] bg-[#181818] hover:border-[#E11D2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5 text-[#EF3340]" />
            <span>Add Membership Plan</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('enquiries')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2C2C] bg-[#181818] hover:border-[#E11D2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#EF3340]" />
            <span>View Enquiries ({enquiries.length})</span>
          </button>
          {onOpenUpiSettings && (
            <button
              type="button"
              onClick={onOpenUpiSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2C2C] bg-[#181818] hover:border-[#E11D2E] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
            >
              <CreditCard className="h-3.5 w-3.5 text-[#10B981]" />
              <span>UPI Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Key Statistics — 8 Core Executive Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Metric 1: Total Active Members */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-1.5 shadow-md">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Active Members</span>
            <Users className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">{activeMembersCount}</p>
          <p className="text-[11px] text-[#7A7A7A] truncate">
            {totalMembers} registered · {expiredOrInactiveCount} inactive/expired
          </p>
        </div>

        {/* Metric 2: New Members This Month / Period */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-1.5 shadow-md">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              New Members {timeFilter === 'today' ? 'Today' : 'in Period'}
            </span>
            <UserPlus className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {newMembersInPeriod.length}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">
            {newMembersToday.length} joined today
          </p>
        </div>

        {/* Metric 3: Today's Attendance */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-1.5 shadow-md">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Today&apos;s Attendance</span>
            <ClipboardCheck className="h-4 w-4 text-[#10B981]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {todayAttendanceCount}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">
            {periodAttendanceCount} check-in(s) in period
          </p>
        </div>

        {/* Metric 4: Today's Payment Collections */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-1.5 shadow-md">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Today&apos;s Collections</span>
            <CreditCard className="h-4 w-4 text-[#10B981]" />
          </div>
          <p className="font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {formatInr(todayCollectionsInr)}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">
            {todayVerifiedOrders.length} verified payment(s) today
          </p>
        </div>

        {/* Metric 5: Monthly Revenue (or Period Revenue) */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-1.5 shadow-md">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              {timeFilter === 'this_month' ? 'Monthly Revenue' : 'Period Revenue'}
            </span>
            <BarChart3 className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {formatInr(timeFilter === 'this_month' ? monthlyRevenueInr : periodRevenueInr)}
          </p>
          <p className="text-[11px] text-[#7A7A7A] truncate">
            Lifetime collections: {formatInr(totalLifetimeRevenueInr)}
          </p>
        </div>

        {/* Metric 6: Pending Member Payments */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-1.5 shadow-md">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Pending Payments</span>
            <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
          </div>
          <p className="font-display text-3xl font-bold text-[#FCD34D] tabular-nums">
            {formatInr(pendingRevenueInr)}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">
            {pendingOrdersList.length} unverified order(s)
          </p>
        </div>

        {/* Metric 7: Memberships Expiring Soon */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-1.5 shadow-md">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Expiring Soon</span>
            <Clock className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-[#FCA5A5] tabular-nums">
            {expiringSoonCount}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">
            Due within 7–15 days
          </p>
        </div>

        {/* Metric 8: Total Enquiries */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-1.5 shadow-md">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Enquiries &amp; Conversions</span>
            <MessageSquare className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {totalEnquiriesCount}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">
            {newEnquiriesCount} new &middot; {convertedEnquiriesCount} converted
          </p>
        </div>
      </div>

      {/* Renewal & Dues Follow-Up Operational Indicators */}
      <div className="rounded-2xl border border-[#242424] bg-[#111111] p-5 space-y-3 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E1E1E] pb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#EF3340]" />
              <span>Membership Renewals &amp; Balance Due Follow-Up</span>
            </h3>
            <p className="text-[11px] text-[#8E8E8E] mt-0.5">
              Real-time indicators across expiring passes, overdue accounts, and scheduled staff calls.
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

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Indicator 1: Members expiring soon */}
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-xl border border-[#262626] bg-[#0A0A0A] hover:border-[#F59E0B] p-4 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Expiring Soon</span>
              <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#FBBF24] tabular-nums">
              {renewalMetrics.expiringSoonCount}
            </p>
            <p className="text-[10px] text-[#7A7A7A]">Requires renewal outreach</p>
          </button>

          {/* Indicator 2: Expired members */}
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-xl border border-[#262626] bg-[#0A0A0A] hover:border-[#EF3340] p-4 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Expired Passes</span>
              <AlertTriangle className="h-3.5 w-3.5 text-[#EF3340]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#FCA5A5] tabular-nums">
              {renewalMetrics.expiredCount}
            </p>
            <p className="text-[10px] text-[#7A7A7A]">Overdue for reactivation</p>
          </button>

          {/* Indicator 3: Pending balance count & total amount */}
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-xl border border-[#262626] bg-[#0A0A0A] hover:border-[#FCD34D] p-4 text-left transition-colors cursor-pointer space-y-1"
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

          {/* Indicator 4: Follow-ups due today */}
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="rounded-xl border border-[#262626] bg-[#0A0A0A] hover:border-[#3B82F6] p-4 text-left transition-colors cursor-pointer space-y-1"
          >
            <div className="flex items-center justify-between text-[#8E8E8E]">
              <span className="text-[10px] font-bold uppercase tracking-wider">Follow-Ups Today</span>
              <Calendar className="h-3.5 w-3.5 text-[#93C5FD]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#93C5FD] tabular-nums">
              {renewalMetrics.followUpsDueTodayCount}
            </p>
            <p className="text-[10px] text-[#7A7A7A]">Scheduled or promised calls</p>
          </button>
        </div>
      </div>

      {/* 3. Live Crowd Management Module */}
      <StaffCrowdModule
        attendanceRecords={attendanceRecords}
        classBookings={classBookings}
        scheduleSessions={scheduleSessions}
        expectedPlans={expectedPlans}
        crowdConfig={crowdConfig}
        canManageCrowd
        onOpenSettings={() => onNavigateSection('settings')}
        onOpenAttendanceLedger={() => onNavigateSection('attendance')}
      />

      {/* 4. Membership Alerts & Revenue Trajectory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Membership Alerts Panel (Critical for Retention & Cash Flow) */}
        <div className="lg:col-span-7 rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#EF3340]" />
                <span>Membership Lifecycle Alerts</span>
              </h3>
              <p className="text-xs text-[#8E8E8E]">
                High-priority retention and payment collection action items.
              </p>
            </div>

            <div className="flex items-center gap-1 bg-[#161616] p-1 rounded-xl border border-[#262626]">
              <button
                type="button"
                onClick={() => setAlertsTab('expiring_soon')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase transition-all ${
                  alertsTab === 'expiring_soon' ? 'bg-[#E11D2E] text-white' : 'text-[#8E8E8E] hover:text-white'
                }`}
              >
                Expiring ({expiringSoonMembers.length})
              </button>
              <button
                type="button"
                onClick={() => setAlertsTab('expired')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase transition-all ${
                  alertsTab === 'expired' ? 'bg-[#E11D2E] text-white' : 'text-[#8E8E8E] hover:text-white'
                }`}
              >
                Expired ({expiredMembers.length})
              </button>
              <button
                type="button"
                onClick={() => setAlertsTab('pending_dues')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase transition-all ${
                  alertsTab === 'pending_dues' ? 'bg-[#E11D2E] text-white' : 'text-[#8E8E8E] hover:text-white'
                }`}
              >
                Dues ({pendingOrdersList.length})
              </button>
            </div>
          </div>

          {/* Alert Tab 1: Expiring Soon */}
          {alertsTab === 'expiring_soon' && (
            <div className="space-y-2.5">
              {expiringSoonMembers.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#8E8E8E] border border-dashed border-[#222] rounded-xl">
                  No memberships currently expiring within 15 days. Excellent member retention!
                </div>
              ) : (
                <div className="divide-y divide-[#1E1E1E] rounded-xl border border-[#222] bg-[#0A0A0A] overflow-hidden">
                  {expiringSoonMembers.slice(0, 5).map((m) => (
                    <div key={m.uid} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{m.displayName}</p>
                        <p className="text-[11px] text-[#A1A1A1] truncate">
                          Plan: {m.planName} · Expires: <span className="text-[#EF3340] font-semibold">{m.expiryDateIso || 'Soon'}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {m.phone && (
                          <a
                            href={`tel:${m.phone}`}
                            className="rounded-lg border border-[#2E2E2E] bg-[#161616] p-1.5 text-[#D4D4D4] hover:text-white hover:border-[#EF3340]"
                            title="Call Member"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigateSection('payments')}
                          className="rounded-lg bg-[#E11D2E] hover:bg-[#DC2626] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white"
                        >
                          Renew
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Alert Tab 2: Expired Members */}
          {alertsTab === 'expired' && (
            <div className="space-y-2.5">
              {expiredMembers.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#8E8E8E] border border-dashed border-[#222] rounded-xl">
                  No expired memberships on record.
                </div>
              ) : (
                <div className="divide-y divide-[#1E1E1E] rounded-xl border border-[#222] bg-[#0A0A0A] overflow-hidden">
                  {expiredMembers.slice(0, 5).map((m) => (
                    <div key={m.uid} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{m.displayName}</p>
                        <p className="text-[11px] text-rose-400 truncate">
                          Expired: {m.expiryDateIso || 'Past due date'} · Plan: {m.planName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateSection('payments')}
                        className="rounded-lg border border-[#2E2E2E] bg-[#161616] hover:border-[#EF3340] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white shrink-0"
                      >
                        Re-Engage
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Alert Tab 3: Pending Dues & Unverified Orders */}
          {alertsTab === 'pending_dues' && (
            <div className="space-y-2.5">
              {pendingOrdersList.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#8E8E8E] border border-dashed border-[#222] rounded-xl">
                  All member payment orders are verified. No pending cash collections!
                </div>
              ) : (
                <div className="divide-y divide-[#1E1E1E] rounded-xl border border-[#222] bg-[#0A0A0A] overflow-hidden">
                  {pendingOrdersList.slice(0, 5).map((o) => (
                    <div key={o.orderId} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{o.memberName}</p>
                        <p className="text-[11px] text-[#A1A1A1] truncate">
                          {formatInr(o.amountInr)} ({o.paymentMethod.toUpperCase()}) · {o.planName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateSection('payments')}
                        className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white shrink-0"
                      >
                        Verify Payment
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Revenue Breakdown by Payment Method & 6-Month Trajectory */}
        <div className="lg:col-span-5 rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-5 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#10B981]" />
              <span>Revenue Overview</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('reports')}
              className="text-xs font-semibold uppercase tracking-wider text-[#EF3340] hover:underline"
            >
              Reports
            </button>
          </div>

          {/* Payment Method Distribution */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Payment Method Share</p>
            <div className="space-y-2 text-xs">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-white">UPI (GPay / PhonePe / QR)</span>
                  <span className="font-bold text-white">{formatInr(revenueByMethod.upi)} ({revenueByMethod.upiPct}%)</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#202020] overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${revenueByMethod.upiPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-white">Front Desk (Cash / POS)</span>
                  <span className="font-bold text-white">{formatInr(revenueByMethod.frontDesk)} ({revenueByMethod.frontDeskPct}%)</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#202020] overflow-hidden">
                  <div className="h-full bg-[#E11D2E]" style={{ width: `${revenueByMethod.frontDeskPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-white">POS Card / Bank Transfer</span>
                  <span className="font-bold text-white">{formatInr(revenueByMethod.card)} ({revenueByMethod.cardPct}%)</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#202020] overflow-hidden">
                  <div className="h-full bg-amber-500" style={{ width: `${revenueByMethod.cardPct}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* 6-Month Revenue Bars */}
          <div className="pt-3 border-t border-[#1C1C1C] space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">6-Month Revenue Trend</p>
            <div className="h-28 flex items-end gap-2 pt-2">
              {last6MonthsRevenue.map((m) => {
                const hPct = Math.max(10, Math.round((m.rev / maxMonthRev) * 100));
                return (
                  <div key={m.label} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[9px] font-mono text-[#8E8E8E] tabular-nums">
                      {m.rev > 0 ? `₹${Math.round(m.rev / 1000)}k` : '₹0'}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full rounded-t bg-[#E11D2E] hover:bg-[#EF3340] transition-colors"
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-semibold uppercase text-[#8E8E8E]">{m.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Business Overview: Membership Sales & Weekly Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Membership Sales Summary */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#EF3340]" />
                <span>Membership Plan Distribution</span>
              </h3>
              <p className="text-xs text-[#8E8E8E]">Active enrolled athletes across membership tiers</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('memberships')}
              className="text-xs font-semibold uppercase tracking-wider text-[#EF3340] hover:underline"
            >
              Plans
            </button>
          </div>

          {planSalesBreakdown.length === 0 ? (
            <p className="text-xs text-[#8E8E8E] py-6 text-center">No active membership plans enrolled.</p>
          ) : (
            <div className="space-y-3">
              {planSalesBreakdown.map(([planTitle, count]) => {
                const pct = Math.round((count / (activeMembersCount || 1)) * 100);
                return (
                  <div key={planTitle} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-white">{planTitle}</span>
                      <span className="font-bold text-[#D4D4D4]">{count} Members ({pct}%)</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#202020] overflow-hidden">
                      <div className="h-full bg-[#E11D2E]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 7-Day Attendance Trend */}
        <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#EF3340]" />
                <span>7-Day Check-In Volume</span>
              </h3>
              <p className="text-xs text-[#8E8E8E]">Daily floor attendance across morning &amp; evening slots</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('attendance')}
              className="text-xs font-semibold uppercase tracking-wider text-[#EF3340] hover:underline"
            >
              Log
            </button>
          </div>

          <div className="h-40 flex items-end gap-3 pt-4">
            {last7DaysTrend.map((d, i) => {
              const hPct = Math.max(10, Math.round((d.count / maxDayAtt) * 100));
              return (
                <div key={`${d.dayStr}_${i}`} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-mono text-[#A1A1A1] tabular-nums">{d.count}</span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className="w-full rounded-t bg-white opacity-85 hover:opacity-100 transition-opacity"
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold uppercase text-[#8E8E8E]">{d.dayStr}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 6. Today's Activity Live Stream */}
      <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#EF3340]" />
              <span>Today&apos;s Operations &amp; Activity Stream</span>
            </h3>
            <p className="text-xs text-[#8E8E8E]">Real-time record updates across check-ins, orders, and inquiries.</p>
          </div>

          {/* Activity Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[#161616] p-1.5 rounded-xl border border-[#262626]">
            {(['all', 'checkins', 'payments', 'registrations', 'enquiries'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActivityTab(tab)}
                className={`rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  activityTab === tab ? 'bg-[#E11D2E] text-white shadow' : 'text-[#8E8E8E] hover:text-white'
                }`}
              >
                {tab === 'all'
                  ? 'All'
                  : tab === 'checkins'
                  ? 'Check-Ins'
                  : tab === 'payments'
                  ? 'Payments'
                  : tab === 'registrations'
                  ? 'Signups'
                  : 'Enquiries'}
              </button>
            ))}
          </div>
        </div>

        {filteredActivityItems.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#8E8E8E] border border-dashed border-[#222] rounded-xl">
            No activity records found matching this category filter.
          </div>
        ) : (
          <div className="divide-y divide-[#1E1E1E] rounded-xl border border-[#202020] bg-[#0A0A0A] overflow-hidden">
            {filteredActivityItems.map((act) => (
              <div
                key={act.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#141414] transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-white truncate">{act.title}</p>
                    {act.badgeText && (
                      <span
                        className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                          act.badgeType === 'green'
                            ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                            : act.badgeType === 'amber'
                            ? 'bg-amber-950/80 text-amber-400 border border-amber-800'
                            : 'bg-[#222] text-[#A1A1A1]'
                        }`}
                      >
                        {act.badgeText}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#8E8E8E] truncate">{act.meta}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11px] font-mono text-[#7A7A7A] tabular-nums">
                    {act.timeIso ? new Date(act.timeIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection(act.actionSection)}
                    className="p-1.5 rounded-lg border border-[#2E2E2E] bg-[#161616] text-[#A1A1A1] hover:text-white hover:border-[#EF3340] cursor-pointer"
                    title="View Section"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
