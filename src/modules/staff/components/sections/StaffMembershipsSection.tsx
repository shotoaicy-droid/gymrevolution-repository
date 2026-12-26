/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  Award,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileEdit,
  Globe,
  History,
  Layers,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
  Phone,
  MessageSquare,
  IndianRupee,
  CheckSquare,
} from 'lucide-react';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { MEMBERSHIP_PLANS } from '../../../../data/membershipData';
import {
  calculateRenewalWindowClient,
  computeDaysRemainingClient,
  DEFAULT_GYM_TIMEZONE,
  evaluateEffectiveMembershipStatus,
  formatMembershipStatusLabel,
  getMembershipStatusBadgeClass,
  inferPlanDurationDaysClient,
  MembershipLifecycleStateResponse,
} from '../../../../lib/membershipLifecycleService';
import { formatOrderStatusLabel, isOpenOrderStatus } from '../../../../lib/paymentService';
import {
  classifyRenewalQueueEntry,
  computeMemberBalanceSummary,
  computeRenewalDashboardCounts,
  buildRenewalWhatsAppUrl,
  formatRenewalOutcomeLabel,
  getRenewalOutcomeBadgeClass,
  RenewalQueueEntry,
} from '../../../../lib/renewalFollowUpService';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { WhatsAppMessageModal } from '../../../../components/ui/WhatsAppMessageModal';
import {
  generateBalanceReminderWhatsAppMessage,
  generateExpiryReminderWhatsAppMessage,
  generateRenewalConfirmationWhatsAppMessage,
} from '../../../../lib/whatsappService';
import {
  ManagedMembershipPlan,
  MembershipLifecycleStatus,
  MembershipOrder,
  PaymentTransactionRecord,
  RenewalFollowUpOutcome,
  RenewalFollowUpRecord,
} from '../../../../types/platform';
import { formatInr, MemberDirectoryRow, StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffMembershipsSectionProps extends StaffPortalSharedProps {
  paymentTransactions?: PaymentTransactionRecord[];
  renewalFollowUps?: RenewalFollowUpRecord[];
  onSaveRenewalFollowUp?: (input: {
    uid: string;
    memberName: string;
    memberPhone?: string;
    planId?: string;
    planName?: string;
    expiryDateIso?: string;
    outcome: RenewalFollowUpOutcome;
    promisedDateIso?: string;
    nextFollowUpDateIso?: string;
    note?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onSavePlan: (plan: ManagedMembershipPlan) => Promise<void>;
  onDeletePlan?: (plan: ManagedMembershipPlan) => Promise<void>;
  lifecycleState?: MembershipLifecycleStateResponse | null;
  onRunExpirySweep?: () => Promise<void>;
  onSaveLifecycleConfig?: (input: {
    timezone: string;
    expiringSoonDays: number;
    reminderIntervalsDays: number[];
  }) => Promise<void>;
  onAdjustMembership?: (input: {
    uid: string;
    memberName?: string;
    action: 'suspend' | 'cancel' | 'reinstate' | 'extend' | 'manual_correct' | 'activate';
    reason?: string;
    startDateIso?: string;
    expiryDateIso?: string;
    extendDays?: number;
    planId?: string;
    planName?: string;
    durationLabel?: string;
    priceDisplay?: string;
    durationDays?: number;
  }) => Promise<void>;
  onRecordPayment?: (orderInput: {
    uid: string;
    memberName: string;
    memberContact?: string;
    planId: string;
    planName: string;
    durationLabel: string;
    priceDisplay: string;
    amountInr: number;
    paymentMethod: 'upi' | 'card' | 'front_desk';
    status: 'verified' | 'pending_verification';
    renewMembership?: boolean;
    startDateIso?: string;
    expiryDateIso?: string;
  }) => Promise<{ success: boolean; orderId?: string; error?: string }>;
  onVerifyOrder?: (
    order: MembershipOrder,
    decision: 'verified' | 'rejected' | 'cancelled',
    verifiedUtr?: string,
    rejectedReason?: string
  ) => Promise<void>;
  onOpenMemberProfile?: (memberUid: string) => void;
  viewMode?: 'full' | 'renewals_expiries' | 'catalog_rules';
}

type DurationPreset = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'custom';

const DURATION_PRESETS: Array<{
  id: DurationPreset;
  label: string;
  defaultDurationLabel: string;
  days: number;
}> = [
  { id: 'monthly', label: 'Monthly (30 Days)', defaultDurationLabel: '1 Month', days: 30 },
  { id: 'quarterly', label: 'Quarterly (90 Days)', defaultDurationLabel: 'Quarterly (3 Months)', days: 90 },
  { id: 'half_yearly', label: 'Half-Yearly (180 Days)', defaultDurationLabel: 'Half-Yearly (6 Months)', days: 180 },
  { id: 'yearly', label: 'Yearly (365 Days)', defaultDurationLabel: '12 Months (Yearly)', days: 365 },
  { id: 'custom', label: 'Custom Duration', defaultDurationLabel: '', days: 30 },
];

type MemberFilterTab =
  | 'all'
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'pending_verification'
  | 'suspended'
  | 'inactive';

function inferPresetFromPlan(durationLabel: string, durationDays?: number): DurationPreset {
  const days = durationDays || inferPlanDurationDaysClient('', durationLabel);
  const lower = durationLabel.toLowerCase();
  if (days === 30 || (lower.includes('1 month') && !lower.includes('12'))) return 'monthly';
  if (days === 90 || lower.includes('quarter') || lower.includes('3 month')) return 'quarterly';
  if (days === 180 || lower.includes('half') || lower.includes('6 month')) return 'half_yearly';
  if (days === 365 || lower.includes('12 month') || lower.includes('year') || lower.includes('365')) {
    return 'yearly';
  }
  return 'custom';
}

export const StaffMembershipsSection: React.FC<StaffMembershipsSectionProps> = ({
  staffRole,
  staffPermissions,
  members,
  orders,
  managedPlans,
  onSavePlan,
  onDeletePlan,
  onNavigateSection,
  lifecycleState,
  onRunExpirySweep,
  onSaveLifecycleConfig,
  onAdjustMembership,
  onRecordPayment,
  onVerifyOrder,
  onOpenMemberProfile,
  paymentTransactions = [],
  renewalFollowUps = [],
  onSaveRenewalFollowUp,
  viewMode = 'full',
}) => {
  const showOverviewAndMembers = viewMode !== 'catalog_rules';
  const showCatalog = viewMode !== 'renewals_expiries';
  const showLifecycleAutomation = viewMode !== 'renewals_expiries';
  // Permission gates
  const canManageLifecycle = staffPermissions.manageMemberships || staffRole === 'owner';
  const canCollectOrVerifyPayments =
    staffPermissions.verifyPayments || staffPermissions.manageMemberships || staffRole === 'owner';
  const isReceptionistOrStaff =
    staffRole === 'receptionist' || staffRole === 'manager' || staffRole === 'owner';
  const canLogFollowUp =
    isReceptionistOrStaff &&
    (staffPermissions.editMembers ||
      staffPermissions.manageMemberships ||
      staffRole === 'receptionist' ||
      staffRole === 'owner');

  // Plan modal state
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingExistingPlan, setEditingExistingPlan] = useState(false);
  const [planId, setPlanId] = useState('');
  const [tierName, setTierName] = useState('');
  const [durationPreset, setDurationPreset] = useState<DurationPreset>('monthly');
  const [durationLabel, setDurationLabel] = useState('1 Month');
  const [durationDays, setDurationDays] = useState<number>(30);
  const [amountInr, setAmountInr] = useState<string>('');
  const [priceDisplay, setPriceDisplay] = useState<string>('');
  const [category, setCategory] = useState<'individual' | 'group'>('individual');
  const [description, setDescription] = useState('');
  const [featuresList, setFeaturesList] = useState<string[]>(['Full gym floor & strength access']);
  const [newBenefitText, setNewBenefitText] = useState('');
  const [applicableConditions, setApplicableConditions] = useState('');
  const [ladiesRestrictedTiming, setLadiesRestrictedTiming] = useState(false);
  const [restrictedWindowLabel, setRestrictedWindowLabel] = useState(
    '12:00 PM – 3:00 PM Afternoon Batch'
  );
  const [activeFlag, setActiveFlag] = useState(true);
  const [publicVisibleFlag, setPublicVisibleFlag] = useState(true);
  const [sortOrderInput, setSortOrderInput] = useState('10');
  const [planToDelete, setPlanToDelete] = useState<ManagedMembershipPlan | null>(null);
  const [planDeleteBusy, setPlanDeleteBusy] = useState(false);
  const [planError, setPlanError] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const [planFilter, setPlanFilter] = useState<'all' | 'active' | 'archived'>('all');

  // Automated expiry rules state
  const [timezoneInput, setTimezoneInput] = useState(
    lifecycleState?.config?.timezone || DEFAULT_GYM_TIMEZONE
  );
  const [expiringSoonDaysInput, setExpiringSoonDaysInput] = useState(
    lifecycleState?.config?.expiringSoonDays ?? 7
  );
  const [reminderDaysInput, setReminderDaysInput] = useState(
    (lifecycleState?.config?.reminderIntervalsDays || [7, 3, 0]).join(', ')
  );
  const [sweepBusy, setSweepBusy] = useState(false);
  const [configBusy, setConfigBusy] = useState(false);

  // Queue Navigation and Filtering State
  type QueueMode = 'renewals' | 'balances' | 'directory';
  type RenewalFilterTab =
    | 'expiring_soon'
    | 'expired'
    | 'already_renewed'
    | 'followup_pending'
    | 'due_today'
    | 'all';

  const [queueMode, setQueueMode] = useState<QueueMode>(
    viewMode === 'renewals_expiries' ? 'renewals' : 'renewals'
  );
  const [renewalQueueFilter, setRenewalQueueFilter] = useState<RenewalFilterTab>('expiring_soon');

  // Follow-up modal state
  const [followUpModalEntry, setFollowUpModalEntry] = useState<RenewalQueueEntry | null>(null);
  const [followUpOutcome, setFollowUpOutcome] = useState<RenewalFollowUpOutcome>('called');
  const [followUpPromisedDate, setFollowUpPromisedDate] = useState('');
  const [followUpNextDate, setFollowUpNextDate] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [followUpError, setFollowUpError] = useState('');

  // Balance collection modal state
  const [balanceModalEntry, setBalanceModalEntry] = useState<RenewalQueueEntry | null>(null);
  const [balanceCollectAmount, setBalanceCollectAmount] = useState('');
  const [balancePaymentMethod, setBalancePaymentMethod] = useState<
    'front_desk' | 'upi' | 'card'
  >('front_desk');
  const [balanceCollectBusy, setBalanceCollectBusy] = useState(false);
  const [balanceCollectError, setBalanceCollectError] = useState('');
  const { businessProfile } = useGymPolicies();

  // WhatsApp Click-to-Chat Modal State
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waRecipientName, setWaRecipientName] = useState('');
  const [waRecipientPhone, setWaRecipientPhone] = useState('');
  const [waDefaultMessage, setWaDefaultMessage] = useState('');
  const [waModalTitle, setWaModalTitle] = useState('Send WhatsApp Reminder');
  const [waCategoryBadge, setWaCategoryBadge] = useState<string | undefined>(undefined);

  const handleOpenExpiryWhatsApp = (entry: RenewalQueueEntry) => {
    const defaultMsg = generateExpiryReminderWhatsAppMessage({
      memberName: entry.member.displayName,
      planName: entry.planName,
      expiryDateIso: entry.expiryDateIso || 'soon',
      daysRemaining: entry.daysRemaining,
      gymName: businessProfile?.gymName || 'GYM REVOLUTION',
    });
    setWaRecipientName(entry.member.displayName);
    setWaRecipientPhone(entry.member.phone);
    setWaDefaultMessage(defaultMsg);
    setWaModalTitle(`Expiry Reminder · ${entry.member.displayName}`);
    setWaCategoryBadge('Renewal Reminder');
    setWaModalOpen(true);
  };

  const handleOpenBalanceWhatsApp = (entry: RenewalQueueEntry) => {
    const defaultMsg = generateBalanceReminderWhatsAppMessage({
      memberName: entry.member.displayName,
      planName: entry.planName,
      remainingBalanceInr: entry.balanceSummary.remainingBalanceInr,
      dueDateIso: entry.balanceSummary.dueDateIso,
      gymName: businessProfile?.gymName || 'GYM REVOLUTION',
    });
    setWaRecipientName(entry.member.displayName);
    setWaRecipientPhone(entry.member.phone);
    setWaDefaultMessage(defaultMsg);
    setWaModalTitle(`Balance Due Reminder · ${entry.member.displayName}`);
    setWaCategoryBadge('Pending Balance');
    setWaModalOpen(true);
  };

  const handleOpenRenewalConfirmationWhatsApp = (
    member: MemberDirectoryRow,
    planName: string,
    expiryDateIso: string,
    receiptNo?: string
  ) => {
    const defaultMsg = generateRenewalConfirmationWhatsAppMessage({
      memberName: member.displayName,
      planName,
      expiryDateIso,
      receiptNo,
      gymName: businessProfile?.gymName || 'GYM REVOLUTION',
    });
    setWaRecipientName(member.displayName);
    setWaRecipientPhone(member.phone);
    setWaDefaultMessage(defaultMsg);
    setWaModalTitle(`Renewal Confirmation · ${member.displayName}`);
    setWaCategoryBadge('Renewal Confirmed');
    setWaModalOpen(true);
  };

  // Member subscriptions directory state
  const [memberSearch, setMemberSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<MemberFilterTab>('all');

  // Operations modals state: Assign / Renew, Status (Suspend/Reactivate), Manual Correction
  const [assignRenewModalOpen, setAssignRenewModalOpen] = useState(false);
  const [assignRenewMode, setAssignRenewMode] = useState<'assign' | 'renew'>('assign');
  const [opMemberUid, setOpMemberUid] = useState('');
  const [opPlanId, setOpPlanId] = useState('');
  const [opPaymentMode, setOpPaymentMode] = useState<'verified' | 'pending_verification'>('verified');
  const [opPaymentMethod, setOpPaymentMethod] = useState<'upi' | 'front_desk' | 'card'>('upi');
  const [opAmountOverride, setOpAmountOverride] = useState<string>('');
  const [opStartDate, setOpStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [opBusy, setOpBusy] = useState(false);
  const [opError, setOpError] = useState('');

  // Suspend / Reactivate modal
  const [statusModalMember, setStatusModalMember] = useState<MemberDirectoryRow | null>(null);
  const [statusModalAction, setStatusModalAction] = useState<'suspend' | 'cancel' | 'reinstate'>('suspend');
  const [statusModalReason, setStatusModalReason] = useState('');
  const [statusModalBusy, setStatusModalBusy] = useState(false);
  const [statusModalError, setStatusModalError] = useState('');

  // Manual Correction modal
  const [correctModalMember, setCorrectModalMember] = useState<MemberDirectoryRow | null>(null);
  const [correctPlanId, setCorrectPlanId] = useState('');
  const [correctStartDate, setCorrectStartDate] = useState('');
  const [correctExpiryDate, setCorrectExpiryDate] = useState('');
  const [correctReason, setCorrectReason] = useState('');
  const [correctBusy, setCorrectBusy] = useState(false);
  const [correctError, setCorrectError] = useState('');

  useEffect(() => {
    if (!lifecycleState?.config) return;
    setTimezoneInput(lifecycleState.config.timezone);
    setExpiringSoonDaysInput(lifecycleState.config.expiringSoonDays);
    setReminderDaysInput(lifecycleState.config.reminderIntervalsDays.join(', '));
  }, [lifecycleState?.config]);

  // Merge Firestore managed plans over default MEMBERSHIP_PLANS
  const defaultAsManaged: ManagedMembershipPlan[] = useMemo(
    () =>
      MEMBERSHIP_PLANS.map((p) => ({
        planId: p.id,
        tierName: p.tierName,
        durationLabel: p.durationLabel,
        durationDays: p.id === 'plan-monthly' ? 30 : 365,
        priceDisplay: p.priceDisplay,
        amountInr: p.amountInr,
        category: p.category,
        description: p.description,
        features: p.features,
        applicableConditions: p.availabilityNote || '',
        ladiesRestrictedTiming: p.id === 'plan-female-annual',
        restrictedWindowLabel:
          p.id === 'plan-female-annual' ? '12:00 PM – 3:00 PM Afternoon Batch' : undefined,
        active: true,
      })),
    []
  );

  const combinedPlans: ManagedMembershipPlan[] = useMemo(
    () => [
      ...managedPlans,
      ...defaultAsManaged.filter((def) => !managedPlans.some((m) => m.planId === def.planId)),
    ],
    [managedPlans, defaultAsManaged]
  );

  const activeCatalogPlans = useMemo(
    () => combinedPlans.filter((p) => p.active !== false),
    [combinedPlans]
  );

  const filteredPlans = useMemo(() => {
    const base =
      planFilter === 'active'
        ? combinedPlans.filter((p) => p.active !== false)
        : planFilter === 'archived'
        ? combinedPlans.filter((p) => p.active === false)
        : combinedPlans;
    return [...base].sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100));
  }, [combinedPlans, planFilter]);

  // Authoritative server membership state map
  const serverMembershipMap = useMemo(() => {
    const map = new Map<string, Record<string, any>>();
    (lifecycleState?.memberships || []).forEach((rec) => {
      if (rec && rec.uid) map.set(String(rec.uid), rec);
    });
    return map;
  }, [lifecycleState?.memberships]);

  // Enrich each member with authoritative backend status + payment summary
  const enrichedMembers = useMemo(() => {
    const tz = lifecycleState?.config?.timezone || DEFAULT_GYM_TIMEZONE;
    const expiringThreshold = lifecycleState?.config?.expiringSoonDays ?? 7;

    return members.map((m) => {
      const srv = serverMembershipMap.get(m.uid);
      const rawStatus = (srv?.status || m.membershipStatus) as MembershipLifecycleStatus;
      const startDateIso = (srv?.startDateIso || m.startDateIso || '') as string;
      const expiryDateIso = (srv?.expiryDateIso || m.expiryDateIso || '') as string;
      const expiryAtMs =
        typeof srv?.expiryAtMs === 'number' ? srv.expiryAtMs : m.expiryAtMs;

      const authoritativeStatus = evaluateEffectiveMembershipStatus({
        rawStatus,
        expiryDateIso: expiryDateIso || undefined,
        expiryAtMs,
        timezone: (srv?.timezone || m.timezone || tz) as string,
        expiringSoonDays: expiringThreshold,
      });

      const daysRemaining = expiryDateIso
        ? computeDaysRemainingClient(expiryDateIso, (srv?.timezone || m.timezone || tz) as string)
        : null;

      const memberOrders = [...orders.filter((o) => o.uid === m.uid)].sort(
        (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
      );
      const pendingOrder = memberOrders.find((o) => isOpenOrderStatus(o.status)) || null;
      const latestVerifiedOrder = memberOrders.find((o) => o.status === 'verified') || null;
      const latestOrder = memberOrders[0] || null;

      let paymentStatusLabel = 'Unpaid / No Order';
      let paymentTone: 'paid' | 'pending' | 'due' = 'due';
      let paymentDetail = 'No payment recorded';

      if (pendingOrder) {
        paymentStatusLabel = formatOrderStatusLabel(pendingOrder.status);
        paymentTone = 'pending';
        paymentDetail = `${formatInr(pendingOrder.amountInr)} · ${pendingOrder.paymentMethod
          .replace('_', ' ')
          .toUpperCase()}`;
      } else if (latestVerifiedOrder) {
        paymentStatusLabel = 'Paid & Verified';
        paymentTone = 'paid';
        paymentDetail = `${formatInr(latestVerifiedOrder.amountInr)} · ${latestVerifiedOrder.paymentMethod
          .replace('_', ' ')
          .toUpperCase()}`;
      } else if (latestOrder) {
        paymentStatusLabel = latestOrder.status.replace('_', ' ');
        paymentTone = 'due';
        paymentDetail = `${formatInr(latestOrder.amountInr)}`;
      } else if (authoritativeStatus === 'active' || authoritativeStatus === 'expiring_soon') {
        paymentStatusLabel = 'Verified Pass';
        paymentTone = 'paid';
        paymentDetail = m.priceDisplay ? `${m.priceDisplay}` : 'Active pass';
      } else if (authoritativeStatus === 'pending_verification') {
        paymentStatusLabel = 'Awaiting Payment';
        paymentTone = 'pending';
        paymentDetail = 'Pending checkout confirmation';
      }

      return {
        member: {
          ...m,
          membershipStatus: authoritativeStatus,
          startDateIso: startDateIso || m.startDateIso,
          expiryDateIso: expiryDateIso || m.expiryDateIso,
          expiryAtMs,
          planId: (srv?.planId || m.planId) as string,
          planName: (srv?.planName || m.planName) as string,
          durationLabel: (srv?.durationLabel || m.durationLabel) as string,
          priceDisplay: (srv?.priceDisplay || m.priceDisplay) as string,
        },
        authoritativeStatus,
        daysRemaining,
        pendingOrder,
        latestOrder,
        paymentStatusLabel,
        paymentTone,
        paymentDetail,
      };
    });
  }, [members, orders, serverMembershipMap, lifecycleState?.config]);

  // Section 1 KPI Counts from real database information
  const overviewStats = useMemo(() => {
    const activeCount = enrichedMembers.filter(
      (r) => r.authoritativeStatus === 'active' || r.authoritativeStatus === 'expiring_soon'
    ).length;
    const expiringCount = enrichedMembers.filter(
      (r) =>
        r.authoritativeStatus === 'expiring_soon' ||
        (r.authoritativeStatus === 'active' &&
          r.daysRemaining !== null &&
          r.daysRemaining >= 0 &&
          r.daysRemaining <= (lifecycleState?.config?.expiringSoonDays ?? 7))
    ).length;
    const expiredCount = enrichedMembers.filter(
      (r) => r.authoritativeStatus === 'expired'
    ).length;
    const pendingOrdersCount = orders.filter((o) => isOpenOrderStatus(o.status)).length;
    const pendingMembershipCount = enrichedMembers.filter(
      (r) => r.authoritativeStatus === 'pending_verification' || Boolean(r.pendingOrder)
    ).length;
    const suspendedCount = enrichedMembers.filter(
      (r) => r.authoritativeStatus === 'suspended' || r.authoritativeStatus === 'cancelled'
    ).length;
    const inactiveCount = enrichedMembers.filter(
      (r) => r.authoritativeStatus === 'inactive'
    ).length;

    // Count renewals: history renewal events + members with >=2 verified orders
    const verifiedOrdersByUid = new Map<string, number>();
    orders.forEach((o) => {
      if (o.status === 'verified') {
        verifiedOrdersByUid.set(o.uid, (verifiedOrdersByUid.get(o.uid) || 0) + 1);
      }
    });
    const repeatRenewalsFromOrders = Array.from(verifiedOrdersByUid.values()).reduce(
      (sum, cnt) => sum + Math.max(0, cnt - 1),
      0
    );
    const historyRenewalCount = (lifecycleState?.history || []).filter(
      (h) => h.event === 'renewed'
    ).length;
    const renewalsCount = Math.max(historyRenewalCount, repeatRenewalsFromOrders);

    return {
      activeCount,
      expiringCount,
      expiredCount,
      pendingMembershipCount,
      pendingOrdersCount,
      renewalsCount,
      suspendedCount,
      inactiveCount,
    };
  }, [enrichedMembers, orders, lifecycleState?.history, lifecycleState?.config?.expiringSoonDays]);

  // Filtered member memberships list
  const filteredMemberRows = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return enrichedMembers
      .filter((row) => {
        const m = row.member;
        const matchesSearch =
          !q ||
          m.displayName.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.uid.toLowerCase().includes(q) ||
          m.planName.toLowerCase().includes(q);
        if (!matchesSearch) return false;

        if (memberFilter === 'active') {
          return row.authoritativeStatus === 'active' || row.authoritativeStatus === 'expiring_soon';
        }
        if (memberFilter === 'expiring_soon') {
          return row.authoritativeStatus === 'expiring_soon';
        }
        if (memberFilter === 'expired') {
          return row.authoritativeStatus === 'expired';
        }
        if (memberFilter === 'pending_verification') {
          return row.authoritativeStatus === 'pending_verification' || Boolean(row.pendingOrder);
        }
        if (memberFilter === 'suspended') {
          return row.authoritativeStatus === 'suspended' || row.authoritativeStatus === 'cancelled';
        }
        if (memberFilter === 'inactive') {
          return row.authoritativeStatus === 'inactive';
        }
        return true;
      })
      .sort((a, b) => {
        const rank = (s: MembershipLifecycleStatus) => {
          if (s === 'expiring_soon') return 0;
          if (s === 'pending_verification') return 1;
          if (s === 'expired') return 2;
          if (s === 'active') return 3;
          if (s === 'suspended') return 4;
          return 5;
        };
        return rank(a.authoritativeStatus) - rank(b.authoritativeStatus);
      });
  }, [enrichedMembers, memberSearch, memberFilter]);

  const tz = lifecycleState?.config?.timezone || DEFAULT_GYM_TIMEZONE;
  const expDays = lifecycleState?.config?.expiringSoonDays ?? 7;

  // Classified Renewal & Balance Queue Entries
  const renewalEntries = useMemo(() => {
    return members.map((m) =>
      classifyRenewalQueueEntry(
        m,
        orders,
        paymentTransactions,
        renewalFollowUps,
        managedPlans,
        expDays,
        tz
      )
    );
  }, [members, orders, paymentTransactions, renewalFollowUps, managedPlans, expDays, tz]);

  // Real-time renewal and dues metrics
  const renewalCounts = useMemo(() => {
    return computeRenewalDashboardCounts(
      members,
      orders,
      paymentTransactions,
      renewalFollowUps,
      managedPlans,
      expDays,
      tz
    );
  }, [members, orders, paymentTransactions, renewalFollowUps, managedPlans, expDays, tz]);

  const followUpPendingCount = useMemo(() => {
    return renewalEntries.filter((e) => e.isFollowUpPending).length;
  }, [renewalEntries]);

  // Filtered entries for Expiring & Renewals Queue
  const filteredRenewalEntries = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return renewalEntries
      .filter((entry) => {
        const m = entry.member;
        const matchesSearch =
          !q ||
          m.displayName.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          entry.planName.toLowerCase().includes(q);
        if (!matchesSearch) return false;

        if (renewalQueueFilter === 'expiring_soon')
          return entry.isExpiringSoon && !entry.isAlreadyRenewed;
        if (renewalQueueFilter === 'expired')
          return entry.isExpired && !entry.isAlreadyRenewed;
        if (renewalQueueFilter === 'already_renewed')
          return entry.isAlreadyRenewed;
        if (renewalQueueFilter === 'followup_pending')
          return entry.isFollowUpPending;
        if (renewalQueueFilter === 'due_today')
          return entry.isFollowUpDueToday;
        return true;
      })
      .sort((a, b) => {
        if (a.isFollowUpDueToday && !b.isFollowUpDueToday) return -1;
        if (!a.isFollowUpDueToday && b.isFollowUpDueToday) return 1;
        if (a.isExpiringSoon && !b.isExpiringSoon) return -1;
        if (!a.isExpiringSoon && b.isExpiringSoon) return 1;
        return (a.daysRemaining ?? 999) - (b.daysRemaining ?? 999);
      });
  }, [renewalEntries, memberSearch, renewalQueueFilter]);

  // Filtered entries for Balance Due Queue
  const filteredBalanceEntries = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return renewalEntries
      .filter((entry) => {
        if (entry.balanceSummary.remainingBalanceInr <= 0) return false;
        const m = entry.member;
        const matchesSearch =
          !q ||
          m.displayName.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          entry.planName.toLowerCase().includes(q);
        return matchesSearch;
      })
      .sort(
        (a, b) =>
          b.balanceSummary.remainingBalanceInr - a.balanceSummary.remainingBalanceInr
      );
  }, [renewalEntries, memberSearch]);

  const openFollowUpModal = (entry: RenewalQueueEntry) => {
    setFollowUpModalEntry(entry);
    setFollowUpOutcome(entry.latestFollowUp?.outcome || 'called');
    setFollowUpPromisedDate(entry.latestFollowUp?.promisedDateIso || '');
    setFollowUpNextDate(
      entry.latestFollowUp?.nextFollowUpDateIso ||
        new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)
    );
    setFollowUpNote('');
    setFollowUpError('');
  };

  const handleFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpModalEntry || !onSaveRenewalFollowUp) return;
    setFollowUpBusy(true);
    setFollowUpError('');
    try {
      const res = await onSaveRenewalFollowUp({
        uid: followUpModalEntry.member.uid,
        memberName: followUpModalEntry.member.displayName,
        memberPhone: followUpModalEntry.member.phone,
        planId: followUpModalEntry.member.planId,
        planName: followUpModalEntry.planName,
        expiryDateIso: followUpModalEntry.member.expiryDateIso,
        outcome: followUpOutcome,
        promisedDateIso:
          followUpOutcome === 'promised_to_renew' ? followUpPromisedDate : undefined,
        nextFollowUpDateIso: followUpNextDate || undefined,
        note: followUpNote.trim(),
      });
      if (res.success) {
        setFollowUpModalEntry(null);
      } else {
        setFollowUpError(res.error || 'Failed to save follow-up');
      }
    } catch (err: unknown) {
      setFollowUpError(err instanceof Error ? err.message : 'Error saving follow-up');
    } finally {
      setFollowUpBusy(false);
    }
  };

  const openBalanceModal = (entry: RenewalQueueEntry) => {
    setBalanceModalEntry(entry);
    setBalanceCollectAmount(String(entry.balanceSummary.remainingBalanceInr));
    setBalancePaymentMethod('front_desk');
    setBalanceCollectError('');
  };

  const handleBalanceCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceModalEntry || !onRecordPayment) return;
    const amountNum = Number(balanceCollectAmount);
    if (!amountNum || amountNum <= 0) {
      setBalanceCollectError('Please enter a valid collection amount.');
      return;
    }
    setBalanceCollectBusy(true);
    setBalanceCollectError('');
    try {
      const res = await onRecordPayment({
        uid: balanceModalEntry.member.uid,
        memberName: balanceModalEntry.member.displayName,
        memberContact: balanceModalEntry.member.phone,
        planId: balanceModalEntry.member.planId,
        planName: balanceModalEntry.planName,
        durationLabel: balanceModalEntry.member.durationLabel || 'Standard Term',
        priceDisplay: formatInr(amountNum),
        amountInr: amountNum,
        paymentMethod: balancePaymentMethod,
        status: 'verified',
        renewMembership: false, // Balance settlement does NOT alter membership validity dates
        startDateIso: balanceModalEntry.member.startDateIso,
        expiryDateIso: balanceModalEntry.member.expiryDateIso,
      });

      if (res.success) {
        if (onSaveRenewalFollowUp) {
          const isFullSettlement =
            amountNum >= balanceModalEntry.balanceSummary.remainingBalanceInr;
          void onSaveRenewalFollowUp({
            uid: balanceModalEntry.member.uid,
            memberName: balanceModalEntry.member.displayName,
            memberPhone: balanceModalEntry.member.phone,
            planId: balanceModalEntry.member.planId,
            planName: balanceModalEntry.planName,
            expiryDateIso: balanceModalEntry.member.expiryDateIso,
            outcome: isFullSettlement ? 'renewed' : 'interested',
            note: `Collected ${formatInr(
              amountNum
            )} pending balance via ${balancePaymentMethod.toUpperCase()}. Remaining balance: ${formatInr(
              Math.max(
                0,
                balanceModalEntry.balanceSummary.remainingBalanceInr - amountNum
              )
            )}.`,
          });
        }
        setBalanceModalEntry(null);
      } else {
        setBalanceCollectError(res.error || 'Failed to record balance payment');
      }
    } catch (err: unknown) {
      setBalanceCollectError(
        err instanceof Error ? err.message : 'Error recording balance payment'
      );
    } finally {
      setBalanceCollectBusy(false);
    }
  };

  // Plan modal helpers
  const openCreatePlanModal = () => {
    setEditingExistingPlan(false);
    setPlanId(`plan_${Date.now().toString(36)}`);
    setTierName('');
    setDurationPreset('monthly');
    setDurationLabel('1 Month');
    setDurationDays(30);
    setAmountInr('');
    setPriceDisplay('');
    setCategory('individual');
    setDescription('');
    setFeaturesList(['Full gym floor & free weights access', 'General floor coach guidance']);
    setNewBenefitText('');
    setApplicableConditions('');
    setLadiesRestrictedTiming(false);
    setRestrictedWindowLabel('12:00 PM – 3:00 PM Afternoon Batch');
    setActiveFlag(true);
    setPublicVisibleFlag(true);
    setSortOrderInput(String((combinedPlans.length + 1) * 10));
    setPlanError('');
    setPlanModalOpen(true);
  };

  const openEditPlanModal = (plan: ManagedMembershipPlan) => {
    const inferredDays =
      plan.durationDays || inferPlanDurationDaysClient(plan.planId, plan.durationLabel);
    setEditingExistingPlan(true);
    setPlanId(plan.planId);
    setTierName(plan.tierName);
    setDurationPreset(inferPresetFromPlan(plan.durationLabel, plan.durationDays));
    setDurationLabel(plan.durationLabel);
    setDurationDays(inferredDays);
    setAmountInr(String(plan.amountInr ?? ''));
    setPriceDisplay(plan.priceDisplay || formatInr(plan.amountInr || 0));
    setCategory(plan.category);
    setDescription(plan.description || '');
    setFeaturesList(
      plan.features && plan.features.length > 0 ? [...plan.features] : ['Full gym floor access']
    );
    setNewBenefitText('');
    setApplicableConditions(plan.applicableConditions || '');
    setLadiesRestrictedTiming(plan.ladiesRestrictedTiming);
    setRestrictedWindowLabel(plan.restrictedWindowLabel || '12:00 PM – 3:00 PM Afternoon Batch');
    setActiveFlag(plan.active);
    setPublicVisibleFlag(plan.publicVisible !== false);
    setSortOrderInput(String(plan.sortOrder ?? 10));
    setPlanError('');
    setPlanModalOpen(true);
  };

  const handleDurationPresetChange = (presetId: DurationPreset) => {
    setDurationPreset(presetId);
    const preset = DURATION_PRESETS.find((p) => p.id === presetId);
    if (preset && presetId !== 'custom') {
      setDurationLabel(preset.defaultDurationLabel);
      setDurationDays(preset.days);
    }
  };

  const handleAddBenefit = () => {
    const trimmed = newBenefitText.trim();
    if (!trimmed) return;
    if (featuresList.length >= 20) {
      setPlanError('Maximum 20 included benefits per plan.');
      return;
    }
    setFeaturesList((prev) => [...prev, trimmed]);
    setNewBenefitText('');
    setPlanError('');
  };

  const handlePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(amountInr);
    if (!tierName.trim()) {
      setPlanError('Plan name is required.');
      return;
    }
    if (!durationLabel.trim()) {
      setPlanError('Duration label is required.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0 || amountInr.trim() === '') {
      setPlanError('Enter a valid non-negative INR price for this plan.');
      return;
    }
    if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650) {
      setPlanError('Duration days must be between 1 and 3,650 days.');
      return;
    }

    setPlanError('');
    setSavingPlan(true);
    try {
      await onSavePlan({
        planId: planId.trim(),
        tierName: tierName.trim(),
        durationLabel: durationLabel.trim(),
        durationDays: Math.floor(durationDays),
        priceDisplay: priceDisplay.trim() || formatInr(numericPrice),
        amountInr: numericPrice,
        category,
        description: description.trim() || 'Club membership tier.',
        features:
          featuresList.length > 0 ? featuresList : ['Full gym floor access', 'Floor guidance included'],
        applicableConditions: applicableConditions.trim() || undefined,
        ladiesRestrictedTiming,
        restrictedWindowLabel: ladiesRestrictedTiming ? restrictedWindowLabel.trim() : undefined,
        active: activeFlag,
        publicVisible: publicVisibleFlag,
        sortOrder: Number.isFinite(Number(sortOrderInput)) ? Number(sortOrderInput) : 10,
      });
      setPlanModalOpen(false);
    } finally {
      setSavingPlan(false);
    }
  };

  const handleTogglePlanActive = async (plan: ManagedMembershipPlan) => {
    await onSavePlan({
      ...plan,
      active: !plan.active,
    });
  };

  const handleTogglePlanPublicVisible = async (plan: ManagedMembershipPlan) => {
    await onSavePlan({
      ...plan,
      publicVisible: plan.publicVisible === false,
    });
  };

  const handleConfirmDeletePlan = async () => {
    if (!planToDelete || !onDeletePlan) return;
    setPlanDeleteBusy(true);
    try {
      await onDeletePlan(planToDelete);
      setPlanToDelete(null);
    } finally {
      setPlanDeleteBusy(false);
    }
  };

  // Assign / Renew helpers
  const openAssignRenewModal = (mode: 'assign' | 'renew', preselectUid?: string) => {
    const defaultMember =
      (preselectUid && members.find((m) => m.uid === preselectUid)) ||
      (mode === 'renew'
        ? enrichedMembers.find(
            (r) =>
              r.authoritativeStatus === 'expiring_soon' || r.authoritativeStatus === 'expired'
          )?.member
        : enrichedMembers.find((r) => r.authoritativeStatus === 'inactive')?.member) ||
      members[0];

    const defaultPlan =
      (defaultMember &&
        activeCatalogPlans.find((p) => p.planId === defaultMember.planId)) ||
      activeCatalogPlans[0] ||
      combinedPlans[0];

    setAssignRenewMode(mode);
    setOpMemberUid(defaultMember?.uid || '');
    setOpPlanId(defaultPlan?.planId || '');
    setOpPaymentMode('verified');
    setOpPaymentMethod('upi');
    setOpAmountOverride(defaultPlan ? String(defaultPlan.amountInr) : '');
    setOpStartDate(new Date().toISOString().slice(0, 10));
    setOpError('');
    setAssignRenewModalOpen(true);
  };

  const selectedOpMemberRow = useMemo(
    () => enrichedMembers.find((r) => r.member.uid === opMemberUid) || null,
    [enrichedMembers, opMemberUid]
  );

  const selectedOpPlan = useMemo(
    () => combinedPlans.find((p) => p.planId === opPlanId) || null,
    [combinedPlans, opPlanId]
  );

  const previewWindow = useMemo(() => {
    if (!selectedOpPlan) return null;
    if (assignRenewMode === 'renew' && selectedOpMemberRow) {
      return calculateRenewalWindowClient({
        currentStatus: selectedOpMemberRow.authoritativeStatus,
        currentStartDateIso: selectedOpMemberRow.member.startDateIso,
        currentExpiryDateIso: selectedOpMemberRow.member.expiryDateIso,
        currentExpiryAtMs: selectedOpMemberRow.member.expiryAtMs,
        planId: selectedOpPlan.planId,
        durationLabel: selectedOpPlan.durationLabel,
        durationDays: selectedOpPlan.durationDays,
        timezone: lifecycleState?.config?.timezone || DEFAULT_GYM_TIMEZONE,
      });
    }
    const baseMs = opStartDate ? new Date(opStartDate).getTime() : Date.now();
    const days = inferPlanDurationDaysClient(
      selectedOpPlan.planId,
      selectedOpPlan.durationLabel,
      selectedOpPlan.durationDays
    );
    const startIso = opStartDate || new Date().toISOString().slice(0, 10);
    const expiryIso = new Date((Number.isFinite(baseMs) ? baseMs : Date.now()) + days * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      startDateIso: startIso,
      expiryDateIso: expiryIso,
      preservedRemainingDays: false,
    };
  }, [
    selectedOpPlan,
    assignRenewMode,
    selectedOpMemberRow,
    opStartDate,
    lifecycleState?.config?.timezone,
  ]);

  const handleAssignRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRecordPayment || !selectedOpMemberRow || !selectedOpPlan) {
      setOpError('Select both a member and an active membership plan.');
      return;
    }
    const parsedAmount =
      opAmountOverride.trim() !== '' ? Number(opAmountOverride) : selectedOpPlan.amountInr;
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setOpError('Enter a valid non-negative INR payment amount.');
      return;
    }

    setOpError('');
    setOpBusy(true);
    try {
      const res = await onRecordPayment({
        uid: selectedOpMemberRow.member.uid,
        memberName: selectedOpMemberRow.member.displayName,
        memberContact:
          selectedOpMemberRow.member.phone || selectedOpMemberRow.member.email || undefined,
        planId: selectedOpPlan.planId,
        planName: selectedOpPlan.tierName,
        durationLabel: selectedOpPlan.durationLabel,
        priceDisplay:
          parsedAmount === selectedOpPlan.amountInr
            ? selectedOpPlan.priceDisplay
            : formatInr(parsedAmount),
        amountInr: parsedAmount,
        paymentMethod: opPaymentMethod,
        status: opPaymentMode,
        renewMembership: opPaymentMode === 'verified',
        startDateIso: previewWindow?.startDateIso,
        expiryDateIso: previewWindow?.expiryDateIso,
      });
      if (res.success) {
        setAssignRenewModalOpen(false);
        if (selectedOpMemberRow.member.phone && opPaymentMode === 'verified') {
          handleOpenRenewalConfirmationWhatsApp(
            selectedOpMemberRow.member,
            selectedOpPlan.tierName,
            previewWindow?.expiryDateIso || selectedOpMemberRow.member.expiryDateIso || '',
            res.orderId ? `REC-${res.orderId.slice(-8).toUpperCase()}` : undefined
          );
        }
      } else {
        setOpError(res.error || 'Unable to process membership payment order.');
      }
    } finally {
      setOpBusy(false);
    }
  };

  // Suspend / Reactivate helpers
  const openStatusModal = (
    member: MemberDirectoryRow,
    action: 'suspend' | 'cancel' | 'reinstate'
  ) => {
    setStatusModalMember(member);
    setStatusModalAction(action);
    setStatusModalReason('');
    setStatusModalError('');
  };

  const handleStatusModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAdjustMembership || !statusModalMember) return;
    if (!statusModalReason.trim()) {
      setStatusModalError('An audit reason is required before changing membership status.');
      return;
    }
    setStatusModalBusy(true);
    setStatusModalError('');
    try {
      await onAdjustMembership({
        uid: statusModalMember.uid,
        memberName: statusModalMember.displayName,
        action: statusModalAction,
        reason: statusModalReason.trim(),
      });
      setStatusModalMember(null);
    } finally {
      setStatusModalBusy(false);
    }
  };

  // Manual correction helpers
  const openCorrectModal = (member: MemberDirectoryRow) => {
    setCorrectModalMember(member);
    setCorrectPlanId(member.planId || combinedPlans[0]?.planId || 'plan-annual');
    setCorrectStartDate(member.startDateIso || new Date().toISOString().slice(0, 10));
    setCorrectExpiryDate(member.expiryDateIso || new Date().toISOString().slice(0, 10));
    setCorrectReason('');
    setCorrectError('');
  };

  const handleCorrectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAdjustMembership || !correctModalMember) return;
    if (!correctReason.trim()) {
      setCorrectError('Mandatory audit reason is required for manual membership corrections.');
      return;
    }
    if (!correctExpiryDate) {
      setCorrectError('Valid expiry date is required.');
      return;
    }
    const chosenPlan = combinedPlans.find((p) => p.planId === correctPlanId);
    setCorrectBusy(true);
    setCorrectError('');
    try {
      await onAdjustMembership({
        uid: correctModalMember.uid,
        memberName: correctModalMember.displayName,
        action: 'manual_correct',
        reason: correctReason.trim(),
        planId: chosenPlan?.planId || correctPlanId,
        planName: chosenPlan?.tierName || correctModalMember.planName,
        durationLabel: chosenPlan?.durationLabel,
        priceDisplay: chosenPlan?.priceDisplay,
        durationDays: chosenPlan?.durationDays,
        startDateIso: correctStartDate || undefined,
        expiryDateIso: correctExpiryDate,
      });
      setCorrectModalMember(null);
    } finally {
      setCorrectBusy(false);
    }
  };

  const handleSaveRulesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveLifecycleConfig) return;
    const intervals = reminderDaysInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 60);
    setConfigBusy(true);
    try {
      await onSaveLifecycleConfig({
        timezone: timezoneInput,
        expiringSoonDays: Math.max(1, Math.min(30, Number(expiringSoonDaysInput) || 7)),
        reminderIntervalsDays: intervals.length > 0 ? intervals : [7, 3, 0],
      });
    } finally {
      setConfigBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Quick Primary Operations */}
      <div className={`flex flex-wrap items-center justify-between gap-4 ${viewMode === 'renewals_expiries' ? '' : 'rounded-xl border border-[#2A2A2A] bg-[#161616] p-5'}`}>
        {viewMode !== 'renewals_expiries' && (
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
              <span>
                {viewMode === 'catalog_rules'
                  ? 'Membership Plan Catalog & Lifecycle Rules'
                  : 'Membership Management'}
              </span>
            </h2>
            <p className="text-xs text-[#8A8A8A] mt-0.5">
              {viewMode === 'catalog_rules'
                ? 'Configure public plan tiers, Ladies-Only afternoon window rules, and automated expiry checks.'
                : 'Monitor active, expiring, and expired member passes and process payment-verified renewals.'}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {canCollectOrVerifyPayments && onRecordPayment && (
            <>
              <button
                type="button"
                onClick={() => openAssignRenewModal('assign')}
                className="group inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] hover:border-[#4A4A4A] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#A3A3A3] group-hover:text-white transition-colors" strokeWidth={1.75} />
                <span>Assign Plan</span>
              </button>
              <button
                type="button"
                onClick={() => openAssignRenewModal('renew')}
                className="group inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] hover:border-[#4A4A4A] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#A3A3A3] group-hover:text-white transition-colors" strokeWidth={1.75} />
                <span>Renew Membership</span>
              </button>
            </>
          )}

          {canManageLifecycle && onRunExpirySweep && (
            <button
              type="button"
              disabled={sweepBusy}
              onClick={async () => {
                setSweepBusy(true);
                try {
                  await onRunExpirySweep();
                } finally {
                  setSweepBusy(false);
                }
              }}
              className="group inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] hover:border-[#4A4A4A] hover:text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#A3A3A3] group-hover:text-white transition-colors ${sweepBusy ? 'animate-spin' : ''}`} strokeWidth={1.75} />
              <span>{sweepBusy ? 'Checking...' : 'Run Expiry Check'}</span>
            </button>
          )}

          {canManageLifecycle && showCatalog && (
            <button
              type="button"
              onClick={openCreatePlanModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Create Plan</span>
            </button>
          )}
        </div>
      </div>

      {/* SECTION 1: MEMBERSHIP OVERVIEW */}
      {showOverviewAndMembers && (
      <section aria-labelledby="membership-overview-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="membership-overview-heading"
            className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]"
          >
            Membership Overview
          </h3>
          {lifecycleState?.lastSweepAtIso && (
            <span className="rounded-md border border-[#2A2A2A] bg-[#161616] px-2.5 py-1 font-mono text-[11px] text-[#8A8A8A] tabular-nums">
              Synced: {new Date(lifecycleState.lastSweepAtIso).toLocaleTimeString()} ({timezoneInput})
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px rounded-xl border border-[#2A2A2A] bg-[#222222] overflow-hidden">
          <div className="bg-[#121212] px-4 xl:px-5 py-4 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] whitespace-nowrap">
              Active
            </p>
            <p
              className={`text-[20px] leading-tight font-semibold tabular-nums ${
                overviewStats.activeCount > 0 ? 'text-emerald-400' : 'text-white'
              }`}
            >
              {overviewStats.activeCount}
            </p>
            <p className="text-xs text-[#7A7A7A] whitespace-nowrap">
              {renewalCounts.expiringSoonCount} expiring soon
            </p>
          </div>

          <div className="bg-[#121212] px-4 xl:px-5 py-4 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] whitespace-nowrap">
              Expiring Soon
            </p>
            <p
              className={`text-[20px] leading-tight font-semibold tabular-nums ${
                renewalCounts.expiringSoonCount > 0 ? 'text-[#FBBF24]' : 'text-white'
              }`}
            >
              {renewalCounts.expiringSoonCount}
            </p>
            <p className="text-xs text-[#7A7A7A] whitespace-nowrap">
              Next {lifecycleState?.config?.expiringSoonDays ?? 7} days
            </p>
          </div>

          <div className="bg-[#121212] px-4 xl:px-5 py-4 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] whitespace-nowrap">
              Expired
            </p>
            <p
              className={`text-[20px] leading-tight font-semibold tabular-nums ${
                renewalCounts.expiredCount > 0 ? 'text-[#FCA5A5]' : 'text-white'
              }`}
            >
              {renewalCounts.expiredCount}
            </p>
            <p className="text-xs text-[#7A7A7A] whitespace-nowrap">
              Needs follow-up
            </p>
          </div>

          <div className="bg-[#121212] px-4 xl:px-5 py-4 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] whitespace-nowrap">
              Balance Due
            </p>
            <p
              className={`text-[20px] leading-tight font-semibold tabular-nums ${
                renewalCounts.pendingBalanceCount > 0 ? 'text-[#FCD34D]' : 'text-white'
              }`}
            >
              {renewalCounts.pendingBalanceCount}
            </p>
            <p className="text-xs text-[#7A7A7A] whitespace-nowrap tabular-nums">
              {formatInr(renewalCounts.pendingBalanceTotalInr)} due
            </p>
          </div>

          <div className="col-span-2 lg:col-span-1 bg-[#121212] px-4 xl:px-5 py-4 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] whitespace-nowrap">
              Due Today
            </p>
            <p
              className={`text-[20px] leading-tight font-semibold tabular-nums ${
                renewalCounts.followUpsDueTodayCount > 0 ? 'text-[#93C5FD]' : 'text-white'
              }`}
            >
              {renewalCounts.followUpsDueTodayCount}
            </p>
            <p className="text-xs text-[#7A7A7A] whitespace-nowrap">
              Scheduled calls
            </p>
          </div>
        </div>
      </section>
      )}

      {/* SECTION 2: MEMBERSHIP PLANS */}
      {showCatalog && (
      <section aria-labelledby="membership-plans-heading" className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3
              id="membership-plans-heading"
              className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2"
            >
              <Award className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
              <span>Section 2 &middot; Membership Plans Catalog</span>
            </h3>
            <p className="text-[11px] text-[#A3A3A3] mt-0.5">
              Plans referenced by historical memberships or payment orders are archived rather than deleted to keep billing &amp; attendance history intact.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'active', 'archived'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPlanFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider cursor-pointer ${
                  planFilter === tab
                    ? 'bg-[#DC2626] text-white'
                    : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white'
                }`}
              >
                {tab === 'all'
                  ? `All (${combinedPlans.length})`
                  : tab === 'active'
                  ? `Active (${activeCatalogPlans.length})`
                  : `Archived (${combinedPlans.length - activeCatalogPlans.length})`}
              </button>
            ))}
          </div>
        </div>

        {/* Ladies-Only Policy Callout */}
        <div className="rounded-lg border border-[#262626] bg-[#121212] px-4 py-3 flex items-start gap-3 text-xs">
          <Clock className="h-4 w-4 text-[#A3A3A3] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4]">
              Plan Restrictions &amp; Ladies-Only Afternoon Policy
            </p>
            <p className="text-[#A3A3A3] mt-0.5 leading-relaxed">
              Applicable conditions and Ladies-Only afternoon window (12:00 PM – 3:00 PM) rules display across checkout and access validation without deleting historical tier references.
            </p>
          </div>
        </div>

        {filteredPlans.length === 0 ? (
          <div className="rounded-xl border border-[#303030] bg-[#101010] p-8 text-center space-y-2.5">
            <Layers className="h-8 w-8 text-[#525252] mx-auto" />
            <p className="text-sm font-semibold text-white">
              {planFilter === 'archived'
                ? 'No Archived Plans Yet'
                : planFilter === 'active'
                ? 'No Active Membership Plans'
                : 'No Membership Plans Configured'}
            </p>
            <p className="text-xs text-[#A3A3A3] max-w-md mx-auto">
              {planFilter === 'all'
                ? 'Create your first membership tier to make plans available across staff enrollment and the public website.'
                : 'Switch lifecycle filters above or add a new membership plan.'}
            </p>
            <div className="pt-1 flex items-center justify-center gap-2">
              {planFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setPlanFilter('all')}
                  className="rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-2 text-[11px] font-semibold uppercase text-white cursor-pointer"
                >
                  View All Plans
                </button>
              )}
              {canManageLifecycle && (
                <button
                  type="button"
                  onClick={openCreatePlanModal}
                  className="rounded-lg bg-[#DC2626] px-3.5 py-2 text-[11px] font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                >
                  Add New Plan
                </button>
              )}
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredPlans.map((plan) => {
            const subscriberCount = members.filter(
              (m) => m.planId === plan.planId || m.planName === plan.tierName
            ).length;
            const orderHistoryCount = orders.filter(
              (o) => o.planId === plan.planId
            ).length;
            const isReferenced = subscriberCount > 0 || orderHistoryCount > 0;

            return (
              <div
                key={plan.planId}
                className={`rounded-xl border p-5 flex flex-col justify-between space-y-4 ${
                  plan.active
                    ? 'border-[#303030] bg-[#0D0D0D]'
                    : 'border-[#303030] bg-[#0A0A0A] opacity-75'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
                        {plan.category} &middot; {plan.durationLabel}
                        {plan.durationDays ? ` (${plan.durationDays}d)` : ''}
                      </span>
                      <h4 className="font-display text-lg font-bold uppercase text-white mt-0.5">
                        {plan.tierName}
                      </h4>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          plan.active
                            ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                            : 'border-[#303030] bg-[#222222] text-[#9E9E9E]'
                        }`}
                      >
                        {plan.active ? 'Active' : 'Archived'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[9px] font-bold uppercase ${
                          plan.publicVisible === false || !plan.active
                            ? 'border-[#303030] bg-[#181818] text-[#A3A3A3]'
                            : 'border-[#1E3A5F] bg-[#0B1726] text-[#93C5FD]'
                        }`}
                      >
                        <Globe className="h-2.5 w-2.5" />
                        <span>{plan.publicVisible === false || !plan.active ? 'Website Hidden' : 'Website Live'}</span>
                      </span>
                    </div>
                  </div>

                  <p className="font-display text-2xl font-bold text-white tabular-nums">
                    {plan.priceDisplay}
                  </p>

                  {plan.description && (
                    <p className="text-xs text-[#A3A3A3] line-clamp-2">{plan.description}</p>
                  )}

                  {Array.isArray(plan.features) && plan.features.length > 0 && (
                    <ul className="space-y-1 text-[11px] text-[#D4D4D4] border-t border-[#1D1D1D] pt-2.5">
                      {plan.features.slice(0, 4).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                      {plan.features.length > 4 && (
                        <li className="text-[10px] text-[#A3A3A3] pl-5">
                          +{plan.features.length - 4} more benefit(s)
                        </li>
                      )}
                    </ul>
                  )}

                  {(plan.applicableConditions || plan.ladiesRestrictedTiming) && (
                    <div className="rounded-md border border-[#5C1A20] bg-[#210B0D] px-2.5 py-1.5 text-[11px] text-[#FCA5A5] space-y-0.5">
                      {plan.ladiesRestrictedTiming && (
                        <p className="flex items-center gap-1.5 font-semibold">
                          <ShieldAlert className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
                          <span>
                            {plan.restrictedWindowLabel || '12:00 PM – 3:00 PM Restricted Batch'}
                          </span>
                        </p>
                      )}
                      {plan.applicableConditions && (
                        <p className="text-[#F8C8CC]">{plan.applicableConditions}</p>
                      )}
                    </div>
                  )}
                </div>

                <div className="border-t border-[#303030] pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-[11px] text-[#A3A3A3] tabular-nums">
                    <strong className="text-white">{subscriberCount}</strong> member(s) &middot;{' '}
                    <strong className="text-white">{orderHistoryCount}</strong> order(s)
                    {isReferenced && (
                      <span className="block text-[10px] text-[#6B7280]">
                        History protected (archive only)
                      </span>
                    )}
                  </div>

                  {canManageLifecycle && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditPlanModal(plan)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#303030] bg-[#181818] px-2.5 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3 text-[#EF4444]" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleTogglePlanPublicVisible(plan)}
                        title={
                          plan.publicVisible === false
                            ? 'Show plan on public homepage & /membership page'
                            : 'Hide plan from public website while keeping it for staff assignments'
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#303030] bg-[#181818] px-2.5 text-[11px] font-semibold uppercase text-[#D4D4D4] hover:border-[#93C5FD] hover:text-white cursor-pointer"
                      >
                        {plan.publicVisible === false ? (
                          <>
                            <Eye className="h-3 w-3 text-[#93C5FD]" />
                            <span>Show Site</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3 text-[#A3A3A3]" />
                            <span>Hide Site</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleTogglePlanActive(plan)}
                        title={
                          plan.active
                            ? 'Archive / deactivate plan for new signups while preserving existing history'
                            : 'Reactivate plan for new signups'
                        }
                        className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold uppercase cursor-pointer ${
                          plan.active
                            ? 'border-[#593D10] bg-[#211808] text-[#FCD34D] hover:bg-[#2F220B]'
                            : 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7] hover:bg-[#103324]'
                        }`}
                      >
                        {plan.active ? (
                          <>
                            <Archive className="h-3 w-3" />
                            <span>Deactivate</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="h-3 w-3" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>

                      {staffRole === 'owner' && onDeletePlan && !isReferenced && (
                        <button
                          type="button"
                          onClick={() => setPlanToDelete(plan)}
                          title="Delete custom unreferenced plan"
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#3E1A1E] bg-[#1C0A0D] px-2.5 text-[11px] font-semibold uppercase text-[#FCA5A5] hover:bg-[#2B1014] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>
      )}

      {/* SECTION 3: MEMBERSHIPS, RENEWALS & BALANCES */}
      {showOverviewAndMembers && (
      <section aria-labelledby="member-memberships-heading" className="rounded-xl border border-[#2A2A2A] bg-[#161616] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3
              id="member-memberships-heading"
              className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2"
            >
              {queueMode === 'balances' ? (
                <IndianRupee className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
              ) : queueMode === 'directory' ? (
                <Award className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
              ) : (
                <Clock className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
              )}
              <span>
                {queueMode === 'balances'
                  ? 'Balance Due Queue'
                  : queueMode === 'directory'
                  ? `Subscriptions (${enrichedMembers.length})`
                  : 'Renewals & Follow-Up Queue'}
              </span>
            </h3>
            <p className="text-xs text-[#8A8A8A] mt-0.5">
              {queueMode === 'balances'
                ? 'Members with outstanding balance dues awaiting collection.'
                : queueMode === 'directory'
                ? 'All active and historical member subscriptions.'
                : 'Live expiry management, renewals, and scheduled follow-ups.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search member, phone, plan..."
                className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] pl-9 pr-3 text-xs text-white placeholder:text-[#6E6E6E] focus:outline-none focus:border-[#DC2626]"
              />
            </div>
            {queueMode === 'directory' && (
              <CustomSelect
                value={memberFilter}
                onChange={(val) => setMemberFilter(val as typeof memberFilter)}
                ariaLabel="Filter subscriptions by status"
                align="right"
                className="min-w-[172px]"
                options={[
                  { value: 'all', label: `All (${enrichedMembers.length})` },
                  { value: 'active', label: `Active (${overviewStats.activeCount})` },
                  { value: 'expiring_soon', label: `Expiring Soon (${overviewStats.expiringCount})` },
                  { value: 'expired', label: `Expired (${overviewStats.expiredCount})` },
                  { value: 'pending_verification', label: `Pending (${overviewStats.pendingMembershipCount})` },
                  { value: 'suspended', label: `Suspended / Cancelled (${overviewStats.suspendedCount})` },
                  { value: 'inactive', label: `No Plan (${overviewStats.inactiveCount})` },
                ]}
              />
            )}
          </div>
        </div>

        {/* Single Unified View Filter Bar (includes Balance Due & All Subscriptions) */}
        <div
          role="tablist"
          aria-label="Membership queue views"
          className="flex flex-nowrap items-center gap-1 rounded-xl border border-[#262626] bg-[#121212] p-1 w-fit max-w-full overflow-x-auto"
        >
          {(
            [
              {
                id: 'expiring_soon',
                label: `Expiring (${renewalCounts.expiringSoonCount})`,
                active: queueMode === 'renewals' && renewalQueueFilter === 'expiring_soon',
                onClick: () => {
                  setQueueMode('renewals');
                  setRenewalQueueFilter('expiring_soon');
                },
              },
              {
                id: 'expired',
                label: `Expired (${renewalCounts.expiredCount})`,
                active: queueMode === 'renewals' && renewalQueueFilter === 'expired',
                onClick: () => {
                  setQueueMode('renewals');
                  setRenewalQueueFilter('expired');
                },
              },
              {
                id: 'balances',
                label: `Balance Due (${renewalCounts.pendingBalanceCount})`,
                active: queueMode === 'balances',
                onClick: () => setQueueMode('balances'),
              },
              {
                id: 'due_today',
                label: `Due Today (${renewalCounts.followUpsDueTodayCount})`,
                active: queueMode === 'renewals' && renewalQueueFilter === 'due_today',
                onClick: () => {
                  setQueueMode('renewals');
                  setRenewalQueueFilter('due_today');
                },
              },
              {
                id: 'followup_pending',
                label: `Follow-Up (${followUpPendingCount})`,
                active: queueMode === 'renewals' && renewalQueueFilter === 'followup_pending',
                onClick: () => {
                  setQueueMode('renewals');
                  setRenewalQueueFilter('followup_pending');
                },
              },
              {
                id: 'already_renewed',
                label: 'Renewed',
                active: queueMode === 'renewals' && renewalQueueFilter === 'already_renewed',
                onClick: () => {
                  setQueueMode('renewals');
                  setRenewalQueueFilter('already_renewed');
                },
              },
              {
                id: 'all_subscriptions',
                label: `All (${enrichedMembers.length})`,
                active: queueMode === 'directory',
                onClick: () => setQueueMode('directory'),
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={tab.active}
              onClick={tab.onClick}
              className={`relative shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] cursor-pointer whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                tab.active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
              }`}
            >
              {tab.active && (
                <motion.span
                  layoutId="owner-memberships-unified-pill"
                  aria-hidden="true"
                  style={{ borderRadius: 8 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }}
                  className="pointer-events-none absolute inset-0 bg-[#DC2626]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Tab 1: Expiring & Renewals Queue */}
        {queueMode === 'renewals' && (
          <div className="space-y-3">
            {filteredRenewalEntries.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#737373]">
                No members found in the current renewals filter.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]">
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Current Plan</th>
                      <th className="py-3 px-4">Expiry Date</th>
                      <th className="py-3 px-4">Days Left</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Last Follow-Up</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303030]/70">
                    {filteredRenewalEntries.map((entry) => {
                      const m = entry.member;
                      const latest = entry.latestFollowUp;
                      const waUrl = buildRenewalWhatsAppUrl(
                        m.phone,
                        m.displayName,
                        entry.planName,
                        entry.expiryDateIso,
                        entry.balanceSummary.remainingBalanceInr
                      );

                      return (
                        <tr key={m.uid} className="hover:bg-[#181818]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="h-8 w-8 rounded-full border border-[#2D2D2D] bg-[#181818] flex items-center justify-center font-bold text-[11px] text-white shrink-0">
                                {m.displayName.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-semibold text-white">{m.displayName}</p>
                                <p className="text-[10px] text-[#A3A3A3]">
                                  {m.phone || m.email || m.uid.slice(0, 10)}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <p className="font-medium text-white">{entry.planName}</p>
                            <p className="text-[10px] text-[#A3A3A3]">
                              {m.durationLabel || 'Standard Term'}
                              {m.priceDisplay ? ` · ${m.priceDisplay}` : ''}
                            </p>
                          </td>

                          <td className="py-3 px-4 font-mono text-[11px] text-[#D4D4D4] tabular-nums">
                            {entry.expiryDateIso || '—'}
                          </td>

                          <td className="py-3 px-4">
                            {entry.daysRemaining !== null ? (
                              <span
                                className={`inline-block font-mono text-[11px] font-semibold tabular-nums ${
                                  entry.daysRemaining < 0
                                    ? 'text-[#FCA5A5]'
                                    : entry.daysRemaining <= (lifecycleState?.config?.expiringSoonDays ?? 7)
                                    ? 'text-[#FBBF24]'
                                    : 'text-[#6EE7B7]'
                                }`}
                              >
                                {entry.daysRemaining < 0
                                  ? `${Math.abs(entry.daysRemaining)}d overdue`
                                  : entry.daysRemaining === 0
                                  ? 'Expires today'
                                  : `${entry.daysRemaining}d remaining`}
                              </span>
                            ) : (
                              <span className="text-[#A3A3A3]">—</span>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getMembershipStatusBadgeClass(
                                entry.authoritativeStatus
                              )}`}
                            >
                              {formatMembershipStatusLabel(entry.authoritativeStatus)}
                            </span>
                          </td>

                          <td className="py-3 px-4 max-w-xs">
                            {latest ? (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getRenewalOutcomeBadgeClass(
                                      latest.outcome
                                    )}`}
                                  >
                                    {formatRenewalOutcomeLabel(latest.outcome)}
                                  </span>
                                  <span className="text-[10px] text-[#A3A3A3]">
                                    {latest.followedUpAtIso ? new Date(latest.followedUpAtIso).toLocaleDateString() : ''}
                                  </span>
                                </div>
                                {latest.promisedDateIso && (
                                  <p className="text-[10px] text-[#FCD34D]">
                                    Promised: {latest.promisedDateIso}
                                  </p>
                                )}
                                {latest.nextFollowUpDateIso && (
                                  <p className="text-[10px] text-[#93C5FD]">
                                    Next Call: {latest.nextFollowUpDateIso}
                                  </p>
                                )}
                                {latest.note && (
                                  <p className="text-[10px] text-[#A3A3A3] truncate" title={latest.note}>
                                    &ldquo;{latest.note}&rdquo;
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="inline-block rounded border border-[#2D2D2D] bg-[#222222] px-2 py-0.5 text-[10px] text-[#A3A3A3]">
                                No follow-up logged
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {canLogFollowUp && (
                                <button
                                  type="button"
                                  onClick={() => openFollowUpModal(entry)}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                                  title="Record call outcome, promised date or follow-up note"
                                >
                                  <Phone className="h-3 w-3 text-[#EF4444]" />
                                  <span>Log Follow-Up</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenExpiryWhatsApp(entry)}
                                className="inline-flex h-7 items-center gap-1 rounded border border-[#164E35] bg-[#0B2218] px-2 text-[10px] font-semibold uppercase text-[#6EE7B7] hover:bg-[#103324] cursor-pointer"
                                title="Send WhatsApp renewal reminder"
                              >
                                <MessageSquare className="h-3 w-3" />
                                <span>WhatsApp</span>
                              </button>

                              {canCollectOrVerifyPayments && onRecordPayment && (
                                <button
                                  type="button"
                                  onClick={() => openAssignRenewModal('renew', m.uid)}
                                  className="inline-flex h-7 items-center gap-1 rounded bg-[#DC2626] px-2.5 text-[10px] font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                                  title="Renew membership with verified payment"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Renew</span>
                                </button>
                              )}

                              {onOpenMemberProfile && (
                                <button
                                  type="button"
                                  onClick={() => onOpenMemberProfile(m.uid)}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2 text-[10px] font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                                  title="View full member profile"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </button>
                              )}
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

        {/* Tab 2: Balance Due Queue */}
        {queueMode === 'balances' && (
          <div className="space-y-3">
            <div
              className={`rounded-lg border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
                renewalCounts.pendingBalanceTotalInr > 0
                  ? 'border-[#3B2908] bg-[#1F1708]'
                  : 'border-[#262626] bg-[#121212]'
              }`}
            >
              <div>
                <p
                  className={`font-semibold flex items-center gap-2 ${
                    renewalCounts.pendingBalanceTotalInr > 0 ? 'text-[#FCD34D]' : 'text-white'
                  }`}
                >
                  <IndianRupee className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>Pending Balance Follow-Up Queue</span>
                </p>
                <p
                  className={`text-xs mt-0.5 ${
                    renewalCounts.pendingBalanceTotalInr > 0 ? 'text-[#D4AF37]/80' : 'text-[#8A8A8A]'
                  }`}
                >
                  Showing {filteredBalanceEntries.length} member(s) with pending dues.
                  Collect balance payments or send polite WhatsApp reminders.
                </p>
              </div>
              <div
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold tabular-nums ${
                  renewalCounts.pendingBalanceTotalInr > 0
                    ? 'border-[#593D10] bg-[#2E2007] text-[#FDE68A]'
                    : 'border-[#2A2A2A] bg-[#1A1A1A] text-[#E5E5E5]'
                }`}
              >
                Total Outstanding: {formatInr(renewalCounts.pendingBalanceTotalInr)}
              </div>
            </div>

            {filteredBalanceEntries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#2A2A2A] bg-[#121212] p-8 text-center text-xs text-[#8A8A8A]">
                No pending membership balances due. All accounts are settled!
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]">
                      <th className="py-3 px-4">Member Name</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Total Fee</th>
                      <th className="py-3 px-4">Amount Paid</th>
                      <th className="py-3 px-4">Remaining Balance</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4">Last Payment</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#303030]/70">
                    {filteredBalanceEntries.map((entry) => {
                      const m = entry.member;
                      const bal = entry.balanceSummary;
                      const waUrl = buildRenewalWhatsAppUrl(
                        m.phone,
                        m.displayName,
                        entry.planName,
                        entry.expiryDateIso,
                        bal.remainingBalanceInr
                      );

                      return (
                        <tr key={m.uid} className="hover:bg-[#181818]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="h-8 w-8 rounded-full border border-[#2D2D2D] bg-[#181818] flex items-center justify-center font-bold text-[11px] text-white shrink-0">
                                {m.displayName.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-semibold text-white">{m.displayName}</p>
                                <p className="text-[10px] text-[#A3A3A3]">
                                  {m.phone || m.email || m.uid.slice(0, 10)}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <p className="font-medium text-white">{entry.planName}</p>
                            <p className="text-[10px] text-[#A3A3A3]">
                              {m.durationLabel || 'Standard Term'}
                            </p>
                          </td>

                          <td className="py-3 px-4 font-mono text-[11px] text-[#D4D4D4] tabular-nums">
                            {formatInr(bal.totalFeeInr)}
                          </td>

                          <td className="py-3 px-4 font-mono text-[11px] text-[#10B981] tabular-nums">
                            {formatInr(bal.amountPaidInr)}
                          </td>

                          <td className="py-3 px-4">
                            <span className="font-mono text-xs font-bold text-[#FBBF24] tabular-nums">
                              {formatInr(bal.remainingBalanceInr)}
                            </span>
                          </td>

                          <td className="py-3 px-4 font-mono text-[11px] text-[#D4D4D4] tabular-nums">
                            {bal.dueDateIso || entry.expiryDateIso || '—'}
                          </td>

                          <td className="py-3 px-4 font-mono text-[11px] text-[#A3A3A3] tabular-nums">
                            {bal.lastPaymentDateIso || '—'}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {canCollectOrVerifyPayments && (
                                <button
                                  type="button"
                                  onClick={() => openBalanceModal(entry)}
                                  className="inline-flex h-7 items-center gap-1 rounded bg-[#DC2626] px-2.5 text-[10px] font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                                  title="Collect remaining balance without changing membership dates"
                                >
                                  <IndianRupee className="h-3 w-3" strokeWidth={1.75} />
                                  <span>Collect Balance</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenBalanceWhatsApp(entry)}
                                className="inline-flex h-7 items-center gap-1 rounded border border-[#164E35] bg-[#0B2218] px-2 text-[10px] font-semibold uppercase text-[#6EE7B7] hover:bg-[#103324] cursor-pointer"
                                title="Send WhatsApp payment reminder with balance details"
                              >
                                <MessageSquare className="h-3 w-3" />
                                <span>WhatsApp</span>
                              </button>

                              {canLogFollowUp && (
                                <button
                                  type="button"
                                  onClick={() => openFollowUpModal(entry)}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                                  title="Log follow-up note"
                                >
                                  <Phone className="h-3 w-3 text-[#EF4444]" />
                                  <span>Log</span>
                                </button>
                              )}

                              {onOpenMemberProfile && (
                                <button
                                  type="button"
                                  onClick={() => onOpenMemberProfile(m.uid)}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2 text-[10px] font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                                  title="View full member profile"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </button>
                              )}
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

        {/* Tab 3: All Subscriptions Directory */}
        {queueMode === 'directory' && (
          <div className="space-y-3">
        {filteredMemberRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#2A2A2A] bg-[#121212] p-8 text-center text-xs text-[#8A8A8A]">
            No member subscriptions match your current search or filter.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#262626] bg-[#121212]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#262626] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]">
                  <th className="py-3 px-4">Member Name</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Start Date</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4">Membership Status</th>
                  <th className="py-3 px-4">Payment Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#303030]/70">
                {filteredMemberRows.map((row) => {
                  const {
                    member,
                    authoritativeStatus,
                    daysRemaining,
                    pendingOrder,
                    paymentStatusLabel,
                    paymentTone,
                    paymentDetail,
                  } = row;
                  const isRestricted =
                    authoritativeStatus === 'suspended' || authoritativeStatus === 'cancelled';

                  return (
                    <tr key={member.uid} className="hover:bg-[#181818]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full border border-[#2D2D2D] bg-[#181818] flex items-center justify-center font-bold text-[11px] text-white shrink-0">
                            {member.displayName.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-white">{member.displayName}</p>
                            <p className="text-[10px] text-[#A3A3A3]">
                              {member.phone || member.email || member.uid.slice(0, 10)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-medium text-white">{member.planName}</p>
                        <p className="text-[10px] text-[#A3A3A3]">
                          {member.durationLabel || 'Standard Term'}
                          {member.priceDisplay ? ` · ${member.priceDisplay}` : ''}
                        </p>
                      </td>

                      <td className="py-3 px-4 font-mono text-[11px] text-[#D4D4D4] tabular-nums">
                        {member.startDateIso || '—'}
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-mono text-[11px] text-white tabular-nums">
                          {member.expiryDateIso || '—'}
                        </p>
                        {daysRemaining !== null && (
                          <p
                            className={`text-[10px] ${
                              daysRemaining < 0
                                ? 'text-[#FCA5A5]'
                                : daysRemaining <= (lifecycleState?.config?.expiringSoonDays ?? 7)
                                ? 'text-[#FBBF24]'
                                : 'text-[#A3A3A3]'
                            }`}
                          >
                            {daysRemaining < 0
                              ? `${Math.abs(daysRemaining)}d overdue`
                              : daysRemaining === 0
                              ? 'Expires today'
                              : `${daysRemaining}d remaining`}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getMembershipStatusBadgeClass(
                            authoritativeStatus
                          )}`}
                        >
                          {formatMembershipStatusLabel(authoritativeStatus)}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              paymentTone === 'paid'
                                ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                : paymentTone === 'pending'
                                ? 'border-[#593D10] bg-[#211808] text-[#FCD34D]'
                                : 'border-[#374151] bg-[#1F2937]/60 text-[#9CA3AF]'
                            }`}
                          >
                            {paymentStatusLabel}
                          </span>
                          <p className="text-[10px] text-[#A3A3A3]">{paymentDetail}</p>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {onOpenMemberProfile && (
                            <button
                              type="button"
                              onClick={() => onOpenMemberProfile(member.uid)}
                              className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 text-[10px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                              title="Open full member profile"
                            >
                              <ExternalLink className="h-3 w-3 text-[#EF4444]" />
                              <span>Profile</span>
                            </button>
                          )}

                          {pendingOrder && canCollectOrVerifyPayments && onVerifyOrder && (
                            <button
                              type="button"
                              onClick={() => void onVerifyOrder(pendingOrder, 'verified')}
                              className="inline-flex h-7 items-center gap-1 rounded bg-[#DC2626] px-2.5 text-[10px] font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                              title="Confirm pending checkout payment and activate"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              <span>Verify Pay</span>
                            </button>
                          )}

                          {canCollectOrVerifyPayments && onRecordPayment && !isRestricted && (
                            <button
                              type="button"
                              onClick={() =>
                                openAssignRenewModal(
                                  authoritativeStatus === 'inactive' ? 'assign' : 'renew',
                                  member.uid
                                )
                              }
                              className="inline-flex h-7 items-center gap-1 rounded border border-[#164E35] bg-[#0B2218] px-2.5 text-[10px] font-semibold uppercase text-[#6EE7B7] hover:bg-[#103324] cursor-pointer"
                              title="Record payment & assign or renew membership"
                            >
                              <CreditCard className="h-3 w-3" />
                              <span>{authoritativeStatus === 'inactive' ? 'Assign' : 'Renew'}</span>
                            </button>
                          )}

                          {canManageLifecycle && onAdjustMembership && (
                            <>
                              {isRestricted ? (
                                <button
                                  type="button"
                                  onClick={() => openStatusModal(member, 'reinstate')}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#164E35] bg-[#0B2218] px-2 text-[10px] font-semibold uppercase text-[#6EE7B7] hover:bg-[#103324] cursor-pointer"
                                  title="Reactivate suspended/cancelled membership"
                                >
                                  <PlayCircle className="h-3 w-3" />
                                  <span>Reactivate</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openStatusModal(member, 'suspend')}
                                  className="inline-flex h-7 items-center gap-1 rounded border border-[#593D10] bg-[#211808] px-2 text-[10px] font-semibold uppercase text-[#FCD34D] hover:bg-[#2F220B] cursor-pointer"
                                  title="Suspend membership with audit reason"
                                >
                                  <PauseCircle className="h-3 w-3" />
                                  <span>Suspend</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => openCorrectModal(member)}
                                className="inline-flex h-7 items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2 text-[10px] font-semibold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                                title="Manual membership correction with mandatory audit reason"
                              >
                                <FileEdit className="h-3 w-3 text-[#EF4444]" />
                                <span>Correct</span>
                              </button>
                            </>
                          )}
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
      </section>
      )}

      {/* SECTION 4: MEMBERSHIP OPERATIONS & AUTOMATED EXPIRY ENGINE */}
      {showLifecycleAutomation && (
      <section aria-labelledby="membership-operations-heading" className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3
              id="membership-operations-heading"
              className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2"
            >
              <BellRing className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
              <span>Section 4 &middot; Membership Operations &amp; Expiry Automation</span>
            </h3>
            <p className="text-[11px] text-[#A3A3A3] mt-0.5">
              Payment-linked assignment and renewals, upcoming/expired review shortcuts, and automated server expiry schedule.
            </p>
          </div>
        </div>

        {/* Action Cards Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 text-xs">
          <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 flex flex-col justify-between space-y-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
                Payment-Backed Assignment
              </p>
              <h4 className="text-[13px] font-semibold tracking-tight text-white mt-1">Assign Membership Plan</h4>
              <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                Links a member to an active tier only with verified payment or a pending checkout order awaiting verification.
              </p>
            </div>
            {canCollectOrVerifyPayments && onRecordPayment ? (
              <button
                type="button"
                onClick={() => openAssignRenewModal('assign')}
                className="w-full h-9 rounded-lg bg-[#DC2626] text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer"
              >
                Assign Membership
              </button>
            ) : (
              <span className="text-[11px] text-[#737373]">Requires payment verification permission</span>
            )}
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 flex flex-col justify-between space-y-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
                Preserves Remaining Days
              </p>
              <h4 className="text-[13px] font-semibold tracking-tight text-white mt-1">Renew Active / Expired Pass</h4>
              <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                Extends from current expiry if active, or starts today if expired, synchronized with verified payment records.
              </p>
            </div>
            {canCollectOrVerifyPayments && onRecordPayment ? (
              <button
                type="button"
                onClick={() => openAssignRenewModal('renew')}
                className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#181818] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] hover:border-[#4A4A4A] hover:text-white transition-colors cursor-pointer"
              >
                Renew Membership
              </button>
            ) : (
              <span className="text-[11px] text-[#737373]">Requires payment verification permission</span>
            )}
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 flex flex-col justify-between space-y-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
                Renewal Follow-Ups
              </p>
              <h4 className="text-[13px] font-semibold tracking-tight text-white mt-1">Review Expiring &amp; Expired</h4>
              <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                {overviewStats.expiringCount} expiring soon and {overviewStats.expiredCount} expired passes needing renewal outreach.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMemberFilter('expiring_soon')}
                className="h-9 rounded-lg border border-[#2E2E2E] bg-[#181818] font-semibold uppercase tracking-[0.06em] text-[11px] text-[#E5E5E5] hover:border-[#4A4A4A] hover:text-white transition-colors cursor-pointer"
              >
                Expiring ({overviewStats.expiringCount})
              </button>
              <button
                type="button"
                onClick={() => setMemberFilter('expired')}
                className="h-9 rounded-lg border border-[#2E2E2E] bg-[#181818] font-semibold uppercase tracking-[0.06em] text-[11px] text-[#E5E5E5] hover:border-[#4A4A4A] hover:text-white transition-colors cursor-pointer"
              >
                Expired ({overviewStats.expiredCount})
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 flex flex-col justify-between space-y-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
                Governance &amp; Audit
              </p>
              <h4 className="text-[13px] font-semibold tracking-tight text-white mt-1">Suspend &amp; Audit Corrections</h4>
              <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                {canManageLifecycle
                  ? 'Use Suspend, Reactivate, or Correct buttons on any member row above (mandatory audit reason logged).'
                  : 'Read-only view: Management permission is required for manual overrides or suspensions.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMemberFilter('suspended')}
              className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#181818] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] hover:border-[#4A4A4A] hover:text-white transition-colors cursor-pointer"
            >
              View Suspended ({overviewStats.suspendedCount})
            </button>
          </div>
        </div>

        {/* Automated Expiry Config Form */}
        <form
          onSubmit={handleSaveRulesSubmit}
          className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs items-end border-t border-[#242424] pt-4"
        >
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
              Gym Timezone
            </label>
            <CustomSelect
              value={timezoneInput}
              onChange={setTimezoneInput}
              disabled={!canManageLifecycle}
              ariaLabel="Gym timezone"
              placement="up"
              options={[
                { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST)' },
                { value: 'UTC', label: 'UTC' },
                { value: 'Asia/Dubai', label: 'Asia/Dubai (GST)' },
                { value: 'Europe/London', label: 'Europe/London' },
                { value: 'America/New_York', label: 'America/New_York' },
              ]}
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
              Expiring Soon Window (Days)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              disabled={!canManageLifecycle}
              value={expiringSoonDaysInput}
              onChange={(e) => setExpiringSoonDaysInput(Number(e.target.value))}
              className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white tabular-nums focus:border-[#DC2626] focus:outline-none disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
              In-App Reminder Days
            </label>
            <input
              type="text"
              disabled={!canManageLifecycle}
              value={reminderDaysInput}
              onChange={(e) => setReminderDaysInput(e.target.value)}
              placeholder="7, 3, 0"
              className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none disabled:opacity-60"
            />
          </div>
          {canManageLifecycle && onSaveLifecycleConfig && (
            <button
              type="submit"
              disabled={configBusy}
              className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer disabled:opacity-50"
            >
              {configBusy ? 'Saving...' : 'Save Expiry Rules'}
            </button>
          )}
        </form>

        {/* Lifecycle Audit Trail */}
        {(lifecycleState?.history || []).length > 0 && (
          <div className="border-t border-[#303030] pt-4 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>Recent Automated &amp; Staff Membership Audit Trail</span>
            </p>
            <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010] max-h-64 overflow-y-auto">
              {(lifecycleState?.history || []).slice(0, 10).map((h) => (
                <div
                  key={h.historyId}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div>
                    <span className="text-white">
                      <strong>{h.memberName}</strong> &middot;{' '}
                      <span className="text-[#EF4444] font-semibold">
                        {h.event.replace('_', ' ').toUpperCase()}
                      </span>{' '}
                      ({h.nextStatus.replace('_', ' ')})
                    </span>
                    {(h.reason || h.performedByName) && (
                      <p className="text-[10px] text-[#A3A3A3] mt-0.5">
                        {h.performedByName ? `By ${h.performedByName} · ` : ''}
                        {h.reason}
                      </p>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-[#A3A3A3]">
                    {new Date(h.timestampIso).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      )}

      {/* =========================================================================
          MODAL 1: CREATE / EDIT MEMBERSHIP PLAN
      ========================================================================== */}
      <AnimatePresence>
      {planModalOpen && (
        <motion.div
          key="plan-modal-backdrop"
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPlanModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            key="plan-modal-dialog"
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={
              shouldReduceMotion ? { duration: 0 } : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
            }
            className="w-full max-w-2xl rounded-xl border border-[#2A2A2A] bg-[#161616] shadow-2xl overflow-hidden my-auto"
          >
            <div className="flex items-center justify-between border-b border-[#242424] bg-[#121212] px-6 py-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                {editingExistingPlan ? 'Edit Membership Plan' : 'Create Membership Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                className="text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handlePlanSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              {planError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-3 text-[#FCA5A5] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" />
                  <span>{planError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Plan Name <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={tierName}
                    onChange={(e) => setTierName(e.target.value)}
                    placeholder="e.g. Quarterly Transformation Pass"
                    className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Category
                  </label>
                  <CustomSelect
                    value={category}
                    onChange={(val) => setCategory(val as 'individual' | 'group')}
                    ariaLabel="Plan category"
                    options={[
                      { value: 'individual', label: 'Individual' },
                      { value: 'group', label: 'Couple / Group' },
                    ]}
                  />
                </div>
              </div>

              {/* Duration Presets + Custom Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Duration Preset
                  </label>
                  <CustomSelect
                    value={durationPreset}
                    onChange={(val) => handleDurationPresetChange(val as DurationPreset)}
                    ariaLabel="Duration preset"
                    options={DURATION_PRESETS.map((preset) => ({
                      value: preset.id,
                      label: preset.label,
                    }))}
                  />
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Duration Label <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={durationLabel}
                    onChange={(e) => setDurationLabel(e.target.value)}
                    placeholder="e.g. 6 Months / Half-Yearly"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Validity (Days) <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={3650}
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white tabular-nums"
                  />
                </div>
              </div>

              {/* Pricing (never hardcoded) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Price (INR) <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={amountInr}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setAmountInr(raw);
                      if (raw !== '' && Number.isFinite(Number(raw))) {
                        setPriceDisplay(formatInr(Number(raw)));
                      }
                    }}
                    placeholder="Enter custom price e.g. 3499"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Display Price Label <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={priceDisplay}
                    onChange={(e) => setPriceDisplay(e.target.value)}
                    placeholder="e.g. ₹3,499"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Plan Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe who this membership tier is designed for..."
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>

              {/* Included Benefits Editor */}
              <div className="space-y-2">
                <label className="block font-semibold uppercase text-[#B8B8B8]">
                  Included Benefits ({featuresList.length}/20)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newBenefitText}
                    onChange={(e) => setNewBenefitText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddBenefit();
                      }
                    }}
                    placeholder="Add benefit e.g. Full Olympic weights & cardio access"
                    className="flex-1 h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddBenefit}
                    className="h-9 rounded-lg border border-[#303030] bg-[#191919] px-3 font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="space-y-1.5">
                  {featuresList.map((feat, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#303030] bg-[#101010] px-3 py-1.5"
                    >
                      <span className="text-[#E5E5E5]">{feat}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFeaturesList((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                        title="Remove benefit"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Applicable Conditions */}
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Applicable Conditions (Optional)
                </label>
                <input
                  type="text"
                  value={applicableConditions}
                  onChange={(e) => setApplicableConditions(e.target.value)}
                  placeholder="e.g. Non-transferable · Includes scheduled steam bath days · ID verification required"
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>

              <div className="space-y-2 rounded-lg border border-[#303030] bg-[#101010] p-3">
                <label className="flex items-center gap-2.5 text-[#D4D4D4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ladiesRestrictedTiming}
                    onChange={(e) => setLadiesRestrictedTiming(e.target.checked)}
                    className="accent-[#DC2626]"
                  />
                  <span>Restrict access to Ladies-Only Afternoon Timing</span>
                </label>

                {ladiesRestrictedTiming && (
                  <input
                    type="text"
                    value={restrictedWindowLabel}
                    onChange={(e) => setRestrictedWindowLabel(e.target.value)}
                    placeholder="12:00 PM – 3:00 PM Afternoon Batch"
                    className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                  />
                )}

                <label className="flex items-center gap-2.5 text-[#D4D4D4] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={activeFlag}
                    onChange={(e) => setActiveFlag(e.target.checked)}
                    className="accent-[#DC2626]"
                  />
                  <span>Active plan available for new assignments &amp; signups</span>
                </label>

                <label className="flex items-center gap-2.5 text-[#D4D4D4] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={publicVisibleFlag}
                    onChange={(e) => setPublicVisibleFlag(e.target.checked)}
                    className="accent-[#DC2626]"
                  />
                  <span>Show on public website (/ &amp; /membership pages)</span>
                </label>

                <div className="pt-2 flex items-center gap-3">
                  <label className="font-semibold uppercase text-[#B8B8B8]">
                    Display Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={sortOrderInput}
                    onChange={(e) => setSortOrderInput(e.target.value)}
                    className="w-24 h-8 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#303030]">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {savingPlan ? 'Saving...' : 'Save Plan'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Confirm Plan Deletion Dialog (Owner Only, Unreferenced Plans) */}
      <AnimatePresence>
      {planToDelete && (
        <motion.div
          key="plan-delete-backdrop"
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPlanToDelete(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
        >
          <motion.div
            key="plan-delete-dialog"
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={
              shouldReduceMotion ? { duration: 0 } : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
            }
            className="w-full max-w-md rounded-xl border border-[#3E1A1E] bg-[#120A0B] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2A0E13] text-[#EF4444]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  Delete Membership Plan?
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Permanent removal for unreferenced tier
                </p>
              </div>
            </div>
            <p className="text-xs text-[#D4D4D4] leading-relaxed">
              Remove <strong className="text-white">{planToDelete.tierName}</strong> ({planToDelete.priceDisplay}) from the membership catalog? This action removes it from both staff catalog and website plans.
            </p>
            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#251014]">
              <button
                type="button"
                onClick={() => setPlanToDelete(null)}
                disabled={planDeleteBusy}
                className="h-10 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeletePlan()}
                disabled={planDeleteBusy}
                className="h-10 rounded-lg bg-[#DC2626] px-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {planDeleteBusy ? 'Deleting...' : 'Delete Plan'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* =========================================================================
          MODAL 2: ASSIGN / RENEW MEMBERSHIP (STRICTLY PAYMENT-CONNECTED)
      ========================================================================== */}
      <AnimatePresence>
        {assignRenewModalOpen && (
          <motion.div
            key="assign-renew-backdrop"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setAssignRenewModalOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              key="assign-renew-dialog"
              role="dialog"
              aria-modal="true"
              initial={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.96, y: 12 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              }
              className="w-full max-w-lg rounded-2xl border border-[#2A2A2A] bg-[#161616] shadow-2xl shadow-black/70 my-auto font-sans"
            >
            <div className="flex items-center justify-between rounded-t-2xl border-b border-[#262626] bg-[#121212] px-5 py-3.5">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                {assignRenewMode === 'renew' ? 'Renew Member Membership' : 'Assign Membership Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setAssignRenewModalOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleAssignRenewSubmit} className="p-5 space-y-3.5 text-xs">
              {opError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] px-3 py-2 text-[#FCA5A5] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" strokeWidth={1.75} />
                  <span>{opError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                  Select Member <span className="text-[#EF4444]">*</span>
                </label>
                <CustomSelect
                  value={opMemberUid}
                  onChange={setOpMemberUid}
                  size="sm"
                  className="w-full"
                  placeholder={enrichedMembers.length === 0 ? 'No members available' : 'Select a member...'}
                  ariaLabel="Select member"
                  options={enrichedMembers.map((r) => ({
                    value: r.member.uid,
                    label: `${r.member.displayName} (${formatMembershipStatusLabel(r.authoritativeStatus)}${
                      r.member.expiryDateIso ? ` · Exp ${r.member.expiryDateIso}` : ''
                    })`,
                  }))}
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                  Select Active Plan <span className="text-[#EF4444]">*</span>
                </label>
                <CustomSelect
                  value={opPlanId}
                  onChange={(nextId) => {
                    setOpPlanId(nextId);
                    const nextPlan = combinedPlans.find((p) => p.planId === nextId);
                    if (nextPlan) setOpAmountOverride(String(nextPlan.amountInr));
                  }}
                  size="sm"
                  className="w-full"
                  placeholder="Select an active plan..."
                  ariaLabel="Select active plan"
                  options={activeCatalogPlans.map((p) => ({
                    value: p.planId,
                    label: `${p.tierName} — ${p.durationLabel} (${p.priceDisplay})`,
                  }))}
                />
              </div>

              {(assignRenewMode === 'assign' || previewWindow) && (
                <div className={`grid grid-cols-1 gap-3 ${assignRenewMode === 'assign' && previewWindow ? 'sm:grid-cols-2' : ''}`}>
                  {assignRenewMode === 'assign' && (
                    <div className="min-w-0">
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                        Start Date
                      </label>
                      <CustomDatePicker
                        value={opStartDate}
                        onChange={setOpStartDate}
                        ariaLabel="Select start date"
                      />
                    </div>
                  )}

                  {previewWindow && (
                    <div className="min-w-0">
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                        Validity Window
                      </label>
                      <div className="h-9 rounded-lg border border-[#262626] bg-[#121212] px-3 flex items-center gap-2 text-xs font-medium text-white tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
                        <span className="truncate">
                          {previewWindow.startDateIso} &rarr; {previewWindow.expiryDateIso}
                        </span>
                      </div>
                      {previewWindow.preservedRemainingDays && (
                        <p className="mt-1 text-[11px] text-[#6EE7B7]">
                          Existing active days preserved and extended cleanly.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-[#262626] bg-[#121212] p-3.5 space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#EF4444]">
                  Payment Verification Requirement
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      {
                        value: 'verified' as const,
                        title: 'Payment Verified Now',
                        desc: 'Activates membership & marks paid.',
                      },
                      {
                        value: 'pending_verification' as const,
                        title: 'Pending Payment Order',
                        desc: 'Awaiting dues until confirmed.',
                      },
                    ]
                  ).map((mode) => {
                    const selected = opPaymentMode === mode.value;
                    return (
                      <button
                        key={mode.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setOpPaymentMode(mode.value)}
                        className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer flex items-start gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/50 ${
                          selected
                            ? 'border-[#DC2626] bg-[#DC2626]/10 text-white'
                            : 'border-[#2A2A2A] bg-[#161616] text-[#A3A3A3] hover:border-[#3A3A3A] hover:text-white'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            selected ? 'border-[#EF4444]' : 'border-[#4A4A4A]'
                          }`}
                        >
                          {selected && <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />}
                        </span>
                        <span className="min-w-0">
                          <span className={`block text-xs font-semibold ${selected ? 'text-white' : 'text-[#D4D4D4]'}`}>
                            {mode.title}
                          </span>
                          <span className="block text-[11px] text-[#8A8A8A] mt-0.5 leading-snug">
                            {mode.desc}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Payment Method
                    </label>
                    <CustomSelect
                      value={opPaymentMethod}
                      onChange={(val) =>
                        setOpPaymentMethod(val as 'upi' | 'front_desk' | 'card')
                      }
                      ariaLabel="Select payment method"
                      className="w-full"
                      options={[
                        { value: 'upi', label: 'UPI / QR' },
                        { value: 'front_desk', label: 'Front Desk Cash / POS' },
                        { value: 'card', label: 'POS Card Terminal' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Collected Amount (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={opAmountOverride}
                      onChange={(e) => setOpAmountOverride(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white focus:outline-none focus:border-[#DC2626] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setAssignRenewModalOpen(false)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] hover:border-[#444444] hover:text-white px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={opBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {opBusy
                    ? 'Processing...'
                    : opPaymentMode === 'verified'
                    ? 'Confirm Payment & Activate'
                    : 'Create Pending Order'}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =========================================================================
          MODAL 3: SUSPEND / REACTIVATE MEMBERSHIP (AUDIT REASON REQUIRED)
      ========================================================================== */}
      {statusModalMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                {statusModalAction === 'reinstate'
                  ? 'Reactivate Membership'
                  : statusModalAction === 'cancel'
                  ? 'Cancel Membership'
                  : 'Suspend Membership'}
              </h3>
              <button
                type="button"
                onClick={() => setStatusModalMember(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleStatusModalSubmit} className="space-y-3.5">
              {statusModalError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-2.5 text-[#FCA5A5]">
                  {statusModalError}
                </div>
              )}

              <p className="text-[#D4D4D4]">
                Member: <strong className="text-white">{statusModalMember.displayName}</strong> (
                {statusModalMember.planName})
              </p>

              {statusModalAction !== 'reinstate' && (
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Action</label>
                  <select
                    value={statusModalAction}
                    onChange={(e) =>
                      setStatusModalAction(e.target.value as 'suspend' | 'cancel')
                    }
                    className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    <option value="suspend">Suspend Temporarily</option>
                    <option value="cancel">Cancel Membership</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Mandatory Audit Reason <span className="text-[#EF4444]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={statusModalReason}
                  onChange={(e) => setStatusModalReason(e.target.value)}
                  placeholder="Provide reason logged in membership audit trail..."
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStatusModalMember(null)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={statusModalBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {statusModalBusy ? 'Updating...' : 'Confirm Status Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 4: MANUAL CORRECTION WITH MANDATORY AUDIT REASON
      ========================================================================== */}
      {correctModalMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Correct Membership Details
              </h3>
              <button
                type="button"
                onClick={() => setCorrectModalMember(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCorrectSubmit} className="space-y-3.5">
              {correctError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-2.5 text-[#FCA5A5]">
                  {correctError}
                </div>
              )}

              <p className="text-[#D4D4D4]">
                Correcting record for <strong className="text-white">{correctModalMember.displayName}</strong>
              </p>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Plan</label>
                <select
                  value={correctPlanId}
                  onChange={(e) => setCorrectPlanId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                >
                  {combinedPlans.map((p) => (
                    <option key={p.planId} value={p.planId}>
                      {p.tierName} ({p.durationLabel} · {p.priceDisplay})
                      {!p.active ? ' [Archived]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={correctStartDate}
                    onChange={(e) => setCorrectStartDate(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Expiry Date <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={correctExpiryDate}
                    onChange={(e) => setCorrectExpiryDate(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Mandatory Audit Reason <span className="text-[#EF4444]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={correctReason}
                  onChange={(e) => setCorrectReason(e.target.value)}
                  placeholder="Explain why dates or plan tier are being corrected (saved to audit history)..."
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#303030]">
                <button
                  type="button"
                  onClick={() => setCorrectModalMember(null)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={correctBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {correctBusy ? 'Saving...' : 'Save Audited Correction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 5: RENEWAL FOLLOW-UP LOG MODAL WITH COMPLETE TIMELINE & WHATSAPP
      ========================================================================== */}
      {followUpModalEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Log Renewal Follow-Up
              </h3>
              <button
                type="button"
                onClick={() => setFollowUpModalEntry(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Member Info Strip */}
            <div className="rounded-xl border border-[#303030] bg-[#101010] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold text-white text-sm">
                    {followUpModalEntry.member.displayName}
                  </p>
                  <p className="text-[11px] text-[#A3A3A3]">
                    {followUpModalEntry.planName} &middot; Exp:{' '}
                    {followUpModalEntry.member.expiryDateIso || '—'}
                  </p>
                </div>
                {followUpModalEntry.balanceSummary.remainingBalanceInr > 0 && (
                  <span className="rounded border border-[#593D10] bg-[#211808] px-2 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                    Balance Due: {formatInr(followUpModalEntry.balanceSummary.remainingBalanceInr)}
                  </span>
                )}
              </div>

              {/* Quick Communication Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#303030]">
                {followUpModalEntry.member.phone && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          followUpModalEntry.balanceSummary.remainingBalanceInr > 0 &&
                          (!followUpModalEntry.expiryDateIso || followUpModalEntry.isExpired)
                        ) {
                          handleOpenBalanceWhatsApp(followUpModalEntry);
                        } else {
                          handleOpenExpiryWhatsApp(followUpModalEntry);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#164E35] bg-[#0B2218] px-3 py-1.5 text-[11px] font-semibold text-[#6EE7B7] hover:bg-[#103324] cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Send WhatsApp Reminder</span>
                    </button>
                    <a
                      href={`tel:${followUpModalEntry.member.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold text-white hover:border-[#EF4444] cursor-pointer"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#EF4444]" />
                      <span>Call {followUpModalEntry.member.phone}</span>
                    </a>
                  </>
                )}
              </div>
            </div>

            {/* Follow-up Form */}
            <form onSubmit={handleFollowUpSubmit} className="space-y-3.5">
              {followUpError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-2.5 text-[#FCA5A5]">
                  {followUpError}
                </div>
              )}

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Call / Contact Outcome <span className="text-[#EF4444]">*</span>
                </label>
                <select
                  value={followUpOutcome}
                  onChange={(e) =>
                    setFollowUpOutcome(e.target.value as RenewalFollowUpOutcome)
                  }
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                >
                  <option value="called">Called &middot; General Check-In</option>
                  <option value="no_answer">No Answer / Ringing</option>
                  <option value="interested">Interested in Renewal</option>
                  <option value="promised_to_renew">Promised to Renew</option>
                  <option value="renewed">Renewed / Payment Received</option>
                  <option value="not_interested">Not Interested</option>
                  <option value="dropped">Dropped / Discontinued Gym</option>
                </select>
              </div>

              {followUpOutcome === 'promised_to_renew' && (
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Promised Renewal Date <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={followUpPromisedDate}
                    onChange={(e) => setFollowUpPromisedDate(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Next Follow-Up Call Date
                </label>
                <input
                  type="date"
                  value={followUpNextDate}
                  onChange={(e) => setFollowUpNextDate(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Staff Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={followUpNote}
                  onChange={(e) => setFollowUpNote(e.target.value)}
                  placeholder="Record member's response, discount questions, or callback time..."
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-2.5 text-white placeholder:text-[#737373]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#303030]">
                <button
                  type="button"
                  onClick={() => setFollowUpModalEntry(null)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={followUpBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {followUpBusy ? 'Saving...' : 'Save Follow-Up'}
                </button>
              </div>
            </form>

            {/* Follow-Up History Timeline */}
            <div className="pt-3 border-t border-[#303030] space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Follow-Up History ({followUpModalEntry.followUpHistory.length})
              </p>
              {followUpModalEntry.followUpHistory.length === 0 ? (
                <p className="text-[11px] text-[#A3A3A3] italic">
                  No prior follow-up calls recorded for this member.
                </p>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {followUpModalEntry.followUpHistory.map((h: RenewalFollowUpRecord) => (
                    <div
                      key={h.followUpId}
                      className="rounded-lg border border-[#303030] bg-[#101010] p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <span
                          className={`rounded border px-1.5 py-0.2 text-[9px] font-bold uppercase ${getRenewalOutcomeBadgeClass(
                            h.outcome
                          )}`}
                        >
                          {formatRenewalOutcomeLabel(h.outcome)}
                        </span>
                        <span className="text-[10px] text-[#A3A3A3] font-mono">
                          {new Date(h.followedUpAtIso).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#C4C4C4]">
                        Recorded by{' '}
                        <strong className="text-white">{h.staffName}</strong> ({h.staffRole})
                      </p>
                      {h.promisedDateIso && (
                        <p className="text-[10px] text-[#FCD34D]">
                          Promised renewal by: {h.promisedDateIso}
                        </p>
                      )}
                      {h.nextFollowUpDateIso && (
                        <p className="text-[10px] text-[#93C5FD]">
                          Scheduled next call: {h.nextFollowUpDateIso}
                        </p>
                      )}
                      {h.note && (
                        <p className="text-[10px] text-[#A3A3A3] italic bg-[#181818] p-1.5 rounded">
                          &ldquo;{h.note}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 6: COLLECT PENDING BALANCE DUE (UNIFIED PAYMENT SERVICE)
      ========================================================================== */}
      {balanceModalEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#FCD34D]">
                  UNIFIED PAYMENT SERVICE
                </p>
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  Collect Pending Balance
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBalanceModalEntry(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Financial Breakdown */}
            <div className="rounded-xl border border-[#3B2908] bg-[#1F1708] p-4 space-y-2">
              <p className="font-semibold text-white">
                Member: {balanceModalEntry.member.displayName}
              </p>
              <div className="grid grid-cols-3 gap-2 text-center pt-1 font-mono text-[11px]">
                <div className="rounded border border-[#2E2007] bg-[#140E04] p-2">
                  <p className="text-[#A3A3A3] text-[10px]">Total Plan Fee</p>
                  <p className="text-white font-bold">
                    {formatInr(balanceModalEntry.balanceSummary.totalFeeInr)}
                  </p>
                </div>
                <div className="rounded border border-[#164E35] bg-[#0B2218] p-2">
                  <p className="text-[#A3A3A3] text-[10px]">Amount Paid</p>
                  <p className="text-[#6EE7B7] font-bold">
                    {formatInr(balanceModalEntry.balanceSummary.amountPaidInr)}
                  </p>
                </div>
                <div className="rounded border border-[#593D10] bg-[#2E2007] p-2">
                  <p className="text-[#A3A3A3] text-[10px]">Balance Due</p>
                  <p className="text-[#FCD34D] font-bold">
                    {formatInr(balanceModalEntry.balanceSummary.remainingBalanceInr)}
                  </p>
                </div>
              </div>
              <p className="text-[10px] text-[#A3A3A3] pt-1">
                Note: Balance collection reduces outstanding dues without altering the member&apos;s active membership validity dates.
              </p>
            </div>

            <form onSubmit={handleBalanceCollectSubmit} className="space-y-3.5">
              {balanceCollectError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-2.5 text-[#FCA5A5]">
                  {balanceCollectError}
                </div>
              )}

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Collection Amount (INR) <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={balanceCollectAmount}
                  onChange={(e) => setBalanceCollectAmount(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 font-mono text-base font-bold text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Payment Method <span className="text-[#EF4444]">*</span>
                </label>
                <select
                  value={balancePaymentMethod}
                  onChange={(e) =>
                    setBalancePaymentMethod(
                      e.target.value as 'front_desk' | 'upi' | 'card'
                    )
                  }
                  className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                >
                  <option value="front_desk">Front Desk Cash / POS</option>
                  <option value="upi">UPI / QR Code</option>
                  <option value="card">POS Card Terminal</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#303030]">
                <button
                  type="button"
                  onClick={() => setBalanceModalEntry(null)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={balanceCollectBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {balanceCollectBusy ? 'Recording...' : 'Confirm Balance Collection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WhatsApp Click-to-Chat Message Review Modal */}
      <WhatsAppMessageModal
        isOpen={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        recipientName={waRecipientName}
        recipientPhone={waRecipientPhone}
        defaultMessage={waDefaultMessage}
        title={waModalTitle}
        categoryBadge={waCategoryBadge}
      />
    </div>
  );
};
