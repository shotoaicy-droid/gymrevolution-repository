/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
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
        <ShieldAlert className="mx-auto h-8 w-8 text-[#EF4444]" />
        <h2 className="font-display text-lg font-bold uppercase text-white">Reports Access Restricted</h2>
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
    <div className="space-y-6">
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#EF4444]" />
            <span>Business &amp; Financial Reports</span>
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-0.5">
            Verified revenue reconciliation, expense summaries, operating balances, and executive exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {staffPermissions.viewFinancialReports && onOpenExpenses && (
            <button
              type="button"
              onClick={onOpenExpenses}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#101010] px-3.5 text-xs font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>Manage Expenses in Finance</span>
            </button>
          )}
          <button
            type="button"
            onClick={exportSummaryCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3.5 text-xs font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#EF4444]" />
            <span>Export Report CSV</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Overview', show: true },
          { id: 'memberships', label: 'Members', show: true },
          { id: 'attendance', label: 'Attendance', show: true },
          { id: 'financial', label: 'Financial Reports', show: staffPermissions.viewFinancialReports },
          { id: 'team', label: 'Team', show: canViewTeamReports },
          { id: 'enquiries', label: 'Lead Conversion', show: staffPermissions.viewEnquiries },
        ]
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportTab(t.id as typeof reportTab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                reportTab === t.id
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {reportTab === 'overview' && (
        <div className={`grid grid-cols-1 md:grid-cols-2 ${canViewTeamReports ? 'xl:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#A3A3A3]">Active Plan Ratio</p>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{retentionRate}%</p>
            <p className="text-xs text-[#A3A3A3]">{activeCount} of {members.length} profiles active</p>
          </div>
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#A3A3A3]">Check-Ins Recorded</p>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{attendanceRecords.length}</p>
            <p className="text-xs text-[#A3A3A3]">Member self-logs + desk + coaching logs</p>
          </div>
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#A3A3A3]">Lead Conversion Rate</p>
            <p className="font-display text-3xl font-bold text-[#EF4444] tabular-nums">{conversionRate}%</p>
            <p className="text-xs text-[#A3A3A3]">{convertedEnquiries} converted out of {enquiries.length}</p>
          </div>
          {canViewTeamReports && (
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-1">
              <p className="text-[11px] font-semibold uppercase text-[#A3A3A3]">Staff Shifts Logged</p>
              <p className="font-display text-3xl font-bold text-white tabular-nums">
                {staffDutyRecords.length}
              </p>
              <p className="text-xs text-[#A3A3A3]">
                {staffDutyRecords.filter((r) => r.status === 'on_duty').length} currently on duty
              </p>
            </div>
          )}
        </div>
      )}

      {reportTab === 'financial' && staffPermissions.viewFinancialReports && (
        <div className="space-y-6">
          {/* Date Filter Bar */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#A3A3A3] font-semibold uppercase">Report Date Filter:</span>
              {(['all', 'today', 'this_month', 'this_year', 'custom'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDatePreset(p)}
                  className={`rounded-md px-3 py-1.5 font-semibold uppercase tracking-wider cursor-pointer ${
                    datePreset === p
                      ? 'bg-[#DC2626] text-white'
                      : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {p.replace('_', ' ')}
                </button>
              ))}
            </div>

            {datePreset === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-8 rounded border border-[#303030] bg-[#0A0A0A] px-2 text-white"
                />
                <span className="text-[#A3A3A3]">to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-8 rounded border border-[#303030] bg-[#0A0A0A] px-2 text-white"
                />
              </div>
            )}
          </div>

          {/* Financial Overview KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">Collected Revenue</p>
              <p className="font-display text-2xl font-extrabold text-emerald-400 tabular-nums">
                {formatInr(totalCollectedRevenue)}
              </p>
              <p className="text-[11px] text-[#A3A3A3]">Verified orders only</p>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">Pending Payments</p>
              <p className="font-display text-2xl font-extrabold text-amber-400 tabular-nums">
                {formatInr(pendingPaymentsTotal)}
              </p>
              <p className="text-[11px] text-[#A3A3A3]">{pendingOrders.length} pending orders</p>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">Recorded Expenses</p>
              <p className="font-display text-2xl font-extrabold text-[#EF4444] tabular-nums">
                {formatInr(totalExpenses)}
              </p>
              <p className="text-[11px] text-[#A3A3A3]">{filteredExpenses.length} expense entries</p>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">Net Operating Balance</p>
              <p
                className={`font-display text-2xl font-extrabold tabular-nums ${
                  netOperatingBalance >= 0 ? 'text-emerald-400' : 'text-[#EF4444]'
                }`}
              >
                {formatInr(netOperatingBalance)}
              </p>
              <p className="text-[11px] text-[#A3A3A3]">Revenue minus recorded expenses</p>
            </div>
          </div>

          {/* Revenue Breakdown & Payment Methods */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <h3 className="font-display text-base font-bold uppercase text-white">Payment Method Breakdown</h3>
              <div className="space-y-3">
                {Array.from(methodTotals.entries()).map(([method, amt]) => {
                  const pct = totalCollectedRevenue > 0 ? Math.round((amt / totalCollectedRevenue) * 100) : 0;
                  return (
                    <div key={method} className="space-y-1 text-xs">
                      <div className="flex justify-between uppercase font-semibold text-white">
                        <span>{method.replace('_', ' ')}</span>
                        <span className="font-mono text-emerald-400">{formatInr(amt)} ({pct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#222222] overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                {methodTotals.size === 0 && <p className="text-xs text-[#A3A3A3]">No verified transactions in date range.</p>}
              </div>
            </div>

            {/* Expense Categories Breakdown */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <h3 className="font-display text-base font-bold uppercase text-white">Expense Categories Breakdown</h3>
              <div className="space-y-3">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const catTotal = filteredExpenses
                    .filter((e) => e.category === cat)
                    .reduce((s, e) => s + e.amountInr, 0);
                  if (catTotal === 0) return null;
                  const pct = totalExpenses > 0 ? Math.round((catTotal / totalExpenses) * 100) : 0;
                  return (
                    <div key={cat} className="space-y-1 text-xs">
                      <div className="flex justify-between uppercase font-semibold text-white">
                        <span>{cat}</span>
                        <span className="font-mono text-[#EF4444]">{formatInr(catTotal)} ({pct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#222222] overflow-hidden">
                        <div className="h-full bg-[#EF4444]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                {totalExpenses === 0 && <p className="text-xs text-[#A3A3A3]">No expenses recorded in this period.</p>}
              </div>
            </div>
          </div>

          {/* Link to canonical Expense Management inside Finance */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <p className="text-[#A3A3A3]">
              Expense summaries above are read-only analytics. To add, inspect receipts, or delete expense entries, open <strong className="text-white">Finance &rarr; Expenses</strong>.
            </p>
            {onOpenExpenses && (
              <button
                type="button"
                onClick={onOpenExpenses}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#101010] px-3 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
              >
                <ExternalLink className="h-3 w-3 text-[#EF4444]" />
                <span>Open Finance Expenses</span>
              </button>
            )}
          </div>
        </div>
      )}

      {reportTab === 'memberships' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <h3 className="font-display text-lg font-bold uppercase text-white">Plan Popularity</h3>
          <div className="space-y-3">
            {planRows.map(([planName, count]) => {
              const pct = members.length > 0 ? Math.round((count / members.length) * 100) : 0;
              return (
                <div key={planName} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-white font-medium">{planName}</span>
                    <span className="font-mono text-[#A3A3A3] tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#222222] overflow-hidden">
                    <div className="h-full bg-[#DC2626]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {planRows.length === 0 && <p className="text-xs text-[#A3A3A3]">No member plan records yet.</p>}
          </div>
        </div>
      )}

      {reportTab === 'attendance' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4 text-xs">
          <h3 className="font-display text-lg font-bold uppercase text-white">Check-In Channel Split</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-[#303030] bg-[#101010] p-4">
              <p className="text-[#A3A3A3] uppercase font-semibold">Reception Desk QR</p>
              <p className="font-display text-2xl font-bold text-[#EF4444] tabular-nums mt-1">
                {
                  attendanceRecords.filter(
                    (a) => a.checkInMethod === 'reception_qr' || a.checkInMethod === 'qr_scan'
                  ).length
                }
              </p>
            </div>
            <div className="rounded-lg border border-[#303030] bg-[#101010] p-4">
              <p className="text-[#A3A3A3] uppercase font-semibold">Online Check-In</p>
              <p className="font-display text-2xl font-bold text-[#10B981] tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'online').length}
              </p>
            </div>
            <div className="rounded-lg border border-[#303030] bg-[#101010] p-4">
              <p className="text-[#A3A3A3] uppercase font-semibold">Front-Desk Assists</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'front_desk').length}
              </p>
            </div>
            <div className="rounded-lg border border-[#303030] bg-[#101010] p-4">
              <p className="text-[#A3A3A3] uppercase font-semibold">Coaching Sessions</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'trainer_session').length}
              </p>
            </div>
          </div>
        </div>
      )}

      {reportTab === 'enquiries' && staffPermissions.viewEnquiries && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4 text-xs">
          <h3 className="font-display text-lg font-bold uppercase text-white">Enquiry Pipeline Distribution</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {(['new', 'contacted', 'interested', 'trial_scheduled', 'converted', 'not_interested', 'closed'] as const).map((s) => (
              <div key={s} className="rounded-lg border border-[#303030] bg-[#101010] p-3 text-center">
                <p className="text-[10px] font-bold uppercase text-[#A3A3A3]">{s.replace('_', ' ')}</p>
                <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                  {enquiries.filter((e) => e.status === s).length}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {reportTab === 'team' && canViewTeamReports && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
              <p className="text-[11px] font-semibold uppercase text-[#A3A3A3]">Staff Roster</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {staffRoles.length}
              </p>
            </div>
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
              <p className="text-[11px] font-semibold uppercase text-[#A3A3A3]">Currently On Duty</p>
              <p className="font-display text-2xl font-bold text-[#34D399] tabular-nums mt-1">
                {staffDutyRecords.filter((r) => r.status === 'on_duty').length}
              </p>
            </div>
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
              <p className="text-[11px] font-semibold uppercase text-[#A3A3A3]">Completed Shifts</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {staffDutyRecords.filter((r) => r.status === 'completed').length}
              </p>
            </div>
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4">
              <p className="text-[11px] font-semibold uppercase text-[#A3A3A3]">Total Shift Logs</p>
              <p className="font-display text-2xl font-bold text-[#EF4444] tabular-nums mt-1">
                {staffDutyRecords.length}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Recent Staff Shift Attendance (Read-Only)
            </h3>
            {staffDutyRecords.length === 0 ? (
              <p className="text-xs text-[#A3A3A3]">No staff shift records recorded yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#303030]">
                <table className="w-full text-left text-xs min-w-[600px]">
                  <thead className="bg-[#101010] border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    <tr>
                      <th className="px-4 py-2.5">Staff Member</th>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5">Shift</th>
                      <th className="px-4 py-2.5">Clock In</th>
                      <th className="px-4 py-2.5">Clock Out</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626]">
                    {[...staffDutyRecords]
                      .sort((a, b) => (b.clockInIso || '').localeCompare(a.clockInIso || ''))
                      .slice(0, 25)
                      .map((rec) => (
                        <tr key={rec.recordId} className="hover:bg-[#202020]">
                          <td className="px-4 py-2.5 font-medium text-white">{rec.staffName}</td>
                          <td className="px-4 py-2.5 uppercase text-[11px] text-[#A3A3A3]">
                            {rec.role}
                          </td>
                          <td className="px-4 py-2.5 text-[#D4D4D4]">{rec.shiftType}</td>
                          <td className="px-4 py-2.5 font-mono text-[#A3A3A3] tabular-nums">
                            {rec.clockInIso ? new Date(rec.clockInIso).toLocaleString('en-IN') : '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#A3A3A3] tabular-nums">
                            {rec.clockOutIso
                              ? new Date(rec.clockOutIso).toLocaleString('en-IN')
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                rec.status === 'on_duty'
                                  ? 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399]'
                                  : 'border-[#303030] bg-[#101010] text-[#D4D4D4]'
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

    </div>
  );
};
