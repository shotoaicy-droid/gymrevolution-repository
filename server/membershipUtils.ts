/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MembershipLifecycleStatus =
  | 'inactive'
  | 'pending_verification'
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'suspended'
  | 'cancelled';

export interface PlanCatalogEntry {
  planId: string;
  tierName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  durationDays: number;
}

export const DEFAULT_GYM_TIMEZONE = 'Asia/Kolkata';

export const MEMBERSHIP_PLAN_CATALOG: Record<string, PlanCatalogEntry> = {
  'plan-monthly': {
    planId: 'plan-monthly',
    tierName: 'Monthly Membership',
    durationLabel: '1 Month Term',
    priceDisplay: '₹2,000',
    amountInr: 2000,
    durationDays: 30,
  },
  'plan-annual': {
    planId: 'plan-annual',
    tierName: 'Annual Membership',
    durationLabel: '365-Day Access',
    priceDisplay: '₹5,999',
    amountInr: 5999,
    durationDays: 365,
  },
  'plan-female-annual': {
    planId: 'plan-female-annual',
    tierName: 'Female Annual Offer',
    durationLabel: '12 Months',
    priceDisplay: '₹4,999',
    amountInr: 4999,
    durationDays: 365,
  },
  'plan-couple': {
    planId: 'plan-couple',
    tierName: 'Couple Membership',
    durationLabel: '12 Months · 2 Persons',
    priceDisplay: '₹10,999',
    amountInr: 10999,
    durationDays: 365,
  },
  'plan-group': {
    planId: 'plan-group',
    tierName: 'Group Membership',
    durationLabel: '12 Months · 4 Persons',
    priceDisplay: '₹19,999',
    amountInr: 19999,
    durationDays: 365,
  },
};

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function formatIsoDateInTimezone(ms: number, timezone: string): string {
  const safeTz = isValidTimezone(timezone) ? timezone : DEFAULT_GYM_TIMEZONE;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms));

  const y = parts.find((p) => p.type === 'year')?.value || '1970';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

export function getTimezoneOffsetMs(utcRefMs: number, timezone: string): number {
  const safeTz = isValidTimezone(timezone) ? timezone : DEFAULT_GYM_TIMEZONE;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcRefMs));

  const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0');
  const wallAsUtcMs = Date.UTC(
    getNum('year'),
    getNum('month') - 1,
    getNum('day'),
    getNum('hour'),
    getNum('minute'),
    getNum('second')
  );
  const roundedRefMs = Math.floor(utcRefMs / 1000) * 1000;
  return wallAsUtcMs - roundedRefMs;
}

export function isValidIsoDate(dateStr?: string): dateStr is string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function parseIsoDateToEndOfDayMs(dateIso: string, timezone: string): number {
  if (!isValidIsoDate(dateIso)) return 0;
  const [y, m, d] = dateIso.split('-').map(Number);
  const utcNoon = Date.UTC(y, m - 1, d, 12, 0, 0, 0);
  const offsetMs = getTimezoneOffsetMs(utcNoon, timezone);
  const wallEndOfDayMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999);
  return wallEndOfDayMs - offsetMs;
}

export function addDaysToIsoDate(dateIso: string, days: number): string {
  const safeBase = isValidIsoDate(dateIso)
    ? dateIso
    : formatIsoDateInTimezone(Date.now(), DEFAULT_GYM_TIMEZONE);
  const [y, m, d] = safeBase.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  const ny = next.getUTCFullYear();
  const nm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(next.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function daysRemainingUntilExpiry(
  expiryDateIso: string,
  nowMs: number,
  timezone: string
): number {
  if (!isValidIsoDate(expiryDateIso)) return -1;
  const todayIso = formatIsoDateInTimezone(nowMs, timezone);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [ey, em, ed] = expiryDateIso.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const expiryUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((expiryUtc - todayUtc) / 86400000);
}

export function inferPlanDurationDays(
  planId: string,
  durationLabel?: string,
  explicitDurationDays?: number
): number {
  if (typeof explicitDurationDays === 'number' && Number.isFinite(explicitDurationDays) && explicitDurationDays > 0) {
    return Math.min(3650, Math.floor(explicitDurationDays));
  }
  if (MEMBERSHIP_PLAN_CATALOG[planId]) {
    return MEMBERSHIP_PLAN_CATALOG[planId].durationDays;
  }
  const lower = (durationLabel || '').toLowerCase();
  if (lower.includes('quarter')) return 90;
  if (lower.includes('half-year') || lower.includes('half year') || lower.includes('semi-annual')) {
    return 180;
  }
  if (lower.includes('week')) {
    const numMatch = lower.match(/(\d+)/);
    return Math.max(1, numMatch ? Number(numMatch[1]) : 1) * 7;
  }
  if (lower.includes('day')) {
    const numMatch = lower.match(/(\d+)/);
    if (numMatch && Number(numMatch[1]) > 0) return Number(numMatch[1]);
  }
  if (lower.includes('month')) {
    const numMatch = lower.match(/(\d+)/);
    const months = numMatch ? Number(numMatch[1]) : 1;
    if (months >= 12) return Math.round((months / 12) * 365);
    return Math.max(1, months) * 30;
  }
  if (lower.includes('year') || lower.includes('annual')) {
    const numMatch = lower.match(/(\d+)/);
    return Math.max(1, numMatch ? Number(numMatch[1]) : 1) * 365;
  }
  return 365;
}

export function computeRenewalWindowFromMembershipDoc(params: {
  existingDoc?: Record<string, any> | null;
  planId: string;
  durationLabel?: string;
  explicitDurationDays?: number;
  timezone?: string;
  nowMs?: number;
}): {
  startDateIso: string;
  expiryDateIso: string;
  expiryAtMs: number;
  durationDays: number;
  preservedRemainingDays: boolean;
  timezone: string;
} {
  const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
  const tzRaw = params.existingDoc?.timezone || params.timezone || DEFAULT_GYM_TIMEZONE;
  const tz = isValidTimezone(tzRaw) ? tzRaw : DEFAULT_GYM_TIMEZONE;
  const todayIso = formatIsoDateInTimezone(nowMs, tz);
  const durationDays = inferPlanDurationDays(
    params.planId,
    params.durationLabel,
    params.explicitDurationDays
  );

  const rawStatus = String(params.existingDoc?.status || '') as MembershipLifecycleStatus;
  const refExpiryIso =
    typeof params.existingDoc?.expiryDateIso === 'string' ? params.existingDoc.expiryDateIso : '';
  const refStartIso =
    typeof params.existingDoc?.startDateIso === 'string' ? params.existingDoc.startDateIso : '';
  const refExpiryMs =
    typeof params.existingDoc?.expiryAtMs === 'number' && params.existingDoc.expiryAtMs > 0
      ? params.existingDoc.expiryAtMs
      : isValidIsoDate(refExpiryIso)
      ? parseIsoDateToEndOfDayMs(refExpiryIso, tz)
      : 0;

  const hasUnexpiredActivePass =
    (rawStatus === 'active' || rawStatus === 'expiring_soon') &&
    isValidIsoDate(refExpiryIso) &&
    refExpiryMs > nowMs;

  if (hasUnexpiredActivePass) {
    const extendedExpiryIso = addDaysToIsoDate(refExpiryIso, durationDays);
    return {
      startDateIso: isValidIsoDate(refStartIso) ? refStartIso : todayIso,
      expiryDateIso: extendedExpiryIso,
      expiryAtMs: parseIsoDateToEndOfDayMs(extendedExpiryIso, tz),
      durationDays,
      preservedRemainingDays: true,
      timezone: tz,
    };
  }

  const freshExpiryIso = addDaysToIsoDate(todayIso, durationDays);
  return {
    startDateIso: todayIso,
    expiryDateIso: freshExpiryIso,
    expiryAtMs: parseIsoDateToEndOfDayMs(freshExpiryIso, tz),
    durationDays,
    preservedRemainingDays: false,
    timezone: tz,
  };
}
