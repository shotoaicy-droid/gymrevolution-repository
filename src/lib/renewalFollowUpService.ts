/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ManagedMembershipPlan,
  MembershipLifecycleStatus,
  MembershipOrder,
  PaymentTransactionRecord,
  RenewalFollowUpOutcome,
  RenewalFollowUpRecord,
} from '../types/platform';
import {
  computeDaysRemainingClient,
  DEFAULT_GYM_TIMEZONE,
  evaluateEffectiveMembershipStatus,
} from './membershipLifecycleService';
import { MemberDirectoryRow } from '../modules/staff/types/staffPortal';
import {
  generateBalanceReminderWhatsAppMessage,
  generateExpiryReminderWhatsAppMessage,
  normalizeIndianPhone,
} from './whatsappService';

export interface MemberBalanceSummary {
  totalFeeInr: number;
  amountPaidInr: number;
  pendingVerificationInr: number;
  remainingBalanceInr: number;
  dueDateIso?: string;
  lastPaymentDateIso?: string;
  hasPartialBalance: boolean;
}

export interface RenewalQueueEntry {
  member: MemberDirectoryRow;
  authoritativeStatus: MembershipLifecycleStatus;
  daysRemaining: number | null;
  planName: string;
  expiryDateIso?: string;
  balanceSummary: MemberBalanceSummary;
  followUpHistory: RenewalFollowUpRecord[];
  latestFollowUp: RenewalFollowUpRecord | null;
  isExpiringSoon: boolean;
  isExpired: boolean;
  isAlreadyRenewed: boolean;
  isFollowUpPending: boolean;
  isFollowUpDueToday: boolean;
  isBalanceDue: boolean;
}

export function computeMemberBalanceSummary(
  member: MemberDirectoryRow,
  orders: MembershipOrder[],
  paymentTransactions: PaymentTransactionRecord[],
  managedPlans: ManagedMembershipPlan[]
): MemberBalanceSummary {
  const memberOrders = orders.filter(
    (o) =>
      o.uid === member.uid &&
      o.status !== 'cancelled' &&
      o.status !== 'failed' &&
      o.status !== 'rejected' &&
      o.status !== 'expired'
  );
  const verifiedOrders = memberOrders.filter((o) => o.status === 'verified');
  const pendingOrders = memberOrders.filter(
    (o) =>
      o.status === 'initiated' ||
      o.status === 'awaiting_member_submission' ||
      o.status === 'pending_verification'
  );

  const matchedPlan = managedPlans.find((p) => p.planId === member.planId);
  const planDefaultFee = matchedPlan?.amountInr || (member.priceDisplay ? Number(member.priceDisplay.replace(/[^0-9]/g, '')) : 5999);

  const totalFeeInr = member.totalFeeInr ?? planDefaultFee;

  const memberPayments = paymentTransactions.filter((p) => p.uid === member.uid && p.status === 'captured');
  const amountPaidInrFromPayments = memberPayments.reduce((sum, p) => sum + (p.amountInr || 0), 0);
  const amountPaidInrFromVerifiedOrders = verifiedOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0);
  const amountPaidInr = Math.max(amountPaidInrFromPayments, amountPaidInrFromVerifiedOrders);

  const pendingVerificationInr = pendingOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0);
  const remainingBalanceInr = Math.max(0, totalFeeInr - amountPaidInr);
  const hasPartialBalance = remainingBalanceInr > 0 && amountPaidInr > 0 && member.membershipStatus !== 'expired';

  const lastPayment = memberPayments[0] || verifiedOrders[0];
  const lastPaymentDateIso = lastPayment?.paymentDateIso || lastPayment?.createdAtIso?.slice(0, 10);
  const dueDateIso = member.dueDateIso || member.expiryDateIso;

  return {
    totalFeeInr,
    amountPaidInr,
    pendingVerificationInr,
    remainingBalanceInr,
    dueDateIso,
    lastPaymentDateIso,
    hasPartialBalance,
  };
}

export function classifyRenewalQueueEntry(
  member: MemberDirectoryRow,
  orders: MembershipOrder[],
  paymentTransactions: PaymentTransactionRecord[],
  followUps: RenewalFollowUpRecord[],
  managedPlans: ManagedMembershipPlan[],
  expiringSoonDays: number = 7,
  timezone: string = DEFAULT_GYM_TIMEZONE,
  nowMs: number = Date.now()
): RenewalQueueEntry {
  const authoritativeStatus = evaluateEffectiveMembershipStatus({
    rawStatus: member.membershipStatus,
    expiryDateIso: member.expiryDateIso,
    expiryAtMs: member.expiryAtMs,
    timezone: member.timezone || timezone,
    expiringSoonDays,
  });

  const daysRemaining = member.expiryDateIso
    ? computeDaysRemainingClient(member.expiryDateIso, member.timezone || timezone)
    : null;

  const isExpiringSoon = authoritativeStatus === 'expiring_soon' || (daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= expiringSoonDays);
  const isExpired = authoritativeStatus === 'expired' || (daysRemaining !== null && daysRemaining < 0);

  const memberFollowUps = followUps
    .filter((f) => f.uid === member.uid)
    .sort((a, b) => new Date(b.followedUpAtIso || b.createdAtIso || 0).getTime() - new Date(a.followedUpAtIso || a.createdAtIso || 0).getTime());

  const latestFollowUp = memberFollowUps[0] || null;

  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const hasValidFutureExpiry = Boolean(member.expiryDateIso && member.expiryDateIso > todayIso && authoritativeStatus === 'active');
  const isAlreadyRenewed = latestFollowUp?.outcome === 'renewed' || hasValidFutureExpiry;

  const terminalOutcomes: RenewalFollowUpOutcome[] = ['renewed', 'not_interested', 'dropped'];
  const hasTerminalOutcome = latestFollowUp ? terminalOutcomes.includes(latestFollowUp.outcome) : false;
  const isFollowUpPending = (isExpiringSoon || isExpired) && !isAlreadyRenewed && (!latestFollowUp || !hasTerminalOutcome);

  const isFollowUpDueToday = Boolean(
    latestFollowUp &&
      (latestFollowUp.nextFollowUpDateIso === todayIso || latestFollowUp.promisedDateIso === todayIso) &&
      !terminalOutcomes.includes(latestFollowUp.outcome)
  );

  const balanceSummary = computeMemberBalanceSummary(member, orders, paymentTransactions, managedPlans);
  const isBalanceDue = balanceSummary.remainingBalanceInr > 0;

  return {
    member: {
      ...member,
      membershipStatus: authoritativeStatus,
    },
    authoritativeStatus,
    daysRemaining,
    planName: member.planName || 'Standard Membership',
    expiryDateIso: member.expiryDateIso,
    balanceSummary,
    followUpHistory: memberFollowUps,
    latestFollowUp,
    isExpiringSoon,
    isExpired,
    isAlreadyRenewed,
    isFollowUpPending,
    isFollowUpDueToday,
    isBalanceDue,
  };
}

export function computeRenewalDashboardCounts(
  members: MemberDirectoryRow[],
  orders: MembershipOrder[],
  paymentTransactions: PaymentTransactionRecord[],
  followUps: RenewalFollowUpRecord[],
  managedPlans: ManagedMembershipPlan[],
  expiringSoonDays: number = 7,
  timezone: string = DEFAULT_GYM_TIMEZONE,
  nowMs: number = Date.now()
) {
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let pendingBalanceCount = 0;
  let pendingBalanceTotalInr = 0;
  let followUpsDueTodayCount = 0;

  const todayIso = new Date(nowMs).toISOString().slice(0, 10);

  members.forEach((m) => {
    const entry = classifyRenewalQueueEntry(m, orders, paymentTransactions, followUps, managedPlans, expiringSoonDays, timezone, nowMs);
    if (entry.isExpiringSoon && !entry.isAlreadyRenewed) expiringSoonCount++;
    if (entry.isExpired && !entry.isAlreadyRenewed) expiredCount++;
    if (entry.balanceSummary.remainingBalanceInr > 0) {
      pendingBalanceCount++;
      pendingBalanceTotalInr += entry.balanceSummary.remainingBalanceInr;
    }
    if (entry.isFollowUpDueToday || (entry.latestFollowUp?.nextFollowUpDateIso === todayIso)) {
      followUpsDueTodayCount++;
    }
  });

  return {
    expiringSoonCount,
    expiredCount,
    pendingBalanceCount,
    pendingBalanceTotalInr,
    followUpsDueTodayCount,
  };
}

export function buildRenewalWhatsAppUrl(
  phone?: string,
  memberName?: string,
  planName?: string,
  expiryDateIso?: string,
  remainingBalanceInr?: number,
  gymName = 'GYM REVOLUTION'
): string {
  const norm = normalizeIndianPhone(phone);
  const phoneParam = norm.valid ? norm.normalized : '919727252239';

  let text: string;
  if (remainingBalanceInr && remainingBalanceInr > 0 && !expiryDateIso) {
    text = generateBalanceReminderWhatsAppMessage({
      memberName: memberName || 'Member',
      planName,
      remainingBalanceInr,
      gymName,
    });
  } else {
    text = generateExpiryReminderWhatsAppMessage({
      memberName: memberName || 'Member',
      planName: planName || 'Gym Membership',
      expiryDateIso: expiryDateIso || 'soon',
      gymName,
    });
    if (remainingBalanceInr && remainingBalanceInr > 0) {
      text += `\n\nNote: Outstanding balance of ₹${remainingBalanceInr.toLocaleString('en-IN')} is also pending.`;
    }
  }

  return `https://wa.me/${phoneParam}?text=${encodeURIComponent(text)}`;
}

export function formatRenewalOutcomeLabel(outcome: RenewalFollowUpOutcome): string {
  switch (outcome) {
    case 'called':
      return 'Called';
    case 'no_answer':
      return 'No Answer';
    case 'interested':
      return 'Interested';
    case 'promised_to_renew':
      return 'Promised to Renew';
    case 'renewed':
      return 'Renewed';
    case 'not_interested':
      return 'Not Interested';
    case 'dropped':
      return 'Dropped';
    default:
      return outcome;
  }
}

export function getRenewalOutcomeBadgeClass(outcome: RenewalFollowUpOutcome): string {
  switch (outcome) {
    case 'renewed':
      return 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]';
    case 'promised_to_renew':
    case 'interested':
      return 'border-[#593D10] bg-[#211808] text-[#FCD34D]';
    case 'called':
    case 'no_answer':
      return 'border-[#242424] bg-[#161616] text-[#A3A3A3]';
    case 'not_interested':
    case 'dropped':
      return 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]';
    default:
      return 'border-[#262626] bg-[#111] text-white';
  }
}
