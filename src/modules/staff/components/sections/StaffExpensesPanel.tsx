/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Plus, Receipt, ShieldAlert, Trash2, X } from 'lucide-react';
import { ExpenseCategory, ExpenseRecord } from '../../../../types/platform';
import { formatInr, StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffExpensesPanelProps extends StaffPortalSharedProps {
  expenses: ExpenseRecord[];
  onSaveExpense: (record: ExpenseRecord) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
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

export const StaffExpensesPanel: React.FC<StaffExpensesPanelProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  expenses = [],
  onSaveExpense,
  onDeleteExpense,
}) => {
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'this_month' | 'this_year' | 'custom'>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Expense modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Rent');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expMethod, setExpMethod] = useState<'upi' | 'bank_transfer' | 'cash' | 'card'>('bank_transfer');
  const [expDesc, setExpDesc] = useState('');
  const [expBusy, setExpBusy] = useState(false);

  const canManageExpenses = staffRole === 'owner' || staffPermissions.viewFinancialReports;

  const todayIso = new Date().toISOString().slice(0, 10);
  const thisMonthPrefix = todayIso.slice(0, 7);
  const thisYearPrefix = todayIso.slice(0, 4);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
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
  }, [expenses, categoryFilter, datePreset, customFrom, customTo, todayIso, thisMonthPrefix, thisYearPrefix]);

  const totalExpenses = useMemo(
    () => filteredExpenses.reduce((s, e) => s + (e.amountInr || 0), 0),
    [filteredExpenses]
  );

  const thisMonthTotal = useMemo(
    () =>
      expenses
        .filter((e) => e.dateIso.startsWith(thisMonthPrefix))
        .reduce((s, e) => s + (e.amountInr || 0), 0),
    [expenses, thisMonthPrefix]
  );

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

  if (!canManageExpenses) {
    return (
      <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#EF4444]" />
        <h2 className="font-display text-lg font-bold uppercase text-white">Expenses Access Restricted</h2>
        <p className="text-xs text-[#FCA5A5]">
          Your role does not currently include permission to view or record club expenses.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <Receipt className="h-5 w-5 text-[#EF4444]" />
            <span>Club Expenses Ledger</span>
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-0.5">
            Track rent, utilities, maintenance, supplies, and inventory restock expenses. Saved entries are immutable (record new or delete to correct).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpenseModalOpen(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Record Expense</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
            Filtered Expenses
          </p>
          <p className="font-display text-2xl font-extrabold text-[#EF4444] tabular-nums">
            {formatInr(totalExpenses)}
          </p>
          <p className="text-[11px] text-[#A3A3A3]">{filteredExpenses.length} entries in scope</p>
        </div>

        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
            This Month Total
          </p>
          <p className="font-display text-2xl font-extrabold text-white tabular-nums">
            {formatInr(thisMonthTotal)}
          </p>
          <p className="text-[11px] text-[#A3A3A3]">Current billing month</p>
        </div>

        <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
            All Recorded Entries
          </p>
          <p className="font-display text-2xl font-extrabold text-white tabular-nums">
            {expenses.length}
          </p>
          <p className="text-[11px] text-[#A3A3A3]">Includes manual &amp; inventory restocks</p>
        </div>
      </div>

      {/* Date & Category Filter Bar */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[#A3A3A3] font-semibold uppercase">Date Filter:</span>
          {(['all', 'today', 'this_month', 'this_year', 'custom'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setDatePreset(p)}
              className={`rounded-md px-3 py-1.5 font-semibold uppercase tracking-wider cursor-pointer ${
                datePreset === p
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {p.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <select
            aria-label="Filter expenses by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#303030] bg-[#0A0A0A] px-2.5 text-xs text-white"
          >
            <option value="all">All Categories</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
        <h3 className="font-display text-base font-bold uppercase text-white">
          Expense Categories Breakdown
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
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
                  <span className="font-mono text-[#EF4444]">
                    {formatInr(catTotal)} ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#222222] overflow-hidden">
                  <div className="h-full bg-[#EF4444]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          {totalExpenses === 0 && (
            <p className="text-xs text-[#A3A3A3]">No expenses recorded in this period.</p>
          )}
        </div>
      </div>

      {/* Expense Ledger Table */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
        <h3 className="font-display text-lg font-bold uppercase text-white">
          Expense Entries ({filteredExpenses.length})
        </h3>

        {filteredExpenses.length === 0 ? (
          <p className="text-xs text-[#A3A3A3]">No expense entries found for the selected filter.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#303030] bg-[#101010]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Title</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Method</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#303030]/70">
                {filteredExpenses.map((exp) => {
                  const hasSafeReceipt =
                    typeof exp.receiptUrl === 'string' &&
                    (exp.receiptUrl.startsWith('https://') ||
                      exp.receiptUrl.startsWith('http://') ||
                      exp.receiptUrl.startsWith('/'));
                  return (
                    <tr key={exp.expenseId} className="hover:bg-[#181818]">
                      <td className="py-2.5 px-4 font-mono text-[#A3A3A3] whitespace-nowrap">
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
                          <p className="text-[11px] text-[#A3A3A3] mt-0.5 line-clamp-2 max-w-md">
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
                            className="inline-block mt-1 text-[10px] font-semibold uppercase text-[#EF4444] hover:underline"
                          >
                            View Receipt Attachment ↗
                          </a>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="rounded border border-[#303030] bg-[#181818] px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 uppercase text-[#A3A3A3]">
                        {exp.paymentMethod.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-[#EF4444]">
                        {formatInr(exp.amountInr)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteExpense(exp.expenseId)}
                          className="rounded border border-[#303030] bg-[#181818] p-1.5 text-[#FCA5A5] hover:border-[#DC2626] cursor-pointer"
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

      {/* Record Expense Modal */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-md rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Record Club Expense
              </h3>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRecordExpense} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Expense Title
                </label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g. Monthly Electricity Bill"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Category
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Amount (INR)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="15000"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Payment Method
                  </label>
                  <select
                    value={expMethod}
                    onChange={(e) => setExpMethod(e.target.value as typeof expMethod)}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#0A0A0A] px-3 text-white uppercase"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Description / Vendor Notes
                </label>
                <textarea
                  rows={2}
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="Optional details or vendor reference..."
                  className="w-full rounded-lg border border-[#303030] bg-[#0A0A0A] p-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#303030]">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={expBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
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
