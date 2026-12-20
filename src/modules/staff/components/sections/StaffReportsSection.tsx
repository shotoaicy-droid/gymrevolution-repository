/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Download,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { ExpenseCategory, ExpenseRecord, PaymentTransactionRecord } from '../../../../types/platform';
import { isOpenOrderStatus } from '../../../../lib/paymentService';
import { formatInr, StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffReportsSectionProps extends StaffPortalSharedProps {
  expenses: ExpenseRecord[];
  onSaveExpense: (record: ExpenseRecord) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  initialTab?: 'overview' | 'memberships' | 'attendance' | 'financial' | 'enquiries';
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
  currentStaffUid,
  currentStaffName,
  staffRole,
  members = [],
  orders = [],
  attendanceRecords = [],
  classBookings = [],
  enquiries = [],
  expenses = [],
  onSaveExpense,
  onDeleteExpense,
  initialTab,
}) => {
  const [reportTab, setReportTab] = useState<'overview' | 'memberships' | 'attendance' | 'financial' | 'enquiries'>(
    initialTab || 'overview'
  );

  React.useEffect(() => {
    if (initialTab) setReportTab(initialTab);
  }, [initialTab]);

  // Date range filters for financial reports
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'this_month' | 'this_year' | 'custom'>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Expense modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Rent');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expMethod, setExpMethod] = useState<'upi' | 'bank_transfer' | 'cash' | 'card'>('bank_transfer');
  const [expDesc, setExpDesc] = useState('');
  const [expBusy, setExpBusy] = useState(false);

  // Financial permissions check
  if (!staffPermissions.viewReports && !staffPermissions.viewFinancialReports) {
    return (
      <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#EF3340]" />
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

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !expAmount) return;
    setExpBusy(true);
    try {
      const amt = Number.parseFloat(expAmount) || 0;
      const record: ExpenseRecord = {
        expenseId: `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        title: expTitle.trim(),
        category: expCategory,
        amountInr: amt,
        dateIso: expDate || todayIso,
        paymentMethod: expMethod,
        description: expDesc.trim() || undefined,
        recordedByUid: currentStaffUid || 'staff_owner',
        recordedByName: currentStaffName || 'Owner/Manager',
        recordedByRole: staffRole,
        createdAtIso: new Date().toISOString(),
      };
      await onSaveExpense(record);
      setExpenseModalOpen(false);
      setExpTitle('');
      setExpAmount('');
      setExpDesc('');
    } finally {
      setExpBusy(false);
    }
  };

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
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#EF3340]" />
            <span>Financial Reports &amp; Expense Ledger</span>
          </h2>
          <p className="text-xs text-[#8E8E8E] mt-0.5">
            Verified revenue reconciliation, expense tracking, operating balances, and executive exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {staffPermissions.viewFinancialReports && (
            <button
              type="button"
              onClick={() => setExpenseModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 text-xs font-bold uppercase text-white hover:bg-[#DC2626] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Record Expense</span>
            </button>
          )}
          <button
            type="button"
            onClick={exportSummaryCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3.5 text-xs font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#EF3340]" />
            <span>Export Report CSV</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Overview', show: true },
          { id: 'financial', label: 'Financial & Expenses', show: staffPermissions.viewFinancialReports },
          { id: 'memberships', label: 'Memberships & Plans', show: true },
          { id: 'attendance', label: 'Attendance & Classes', show: true },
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
                  ? 'bg-[#E11D2E] text-white'
                  : 'border border-[#262626] bg-[#141414] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {reportTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#8E8E8E]">Active Plan Ratio</p>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{retentionRate}%</p>
            <p className="text-xs text-[#7A7A7A]">{activeCount} of {members.length} profiles active</p>
          </div>
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#8E8E8E]">Check-Ins Recorded</p>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{attendanceRecords.length}</p>
            <p className="text-xs text-[#7A7A7A]">Member self-logs + desk + coaching logs</p>
          </div>
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase text-[#8E8E8E]">Lead Conversion Rate</p>
            <p className="font-display text-3xl font-bold text-[#EF3340] tabular-nums">{conversionRate}%</p>
            <p className="text-xs text-[#7A7A7A]">{convertedEnquiries} converted out of {enquiries.length}</p>
          </div>
        </div>
      )}

      {reportTab === 'financial' && staffPermissions.viewFinancialReports && (
        <div className="space-y-6">
          {/* Date Filter Bar */}
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#8E8E8E] font-semibold uppercase">Report Date Filter:</span>
              {(['all', 'today', 'this_month', 'this_year', 'custom'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDatePreset(p)}
                  className={`rounded-md px-3 py-1.5 font-semibold uppercase tracking-wider cursor-pointer ${
                    datePreset === p
                      ? 'bg-[#E11D2E] text-white'
                      : 'border border-[#262626] bg-[#141414] text-[#A3A3A3] hover:text-white'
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
                  className="h-8 rounded border border-[#262626] bg-[#090909] px-2 text-white"
                />
                <span className="text-[#8E8E8E]">to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-8 rounded border border-[#262626] bg-[#090909] px-2 text-white"
                />
              </div>
            )}
          </div>

          {/* Financial Overview KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Collected Revenue</p>
              <p className="font-display text-2xl font-extrabold text-emerald-400 tabular-nums">
                {formatInr(totalCollectedRevenue)}
              </p>
              <p className="text-[11px] text-[#7A7A7A]">Verified orders only</p>
            </div>

            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Pending Payments</p>
              <p className="font-display text-2xl font-extrabold text-amber-400 tabular-nums">
                {formatInr(pendingPaymentsTotal)}
              </p>
              <p className="text-[11px] text-[#7A7A7A]">{pendingOrders.length} pending orders</p>
            </div>

            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Recorded Expenses</p>
              <p className="font-display text-2xl font-extrabold text-[#EF3340] tabular-nums">
                {formatInr(totalExpenses)}
              </p>
              <p className="text-[11px] text-[#7A7A7A]">{filteredExpenses.length} expense entries</p>
            </div>

            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">Net Operating Balance</p>
              <p
                className={`font-display text-2xl font-extrabold tabular-nums ${
                  netOperatingBalance >= 0 ? 'text-emerald-400' : 'text-[#EF3340]'
                }`}
              >
                {formatInr(netOperatingBalance)}
              </p>
              <p className="text-[11px] text-[#7A7A7A]">Revenue minus recorded expenses</p>
            </div>
          </div>

          {/* Revenue Breakdown & Payment Methods */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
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
                      <div className="h-2 rounded-full bg-[#1C1C1C] overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                {methodTotals.size === 0 && <p className="text-xs text-[#8E8E8E]">No verified transactions in date range.</p>}
              </div>
            </div>

            {/* Expense Categories Breakdown */}
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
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
                        <span className="font-mono text-[#EF3340]">{formatInr(catTotal)} ({pct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#1C1C1C] overflow-hidden">
                        <div className="h-full bg-[#EF3340]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                {totalExpenses === 0 && <p className="text-xs text-[#8E8E8E]">No expenses recorded in this period.</p>}
              </div>
            </div>
          </div>

          {/* Expense Ledger Table */}
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center justify-between">
              <span>Expense Ledger ({filteredExpenses.length})</span>
            </h3>

            {filteredExpenses.length === 0 ? (
              <p className="text-xs text-[#8E8E8E]">No expense entries found for the selected filter.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#202020] bg-[#0B0B0B]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#1E1E1E] text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Title</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Method</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A1A1A]">
                    {filteredExpenses.map((exp) => {
                      const hasSafeReceipt =
                        typeof exp.receiptUrl === 'string' &&
                        (exp.receiptUrl.startsWith('https://') ||
                          exp.receiptUrl.startsWith('http://') ||
                          exp.receiptUrl.startsWith('/'));
                      return (
                        <tr key={exp.expenseId} className="hover:bg-[#141414]">
                          <td className="py-2.5 px-4 font-mono text-[#8E8E8E] whitespace-nowrap">
                            {exp.dateIso}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-white">{exp.title}</span>
                              {exp.linkedMovementId && (
                                <span className="rounded border border-emerald-900/70 bg-emerald-950/50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                                  Inventory Restock
                                </span>
                              )}
                            </div>
                            {(exp.supplierName || exp.description) && (
                              <p className="text-[11px] text-[#8E8E8E] mt-0.5 line-clamp-2 max-w-md">
                                {exp.supplierName ? `Supplier: ${exp.supplierName} · ` : ''}
                                {exp.quantityPurchased && exp.unitCostInr !== undefined
                                  ? `Qty ${exp.quantityPurchased} × ${formatInr(exp.unitCostInr)} · `
                                  : ''}
                                {exp.description || ''}
                              </p>
                            )}
                            {hasSafeReceipt && exp.receiptUrl && (
                              <a
                                href={exp.receiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-block mt-1 text-[10px] font-semibold uppercase text-[#EF3340] hover:underline"
                              >
                                View Receipt Attachment ↗
                              </a>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="rounded border border-[#2C2C2C] bg-[#181818] px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                              {exp.category}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 uppercase text-[#A3A3A3]">
                            {exp.paymentMethod.replace('_', ' ')}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-[#EF3340]">
                            {formatInr(exp.amountInr)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => void onDeleteExpense(exp.expenseId)}
                              className="rounded border border-[#2C2C2C] bg-[#181818] p-1.5 text-[#FCA5A5] hover:border-[#E11D2E] cursor-pointer"
                              title="Delete expense"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {reportTab === 'memberships' && (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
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
                  <div className="h-2 rounded-full bg-[#1C1C1C] overflow-hidden">
                    <div className="h-full bg-[#E11D2E]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {planRows.length === 0 && <p className="text-xs text-[#8E8E8E]">No member plan records yet.</p>}
          </div>
        </div>
      )}

      {reportTab === 'attendance' && (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4 text-xs">
          <h3 className="font-display text-lg font-bold uppercase text-white">Check-In Channel Split</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Reception Desk QR</p>
              <p className="font-display text-2xl font-bold text-[#EF3340] tabular-nums mt-1">
                {
                  attendanceRecords.filter(
                    (a) => a.checkInMethod === 'reception_qr' || a.checkInMethod === 'qr_scan'
                  ).length
                }
              </p>
            </div>
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Online Check-In</p>
              <p className="font-display text-2xl font-bold text-[#10B981] tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'online').length}
              </p>
            </div>
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Front-Desk Assists</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'front_desk').length}
              </p>
            </div>
            <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4">
              <p className="text-[#8E8E8E] uppercase font-semibold">Coaching Sessions</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {attendanceRecords.filter((a) => a.checkInMethod === 'trainer_session').length}
              </p>
            </div>
          </div>
        </div>
      )}

      {reportTab === 'enquiries' && staffPermissions.viewEnquiries && (
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4 text-xs">
          <h3 className="font-display text-lg font-bold uppercase text-white">Enquiry Pipeline Distribution</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {(['new', 'contacted', 'interested', 'trial_scheduled', 'converted', 'not_interested', 'closed'] as const).map((s) => (
              <div key={s} className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-3 text-center">
                <p className="text-[10px] font-bold uppercase text-[#8E8E8E]">{s.replace('_', ' ')}</p>
                <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                  {enquiries.filter((e) => e.status === s).length}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Record Expense Modal */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Record Club Expense
              </h3>
              <button type="button" onClick={() => setExpenseModalOpen(false)} className="text-[#8E8E8E] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRecordExpense} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Expense Title</label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g. Monthly Electricity Bill"
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Category</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Amount (INR)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="15000"
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Payment Method</label>
                  <select
                    value={expMethod}
                    onChange={(e) => setExpMethod(e.target.value as typeof expMethod)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#090909] px-3 text-white uppercase"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Description / Vendor Notes</label>
                <textarea
                  rows={2}
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="Optional details or vendor reference..."
                  className="w-full rounded-lg border border-[#262626] bg-[#090909] p-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#202020]">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={expBusy}
                  className="h-9 rounded-lg bg-[#E11D2E] px-4 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {expBusy ? 'Recording...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
