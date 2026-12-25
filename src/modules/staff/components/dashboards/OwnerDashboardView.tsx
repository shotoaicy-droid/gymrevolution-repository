/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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

const TIME_FILTER_OPTIONS: ReadonlyArray<{ value: TimeFilter; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'custom', label: 'Custom' },
];

const ACTIVITY_TAB_OPTIONS: ReadonlyArray<{ value: ActivityTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'checkins', label: 'Check-Ins' },
  { value: 'payments', label: 'Payments' },
  { value: 'registrations', label: 'Signups' },
  { value: 'enquiries', label: 'Enquiries' },
];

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
        <div className="mx-auto h-12 w-12 rounded-full bg-rose-950/80 border border-rose-800 flex items-center justify-center text-[#EF4444]">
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
          className="rounded-xl bg-[#DC2626] hover:bg-[#EF4444] px-5 py-2.5 text-xs font-bold uppercase text-white cursor-pointer"
        >
          Return to Operational Terminal
        </button>
      </div>
    );
  }

  // Filter States
  const shouldReduceMotion = useReducedMotion();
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

  // Filter evaluation helper (local-timezone safe)
  const isInFilterRange = (isoString?: string): boolean => {
    if (!isoString) return false;
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return false;
    const nowLocal = new Date();

    if (timeFilter === 'today') {
      return isTodayIso(isoString);
    }
    if (timeFilter === 'this_week') {
      const start = new Date(nowLocal);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      const end = new Date(nowLocal);
      end.setHours(23, 59, 59, 999);
      return d >= start && d <= end;
    }
    if (timeFilter === 'this_month') {
      return d.getMonth() === nowLocal.getMonth() && d.getFullYear() === nowLocal.getFullYear();
    }
    if (timeFilter === 'custom') {
      const parseLocalDate = (ymd: string, endOfDay: boolean) => {
        const [y, m, day] = ymd.split('-').map(Number);
        if (!y || !m || !day) return null;
        return endOfDay
          ? new Date(y, m - 1, day, 23, 59, 59, 999)
          : new Date(y, m - 1, day, 0, 0, 0, 0);
      };
      const start = (customStartDate && parseLocalDate(customStartDate, false)) || new Date(0);
      const end = (customEndDate && parseLocalDate(customEndDate, true)) || nowLocal;
      return d >= start && d <= end;
    }
    return true;
  };

  const periodLabels = {
    today: {
      revenue: "Today's Revenue",
      collections: "Today's Collections",
      newMembers: 'New Today',
      short: 'today',
      badge: 'Today',
    },
    this_week: {
      revenue: 'Weekly Revenue',
      collections: 'Weekly Collections',
      newMembers: 'New This Week',
      short: 'this week',
      badge: 'This Week',
    },
    this_month: {
      revenue: 'Monthly Revenue',
      collections: 'Monthly Collections',
      newMembers: 'New This Month',
      short: 'this month',
      badge: 'This Month',
    },
    custom: {
      revenue: 'Period Revenue',
      collections: 'Period Collections',
      newMembers: 'New in Range',
      short: 'in range',
      badge: 'Custom Range',
    },
  }[timeFilter];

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

  // 2. New Members in selected period
  const newMembersInPeriod = members.filter((m) => isInFilterRange(m.joinedAtIso));
  const newMembersToday = members.filter((m) => isTodayIso(m.joinedAtIso));

  // 3. Attendance in selected period
  const todayAttendanceRecords = attendanceRecords.filter((a) => isTodayIso(a.createdAtIso));
  const todayAttendanceCount = todayAttendanceRecords.length;
  const periodAttendanceCount = attendanceRecords.filter((a) => isInFilterRange(a.createdAtIso)).length;

  // 4. Verified Payment Orders & Collections in selected period
  const verifiedOrders = orders.filter((o) => o.status === 'verified');
  const periodVerifiedOrders = verifiedOrders.filter((o) =>
    isInFilterRange(o.verifiedAtIso || o.createdAtIso)
  );
  const periodCollectionsInr = periodVerifiedOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0);

  // 5. Revenue in selected period
  const now = new Date();
  const periodRevenueOrders = verifiedOrders.filter((o) => isInFilterRange(o.createdAtIso));
  const periodRevenueInr = periodRevenueOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0);

  const totalLifetimeRevenueInr = verifiedOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0);

  // 6. Pending Member Payments (all open for alerts queue + period-filtered for KPI)
  const pendingOrdersList = orders.filter((o) => isOpenOrderStatus(o.status));
  const periodPendingOrders = pendingOrdersList.filter((o) => isInFilterRange(o.createdAtIso));
  const periodPendingRevenueInr = periodPendingOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0);

  // 7. Memberships Expiring Soon (live forward-looking snapshot)
  const expiringSoonCount = expiringSoonMembers.length;

  // 8. Enquiries & Conversions in selected period
  const periodEnquiries = enquiries.filter((e) => isInFilterRange(e.createdAtIso));
  const periodEnquiriesCount = periodEnquiries.length;
  const periodNewEnquiriesCount = periodEnquiries.filter((e) => e.status === 'new').length;
  const periodConvertedEnquiriesCount = periodEnquiries.filter((e) => e.status === 'converted').length;

  // Revenue Breakdown by Payment Method (period-filtered)
  const revenueByMethod = useMemo(() => {
    let upi = 0;
    let frontDesk = 0;
    let card = 0;

    periodVerifiedOrders.forEach((o) => {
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
  }, [periodVerifiedOrders]);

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

  // Period-filtered Activity Feed Items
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
    attendanceRecords
      .filter((a) => isInFilterRange(a.checkInAtIso || a.createdAtIso))
      .forEach((a) => {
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
    orders
      .filter((o) => isInFilterRange(o.createdAtIso))
      .forEach((o) => {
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
      .filter((m) => m.joinedAtIso && isInFilterRange(m.joinedAtIso))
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
    enquiries
      .filter((e) => isInFilterRange(e.createdAtIso))
      .forEach((e) => {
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
  }, [attendanceRecords, orders, members, enquiries, timeFilter, customStartDate, customEndDate]);

  const filteredActivityItems = useMemo(() => {
    if (activityTab === 'all') return activityItems.slice(0, 8);
    if (activityTab === 'checkins') return activityItems.filter((i) => i.type === 'checkin').slice(0, 8);
    if (activityTab === 'payments') return activityItems.filter((i) => i.type === 'payment').slice(0, 8);
    if (activityTab === 'registrations') return activityItems.filter((i) => i.type === 'registration').slice(0, 8);
    return activityItems.filter((i) => i.type === 'enquiry').slice(0, 8);
  }, [activityItems, activityTab]);

  return (
    <div className="space-y-6">
      {/* 1. Executive Controls & Quick Actions Bar (main banner provided by StaffPortalLayout) */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF4444]">
              EXECUTIVE ANALYTICS &amp; COLLECTIONS
            </p>
            <p className="text-xs text-[#A3A3A3] mt-0.5">
              Filter live collections, dues, attendance, and membership alerts by period.
            </p>
          </div>

          {/* Time Filter Controls */}
          <div
            role="tablist"
            aria-label="Analytics time period"
            className="flex flex-wrap items-center gap-1.5 bg-[#101010] border border-[#303030] p-1 rounded-lg self-start lg:self-auto"
          >
            {TIME_FILTER_OPTIONS.map(({ value, label }) => {
              const isActive = timeFilter === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setTimeFilter(value)}
                  className={`relative rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-white'
                      : 'text-[#A3A3A3] hover:text-white hover:bg-[#222222]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="owner-time-filter-pill"
                      aria-hidden="true"
                      style={{ borderRadius: 6 }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                      }
                      className="pointer-events-none absolute inset-0 bg-[#DC2626]"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Date Range Picker */}
        <AnimatePresence initial={false}>
          {timeFilter === 'custom' && (
            <motion.div
              key="custom-date-range"
              initial={shouldReduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
                      opacity: { duration: 0.2, ease: 'easeOut' },
                    }
              }
              className="overflow-hidden"
            >
              <motion.div
                initial={shouldReduceMotion ? false : { y: -6 }}
                animate={{ y: 0 }}
                exit={shouldReduceMotion ? undefined : { y: -6 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
                }
                className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t border-[#303030] text-xs"
              >
                <span className="text-[#A3A3A3] font-semibold uppercase text-[10px]">Date Range:</span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="rounded-lg border border-[#303030] bg-[#101010] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#DC2626]"
                  />
                  <span className="text-[#A3A3A3]">to</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="rounded-lg border border-[#303030] bg-[#101010] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quick Actions Bar */}
        <div className="mt-4 pt-3.5 border-t border-[#303030] flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] mr-1 hidden sm:inline">
            Quick Actions:
          </span>
          <button
            type="button"
            onClick={() => onNavigateSection('members')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer transition-colors whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Add Member</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('payments')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] hover:border-[#DC2626] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer transition-colors whitespace-nowrap"
          >
            <CreditCard className="h-3.5 w-3.5 text-[#EF4444]" />
            <span>Record Payment</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('attendance')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] hover:border-[#DC2626] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer transition-colors whitespace-nowrap"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-[#EF4444]" />
            <span>Check Attendance</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] hover:border-[#DC2626] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer transition-colors whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5 text-[#EF4444]" />
            <span>Plans</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('enquiries')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] hover:border-[#DC2626] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer transition-colors whitespace-nowrap"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#EF4444]" />
            <span>Enquiries ({enquiries.length})</span>
          </button>
          {onOpenUpiSettings && (
            <button
              type="button"
              onClick={onOpenUpiSettings}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] hover:border-[#DC2626] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer transition-colors whitespace-nowrap"
            >
              <CreditCard className="h-3.5 w-3.5 text-emerald-400" />
              <span>UPI Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Key Statistics — Two-Tier Executive Hierarchy */}
      <div className="overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#161616]">
        {/* Tier 1: Primary Headline Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#262626]">
          {/* Primary Focus: Period Revenue */}
          <div className="px-6 py-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]">
                {periodLabels.revenue}
              </span>
              <BarChart3 className="h-4 w-4 text-[#525252] shrink-0" />
            </div>
            <p className="mt-2.5 font-display text-4xl font-bold tracking-tight text-white tabular-nums">
              {formatInr(periodRevenueInr)}
            </p>
            <p className="mt-1.5 text-xs text-[#737373] truncate">
              Lifetime: <span className="text-[#A3A3A3] tabular-nums">{formatInr(totalLifetimeRevenueInr)}</span>
            </p>
          </div>

          {/* Primary 2: Period Collections */}
          <div className="px-6 py-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]">
                {periodLabels.collections}
              </span>
              <CreditCard className="h-4 w-4 text-[#525252] shrink-0" />
            </div>
            <p
              className={`mt-2.5 font-display text-4xl font-bold tracking-tight tabular-nums ${
                periodCollectionsInr > 0 ? 'text-emerald-400' : 'text-white'
              }`}
            >
              {formatInr(periodCollectionsInr)}
            </p>
            <p className="mt-1.5 text-xs text-[#737373] truncate">
              {periodVerifiedOrders.length} verified {periodLabels.short}
            </p>
          </div>

          {/* Primary 3: Active Members */}
          <div className="px-6 py-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]">
                Active Members
              </span>
              <Users className="h-4 w-4 text-[#525252] shrink-0" />
            </div>
            <p className="mt-2.5 font-display text-4xl font-bold tracking-tight text-white tabular-nums">
              {activeMembersCount}
            </p>
            <p className="mt-1.5 text-xs text-[#737373] truncate">
              {totalMembers} total · {expiredOrInactiveCount} inactive
            </p>
          </div>
        </div>

        {/* Tier 2: Secondary Operational Strip (quiet by default; color only when action needed) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px border-t border-[#262626] bg-[#222222]">
          <div className="bg-[#121212] px-4 xl:px-5 py-4 space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8A8A] truncate">
              {periodLabels.newMembers}
            </span>
            <p className="font-display text-2xl font-bold text-[#F5F5F5] tabular-nums">
              {newMembersInPeriod.length}
            </p>
            <p className="text-[11px] text-[#7A7A7A] truncate">
              {timeFilter === 'today' ? `${totalMembers} total members` : `${newMembersToday.length} joined today`}
            </p>
          </div>

          <div className="bg-[#121212] px-4 xl:px-5 py-4 space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8A8A] truncate">
              Attendance
            </span>
            <p className="font-display text-2xl font-bold text-[#F5F5F5] tabular-nums">
              {periodAttendanceCount}
            </p>
            <p className="text-[11px] text-[#7A7A7A] truncate">
              {timeFilter === 'today' ? 'check-ins today' : `${todayAttendanceCount} today`}
            </p>
          </div>

          <div className="bg-[#121212] px-4 xl:px-5 py-4 space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8A8A] truncate">
              Pending Dues
            </span>
            <p
              className={`font-display text-2xl font-bold tabular-nums ${
                periodPendingOrders.length > 0 ? 'text-[#FCD34D]' : 'text-[#F5F5F5]'
              }`}
            >
              {formatInr(periodPendingRevenueInr)}
            </p>
            <p className="text-[11px] text-[#7A7A7A] truncate">
              {periodPendingOrders.length} unverified {periodLabels.short}
            </p>
          </div>

          <div className="bg-[#121212] px-4 xl:px-5 py-4 space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8A8A] truncate">
              Expiring Soon
            </span>
            <p
              className={`font-display text-2xl font-bold tabular-nums ${
                expiringSoonCount > 0 ? 'text-[#FCA5A5]' : 'text-[#F5F5F5]'
              }`}
            >
              {expiringSoonCount}
            </p>
            <p className="text-[11px] text-[#7A7A7A] truncate">
              Due in 7–15 days
            </p>
          </div>

          <div className="col-span-2 lg:col-span-1 bg-[#121212] px-4 xl:px-5 py-4 space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8A8A] truncate">
              Enquiries
            </span>
            <p className="font-display text-2xl font-bold text-[#F5F5F5] tabular-nums">
              {periodEnquiriesCount}
            </p>
            <p className="text-[11px] text-[#7A7A7A] truncate">
              {periodNewEnquiriesCount} new · {periodConvertedEnquiriesCount} converted
            </p>
          </div>
        </div>
      </div>

      {/* Renewal & Dues Follow-Up Operational Queue (distinct icon-row list) */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#262626]">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#A3A3A3] shrink-0" />
              <span>Membership Renewals &amp; Balance Due Follow-Up</span>
            </h3>
            <p className="text-[11px] text-[#8A8A8A] mt-0.5">
              Real-time indicators across expiring passes, overdue accounts, and scheduled staff calls.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('memberships')}
            className="group inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#454545] hover:bg-[#262626] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#E5E5E5] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Open Follow-Up Queue</span>
            <ChevronRight className="h-3.5 w-3.5 text-[#8A8A8A] group-hover:text-white transition-colors" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {(
            [
              {
                key: 'expiring',
                label: 'Expiring Soon',
                meta: 'Requires renewal outreach',
                count: renewalMetrics.expiringSoonCount,
                active: renewalMetrics.expiringSoonCount > 0,
                Icon: Clock,
                iconTileActive: 'bg-amber-950/50 border-amber-800/60 text-[#FBBF24]',
                countClass: 'text-[#FCD34D]',
                metaActiveClass: 'text-[#A3A3A3]',
              },
              {
                key: 'expired',
                label: 'Expired Passes',
                meta: 'Overdue for reactivation',
                count: renewalMetrics.expiredCount,
                active: renewalMetrics.expiredCount > 0,
                Icon: AlertTriangle,
                iconTileActive: 'bg-rose-950/50 border-rose-800/60 text-[#EF4444]',
                countClass: 'text-[#FCA5A5]',
                metaActiveClass: 'text-[#A3A3A3]',
              },
              {
                key: 'balance',
                label: 'Balance Due',
                meta: `${formatInr(renewalMetrics.pendingBalanceTotalInr)} total due`,
                count: renewalMetrics.pendingBalanceCount,
                active:
                  renewalMetrics.pendingBalanceCount > 0 ||
                  renewalMetrics.pendingBalanceTotalInr > 0,
                Icon: DollarSign,
                iconTileActive: 'bg-amber-950/50 border-amber-800/60 text-[#FCD34D]',
                countClass: 'text-[#FCD34D]',
                metaActiveClass: 'text-[#FCD34D]/80 font-mono',
              },
              {
                key: 'followups',
                label: 'Follow-Ups Today',
                meta: 'Scheduled or promised calls',
                count: renewalMetrics.followUpsDueTodayCount,
                active: renewalMetrics.followUpsDueTodayCount > 0,
                Icon: Calendar,
                iconTileActive: 'bg-blue-950/50 border-blue-800/60 text-[#60A5FA]',
                countClass: 'text-[#93C5FD]',
                metaActiveClass: 'text-[#A3A3A3]',
              },
            ] as const
          ).map(({ key, label, meta, count, active, Icon, iconTileActive, countClass, metaActiveClass }) => (
            <button
              key={key}
              type="button"
              onClick={() => onNavigateSection('memberships')}
              className="group rounded-lg border border-[#262626] bg-[#121212] hover:border-[#3A3A3A] hover:bg-[#191919] px-3.5 py-3 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/60"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                    active
                      ? iconTileActive
                      : 'border-[#2A2A2A] bg-[#1A1A1A] text-[#A3A3A3] group-hover:text-white group-hover:border-[#3A3A3A]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-white truncate">
                    {label}
                  </p>
                  <p
                    className={`text-[11px] truncate tabular-nums ${
                      active ? metaActiveClass : 'text-[#8A8A8A]'
                    }`}
                  >
                    {meta}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span
                  className={`font-display text-xl font-bold tabular-nums ${
                    active ? countClass : 'text-white'
                  }`}
                >
                  {count}
                </span>
                <ChevronRight className="h-4 w-4 text-[#666666] group-hover:text-white group-hover:translate-x-0.5 transition-all" />
              </div>
            </button>
          ))}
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7">
        {/* Membership Alerts Panel (Critical for Retention & Cash Flow) */}
        <div className="lg:col-span-7 rounded-2xl border border-[#303030] bg-[#181818] p-6 space-y-4 shadow-xl">
          <div className="flex flex-col gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#EF4444] shrink-0" />
                <span>Membership Lifecycle Alerts</span>
              </h3>
              <p className="text-xs text-[#A3A3A3]">
                High-priority retention and payment collection action items.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Membership lifecycle alert categories"
              className="flex flex-nowrap items-center gap-1 bg-[#101010] p-1 rounded-lg border border-[#303030] self-start max-w-full overflow-x-auto"
            >
              {(
                [
                  { value: 'expiring_soon', label: `Expiring (${expiringSoonMembers.length})` },
                  { value: 'expired', label: `Expired (${expiredMembers.length})` },
                  { value: 'pending_dues', label: `Dues (${pendingOrdersList.length})` },
                ] as const
              ).map(({ value, label }) => {
                const isActive = alertsTab === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setAlertsTab(value)}
                    className={`relative shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold uppercase transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                      isActive ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="owner-alerts-tab-pill"
                        aria-hidden="true"
                        style={{ borderRadius: 6 }}
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                        }
                        className="pointer-events-none absolute inset-0 bg-[#DC2626]"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Alert Tab 1: Expiring Soon */}
          {alertsTab === 'expiring_soon' && (
            <div className="space-y-2.5">
              {expiringSoonMembers.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#A3A3A3] border border-dashed border-[#303030] rounded-xl">
                  No memberships currently expiring within 15 days. Excellent member retention!
                </div>
              ) : (
                <div className="divide-y divide-[#303030]/70 rounded-xl border border-[#303030] bg-[#101010] overflow-hidden">
                  {expiringSoonMembers.slice(0, 5).map((m) => (
                    <div key={m.uid} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{m.displayName}</p>
                        <p className="text-[11px] text-[#A3A3A3] truncate">
                          Plan: {m.planName} · Expires: <span className="text-[#EF4444] font-semibold">{m.expiryDateIso || 'Soon'}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {m.phone && (
                          <a
                            href={`tel:${m.phone}`}
                            className="rounded-lg border border-[#303030] bg-[#222222] p-1.5 text-[#D4D4D4] hover:text-white hover:border-[#DC2626]"
                            title="Call Member"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigateSection('payments')}
                          className="rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white"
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
                <div className="py-8 text-center text-xs text-[#A3A3A3] border border-dashed border-[#303030] rounded-xl">
                  No expired memberships on record.
                </div>
              ) : (
                <div className="divide-y divide-[#303030]/70 rounded-xl border border-[#303030] bg-[#101010] overflow-hidden">
                  {expiredMembers.slice(0, 5).map((m) => (
                    <div key={m.uid} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{m.displayName}</p>
                        <p className="text-[11px] text-rose-400 truncate">
                          Expired: {m.expiryDateIso || 'Past due date'} · Plan: {m.planName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateSection('payments')}
                        className="rounded-lg border border-[#303030] bg-[#222222] hover:border-[#DC2626] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white shrink-0 self-start sm:self-auto"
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
                <div className="py-8 text-center text-xs text-[#A3A3A3] border border-dashed border-[#303030] rounded-xl">
                  All member payment orders are verified. No pending cash collections!
                </div>
              ) : (
                <div className="divide-y divide-[#303030]/70 rounded-xl border border-[#303030] bg-[#101010] overflow-hidden">
                  {pendingOrdersList.slice(0, 5).map((o) => (
                    <div key={o.orderId} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{o.memberName}</p>
                        <p className="text-[11px] text-[#A3A3A3] truncate">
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
        <div className="lg:col-span-5 rounded-2xl border border-[#303030] bg-[#181818] p-6 space-y-5 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#10B981]" />
              <span>Revenue Overview</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('reports')}
              className="text-xs font-semibold uppercase tracking-wider text-[#EF4444] hover:underline"
            >
              Reports
            </button>
          </div>

          {/* Payment Method Distribution */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
              Payment Method Share <span className="text-[#666666]">· {periodLabels.badge}</span>
            </p>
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
                  <div className="h-full bg-[#DC2626]" style={{ width: `${revenueByMethod.frontDeskPct}%` }} />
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
          <div className="pt-3 border-t border-[#303030] space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">6-Month Revenue Trend</p>
            <div className="h-28 flex items-end gap-2 pt-2">
              {last6MonthsRevenue.map((m) => {
                const hPct = Math.max(10, Math.round((m.rev / maxMonthRev) * 100));
                return (
                  <div key={m.label} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[9px] font-mono text-[#A3A3A3] tabular-nums">
                      {m.rev > 0 ? `₹${Math.round(m.rev / 1000)}k` : '₹0'}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full rounded-t bg-[#DC2626] hover:bg-[#EF4444] transition-colors"
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-semibold uppercase text-[#A3A3A3]">{m.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Business Overview: Membership Sales & Weekly Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-7">
        {/* Membership Sales Summary */}
        <div className="rounded-2xl border border-[#303030] bg-[#181818] p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#EF4444]" />
                <span>Membership Plan Distribution</span>
              </h3>
              <p className="text-xs text-[#A3A3A3]">Active enrolled athletes across membership tiers</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('memberships')}
              className="text-xs font-semibold uppercase tracking-wider text-[#EF4444] hover:underline"
            >
              Plans
            </button>
          </div>

          {planSalesBreakdown.length === 0 ? (
            <p className="text-xs text-[#A3A3A3] py-6 text-center">No active membership plans enrolled.</p>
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
                      <div className="h-full bg-[#DC2626]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 7-Day Attendance Trend */}
        <div className="rounded-2xl border border-[#303030] bg-[#181818] p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#EF4444]" />
                <span>7-Day Check-In Volume</span>
              </h3>
              <p className="text-xs text-[#A3A3A3]">Daily floor attendance across morning &amp; evening slots</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('attendance')}
              className="text-xs font-semibold uppercase tracking-wider text-[#EF4444] hover:underline"
            >
              Log
            </button>
          </div>

          <div className="h-40 flex items-end gap-3 pt-4">
            {last7DaysTrend.map((d, i) => {
              const hPct = Math.max(10, Math.round((d.count / maxDayAtt) * 100));
              return (
                <div key={`${d.dayStr}_${i}`} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-mono text-[#A3A3A3] tabular-nums">{d.count}</span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className="w-full rounded-t bg-white opacity-85 hover:opacity-100 transition-opacity"
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold uppercase text-[#A3A3A3]">{d.dayStr}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 6. Operations & Activity Live Stream */}
      <div className="rounded-2xl border border-[#303030] bg-[#181818] p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#EF4444]" />
              <span>Operations &amp; Activity Stream</span>
            </h3>
            <p className="text-xs text-[#A3A3A3]">
              Activity across check-ins, orders, and enquiries · {periodLabels.badge}.
            </p>
          </div>

          {/* Activity Category Tabs */}
          <div
            role="tablist"
            aria-label="Activity stream category"
            className="flex flex-wrap items-center gap-1.5 bg-[#222222] p-1.5 rounded-xl border border-[#303030]"
          >
            {ACTIVITY_TAB_OPTIONS.map(({ value, label }) => {
              const isActive = activityTab === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActivityTab(value)}
                  className={`relative rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                    isActive ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="owner-activity-tab-pill"
                      aria-hidden="true"
                      style={{ borderRadius: 8 }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                      }
                      className="pointer-events-none absolute inset-0 bg-[#DC2626] shadow"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {filteredActivityItems.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#A3A3A3] border border-dashed border-[#303030] rounded-xl">
            No activity records found matching this category filter.
          </div>
        ) : (
          <div className="divide-y divide-[#303030]/70 rounded-xl border border-[#303030] bg-[#101010] overflow-hidden">
            {filteredActivityItems.map((act) => (
              <div
                key={act.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 hover:bg-[#222222]/60 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-white truncate">{act.title}</p>
                    {act.badgeText && (
                      <span
                        className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase shrink-0 ${
                          act.badgeType === 'green'
                            ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                            : act.badgeType === 'amber'
                            ? 'bg-amber-950/80 text-amber-400 border border-amber-800'
                            : 'bg-[#222222] text-[#A3A3A3]'
                        }`}
                      >
                        {act.badgeText}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#A3A3A3] truncate">{act.meta}</p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span className="text-[11px] font-mono text-[#A3A3A3] tabular-nums">
                    {act.timeIso ? new Date(act.timeIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection(act.actionSection)}
                    className="p-1.5 rounded-lg border border-[#303030] bg-[#222222] text-[#A3A3A3] hover:text-white hover:border-[#DC2626] cursor-pointer"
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
