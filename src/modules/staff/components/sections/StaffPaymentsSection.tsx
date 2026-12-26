/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Filter,
  History,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  User,
  X,
  XCircle,
  MessageSquare,
} from 'lucide-react';
import { downloadOrderReceipt } from '../../../../lib/receiptGenerator';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { PaymentReceivingQrDisplay } from '../../../../components/shared/PaymentReceivingQrDisplay';
import { WhatsAppMessageModal } from '../../../../components/ui/WhatsAppMessageModal';
import { CustomCheckbox } from '../../../../components/ui/CustomCheckbox';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { generateVerifiedReceiptWhatsAppMessage } from '../../../../lib/whatsappService';
import {
  formatOrderStatusLabel,
  isOpenOrderStatus,
  isUpiCheckoutEnabled,
  resolveEffectivePaymentQrMode,
} from '../../../../lib/paymentService';
import {
  MembershipOrder,
  PaymentAdjustmentType,
  PaymentAuditRecord,
  PaymentMethodType,
  PaymentTransactionRecord,
} from '../../../../types/platform';
import { formatInr, StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffPaymentsSectionProps extends StaffPortalSharedProps {
  paymentTransactions: PaymentTransactionRecord[];
  paymentAuditLogs: PaymentAuditRecord[];
  onVerifyOrder: (
    order: MembershipOrder,
    decision: 'verified' | 'rejected' | 'cancelled',
    verifiedUtr?: string,
    rejectedReason?: string
  ) => Promise<void>;
  onRecordOfflinePayment: (input: {
    uid: string;
    memberName: string;
    memberContact?: string;
    planId: string;
    planName: string;
    durationLabel: string;
    priceDisplay: string;
    amountInr: number;
    paymentMethod: PaymentMethodType;
    paymentDateIso: string;
    referenceNumber?: string;
    notes?: string;
    activateMembership?: boolean;
  }) => Promise<{ success: boolean; orderId?: string; paymentId?: string; error?: string }>;
  onRecordRefundOrAdjustment: (input: {
    order: MembershipOrder;
    parentPaymentId?: string;
    adjustmentType: PaymentAdjustmentType;
    amountInr: number;
    reason: string;
    notes?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onSyncGatewayLedger: () => Promise<void>;
  onOpenMemberProfile: (uid: string) => void;
  onOpenUpiSettings?: () => void;
  controlledTab?: PaymentTab;
  controlledStatusFilter?:
    | 'all'
    | 'open'
    | 'initiated'
    | 'awaiting_member_submission'
    | 'pending_verification'
    | 'verified'
    | 'rejected'
    | 'failed'
    | 'expired'
    | 'refunded'
    | 'cancelled';
  hideInternalTabBar?: boolean;
  onTabChange?: (tab: PaymentTab) => void;
  sectionHint?: string;
}

export type PaymentTab = 'transactions' | 'reports' | 'audit';
type DatePreset = 'all' | 'today' | 'week' | 'month' | 'custom';

function getOrderDateKey(order: MembershipOrder): string {
  if (order.paymentDateIso && /^\d{4}-\d{2}-\d{2}/.test(order.paymentDateIso)) {
    return order.paymentDateIso.slice(0, 10);
  }
  if (order.createdAtIso) {
    const dt = new Date(order.createdAtIso);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function getTxDateKey(tx: PaymentTransactionRecord): string {
  if (tx.paymentDateIso && /^\d{4}-\d{2}-\d{2}/.test(tx.paymentDateIso)) {
    return tx.paymentDateIso.slice(0, 10);
  }
  if (tx.createdAtIso) {
    return tx.createdAtIso.slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function formatMethodLabel(method?: string): string {
  switch (method) {
    case 'upi':
      return 'UPI';
    case 'card':
      return 'POS Card';
    case 'cash':
      return 'Cash';
    case 'bank_transfer':
      return 'Bank Transfer';
    case 'front_desk':
      return 'Front Desk';
    default:
      return (method || 'Other').replace(/_/g, ' ');
  }
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value == null ? '' : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

function triggerCsvDownload(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const lines = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const StaffPaymentsSection: React.FC<StaffPaymentsSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffName,
  members,
  orders,
  managedPlans,
  paymentTransactions,
  paymentAuditLogs,
  onVerifyOrder,
  onRecordOfflinePayment,
  onRecordRefundOrAdjustment,
  onSyncGatewayLedger,
  onOpenMemberProfile,
  onOpenUpiSettings,
  controlledTab,
  controlledStatusFilter,
  hideInternalTabBar = false,
  onTabChange,
  sectionHint,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [internalTab, setInternalTab] = useState<PaymentTab>(controlledTab || 'transactions');
  const activeTab: PaymentTab = controlledTab || internalTab;
  const setActiveTab = (next: PaymentTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    | 'all'
    | 'open'
    | 'initiated'
    | 'awaiting_member_submission'
    | 'pending_verification'
    | 'verified'
    | 'rejected'
    | 'failed'
    | 'expired'
    | 'refunded'
    | 'cancelled'
  >(controlledStatusFilter || 'all');
  React.useEffect(() => {
    if (controlledStatusFilter) {
      setStatusFilter(controlledStatusFilter);
    }
  }, [controlledStatusFilter]);
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [planFilter, setPlanFilter] = useState<string>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const [busyOrderId, setBusyOrderId] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);

  // Modals
  const [detailOrder, setDetailOrder] = useState<MembershipOrder | null>(null);
  const [historyUid, setHistoryUid] = useState<string | null>(null);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [refundOrder, setRefundOrder] = useState<MembershipOrder | null>(null);
  const [verifyModalOrder, setVerifyModalOrder] = useState<MembershipOrder | null>(null);
  const [verifyUtrInput, setVerifyUtrInput] = useState('');
  const [rejectModalOrder, setRejectModalOrder] = useState<MembershipOrder | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const { businessProfile, upiConfig, isUpiLiveFromFirestore } = useGymPolicies();
  const effectiveQrMode = resolveEffectivePaymentQrMode(upiConfig);

  // WhatsApp Verified Receipt Modal State
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waRecipientName, setWaRecipientName] = useState('');
  const [waRecipientPhone, setWaRecipientPhone] = useState('');
  const [waDefaultMessage, setWaDefaultMessage] = useState('');
  const [waModalTitle, setWaModalTitle] = useState('Share Verified Receipt');

  const handleShareOrderReceiptWhatsApp = (order: MembershipOrder) => {
    if (order.status !== 'verified') {
      return;
    }
    const memberMatch = members.find((m) => m.uid === order.uid);
    const memberName = order.memberName || memberMatch?.displayName || 'Member';
    const memberPhone = order.memberContact || memberMatch?.phone || '';

    const defaultMsg = generateVerifiedReceiptWhatsAppMessage({
      memberName,
      orderId: order.orderId,
      receiptNo: order.receiptNumber,
      amountInr: order.amountInr,
      planName: order.planName,
      paymentMethod: formatMethodLabel(order.paymentMethod),
      paymentDateIso: order.paymentDateIso || (order.createdAtIso ? order.createdAtIso.slice(0, 10) : undefined),
      gymName: businessProfile?.gymName || 'GYM REVOLUTION',
    });

    setWaRecipientName(memberName);
    setWaRecipientPhone(memberPhone);
    setWaDefaultMessage(defaultMsg);
    setWaModalTitle(`Verified Receipt · ${order.receiptNumber || order.orderId.slice(-8).toUpperCase()}`);
    setWaModalOpen(true);
  };

  // Offline Payment Modal State
  const [offMemberUid, setOffMemberUid] = useState('');
  const [offPlanId, setOffPlanId] = useState('');
  const [offAmount, setOffAmount] = useState('');
  const [offMethod, setOffMethod] = useState<PaymentMethodType>('cash');
  const [offDateIso, setOffDateIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [offRef, setOffRef] = useState('');
  const [offActivateMembership, setOffActivateMembership] = useState(true);
  const [offNotes, setOffNotes] = useState('');
  const [offError, setOffError] = useState('');
  const [offBusy, setOffBusy] = useState(false);

  // Refund / Adjustment Modal State
  const [adjType, setAdjType] = useState<PaymentAdjustmentType>('refund');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjNotes, setAdjNotes] = useState('');
  const [adjError, setAdjError] = useState('');
  const [adjBusy, setAdjBusy] = useState(false);

  // Reports Range State
  const [reportFrom, setReportFrom] = useState(() => {
    const dt = new Date();
    dt.setDate(1);
    return dt.toISOString().slice(0, 10);
  });
  const [reportTo, setReportTo] = useState(() => new Date().toISOString().slice(0, 10));

  const canRecordOrVerify = staffRole === 'owner' || staffPermissions.verifyPayments;
  const canRefundOrAdjust =
    staffRole === 'owner' || (staffRole === 'manager' && staffPermissions.verifyPayments);

  // Map linked child adjustments/refunds by orderId
  const orderAdjustmentsMap = useMemo(() => {
    const map = new Map<string, PaymentTransactionRecord[]>();
    for (const tx of paymentTransactions) {
      if (tx.status === 'refunded' || tx.status === 'partially_refunded' || tx.status === 'adjustment') {
        const list = map.get(tx.orderId) || [];
        list.push(tx);
        map.set(tx.orderId, list);
      }
    }
    return map;
  }, [paymentTransactions]);

  // Financial KPIs: strictly separate collected revenue from pending/failed/cancelled
  const kpis = useMemo(() => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const monthPrefix = todayKey.slice(0, 7);

    let todayCollections = 0;
    let monthCollections = 0;
    let totalGrossCollected = 0;
    let confirmedOrderCount = 0;

    for (const order of orders) {
      if (order.status === 'verified' || order.status === 'refunded') {
        const amt = Number(order.amountInr || 0);
        const dateKey = getOrderDateKey(order);
        totalGrossCollected += amt;
        confirmedOrderCount += 1;
        if (dateKey === todayKey) todayCollections += amt;
        if (dateKey.startsWith(monthPrefix)) monthCollections += amt;
      }
    }

    let totalRefundsAndDebits = 0;
    let todayRefundsAndDebits = 0;
    let monthRefundsAndDebits = 0;
    let totalCreditAdj = 0;
    let todayCreditAdj = 0;
    let monthCreditAdj = 0;
    let refundCount = 0;

    // Deduct refunds/debits from child payment records, avoiding double counting against order.refundedAmountInr
    const ordersWithTxAdjustments = new Set<string>();
    for (const tx of paymentTransactions) {
      if (tx.status === 'refunded' || tx.status === 'partially_refunded' || tx.status === 'adjustment') {
        ordersWithTxAdjustments.add(tx.orderId);
        const dateKey = getTxDateKey(tx);
        const val = Number(tx.amountInr || 0);
        if (val < 0) {
          const absVal = Math.abs(val);
          totalRefundsAndDebits += absVal;
          refundCount += 1;
          if (dateKey === todayKey) todayRefundsAndDebits += absVal;
          if (dateKey.startsWith(monthPrefix)) monthRefundsAndDebits += absVal;
        } else if (val > 0 && tx.adjustmentType === 'correction_credit') {
          totalCreditAdj += val;
          if (dateKey === todayKey) todayCreditAdj += val;
          if (dateKey.startsWith(monthPrefix)) monthCreditAdj += val;
        }
      }
    }

    for (const order of orders) {
      if (
        (order.status === 'refunded' || Number(order.refundedAmountInr || 0) > 0) &&
        !ordersWithTxAdjustments.has(order.orderId)
      ) {
        const rfnd = Number(order.refundedAmountInr || order.amountInr || 0);
        const rfndDate = order.refundedAtIso ? order.refundedAtIso.slice(0, 10) : getOrderDateKey(order);
        totalRefundsAndDebits += rfnd;
        refundCount += 1;
        if (rfndDate === todayKey) todayRefundsAndDebits += rfnd;
        if (rfndDate.startsWith(monthPrefix)) monthRefundsAndDebits += rfnd;
      }
    }

    const pendingOrders = orders.filter((o) => isOpenOrderStatus(o.status));
    const pendingAmount = pendingOrders.reduce((s, o) => s + Number(o.amountInr || 0), 0);
    const failedOrders = orders.filter(
      (o) => o.status === 'failed' || o.status === 'rejected' || o.status === 'expired'
    );
    const failedAmount = failedOrders.reduce((s, o) => s + Number(o.amountInr || 0), 0);

    return {
      todayCollections: Math.max(0, todayCollections + todayCreditAdj - todayRefundsAndDebits),
      monthCollections: Math.max(0, monthCollections + monthCreditAdj - monthRefundsAndDebits),
      totalNetCollected: Math.max(0, totalGrossCollected + totalCreditAdj - totalRefundsAndDebits),
      confirmedOrderCount,
      pendingCount: pendingOrders.length,
      pendingAmount,
      failedCount: failedOrders.length,
      failedAmount,
      refundCount,
      totalRefundsAndDebits,
    };
  }, [orders, paymentTransactions]);

  const distinctPlans = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of managedPlans) {
      map.set(p.planId, p.tierName);
    }
    for (const o of orders) {
      if (o.planId && o.planName && !map.has(o.planId)) {
        map.set(o.planId, o.planName);
      }
    }
    return Array.from(map.entries()).map(([planId, planName]) => ({ planId, planName }));
  }, [managedPlans, orders]);

  // Date bounds for transaction list
  const dateBounds = useMemo(() => {
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    if (datePreset === 'today') return { from: todayIso, to: todayIso };
    if (datePreset === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      const fromIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(start.getDate()).padStart(2, '0')}`;
      return { from: fromIso, to: todayIso };
    }
    if (datePreset === 'month') {
      return { from: `${todayIso.slice(0, 7)}-01`, to: todayIso };
    }
    if (datePreset === 'custom') {
      return { from: customFrom, to: customTo };
    }
    return { from: '', to: '' };
  }, [datePreset, customFrom, customTo]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'open') {
        if (!isOpenOrderStatus(o.status)) return false;
      } else if (statusFilter !== 'all' && o.status !== statusFilter) {
        return false;
      }
      if (methodFilter !== 'all' && o.paymentMethod !== methodFilter) return false;
      if (planFilter !== 'all' && o.planId !== planFilter) return false;

      const dKey = getOrderDateKey(o);
      if (dateBounds.from && dKey < dateBounds.from) return false;
      if (dateBounds.to && dKey > dateBounds.to) return false;

      if (q) {
        const hay = [
          o.orderId,
          o.uid,
          o.memberName,
          o.memberContact || '',
          o.planName,
          o.paymentId || '',
          o.transactionRef || '',
          o.upiId || '',
          o.referenceNumber || '',
          o.receiptNumber || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter, methodFilter, planFilter, dateBounds]);

  // Daily & Monthly Collection Reports
  const collectionReports = useMemo(() => {
    type Bucket = {
      key: string;
      txCount: number;
      cash: number;
      upi: number;
      card: number;
      bank: number;
      gross: number;
      refunds: number;
      credits: number;
    };

    const dailyMap = new Map<string, Bucket>();
    const monthlyMap = new Map<string, Bucket>();

    const ensureBucket = (map: Map<string, Bucket>, key: string): Bucket => {
      if (!map.has(key)) {
        map.set(key, {
          key,
          txCount: 0,
          cash: 0,
          upi: 0,
          card: 0,
          bank: 0,
          gross: 0,
          refunds: 0,
          credits: 0,
        });
      }
      return map.get(key)!;
    };

    const inReportRange = (dKey: string) => {
      if (reportFrom && dKey < reportFrom) return false;
      if (reportTo && dKey > reportTo) return false;
      return true;
    };

    const addOrderAmount = (b: Bucket, order: MembershipOrder) => {
      const amt = Number(order.amountInr || 0);
      b.txCount += 1;
      b.gross += amt;
      if (order.paymentMethod === 'cash' || order.paymentMethod === 'front_desk') {
        b.cash += amt;
      } else if (order.paymentMethod === 'upi') {
        b.upi += amt;
      } else if (order.paymentMethod === 'card') {
        b.card += amt;
      } else {
        b.bank += amt;
      }
    };

    for (const order of orders) {
      if (order.status !== 'verified' && order.status !== 'refunded') continue;
      const dKey = getOrderDateKey(order);
      if (!inReportRange(dKey)) continue;
      addOrderAmount(ensureBucket(dailyMap, dKey), order);
      addOrderAmount(ensureBucket(monthlyMap, dKey.slice(0, 7)), order);
    }

    const ordersWithTxRefunds = new Set<string>();
    for (const tx of paymentTransactions) {
      if (tx.status !== 'refunded' && tx.status !== 'partially_refunded' && tx.status !== 'adjustment') {
        continue;
      }
      ordersWithTxRefunds.add(tx.orderId);
      const dKey = getTxDateKey(tx);
      if (!inReportRange(dKey)) continue;
      const val = Number(tx.amountInr || 0);
      const dBucket = ensureBucket(dailyMap, dKey);
      const mBucket = ensureBucket(monthlyMap, dKey.slice(0, 7));
      if (val < 0) {
        dBucket.refunds += Math.abs(val);
        mBucket.refunds += Math.abs(val);
      } else if (val > 0) {
        dBucket.credits += val;
        mBucket.credits += val;
      }
    }

    for (const order of orders) {
      if (
        (order.status === 'refunded' || Number(order.refundedAmountInr || 0) > 0) &&
        !ordersWithTxRefunds.has(order.orderId)
      ) {
        const dKey = order.refundedAtIso ? order.refundedAtIso.slice(0, 10) : getOrderDateKey(order);
        if (!inReportRange(dKey)) continue;
        const amt = Number(order.refundedAmountInr || order.amountInr || 0);
        ensureBucket(dailyMap, dKey).refunds += amt;
        ensureBucket(monthlyMap, dKey.slice(0, 7)).refunds += amt;
      }
    }

    const dailyRows = Array.from(dailyMap.values())
      .map((b) => ({ ...b, net: b.gross + b.credits - b.refunds }))
      .sort((a, b) => b.key.localeCompare(a.key));
    const monthlyRows = Array.from(monthlyMap.values())
      .map((b) => ({ ...b, net: b.gross + b.credits - b.refunds }))
      .sort((a, b) => b.key.localeCompare(a.key));

    return { dailyRows, monthlyRows };
  }, [orders, paymentTransactions, reportFrom, reportTo]);

  // Member Payment History lookup
  const memberHistoryData = useMemo(() => {
    if (!historyUid) return null;
    const member = members.find((m) => m.uid === historyUid);
    const memberOrders = orders.filter((o) => o.uid === historyUid);
    const memberAdj = paymentTransactions.filter(
      (p) =>
        p.uid === historyUid &&
        (p.status === 'refunded' || p.status === 'partially_refunded' || p.status === 'adjustment')
    );
    const grossPaid = memberOrders
      .filter((o) => o.status === 'verified' || o.status === 'refunded')
      .reduce((s, o) => s + Number(o.amountInr || 0), 0);
    const pendingAmt = memberOrders
      .filter((o) => isOpenOrderStatus(o.status))
      .reduce((s, o) => s + Number(o.amountInr || 0), 0);
    const refundedAmt = memberAdj
      .filter((t) => t.amountInr < 0)
      .reduce((s, t) => s + Math.abs(t.amountInr), 0);

    return {
      uid: historyUid,
      name: member?.displayName || memberOrders[0]?.memberName || 'Member',
      phone: member?.phone || memberOrders[0]?.memberContact || 'Not recorded',
      status: member?.membershipStatus || 'inactive',
      orders: memberOrders,
      adjustments: memberAdj,
      netPaid: Math.max(0, grossPaid - refundedAmt),
      pendingAmt,
      refundedAmt,
    };
  }, [historyUid, members, orders, paymentTransactions]);

  if (!staffPermissions.viewPayments && staffRole !== 'owner') {
    return (
      <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
        <ShieldAlert className="mx-auto h-7 w-7 text-[#EF4444]" strokeWidth={1.75} />
        <h2 className="text-[15px] font-semibold tracking-tight text-white">
          Financial Access Restricted
        </h2>
        <p className="text-xs text-[#FCA5A5]">
          Your active role does not have permission to view billing orders, transactions, or payment receipts.
        </p>
      </div>
    );
  }

  const handleDecision = async (
    order: MembershipOrder,
    decision: 'verified' | 'rejected' | 'cancelled'
  ) => {
    if (decision === 'verified' && order.paymentMethod === 'upi') {
      setVerifyModalOrder(order);
      setVerifyUtrInput(order.referenceNumber || '');
      return;
    }
    if (decision === 'rejected') {
      setRejectModalOrder(order);
      setRejectReasonInput('Payment proof could not be matched with gym bank statement');
      return;
    }
    setBusyOrderId(order.orderId);
    try {
      await onVerifyOrder(order, decision);
    } finally {
      setBusyOrderId('');
    }
  };

  const handleConfirmVerifyModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyModalOrder) return;
    const target = verifyModalOrder;
    const cleanedUtr = verifyUtrInput.trim();
    setBusyOrderId(target.orderId);
    try {
      await onVerifyOrder(target, 'verified', cleanedUtr || undefined);
      setVerifyModalOrder(null);
      setVerifyUtrInput('');
    } finally {
      setBusyOrderId('');
    }
  };

  const handleConfirmRejectModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalOrder) return;
    const target = rejectModalOrder;
    const cleanedReason =
      rejectReasonInput.trim() || 'Payment proof could not be matched with bank statement';
    setBusyOrderId(target.orderId);
    try {
      await onVerifyOrder(target, 'rejected', undefined, cleanedReason);
      setRejectModalOrder(null);
      setRejectReasonInput('');
    } finally {
      setBusyOrderId('');
    }
  };

  const handleOpenOfflineModal = () => {
    const activeMembers = members.filter((m) => m.membershipStatus !== 'suspended');
    const defaultMember = activeMembers[0] || members[0];
    const activePlans = managedPlans.filter((p) => p.active);
    const defaultPlan = activePlans[0] || managedPlans[0];
    setOffMemberUid(defaultMember?.uid || '');
    setOffPlanId(defaultPlan?.planId || 'custom_charge');
    setOffAmount(defaultPlan ? String(defaultPlan.amountInr) : '');
    setOffMethod('cash');
    setOffDateIso(new Date().toISOString().slice(0, 10));
    setOffRef('');
    setOffActivateMembership(Boolean(defaultPlan));
    setOffNotes('');
    setOffError('');
    setShowOfflineModal(true);
  };

  const handleOfflinePlanChange = (newPlanId: string) => {
    setOffPlanId(newPlanId);
    if (newPlanId === 'custom_charge') {
      setOffActivateMembership(false);
      return;
    }
    const matched = managedPlans.find((p) => p.planId === newPlanId);
    if (matched) {
      setOffAmount(String(matched.amountInr));
      setOffActivateMembership(true);
    }
  };

  const handleSubmitOfflinePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setOffError('');

    const member = members.find((m) => m.uid === offMemberUid);
    if (!member) {
      setOffError('Please select a registered member.');
      return;
    }
    const numericAmt = Number(offAmount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setOffError('Please enter a valid payment amount greater than ₹0.');
      return;
    }
    if (!offDateIso) {
      setOffError('Please select the payment date.');
      return;
    }
    const trimmedRef = offRef.trim();
    if ((offMethod === 'upi' || offMethod === 'card' || offMethod === 'bank_transfer') && trimmedRef.length < 3) {
      setOffError(
        `A transaction reference number is required for ${formatMethodLabel(offMethod)} payments.`
      );
      return;
    }

    const matchedPlan = managedPlans.find((p) => p.planId === offPlanId);
    const planName = matchedPlan?.tierName || 'Custom Gym Payment';
    const durationLabel = matchedPlan?.durationLabel || 'One-time Charge';
    const priceDisplay = matchedPlan?.priceDisplay || `₹${numericAmt.toLocaleString('en-IN')}`;

    setOffBusy(true);
    try {
      const res = await onRecordOfflinePayment({
        uid: member.uid,
        memberName: member.displayName,
        memberContact: member.phone || member.email,
        planId: offPlanId || 'custom_charge',
        planName,
        durationLabel,
        priceDisplay,
        amountInr: numericAmt,
        paymentMethod: offMethod,
        paymentDateIso: offDateIso,
        referenceNumber: trimmedRef || undefined,
        notes: offNotes.trim() || undefined,
        activateMembership: offActivateMembership && offPlanId !== 'custom_charge',
      });
      if (!res.success) {
        setOffError(res.error || 'Could not record payment.');
        return;
      }
      setShowOfflineModal(false);
    } finally {
      setOffBusy(false);
    }
  };

  const openRefundModal = (order: MembershipOrder) => {
    const refundedSoFar = Number(order.refundedAmountInr || 0);
    const remaining = Math.max(0, Number(order.amountInr || 0) - refundedSoFar);
    setRefundOrder(order);
    setAdjType(remaining === order.amountInr ? 'refund' : 'partial_refund');
    setAdjAmount(String(remaining));
    setAdjReason('');
    setAdjNotes('');
    setAdjError('');
  };

  const handleSubmitRefundOrAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundOrder) return;
    setAdjError('');

    const numericAmt = Number(adjAmount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setAdjError('Enter an amount greater than ₹0.');
      return;
    }
    if (adjReason.trim().length < 3) {
      setAdjError('Please provide an audit reason (minimum 3 characters).');
      return;
    }

    setAdjBusy(true);
    try {
      const res = await onRecordRefundOrAdjustment({
        order: refundOrder,
        parentPaymentId: refundOrder.paymentId || refundOrder.orderId,
        adjustmentType: adjType,
        amountInr: numericAmt,
        reason: adjReason.trim(),
        notes: adjNotes.trim() || undefined,
      });
      if (!res.success) {
        setAdjError(res.error || 'Failed to record refund/adjustment.');
        return;
      }
      setRefundOrder(null);
      if (detailOrder && detailOrder.orderId === refundOrder.orderId) {
        setDetailOrder(null);
      }
    } finally {
      setAdjBusy(false);
    }
  };

  const handleExportTransactionsCsv = () => {
    triggerCsvDownload(
      `gym-revolution-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Order ID',
        'Payment ID',
        'Txn Ref',
        'Receipt #',
        'Member ID',
        'Member Name',
        'Plan',
        'Payment Method',
        'UTR / Reference #',
        'Payment Date',
        'Amount (INR)',
        'Refunded (INR)',
        'Status',
        'Recorded By',
      ],
      filteredOrders.map((o) => [
        o.orderId,
        o.paymentId || '',
        o.transactionRef || '',
        o.receiptNumber || `REC-${o.orderId.slice(-8).toUpperCase()}`,
        o.uid,
        o.memberName,
        o.planName,
        formatMethodLabel(o.paymentMethod),
        o.referenceNumber || '',
        getOrderDateKey(o),
        o.amountInr,
        o.refundedAmountInr || 0,
        formatOrderStatusLabel(o.status),
        o.verifiedByName || o.recordedByName || (o.source === 'online_checkout' ? 'Direct UPI Online' : 'System'),
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {staffRole === 'owner' && onOpenUpiSettings && (
          <button
            type="button"
            onClick={onOpenUpiSettings}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>UPI Settings</span>
          </button>
        )}

        <button
          type="button"
          disabled={syncBusy}
          onClick={async () => {
            setSyncBusy(true);
            try {
              await onSyncGatewayLedger();
            } finally {
              setSyncBusy(false);
            }
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#A3A3A3] ${syncBusy ? 'animate-spin' : ''}`} strokeWidth={1.75} />
          <span>Sync Ledger</span>
        </button>

        <button
          type="button"
          onClick={handleExportTransactionsCsv}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
          <span>Export CSV</span>
        </button>

        {canRecordOrVerify && (
          <button
            type="button"
            onClick={handleOpenOfflineModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Record Offline Payment</span>
          </button>
        )}
      </div>

      {/* 6 Financial Overview KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            Today&apos;s Collections
          </p>
          <p
            className={`text-[20px] leading-tight font-semibold tabular-nums ${
              kpis.todayCollections > 0 ? 'text-[#10B981]' : 'text-white'
            }`}
          >
            {formatInr(kpis.todayCollections)}
          </p>
          <p className="text-xs text-[#737373]">Net verified today</p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            This Month&apos;s Collections
          </p>
          <p
            className={`text-[20px] leading-tight font-semibold tabular-nums ${
              kpis.monthCollections > 0 ? 'text-[#10B981]' : 'text-white'
            }`}
          >
            {formatInr(kpis.monthCollections)}
          </p>
          <p className="text-xs text-[#737373]">Net verified this month</p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            Total Recorded Revenue
          </p>
          <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
            {formatInr(kpis.totalNetCollected)}
          </p>
          <p className="text-xs text-[#737373]">
            {kpis.confirmedOrderCount} settled payments
          </p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            Pending Payments
          </p>
          <p
            className={`text-[20px] leading-tight font-semibold tabular-nums ${
              kpis.pendingAmount > 0 ? 'text-[#F59E0B]' : 'text-white'
            }`}
          >
            {formatInr(kpis.pendingAmount)}
          </p>
          <p className="text-xs text-[#737373]">
            {kpis.pendingCount} awaiting &middot; Excluded
          </p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            Rejected / Failed / Expired
          </p>
          <p
            className={`text-[20px] leading-tight font-semibold tabular-nums ${
              kpis.failedAmount > 0 ? 'text-[#EF4444]' : 'text-white'
            }`}
          >
            {formatInr(kpis.failedAmount)}
          </p>
          <p className="text-xs text-[#737373]">
            {kpis.failedCount} declined or expired
          </p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            Refunds &amp; Reversals
          </p>
          <p
            className={`text-[20px] leading-tight font-semibold tabular-nums ${
              kpis.totalRefundsAndDebits > 0 ? 'text-[#EF4444]' : 'text-white'
            }`}
          >
            {formatInr(kpis.totalRefundsAndDebits)}
          </p>
          <p className="text-xs text-[#737373]">
            {kpis.refundCount} refund/debit entries
          </p>
        </div>
      </div>

      {/* Live Payment Receiving QR Card (updates in real time when Owner edits it) */}
      <div className="rounded-xl border border-[#303030] bg-[#141414] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
        <PaymentReceivingQrDisplay
          upiConfig={upiConfig}
          size="sm"
          showCaption={false}
          onEditClick={staffRole === 'owner' && onOpenUpiSettings ? onOpenUpiSettings : undefined}
          editLabel="Update QR"
          className="shrink-0"
        />

        <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-white">
              Payment Receiving QR (Live)
            </h2>
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                effectiveQrMode === 'blank'
                  ? 'border-[#3F3F46] bg-[#1A1A1E] text-[#D4D4D8]'
                  : 'border-[#065F46] bg-[#062E22] text-[#34D399]'
              }`}
            >
              {effectiveQrMode === 'uploaded'
                ? 'Uploaded QR'
                : effectiveQrMode === 'dynamic'
                ? 'Dynamic UPI QR'
                : 'Blank Space'}
            </span>
            {isUpiLiveFromFirestore && (
              <span className="rounded-md border border-[#1E3A5F] bg-[#0B1929] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#60A5FA]">
                Synced Live
              </span>
            )}
          </div>

          <p className="text-xs text-[#A3A3A3] leading-relaxed">
            {effectiveQrMode === 'blank'
              ? 'Reserved blank slot for the gym payment receiving QR. Once the Owner uploads a QR image or configures a UPI ID, it updates immediately here, on Checkout, and on the Pending Payment screen.'
              : `Active payee: ${upiConfig.beneficiaryName || businessProfile?.gymName || 'GYM REVOLUTION'}${
                  upiConfig.upiId ? ` · UPI ID: ${upiConfig.upiId}` : ''
                }. Online checkout is currently ${isUpiCheckoutEnabled(upiConfig) ? 'enabled' : 'disabled'}.`}
          </p>

          {upiConfig.paymentQrLabel?.trim() && (
            <p className="text-[11px] font-medium text-[#D4D4D8]">
              Caption: {upiConfig.paymentQrLabel.trim()}
            </p>
          )}
        </div>

        {staffRole === 'owner' && onOpenUpiSettings && (
          <button
            type="button"
            onClick={onOpenUpiSettings}
            className="shrink-0 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>{effectiveQrMode === 'blank' ? 'Add Payment QR' : 'Update Payment QR'}</span>
          </button>
        )}
      </div>

      {/* Main Navigation Tabs */}
      {!hideInternalTabBar && (
        <div
          role="tablist"
          aria-label="Payment ledger sections"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#262626] bg-[#121212] p-1"
        >
          {[
            { id: 'transactions', label: 'Transaction Ledger', count: orders.length, icon: CreditCard },
            { id: 'reports', label: 'Daily & Monthly Reports', count: collectionReports.dailyRows.length, icon: Calendar },
            { id: 'audit', label: 'Financial Audit Log', count: paymentAuditLogs.length, icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id as PaymentTab)}
                className={`relative inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                  active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="payments-internal-tab-pill"
                    className="absolute inset-0 bg-[#DC2626]"
                    style={{ borderRadius: 8 }}
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                    }
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="relative z-10">{tab.label}</span>
                <span
                  className={`relative z-10 rounded px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-black/25 text-white' : 'bg-[#1D1D1D] text-[#A3A3A3]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <AnimatePresence initial={false}>
        {sectionHint && activeTab === 'transactions' && (
          <motion.div
            key={sectionHint}
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0, overflow: 'hidden' }}
            animate={{ opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0, overflow: 'hidden' }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="rounded-xl border border-[#262626] bg-[#121212] px-4 py-3 text-xs text-[#A3A3A3] flex flex-wrap items-center justify-between gap-2">
              <span>{sectionHint}</span>
              {canRecordOrVerify && sectionHint.toLowerCase().includes('offline') && (
                <button
                  type="button"
                  onClick={handleOpenOfflineModal}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Record Offline Payment</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Tab Content Transition */}
      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={activeTab}
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
      {/* TAB 1: TRANSACTIONS LEDGER */}
      {activeTab === 'transactions' && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          {/* Search & Filter Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
            <div className="relative md:col-span-2 lg:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member name, ID, transaction ID, or reference #..."
                className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] pl-8 pr-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2 flex items-center gap-2">
              <Filter className="h-3.5 w-3.5 text-[#737373] shrink-0 hidden lg:block" strokeWidth={1.75} />
              <CustomSelect
                value={methodFilter}
                onChange={setMethodFilter}
                ariaLabel="Filter by payment method"
                options={[
                  { value: 'all', label: 'All Methods' },
                  { value: 'upi', label: 'UPI' },
                  { value: 'cash', label: 'Cash' },
                  { value: 'card', label: 'Card (POS)' },
                  { value: 'bank_transfer', label: 'Bank Transfer' },
                  { value: 'front_desk', label: 'Front Desk' },
                ]}
              />
            </div>

            <div className="lg:col-span-3">
              <CustomSelect
                value={planFilter}
                onChange={setPlanFilter}
                ariaLabel="Filter by membership plan"
                options={[
                  { value: 'all', label: 'All Membership Plans' },
                  ...distinctPlans.map((p) => ({
                    value: p.planId,
                    label: p.planName,
                  })),
                ]}
              />
            </div>

            <div className="lg:col-span-2">
              <CustomSelect
                value={datePreset}
                onChange={(val) => setDatePreset(val as DatePreset)}
                ariaLabel="Filter by date range"
                align="right"
                options={[
                  { value: 'all', label: 'All Dates' },
                  { value: 'today', label: 'Today' },
                  { value: 'week', label: 'Last 7 Days' },
                  { value: 'month', label: 'This Month' },
                  { value: 'custom', label: 'Custom Range' },
                ]}
              />
            </div>
          </div>

          <AnimatePresence initial={false}>
            {datePreset === 'custom' && (
              <motion.div
                key="payments-custom-range"
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0, overflow: 'hidden' }}
                animate={
                  shouldReduceMotion
                    ? { opacity: 1 }
                    : { opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } }
                }
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0, overflow: 'hidden' }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[#262626] bg-[#121212] p-3 text-xs">
                  <span className="text-[#737373] font-semibold uppercase tracking-[0.08em] text-[11px]">
                    Custom Range
                  </span>
                  <div className="w-40">
                    <CustomDatePicker
                      value={customFrom}
                      onChange={setCustomFrom}
                      placeholder="From date"
                      ariaLabel="Transaction filter start date"
                      allowClear
                    />
                  </div>
                  <span className="text-[#737373]">to</span>
                  <div className="w-40">
                    <CustomDatePicker
                      value={customTo}
                      onChange={setCustomTo}
                      placeholder="To date"
                      ariaLabel="Transaction filter end date"
                      allowClear
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Status Quick Filter Pills */}
          <div className="flex flex-wrap gap-2 border-t border-[#262626] pt-3">
            {[
              { id: 'all', label: `All (${orders.length})` },
              {
                id: 'open',
                label: `Open / Pending UPI (${orders.filter((o) => isOpenOrderStatus(o.status)).length})`,
              },
              {
                id: 'pending_verification',
                label: `Pending Verification (${orders.filter((o) => o.status === 'pending_verification').length})`,
              },
              {
                id: 'verified',
                label: `Verified (${orders.filter((o) => o.status === 'verified').length})`,
              },
              {
                id: 'rejected',
                label: `Rejected (${orders.filter((o) => o.status === 'rejected').length})`,
              },
              {
                id: 'expired',
                label: `Expired (${orders.filter((o) => o.status === 'expired').length})`,
              },
              {
                id: 'failed',
                label: `Failed (${orders.filter((o) => o.status === 'failed').length})`,
              },
              {
                id: 'refunded',
                label: `Refunded (${orders.filter((o) => o.status === 'refunded').length})`,
              },
              {
                id: 'cancelled',
                label: `Cancelled (${orders.filter((o) => o.status === 'cancelled').length})`,
              },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id as typeof statusFilter)}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                  statusFilter === pill.id
                    ? 'bg-[#DC2626] text-white'
                    : 'border border-[#262626] bg-[#121212] text-[#A3A3A3] hover:border-[#3A3A3A] hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Transaction Table */}
          {filteredOrders.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-xs text-[#737373]">No matching transactions found for the current filters.</p>
              {(search || statusFilter !== 'all' || methodFilter !== 'all' || planFilter !== 'all' || datePreset !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                    setMethodFilter('all');
                    setPlanFilter('all');
                    setDatePreset('all');
                  }}
                  className="text-xs font-semibold text-[#EF4444] hover:underline cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                    <th className="py-3 px-4">Transaction ID</th>
                    <th className="py-3 px-4">Member</th>
                    <th className="py-3 px-4">Related Membership</th>
                    <th className="py-3 px-4">Method &amp; Ref</th>
                    <th className="py-3 px-4">Payment Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Receipt</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303030]/70">
                  {filteredOrders.map((order) => {
                    const childAdjs = orderAdjustmentsMap.get(order.orderId) || [];
                    const refundedSum =
                      Number(order.refundedAmountInr || 0) ||
                      childAdjs.filter((a) => a.amountInr < 0).reduce((s, a) => s + Math.abs(a.amountInr), 0);
                    const receiptAvailable = order.status === 'verified' || order.status === 'refunded';
                    const receiptNo =
                      order.receiptNumber || `REC-${order.orderId.slice(-8).toUpperCase()}`;

                    return (
                      <tr key={order.orderId} className="hover:bg-[#181818]">
                        <td className="py-3 px-4 align-top">
                          <p className="font-mono text-[11px] font-semibold text-white">
                            {order.paymentId || order.transactionRef || order.orderId}
                          </p>
                          <p className="font-mono text-[10px] text-[#737373]">{order.orderId}</p>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <button
                            type="button"
                            onClick={() => setHistoryUid(order.uid)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="font-semibold text-white group-hover:text-[#EF4444] transition-colors">
                              {order.memberName}
                            </p>
                            <p className="font-mono text-[10px] text-[#737373]">{order.uid}</p>
                          </button>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <p className="text-[#E5E5E5]">{order.planName}</p>
                          <p className="text-[10px] text-[#A3A3A3]">{order.durationLabel}</p>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <p className="font-semibold uppercase text-[11px] text-[#D4D4D4]">
                            {formatMethodLabel(order.paymentMethod)}
                          </p>
                          {order.transactionRef && (
                            <p className="font-mono text-[10px] text-[#A3A3A3] truncate max-w-[155px]">
                              Txn: {order.transactionRef}
                            </p>
                          )}
                          {order.referenceNumber && (
                            <p className="font-mono text-[10px] text-[#FCD34D] truncate max-w-[155px]">
                              UTR: {order.referenceNumber}
                            </p>
                          )}
                          {order.recordedByName && (
                            <p className="text-[10px] text-[#6E6E6E]">By: {order.recordedByName}</p>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top tabular-nums">
                          <p className="text-white">{getOrderDateKey(order)}</p>
                          {order.createdAtIso && (
                            <p className="text-[10px] text-[#737373]">
                              {new Date(order.createdAtIso).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                          <p className="font-bold text-white">{formatInr(order.amountInr)}</p>
                          {refundedSum > 0 && (
                            <p className="text-[10px] text-[#FCA5A5]">
                              -{formatInr(refundedSum)} refunded
                            </p>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              order.status === 'verified'
                                ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                : isOpenOrderStatus(order.status)
                                ? 'border-[#593D10] bg-[#211808] text-[#FCD34D]'
                                : order.status === 'rejected' ||
                                  order.status === 'failed' ||
                                  order.status === 'expired' ||
                                  order.status === 'refunded'
                                ? 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                                : 'border-[#303030] bg-[#1B1B1B] text-[#A3A3A3]'
                            }`}
                          >
                            {formatOrderStatusLabel(order.status)}
                          </span>
                          {(order.rejectedReason || order.failureReason) &&
                            (order.status === 'rejected' || order.status === 'failed' || order.status === 'expired') && (
                              <p
                                className="text-[10px] text-[#F87171] mt-1 max-w-[150px] truncate"
                                title={order.rejectedReason || order.failureReason}
                              >
                                {order.rejectedReason || order.failureReason}
                              </p>
                            )}
                        </td>

                        <td className="py-3 px-4 align-top">
                          {receiptAvailable ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#6EE7B7]">
                              <FileText className="h-3 w-3" />
                              <span>{receiptNo}</span>
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#737373]">Not issued</span>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {isOpenOrderStatus(order.status) && canRecordOrVerify && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyOrderId === order.orderId}
                                  onClick={() => void handleDecision(order, 'verified')}
                                  className="inline-flex h-7 items-center gap-1 rounded bg-[#DC2626] px-2 text-[10px] font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                                  title="Verify & Activate"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>Verify</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyOrderId === order.orderId}
                                  onClick={() => void handleDecision(order, 'rejected')}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#5C1A20] bg-[#1C0A0C] px-2 text-[10px] font-semibold uppercase text-[#FCA5A5] hover:border-[#EF4444] cursor-pointer"
                                  title="Reject Payment"
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                  <span>Reject</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyOrderId === order.orderId}
                                  onClick={() => void handleDecision(order, 'cancelled')}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2 text-[10px] font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                                  title="Cancel Pending Order"
                                >
                                  <XCircle className="h-3 w-3" />
                                </button>
                              </>
                            )}

                            {order.status === 'verified' && canRefundOrAdjust && (
                              <button
                                type="button"
                                onClick={() => openRefundModal(order)}
                                className="inline-flex h-7 items-center gap-1 rounded border border-[#3B181B] bg-[#1A0D0E] px-2 text-[10px] font-semibold uppercase text-[#FCA5A5] hover:border-[#EF4444] cursor-pointer"
                                title="Refund or Adjustment"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Adjust</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setHistoryUid(order.uid)}
                              className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2 text-[10px] font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                              title="Member Payment History"
                            >
                              <User className="h-3 w-3" />
                            </button>

                            {order.status === 'verified' && (
                              <button
                                type="button"
                                onClick={() => handleShareOrderReceiptWhatsApp(order)}
                                className="inline-flex h-7 items-center gap-1 rounded border border-[#164E35] bg-[#0B2218] px-2 text-[10px] font-semibold uppercase text-[#6EE7B7] hover:bg-[#113825] cursor-pointer"
                                title="Share verified receipt on WhatsApp"
                              >
                                <MessageSquare className="h-3 w-3 text-[#25D366]" />
                                <span className="hidden xl:inline">WhatsApp</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setDetailOrder(order)}
                              className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 text-[10px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                            >
                              <Receipt className="h-3 w-3 text-[#EF4444]" />
                              <span>{receiptAvailable ? 'Receipt' : 'Details'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DAILY & MONTHLY COLLECTION REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-[15px] font-semibold tracking-tight text-white">
                  Collection Report Period
                </h2>
                <p className="text-xs text-[#A3A3A3]">
                  Includes verified online &amp; offline collections net of refunds and audit adjustments. Pending &amp; failed orders are excluded.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="w-40">
                  <CustomDatePicker
                    value={reportFrom}
                    onChange={setReportFrom}
                    placeholder="Start date"
                    ariaLabel="Report period start date"
                    allowClear
                  />
                </div>
                <span className="text-[#737373]">to</span>
                <div className="w-40">
                  <CustomDatePicker
                    value={reportTo}
                    onChange={setReportTo}
                    placeholder="End date"
                    ariaLabel="Report period end date"
                    allowClear
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReportFrom('');
                    setReportTo('');
                  }}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                >
                  All Time
                </button>
              </div>
            </div>
          </div>

          {/* Monthly Summary */}
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Monthly Collection Summary
              </h3>
              <button
                type="button"
                onClick={() =>
                  triggerCsvDownload(
                    `gym-revolution-monthly-collections.csv`,
                    ['Month', 'Tx Count', 'Cash', 'UPI', 'Card', 'Bank', 'Gross', 'Refunds', 'Net'],
                    collectionReports.monthlyRows.map((r) => [
                      r.key,
                      r.txCount,
                      r.cash,
                      r.upi,
                      r.card,
                      r.bank,
                      r.gross,
                      r.refunds,
                      r.net,
                    ])
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Export Monthly CSV</span>
              </button>
            </div>

            {collectionReports.monthlyRows.length === 0 ? (
              <p className="text-xs text-[#737373] py-4">No verified collections inside the selected dates.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                      <th className="py-3 px-4">Month</th>
                      <th className="py-3 px-4 text-right">Txns</th>
                      <th className="py-3 px-4 text-right">Cash / Desk</th>
                      <th className="py-3 px-4 text-right">UPI</th>
                      <th className="py-3 px-4 text-right">Card</th>
                      <th className="py-3 px-4 text-right">Bank</th>
                      <th className="py-3 px-4 text-right">Refunds</th>
                      <th className="py-3 px-4 text-right">Net Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626]/70 tabular-nums">
                    {collectionReports.monthlyRows.map((r) => (
                      <tr key={r.key} className="hover:bg-[#181818]">
                        <td className="py-3 px-4 font-semibold text-white">{r.key}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{r.txCount}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{formatInr(r.cash)}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{formatInr(r.upi)}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{formatInr(r.card)}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{formatInr(r.bank)}</td>
                        <td className="py-3 px-4 text-right text-[#EF4444]">
                          {r.refunds > 0 ? `-${formatInr(r.refunds)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-[#10B981]">
                          {formatInr(r.net)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Daily Summary */}
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Daily Collection Summary
              </h3>
              <button
                type="button"
                onClick={() =>
                  triggerCsvDownload(
                    `gym-revolution-daily-collections.csv`,
                    ['Date', 'Tx Count', 'Cash', 'UPI', 'Card', 'Bank', 'Gross', 'Refunds', 'Net'],
                    collectionReports.dailyRows.map((r) => [
                      r.key,
                      r.txCount,
                      r.cash,
                      r.upi,
                      r.card,
                      r.bank,
                      r.gross,
                      r.refunds,
                      r.net,
                    ])
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Export Daily CSV</span>
              </button>
            </div>

            {collectionReports.dailyRows.length === 0 ? (
              <p className="text-xs text-[#737373] py-4">No daily verified collections inside the selected dates.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Txns</th>
                      <th className="py-3 px-4 text-right">Cash / Desk</th>
                      <th className="py-3 px-4 text-right">UPI</th>
                      <th className="py-3 px-4 text-right">Card</th>
                      <th className="py-3 px-4 text-right">Bank</th>
                      <th className="py-3 px-4 text-right">Refunds</th>
                      <th className="py-3 px-4 text-right">Net Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626]/70 tabular-nums">
                    {collectionReports.dailyRows.map((r) => (
                      <tr key={r.key} className="hover:bg-[#181818]">
                        <td className="py-3 px-4 font-semibold text-white">{r.key}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{r.txCount}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{formatInr(r.cash)}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{formatInr(r.upi)}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{formatInr(r.card)}</td>
                        <td className="py-3 px-4 text-right text-[#D4D4D4]">{formatInr(r.bank)}</td>
                        <td className="py-3 px-4 text-right text-[#EF4444]">
                          {r.refunds > 0 ? `-${formatInr(r.refunds)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-[#10B981]">
                          {formatInr(r.net)}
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

      {/* TAB 3: IMMUTABLE FINANCIAL AUDIT LOG */}
      {activeTab === 'audit' && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              Immutable Payment Audit Trail
            </h2>
            <p className="text-xs text-[#A3A3A3]">
              Append-only log of offline recordings, pending verifications, cancellations, Direct UPI confirmations, and refunds.
            </p>
          </div>

          {paymentAuditLogs.length === 0 ? (
            <p className="text-xs text-[#737373] py-6 text-center">No audit events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Member &amp; Order</th>
                    <th className="py-3 px-4">Method &amp; Ref</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Performed By</th>
                    <th className="py-3 px-4">Reason / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303030]/70">
                  {paymentAuditLogs.map((log) => (
                    <tr key={log.auditId} className="hover:bg-[#181818]">
                      <td className="py-3 px-4 text-[11px] text-[#A3A3A3] tabular-nums">
                        {log.createdAtIso ? new Date(log.createdAtIso).toLocaleString() : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            log.action.includes('refund') ||
                            log.action.includes('failed') ||
                            log.action.includes('rejected')
                              ? 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                              : log.action.includes('cancelled') || log.action.includes('expired')
                              ? 'border-[#303030] bg-[#1B1B1B] text-[#A3A3A3]'
                              : 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                          }`}
                        >
                          {log.action.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-white">{log.memberName}</p>
                        <p className="font-mono text-[10px] text-[#737373]">{log.orderId}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[11px] uppercase text-[#D4D4D4]">
                          {log.paymentMethod ? formatMethodLabel(log.paymentMethod) : '—'}
                        </p>
                        {log.referenceNumber && (
                          <p className="font-mono text-[10px] text-[#A3A3A3]">{log.referenceNumber}</p>
                        )}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                          log.amountInr < 0 ? 'text-[#F87171]' : 'text-white'
                        }`}
                      >
                        {log.amountInr < 0
                          ? `-${formatInr(Math.abs(log.amountInr))}`
                          : formatInr(log.amountInr)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-white">{log.performedByName}</p>
                        <p className="text-[10px] uppercase text-[#737373]">{log.performedByRole}</p>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-[#A3A3A3]">
                        {log.reason || '—'}
                        {log.notes ? <div className="text-[10px] text-[#737373]">{log.notes}</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      </motion.div>
      </AnimatePresence>

      {/* MODAL 1: RECORD OFFLINE PAYMENT */}
      <AnimatePresence>
        {showOfflineModal && (
          <motion.div
            key="offline-payment-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setShowOfflineModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="record-offline-payment-title"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3
                    id="record-offline-payment-title"
                    className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2"
                  >
                    <Banknote className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                    <span>Record Offline Payment</span>
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Records verified counter collection, generates receipt, and updates audit trail.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOfflineModal(false)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {offError && (
                <div className="rounded-lg border border-[#5C1A20] bg-[#1C0A0C] p-3 text-[#FCA5A5] flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span>{offError}</span>
                </div>
              )}

              <form onSubmit={handleSubmitOfflinePayment} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Member <span className="text-[#EF4444]">*</span>
                  </label>
                  <CustomSelect
                    value={offMemberUid}
                    onChange={setOffMemberUid}
                    placeholder="Select member..."
                    ariaLabel="Member"
                    options={[
                      { value: '', label: 'Select member...' },
                      ...members.map((m) => ({
                        value: m.uid,
                        label: `${m.displayName} (${m.phone || m.uid}) — ${m.membershipStatus}`,
                      })),
                    ]}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Membership Plan <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomSelect
                      value={offPlanId}
                      onChange={handleOfflinePlanChange}
                      ariaLabel="Membership plan"
                      options={[
                        ...managedPlans.map((p) => ({
                          value: p.planId,
                          label: `${p.tierName} (${formatInr(p.amountInr)})`,
                        })),
                        { value: 'custom_charge', label: 'Standalone / Custom Fee' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Amount Paid (INR) <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000000}
                      required
                      value={offAmount}
                      onChange={(e) => setOffAmount(e.target.value)}
                      placeholder="e.g. 2000"
                      className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white tabular-nums placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Payment Method <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomSelect
                      value={offMethod}
                      onChange={(val) => setOffMethod(val as PaymentMethodType)}
                      ariaLabel="Payment method"
                      options={[
                        { value: 'cash', label: 'Cash' },
                        { value: 'upi', label: 'UPI' },
                        { value: 'card', label: 'Card (POS Terminal)' },
                        { value: 'bank_transfer', label: 'Bank Transfer (IMPS/NEFT/RTGS)' },
                        { value: 'front_desk', label: 'Front Desk Counter' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                      Payment Date <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomDatePicker
                      value={offDateIso}
                      onChange={setOffDateIso}
                      placeholder="Select date"
                      ariaLabel="Payment date"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Reference / Transaction Number{' '}
                    {offMethod === 'upi' || offMethod === 'card' || offMethod === 'bank_transfer' ? (
                      <span className="text-[#EF4444]">*</span>
                    ) : (
                      <span className="normal-case tracking-normal text-[#737373] font-normal">(optional voucher #)</span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={offRef}
                    onChange={(e) => setOffRef(e.target.value)}
                    maxLength={120}
                    placeholder={
                      offMethod === 'upi'
                        ? 'e.g. UPI-41209381294'
                        : offMethod === 'card'
                        ? 'e.g. POS-AUTH-88421'
                        : offMethod === 'bank_transfer'
                        ? 'e.g. UTR-HDFC0019283'
                        : 'Optional cash receipt / voucher #'
                    }
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white font-mono placeholder:text-[#6B6B6B] placeholder:font-sans focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                {offPlanId !== 'custom_charge' && (
                  <div className="rounded-lg border border-[#262626] bg-[#121212] p-3">
                    <CustomCheckbox
                      checked={offActivateMembership}
                      onChange={setOffActivateMembership}
                      label={
                        <span className="text-xs text-[#D4D4D4]">
                          Activate or extend member&apos;s membership immediately upon recording
                        </span>
                      }
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Notes <span className="normal-case tracking-normal text-[#737373] font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={offNotes}
                    onChange={(e) => setOffNotes(e.target.value)}
                    maxLength={240}
                    placeholder="Optional desk remarks..."
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 flex items-center justify-between text-xs text-[#A3A3A3]">
                  <span>Recorded By Staff</span>
                  <span className="font-semibold text-white">
                    {currentStaffName} ({staffRole})
                  </span>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => setShowOfflineModal(false)}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={offBusy}
                    className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                  >
                    {offBusy ? 'Recording...' : 'Confirm & Issue Receipt'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 2: TRANSACTION DETAIL & PRINTABLE RECEIPT */}
      <AnimatePresence>
        {detailOrder && (
          <motion.div
            key="detail-order-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setDetailOrder(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <p className="text-[15px] font-semibold tracking-tight text-white">
                    {businessProfile?.gymName || 'Gym Revolution'} &middot; Transaction &amp; Receipt
                  </p>
                  <p className="text-xs text-[#A3A3A3]">
                    {businessProfile?.address || 'SP Ring Road, New Shahibaug'} &middot;{' '}
                    {detailOrder.receiptNumber || `REC-${detailOrder.orderId.slice(-8).toUpperCase()}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailOrder(null)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

            <div className="space-y-2.5 rounded-lg border border-[#303030] bg-[#101010] p-4">
              <div className="flex justify-between gap-4">
                <span className="text-[#A3A3A3]">Order ID</span>
                <span className="font-mono text-white">{detailOrder.orderId}</span>
              </div>
              {detailOrder.paymentId && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#A3A3A3]">Payment ID</span>
                  <span className="font-mono text-white">{detailOrder.paymentId}</span>
                </div>
              )}
              {detailOrder.transactionRef && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#A3A3A3]">Transaction Ref</span>
                  <span className="font-mono text-white">{detailOrder.transactionRef}</span>
                </div>
              )}
              {detailOrder.upiId && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#A3A3A3]">Business UPI ID</span>
                  <span className="font-mono text-white">{detailOrder.upiId}</span>
                </div>
              )}
              {detailOrder.referenceNumber && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#A3A3A3]">UTR / Reference #</span>
                  <span className="font-mono text-white">{detailOrder.referenceNumber}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[#A3A3A3]">Member</span>
                <span className="font-semibold text-white">
                  {detailOrder.memberName} ({detailOrder.uid})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#A3A3A3]">Membership Plan</span>
                <span className="text-white">
                  {detailOrder.planName} &middot; {detailOrder.durationLabel}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#A3A3A3]">Payment Date</span>
                <span className="text-white">{getOrderDateKey(detailOrder)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#A3A3A3]">Payment Method</span>
                <span className="uppercase text-white">
                  {formatMethodLabel(detailOrder.paymentMethod)}
                </span>
              </div>
              {detailOrder.recordedByName && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#A3A3A3]">Recorded By</span>
                  <span className="text-white">
                    {detailOrder.recordedByName} ({detailOrder.recordedByRole || 'staff'})
                  </span>
                </div>
              )}
              {detailOrder.verifiedByName && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#A3A3A3]">Verified By</span>
                  <span className="text-[#6EE7B7]">
                    {detailOrder.verifiedByName} ({detailOrder.verifiedByRole || 'staff'})
                    {detailOrder.verifiedAtIso
                      ? ` · ${new Date(detailOrder.verifiedAtIso).toLocaleString()}`
                      : ''}
                  </span>
                </div>
              )}
              {detailOrder.rejectedByName && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#A3A3A3]">Rejected By</span>
                  <span className="text-[#FCA5A5]">
                    {detailOrder.rejectedByName}
                    {detailOrder.rejectedAtIso
                      ? ` · ${new Date(detailOrder.rejectedAtIso).toLocaleString()}`
                      : ''}
                  </span>
                </div>
              )}
              {detailOrder.expiresAtIso && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#A3A3A3]">Session Expiry</span>
                  <span className="font-mono text-[#D4D4D8]">
                    {new Date(detailOrder.expiresAtIso).toLocaleString()}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[#A3A3A3]">Status</span>
                <span className="uppercase font-bold text-[#EF4444]">
                  {formatOrderStatusLabel(detailOrder.status)}
                </span>
              </div>
              {(detailOrder.rejectedReason || detailOrder.failureReason) && (
                <div className="rounded border border-[#5C1A20] bg-[#1C0A0C] p-2.5 text-[#FCA5A5]">
                  <strong>Reason / Note:</strong> {detailOrder.rejectedReason || detailOrder.failureReason}
                </div>
              )}
              <div className="flex justify-between items-center border-t border-[#262626] pt-2.5 mt-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Order Amount (INR)</span>
                <span className="text-[20px] leading-tight font-semibold text-white tabular-nums">
                  {formatInr(detailOrder.amountInr)}
                </span>
              </div>
            </div>

            {/* Linked Refunds / Adjustments */}
            {(orderAdjustmentsMap.get(detailOrder.orderId) || []).length > 0 && (
              <div className="rounded-lg border border-[#3B181B] bg-[#160A0B] p-3.5 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#FCA5A5]">
                  Linked Refunds &amp; Adjustments
                </p>
                {(orderAdjustmentsMap.get(detailOrder.orderId) || []).map((adj) => (
                  <div key={adj.paymentId} className="flex items-start justify-between gap-2 text-[11px] border-t border-[#2C1214] pt-2">
                    <div>
                      <p className="font-semibold text-white uppercase">
                        {(adj.adjustmentType || adj.status).replace(/_/g, ' ')}
                      </p>
                      <p className="text-[#FCA5A5]">{adj.reason}</p>
                      <p className="text-[10px] text-[#A3A3A3]">
                        By {adj.recordedByName || 'Management'} &middot; {getTxDateKey(adj)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-white">
                      {adj.amountInr < 0
                        ? `-${formatInr(Math.abs(adj.amountInr))}`
                        : `+${formatInr(adj.amountInr)}`}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const targetUid = detailOrder.uid;
                  setDetailOrder(null);
                  setHistoryUid(targetUid);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 font-semibold text-[#D4D4D4] hover:text-white cursor-pointer"
              >
                <User className="h-3.5 w-3.5" />
                <span>Member History</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {detailOrder.status === 'verified' && canRefundOrAdjust && (
                  <button
                    type="button"
                    onClick={() => openRefundModal(detailOrder)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#5C1A20] bg-[#1C0A0C] px-3 font-semibold uppercase text-[#FCA5A5] hover:border-[#EF4444] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Refund / Adjust</span>
                  </button>
                )}
                {(detailOrder.status === 'verified' || detailOrder.status === 'refunded') && (
                  <>
                    {detailOrder.status === 'verified' && (
                      <button
                        type="button"
                        onClick={() => handleShareOrderReceiptWhatsApp(detailOrder)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#164E35] bg-[#0B2218] px-3.5 font-semibold uppercase text-[#6EE7B7] hover:bg-[#113825] cursor-pointer"
                        title="Share official payment confirmation on WhatsApp"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-[#25D366]" />
                        <span>Share Receipt on WhatsApp</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        downloadOrderReceipt(detailOrder, {
                          referenceNumber: detailOrder.referenceNumber,
                          recordedByName: detailOrder.recordedByName,
                          businessProfile,
                        })
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Print</span>
                    </button>
                  </>
                )}
                {isOpenOrderStatus(detailOrder.status) && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-[#3B290B] bg-[#1A1205] px-3 py-1.5 text-[11px] text-[#FCD34D]">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
                    <span>WhatsApp receipt unlocks after payment verification</span>
                  </div>
                )}
              </div>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 3: MEMBER PAYMENT HISTORY */}
      <AnimatePresence>
        {memberHistoryData && (
          <motion.div
            key="member-history-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setHistoryUid(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white">
                    {memberHistoryData.name} &mdash; Payment History
                  </h3>
                  <p className="text-xs text-[#A3A3A3] font-mono">
                    ID: {memberHistoryData.uid} &middot; {memberHistoryData.phone} &middot; Status:{' '}
                    <span className="uppercase text-white">{memberHistoryData.status}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryUid(null)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-[#262626] bg-[#262626]">
                <div className="bg-[#121212] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Total Net Paid</p>
                  <p className={`text-[20px] leading-tight font-semibold tabular-nums ${memberHistoryData.netPaid > 0 ? 'text-[#10B981]' : 'text-white'}`}>
                    {formatInr(memberHistoryData.netPaid)}
                  </p>
                </div>
                <div className="bg-[#121212] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Pending Dues</p>
                  <p className={`text-[20px] leading-tight font-semibold tabular-nums ${memberHistoryData.pendingAmt > 0 ? 'text-[#F59E0B]' : 'text-white'}`}>
                    {formatInr(memberHistoryData.pendingAmt)}
                  </p>
                </div>
                <div className="bg-[#121212] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">Refunded</p>
                  <p className={`text-[20px] leading-tight font-semibold tabular-nums ${memberHistoryData.refundedAmt > 0 ? 'text-[#EF4444]' : 'text-white'}`}>
                    {formatInr(memberHistoryData.refundedAmt)}
                  </p>
                </div>
              </div>

              {memberHistoryData.orders.length === 0 ? (
                <p className="text-xs text-[#737373] py-4 text-center">No billing records for this member.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {memberHistoryData.orders.map((ord) => (
                    <div
                      key={ord.orderId}
                      className="rounded-lg border border-[#262626] bg-[#121212] p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {ord.planName}{' '}
                          <span className="font-mono text-[10px] text-[#737373]">({ord.orderId})</span>
                        </p>
                        <p className="text-[11px] text-[#A3A3A3]">
                          {getOrderDateKey(ord)} &middot; {formatMethodLabel(ord.paymentMethod)}
                          {ord.referenceNumber ? ` · Ref: ${ord.referenceNumber}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-semibold text-white">{formatInr(ord.amountInr)}</span>
                        <span className="rounded border border-[#2B2B2B] px-2 py-0.5 text-[11px] uppercase text-[#D4D4D4]">
                          {ord.status.replace('_', ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setHistoryUid(null);
                            setDetailOrder(ord);
                          }}
                          className="rounded border border-[#2E2E2E] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:border-[#DC2626] cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => {
                    const target = memberHistoryData.uid;
                    setHistoryUid(null);
                    onOpenMemberProfile(target);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Open Full Member Profile</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 4: REFUND / FINANCIAL ADJUSTMENT (OWNER / AUTHORIZED MANAGER) */}
      <AnimatePresence>
        {refundOrder && (
          <motion.div
            key="refund-order-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => setRefundOrder(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                    <RotateCcw className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                    <span>Refund / Payment Adjustment</span>
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Creates an immutable linked adjustment &amp; audit record without erasing original history.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRefundOrder(null)}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="rounded-lg border border-[#262626] bg-[#121212] p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#A3A3A3]">Order / Member</span>
                  <span className="font-semibold text-white">
                    {refundOrder.memberName} ({refundOrder.orderId})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A3A3A3]">Original Amount</span>
                  <span className="tabular-nums font-semibold text-white">{formatInr(refundOrder.amountInr)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A3A3A3]">Already Refunded</span>
                  <span className="tabular-nums text-[#FCA5A5]">
                    {formatInr(Number(refundOrder.refundedAmountInr || 0))}
                  </span>
                </div>
              </div>

              {adjError && (
                <div className="rounded-lg border border-[#5C1A20] bg-[#1C0A0C] p-3 text-[#FCA5A5]">
                  {adjError}
                </div>
              )}

              <form onSubmit={handleSubmitRefundOrAdjustment} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Adjustment Type <span className="text-[#EF4444]">*</span>
                  </label>
                  <CustomSelect
                    value={adjType}
                    onChange={(val) => {
                      const nextType = val as PaymentAdjustmentType;
                      setAdjType(nextType);
                      if (nextType === 'refund') {
                        const rem = Math.max(
                          0,
                          Number(refundOrder.amountInr || 0) - Number(refundOrder.refundedAmountInr || 0)
                        );
                        setAdjAmount(String(rem));
                      }
                    }}
                    ariaLabel="Adjustment type"
                    options={[
                      { value: 'refund', label: 'Full Refund' },
                      { value: 'partial_refund', label: 'Partial Refund' },
                      { value: 'correction_debit', label: 'Correction Debit (-)' },
                      { value: 'correction_credit', label: 'Correction Credit (+)' },
                    ]}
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
                    max={10000000}
                    readOnly={adjType === 'refund'}
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white tabular-nums read-only:opacity-75 focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Mandatory Audit Reason <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={240}
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value)}
                    placeholder="e.g. Member relocation refund approved by owner"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Internal Notes <span className="normal-case tracking-normal text-[#737373] font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={adjNotes}
                    onChange={(e) => setAdjNotes(e.target.value)}
                    placeholder="Reference voucher or bank reversal note..."
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => setRefundOrder(null)}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={adjBusy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                  >
                    {adjType === 'correction_credit' ? (
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    <span>{adjBusy ? 'Processing...' : 'Record Adjustment'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 5: VERIFY DIRECT UPI PAYMENT */}
      <AnimatePresence>
        {verifyModalOrder && (
          <motion.div
            key="verify-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => {
              setVerifyModalOrder(null);
              setVerifyUtrInput('');
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                    <span>Verify Direct UPI Payment</span>
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Confirm funds settled in the gym bank account before activating membership.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVerifyModalOrder(null);
                    setVerifyUtrInput('');
                  }}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="rounded-lg border border-[#262626] bg-[#121212] p-3.5 space-y-1.5">
                <div className="flex justify-between gap-3">
                  <span className="text-[#A3A3A3]">Member</span>
                  <span className="font-semibold text-white">{verifyModalOrder.memberName}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#A3A3A3]">Plan &amp; Amount</span>
                  <span className="tabular-nums font-semibold text-[#10B981]">
                    {verifyModalOrder.planName} &middot; {formatInr(verifyModalOrder.amountInr)}
                  </span>
                </div>
                {verifyModalOrder.transactionRef && (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#A3A3A3]">Transaction Ref</span>
                    <span className="font-mono text-white">{verifyModalOrder.transactionRef}</span>
                  </div>
                )}
                {verifyModalOrder.upiId && (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#A3A3A3]">Credited UPI ID</span>
                    <span className="font-mono text-white">{verifyModalOrder.upiId}</span>
                  </div>
                )}
                {verifyModalOrder.upiSubmittedAtIso && (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#A3A3A3]">Proof Submitted</span>
                    <span className="text-[#D4D4D4]">
                      {new Date(verifyModalOrder.upiSubmittedAtIso).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              <form onSubmit={handleConfirmVerifyModal} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    12-Digit UTR / Bank Reference #
                  </label>
                  <input
                    type="text"
                    value={verifyUtrInput}
                    onChange={(e) => setVerifyUtrInput(e.target.value)}
                    maxLength={60}
                    placeholder="e.g. 412983746102"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white font-mono placeholder:text-[#6B6B6B] placeholder:font-sans focus:border-[#DC2626] focus:outline-none"
                  />
                  <p className="text-xs text-[#737373] mt-1">
                    Verify this UTR against your bank/UPI app statement before approving.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyModalOrder(null);
                      setVerifyUtrInput('');
                    }}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyOrderId === verifyModalOrder.orderId}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#10B981] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-black hover:bg-[#34D399] cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>
                      {busyOrderId === verifyModalOrder.orderId
                        ? 'Verifying...'
                        : 'Confirm Bank Receipt & Activate'}
                    </span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 6: REJECT DIRECT UPI / FRONT-DESK PAYMENT */}
      <AnimatePresence>
        {rejectModalOrder && (
          <motion.div
            key="reject-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            onClick={() => {
              setRejectModalOrder(null);
              setRejectReasonInput('');
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between border-b border-[#262626] pb-3">
                <div className="space-y-0.5">
                  <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                    <span>Reject Payment Attempt</span>
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Mark this payment as rejected if funds did not arrive in the gym bank statement.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRejectModalOrder(null);
                    setRejectReasonInput('');
                  }}
                  aria-label="Close modal"
                  className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="rounded-lg border border-[#262626] bg-[#121212] p-3.5 space-y-1.5">
                <div className="flex justify-between gap-3">
                  <span className="text-[#A3A3A3]">Member</span>
                  <span className="font-semibold text-white">{rejectModalOrder.memberName}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#A3A3A3]">Plan &amp; Amount</span>
                  <span className="tabular-nums font-semibold text-[#FCA5A5]">
                    {rejectModalOrder.planName} &middot; {formatInr(rejectModalOrder.amountInr)}
                  </span>
                </div>
                {rejectModalOrder.referenceNumber && (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#A3A3A3]">Submitted UTR</span>
                    <span className="font-mono text-white">{rejectModalOrder.referenceNumber}</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleConfirmRejectModal} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                    Rejection Reason <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={240}
                    value={rejectReasonInput}
                    onChange={(e) => setRejectReasonInput(e.target.value)}
                    placeholder="e.g. UTR not found in ICICI statement / wrong amount"
                    className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => {
                      setRejectModalOrder(null);
                      setRejectReasonInput('');
                    }}
                    className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busyOrderId === rejectModalOrder.orderId}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>
                      {busyOrderId === rejectModalOrder.orderId ? 'Rejecting...' : 'Confirm Reject Payment'}
                    </span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* WhatsApp Verified Receipt Modal */}
      <WhatsAppMessageModal
        isOpen={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        recipientName={waRecipientName}
        recipientPhone={waRecipientPhone}
        defaultMessage={waDefaultMessage}
        title={waModalTitle}
        categoryBadge="Verified Receipt"
        isVerifiedPaymentReceipt={true}
      />
    </div>
  );
};
