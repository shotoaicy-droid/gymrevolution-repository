/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BusinessProfileSettings,
  GymBranchRecord,
  GymFacilityPolicies,
  SettingsAuditEntry,
  StaffPortalRole,
  StaffRoleRecord,
  SystemPreferencesConfig,
  WeekdayKey,
} from '../types/platform';
import { DEFAULT_GYM_POLICIES } from '../data/gymPolicies';

export const ALL_WEEKDAYS: WeekdayKey[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const LEGACY_DEFAULT_LOGO_URLS = new Set([
  'https://lh3.googleusercontent.com/aida/ALJJyrCGFjtpjYpRu1a4sU4xFzsm9WbA-iZnQuDeYJmdAhpNHx9-ZS40FPStoGlMw7f9GkqeMQILRDCL5qk69HRjaRtFZRYqt1isebuj-N8s0nVdrOBCEyN82uVwhkMb457Bt0zxHB85OuQabMSCOEwxd3lzJQfDdOrbFqfpW1He2QtS-qiqBsHrdenHXMrLIpo9d7zI8--c38MoRjcMO4nkNZg_JzLxr62PUypP31CXdgnz',
  '/assets/aistudio/412412899_804997911430763_1693299257161504396_n_96b6ed8f.jpg',
  '/assets/aistudio/image_47f8bfe2.png',
  '/assets/gr-logo-symbol.png',
]);

export const DEFAULT_LOGO_URL = '/assets/gr-logo-symbol.png?v=2';

export const DEFAULT_BUSINESS_PROFILE: BusinessProfileSettings = {
  settingId: 'businessProfile',
  gymName: 'GYM REVOLUTION',
  tagline: 'Strength, Conditioning & Fitness Club · Ahmedabad',
  logoUrl: DEFAULT_LOGO_URL,
  contactNumber: '+91 97272 52239',
  whatsappNumber: '+91 97272 52239',
  email: 'info@gymrevolution.com',
  address:
    'SF-3, Vedant Aeon, Sardar Patel Ring Rd, above Hariom Restaurant, near Indian Oil Petrol Pump, New Shahibaug, Nana Chiloda, Ahmedabad, Gujarat 382330',
  addressLandmark: 'Above Hariom Restaurant, Near Indian Oil Petrol Pump · 2nd Floor, Vedant Aeon',
  websiteUrl: 'https://gymrevolution.in',
  instagramHandle: '@gymrevolution23',
  instagramUrl: 'https://instagram.com/gymrevolution23',
  facebookUrl: 'https://www.facebook.com/',
  googleMapsUrl:
    'https://www.google.com/maps/dir/?api=1&destination=SF-3,+Vedant+Aeon,+Sardar+Patel+Ring+Rd,+Nana+Chiloda,+Ahmedabad,+Gujarat+382330',
  description:
    'A strength, conditioning, and fitness training club in Ahmedabad built around purposeful work, structured space, and consistent progression.',
};

export const DEFAULT_SYSTEM_PREFERENCES: SystemPreferencesConfig = {
  settingId: 'systemConfig',
  attendanceRules: {
    requireActiveMembership: true,
    preventDuplicateCheckIn: true,
    duplicateWindowHours: 12,
    allowManualCorrections: true,
    trackMemberDepartures: true,
  },
  qrCheckIn: {
    qrEnabled: true,
    requireLocationVerification: true,
    allowReceptionFallback: true,
    allowMemberSelfCheckout: true,
  },
  expiryReminders: {
    enabled: true,
    timezone: 'Asia/Kolkata',
    expiringSoonDays: 7,
    reminderIntervalsDays: [7, 3, 0],
  },
  notifications: {
    enableExpiryAlerts: true,
    enableEnquiryAlerts: true,
    enablePaymentAlerts: true,
    enableCapacityAlerts: true,
  },
  staffAccess: {
    requireVerifiedEmail: true,
    allowStaffScheduleRequests: true,
    enableSelfDutyClockIn: true,
  },
  multiBranchEnabled: false,
  defaultBranchId: 'branch_main',
  auditLogs: [],
};

export const DEFAULT_PRIMARY_BRANCH: GymBranchRecord = {
  branchId: 'branch_main',
  name: 'GYM REVOLUTION — Nana Chiloda (Main Club)',
  code: 'GR-AMD-01',
  address: DEFAULT_BUSINESS_PROFILE.address,
  phone: DEFAULT_BUSINESS_PROFILE.contactNumber,
  email: DEFAULT_BUSINESS_PROFILE.email,
  operatingHoursSummary: 'Mon–Sat 6:00 AM – 11:00 PM | Sun 7:00 AM – 2:00 PM',
  operatingHours: { ...DEFAULT_GYM_POLICIES.operatingHours },
  status: 'active',
  isPrimary: true,
  createdAtIso: '2025-01-01T00:00:00.000Z',
  updatedAtIso: '2025-01-01T00:00:00.000Z',
};

export const BRANCH_MIGRATION_CONSIDERATIONS = [
  'Existing single-gym records without a branchId remain treated as belonging to the Primary Club automatically—zero forced backfill or downtime.',
  'Turning Multi-Branch Mode ON without assigning Staff branch scopes restricts non-owner staff to unassigned or explicitly assigned branch records.',
  'Before running any historical database migration to tag branchId onto past records, take a Firestore export and verify every manager has an active primaryBranchId.',
];

export function normalizeBusinessProfile(
  raw?: Partial<BusinessProfileSettings> | Record<string, unknown> | null
): BusinessProfileSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BUSINESS_PROFILE };
  }
  const r = raw as Record<string, unknown>;
  const str = (val: unknown, fallback: string, max: number) =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim().slice(0, max) : fallback;
  const optStr = (val: unknown, fallback: string | undefined, max: number) =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim().slice(0, max) : fallback;

  return {
    settingId: 'businessProfile',
    gymName: str(r.gymName, DEFAULT_BUSINESS_PROFILE.gymName, 80),
    tagline: str(r.tagline, DEFAULT_BUSINESS_PROFILE.tagline, 140),
    logoUrl: (() => {
      const candidate = str(r.logoUrl, DEFAULT_BUSINESS_PROFILE.logoUrl, 120000);
      return LEGACY_DEFAULT_LOGO_URLS.has(candidate) ? DEFAULT_LOGO_URL : candidate;
    })(),
    contactNumber: str(r.contactNumber, DEFAULT_BUSINESS_PROFILE.contactNumber, 32),
    whatsappNumber: optStr(r.whatsappNumber, DEFAULT_BUSINESS_PROFILE.whatsappNumber, 32),
    email: str(r.email, DEFAULT_BUSINESS_PROFILE.email, 160),
    address: str(r.address, DEFAULT_BUSINESS_PROFILE.address, 400),
    addressLandmark: optStr(r.addressLandmark, DEFAULT_BUSINESS_PROFILE.addressLandmark, 180),
    websiteUrl: optStr(r.websiteUrl, DEFAULT_BUSINESS_PROFILE.websiteUrl, 240),
    instagramHandle: optStr(r.instagramHandle, DEFAULT_BUSINESS_PROFILE.instagramHandle, 80),
    instagramUrl: optStr(r.instagramUrl, DEFAULT_BUSINESS_PROFILE.instagramUrl, 240),
    facebookUrl: optStr(r.facebookUrl, DEFAULT_BUSINESS_PROFILE.facebookUrl, 240),
    googleMapsUrl: optStr(r.googleMapsUrl, DEFAULT_BUSINESS_PROFILE.googleMapsUrl, 400),
    description: str(r.description, DEFAULT_BUSINESS_PROFILE.description, 800),
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : undefined,
    updatedByName: typeof r.updatedByName === 'string' ? r.updatedByName : undefined,
    updatedAtIso: typeof r.updatedAtIso === 'string' ? r.updatedAtIso : undefined,
  };
}

export function normalizeSystemPreferences(
  raw?: Partial<SystemPreferencesConfig> | Record<string, unknown> | null
): SystemPreferencesConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SYSTEM_PREFERENCES,
      attendanceRules: { ...DEFAULT_SYSTEM_PREFERENCES.attendanceRules },
      qrCheckIn: { ...DEFAULT_SYSTEM_PREFERENCES.qrCheckIn },
      expiryReminders: {
        ...DEFAULT_SYSTEM_PREFERENCES.expiryReminders,
        reminderIntervalsDays: [...DEFAULT_SYSTEM_PREFERENCES.expiryReminders.reminderIntervalsDays],
      },
      notifications: { ...DEFAULT_SYSTEM_PREFERENCES.notifications },
      staffAccess: { ...DEFAULT_SYSTEM_PREFERENCES.staffAccess },
      auditLogs: [],
    };
  }
  const r = raw as Record<string, unknown>;
  const att = (r.attendanceRules as Record<string, unknown> | undefined) || {};
  const qr = (r.qrCheckIn as Record<string, unknown> | undefined) || {};
  const exp = (r.expiryReminders as Record<string, unknown> | undefined) || {};
  const notif = (r.notifications as Record<string, unknown> | undefined) || {};
  const staff = (r.staffAccess as Record<string, unknown> | undefined) || {};

  const boolVal = (val: unknown, fallback: boolean) =>
    typeof val === 'boolean' ? val : fallback;

  const intervals = Array.isArray(exp.reminderIntervalsDays)
    ? exp.reminderIntervalsDays
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 60)
        .slice(0, 8)
    : DEFAULT_SYSTEM_PREFERENCES.expiryReminders.reminderIntervalsDays;

  const auditLogs: SettingsAuditEntry[] = Array.isArray(r.auditLogs)
    ? r.auditLogs
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 25)
        .map((item) => ({
          id: String(item.id || `aud_${Math.random().toString(36).slice(2, 8)}`),
          section: (['business_profile', 'operating_hours', 'policies', 'system_preferences', 'branches', 'legal', 'permissions'].includes(String(item.section))
            ? String(item.section)
            : 'system_preferences') as SettingsAuditEntry['section'],
          summary: String(item.summary || 'Configuration updated').slice(0, 240),
          updatedByUid: String(item.updatedByUid || 'unknown'),
          updatedByName: String(item.updatedByName || 'Owner').slice(0, 80),
          updatedAtIso: String(item.updatedAtIso || new Date().toISOString()),
        }))
    : [];

  return {
    settingId: 'systemConfig',
    attendanceRules: {
      requireActiveMembership: boolVal(att.requireActiveMembership, true),
      preventDuplicateCheckIn: boolVal(att.preventDuplicateCheckIn, true),
      duplicateWindowHours: Math.max(1, Math.min(24, Number(att.duplicateWindowHours) || 12)),
      allowManualCorrections: boolVal(att.allowManualCorrections, true),
      trackMemberDepartures: boolVal(att.trackMemberDepartures, true),
    },
    qrCheckIn: {
      qrEnabled: boolVal(qr.qrEnabled, true),
      requireLocationVerification: boolVal(qr.requireLocationVerification, true),
      allowReceptionFallback: boolVal(qr.allowReceptionFallback, true),
      allowMemberSelfCheckout: boolVal(qr.allowMemberSelfCheckout, true),
    },
    expiryReminders: {
      enabled: boolVal(exp.enabled, true),
      timezone:
        typeof exp.timezone === 'string' && exp.timezone.trim()
          ? exp.timezone.trim().slice(0, 64)
          : DEFAULT_SYSTEM_PREFERENCES.expiryReminders.timezone,
      expiringSoonDays: Math.max(1, Math.min(30, Number(exp.expiringSoonDays) || 7)),
      reminderIntervalsDays: intervals.length > 0 ? intervals : [7, 3, 0],
    },
    notifications: {
      enableExpiryAlerts: boolVal(notif.enableExpiryAlerts, true),
      enableEnquiryAlerts: boolVal(notif.enableEnquiryAlerts, true),
      enablePaymentAlerts: boolVal(notif.enablePaymentAlerts, true),
      enableCapacityAlerts: boolVal(notif.enableCapacityAlerts, true),
    },
    staffAccess: {
      requireVerifiedEmail: boolVal(staff.requireVerifiedEmail, true),
      allowStaffScheduleRequests: boolVal(staff.allowStaffScheduleRequests, true),
      enableSelfDutyClockIn: boolVal(staff.enableSelfDutyClockIn, true),
    },
    multiBranchEnabled: boolVal(r.multiBranchEnabled, false),
    defaultBranchId:
      typeof r.defaultBranchId === 'string' && r.defaultBranchId.trim()
        ? r.defaultBranchId.trim().slice(0, 128)
        : 'branch_main',
    auditLogs,
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : undefined,
    updatedByName: typeof r.updatedByName === 'string' ? r.updatedByName : undefined,
    updatedAtIso: typeof r.updatedAtIso === 'string' ? r.updatedAtIso : undefined,
  };
}

export function normalizeBranchRecord(
  raw: Partial<GymBranchRecord> | Record<string, unknown>,
  fallbackId?: string
): GymBranchRecord {
  const r = raw as Record<string, unknown>;
  const nowIso = new Date().toISOString();
  return {
    branchId: String(r.branchId || fallbackId || `branch_${Date.now().toString(36)}`).slice(0, 128),
    name: String(r.name || 'GYM REVOLUTION Branch').trim().slice(0, 120),
    code: typeof r.code === 'string' && r.code.trim() ? r.code.trim().slice(0, 32) : undefined,
    address: String(r.address || '').trim().slice(0, 350),
    phone: String(r.phone || '').trim().slice(0, 32),
    email: typeof r.email === 'string' && r.email.trim() ? r.email.trim().slice(0, 160) : undefined,
    operatingHoursSummary: String(
      r.operatingHoursSummary || 'Mon–Sat 6:00 AM – 11:00 PM | Sun 7:00 AM – 2:00 PM'
    )
      .trim()
      .slice(0, 180),
    managerUid:
      typeof r.managerUid === 'string' && r.managerUid.trim() ? r.managerUid.trim().slice(0, 128) : undefined,
    managerName:
      typeof r.managerName === 'string' && r.managerName.trim() ? r.managerName.trim().slice(0, 80) : undefined,
    status: r.status === 'inactive' ? 'inactive' : 'active',
    isPrimary: Boolean(r.isPrimary),
    createdAtIso: typeof r.createdAtIso === 'string' ? r.createdAtIso : nowIso,
    updatedAtIso: typeof r.updatedAtIso === 'string' ? r.updatedAtIso : nowIso,
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : undefined,
    updatedByName: typeof r.updatedByName === 'string' ? r.updatedByName : undefined,
  };
}

export function formatOperatingHoursCompact(policies: GymFacilityPolicies): string {
  const weekdaysEqual =
    policies.operatingHours.monday === policies.operatingHours.tuesday &&
    policies.operatingHours.monday === policies.operatingHours.wednesday &&
    policies.operatingHours.monday === policies.operatingHours.thursday &&
    policies.operatingHours.monday === policies.operatingHours.friday &&
    policies.operatingHours.monday === policies.operatingHours.saturday;

  if (weekdaysEqual) {
    return `Mon–Sat ${policies.operatingHours.monday} | Sun ${policies.operatingHours.sunday}`;
  }
  return `Mon ${policies.operatingHours.monday} · Sat ${policies.operatingHours.saturday} · Sun ${policies.operatingHours.sunday}`;
}

export function buildPhoneHref(phone: string): string {
  const digits = phone.replace(/[^+\d]/g, '');
  return digits ? `tel:${digits}` : 'tel:+919727252239';
}

export function buildWhatsappHref(phone?: string): string {
  let digits = (phone || '+919727252239').replace(/\D/g, '');
  if (!digits) return 'https://wa.me/919727252239';
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}`;
}

export function appendSettingsAuditLog(
  existingLogs: SettingsAuditEntry[] | undefined,
  entry: Omit<SettingsAuditEntry, 'id' | 'updatedAtIso'> & { updatedAtIso?: string }
): SettingsAuditEntry[] {
  const nextEntry: SettingsAuditEntry = {
    id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    section: entry.section,
    summary: entry.summary.slice(0, 240),
    updatedByUid: entry.updatedByUid,
    updatedByName: entry.updatedByName.slice(0, 80),
    updatedAtIso: entry.updatedAtIso || new Date().toISOString(),
  };
  return [nextEntry, ...(existingLogs || [])].slice(0, 25);
}

/**
 * Branch isolation & backward-compatible single-gym evaluation:
 * - Owners always have full cross-branch visibility and control.
 * - When multiBranchEnabled is false, all single-gym records remain visible to authorized staff.
 * - When multiBranchEnabled is true:
 *   - Non-owner staff WITH branch assignments (primaryBranchId / assignedBranchIds) only access matching branchId OR unassigned legacy records (until backfilled).
 *   - If staff has a branch assignment, records from OTHER explicit branchIds are strictly excluded.
 */
export function getStaffAssignedBranchIds(
  staffRecord?: Pick<StaffRoleRecord, 'primaryBranchId' | 'assignedBranchIds' | 'branchId'> | null
): string[] {
  if (!staffRecord) return [];
  const set = new Set<string>();
  if (staffRecord.primaryBranchId) set.add(staffRecord.primaryBranchId);
  if (staffRecord.branchId) set.add(staffRecord.branchId);
  if (Array.isArray(staffRecord.assignedBranchIds)) {
    for (const id of staffRecord.assignedBranchIds) {
      if (typeof id === 'string' && id.trim()) set.add(id.trim());
    }
  }
  return Array.from(set);
}

export function canStaffAccessBranchRecord(
  staffRole: StaffPortalRole,
  staffRecord: Pick<StaffRoleRecord, 'primaryBranchId' | 'assignedBranchIds' | 'branchId'> | null | undefined,
  recordBranchId: string | undefined | null,
  multiBranchEnabled: boolean
): boolean {
  if (staffRole === 'owner') return true;
  if (!multiBranchEnabled) return true;
  if (!recordBranchId || !recordBranchId.trim()) {
    // Legacy single-gym records without branchId remain accessible unless explicitly tagged to another branch
    return true;
  }
  const assigned = getStaffAssignedBranchIds(staffRecord);
  if (assigned.length === 0) {
    // Unscoped branch staff in multi-branch mode only access primary/legacy records unless assigned
    return recordBranchId === 'branch_main';
  }
  return assigned.includes(recordBranchId);
}

export function filterRecordsByBranchAccess<T extends { branchId?: string }>(
  rows: T[],
  staffRole: StaffPortalRole,
  staffRecord: Pick<StaffRoleRecord, 'primaryBranchId' | 'assignedBranchIds' | 'branchId'> | null | undefined,
  multiBranchEnabled: boolean,
  selectedBranchFilter = 'all'
): T[] {
  return rows.filter((row) => {
    if (!canStaffAccessBranchRecord(staffRole, staffRecord, row.branchId, multiBranchEnabled)) {
      return false;
    }
    if (selectedBranchFilter !== 'all') {
      const normalizedRowBranch = row.branchId || 'branch_main';
      return normalizedRowBranch === selectedBranchFilter;
    }
    return true;
  });
}

export function getBranchLabel(
  branchId: string | undefined,
  branches: GymBranchRecord[]
): string {
  if (!branchId) return 'Primary Club';
  const match = branches.find((b) => b.branchId === branchId);
  return match ? match.name : branchId;
}

export function computeLegacyUnassignedSummary(inputs: {
  members: Array<{ branchId?: string }>;
  orders: Array<{ branchId?: string }>;
  attendanceRecords: Array<{ branchId?: string }>;
  scheduleSessions: Array<{ branchId?: string }>;
  staffRoles: Array<{ branchId?: string; primaryBranchId?: string }>;
}): {
  membersWithoutBranch: number;
  ordersWithoutBranch: number;
  attendanceWithoutBranch: number;
  classesWithoutBranch: number;
  staffWithoutBranch: number;
} {
  return {
    membersWithoutBranch: inputs.members.filter((m) => !m.branchId).length,
    ordersWithoutBranch: inputs.orders.filter((o) => !o.branchId).length,
    attendanceWithoutBranch: inputs.attendanceRecords.filter((a) => !a.branchId).length,
    classesWithoutBranch: inputs.scheduleSessions.filter((c) => !c.branchId).length,
    staffWithoutBranch: inputs.staffRoles.filter((s) => !s.primaryBranchId && !s.branchId).length,
  };
}
