/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Plus, Receipt, ShieldAlert, Trash2, X } from 'lucide-react';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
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
  const shouldReduceMotion = useReducedMotion();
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
        <ShieldAlert className="mx-auto h-7 w-7 text-[#EF4444]" strokeWidth={1.75} />
        <h2 className="text-[15px] font-semibold tracking-tight text-white">
          Expenses Access Restricted
        </h2>
        <p className="text-xs text-[#FCA5A5]">
          Your role does not currently include permission to view or record club expenses.
        </p>
      </div>
    );
  }

  const categoryFilterOptions = [
    { value: 'all', label: 'All Categories' },
    ...EXPENSE_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
  ];

  const expenseCategoryOptions = EXPENSE_CATEGORIES.map((cat) => ({
    value: cat,
    label: cat,
  }));

  const paymentMethodOptions = [
    { value: 'bank_transfer' as const, label: 'Bank Transfer' },
    { value: 'upi' as const, label: 'UPI' },
    { value: 'cash' as const, label: 'Cash' },
    { value: 'card' as const, label: 'Card' },
  ];

  const datePresetTabs: ReadonlyArray<{
    id: 'all' | 'today' | 'this_month' | 'this_year' | 'custom';
    label: string;
  }> = [
    { id: 'all', label: 'All' },
    { id: 'today', label: 'Today' },
    { id: 'this_month', label: 'This Month' },
    { id: 'this_year', label: 'This Year' },
    { id: 'custom', label: 'Custom' },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Club Expenses Ledger</span>
          </h2>
          <p className="text-xs text-[#A3A3A3]">
            Track rent, utilities, maintenance, supplies, and inventory restock expenses. Saved entries are immutable (record new or delete to correct).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpenseModalOpen(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Record Expense</span>
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            Filtered Expenses
          </p>
          <p
            className={`text-[20px] leading-tight font-semibold tabular-nums ${
              totalExpenses > 0 ? 'text-[#EF4444]' : 'text-white'
            }`}
          >
            {formatInr(totalExpenses)}
          </p>
          <p className="text-xs text-[#737373]">{filteredExpenses.length} entries in scope</p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            This Month Total
          </p>
          <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
            {formatInr(thisMonthTotal)}
          </p>
          <p className="text-xs text-[#737373]">Current billing month</p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            All Recorded Entries
          </p>
          <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
            {expenses.length}
          </p>
          <p className="text-xs text-[#737373]">Includes manual &amp; inventory restocks</p>
        </div>
      </div>

      {/* Date & Category Filter Bar */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
              Date Filter
            </span>
            <div
              role="tablist"
              aria-label="Expense date filter"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#262626] bg-[#101010] p-1"
            >
              {datePresetTabs.map((tab) => {
                const active = datePreset === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDatePreset(tab.id)}
                    className={`relative rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                      active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="finance-expenses-date-pill"
                        className="absolute inset-0 bg-[#DC2626]"
                        style={{ borderRadius: 6 }}
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                        }
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-full sm:w-48">
            <CustomSelect
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={categoryFilterOptions}
              ariaLabel="Filter expenses by category"
              align="right"
            />
          </div>
        </div>

        <AnimatePresence initial={false}>
          {datePreset === 'custom' && (
            <motion.div
              key="expenses-custom-range"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0, overflow: 'hidden' }}
              animate={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } }
              }
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0, overflow: 'hidden' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#262626] pt-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
                  Range
                </span>
                <div className="w-40">
                  <CustomDatePicker
                    value={customFrom}
                    onChange={setCustomFrom}
                    placeholder="From date"
                    ariaLabel="Expense filter start date"
                    allowClear
                  />
                </div>
                <span className="text-xs text-[#737373]">to</span>
                <div className="w-40">
                  <CustomDatePicker
                    value={customTo}
                    onChange={setCustomTo}
                    placeholder="To date"
                    ariaLabel="Expense filter end date"
                    allowClear
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Category Breakdown */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
        <h3 className="text-[15px] font-semibold tracking-tight text-white">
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
          {totalExpenses === 0 && (
            <p className="text-xs text-[#737373]">No expenses recorded in this period.</p>
          )}
        </div>
      </div>

      {/* Expense Ledger Table */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
        <h3 className="text-[15px] font-semibold tracking-tight text-white">
          Expense Entries ({filteredExpenses.length})
        </h3>

        {filteredExpenses.length === 0 ? (
          <p className="text-xs text-[#737373]">No expense entries found for the selected filter.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Title</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Method</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]/70">
                {filteredExpenses.map((exp) => {
                  const hasSafeReceipt =
                    typeof exp.receiptUrl === 'string' &&
                    (exp.receiptUrl.startsWith('https://') ||
                      exp.receiptUrl.startsWith('http://') ||
                      exp.receiptUrl.startsWith('/'));
                  return (
                    <tr key={exp.expenseId} className="hover:bg-[#181818]">
                      <td className="py-2.5 px-4 tabular-nums text-[#A3A3A3] whitespace-nowrap">
                        {exp.dateIso}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-white">{exp.title}</span>
                          {exp.linkedMovementId && (
                            <span className="rounded border border-[#2E2E2E] bg-[#1A1A1A] px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4]">
                              Inventory Restock
                            </span>
                          )}
                        </div>
                        {(exp.supplierName || exp.description) && (
                          <p className="text-xs text-[#A3A3A3] mt-0.5 line-clamp-2 max-w-md">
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
                            className="inline-block mt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#EF4444] hover:underline"
                          >
                            View Receipt Attachment ↗
                          </a>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="rounded border border-[#262626] bg-[#181818] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4]">
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 uppercase text-[#A3A3A3] text-[11px] font-semibold tracking-[0.06em]">
                        {exp.paymentMethod.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-white whitespace-nowrap">
                        {formatInr(exp.amountInr)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteExpense(exp.expenseId)}
                          className="rounded-md border border-[#262626] bg-[#181818] p-1.5 text-[#A3A3A3] transition-colors hover:border-[#DC2626] hover:text-[#FCA5A5] cursor-pointer"
                          title="Delete expense"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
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
      <AnimatePresence>
        {expenseModalOpen && (
          <motion.div
            key="record-expense-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setExpenseModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="record-expense-title"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                <h3
                  id="record-expense-title"
                  className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2"
                >
                  <Receipt className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                  <span>Record Club Expense</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <form onSubmit={handleRecordExpense} className="space-y-3.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Expense Title <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    placeholder="e.g. Monthly Electricity Bill"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Category <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomSelect
                      value={expCategory}
                      onChange={(val) => setExpCategory(val as ExpenseCategory)}
                      options={expenseCategoryOptions}
                      ariaLabel="Expense category"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Amount (INR) <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder="15000"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white tabular-nums placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Date <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomDatePicker
                      value={expDate}
                      onChange={setExpDate}
                      placeholder="Select date"
                      ariaLabel="Expense date"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Payment Method <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomSelect
                      value={expMethod}
                      onChange={(val) => setExpMethod(val as typeof expMethod)}
                      options={paymentMethodOptions}
                      ariaLabel="Payment method"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Description / Vendor Notes
                  </label>
                  <textarea
                    rows={2}
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="Optional details or vendor reference..."
                    className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => setExpenseModalOpen(false)}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={expBusy}
                    className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                  >
                    {expBusy ? 'Recording...' : 'Save Expense'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
