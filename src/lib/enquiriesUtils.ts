/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DEFAULT_GYM_TIMEZONE, formatIsoDateInTimezoneClient } from './membershipLifecycleService';
import {
  EnquiryInteractionType,
  EnquiryRecord,
  EnquiryStatus,
  TrialVisitStatus,
} from '../types/platform';

export const ENQUIRY_STATUS_OPTIONS: Array<{ id: EnquiryStatus; label: string }> = [
  { id: 'new', label: 'New' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'interested', label: 'Interested' },
  { id: 'trial_scheduled', label: 'Trial Scheduled' },
  { id: 'converted', label: 'Converted' },
  { id: 'not_interested', label: 'Not Interested' },
  { id: 'closed', label: 'Closed' },
];

export const ENQUIRY_SOURCES: string[] = [
  'Walk-In',
  'Phone Call',
  'Homepage Enquiry Form',
  'Website Contact Form',
  'Website Contact Trial',
  'Website Inquiry Modal',
  'Website Trial Modal',
  'Website Pricing Modal',
  'Referral',
  'Social / Other',
];

export const ENQUIRY_INTERACTION_TYPES: Array<{ id: EnquiryInteractionType; label: string }> = [
  { id: 'call', label: 'Phone Call' },
  { id: 'in_person', label: 'Front-Desk / In-Person' },
  { id: 'message', label: 'Manual Message (WhatsApp/SMS)' },
  { id: 'email', label: 'Email' },
  { id: 'note', label: 'Internal Note' },
];

export const TRIAL_VISIT_STATUS_OPTIONS: Array<{ id: TrialVisitStatus; label: string }> = [
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'completed', label: 'Completed' },
  { id: 'no_show', label: 'No Show' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function isTerminalEnquiryStatus(status: EnquiryStatus): boolean {
  return status === 'converted' || status === 'not_interested' || status === 'closed';
}

export function isEnquiryOpen(status: EnquiryStatus): boolean {
  return !isTerminalEnquiryStatus(status);
}

export function getEnquiryStatusLabel(status: EnquiryStatus): string {
  return ENQUIRY_STATUS_OPTIONS.find((opt) => opt.id === status)?.label || status;
}

export function getEnquiryStatusBadgeClass(status: EnquiryStatus): string {
  switch (status) {
    case 'new':
      return 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]';
    case 'contacted':
      return 'border-[#1E3A8A] bg-[#0B1739] text-[#93C5FD]';
    case 'interested':
      return 'border-[#78350F] bg-[#311705] text-[#FCD34D]';
    case 'trial_scheduled':
      return 'border-[#581C87] bg-[#240B3B] text-[#D8B4FE]';
    case 'converted':
      return 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]';
    case 'not_interested':
      return 'border-[#3F3F46] bg-[#18181B] text-[#A1A1AA]';
    case 'closed':
      return 'border-[#2C2C2C] bg-[#161616] text-[#8E8E8E]';
  }
}

export function getTrialVisitBadgeClass(status: TrialVisitStatus): string {
  switch (status) {
    case 'scheduled':
      return 'border-[#581C87] bg-[#240B3B] text-[#D8B4FE]';
    case 'completed':
      return 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]';
    case 'no_show':
      return 'border-[#78350F] bg-[#311705] text-[#FCD34D]';
    case 'cancelled':
      return 'border-[#3F3F46] bg-[#18181B] text-[#A1A1AA]';
  }
}

export function normalizeEnquiryStatus(raw: unknown): EnquiryStatus {
  switch (raw) {
    case 'new':
    case 'contacted':
    case 'interested':
    case 'trial_scheduled':
    case 'converted':
    case 'not_interested':
    case 'closed':
      return raw;
    default:
      return 'new';
  }
}

export function getTodayDateIso(nowMs = Date.now(), timezone = DEFAULT_GYM_TIMEZONE): string {
  return formatIsoDateInTimezoneClient(nowMs, timezone);
}

export function isFollowUpDueToday(
  followUpDate: string | undefined,
  status: EnquiryStatus,
  nowMs = Date.now()
): boolean {
  if (!followUpDate || isTerminalEnquiryStatus(status)) return false;
  const clean = followUpDate.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  return clean === getTodayDateIso(nowMs);
}

export function isFollowUpOverdue(
  followUpDate: string | undefined,
  status: EnquiryStatus,
  nowMs = Date.now()
): boolean {
  if (!followUpDate || isTerminalEnquiryStatus(status)) return false;
  const clean = followUpDate.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  return clean < getTodayDateIso(nowMs);
}

export function isFollowUpDueOrOverdue(
  enquiry: Pick<EnquiryRecord, 'followUpDate' | 'status'>,
  nowMs = Date.now()
): boolean {
  return (
    isFollowUpDueToday(enquiry.followUpDate, enquiry.status, nowMs) ||
    isFollowUpOverdue(enquiry.followUpDate, enquiry.status, nowMs)
  );
}

export function getScheduledTrialVisits(enquiry: Pick<EnquiryRecord, 'trialVisits'>) {
  return (enquiry.trialVisits || []).filter((v) => v.status === 'scheduled');
}

export interface EnquiryOverviewMetrics {
  total: number;
  newCount: number;
  followUpsDue: number;
  followUpsDueToday: number;
  followUpsOverdue: number;
  trialVisitsScheduled: number;
  converted: number;
  unconverted: number;
}

export function computeEnquiryOverviewMetrics(
  enquiries: EnquiryRecord[],
  nowMs = Date.now()
): EnquiryOverviewMetrics {
  let newCount = 0;
  let followUpsDueToday = 0;
  let followUpsOverdue = 0;
  let trialVisitsScheduled = 0;
  let converted = 0;

  for (const enq of enquiries) {
    if (enq.status === 'new') newCount += 1;
    if (enq.status === 'converted') converted += 1;
    if (isFollowUpDueToday(enq.followUpDate, enq.status, nowMs)) followUpsDueToday += 1;
    if (isFollowUpOverdue(enq.followUpDate, enq.status, nowMs)) followUpsOverdue += 1;

    const scheduledVisits = getScheduledTrialVisits(enq);
    if (scheduledVisits.length > 0) {
      trialVisitsScheduled += scheduledVisits.length;
    } else if (enq.status === 'trial_scheduled') {
      trialVisitsScheduled += 1;
    }
  }

  return {
    total: enquiries.length,
    newCount,
    followUpsDue: followUpsDueToday + followUpsOverdue,
    followUpsDueToday,
    followUpsOverdue,
    trialVisitsScheduled,
    converted,
    unconverted: enquiries.length - converted,
  };
}

export function normalizePhoneDigits(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export interface MemberMatchCandidate {
  uid: string;
  displayName: string;
  phone: string;
  email: string;
  planName: string;
}

export function findDuplicateMemberForEnquiry<T extends MemberMatchCandidate>(
  enquiry: Pick<EnquiryRecord, 'phone' | 'email' | 'convertedMemberUid'>,
  members: T[]
): T | null {
  if (enquiry.convertedMemberUid) {
    const linked = members.find((m) => m.uid === enquiry.convertedMemberUid);
    if (linked) return linked;
  }

  const enquiryDigits = normalizePhoneDigits(enquiry.phone);
  const enquiryEmail = (enquiry.email || '').trim().toLowerCase();

  if (enquiryDigits.length >= 7) {
    const byPhone = members.find((m) => {
      const mDigits = normalizePhoneDigits(m.phone);
      return mDigits.length >= 7 && mDigits === enquiryDigits;
    });
    if (byPhone) return byPhone;
  }

  if (enquiryEmail) {
    const byEmail = members.find(
      (m) => (m.email || '').trim().toLowerCase() === enquiryEmail
    );
    if (byEmail) return byEmail;
  }

  return null;
}

export function matchPlanIdFromEnquiry(
  enquiry: Pick<EnquiryRecord, 'interestedPlanId' | 'interest'>,
  plans: Array<{ id: string; name: string }>
): string {
  if (plans.length === 0) return 'plan-annual';
  if (enquiry.interestedPlanId && plans.some((p) => p.id === enquiry.interestedPlanId)) {
    return enquiry.interestedPlanId;
  }
  const text = (enquiry.interest || '').toLowerCase();
  const matched = plans.find((p) => {
    const pName = p.name.toLowerCase();
    return text.includes(pName) || pName.includes(text);
  });
  if (matched) return matched.id;

  if (text.includes('female') || text.includes('ladies')) {
    const fem = plans.find((p) => p.name.toLowerCase().includes('female'));
    if (fem) return fem.id;
  }
  if (text.includes('couple')) {
    const coup = plans.find((p) => p.name.toLowerCase().includes('couple'));
    if (coup) return coup.id;
  }
  if (text.includes('group')) {
    const grp = plans.find((p) => p.name.toLowerCase().includes('group'));
    if (grp) return grp.id;
  }
  if (text.includes('month') && !text.includes('12') && !text.includes('3')) {
    const mon = plans.find((p) => p.name.toLowerCase().includes('monthly'));
    if (mon) return mon.id;
  }
  if (text.includes('quarter') || text.includes('3-month') || text.includes('3 month')) {
    const qtr = plans.find(
      (p) => p.name.toLowerCase().includes('quarter') || p.name.toLowerCase().includes('3-month')
    );
    if (qtr) return qtr.id;
  }
  return plans[0].id;
}
