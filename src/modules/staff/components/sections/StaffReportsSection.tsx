/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  Download,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import {
  ExpenseCategory,
  ExpenseRecord,
  StaffDutyAttendanceRecord,
} from '../../../../types/platform';
import { isOpenOrderStatus } from '../../../../lib/paymentService';
import { formatInr, StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffReportsSectionProps extends StaffPortalSharedProps {
  expenses: ExpenseRecord[];
  staffDutyRecords?: StaffDutyAttendanceRecord[];
  onSaveExpense?: (record: ExpenseRecord) => Promise<void>;
  onDeleteExpense?: (expenseId: string) => Promise<void>;
  initialTab?: 'overview' | 'memberships' | 'attendance' | 'financial' | 'enquiries' | 'team';
  onOpenExpenses?: () => void;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Electricity',
  'Staff salaries',
  'Equipment',
  'Maintenance',
  'Cleaning',
  'Marketing',
  'Other',
];

export const StaffReportsSection: React.FC<StaffReportsSectionProps> = ({
  staffPermissions,
  members = [],
  orders = [],
  attendanceRecords = [],
  classBookings = [],
  enquiries = [],
  expenses = [],
  staffDutyRecords = [],
  staffRoles = [],
  initialTab,
  onOpenExpenses,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const canViewTeamReports =
    Boolean(staffPermissions.viewStaff) ||
    Boolean(staffPermissions.manageStaff) ||
    Boolean(staffPermissions.viewAttendance);
  const [reportTab, setReportTab] = useState<
    'overview' | 'memberships' | 'attendance' | 'financial' | 'enquiries' | 'team'
  >(initialTab || 'overview');

  React.useEffect(() => {
    if (initialTab) setReportTab(initialTab);
  }, [initialTab]);

  // Date range filters for financial reports
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'this_month' | 'this_year' | 'custom'>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Financial permissions check
  if (!staffPermissions.viewReports && !staffPermissions.viewFinancialReports) {
    return (
      <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
        <ShieldAlert className="mx-auto h-7 w-7 text-[#EF4444]" strokeWidth={1.75} />
        <h2 className="text-[15px] font-semibold tracking-tight text-white">Reports Access Restricted</h2>
        <p className="text-xs text-[#FCA5A5]">
          Your role does not currently include permission to access analytics &amp; financial reports.
        </p>
      </div>
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const thisMonthPrefix = todayIso.slice(0, 7); // e.g. "2026-12"
  const thisYearPrefix = todayIso.slice(0, 4); // e.g. "2026"

  // Filter verified orders & payment transactions by date range
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const pDate = o.paymentDateIso || o.createdAtIso?.slice(0, 10) || todayIso;
      if (datePreset === 'today') return pDate === todayIso;
      if (datePreset === 'this_month') return pDate.startsWith(thisMonthPrefix);
      if (datePreset === 'this_year') return pDate.startsWith(thisYearPrefix);
      if (datePreset === 'custom') {
        if (customFrom && pDate < customFrom) return false;
        if (customTo && pDate > customTo) return false;
        return true;
      }
      return true;
    });
  }, [orders, datePreset, customFrom, customTo, todayIso, thisMonthPrefix, thisYearPrefix]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const eDate = e.dateIso;
      if (datePreset === 'today') return eDate === todayIso;
      if (datePreset === 'this_month') return eDate.startsWith(thisMonthPrefix);
      if (datePreset === 'this_year') return eDate.startsWith(thisYearPrefix);
      if (datePreset === 'custom') {
        if (customFrom && eDate < customFrom) return false;
        if (customTo && eDate > customTo) return false;
        return true;
      }
      return true;
    });
  }, [expenses, datePreset, customFrom, customTo, todayIso, thisMonthPrefix, thisYearPrefix]);

  const verifiedOrders = filteredOrders.filter((o) => o.status === 'verified');
  const pendingOrders = filteredOrders.filter((o) => isOpenOrderStatus(o.status));
  const refundedOrders = filteredOrders.filter((o) => o.status === 'refunded');

  const totalCollectedRevenue = verifiedOrders.reduce((s, o) => s + (o.amountInr || 0), 0);
  const todayCollections = orders
    .filter((o) => o.status === 'verified' && (o.paymentDateIso || o.createdAtIso?.slice(0, 10)) === todayIso)
    .reduce((s, o) => s + (o.amountInr || 0), 0);
  const thisMonthCollections = orders
    .filter((o) => o.status === 'verified' && (o.paymentDateIso || o.createdAtIso?.slice(0, 10))?.startsWith(thisMonthPrefix))
    .reduce((s, o) => s + (o.amountInr || 0), 0);

  const pendingPaymentsTotal = pendingOrders.reduce((s, o) => s + (o.amountInr || 0), 0);
  const totalRefunds = refundedOrders.reduce((s, o) => s + (o.amountInr || 0), 0);
  const totalExpenses = filteredExpenses.reduce((s, e) => s + (e.amountInr || 0), 0);
  const netOperatingBalance = totalCollectedRevenue - totalExpenses;

  // Payment method breakdowns
  const methodTotals = useMemo(() => {
    const map = new Map<string, number>();
    verifiedOrders.forEach((o) => {
      const m = o.paymentMethod || 'upi';
      map.set(m, (map.get(m) || 0) + (o.amountInr || 0));
    });
    return map;
  }, [verifiedOrders]);

  const activeCount = members.filter((m) => m.membershipStatus === 'active').length;
  const retentionRate = members.length > 0 ? Math.round((activeCount / members.length) * 100) : 0;
  const convertedEnquiries = enquiries.filter((e) => e.status === 'converted').length;
  const conversionRate = enquiries.length > 0 ? Math.round((convertedEnquiries / enquiries.length) * 100) : 0;

  const planMap = new Map<string, number>();
  members.forEach((m) => {
    const k = m.planName || 'Unassigned';
    planMap.set(k, (planMap.get(k) || 0) + 1);
  });
  const planRows = Array.from(planMap.entries()).sort((a, b) => b[1] - a[1]);

  const exportSummaryCsv = () => {
    const rows = [
      ['GYM REVOLUTION FINANCIAL & OPERATIONAL REPORT'],
      ['Report Date', new Date().toISOString().slice(0, 10)],
      ['Date Filter', datePreset],
      [],
      ['FINANCIAL METRICS (INR)', 'AMOUNT'],
      ['Total Collected Revenue', String(totalCollectedRevenue)],
      ["Today's Collections", String(todayCollections)],
      ["This Month's Collections", String(thisMonthCollections)],
      ['Pending Payments', String(pendingPaymentsTotal)],
      ['Total Refunds', String(totalRefunds)],
      ['Total Recorded Expenses', String(totalExpenses)],
      ['Net Operating Balance', String(netOperatingBalance)],
      [],
      ['OPERATIONAL METRICS', 'COUNT'],
      ['Total Members', String(members.length)],
      ['Active Memberships', String(activeCount)],
      ['Attendance Records', String(attendanceRecords.length)],
      ['Active Class Bookings', String(classBookings.filter((b) => b.status === 'booked').length)],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gym-revolution-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Business &amp; Financial Reports</span>
          </h2>
          <p className="text-xs text-[#A3A3A3]">
            Verified revenue reconciliation, expense summaries, operating balances, and executive exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {staffPermissions.viewFinancialReports && onOpenExpenses && (
            <button
              type="button"
              onClick={onOpenExpenses}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>Manage Expenses in Finance</span>
            </button>
          )}
          <button
            type="button"
            onClick={exportSummaryCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Export Report CSV</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Report categories"
        className="inline-flex flex-wrap gap-1 rounded-xl border border-[#262626] bg-[#121212] p-1"
      >
        {[
          { id: 'overview', label: 'Overview', show: true },
          { id: 'memberships', label: 'Members', show: true },
          { id: 'attendance', label: 'Attendance', show: true },
          { id: 'financial', label: 'Financial Reports', show: staffPermissions.viewFinancialReports },
          { id: 'team', label: 'Team', show: canViewTeamReports },
          { id: 'enquiries', label: 'Lead Conversion', show: staffPermissions.viewEnquiries },
        ]
          .filter((t) => t.show)
          .map((t) => {
            const active = reportTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setReportTab(t.id as typeof reportTab)}
                className={`relative rounded-lg px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                  active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="reports-subtab-pill"
                    className="absolute inset-0 bg-[#DC2626]"
                    style={{ borderRadius: 8 }}
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                    }
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={`reports-tab-${reportTab}`}
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
      {reportTab === 'overview' && (
        <div className={`grid grid-cols-1 md:grid-cols-2 ${canViewTeamReports ? 'xl:grid-cols-4' : 'lg:grid-cols-3'} gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]`}>
          <div className="bg-[#121212] p-5 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Active Plan Ratio</p>
            <p className="text-[32px] leading-none font-bold tracking-tight text-white tabular-nums">{retentionRate}%</p>
            <p className="text-xs text-[#737373]">{activeCount} of {members.length} profiles active</p>
          </div>
          <div className="bg-[#121212] p-5 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Check-Ins Recorded</p>
            <p className="text-[32px] leading-none font-bold tracking-tight text-white tabular-nums">{attendanceRecords.length}</p>
            <p className="text-xs text-[#737373]">Member self-logs + desk + coaching logs</p>
          </div>
          <div className="bg-[#121212] p-5 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Lead Conversion Rate</p>
            <p className="text-[32px] leading-none font-bold tracking-tight text-white tabular-nums">{conversionRate}%</p>
            <p className="text-xs text-[#737373]">{convertedEnquiries} converted out of {enquiries.length}</p>
          </div>
          {canViewTeamReports && (
            <div className="bg-[#121212] p-5 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Staff Shifts Logged</p>
              <p className="text-[32px] leading-none font-bold tracking-tight text-white tabular-nums">
                {staffDutyRecords.length}
              </p>
              <p className="text-xs text-[#737373]">
                {staffDutyRecords.filter((r) => r.status === 'on_duty').length} currently on duty
              </p>
            </div>
          )}
        </div>
      )}

      {reportTab === 'financial' && staffPermissions.viewFinancialReports && (
        <div className="space-y-5">
          {/* Date Filter Bar */}
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
                Date Filter
              </span>
              <div
                role="tablist"
                aria-label="Financial report date filter"
                className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#262626] bg-[#101010] p-1"
              >
                {(['all', 'today', 'this_month', 'this_year', 'custom'] as const).map((p) => {
                  const active = datePreset === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDatePreset(p)}
                      className={`relative rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                        active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="reports-financial-date-pill"
                          className="absolute inset-0 bg-[#DC2626]"
                          style={{ borderRadius: 6 }}
                          transition={
                            shouldReduceMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                          }
                        />
                      )}
                      <span className="relative z-10">{p.replace('_', ' ')}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence initial={false}>
              {datePreset === 'custom' && (
                <motion.div
                  key="reports-custom-date-row"
                  initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0, overflow: 'hidden' }}
                  animate={{ opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0, overflow: 'hidden' }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-[#262626] pt-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373]">Range</span>
                    <div className="w-40">
                      <CustomDatePicker
                        value={customFrom}
                        onChange={setCustomFrom}
                        placeholder="From date"
                        ariaLabel="Report start date"
                        allowClear
                      />
                    </div>
                    <span className="text-[#737373]">to</span>
                    <div className="w-40">
                      <CustomDatePicker
                        value={customTo}
                        onChange={setCustomTo}
                        placeholder="To date"
                        ariaLabel="Report end date"
                        allowClear
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Financial Overview KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
            <div className="bg-[#121212] p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Collected Revenue</p>
              <p className={`text-[20px] leading-tight font-semibold tabular-nums ${totalCollectedRevenue > 0 ? 'text-[#10B981]' : 'text-white'}`}>
                {formatInr(totalCollectedRevenue)}
              </p>
              <p className="text-xs text-[#737373]">Verified orders only</p>
            </div>

            <div className="bg-[#121212] p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Pending Payments</p>
              <p className={`text-[20px] leading-tight font-semibold tabular-nums ${pendingPaymentsTotal > 0 ? 'text-[#F59E0B]' : 'text-white'}`}>
                {formatInr(pendingPaymentsTotal)}
              </p>
              <p className="text-xs text-[#737373]">{pendingOrders.length} pending orders</p>
            </div>

            <div className="bg-[#121212] p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Recorded Expenses</p>
              <p className={`text-[20px] leading-tight font-semibold tabular-nums ${totalExpenses > 0 ? 'text-[#EF4444]' : 'text-white'}`}>
                {formatInr(totalExpenses)}
              </p>
              <p className="text-xs text-[#737373]">{filteredExpenses.length} expense entries</p>
            </div>

            <div className="bg-[#121212] p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Net Operating Balance</p>
              <p
                className={`text-[20px] leading-tight font-semibold tabular-nums ${
                  netOperatingBalance > 0 ? 'text-[#10B981]' : netOperatingBalance < 0 ? 'text-[#EF4444]' : 'text-white'
                }`}
              >
                {formatInr(netOperatingBalance)}
              </p>
              <p className="text-xs text-[#737373]">Revenue minus recorded expenses</p>
            </div>
          </div>

          {/* Revenue Breakdown & Payment Methods */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">Payment Method Breakdown</h3>
              <div className="space-y-3">
                {Array.from(methodTotals.entries()).map(([method, amt]) => {
                  const pct = totalCollectedRevenue > 0 ? Math.round((amt / totalCollectedRevenue) * 100) : 0;
                  return (
                    <div key={method} className="space-y-1.5 text-xs">
                      <div className="flex justify-between font-semibold text-white">
                        <span className="uppercase">{method.replace('_', ' ')}</span>
                        <span className="tabular-nums text-[#A3A3A3]">
                          <span className="text-white">{formatInr(amt)}</span> ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#262626] overflow-hidden">
                        <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                {methodTotals.size === 0 && <p className="text-xs text-[#737373]">No verified transactions in date range.</p>}
              </div>
            </div>

            {/* Expense Categories Breakdown */}
            <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">Expense Categories Breakdown</h3>
              <div className="space-y-3">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const catTotal = filteredExpenses
                    .filter((e) => e.category === cat)
                    .reduce((s, e) => s + e.amountInr, 0);
                  if (catTotal === 0) return null;
                  const pct = totalExpenses > 0 ? Math.round((catTotal / totalExpenses) * 100) : 0;
                  return (
                    <div key={cat} className="space-y-1.5 text-xs">
                      <div className="flex justify-between font-semibold text-white">
                        <span>{cat}</span>
                        <span className="tabular-nums text-[#A3A3A3]">
                          <span className="text-white">{formatInr(catTotal)}</span> ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#262626] overflow-hidden">
                        <div className="h-full rounded-full bg-[#DC2626]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                {totalExpenses === 0 && <p className="text-xs text-[#737373]">No expenses recorded in this period.</p>}
              </div>
            </div>
          </div>

          {/* Link to canonical Expense Management inside Finance */}
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <p className="text-[#A3A3A3]">
              Expense summaries above are read-only analytics. To add, inspect receipts, or delete expense entries, open <strong className="text-white">Finance &rarr; Expenses</strong>.
            </p>
            {onOpenExpenses && (
              <button
                type="button"
                onClick={onOpenExpenses}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#404040] hover:text-white cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Open Finance Expenses</span>
              </button>
            )}
          </div>
        </div>
      )}

      {reportTab === 'memberships' && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          <h3 className="text-[15px] font-semibold tracking-tight text-white">Plan Popularity</h3>
          <div className="space-y-3">
            {planRows.map(([planName, count]) => {
              const pct = members.length > 0 ? Math.round((count / members.length) * 100) : 0;
              return (
                <div key={planName} className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-white font-medium">{planName}</span>
                    <span className="text-[#A3A3A3] tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#262626] overflow-hidden">
                    <div className="h-full rounded-full bg-[#DC2626]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {planRows.length === 0 && <p className="text-xs text-[#737373]">No member plan records yet.</p>}
          </div>
        </div>
      )}

      {reportTab === 'attendance' && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs">
          <h3 className="text-[15px] font-semibold tracking-tight text-white">Check-In Channel Split</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
            <div className="bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Reception Desk QR</p>
              <p className="text-[20px] leading-tight font-semibold text-white tabular-nums mt-1.5">
                {
                  attendanceRecords.filter(
                    (a) => a.checkInMethod === 'reception_qr' || a.checkInMethod === 'qr_scan'
                  ).length
                }
              </p>
            </div>
            <div className="bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Online Check-In</p>
              <p className="text-[20px] leading-tight font-semibold text-white tabular-nums mt-1.5">
                {attendanceRecords.filter((a) => a.checkInMethod === 'online').length}
              </p>
            </div>
            <div className="bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Front-Desk Assists</p>
              <p className="text-[20px] leading-tight font-semibold text-white tabular-nums mt-1.5">
                {attendanceRecords.filter((a) => a.checkInMethod === 'front_desk').length}
              </p>
            </div>
            <div className="bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Coaching Sessions</p>
              <p className="text-[20px] leading-tight font-semibold text-white tabular-nums mt-1.5">
                {attendanceRecords.filter((a) => a.checkInMethod === 'trainer_session').length}
              </p>
            </div>
          </div>
        </div>
      )}

      {reportTab === 'enquiries' && staffPermissions.viewEnquiries && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs">
          <h3 className="text-[15px] font-semibold tracking-tight text-white">Enquiry Pipeline Distribution</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
            {(['new', 'contacted', 'interested', 'trial_scheduled', 'converted', 'not_interested', 'closed'] as const).map((s) => (
              <div
                key={s}
                className="bg-[#121212] px-4 py-4 flex flex-col items-center justify-between gap-2 min-h-[88px] text-center"
              >
                <p className="text-[11px] leading-snug font-semibold uppercase tracking-[0.06em] text-[#A3A3A3]">
                  {s.replace('_', ' ')}
                </p>
                <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
                  {enquiries.filter((e) => e.status === s).length}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {reportTab === 'team' && canViewTeamReports && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626] text-xs">
            <div className="bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Staff Roster</p>
              <p className="text-[20px] leading-tight font-semibold text-white tabular-nums mt-1.5">
                {staffRoles.length}
              </p>
            </div>
            <div className="bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Currently On Duty</p>
              <p className="text-[20px] leading-tight font-semibold text-white tabular-nums mt-1.5">
                {staffDutyRecords.filter((r) => r.status === 'on_duty').length}
              </p>
            </div>
            <div className="bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Completed Shifts</p>
              <p className="text-[20px] leading-tight font-semibold text-white tabular-nums mt-1.5">
                {staffDutyRecords.filter((r) => r.status === 'completed').length}
              </p>
            </div>
            <div className="bg-[#121212] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Total Shift Logs</p>
              <p className="text-[20px] leading-tight font-semibold text-white tabular-nums mt-1.5">
                {staffDutyRecords.length}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-3">
            <h3 className="text-[15px] font-semibold tracking-tight text-white">
              Recent Staff Shift Attendance (Read-Only)
            </h3>
            {staffDutyRecords.length === 0 ? (
              <p className="text-xs text-[#737373]">No staff shift records recorded yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
                <table className="w-full text-left text-xs min-w-[600px]">
                  <thead className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                    <tr>
                      <th className="px-4 py-2.5">Staff Member</th>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5">Shift</th>
                      <th className="px-4 py-2.5">Clock In</th>
                      <th className="px-4 py-2.5">Clock Out</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626]/70">
                    {[...staffDutyRecords]
                      .sort((a, b) => (b.clockInIso || '').localeCompare(a.clockInIso || ''))
                      .slice(0, 25)
                      .map((rec) => (
                        <tr key={rec.recordId} className="hover:bg-[#181818]">
                          <td className="px-4 py-2.5 font-medium text-white">{rec.staffName}</td>
                          <td className="px-4 py-2.5 uppercase text-[11px] font-semibold text-[#A3A3A3]">
                            {rec.role}
                          </td>
                          <td className="px-4 py-2.5 text-[#D4D4D4]">{rec.shiftType}</td>
                          <td className="px-4 py-2.5 text-[#A3A3A3] tabular-nums">
                            {rec.clockInIso ? new Date(rec.clockInIso).toLocaleString('en-IN') : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-[#A3A3A3] tabular-nums">
                            {rec.clockOutIso
                              ? new Date(rec.clockOutIso).toLocaleString('en-IN')
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                                rec.status === 'on_duty'
                                  ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                  : 'border-[#262626] bg-[#181818] text-[#D4D4D4]'
                              }`}
                            >
                              {rec.status === 'on_duty' ? 'On Duty' : 'Completed'}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
      </motion.div>
      </AnimatePresence>

    </div>
  );
};
