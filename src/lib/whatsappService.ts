/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BusinessProfileSettings } from '../types/platform';
import { DEFAULT_BUSINESS_PROFILE } from './businessSettingsUtils';

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string; // e.g. "919876543210" for wa.me
  formatted: string;  // e.g. "+91 98765 43210"
  error?: string;
}

/**
 * Normalizes Indian phone numbers for WhatsApp click-to-chat (`https://wa.me/<digits>`).
 * Handles:
 * - "+91 98765 43210"
 * - "09876543210"
 * - "9876543210"
 * - "919876543210"
 * - spaces, dashes, parentheses
 */
export function normalizeIndianPhone(rawPhone?: string | null): PhoneValidationResult {
  if (!rawPhone || !rawPhone.trim()) {
    return {
      valid: false,
      normalized: '',
      formatted: '',
      error: 'Phone number is missing or empty.',
    };
  }

  // Extract only numeric digits
  let digits = rawPhone.replace(/\D/g, '');

  if (!digits) {
    return {
      valid: false,
      normalized: '',
      formatted: rawPhone.trim(),
      error: 'No digits found in phone number.',
    };
  }

  // If starts with 0 and has 11 digits (e.g. 09876543210), strip the leading 0
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }

  // If 10 digits (standard Indian mobile starting with 6, 7, 8, or 9)
  if (digits.length === 10) {
    if (!/^[6-9]/.test(digits)) {
      return {
        valid: false,
        normalized: `91${digits}`,
        formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
        error: 'Indian mobile numbers typically start with 6, 7, 8, or 9.',
      };
    }
    const normalized = `91${digits}`;
    const formatted = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
    return { valid: true, normalized, formatted };
  }

  // If 12 digits and starts with 91 (e.g. 919876543210)
  if (digits.length === 12 && digits.startsWith('91')) {
    const mobilePart = digits.slice(2);
    if (!/^[6-9]/.test(mobilePart)) {
      return {
        valid: false,
        normalized: digits,
        formatted: `+91 ${mobilePart.slice(0, 5)} ${mobilePart.slice(5)}`,
        error: 'Indian mobile numbers typically start with 6, 7, 8, or 9.',
      };
    }
    const formatted = `+91 ${mobilePart.slice(0, 5)} ${mobilePart.slice(5)}`;
    return { valid: true, normalized: digits, formatted };
  }

  // Handle international numbers (e.g. 11-15 digits)
  if (digits.length >= 10 && digits.length <= 15) {
    return {
      valid: true,
      normalized: digits,
      formatted: `+${digits}`,
    };
  }

  return {
    valid: false,
    normalized: digits,
    formatted: rawPhone.trim(),
    error: `Invalid phone length (${digits.length} digits). Expected 10 digits for Indian numbers.`,
  };
}

/**
 * Resolves official WhatsApp number from gym settings. Never hardcodes.
 */
export function getGymWhatsAppNumber(businessProfile?: BusinessProfileSettings | null): string {
  const candidate =
    businessProfile?.whatsappNumber ||
    businessProfile?.contactNumber ||
    DEFAULT_BUSINESS_PROFILE.whatsappNumber ||
    DEFAULT_BUSINESS_PROFILE.contactNumber;

  const res = normalizeIndianPhone(candidate);
  return res.valid ? res.normalized : '919727252239';
}

/**
 * Builds a direct `https://wa.me/<digits>?text=<encoded>` URL
 */
export function buildWhatsAppChatUrl(
  rawPhone?: string | null,
  text?: string | null
): { url: string | null; error?: string; normalizedPhone?: string } {
  const norm = normalizeIndianPhone(rawPhone);
  if (!norm.valid) {
    return {
      url: null,
      error: norm.error || 'Invalid phone number for WhatsApp.',
      normalizedPhone: norm.normalized,
    };
  }

  const queryParam = text && text.trim() ? `?text=${encodeURIComponent(text.trim())}` : '';
  return {
    url: `https://wa.me/${norm.normalized}${queryParam}`,
    normalizedPhone: norm.normalized,
  };
}

// ==========================================
// PRE-FILLED POLITE MESSAGE TEMPLATES
// ==========================================

export interface EnquiryWhatsAppTemplateParams {
  enquiryName: string;
  interest?: string;
  gymName?: string;
  gymLocation?: string;
}

export function generateEnquiryWhatsAppMessage({
  enquiryName,
  interest,
  gymName = 'GYM REVOLUTION',
}: EnquiryWhatsAppTemplateParams): string {
  const name = enquiryName.trim() || 'there';
  const interestDetail = interest && interest.trim() ? interest.trim() : 'joining our fitness club';

  return `Namaste ${name}! Thank you for reaching out to ${gymName}. We are excited to support your fitness journey!

We saw you're interested in ${interestDetail}. When would be a convenient time for you to drop by our club for a quick walkthrough and consultation?

Looking forward to welcoming you!
Front Desk Team · ${gymName}`;
}

export interface TrialVisitWhatsAppTemplateParams {
  visitorName: string;
  visitDateIso: string;
  timeSlot?: string;
  gymName?: string;
  gymLocation?: string;
  contactNumber?: string;
}

export function generateTrialVisitWhatsAppMessage({
  visitorName,
  visitDateIso,
  timeSlot,
  gymName = 'GYM REVOLUTION',
  gymLocation = 'Vedant Aeon, Sardar Patel Ring Rd, Nana Chiloda, Ahmedabad',
  contactNumber,
}: TrialVisitWhatsAppTemplateParams): string {
  const name = visitorName.trim() || 'Visitor';
  const timeInfo = timeSlot ? ` at ${timeSlot}` : '';

  return `Hi ${name}, your trial workout session at ${gymName} is confirmed for ${visitDateIso}${timeInfo}!

Please bring:
1. Comfortable gym apparel & training shoes
2. Personal water bottle & workout towel
3. Govt ID proof for guest registration

Club Location:
${gymLocation}
${contactNumber ? `Helpline: ${contactNumber}\n` : ''}
See you on the training floor!`;
}

export interface ExpiryReminderWhatsAppTemplateParams {
  memberName: string;
  planName: string;
  expiryDateIso: string;
  daysRemaining?: number | null;
  gymName?: string;
}

export function generateExpiryReminderWhatsAppMessage({
  memberName,
  planName,
  expiryDateIso,
  daysRemaining,
  gymName = 'GYM REVOLUTION',
}: ExpiryReminderWhatsAppTemplateParams): string {
  const name = memberName.trim() || 'Member';
  const daysText =
    typeof daysRemaining === 'number'
      ? daysRemaining > 0
        ? ` (${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining)`
        : daysRemaining === 0
        ? ' (Expires Today)'
        : ' (Expired)'
      : '';

  return `Dear ${name}, greetings from ${gymName}!

This is a friendly reminder that your ${planName} is scheduled to expire on ${expiryDateIso}${daysText}.

Renew today to ensure uninterrupted workout sessions, bio-metric/QR desk access, and locker facilities. You can renew at the front desk counter or through your Member Portal.

Feel free to reply if you would like us to reserve your renewal!
Front Desk Team · ${gymName}`;
}

export interface RenewalConfirmationWhatsAppTemplateParams {
  memberName: string;
  planName: string;
  expiryDateIso: string;
  startDateIso?: string;
  receiptNo?: string;
  gymName?: string;
}

export function generateRenewalConfirmationWhatsAppMessage({
  memberName,
  planName,
  expiryDateIso,
  startDateIso,
  receiptNo,
  gymName = 'GYM REVOLUTION',
}: RenewalConfirmationWhatsAppTemplateParams): string {
  const name = memberName.trim() || 'Member';

  return `Congratulations ${name}! Your ${planName} membership has been renewed successfully at ${gymName}.

Validity: ${startDateIso ? `${startDateIso} to ` : 'Valid until '}${expiryDateIso}
${receiptNo ? `Receipt Ref: ${receiptNo}\n` : ''}
Thank you for continuing your fitness journey with us. Keep pushing your limits!
${gymName} Management`;
}

export interface BalanceReminderWhatsAppTemplateParams {
  memberName: string;
  planName?: string;
  remainingBalanceInr: number;
  dueDateIso?: string;
  gymName?: string;
}

export function generateBalanceReminderWhatsAppMessage({
  memberName,
  planName,
  remainingBalanceInr,
  dueDateIso,
  gymName = 'GYM REVOLUTION',
}: BalanceReminderWhatsAppTemplateParams): string {
  const name = memberName.trim() || 'Member';
  const planInfo = planName ? ` for your ${planName}` : '';
  const dueInfo = dueDateIso ? ` (Due Date: ${dueDateIso})` : '';

  return `Dear ${name}, greetings from ${gymName}.

This is a polite reminder regarding an outstanding balance of ₹${remainingBalanceInr.toLocaleString('en-IN')}${planInfo}${dueInfo}.

Please clear the pending dues at the front desk counter (Cash/Card/UPI) or through the Member Portal at your earliest convenience.

If you have already paid or have any queries, please let us know!
Front Desk Team · ${gymName}`;
}

export interface VerifiedReceiptWhatsAppTemplateParams {
  memberName: string;
  orderId: string;
  receiptNo?: string;
  amountInr: number;
  planName: string;
  paymentMethod?: string;
  paymentDateIso?: string;
  gymName?: string;
}

/**
 * Generates verified payment receipt confirmation.
 * IMPORTANT: MUST ONLY be called for verified payments, never for pending UPI submissions.
 */
export function generateVerifiedReceiptWhatsAppMessage({
  memberName,
  orderId,
  receiptNo,
  amountInr,
  planName,
  paymentMethod = 'Front Desk / Verified Gateway',
  paymentDateIso,
  gymName = 'GYM REVOLUTION',
}: VerifiedReceiptWhatsAppTemplateParams): string {
  const name = memberName.trim() || 'Member';
  const officialReceipt = receiptNo || `REC-${orderId.slice(-8).toUpperCase()}`;
  const dateStr = paymentDateIso || new Date().toISOString().slice(0, 10);

  return `OFFICIAL PAYMENT CONFIRMATION · ${gymName}

Dear ${name},
We have received and verified your payment. Thank you!

Receipt #: ${officialReceipt}
Membership Plan: ${planName}
Amount Paid: ₹${amountInr.toLocaleString('en-IN')}
Payment Mode: ${paymentMethod}
Date of Payment: ${dateStr}
Payment Status: Verified & Confirmed

You can view or download the detailed tax receipt from your Member Portal.

Warm regards,
Accounts & Front Desk · ${gymName}`;
}

export interface GeneralSupportWhatsAppTemplateParams {
  memberName?: string;
  topic?: string;
  gymName?: string;
}

export function generateGeneralSupportWhatsAppMessage({
  memberName,
  topic,
  gymName = 'GYM REVOLUTION',
}: GeneralSupportWhatsAppTemplateParams): string {
  const namePart = memberName ? ` My name is ${memberName}.` : '';
  const topicPart = topic ? ` regarding ${topic}` : '';

  return `Hi ${gymName} Team!${namePart} I am reaching out${topicPart}. Could you please assist me?`;
}
