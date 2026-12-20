/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../../../context/AuthContext';
import { useRouter } from '../../../context/RouterContext';
import { SAMPLE_ADVANCED_WORKOUT_PLANS, SAMPLE_GYM_CONTENT } from '../../../data/gymSeedData';
import { DEFAULT_GYM_LEGAL_CONTENT } from '../../../data/legalDocuments';
import {
  SAMPLE_SCHEDULE_SESSIONS,
  SCHEDULE_CHANGE_EVENT,
  getStoredScheduleSessions,
  saveStoredScheduleSessions,
} from '../../../data/scheduleData';
import { db, handleFirestoreError, OperationType } from '../../../lib/firebase';
import { generateIdempotencyKey } from '../../../lib/apiClient';
import {
  fetchServerPaymentsLedgerApi,
  isOpenOrderStatus,
  normalizeOrderStatus,
  recordOfflinePaymentOnBackendApi,
  recordRefundOrAdjustmentOnBackendApi,
  verifyOnlineOrderWithBackendApi,
} from '../../../lib/paymentService';
import {
  cancelClassBookingApi,
  staffDeleteClassApi,
  staffUpsertClassApi,
  syncScheduleAndBookingsWithServer,
} from '../../../lib/classWaitlistService';
import {
  ANNOUNCEMENTS_CHANGE_EVENT,
  getStoredAnnouncements,
  getStoredSupportTickets,
  saveStoredAnnouncements,
  saveStoredSupportTickets,
  SharedSupportTicketRecord,
  SUPPORT_TICKETS_CHANGE_EVENT,
} from '../../../lib/notifications';
import {
  getStaffRoleLabel,
  mapStaffPortalRoleToUserRole,
  resolveConsolidatedStaffSection,
} from '../../../lib/permissions';
import {
  adjustMemberMembershipApi,
  calculateRenewalWindowClient,
  correctAttendanceRecordApi,
  DEFAULT_GYM_TIMEZONE,
  evaluateEffectiveMembershipStatus,
  fetchAttendanceStateApi,
  fetchMembershipLifecycleState,
  formatIsoDateInTimezoneClient,
  isMembershipAccessAllowed,
  MembershipLifecycleStateResponse,
  parseIsoDateToEndOfDayMsClient,
  performMemberCheckInApi,
  performMemberDepartureApi,
  runMembershipExpirySweepApi,
  saveMembershipLifecycleConfigApi,
  syncAttendanceRecordsWithServer,
  syncMembershipsWithServer,
  syncStaffRolesWithServer,
  toggleStaffDutyShiftApi,
} from '../../../lib/membershipLifecycleService';
import {
  findDuplicateMemberForEnquiry,
  getScheduledTrialVisits,
  getTodayDateIso,
  isFollowUpDueToday,
  isFollowUpOverdue,
  normalizeEnquiryStatus,
} from '../../../lib/enquiriesUtils';
import {
  canAccessStaffSalary,
  canModifyStaffTarget,
  hasActiveShiftCheckIn,
  normalizeWeeklySchedule,
} from '../../../lib/staffManagementUtils';
import {
  DEFAULT_PRIMARY_BRANCH,
  DEFAULT_SYSTEM_PREFERENCES,
  appendSettingsAuditLog,
  filterRecordsByBranchAccess,
  normalizeBranchRecord,
  normalizeSystemPreferences,
} from '../../../lib/businessSettingsUtils';
import {
  AdvancedWorkoutPlan,
  AnnouncementRecord,
  AttendanceAuditRecord,
  AttendanceCheckInMethod,
  AttendanceRecord,
  AttendanceStatus,
  ClassBookingRecord,
  CrowdManagementConfig,
  EnquiryInteractionRecord,
  EnquiryRecord,
  EnquiryStatus,
  EnquiryTrialVisitRecord,
  ExpectedAttendancePlan,
  GymContentRecord,
  ManagedMembershipPlan,
  MembershipClaimRequest,
  MembershipLifecycleStatus,
  MembershipOrder,
  MembershipRecord,
  PaymentAdjustmentType,
  PaymentAuditRecord,
  PaymentMethodType,
  PaymentTransactionRecord,
  PhysicalMemberRecord,
  RenewalFollowUpOutcome,
  RenewalFollowUpRecord,
  ScheduleSession,
  StaffDutyAttendanceRecord,
  StaffInvitation,
  StaffPermissionSet,
  StaffPortalRole,
  StaffPortalSection,
  StaffRoleRecord,
  StaffSalaryPaymentRecord,
  StaffSalaryProfileRecord,
  StaffScheduleChangeRequest,
  StaffShiftType,
  StaffWeeklySchedule,
  WeekdayKey,
  ExpenseCategory,
  ExpenseRecord,
  GymBranchRecord,
  InventoryItemRecord,
  InventoryMovementRecord,
  SettingsAuditEntry,
  SystemPreferencesConfig,
} from '../../../types/platform';
import { ManagerDashboardView } from '../components/dashboards/ManagerDashboardView';
import { OwnerDashboardView } from '../components/dashboards/OwnerDashboardView';
import { ReceptionistDashboardView } from '../components/dashboards/ReceptionistDashboardView';
import { TrainerDashboardView } from '../components/dashboards/TrainerDashboardView';
import { StaffPortalLayout } from '../components/StaffPortalLayout';
import { StaffAttendanceSection } from '../components/sections/StaffAttendanceSection';
import { StaffClassesSection } from '../components/sections/StaffClassesSection';
import { StaffCommunicationSection } from '../components/sections/StaffCommunicationSection';
import { StaffEnquiriesSection } from '../components/sections/StaffEnquiriesSection';
import { StaffMembersSection } from '../components/sections/StaffMembersSection';
import { StaffMemberVerificationSection } from '../components/sections/StaffMemberVerificationSection';
import { StaffMembershipsSection } from '../components/sections/StaffMembershipsSection';
import { StaffPaymentsSection } from '../components/sections/StaffPaymentsSection';
import { StaffReportsSection } from '../components/sections/StaffReportsSection';
import {
  SettingsTabKey,
  StaffSettingsAndTeamSection,
} from '../components/sections/StaffSettingsAndTeamSection';
import { StaffTrainersSection } from '../components/sections/StaffTrainersSection';
import { StaffInventorySection } from '../components/sections/StaffInventorySection';
import { StaffWebsiteManagementSection } from '../components/sections/StaffWebsiteManagementSection';
import {
  AddStaffAccountInput,
  StaffManagementSection,
} from '../components/sections/StaffManagementSection';
import {
  formatInr,
  isTodayIso,
  MemberDirectoryRow,
  MemberFormData,
  StaffNotificationItem,
  StaffPortalSharedProps,
} from '../types/staffPortal';

interface StaffDashboardPageProps {
  initialSection?: StaffPortalSection;
}

const WORKOUT_PLANS_STORAGE_KEY = 'gymrev_workout_plans';
const PHYSICAL_MEMBERS_STORAGE_KEY = 'gymrev_physical_members';
const CLAIMS_STORAGE_KEY = 'gymrev_membership_claims';
const CLAIMS_CHANGE_EVENT = 'gymrev_claims_changed';
const PLANS_STORAGE_KEY = 'gymrev_membership_plans';
const PLANS_CHANGE_EVENT = 'gymrev_membership_plans_changed';
const LEGAL_DOCS_STORAGE_KEY = 'gymrev_legal_docs';
const SYSTEM_CONFIG_STORAGE_KEY = 'gymrev_system_config';
const BRANCHES_STORAGE_KEY = 'gymrev_branches';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined));
}

// Clean preview fallback records when signed-out user enters Role Preview Mode
const PREVIEW_MEMBERS: MemberDirectoryRow[] = [
  {
    uid: 'demo_member_1',
    displayName: 'Aarav Patel (Preview)',
    email: 'aarav.preview@example.com',
    phone: '+91 98250 11001',
    gender: 'male',
    dateOfBirth: '1995-04-12',
    address: 'Flat 402, Shivalik Heights, SP Ring Road, Ahmedabad',
    emergencyContactName: 'Priya Patel (Spouse)',
    emergencyContactPhone: '+91 98250 99001',
    preferredGoal: 'Hypertrophy & Strength',
    profileCompleted: true,
    waiverAccepted: true,
    membershipStatus: 'active',
    planId: 'plan-annual',
    planName: 'Annual Membership',
    durationLabel: '365-Day Access',
    priceDisplay: '₹5,999',
    startDateIso: new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10),
    expiryDateIso: new Date(Date.now() + 355 * 86400000).toISOString().slice(0, 10),
    timezone: DEFAULT_GYM_TIMEZONE,
    assignedTrainerId: 'demo_trainer_1',
    joinedAtIso: new Date(Date.now() - 10 * 86400000).toISOString(),
  },
  {
    uid: 'demo_member_2',
    displayName: 'Meera Shah (Preview)',
    email: 'meera.preview@example.com',
    phone: '+91 98250 22002',
    gender: 'female',
    dateOfBirth: '1998-08-23',
    address: 'B-12, Venus Parkland, Vastrapur, Ahmedabad',
    emergencyContactName: 'Kunal Shah (Brother)',
    emergencyContactPhone: '+91 98250 88002',
    preferredGoal: 'Zumba & Toning',
    profileCompleted: true,
    waiverAccepted: true,
    membershipStatus: 'expiring_soon',
    planId: 'plan-female-annual',
    planName: 'Female Annual Offer',
    durationLabel: '12 Months',
    priceDisplay: '₹4,999',
    startDateIso: new Date(Date.now() - 361 * 86400000).toISOString().slice(0, 10),
    expiryDateIso: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
    timezone: DEFAULT_GYM_TIMEZONE,
    joinedAtIso: new Date(Date.now() - 361 * 86400000).toISOString(),
  },
  {
    uid: 'demo_member_3',
    displayName: 'Rohan Desai (Preview)',
    email: 'rohan.preview@example.com',
    phone: '+91 98250 33003',
    gender: 'male',
    dateOfBirth: '2001-11-05',
    address: '701 Titanium City Centre, Prahlad Nagar, Ahmedabad',
    emergencyContactName: 'Sanjay Desai (Father)',
    emergencyContactPhone: '+91 98250 77003',
    preferredGoal: 'Fat Loss & Conditioning',
    profileCompleted: true,
    waiverAccepted: true,
    membershipStatus: 'pending_verification',
    planId: 'plan-monthly',
    planName: 'Monthly Membership',
    durationLabel: '1 Month Term',
    priceDisplay: '₹2,500',
    timezone: DEFAULT_GYM_TIMEZONE,
    joinedAtIso: new Date(Date.now() - 1 * 86400000).toISOString(),
  },
  {
    uid: 'demo_member_4',
    displayName: 'Pooja Verma (Preview)',
    email: 'pooja.preview@example.com',
    phone: '+91 98250 44004',
    gender: 'female',
    dateOfBirth: '1996-03-15',
    address: 'Plot 45, Gulmohar Enclave, Bodakdev, Ahmedabad',
    emergencyContactName: 'Rahul Verma (Husband)',
    emergencyContactPhone: '+91 98250 66004',
    preferredGoal: 'Strength & Power',
    profileCompleted: true,
    waiverAccepted: true,
    membershipStatus: 'suspended',
    planId: 'plan-annual',
    planName: 'Annual Membership',
    durationLabel: '12 Months',
    priceDisplay: '₹5,999',
    startDateIso: new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10),
    expiryDateIso: new Date(Date.now() + 305 * 86400000).toISOString().slice(0, 10),
    suspensionReason: 'Medical leave temporary pass freeze request',
    timezone: DEFAULT_GYM_TIMEZONE,
    joinedAtIso: new Date(Date.now() - 60 * 86400000).toISOString(),
  },
  {
    uid: 'demo_member_5',
    displayName: 'Aditya Sen (Preview)',
    email: 'aditya.preview@example.com',
    phone: '+91 98250 55005',
    gender: 'male',
    dateOfBirth: '1999-07-19',
    address: 'C-302, Safal Parisar, South Bopal, Ahmedabad',
    emergencyContactName: 'Ananya Sen (Sister)',
    emergencyContactPhone: '+91 98250 55006',
    preferredGoal: 'Athletic Conditioning',
    profileCompleted: true,
    waiverAccepted: true,
    membershipStatus: 'active',
    planId: 'plan-quarterly',
    planName: '3-Month Term Pass',
    durationLabel: '3 Months',
    priceDisplay: '₹4,500',
    startDateIso: new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10),
    expiryDateIso: new Date(Date.now() + 87 * 86400000).toISOString().slice(0, 10),
    timezone: DEFAULT_GYM_TIMEZONE,
    joinedAtIso: new Date(Date.now() - 3 * 86400000).toISOString(),
  },
];

const PREVIEW_ORDERS: MembershipOrder[] = [
  {
    orderId: 'ORD_PREVIEW_101',
    uid: 'demo_member_1',
    memberName: 'Aarav Patel (Preview)',
    memberContact: '+91 98250 11001',
    planId: 'plan-annual',
    planName: 'Annual Membership',
    durationLabel: '365-Day Access',
    priceDisplay: '₹5,999',
    amountInr: 5999,
    paymentMethod: 'upi',
    autoPayConsent: false,
    status: 'verified',
    paymentId: 'pay_preview_101',
    transactionRef: 'GRPREVIEW101',
    upiId: 'gymrevolution@icici',
    paymentDateIso: new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10),
    referenceNumber: '409281741011',
    receiptNumber: 'REC-PRE101',
    recordedByName: 'Direct UPI Verified',
    recordedByRole: 'system',
    source: 'online_checkout',
    createdAtIso: new Date(Date.now() - 10 * 86400000).toISOString(),
  },
  {
    orderId: 'ORD_PREVIEW_102',
    uid: 'demo_member_3',
    memberName: 'Rohan Desai (Preview)',
    memberContact: '+91 98250 33003',
    planId: 'plan-monthly',
    planName: 'Monthly Membership',
    durationLabel: '1 Month Term',
    priceDisplay: '₹2,500',
    amountInr: 2500,
    paymentMethod: 'front_desk',
    autoPayConsent: false,
    status: 'pending_verification',
    paymentDateIso: new Date().toISOString().slice(0, 10),
    source: 'online_checkout',
    createdAtIso: new Date().toISOString(),
  },
  {
    orderId: 'ORD_PREVIEW_103',
    uid: 'demo_member_2',
    memberName: 'Meera Shah (Preview)',
    memberContact: '+91 98250 22002',
    planId: 'plan-quarterly',
    planName: '3-Month Term Pass',
    durationLabel: '3 Months',
    priceDisplay: '₹4,500',
    amountInr: 4500,
    paymentMethod: 'cash',
    autoPayConsent: false,
    status: 'verified',
    paymentDateIso: new Date().toISOString().slice(0, 10),
    referenceNumber: 'CASH-DESK-103',
    receiptNumber: 'REC-PRE103',
    recordedByUid: 'demo_owner_1',
    recordedByName: 'Vikram Khade (Preview Owner)',
    recordedByRole: 'owner',
    source: 'staff_offline',
    createdAtIso: new Date().toISOString(),
  },
];

const PREVIEW_PAYMENTS: PaymentTransactionRecord[] = [
  {
    paymentId: 'pay_preview_101',
    orderId: 'ORD_PREVIEW_101',
    uid: 'demo_member_1',
    memberName: 'Aarav Patel (Preview)',
    planId: 'plan-annual',
    planName: 'Annual Membership',
    amountInr: 5999,
    status: 'captured',
    method: 'upi',
    paymentDateIso: new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10),
    referenceNumber: '409281741011',
    transactionRef: 'GRPREVIEW101',
    upiId: 'gymrevolution@icici',
    receiptNumber: 'REC-PRE101',
    source: 'online_checkout',
    createdAtIso: new Date(Date.now() - 10 * 86400000).toISOString(),
  },
  {
    paymentId: 'pay_preview_103',
    orderId: 'ORD_PREVIEW_103',
    uid: 'demo_member_2',
    memberName: 'Meera Shah (Preview)',
    planId: 'plan-quarterly',
    planName: '3-Month Term Pass',
    amountInr: 4500,
    status: 'captured',
    method: 'cash',
    paymentDateIso: new Date().toISOString().slice(0, 10),
    referenceNumber: 'CASH-DESK-103',
    receiptNumber: 'REC-PRE103',
    recordedByUid: 'demo_owner_1',
    recordedByName: 'Vikram Khade (Preview Owner)',
    recordedByRole: 'owner',
    source: 'staff_offline',
    createdAtIso: new Date().toISOString(),
  },
];

const PREVIEW_PAYMENT_AUDITS: PaymentAuditRecord[] = [
  {
    auditId: 'aud_preview_103',
    action: 'offline_payment_recorded',
    orderId: 'ORD_PREVIEW_103',
    paymentId: 'pay_preview_103',
    uid: 'demo_member_2',
    memberName: 'Meera Shah (Preview)',
    amountInr: 4500,
    paymentMethod: 'cash',
    referenceNumber: 'CASH-DESK-103',
    paymentDateIso: new Date().toISOString().slice(0, 10),
    performedByUid: 'demo_owner_1',
    performedByName: 'Vikram Khade (Preview Owner)',
    performedByRole: 'owner',
    reason: 'Front-desk cash payment recorded',
    createdAtIso: new Date().toISOString(),
  },
];

const PREVIEW_STAFF: StaffRoleRecord[] = [
  {
    uid: 'demo_owner_1',
    email: 'owner@gymrevolution.in',
    displayName: 'Vikram Khade (Preview Owner)',
    role: 'owner',
    active: true,
    phone: '+91 98250 10001',
    joiningDate: '2022-01-10',
    employmentStatus: 'active',
    responsibilities: 'Club Ownership, Financial Oversight & Executive Operations',
    specialty: 'Club Operations',
    weeklySchedule: {
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      startTime: '09:00',
      endTime: '18:00',
    },
  },
  {
    uid: 'demo_manager_1',
    email: 'manager@gymrevolution.in',
    displayName: 'Neha Mehta (Preview Manager)',
    role: 'manager',
    active: true,
    phone: '+91 98250 10002',
    joiningDate: '2023-03-15',
    employmentStatus: 'active',
    responsibilities: 'Floor Operations, Enquiry Conversion & Class Scheduling',
    specialty: 'Operations & Floor Lead',
    weeklySchedule: {
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      startTime: '08:00',
      endTime: '17:00',
    },
  },
  {
    uid: 'demo_reception_1',
    email: 'desk@gymrevolution.in',
    displayName: 'Karan Joshi (Preview Reception)',
    role: 'receptionist',
    active: true,
    phone: '+91 98250 10003',
    joiningDate: '2024-02-01',
    employmentStatus: 'active',
    responsibilities: 'Front Desk Check-In, Walk-In Tours & Offline Receipts',
    specialty: 'Member Desk & Shift Terminal',
    weeklySchedule: {
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      startTime: '06:00',
      endTime: '14:00',
    },
  },
  {
    uid: 'demo_trainer_1',
    email: 'coach@gymrevolution.in',
    displayName: 'Marcus Vance (Preview Trainer)',
    role: 'trainer',
    active: true,
    phone: '+91 98250 10004',
    joiningDate: '2023-07-12',
    employmentStatus: 'active',
    responsibilities: 'Strength Coaching, Personal Training & Conditioning Classes',
    specialty: 'Strength & Conditioning',
    qualifications: 'ACE CPT, Olympic Lifting L1',
    weeklySchedule: {
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      startTime: '06:00',
      endTime: '14:00',
    },
  },
];

const PREVIEW_SALARY_PROFILES: StaffSalaryProfileRecord[] = [
  {
    staffUid: 'demo_manager_1',
    salaryAmountInr: 42000,
    paymentFrequency: 'monthly',
    notes: 'Base monthly salary + quarterly retention incentive.',
    updatedByUid: 'demo_owner_1',
    updatedByName: 'Vikram Khade',
    updatedAtIso: new Date().toISOString(),
  },
  {
    staffUid: 'demo_reception_1',
    salaryAmountInr: 22000,
    paymentFrequency: 'monthly',
    notes: 'Front desk morning shift remuneration.',
    updatedByUid: 'demo_owner_1',
    updatedByName: 'Vikram Khade',
    updatedAtIso: new Date().toISOString(),
  },
  {
    staffUid: 'demo_trainer_1',
    salaryAmountInr: 35000,
    paymentFrequency: 'monthly',
    notes: 'Base coaching retainer + PT commissions.',
    updatedByUid: 'demo_owner_1',
    updatedByName: 'Vikram Khade',
    updatedAtIso: new Date().toISOString(),
  },
];

const PREVIEW_SALARY_PAYMENTS: StaffSalaryPaymentRecord[] = [
  {
    paymentId: 'salpay_preview_1',
    staffUid: 'demo_trainer_1',
    staffName: 'Marcus Vance (Preview Trainer)',
    amountInr: 35000,
    paymentDateIso: new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10),
    paymentFrequency: 'monthly',
    paymentMethod: 'bank_transfer',
    notes: 'Monthly coaching salary payout',
    recordedByUid: 'demo_owner_1',
    recordedByName: 'Vikram Khade (Preview Owner)',
    createdAtIso: new Date(Date.now() - 8 * 86400000).toISOString(),
  },
];

const PREVIEW_SCHEDULE_REQUESTS: StaffScheduleChangeRequest[] = [
  {
    requestId: 'sreq_preview_1',
    staffUid: 'demo_reception_1',
    staffName: 'Karan Joshi (Preview Reception)',
    staffRole: 'receptionist',
    requestedDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    requestedStartTime: '10:00',
    requestedEndTime: '18:00',
    reason: 'Requesting general shift transition starting next week.',
    status: 'pending',
    createdAtIso: new Date(Date.now() - 2 * 3600000).toISOString(),
    updatedAtIso: new Date(Date.now() - 2 * 3600000).toISOString(),
  },
];

const STAFF_DUTY_STORAGE_KEY = 'gymrev_staff_duty_attendance';
const EXPENSES_STORAGE_KEY = 'gymrev_expenses';

function getInitialExpenses(): ExpenseRecord[] {
  try {
    const raw = localStorage.getItem(EXPENSES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as ExpenseRecord[];
    }
  } catch {
    // Ignore storage read errors
  }
  return [
    {
      expenseId: 'exp_1',
      title: 'Monthly Studio Rent - SP Ring Road',
      category: 'Rent',
      amountInr: 75000,
      dateIso: new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10),
      paymentMethod: 'bank_transfer',
      description: 'Monthly commercial lease payment for main gym facility.',
      recordedByUid: 'demo_owner_1',
      recordedByName: 'Vikram Khade',
      recordedByRole: 'owner',
      createdAtIso: new Date(Date.now() - 5 * 86400000).toISOString(),
    },
    {
      expenseId: 'exp_2',
      title: 'Commercial Electricity Bill',
      category: 'Electricity',
      amountInr: 18400,
      dateIso: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10),
      paymentMethod: 'upi',
      description: 'HVAC & lighting power grid bill.',
      recordedByUid: 'demo_owner_1',
      recordedByName: 'Vikram Khade',
      recordedByRole: 'owner',
      createdAtIso: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
  ];
}

const INVENTORY_STORAGE_KEY = 'gymrev_inventory_items';
const MOVEMENTS_STORAGE_KEY = 'gymrev_inventory_movements';

function getInitialInventoryItems(): InventoryItemRecord[] {
  try {
    const raw = localStorage.getItem(INVENTORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as InventoryItemRecord[];
    }
  } catch {}
  const nowIso = new Date().toISOString();
  return [
    {
      itemId: 'inv_1',
      name: 'Rubber Hex Dumbbell 15kg (Pair)',
      category: 'Gym equipment',
      description: 'Heavy duty commercial rubber coated dumbbells.',
      quantity: 12,
      unit: 'pairs',
      minStockLevel: 4,
      purchasePriceInr: 4500,
      supplierInfo: 'FitPro India',
      condition: 'Good',
      lastUpdatedIso: nowIso,
      createdAtIso: nowIso,
    },
    {
      itemId: 'inv_2',
      name: 'Anti-Slip Yoga Mats',
      category: 'Accessories',
      description: 'Studio mats for yoga and mobility sessions.',
      quantity: 2,
      unit: 'pcs',
      minStockLevel: 5,
      purchasePriceInr: 850,
      supplierInfo: 'YogaEssentials',
      condition: 'Needs maintenance',
      lastUpdatedIso: nowIso,
      createdAtIso: nowIso,
    },
    {
      itemId: 'inv_3',
      name: 'Surface Disinfectant Spray & Wipes',
      category: 'Cleaning supplies',
      description: 'Anti-bacterial gym equipment wipe refills.',
      quantity: 18,
      unit: 'bottles',
      minStockLevel: 6,
      purchasePriceInr: 320,
      supplierInfo: 'HygienePro',
      condition: 'Good',
      lastUpdatedIso: nowIso,
      createdAtIso: nowIso,
    },
  ];
}

function getInitialInventoryMovements(): InventoryMovementRecord[] {
  try {
    const raw = localStorage.getItem(MOVEMENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as InventoryMovementRecord[];
    }
  } catch {}
  return [];
}

function getInitialStaffDutyRecords(): StaffDutyAttendanceRecord[] {
  try {
    const raw = localStorage.getItem(STAFF_DUTY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as StaffDutyAttendanceRecord[];
    }
  } catch {
    // Ignore storage read errors
  }
  const now = Date.now();
  return [
    {
      recordId: 'sduty_1',
      staffId: 'demo_reception_1',
      staffName: 'Karan Joshi (Preview Reception)',
      role: 'receptionist',
      clockInIso: new Date(now - 3.5 * 3600 * 1000).toISOString(),
      shiftType: 'Morning Shift (06:00 - 14:00)',
      status: 'on_duty',
      verifiedMethod: 'manual_terminal',
      terminalLocation: 'SP Ring Road Front Desk Terminal',
      notes: 'Opening desk coverage',
    },
    {
      recordId: 'sduty_2',
      staffId: 'demo_trainer_1',
      staffName: 'Marcus Vance (Preview Trainer)',
      role: 'trainer',
      clockInIso: new Date(now - 2.2 * 3600 * 1000).toISOString(),
      shiftType: 'Morning Shift (06:00 - 14:00)',
      status: 'on_duty',
      verifiedMethod: 'manual_terminal',
      terminalLocation: 'SP Ring Road Front Desk Terminal',
      notes: 'Floor & strength coaching batch',
    },
  ];
}

const INITIAL_PHYSICAL_MEMBERS: PhysicalMemberRecord[] = [
  {
    memberId: 'PHY-1001',
    fullName: 'Rajesh Sharma',
    phone: '+91 98250 44111',
    email: 'rajesh.offline@example.com',
    planName: 'Annual Membership',
    durationLabel: '365-Day Access',
    startDateIso: '2025-01-15',
    expiryDateIso: '2026-01-15',
    status: 'active',
  },
  {
    memberId: 'PHY-1002',
    fullName: 'Priya Nair',
    phone: '+91 98250 44222',
    email: 'priya.offline@example.com',
    planName: 'Female Annual Offer',
    durationLabel: '12 Months',
    startDateIso: '2025-02-01',
    expiryDateIso: '2026-02-01',
    status: 'active',
  },
  {
    memberId: 'PHY-1003',
    fullName: 'Amit Verma',
    phone: '+91 98250 44333',
    email: 'amit.offline@example.com',
    planName: 'Monthly Membership',
    durationLabel: '1 Month Term',
    startDateIso: '2025-11-01',
    expiryDateIso: '2025-12-01',
    status: 'active',
  },
];

const INITIAL_CLAIMS: MembershipClaimRequest[] = [
  {
    claimId: 'claim_901',
    memberId: 'PHY-1003',
    fullName: 'Amit Verma',
    phone: '+91 98250 44333',
    email: 'amit.offline@example.com',
    uid: 'user_demo_amit',
    status: 'pending',
    submittedAtIso: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
];

function getInitialWorkoutPlans(): AdvancedWorkoutPlan[] {
  try {
    const raw = localStorage.getItem(WORKOUT_PLANS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as AdvancedWorkoutPlan[];
    }
  } catch {
    // Ignore storage read errors
  }
  return SAMPLE_ADVANCED_WORKOUT_PLANS;
}

function getInitialPhysicalMembers(): PhysicalMemberRecord[] {
  try {
    const raw = localStorage.getItem(PHYSICAL_MEMBERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as PhysicalMemberRecord[];
    }
  } catch {
    // Ignore storage read errors
  }
  return INITIAL_PHYSICAL_MEMBERS;
}

function getInitialClaims(): MembershipClaimRequest[] {
  try {
    const raw = localStorage.getItem(CLAIMS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as MembershipClaimRequest[];
    }
  } catch {
    // Ignore storage read errors
  }
  return INITIAL_CLAIMS;
}

function getInitialManagedPlans(): ManagedMembershipPlan[] {
  try {
    const raw = localStorage.getItem(PLANS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as ManagedMembershipPlan[];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function getInitialLegalDocData() {
  try {
    const raw = localStorage.getItem(LEGAL_DOCS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<typeof DEFAULT_GYM_LEGAL_CONTENT>;
      return {
        documentVersion: parsed.documentVersion || DEFAULT_GYM_LEGAL_CONTENT.documentVersion,
        gymRulesText: parsed.gymRulesText || DEFAULT_GYM_LEGAL_CONTENT.gymRulesText,
        liabilityWaiverText:
          parsed.liabilityWaiverText || DEFAULT_GYM_LEGAL_CONTENT.liabilityWaiverText,
        healthDeclarationText:
          parsed.healthDeclarationText || DEFAULT_GYM_LEGAL_CONTENT.healthDeclarationText,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    documentVersion: DEFAULT_GYM_LEGAL_CONTENT.documentVersion,
    gymRulesText: DEFAULT_GYM_LEGAL_CONTENT.gymRulesText,
    liabilityWaiverText: DEFAULT_GYM_LEGAL_CONTENT.liabilityWaiverText,
    healthDeclarationText: DEFAULT_GYM_LEGAL_CONTENT.healthDeclarationText,
  };
}

function getInitialSystemConfig(): SystemPreferencesConfig {
  try {
    const raw = localStorage.getItem(SYSTEM_CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeSystemPreferences(JSON.parse(raw) as Partial<SystemPreferencesConfig>);
    }
  } catch {
    // Ignore storage read errors
  }
  return normalizeSystemPreferences(null);
}

function getInitialBranches(): GymBranchRecord[] {
  try {
    const raw = localStorage.getItem(BRANCHES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((b: Record<string, unknown>, idx: number) =>
          normalizeBranchRecord(b, typeof b?.branchId === 'string' ? b.branchId : `branch_${idx}`)
        );
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return [DEFAULT_PRIMARY_BRANCH];
}

export const StaffDashboardPage: React.FC<StaffDashboardPageProps> = ({
  initialSection = 'dashboard',
}) => {
  const { navigate } = useRouter();
  const {
    user,
    profile,
    role,
    staffRole,
    staffPermissions,
    managerPermissionsConfig,
    crowdConfig,
    isVerifiedUser,
    isDemoOverride,
    loading,
    authBusy,
    signOutUser,
    saveManagerPermissions,
    saveCrowdConfig,
    setDemoRole,
  } = useAuth();

  const [activeSection, setActiveSection] = useState<StaffPortalSection>(initialSection);
  const [membersSubTab, setMembersSubTab] = useState<'directory' | 'plans' | 'verification'>('directory');
  const [attendanceSubTab, setAttendanceSubTab] = useState<'checkin' | 'classes'>('checkin');
  const [paymentsSubTab, setPaymentsSubTab] = useState<'ledger' | 'expenses'>('ledger');
  const [trainersSubTab, setTrainersSubTab] = useState<'workouts' | 'exercises'>('workouts');
  const [staffSubTab, setStaffSubTab] = useState<
    'team' | 'coaches' | 'reports' | 'communication' | 'settings'
  >('team');
  const [settingsSubTab, setSettingsSubTab] = useState<
    'reports' | 'plans' | 'communication' | 'club'
  >('reports');
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabKey | undefined>(
    undefined
  );
  const preserveSubTabForSectionRef = useRef<StaffPortalSection | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [focusedMemberUid, setFocusedMemberUid] = useState<string | null>(null);
  const [pendingEnquiryConversion, setPendingEnquiryConversion] = useState<EnquiryRecord | null>(
    null
  );
  const previewInitializedRef = useRef(false);

  // Portal live datasets
  const [members, setMembers] = useState<MemberDirectoryRow[]>([]);
  const [orders, setOrders] = useState<MembershipOrder[]>([]);
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransactionRecord[]>([]);
  const [paymentAuditLogs, setPaymentAuditLogs] = useState<PaymentAuditRecord[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [attendanceAuditLogs, setAttendanceAuditLogs] = useState<AttendanceAuditRecord[]>([]);
  const [expectedPlans, setExpectedPlans] = useState<ExpectedAttendancePlan[]>([]);
  const [staffDutyRecords, setStaffDutyRecords] = useState<StaffDutyAttendanceRecord[]>(
    getInitialStaffDutyRecords
  );
  const [classBookings, setClassBookings] = useState<ClassBookingRecord[]>([]);
  const [scheduleSessions, setScheduleSessions] = useState<ScheduleSession[]>(
    getStoredScheduleSessions
  );
  const [staffRoles, setStaffRoles] = useState<StaffRoleRecord[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitation[]>([]);
  const [gymContent, setGymContent] = useState<GymContentRecord[]>(SAMPLE_GYM_CONTENT);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>(getStoredAnnouncements);
  const [supportTickets, setSupportTickets] = useState<SharedSupportTicketRecord[]>(
    getStoredSupportTickets
  );
  const [managedPlans, setManagedPlans] = useState<ManagedMembershipPlan[]>(getInitialManagedPlans);
  const [workoutPlans, setWorkoutPlans] = useState<AdvancedWorkoutPlan[]>(getInitialWorkoutPlans);
  const [physicalMembers, setPhysicalMembers] = useState<PhysicalMemberRecord[]>(
    getInitialPhysicalMembers
  );
  const [membershipClaims, setMembershipClaims] = useState<MembershipClaimRequest[]>(
    getInitialClaims
  );
  const [legalDocData, setLegalDocData] = useState(getInitialLegalDocData);
  const [systemConfig, setSystemConfig] = useState<SystemPreferencesConfig>(getInitialSystemConfig);
  const [branches, setBranches] = useState<GymBranchRecord[]>(getInitialBranches);
  const [activeBranchFilter, setActiveBranchFilter] = useState<string>('all');
  const [lifecycleState, setLifecycleState] = useState<MembershipLifecycleStateResponse | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(getInitialExpenses);
  const [inventoryItems, setInventoryItems] = useState<InventoryItemRecord[]>(getInitialInventoryItems);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovementRecord[]>(getInitialInventoryMovements);
  const [staffSalaryProfiles, setStaffSalaryProfiles] = useState<StaffSalaryProfileRecord[]>([]);
  const [staffSalaryPayments, setStaffSalaryPayments] = useState<StaffSalaryPaymentRecord[]>([]);
  const [staffScheduleRequests, setStaffScheduleRequests] = useState<StaffScheduleChangeRequest[]>([]);
  const [renewalFollowUps, setRenewalFollowUps] = useState<RenewalFollowUpRecord[]>([
    {
      followUpId: 'fu_preview_1',
      uid: 'demo_member_2',
      memberName: 'Meera Shah (Preview)',
      memberPhone: '+91 98250 22002',
      planId: 'plan-female-annual',
      planName: 'Female Annual Offer',
      expiryDateIso: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
      outcome: 'called',
      nextFollowUpDateIso: new Date().toISOString().slice(0, 10),
      note: 'Spoke with Meera, interested in annual renewal with balance due settlement.',
      staffUid: 'demo_staff_rec',
      staffName: 'Neha Patel (Desk)',
      staffRole: 'receptionist',
      followedUpAtIso: new Date(Date.now() - 3600000 * 4).toISOString(),
      createdAtIso: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
  ]);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const hasLiveBackendStaff = Boolean(
    user && isVerifiedUser && (role === 'staff' || role === 'admin')
  );
  const isAuthorized = hasLiveBackendStaff || isDemoOverride;

  const currentStaffDisplayName =
    profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;

  const hasAssignedClasses = useMemo(() => {
    if (staffRole !== 'trainer') return true;
    const normalizedName = currentStaffDisplayName.trim().toLowerCase();
    if (!normalizedName) return false;
    return scheduleSessions.some((slot) => {
      if (slot.status === 'cancelled') return false;
      const label = (slot.trainerLabel || '').trim().toLowerCase();
      return Boolean(
        label && (label.includes(normalizedName) || normalizedName.includes(label))
      );
    });
  }, [staffRole, currentStaffDisplayName, scheduleSessions]);

  const navigateConsolidatedSection = (rawSec: StaffPortalSection, updateUrl = true) => {
    const res = resolveConsolidatedStaffSection(
      rawSec,
      staffRole,
      staffPermissions,
      hasAssignedClasses
    );
    setActiveSection(res.section);
    if (res.membersSubTab) setMembersSubTab(res.membersSubTab);
    if (res.attendanceSubTab) setAttendanceSubTab(res.attendanceSubTab);
    if (res.paymentsSubTab) setPaymentsSubTab(res.paymentsSubTab);
    if (res.trainersSubTab) setTrainersSubTab(res.trainersSubTab);
    if (res.staffSubTab) setStaffSubTab(res.staffSubTab);
    if (res.settingsSubTab) setSettingsSubTab(res.settingsSubTab);
    if (res.section !== rawSec) {
      preserveSubTabForSectionRef.current = res.section;
    }
    if (res.section !== 'settings') {
      setSettingsInitialTab(undefined);
    }
    if (updateUrl) {
      const targetRoute =
        res.section === 'dashboard'
          ? '/staff'
          : (`/staff/${res.section}` as Parameters<typeof navigate>[0]);
      navigate(targetRoute);
    }
  };

  const openOwnerUpiSettings = () => {
    preserveSubTabForSectionRef.current = 'settings';
    setSettingsSubTab('club');
    setSettingsInitialTab('upi_settings');
    navigateConsolidatedSection('settings', false);
  };

  useEffect(() => {
    const res = resolveConsolidatedStaffSection(
      initialSection,
      staffRole,
      staffPermissions,
      hasAssignedClasses
    );
    setActiveSection(res.section);
    if (preserveSubTabForSectionRef.current === res.section) {
      preserveSubTabForSectionRef.current = null;
    } else {
      if (res.membersSubTab) setMembersSubTab(res.membersSubTab);
      if (res.attendanceSubTab) setAttendanceSubTab(res.attendanceSubTab);
      if (res.paymentsSubTab) setPaymentsSubTab(res.paymentsSubTab);
      if (res.trainersSubTab) setTrainersSubTab(res.trainersSubTab);
      if (res.staffSubTab) setStaffSubTab(res.staffSubTab);
      if (res.settingsSubTab) setSettingsSubTab(res.settingsSubTab);
    }
    if (res.section !== initialSection) {
      preserveSubTabForSectionRef.current = res.section;
      const canonicalRoute =
        res.section === 'dashboard'
          ? '/staff'
          : (`/staff/${res.section}` as Parameters<typeof navigate>[0]);
      navigate(canonicalRoute);
    }
  }, [initialSection, staffRole, staffPermissions, hasAssignedClasses, navigate]);

  // Redirect unauthenticated users ONLY if not in demo preview override
  useEffect(() => {
    if (!loading && !user && !isDemoOverride) {
      navigate('/signin');
    }
  }, [loading, user, isDemoOverride, navigate]);

  // Populate demo preview state once without wiping user preview edits on permission toggles
  useEffect(() => {
    if (hasLiveBackendStaff) {
      previewInitializedRef.current = false;
      return;
    }
    if (!isDemoOverride || previewInitializedRef.current) return;
    previewInitializedRef.current = true;
    setMembers(PREVIEW_MEMBERS);
    setOrders(PREVIEW_ORDERS);
    setPaymentTransactions(PREVIEW_PAYMENTS);
    setPaymentAuditLogs(PREVIEW_PAYMENT_AUDITS);
    setStaffRoles(PREVIEW_STAFF);
    setStaffSalaryProfiles(PREVIEW_SALARY_PROFILES);
    setStaffSalaryPayments(PREVIEW_SALARY_PAYMENTS);
    setStaffScheduleRequests(PREVIEW_SCHEDULE_REQUESTS);
    setAttendanceRecords([
      {
        recordId: 'att_preview_1',
        uid: 'demo_member_1',
        memberName: 'Aarav Patel (Preview)',
        checkInMethod: 'reception_qr',
        recordedBy: 'demo_member_1',
        status: 'checked_in',
        checkInAtMs: Date.now() - 25 * 60000,
        checkInAtIso: new Date(Date.now() - 25 * 60000).toISOString(),
        expectedArrivalTime: '07:00',
        expectedDepartureTime: '08:30',
        locationGranted: true,
        locationStatus: '23.0235, 72.5071 (±25m)',
        notes: 'Scanned reception desk QR',
        createdAtIso: new Date(Date.now() - 25 * 60000).toISOString(),
      },
      {
        recordId: 'att_preview_2',
        uid: 'demo_member_2',
        memberName: 'Meera Shah (Preview)',
        checkInMethod: 'online',
        recordedBy: 'demo_member_2',
        status: 'checked_in',
        checkInAtMs: Date.now() - 45 * 60000,
        checkInAtIso: new Date(Date.now() - 45 * 60000).toISOString(),
        locationGranted: false,
        locationStatus: 'Location permission declined',
        notes: 'Online member dashboard check-in',
        createdAtIso: new Date(Date.now() - 45 * 60000).toISOString(),
      },
    ]);
    const todayPreviewIso = formatIsoDateInTimezoneClient(Date.now());
    setExpectedPlans([
      {
        planId: `exp_demo_member_5_${todayPreviewIso}`,
        uid: 'demo_member_5',
        memberName: 'Aditya Sen (Preview)',
        dateIso: todayPreviewIso,
        expectedArrivalTime: '18:00',
        expectedDepartureTime: '19:30',
        status: 'expected',
        notes: 'Evening strength training window',
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      },
    ]);
    const yesterdayPreviewIso = formatIsoDateInTimezoneClient(Date.now() - 86400000);
    setEnquiries([
      {
        enquiryId: 'enq_preview_1',
        name: 'Devansh Kulkarni',
        phone: '+91 98765 43210',
        email: 'devansh.k@example.com',
        interest: 'Annual Membership (₹5,999)',
        interestedPlanId: 'plan-annual',
        source: 'Website Inquiry Modal',
        message: 'Interested in 6 PM strength coaching tour.',
        status: 'new',
        followUpDate: todayPreviewIso,
        createdAtIso: new Date().toISOString(),
      },
      {
        enquiryId: 'enq_preview_2',
        name: 'Niharika Joshi',
        phone: '+91 98250 11223',
        email: 'niharika.j@example.com',
        interest: 'Female Annual Offer (12–3 PM)',
        interestedPlanId: 'plan-female-annual',
        source: 'Website Contact Trial',
        message: 'Preferred Visit Window: Afternoon | Looking for Zumba & toning guidance.',
        status: 'trial_scheduled',
        followUpDate: todayPreviewIso,
        assignedStaffId: 'demo_staff_rec',
        assignedStaffName: 'Neha Patel (Desk)',
        trialVisits: [
          {
            visitId: 'trl_preview_1',
            visitorName: 'Niharika Joshi',
            visitorPhone: '+91 98250 11223',
            visitDate: todayPreviewIso,
            visitTime: '13:30',
            status: 'scheduled',
            assignedStaffId: 'demo_staff_rec',
            assignedStaffName: 'Neha Patel (Desk)',
            notes: 'Afternoon gym tour and Zumba floor intro',
            updatedAtIso: new Date().toISOString(),
          },
        ],
        interactions: [
          {
            interactionId: 'int_preview_1',
            type: 'call',
            summary: 'Confirmed afternoon trial visit slot for today at 1:30 PM.',
            staffUid: 'demo_staff_rec',
            staffName: 'Neha Patel',
            staffRole: 'receptionist',
            createdAtIso: new Date(Date.now() - 3600000).toISOString(),
          },
        ],
        createdAtIso: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        enquiryId: 'enq_preview_3',
        name: 'Siddharth Rao',
        phone: '+91 98980 55443',
        interest: '3-Month Term Pass (₹4,500)',
        interestedPlanId: 'plan-quarterly',
        source: 'Walk-In',
        message: 'Visited reception, comparing 3-month vs annual pricing.',
        status: 'interested',
        followUpDate: yesterdayPreviewIso,
        assignedStaffId: 'demo_staff_mgr',
        assignedStaffName: 'Kabir Verma (Manager)',
        interactions: [
          {
            interactionId: 'int_preview_2',
            type: 'in_person',
            summary: 'Showed weight floor & shared annual savings comparison.',
            staffUid: 'demo_staff_mgr',
            staffName: 'Kabir Verma',
            staffRole: 'manager',
            createdAtIso: new Date(Date.now() - 2 * 86400000).toISOString(),
          },
        ],
        createdAtIso: new Date(Date.now() - 2 * 86400000).toISOString(),
      },
    ]);
    setAnnouncements(() => {
      const existing = getStoredAnnouncements();
      return existing.length > 0 ? existing : getStoredAnnouncements();
    });
  }, [hasLiveBackendStaff, isDemoOverride]);

  // Listen for local cross-tab / SignInPage claim, announcement, support & schedule updates
  useEffect(() => {
    const handleScheduleEvent = (e: Event) => {
      const custom = e as CustomEvent<ScheduleSession[]>;
      if (Array.isArray(custom.detail)) {
        setScheduleSessions(custom.detail);
      }
    };
    const handleClaimsEvent = (e: Event) => {
      const custom = e as CustomEvent<MembershipClaimRequest[]>;
      if (Array.isArray(custom.detail)) {
        setMembershipClaims(custom.detail);
      }
    };
    const handleAnnouncementsEvent = (e: Event) => {
      const custom = e as CustomEvent<AnnouncementRecord[]>;
      if (Array.isArray(custom.detail)) {
        setAnnouncements(custom.detail);
      }
    };
    const handleSupportTicketsEvent = (e: Event) => {
      const custom = e as CustomEvent<SharedSupportTicketRecord[]>;
      if (Array.isArray(custom.detail)) {
        setSupportTickets(custom.detail);
      }
    };
    window.addEventListener(SCHEDULE_CHANGE_EVENT, handleScheduleEvent);
    window.addEventListener(CLAIMS_CHANGE_EVENT, handleClaimsEvent);
    window.addEventListener(ANNOUNCEMENTS_CHANGE_EVENT, handleAnnouncementsEvent);
    window.addEventListener(SUPPORT_TICKETS_CHANGE_EVENT, handleSupportTicketsEvent);
    return () => {
      window.removeEventListener(SCHEDULE_CHANGE_EVENT, handleScheduleEvent);
      window.removeEventListener(CLAIMS_CHANGE_EVENT, handleClaimsEvent);
      window.removeEventListener(ANNOUNCEMENTS_CHANGE_EVENT, handleAnnouncementsEvent);
      window.removeEventListener(SUPPORT_TICKETS_CHANGE_EVENT, handleSupportTicketsEvent);
    };
  }, []);

  // Live Firestore subscriptions when signed in as verified backend staff/admin
  useEffect(() => {
    if (!hasLiveBackendStaff || !user) return;
    const unsubs: (() => void)[] = [];

    let userDocs: Record<string, Record<string, unknown>> = {};
    let membershipDocs: Record<string, MembershipRecord> = {};
    let expiringSoonWindowDays = 7;

    const rebuildDirectory = () => {
      const list: MemberDirectoryRow[] = Object.entries(userDocs).map(([uid, d]) => {
        const mem = membershipDocs[uid];
        const createdIso =
          d.createdAt && typeof (d.createdAt as { toDate?: () => Date }).toDate === 'function'
            ? (d.createdAt as { toDate: () => Date }).toDate().toISOString()
            : '';
        const effectiveStatus: MembershipLifecycleStatus = mem
          ? evaluateEffectiveMembershipStatus({
              rawStatus: mem.status,
              expiryDateIso: mem.expiryDateIso,
              expiryAtMs: mem.expiryAtMs,
              timezone: mem.timezone || DEFAULT_GYM_TIMEZONE,
              expiringSoonDays: expiringSoonWindowDays,
            })
          : 'inactive';
        return {
          uid,
          displayName: String(d.displayName || 'Member'),
          email: String(d.email || ''),
          phone: String(d.phone || ''),
          preferredGoal: String(d.preferredGoal || ''),
          profileCompleted: Boolean(d.profileCompleted),
          waiverAccepted: Boolean(d.waiverAccepted),
          membershipStatus: effectiveStatus,
          planId: mem?.planId || '',
          planName: mem?.planName || 'No Active Plan',
          durationLabel: mem?.durationLabel || '',
          priceDisplay: mem?.priceDisplay || '',
          startDateIso: mem?.startDateIso,
          expiryDateIso: mem?.expiryDateIso,
          expiryAtMs: mem?.expiryAtMs,
          expiredAtIso: mem?.expiredAtIso,
          suspendedAtIso: mem?.suspendedAtIso,
          cancelledAtIso: mem?.cancelledAtIso,
          suspensionReason: mem?.suspensionReason,
          timezone: mem?.timezone || DEFAULT_GYM_TIMEZONE,
          correctedBy: mem?.correctedBy,
          assignedTrainerId: mem?.assignedTrainerId,
          photoURL: String(d.photoURL || ''),
          joinedAtIso: createdIso || (d.joinedAtIso ? String(d.joinedAtIso) : mem?.startDateIso || ''),
          gender: d.gender ? String(d.gender) : undefined,
          dateOfBirth: d.dateOfBirth ? String(d.dateOfBirth) : undefined,
          address: d.address ? String(d.address) : undefined,
          emergencyContactName: d.emergencyContactName ? String(d.emergencyContactName) : undefined,
          emergencyContactPhone: d.emergencyContactPhone ? String(d.emergencyContactPhone) : undefined,
          branchId: mem?.branchId || (d.branchId ? String(d.branchId) : undefined),
        };
      });
      list.sort((a, b) => a.displayName.localeCompare(b.displayName));
      setMembers(list);
    };

    const safeOnSnapError = () => {
      // If role permissions block a specific collection during preview inspection, fail silently cleanly
    };

    if (staffRole === 'trainer') {
      // Trainers strictly read ONLY memberships assigned to them, and fetch user profiles only for assigned members
      let assignedMemberUids = new Set<string>();
      const trainerMembershipsQuery = query(
        collection(db, 'memberships'),
        where('assignedTrainerId', '==', user.uid)
      );
      unsubs.push(
        onSnapshot(
          trainerMembershipsQuery,
          async (snap) => {
            const nextMem: Record<string, MembershipRecord> = {};
            const nextUids = new Set<string>();
            const allowedStatuses: MembershipLifecycleStatus[] = [
              'inactive',
              'pending_verification',
              'active',
              'expiring_soon',
              'expired',
              'suspended',
              'cancelled',
            ];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              const rawStatus = allowedStatuses.includes(d.status as MembershipLifecycleStatus)
                ? (d.status as MembershipLifecycleStatus)
                : 'inactive';
              nextUids.add(docSnap.id);
              nextMem[docSnap.id] = {
                uid: String(d.uid || docSnap.id),
                planId: String(d.planId || ''),
                planName: String(d.planName || ''),
                durationLabel: String(d.durationLabel || ''),
                priceDisplay: String(d.priceDisplay || ''),
                status: rawStatus,
                assignedTrainerId: d.assignedTrainerId ? String(d.assignedTrainerId) : undefined,
                autoPayConsent: Boolean(d.autoPayConsent),
                startDateIso: d.startDateIso ? String(d.startDateIso) : undefined,
                expiryDateIso: d.expiryDateIso ? String(d.expiryDateIso) : undefined,
                expiryAtMs: typeof d.expiryAtMs === 'number' ? d.expiryAtMs : undefined,
                expiredAtIso: d.expiredAtIso ? String(d.expiredAtIso) : undefined,
                expiredAtMs: typeof d.expiredAtMs === 'number' ? d.expiredAtMs : undefined,
                suspendedAtIso: d.suspendedAtIso ? String(d.suspendedAtIso) : undefined,
                cancelledAtIso: d.cancelledAtIso ? String(d.cancelledAtIso) : undefined,
                suspensionReason: d.suspensionReason ? String(d.suspensionReason) : undefined,
                manualCorrectionReason: d.manualCorrectionReason
                  ? String(d.manualCorrectionReason)
                  : undefined,
                correctedBy: d.correctedBy ? String(d.correctedBy) : undefined,
                timezone: d.timezone ? String(d.timezone) : DEFAULT_GYM_TIMEZONE,
                lastVerifiedOrderId: d.lastVerifiedOrderId
                  ? String(d.lastVerifiedOrderId)
                  : undefined,
                branchId: d.branchId ? String(d.branchId) : undefined,
              };
            });
            membershipDocs = nextMem;

            // Prune previously cached profiles that are no longer assigned
            for (const existingUid of Object.keys(userDocs)) {
              if (!nextUids.has(existingUid)) {
                delete userDocs[existingUid];
              }
            }
            const missingUids = Array.from(nextUids).filter((uid) => !userDocs[uid]);
            assignedMemberUids = nextUids;
            if (missingUids.length > 0) {
              await Promise.all(
                missingUids.map(async (uid) => {
                  try {
                    const uSnap = await getDoc(doc(db, 'users', uid));
                    if (uSnap.exists() && assignedMemberUids.has(uid)) {
                      userDocs[uid] = uSnap.data();
                    }
                  } catch {
                    // Ignore inaccessible doc
                  }
                })
              );
            }
            rebuildDirectory();
          },
          safeOnSnapError
        )
      );
    } else if (staffPermissions.viewMembers) {
      unsubs.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => {
            const next: Record<string, Record<string, unknown>> = {};
            snap.forEach((docSnap) => {
              next[docSnap.id] = docSnap.data();
            });
            userDocs = next;
            rebuildDirectory();
          },
          safeOnSnapError
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'memberships'),
          (snap) => {
            const next: Record<string, MembershipRecord> = {};
            const allowedStatuses: MembershipLifecycleStatus[] = [
              'inactive',
              'pending_verification',
              'active',
              'expiring_soon',
              'expired',
              'suspended',
              'cancelled',
            ];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              const rawStatus = allowedStatuses.includes(d.status as MembershipLifecycleStatus)
                ? (d.status as MembershipLifecycleStatus)
                : 'inactive';
              next[docSnap.id] = {
                uid: String(d.uid || docSnap.id),
                planId: String(d.planId || ''),
                planName: String(d.planName || ''),
                durationLabel: String(d.durationLabel || ''),
                priceDisplay: String(d.priceDisplay || ''),
                status: rawStatus,
                assignedTrainerId: d.assignedTrainerId ? String(d.assignedTrainerId) : undefined,
                autoPayConsent: Boolean(d.autoPayConsent),
                startDateIso: d.startDateIso ? String(d.startDateIso) : undefined,
                expiryDateIso: d.expiryDateIso ? String(d.expiryDateIso) : undefined,
                expiryAtMs: typeof d.expiryAtMs === 'number' ? d.expiryAtMs : undefined,
                expiredAtIso: d.expiredAtIso ? String(d.expiredAtIso) : undefined,
                expiredAtMs: typeof d.expiredAtMs === 'number' ? d.expiredAtMs : undefined,
                suspendedAtIso: d.suspendedAtIso ? String(d.suspendedAtIso) : undefined,
                cancelledAtIso: d.cancelledAtIso ? String(d.cancelledAtIso) : undefined,
                suspensionReason: d.suspensionReason ? String(d.suspensionReason) : undefined,
                manualCorrectionReason: d.manualCorrectionReason
                  ? String(d.manualCorrectionReason)
                  : undefined,
                correctedBy: d.correctedBy ? String(d.correctedBy) : undefined,
                timezone: d.timezone ? String(d.timezone) : DEFAULT_GYM_TIMEZONE,
                lastVerifiedOrderId: d.lastVerifiedOrderId
                  ? String(d.lastVerifiedOrderId)
                  : undefined,
                branchId: d.branchId ? String(d.branchId) : undefined,
              };
            });
            membershipDocs = next;
            rebuildDirectory();
          },
          safeOnSnapError
        )
      );
    } else {
      setMembers([]);
    }

    if (staffPermissions.viewPayments) {
      unsubs.push(
        onSnapshot(
          collection(db, 'membershipOrders'),
          (snap) => {
            const rows: MembershipOrder[] = [];
            const validMethods: PaymentMethodType[] = [
              'upi',
              'front_desk',
              'cash',
              'card',
              'bank_transfer',
            ];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              const rawStr = String(d.paymentMethod || 'upi');
              const rawMethod = (rawStr === 'card' || rawStr === 'cash' || rawStr === 'upi' || rawStr === 'front_desk' || rawStr === 'bank_transfer'
                ? rawStr
                : 'card') as PaymentMethodType;
              rows.push({
                orderId: String(d.orderId || docSnap.id),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || ''),
                memberContact: d.memberContact ? String(d.memberContact) : '',
                planId: String(d.planId || ''),
                planName: String(d.planName || ''),
                durationLabel: String(d.durationLabel || ''),
                priceDisplay: String(d.priceDisplay || ''),
                amountInr: Number(d.amountInr || 0),
                currency: 'INR',
                paymentMethod: validMethods.includes(rawMethod) ? rawMethod : 'upi',
                autoPayConsent: Boolean(d.autoPayConsent),
                status: normalizeOrderStatus(d.status),
                paymentId: d.paymentId ? String(d.paymentId) : undefined,
                transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
                upiId: d.upiId ? String(d.upiId) : undefined,
                beneficiaryName: d.beneficiaryName ? String(d.beneficiaryName) : undefined,
                upiSubmittedAtIso: d.upiSubmittedAtIso ? String(d.upiSubmittedAtIso) : undefined,
                expiresAtIso: d.expiresAtIso ? String(d.expiresAtIso) : undefined,
                paymentDateIso: d.paymentDateIso ? String(d.paymentDateIso) : undefined,
                referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
                receiptNumber: d.receiptNumber ? String(d.receiptNumber) : undefined,
                recordedByUid: d.recordedByUid ? String(d.recordedByUid) : undefined,
                recordedByName: d.recordedByName ? String(d.recordedByName) : undefined,
                recordedByRole: d.recordedByRole ? String(d.recordedByRole) : undefined,
                verifiedByUid: d.verifiedByUid ? String(d.verifiedByUid) : undefined,
                verifiedByName: d.verifiedByName ? String(d.verifiedByName) : undefined,
                verifiedByRole: d.verifiedByRole ? String(d.verifiedByRole) : undefined,
                verifiedAtIso: d.verifiedAtIso ? String(d.verifiedAtIso) : undefined,
                verificationNotes: d.verificationNotes ? String(d.verificationNotes) : undefined,
                rejectedByUid: d.rejectedByUid ? String(d.rejectedByUid) : undefined,
                rejectedByName: d.rejectedByName ? String(d.rejectedByName) : undefined,
                rejectedAtIso: d.rejectedAtIso ? String(d.rejectedAtIso) : undefined,
                rejectedReason: d.rejectedReason ? String(d.rejectedReason) : undefined,
                source:
                  d.source === 'online_checkout' ||
                  d.source === 'staff_offline' ||
                  d.source === 'historical_gateway'
                    ? d.source
                    : d.source
                    ? 'historical_gateway'
                    : undefined,
                failureReason: d.failureReason ? String(d.failureReason) : undefined,
                refundedAmountInr:
                  typeof d.refundedAmountInr === 'number' ? d.refundedAmountInr : undefined,
                refundedAtIso: d.refundedAtIso ? String(d.refundedAtIso) : undefined,
                refundReason: d.refundReason ? String(d.refundReason) : undefined,
                notes: d.notes ? String(d.notes) : undefined,
                branchId: d.branchId ? String(d.branchId) : undefined,
                createdAtIso:
                  d.createdAt && typeof d.createdAt.toDate === 'function'
                    ? d.createdAt.toDate().toISOString()
                    : d.createdAtIso
                    ? String(d.createdAtIso)
                    : '',
              });
            });
            rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            setOrders(rows);
          },
          safeOnSnapError
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'payments'),
          (snap) => {
            const rows: PaymentTransactionRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              const createdIso =
                d.createdAt && typeof d.createdAt.toDate === 'function'
                  ? d.createdAt.toDate().toISOString()
                  : d.createdAtIso
                  ? String(d.createdAtIso)
                  : '';
              rows.push({
                paymentId: String(d.paymentId || docSnap.id),
                orderId: String(d.orderId || ''),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || 'Member'),
                planId: String(d.planId || ''),
                planName: String(d.planName || ''),
                amountInr: Number(d.amountInr || 0),
                currency: 'INR',
                status:
                  d.status === 'captured' ||
                  d.status === 'pending' ||
                  d.status === 'failed' ||
                  d.status === 'refunded' ||
                  d.status === 'partially_refunded' ||
                  d.status === 'adjustment'
                    ? d.status
                    : 'captured',
                method: (d.method as PaymentMethodType) || 'upi',
                paymentDateIso: d.paymentDateIso
                  ? String(d.paymentDateIso)
                  : createdIso.slice(0, 10),
                referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
                transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
                upiId: d.upiId ? String(d.upiId) : undefined,
                receiptNumber: d.receiptNumber ? String(d.receiptNumber) : undefined,
                recordedByUid: d.recordedByUid ? String(d.recordedByUid) : undefined,
                recordedByName: d.recordedByName ? String(d.recordedByName) : undefined,
                recordedByRole: d.recordedByRole ? String(d.recordedByRole) : undefined,
                source:
                  d.source === 'online_checkout' ||
                  d.source === 'staff_offline' ||
                  d.source === 'historical_gateway' ||
                  d.source === 'refund_adjustment'
                    ? d.source
                    : d.source
                    ? 'historical_gateway'
                    : undefined,
                parentPaymentId: d.parentPaymentId ? String(d.parentPaymentId) : undefined,
                adjustmentType: d.adjustmentType as PaymentAdjustmentType | undefined,
                reason: d.reason ? String(d.reason) : undefined,
                notes: d.notes ? String(d.notes) : undefined,
                verificationMethod:
                  d.verificationMethod === 'direct_upi_staff_verified' ||
                  d.verificationMethod === 'staff_offline_counter' ||
                  d.verificationMethod === 'historical_gateway'
                    ? d.verificationMethod
                    : d.verificationMethod
                    ? 'historical_gateway'
                    : undefined,
                branchId: d.branchId ? String(d.branchId) : undefined,
                createdAtIso: createdIso,
              });
            });
            rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            setPaymentTransactions(rows);
          },
          safeOnSnapError
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'paymentAuditLogs'),
          (snap) => {
            const rows: PaymentAuditRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              rows.push({
                auditId: String(d.auditId || docSnap.id),
                action: d.action as PaymentAuditRecord['action'],
                orderId: String(d.orderId || ''),
                paymentId: d.paymentId ? String(d.paymentId) : undefined,
                uid: String(d.uid || ''),
                memberName: String(d.memberName || ''),
                amountInr: Number(d.amountInr || 0),
                paymentMethod: d.paymentMethod as PaymentMethodType | undefined,
                referenceNumber: d.referenceNumber ? String(d.referenceNumber) : undefined,
                paymentDateIso: d.paymentDateIso ? String(d.paymentDateIso) : undefined,
                performedByUid: String(d.performedByUid || ''),
                performedByName: String(d.performedByName || ''),
                performedByRole: String(d.performedByRole || ''),
                reason: d.reason ? String(d.reason) : undefined,
                notes: d.notes ? String(d.notes) : undefined,
                createdAtIso: d.createdAtIso
                  ? String(d.createdAtIso)
                  : d.createdAt && typeof d.createdAt.toDate === 'function'
                  ? d.createdAt.toDate().toISOString()
                  : '',
              });
            });
            rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            setPaymentAuditLogs(rows);
          },
          safeOnSnapError
        )
      );

    } else {
      setOrders([]);
      setPaymentTransactions([]);
      setPaymentAuditLogs([]);
    }

    if (staffRole === 'owner' || staffPermissions.viewFinancialReports) {
      unsubs.push(
        onSnapshot(
          collection(db, 'expenses'),
          (snap) => {
            const rows: ExpenseRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              rows.push({
                expenseId: String(d.expenseId || docSnap.id),
                title: String(d.title || ''),
                category: d.category as ExpenseCategory,
                amountInr: Number(d.amountInr || 0),
                dateIso: String(d.dateIso || new Date().toISOString().slice(0, 10)),
                paymentMethod: (d.paymentMethod as PaymentMethodType) || 'upi',
                description: d.description ? String(d.description) : undefined,
                receiptUrl: d.receiptUrl ? String(d.receiptUrl) : undefined,
                linkedMovementId: d.linkedMovementId ? String(d.linkedMovementId) : undefined,
                linkedInventoryItemId: d.linkedInventoryItemId
                  ? String(d.linkedInventoryItemId)
                  : undefined,
                supplierName: d.supplierName ? String(d.supplierName) : undefined,
                unitCostInr: typeof d.unitCostInr === 'number' ? d.unitCostInr : undefined,
                quantityPurchased:
                  typeof d.quantityPurchased === 'number' ? d.quantityPurchased : undefined,
                recordedByUid: String(d.recordedByUid || ''),
                recordedByName: String(d.recordedByName || ''),
                recordedByRole: String(d.recordedByRole || ''),
                createdAtIso: d.createdAtIso || new Date().toISOString(),
              });
            });
            rows.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
            setExpenses(rows);
          },
          safeOnSnapError
        )
      );
    } else {
      setExpenses([]);
    }

    if (staffPermissions.viewInventory) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'inventoryItems'), limit(250)),
          (snap) => {
            if (snap.empty) {
              setInventoryItems([]);
              return;
            }
            const rows: InventoryItemRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              rows.push({
                itemId: String(d.itemId || docSnap.id),
                name: String(d.name || ''),
                category: (d.category as InventoryItemRecord['category']) || 'Other',
                description: d.description ? String(d.description) : undefined,
                quantity: Number(d.quantity || 0),
                unit: String(d.unit || 'pcs'),
                minStockLevel: Number(d.minStockLevel ?? 1),
                purchasePriceInr:
                  typeof d.purchasePriceInr === 'number' ? d.purchasePriceInr : undefined,
                supplierInfo: d.supplierInfo ? String(d.supplierInfo) : undefined,
                purchaseDateIso: d.purchaseDateIso ? String(d.purchaseDateIso) : undefined,
                condition: (d.condition as InventoryItemRecord['condition']) || 'Good',
                maintenanceNotes: d.maintenanceNotes ? String(d.maintenanceNotes) : undefined,
                imageUrl: d.imageUrl ? String(d.imageUrl) : undefined,
                lastUpdatedByName: d.lastUpdatedByName ? String(d.lastUpdatedByName) : undefined,
                lastUpdatedIso: d.lastUpdatedIso
                  ? String(d.lastUpdatedIso)
                  : new Date().toISOString(),
                createdAtIso: d.createdAtIso
                  ? String(d.createdAtIso)
                  : new Date().toISOString(),
                branchId: d.branchId ? String(d.branchId) : undefined,
              });
            });
            rows.sort((a, b) => b.lastUpdatedIso.localeCompare(a.lastUpdatedIso));
            setInventoryItems(rows);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'inventoryItems')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'inventoryMovements'), orderBy('timestampIso', 'desc'), limit(300)),
          (snap) => {
            const rows: InventoryMovementRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              rows.push({
                movementId: String(d.movementId || docSnap.id),
                itemId: String(d.itemId || ''),
                itemName: String(d.itemName || ''),
                delta: Number(d.delta || 0),
                previousQuantity: Number(d.previousQuantity || 0),
                newQuantity: Number(d.newQuantity || 0),
                movementType:
                  (d.movementType as InventoryMovementRecord['movementType']) || 'adjusted',
                reason: String(d.reason || ''),
                linkedExpenseId: d.linkedExpenseId ? String(d.linkedExpenseId) : undefined,
                supplierName: d.supplierName ? String(d.supplierName) : undefined,
                unitCostInr: typeof d.unitCostInr === 'number' ? d.unitCostInr : undefined,
                purchaseDateIso: d.purchaseDateIso ? String(d.purchaseDateIso) : undefined,
                recordedByUid: String(d.recordedByUid || ''),
                recordedByName: String(d.recordedByName || ''),
                recordedByRole: String(d.recordedByRole || ''),
                timestampIso: d.timestampIso
                  ? String(d.timestampIso)
                  : new Date().toISOString(),
              });
            });
            rows.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
            setInventoryMovements(rows);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'inventoryMovements')
        )
      );
    } else {
      setInventoryItems([]);
      setInventoryMovements([]);
    }

    if (staffPermissions.viewEnquiries) {
      unsubs.push(
        onSnapshot(
          collection(db, 'enquiries'),
          (snap) => {
            const rows: EnquiryRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              const interactions = Array.isArray(d.interactions)
                ? (d.interactions as EnquiryInteractionRecord[])
                : undefined;
              const trialVisits = Array.isArray(d.trialVisits)
                ? (d.trialVisits as EnquiryTrialVisitRecord[])
                : undefined;
              rows.push({
                enquiryId: String(d.enquiryId || docSnap.id),
                name: String(d.name || ''),
                phone: String(d.phone || ''),
                email: d.email ? String(d.email) : undefined,
                interest: String(d.interest || ''),
                interestedPlanId: d.interestedPlanId ? String(d.interestedPlanId) : undefined,
                source: d.source ? String(d.source) : undefined,
                message: d.message ? String(d.message) : undefined,
                status: normalizeEnquiryStatus(d.status),
                followUpDate: d.followUpDate ? String(d.followUpDate) : undefined,
                assignedStaffId: d.assignedStaffId ? String(d.assignedStaffId) : undefined,
                assignedStaffName: d.assignedStaffName ? String(d.assignedStaffName) : undefined,
                notes: d.notes ? String(d.notes) : undefined,
                interactions,
                trialVisits,
                convertedMemberUid: d.convertedMemberUid ? String(d.convertedMemberUid) : undefined,
                convertedMemberName: d.convertedMemberName ? String(d.convertedMemberName) : undefined,
                convertedAtIso: d.convertedAtIso ? String(d.convertedAtIso) : undefined,
                createdAtIso:
                  d.createdAt && typeof d.createdAt.toDate === 'function'
                    ? d.createdAt.toDate().toISOString()
                    : docSnap.metadata.hasPendingWrites
                    ? new Date().toISOString()
                    : '',
                updatedAtIso:
                  d.updatedAt && typeof d.updatedAt.toDate === 'function'
                    ? d.updatedAt.toDate().toISOString()
                    : undefined,
              });
            });
            rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            setEnquiries(rows);
          },
          safeOnSnapError
        )
      );
    } else {
      setEnquiries([]);
    }

    if (staffPermissions.viewAttendance) {
      unsubs.push(
        onSnapshot(
          collection(db, 'attendanceRecords'),
          (snap) => {
            const rows: AttendanceRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              const createdIso =
                d.createdAt && typeof d.createdAt.toDate === 'function'
                  ? d.createdAt.toDate().toISOString()
                  : d.createdAtIso
                  ? String(d.createdAtIso)
                  : '';
              const checkInIso = d.checkInAtIso ? String(d.checkInAtIso) : createdIso;
              const checkInMs =
                typeof d.checkInAtMs === 'number'
                  ? d.checkInAtMs
                  : checkInIso
                  ? Date.parse(checkInIso) || undefined
                  : undefined;
              const normalizedStatus: AttendanceStatus =
                d.status === 'checked_in'
                  ? 'checked_in'
                  : d.status === 'checked_out'
                  ? 'checked_out'
                  : 'checked_out';

              rows.push({
                recordId: String(d.recordId || docSnap.id),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || ''),
                checkInMethod: (d.checkInMethod as AttendanceCheckInMethod) || 'front_desk',
                recordedBy: String(d.recordedBy || ''),
                status: normalizedStatus,
                checkInAtMs: checkInMs,
                checkInAtIso: checkInIso || undefined,
                departureAtMs: typeof d.departureAtMs === 'number' ? d.departureAtMs : undefined,
                departureAtIso: d.departureAtIso ? String(d.departureAtIso) : undefined,
                departureMethod: d.departureMethod
                  ? (d.departureMethod as AttendanceRecord['departureMethod'])
                  : undefined,
                durationMinutes:
                  typeof d.durationMinutes === 'number' ? d.durationMinutes : undefined,
                expectedArrivalTime: d.expectedArrivalTime
                  ? String(d.expectedArrivalTime)
                  : undefined,
                expectedDepartureTime: d.expectedDepartureTime
                  ? String(d.expectedDepartureTime)
                  : undefined,
                locationGranted:
                  typeof d.locationGranted === 'boolean' ? d.locationGranted : undefined,
                locationStatus: d.locationStatus ? String(d.locationStatus) : undefined,
                correctedBy: d.correctedBy ? String(d.correctedBy) : undefined,
                correctionReason: d.correctionReason ? String(d.correctionReason) : undefined,
                notes: d.notes ? String(d.notes) : undefined,
                branchId: d.branchId ? String(d.branchId) : undefined,
                createdAtIso: createdIso || checkInIso,
                updatedAtIso: d.updatedAtIso ? String(d.updatedAtIso) : undefined,
              });
            });
            rows.sort((a, b) =>
              (b.checkInAtIso || b.createdAtIso).localeCompare(a.checkInAtIso || a.createdAtIso)
            );
            setAttendanceRecords(rows);
            void syncAttendanceRecordsWithServer(rows);
          },
          safeOnSnapError
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'attendanceAuditLogs'),
          (snap) => {
            const rows: AttendanceAuditRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              rows.push({
                auditId: String(d.auditId || docSnap.id),
                recordId: String(d.recordId || ''),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || ''),
                action: 'attendance_corrected',
                previousStatus: d.previousStatus as AttendanceStatus | undefined,
                nextStatus: (d.nextStatus as AttendanceStatus) || 'checked_out',
                previousMethod: d.previousMethod as AttendanceCheckInMethod | undefined,
                nextMethod: (d.nextMethod as AttendanceCheckInMethod) || 'front_desk',
                previousCheckInAtIso: d.previousCheckInAtIso
                  ? String(d.previousCheckInAtIso)
                  : undefined,
                nextCheckInAtIso: d.nextCheckInAtIso ? String(d.nextCheckInAtIso) : undefined,
                previousDepartureAtIso: d.previousDepartureAtIso
                  ? String(d.previousDepartureAtIso)
                  : undefined,
                nextDepartureAtIso: d.nextDepartureAtIso ? String(d.nextDepartureAtIso) : undefined,
                performedByUid: String(d.performedByUid || ''),
                performedByName: String(d.performedByName || ''),
                performedByRole: String(d.performedByRole || ''),
                reason: String(d.reason || ''),
                notes: d.notes ? String(d.notes) : undefined,
                createdAtIso: d.createdAtIso
                  ? String(d.createdAtIso)
                  : d.createdAt && typeof d.createdAt.toDate === 'function'
                  ? d.createdAt.toDate().toISOString()
                  : '',
              });
            });
            rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            setAttendanceAuditLogs(rows);
          },
          safeOnSnapError
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'expectedAttendancePlans'),
          (snap) => {
            const rows: ExpectedAttendancePlan[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              rows.push({
                planId: String(d.planId || docSnap.id),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || 'Member'),
                dateIso: String(d.dateIso || ''),
                expectedArrivalTime: String(d.expectedArrivalTime || ''),
                expectedDepartureTime: d.expectedDepartureTime
                  ? String(d.expectedDepartureTime)
                  : undefined,
                status:
                  d.status === 'arrived' || d.status === 'cancelled' ? d.status : 'expected',
                notes: d.notes ? String(d.notes) : undefined,
                createdAtIso: d.createdAtIso ? String(d.createdAtIso) : new Date().toISOString(),
                updatedAtIso: d.updatedAtIso ? String(d.updatedAtIso) : new Date().toISOString(),
              });
            });
            rows.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
            setExpectedPlans(rows);
          },
          safeOnSnapError
        )
      );
    } else {
      setAttendanceRecords([]);
      setAttendanceAuditLogs([]);
      setExpectedPlans([]);
    }

    if (staffRole !== 'trainer' && (staffPermissions.viewClasses || staffPermissions.manageClasses || staffRole === 'owner')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'classBookings'),
          (snap) => {
            const rows: ClassBookingRecord[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              const rawStatus = String(d.status || 'booked');
              const normalizedStatus: ClassBookingRecord['status'] =
                rawStatus === 'cancelled' ||
                rawStatus === 'waitlisted' ||
                rawStatus === 'promoted' ||
                rawStatus === 'expired'
                  ? rawStatus
                  : 'booked';
              rows.push({
                bookingId: String(d.bookingId || docSnap.id),
                classId: d.classId ? String(d.classId) : undefined,
                uid: String(d.uid || ''),
                memberName: String(d.memberName || ''),
                classTitle: String(d.classTitle || ''),
                dayLabel: String(d.dayLabel || ''),
                slotLabel: String(d.slotLabel || ''),
                status: normalizedStatus,
                waitlistPosition:
                  typeof d.waitlistPosition === 'number' ? d.waitlistPosition : undefined,
                offerExpiresAtIso: d.offerExpiresAtIso ? String(d.offerExpiresAtIso) : undefined,
                promotedAtIso: d.promotedAtIso ? String(d.promotedAtIso) : undefined,
              });
            });
            setClassBookings(rows);
          },
          safeOnSnapError
        )
      );
    } else {
      setClassBookings([]);
    }

    unsubs.push(
      onSnapshot(
        collection(db, 'staffRoles'),
        (snap) => {
          const rows: StaffRoleRecord[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            rows.push({
              uid: String(d.uid || docSnap.id),
              email: String(d.email || ''),
              displayName: String(d.displayName || 'Staff'),
              role: (d.role as StaffRoleRecord['role']) || 'trainer',
              inviteId: d.inviteId ? String(d.inviteId) : undefined,
              active: Boolean(d.active),
              specialty: d.specialty ? String(d.specialty) : undefined,
              qualifications: d.qualifications ? String(d.qualifications) : undefined,
              phone: d.phone ? String(d.phone) : undefined,
              photoURL: d.photoURL ? String(d.photoURL) : undefined,
              address: d.address ? String(d.address) : undefined,
              emergencyContactName: d.emergencyContactName ? String(d.emergencyContactName) : undefined,
              emergencyContactPhone: d.emergencyContactPhone ? String(d.emergencyContactPhone) : undefined,
              joiningDate: d.joiningDate ? String(d.joiningDate) : undefined,
              employmentStatus:
                d.employmentStatus === 'on_leave' || d.employmentStatus === 'inactive'
                  ? d.employmentStatus
                  : d.active === false
                  ? 'inactive'
                  : 'active',
              responsibilities: d.responsibilities ? String(d.responsibilities) : undefined,
              weeklySchedule: d.weeklySchedule
                ? normalizeWeeklySchedule(d.weeklySchedule as Partial<StaffWeeklySchedule>)
                : undefined,
              branchId: d.branchId ? String(d.branchId) : undefined,
              primaryBranchId: d.primaryBranchId ? String(d.primaryBranchId) : undefined,
              assignedBranchIds: Array.isArray(d.assignedBranchIds)
                ? d.assignedBranchIds.map((b: unknown) => String(b)).filter(Boolean)
                : undefined,
            });
          });
          rows.sort((a, b) => a.displayName.localeCompare(b.displayName));
          setStaffRoles(rows);
          void syncStaffRolesWithServer(
            rows.map((r) => ({
              uid: r.uid,
              role: r.role,
              active: r.active,
              email: r.email,
              primaryBranchId: r.primaryBranchId,
              assignedBranchIds: r.assignedBranchIds,
            }))
          );
        },
        safeOnSnapError
      )
    );

    if (staffPermissions.manageStaff || staffPermissions.viewStaff || staffRole === 'owner') {
      unsubs.push(
        onSnapshot(
          collection(db, 'staffInvitations'),
          (snap) => {
            const rows: StaffInvitation[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              rows.push({
                inviteId: String(d.inviteId || docSnap.id),
                email: String(d.email || ''),
                fullName: String(d.fullName || ''),
                role: (d.role as StaffInvitation['role']) || 'trainer',
                status:
                  d.status === 'accepted' || d.status === 'revoked' ? d.status : 'pending',
                invitedBy: String(d.invitedBy || ''),
              });
            });
            setInvitations(rows);
          },
          safeOnSnapError
        )
      );
    }

    // Staff Schedule Change Requests (Authorized managers/owners see all; other staff query own only)
    const canViewAllRequests =
      staffRole === 'owner' || staffPermissions.manageStaff || staffPermissions.viewStaff;
    unsubs.push(
      onSnapshot(
        canViewAllRequests
          ? collection(db, 'staffScheduleRequests')
          : query(collection(db, 'staffScheduleRequests'), where('staffUid', '==', user.uid)),
        (snap) => {
          const rows: StaffScheduleChangeRequest[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              requestId: String(d.requestId || docSnap.id),
              staffUid: String(d.staffUid || ''),
              staffName: String(d.staffName || 'Staff'),
              staffRole: (d.staffRole as StaffPortalRole) || 'receptionist',
              requestedDays: Array.isArray(d.requestedDays) ? d.requestedDays : ['Monday'],
              requestedStartTime: String(d.requestedStartTime || '06:00'),
              requestedEndTime: String(d.requestedEndTime || '14:00'),
              reason: String(d.reason || ''),
              status:
                d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
              reviewedByUid: d.reviewedByUid ? String(d.reviewedByUid) : undefined,
              reviewedByName: d.reviewedByName ? String(d.reviewedByName) : undefined,
              reviewNotes: d.reviewNotes ? String(d.reviewNotes) : undefined,
              createdAtIso: String(d.createdAtIso || new Date().toISOString()),
              updatedAtIso: String(d.updatedAtIso || new Date().toISOString()),
            };
          });
          rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
          setStaffScheduleRequests(rows);
        },
        safeOnSnapError
      )
    );

    // Private Staff Salary Data (Strictly Owner / viewStaffSalary authorized only)
    if (canAccessStaffSalary(staffRole, staffPermissions)) {
      unsubs.push(
        onSnapshot(
          collection(db, 'staffSalaries'),
          (snap) => {
            const rows: StaffSalaryProfileRecord[] = snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                staffUid: String(d.staffUid || docSnap.id),
                salaryAmountInr: Number(d.salaryAmountInr || 0),
                paymentFrequency:
                  (d.paymentFrequency as StaffSalaryProfileRecord['paymentFrequency']) || 'monthly',
                notes: d.notes ? String(d.notes) : undefined,
                updatedByUid: String(d.updatedByUid || ''),
                updatedByName: d.updatedByName ? String(d.updatedByName) : undefined,
                updatedAtIso: String(d.updatedAtIso || new Date().toISOString()),
              };
            });
            setStaffSalaryProfiles(rows);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'staffSalaries')
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'staffSalaryPayments'),
          (snap) => {
            const rows: StaffSalaryPaymentRecord[] = snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                paymentId: String(d.paymentId || docSnap.id),
                staffUid: String(d.staffUid || ''),
                staffName: String(d.staffName || ''),
                amountInr: Number(d.amountInr || 0),
                paymentDateIso: String(d.paymentDateIso || new Date().toISOString().slice(0, 10)),
                paymentFrequency:
                  (d.paymentFrequency as StaffSalaryPaymentRecord['paymentFrequency']) || 'monthly',
                paymentMethod:
                  (d.paymentMethod as StaffSalaryPaymentRecord['paymentMethod']) || 'bank_transfer',
                notes: d.notes ? String(d.notes) : undefined,
                recordedByUid: String(d.recordedByUid || ''),
                recordedByName: String(d.recordedByName || ''),
                createdAtIso: String(d.createdAtIso || new Date().toISOString()),
              };
            });
            rows.sort((a, b) => b.paymentDateIso.localeCompare(a.paymentDateIso));
            setStaffSalaryPayments(rows);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'staffSalaryPayments')
        )
      );
    } else {
      setStaffSalaryProfiles([]);
      setStaffSalaryPayments([]);
    }

    unsubs.push(
      onSnapshot(
        collection(db, 'gymContent'),
        (snap) => {
          const remote = snap.docs.map((d) => d.data() as GymContentRecord);
          setGymContent([
            ...remote,
            ...SAMPLE_GYM_CONTENT.filter((s) => !remote.some((r) => r.contentId === s.contentId)),
          ]);
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'announcements'),
        (snap) => {
          const rows: AnnouncementRecord[] = snap.docs.map((d) => d.data() as AnnouncementRecord);
          rows.sort((a, b) => b.publishDateIso.localeCompare(a.publishDateIso));
          setAnnouncements(rows);
          saveStoredAnnouncements(rows);
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'membershipPlans'),
        (snap) => {
          const rows: ManagedMembershipPlan[] = snap.docs.map(
            (d) => d.data() as ManagedMembershipPlan
          );
          setManagedPlans(rows);
          try {
            localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(rows));
            window.dispatchEvent(new CustomEvent(PLANS_CHANGE_EVENT, { detail: rows }));
          } catch {
            // Ignore storage errors
          }
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'classSchedule'),
        (snap) => {
          if (snap.empty) return;
          const rows: ScheduleSession[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: String(d.id || docSnap.id),
              day: (d.day as ScheduleSession['day']) || 'Monday',
              slotLabel: String(d.slotLabel || ''),
              className: String(d.className || ''),
              category: (d.category as ScheduleSession['category']) || 'Conditioning',
              trainerLabel: String(d.trainerLabel || 'Certified Coach'),
              durationLabel: String(d.durationLabel || '60 min'),
              sampleCapacityLabel: String(d.sampleCapacityLabel || '20 spots'),
              maxCapacity: typeof d.maxCapacity === 'number' ? d.maxCapacity : undefined,
              promotionWindowSeconds:
                typeof d.promotionWindowSeconds === 'number' ? d.promotionWindowSeconds : undefined,
              status: d.status === 'cancelled' ? 'cancelled' : 'active',
              description: String(d.description || ''),
              isSample: Boolean(d.isSample),
              publicVisible: d.publicVisible !== false,
              branchId: d.branchId ? String(d.branchId) : undefined,
            };
          });
          setScheduleSessions(rows);
          saveStoredScheduleSessions(rows);
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'staffDutyAttendance'),
        (snap) => {
          if (snap.empty) return;
          const rows: StaffDutyAttendanceRecord[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              recordId: String(d.recordId || docSnap.id),
              staffId: String(d.staffId || ''),
              staffName: String(d.staffName || 'Staff'),
              role: (d.role as StaffPortalRole) || 'receptionist',
              clockInIso: String(d.clockInIso || new Date().toISOString()),
              clockOutIso: d.clockOutIso ? String(d.clockOutIso) : undefined,
              shiftType: (d.shiftType as StaffShiftType) || 'Morning Shift (06:00 - 14:00)',
              status: d.status === 'completed' ? 'completed' : 'on_duty',
              notes: d.notes ? String(d.notes) : undefined,
              verifiedMethod: 'manual_terminal',
              terminalLocation: d.terminalLocation ? String(d.terminalLocation) : undefined,
            };
          });
          rows.sort((a, b) => b.clockInIso.localeCompare(a.clockInIso));
          setStaffDutyRecords(rows);
          try {
            localStorage.setItem(STAFF_DUTY_STORAGE_KEY, JSON.stringify(rows));
          } catch {
            // Ignore storage errors
          }
        },
        safeOnSnapError
      )
    );

    if (staffRole === 'trainer') {
      const mergedWorkoutMap = new Map<string, AdvancedWorkoutPlan>();
      const flushWorkouts = () => {
        const rows = Array.from(mergedWorkoutMap.values());
        setWorkoutPlans(rows);
        try {
          localStorage.setItem(WORKOUT_PLANS_STORAGE_KEY, JSON.stringify(rows));
        } catch {
          // Ignore storage errors
        }
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'workoutPlans'), where('trainerId', '==', user.uid)),
          (snap) => {
            snap.docs.forEach((d) => {
              const p = d.data() as AdvancedWorkoutPlan;
              mergedWorkoutMap.set(p.planId || d.id, p);
            });
            flushWorkouts();
          },
          safeOnSnapError
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'workoutPlans'), where('assignmentType', '==', 'all')),
          (snap) => {
            snap.docs.forEach((d) => {
              const p = d.data() as AdvancedWorkoutPlan;
              mergedWorkoutMap.set(p.planId || d.id, p);
            });
            flushWorkouts();
          },
          safeOnSnapError
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          collection(db, 'workoutPlans'),
          (snap) => {
            if (snap.empty) return;
            const rows = snap.docs.map((d) => d.data() as AdvancedWorkoutPlan);
            setWorkoutPlans(rows);
            try {
              localStorage.setItem(WORKOUT_PLANS_STORAGE_KEY, JSON.stringify(rows));
            } catch {
              // Ignore storage errors
            }
          },
          safeOnSnapError
        )
      );
    }

    if (
      staffRole === 'owner' ||
      staffPermissions.verifyPayments ||
      staffPermissions.editMembers ||
      staffPermissions.manageMemberships
    ) {
      unsubs.push(
        onSnapshot(
          collection(db, 'physicalMembers'),
          (snap) => {
            if (snap.empty) return;
            const rows = snap.docs.map((d) => d.data() as PhysicalMemberRecord);
            setPhysicalMembers(rows);
            try {
              localStorage.setItem(PHYSICAL_MEMBERS_STORAGE_KEY, JSON.stringify(rows));
            } catch {
              // Ignore storage errors
            }
          },
          safeOnSnapError
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'membershipClaims'),
          (snap) => {
            if (snap.empty) return;
            const rows = snap.docs.map((d) => d.data() as MembershipClaimRequest);
            rows.sort((a, b) => b.submittedAtIso.localeCompare(a.submittedAtIso));
            setMembershipClaims(rows);
            try {
              localStorage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(rows));
            } catch {
              // Ignore storage errors
            }
          },
          safeOnSnapError
        )
      );
    } else {
      setPhysicalMembers([]);
      setMembershipClaims([]);
    }

    if (
      staffRole !== 'trainer' &&
      (staffRole === 'owner' || staffPermissions.viewMembers || staffRole === 'receptionist')
    ) {
      unsubs.push(
        onSnapshot(
          collection(db, 'supportTickets'),
          (snap) => {
            const rows: SharedSupportTicketRecord[] = snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                ticketId: String(d.ticketId || docSnap.id),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || 'Member'),
                subject: String(d.subject || ''),
                category: (d.category as SharedSupportTicketRecord['category']) || 'General enquiry',
                description: String(d.description || ''),
                status: (d.status as SharedSupportTicketRecord['status']) || 'Open',
                staffResponse: d.staffResponse ? String(d.staffResponse) : undefined,
                createdAtIso:
                  d.createdAt && typeof d.createdAt.toDate === 'function'
                    ? d.createdAt.toDate().toISOString()
                    : String(d.createdAtIso || ''),
              };
            });
            rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            setSupportTickets(rows);
            saveStoredSupportTickets(rows);
          },
          safeOnSnapError
        )
      );
    } else if (staffRole === 'trainer') {
      setSupportTickets([]);
    }

    unsubs.push(
      onSnapshot(
        doc(db, 'gymSettings', 'legal'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            const nextLegal = {
              documentVersion: String(
                d.documentVersion || DEFAULT_GYM_LEGAL_CONTENT.documentVersion
              ),
              gymRulesText: String(d.gymRulesText || DEFAULT_GYM_LEGAL_CONTENT.gymRulesText),
              liabilityWaiverText: String(
                d.liabilityWaiverText || DEFAULT_GYM_LEGAL_CONTENT.liabilityWaiverText
              ),
              healthDeclarationText: String(
                d.healthDeclarationText || DEFAULT_GYM_LEGAL_CONTENT.healthDeclarationText
              ),
            };
            setLegalDocData(nextLegal);
            try {
              localStorage.setItem(LEGAL_DOCS_STORAGE_KEY, JSON.stringify(nextLegal));
            } catch {
              // Ignore storage errors
            }
          }
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'gymSettings', 'membershipConfig'),
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data();
          const soonDays = typeof d.expiringSoonDays === 'number' ? d.expiringSoonDays : 7;
          expiringSoonWindowDays = soonDays;
          rebuildDirectory();
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'gymSettings', 'systemConfig'),
        (snap) => {
          if (!snap.exists()) return;
          const normalized = normalizeSystemPreferences(snap.data());
          setSystemConfig(normalized);
          try {
            localStorage.setItem(SYSTEM_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
          } catch {
            // Ignore storage errors
          }
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'branches'),
        (snap) => {
          if (snap.empty) {
            setBranches([DEFAULT_PRIMARY_BRANCH]);
            return;
          }
          const rows = snap.docs.map((docSnap) =>
            normalizeBranchRecord(docSnap.data(), docSnap.id)
          );
          rows.sort((a, b) => {
            if (a.isPrimary && !b.isPrimary) return -1;
            if (!a.isPrimary && b.isPrimary) return 1;
            return a.name.localeCompare(b.name);
          });
          setBranches(rows);
          try {
            localStorage.setItem(BRANCHES_STORAGE_KEY, JSON.stringify(rows));
          } catch {
            // Ignore storage errors
          }
        },
        safeOnSnapError
      )
    );

    return () => unsubs.forEach((fn) => fn());
  }, [
    hasLiveBackendStaff,
    user,
    staffRole,
    staffPermissions.viewPayments,
    staffPermissions.verifyPayments,
    staffPermissions.viewMembers,
    staffPermissions.editMembers,
    staffPermissions.manageMemberships,
    staffPermissions.viewAttendance,
    staffPermissions.viewClasses,
    staffPermissions.manageClasses,
    staffPermissions.viewEnquiries,
    staffPermissions.viewStaff,
    staffPermissions.manageStaff,
    staffPermissions.viewStaffSalary,
    staffPermissions.viewInventory,
  ]);

  // Synchronize & poll automated membership lifecycle engine
  useEffect(() => {
    if (!isAuthorized) return;
    let active = true;

    const syncNow = async () => {
      if (members.length > 0) {
        const res = await syncMembershipsWithServer(
          members.map((m) => ({
            uid: m.uid,
            memberName: m.displayName,
            memberEmail: m.email,
            planId: m.planId,
            planName: m.planName,
            durationLabel: m.durationLabel,
            priceDisplay: m.priceDisplay,
            status: m.membershipStatus,
            startDateIso: m.startDateIso,
            expiryDateIso: m.expiryDateIso,
            expiryAtMs: m.expiryAtMs,
            expiredAtIso: m.expiredAtIso,
            suspendedAtIso: m.suspendedAtIso,
            cancelledAtIso: m.cancelledAtIso,
            suspensionReason: m.suspensionReason,
            timezone: m.timezone || DEFAULT_GYM_TIMEZONE,
          }))
        );
        if (active && res) {
          setLifecycleState(res);
          const alreadyPersisted = Boolean((res as any).syncOutcome?.sweepResult?.persistedInFirestore);
          if (!alreadyPersisted && hasLiveBackendStaff && user && (staffPermissions.manageMemberships || staffRole === 'owner')) {
            const serverMap = new Map(res.memberships.map((m) => [String(m.uid), m]));
            for (const row of members) {
              const srv = serverMap.get(row.uid);
              if (!srv) continue;
              if (
                (srv.status === 'expired' || srv.status === 'expiring_soon') &&
                srv.status !== row.membershipStatus &&
                (row.membershipStatus === 'active' || row.membershipStatus === 'expiring_soon')
              ) {
                try {
                  const memRef = doc(db, 'memberships', row.uid);
                  const existingSnap = await getDoc(memRef);
                  if (existingSnap.exists()) {
                    await updateDoc(memRef, {
                      status: srv.status,
                      ...(srv.expiredAtIso ? { expiredAtIso: String(srv.expiredAtIso) } : {}),
                      ...(typeof srv.expiredAtMs === 'number' ? { expiredAtMs: srv.expiredAtMs } : {}),
                      updatedAt: serverTimestamp(),
                    });
                  }
                } catch {
                  // Non-blocking sync write
                }
              }
            }
          }
        }
      } else {
        const res = await fetchMembershipLifecycleState();
        if (active && res) setLifecycleState(res);
      }
    };

    void syncNow();
    const interval = window.setInterval(() => {
      void fetchMembershipLifecycleState().then((res) => {
        if (active && res) setLifecycleState(res);
      });
    }, 30000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isAuthorized, members]);

  useEffect(() => {
    if (!isAuthorized || staffRoles.length === 0) return;
    void syncStaffRolesWithServer(
      staffRoles.map((r) => ({
        uid: r.uid,
        role: r.role,
        active: r.active,
        email: r.email,
        primaryBranchId: r.primaryBranchId,
        assignedBranchIds: r.assignedBranchIds,
      })),
      {
        managerManualAttendanceCorrection: managerPermissionsConfig.manualAttendanceCorrection,
        multiBranchEnabled: systemConfig.multiBranchEnabled,
      }
    );
  }, [
    isAuthorized,
    staffRoles,
    managerPermissionsConfig.manualAttendanceCorrection,
    systemConfig.multiBranchEnabled,
  ]);

  useEffect(() => {
    if (!isAuthorized || !staffPermissions.viewAttendance) return;
    if (attendanceRecords.length > 0) {
      void syncAttendanceRecordsWithServer(attendanceRecords);
    }
    let active = true;
    const loadServerAttendance = async () => {
      const state = await fetchAttendanceStateApi({ role: staffRole });
      if (!active || !state) return;
      if (state.recentRecords && state.recentRecords.length > 0) {
        setAttendanceRecords((prev) => {
          if (prev.length === 0) return state.recentRecords!;
          const mergedMap = new Map(prev.map((r) => [r.recordId, r]));
          state.recentRecords!.forEach((sr) => {
            mergedMap.set(sr.recordId, sr);
          });
          return Array.from(mergedMap.values()).sort((a, b) =>
            (b.checkInAtIso || b.createdAtIso).localeCompare(a.checkInAtIso || a.createdAtIso)
          );
        });
      }
      if (state.expectedPlans && state.expectedPlans.length > 0) {
        setExpectedPlans((prev) => {
          const mergedMap = new Map(prev.map((p) => [p.planId, p]));
          state.expectedPlans!.forEach((sp) => {
            mergedMap.set(sp.planId, sp);
          });
          return Array.from(mergedMap.values()).sort((a, b) =>
            b.updatedAtIso.localeCompare(a.updatedAtIso)
          );
        });
      }
      if (state.auditLogs && state.auditLogs.length > 0) {
        setAttendanceAuditLogs((prev) => {
          const mergedMap = new Map(prev.map((a) => [a.auditId, a]));
          state.auditLogs!.forEach((sa) => {
            mergedMap.set(sa.auditId, sa);
          });
          return Array.from(mergedMap.values()).sort((a, b) =>
            b.createdAtIso.localeCompare(a.createdAtIso)
          );
        });
      }
    };
    void loadServerAttendance();
    return () => {
      active = false;
    };
  }, [isAuthorized, staffRole, attendanceRecords]);

  // Role-filtered notifications popover items
  const notifications = useMemo<StaffNotificationItem[]>(() => {
    const items: StaffNotificationItem[] = [];

    if (staffPermissions.viewPayments) {
      orders
        .filter((o) => isOpenOrderStatus(o.status))
        .slice(0, 5)
        .forEach((o) => {
          items.push({
            id: `not_ord_${o.orderId}`,
            title: `Pending Payment: ${o.memberName}`,
            detail: `${o.planName} (${o.priceDisplay}) via ${o.paymentMethod.replace('_', ' ')}`,
            category: 'payment',
            priority: 'important',
            timestampLabel: o.status === 'pending_verification' ? 'Verify' : 'Open',
            targetSection: 'payments',
          });
        });
    }

    if (
      staffPermissions.verifyPayments ||
      staffPermissions.editMembers ||
      staffPermissions.manageMemberships ||
      staffRole === 'owner'
    ) {
      membershipClaims
        .filter((c) => c.status === 'pending')
        .slice(0, 5)
        .forEach((c) => {
          items.push({
            id: `not_claim_${c.claimId}`,
            title: `Offline Pass Claim: ${c.fullName}`,
            detail: `Member ID ${c.memberId} · ${c.phone}`,
            category: 'claim',
            priority: 'important',
            timestampLabel: 'Review',
            targetSection: 'verification',
          });
        });
    }

    if (
      staffRole !== 'trainer' &&
      (staffPermissions.viewMembers || staffRole === 'receptionist' || staffRole === 'owner')
    ) {
      supportTickets
        .filter((t) => t.status === 'Open')
        .slice(0, 4)
        .forEach((t) => {
          items.push({
            id: `not_tkt_${t.ticketId}`,
            title: `Support Ticket: ${t.subject}`,
            detail: `${t.memberName} (${t.category}) — ${t.description}`,
            category: 'support',
            priority: 'important',
            timestampLabel: t.status,
            targetSection: 'members',
          });
        });
    }

    if (staffPermissions.viewEnquiries) {
      const todayIso = getTodayDateIso();
      enquiries
        .filter((e) => isFollowUpOverdue(e.followUpDate, e.status))
        .slice(0, 4)
        .forEach((e) => {
          items.push({
            id: `not_enq_overdue_${e.enquiryId}`,
            title: `Overdue Follow-Up: ${e.name}`,
            detail: `Scheduled ${e.followUpDate} · ${e.interest} · ${e.phone}`,
            category: 'enquiry',
            priority: 'urgent',
            timestampLabel: 'Overdue',
            targetSection: 'enquiries',
          });
        });

      enquiries
        .filter((e) => isFollowUpDueToday(e.followUpDate, e.status))
        .slice(0, 4)
        .forEach((e) => {
          items.push({
            id: `not_enq_due_${e.enquiryId}`,
            title: `Follow-Up Due Today: ${e.name}`,
            detail: `${e.interest} · ${e.phone}${e.assignedStaffName ? ` · ${e.assignedStaffName}` : ''}`,
            category: 'enquiry',
            priority: 'important',
            timestampLabel: 'Today',
            targetSection: 'enquiries',
          });
        });

      enquiries
        .filter((e) =>
          getScheduledTrialVisits(e).some((tv) => tv.visitDate === todayIso)
        )
        .slice(0, 3)
        .forEach((e) => {
          const visit = getScheduledTrialVisits(e).find((tv) => tv.visitDate === todayIso);
          items.push({
            id: `not_enq_trial_${e.enquiryId}`,
            title: `Trial Visit Today: ${e.name}`,
            detail: `${visit?.visitTime ? `${visit.visitTime} · ` : ''}${e.phone} · ${e.interest}`,
            category: 'enquiry',
            priority: 'important',
            timestampLabel: visit?.visitTime || 'Today',
            targetSection: 'enquiries',
          });
        });

      enquiries
        .filter((e) => e.status === 'new')
        .slice(0, 4)
        .forEach((e) => {
          items.push({
            id: `not_enq_${e.enquiryId}`,
            title: `New Enquiry: ${e.name}`,
            detail: `${e.interest} · ${e.phone}`,
            category: 'enquiry',
            priority: 'normal',
            timestampLabel: 'New',
            targetSection: 'enquiries',
          });
        });
    }

    if (staffPermissions.viewAttendance && crowdConfig.safeCapacity > 0) {
      const currentlyInsideCount = attendanceRecords.filter(
        (rec) => rec.status === 'checked_in'
      ).length;
      const occupancyPct = Math.round((currentlyInsideCount / crowdConfig.safeCapacity) * 100);
      if (occupancyPct >= crowdConfig.criticalThresholdPercent) {
        items.push({
          id: `not_crowd_critical_${new Date().toISOString().slice(0, 10)}`,
          title: `Floor Occupancy Critical (${occupancyPct}%)`,
          detail: `${currentlyInsideCount} of ${crowdConfig.safeCapacity} members currently inside the gym.`,
          category: 'crowd',
          priority: 'urgent',
          timestampLabel: 'Live',
          targetSection: 'attendance',
        });
      } else if (occupancyPct >= crowdConfig.warningThresholdPercent) {
        items.push({
          id: `not_crowd_warn_${new Date().toISOString().slice(0, 10)}`,
          title: `Floor Occupancy High (${occupancyPct}%)`,
          detail: `${currentlyInsideCount} of ${crowdConfig.safeCapacity} members currently inside the gym.`,
          category: 'crowd',
          priority: 'important',
          timestampLabel: 'Live',
          targetSection: 'attendance',
        });
      }
    }

    if (staffPermissions.viewCommunication) {
      announcements
        .filter((ann) => ann.status === 'published')
        .filter((ann) => {
          if (ann.audience === 'trainers_only') {
            return staffRole === 'trainer' || staffRole === 'manager' || staffRole === 'owner';
          }
          if (ann.audience === 'staff_only') {
            return true;
          }
          return staffRole === 'owner' || staffRole === 'manager' || staffRole === 'receptionist';
        })
        .slice(0, 5)
        .forEach((ann) => {
          items.push({
            id: `not_ann_${ann.announcementId}`,
            title: ann.title,
            detail: ann.message,
            category: 'announcement',
            priority: ann.priority,
            timestampLabel: ann.publishDateIso,
            targetSection: 'communication',
          });
        });
    }

    if (
      staffPermissions.viewMembers ||
      staffPermissions.viewMemberships ||
      staffRole === 'owner' ||
      staffRole === 'receptionist'
    ) {
      (lifecycleState?.staffNotifications || []).slice(0, 8).forEach((sn) => {
        items.push({
          id: `not_life_${sn.notificationId}`,
          title: sn.title,
          detail: sn.detail,
          category: 'expiry',
          priority: sn.priority,
          timestampLabel: sn.createdAtIso
            ? new Date(sn.createdAtIso).toLocaleDateString('en-IN', {
                month: 'short',
                day: 'numeric',
              })
            : 'Lifecycle',
          targetSection: 'memberships',
        });
      });
    }

    return items;
  }, [
    orders,
    membershipClaims,
    supportTickets,
    enquiries,
    announcements,
    attendanceRecords,
    lifecycleState,
    crowdConfig.safeCapacity,
    crowdConfig.warningThresholdPercent,
    crowdConfig.criticalThresholdPercent,
    staffRole,
    staffPermissions.viewPayments,
    staffPermissions.verifyPayments,
    staffPermissions.viewMembers,
    staffPermissions.viewMemberships,
    staffPermissions.viewEnquiries,
    staffPermissions.viewAttendance,
    staffPermissions.viewCommunication,
  ]);

  if (loading && !isDemoOverride) {
    return (
      <section className="min-h-screen bg-[#090909] flex items-center justify-center px-4">
        <div className="h-8 w-8 rounded-full border-2 border-[#303030] border-t-[#E11D2E] animate-spin" />
      </section>
    );
  }

  if (!isAuthorized) {
    return (
      <section className="min-h-screen bg-[#090909] py-16 px-4 flex items-center justify-center">
        <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#121212] p-8 text-center space-y-4">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#EF3340]" />
          <h1 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
            Staff Portal Restricted
          </h1>
          <p className="text-xs leading-relaxed text-[#A1A1A1]">
            Access to the GYM REVOLUTION Staff Portal is restricted to verified Owner, Manager, Receptionist, and Trainer accounts.
          </p>
          <button
            type="button"
            onClick={() => navigate(role === 'member' ? '/member' : '/')}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-[#E11D2E] px-6 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#DC2626] cursor-pointer"
          >
            {role === 'member' ? 'Return to Member Dashboard' : 'Return to Website'}
          </button>
        </div>
      </section>
    );
  }

  const showStatus = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
  };
  const showError = (msg: string) => {
    setStatusMsg('');
    setErrorMsg(msg);
  };

  const persistStaffDutyRecords = (
    updater: (prev: StaffDutyAttendanceRecord[]) => StaffDutyAttendanceRecord[]
  ) => {
    setStaffDutyRecords((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STAFF_DUTY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const commitAttendanceRecordFirestore = async (
    record: AttendanceRecord
  ): Promise<{ ok: boolean; duplicateBlocked?: boolean }> => {
    if (!hasLiveBackendStaff || !user) return { ok: true };
    try {
      await runTransaction(db, async (tx) => {
        const lockRef = doc(db, 'attendanceCheckInLocks', record.uid);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists()) {
          const lockData = lockSnap.data();
          const lastAtMs =
            lockData.lastCheckInAt && typeof lockData.lastCheckInAt.toMillis === 'function'
              ? lockData.lastCheckInAt.toMillis()
              : 0;
          if (lastAtMs > 0 && Date.now() - lastAtMs < 12 * 60 * 60 * 1000) {
            throw new Error('DUPLICATE_CHECKIN_12H');
          }
        }

        const nowIso = record.checkInAtIso || record.createdAtIso || new Date().toISOString();
        tx.set(
          doc(db, 'attendanceRecords', record.recordId),
          stripUndefined({
            recordId: record.recordId,
            uid: record.uid,
            memberName: record.memberName.slice(0, 80),
            checkInMethod: record.checkInMethod,
            recordedBy: user.uid,
            status: 'checked_in',
            checkInAtMs: record.checkInAtMs ?? Date.now(),
            checkInAtIso: nowIso,
            expectedArrivalTime: record.expectedArrivalTime,
            expectedDepartureTime: record.expectedDepartureTime,
            locationGranted: record.locationGranted,
            locationStatus: record.locationStatus,
            notes: (record.notes || 'Staff check-in recorded').slice(0, 240),
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
            createdAt: serverTimestamp(),
          })
        );

        tx.set(lockRef, {
          uid: record.uid,
          lastRecordId: record.recordId,
          recordedBy: user.uid,
          lastCheckInAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      return { ok: true };
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'DUPLICATE_CHECKIN_12H') {
        return { ok: false, duplicateBlocked: true };
      }
      return { ok: true };
    }
  };

  const upsertLocalAttendanceRecord = (record: AttendanceRecord) => {
    setAttendanceRecords((prev) => {
      const filtered = prev.filter((r) => r.recordId !== record.recordId);
      return [record, ...filtered].sort((a, b) =>
        (b.checkInAtIso || b.createdAtIso).localeCompare(a.checkInAtIso || a.createdAtIso)
      );
    });
  };

  const commitStaffDutyFirestore = async (
    record: StaffDutyAttendanceRecord,
    action: 'in' | 'out'
  ) => {
    if (!hasLiveBackendStaff || !user) return;
    try {
      await runTransaction(db, async (tx) => {
        const dutyRef = doc(db, 'staffDutyAttendance', record.recordId);
        const existingSnap = await tx.get(dutyRef);
        if (action === 'out' && existingSnap.exists()) {
          tx.update(dutyRef, {
            status: 'completed',
            clockOutIso: record.clockOutIso || new Date().toISOString(),
            notes: record.notes || undefined,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(
            dutyRef,
            stripUndefined({
              ...record,
              createdAt: existingSnap.exists()
                ? existingSnap.data().createdAt || serverTimestamp()
                : serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
            { merge: true }
          );
        }
      });
    } catch {
      // Server engine remains authoritative across active shifts
    }
  };

  const handleManualStaffClockToggle = async (
    staff: StaffRoleRecord,
    shiftType: StaffShiftType,
    notes?: string
  ) => {
    if (!staffPermissions.viewAttendance) {
      showError('Your role does not currently have permission to clock staff shifts.');
      return;
    }

    const normalizedRole: StaffPortalRole =
      staff.role === 'admin' || staff.role === 'owner'
        ? 'owner'
        : staff.role === 'manager'
        ? 'manager'
        : staff.role === 'receptionist'
        ? 'receptionist'
        : 'trainer';

    const currentPreviewUid =
      user?.uid || (staffRole === 'receptionist' ? 'demo_reception_1' : `demo_${staffRole}_1`);

    const punchRes = await toggleStaffDutyShiftApi({
      staffUid: staff.uid,
      staffName: staff.displayName,
      staffRole: normalizedRole,
      shiftType,
      notes,
      actorUid: currentPreviewUid,
      actorRole: staffRole,
    });

    if (!punchRes.success || !punchRes.record) {
      showError(punchRes.error || 'Unable to clock staff shift.');
      return;
    }

    const dutyRecord = punchRes.record;
    const action = punchRes.action === 'out' ? 'out' : 'in';

    persistStaffDutyRecords((prev) => {
      const idx = prev.findIndex((item) => item.recordId === dutyRecord.recordId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = dutyRecord;
        return copy;
      }
      return [dutyRecord, ...prev];
    });
    if (!punchRes.persistedInFirestore) {
      await commitStaffDutyFirestore(dutyRecord, action);
    }

    showStatus(
      action === 'in'
        ? `Shift started for ${staff.displayName}.`
        : `Shift completed for ${staff.displayName}.`
    );
  };

  const handleStaffSelfCheckIn = async (notes?: string) => {
    const existingActive = hasActiveShiftCheckIn(resolvedStaffUid, staffDutyRecords);
    if (existingActive) {
      showError('You are already checked in for an active shift today.');
      return;
    }
    const matchingStaff: StaffRoleRecord = staffRoles.find((s) => s.uid === resolvedStaffUid) || {
      uid: resolvedStaffUid,
      displayName:
        profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`,
      role: staffRole,
      email: user?.email || '',
      active: true,
    };
    await handleManualStaffClockToggle(
      matchingStaff,
      'Morning Shift (06:00 - 14:00)' as StaffShiftType,
      notes || 'Self check-in'
    );
  };

  const handleStaffSelfCheckOut = async () => {
    const myTodayRecord = staffDutyRecords.find(
      (r) => r.staffId === resolvedStaffUid && isTodayIso(r.clockInIso) && r.status === 'on_duty'
    );
    if (!myTodayRecord) {
      showError('No active check-in found for today.');
      return;
    }
    const matchingStaff: StaffRoleRecord = staffRoles.find((s) => s.uid === resolvedStaffUid) || {
      uid: resolvedStaffUid,
      displayName:
        profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`,
      role: staffRole,
      email: user?.email || '',
      active: true,
    };
    await handleManualStaffClockToggle(
      matchingStaff,
      'Morning Shift (06:00 - 14:00)' as StaffShiftType,
      'Self check-out'
    );
    showStatus('Successfully checked out for today.');
  };

  const handleCorrectStaffAttendanceRecord = async (
    recordId: string,
    clockInIso: string,
    clockOutIso?: string,
    status?: 'on_duty' | 'completed',
    notes?: string
  ) => {
    if (
      !staffRole ||
      (staffRole !== 'owner' && staffRole !== 'manager' && !staffPermissions.manageStaff)
    ) {
      showError('Only owners and managers can correct staff attendance records.');
      return;
    }
    persistStaffDutyRecords((prev) =>
      prev.map((rec) => {
        if (rec.recordId === recordId) {
          const updated: StaffDutyAttendanceRecord = {
            ...rec,
            clockInIso: clockInIso ? new Date(clockInIso).toISOString() : rec.clockInIso,
            clockOutIso: clockOutIso ? new Date(clockOutIso).toISOString() : rec.clockOutIso,
            status: status || rec.status,
            notes: notes !== undefined ? notes : rec.notes,
          };
          void commitStaffDutyFirestore(updated, status === 'completed' ? 'out' : 'in');
          return updated;
        }
        return rec;
      })
    );
    showStatus('Staff attendance record updated.');
  };

  const handleLogAttendance = async (
    memberUid: string,
    method: AttendanceCheckInMethod,
    notes: string
  ) => {
    if (!staffPermissions.viewAttendance) {
      showError('Your role does not currently have permission to log member attendance.');
      return false;
    }
    const memberRow = members.find((m) => m.uid === memberUid);
    const memberName = memberRow?.displayName || 'Member';
    const currentPreviewUid =
      user?.uid || (staffRole === 'receptionist' ? 'demo_reception_1' : `demo_${staffRole}_1`);

    const res = await performMemberCheckInApi({
      targetUid: memberUid,
      memberName,
      checkInMethod: method,
      notes: notes.trim() || `${method.replace('_', ' ')} logged`,
      actorUid: currentPreviewUid,
      actorRole: staffRole,
      fallbackStatus: memberRow?.membershipStatus,
      fallbackExpiryDateIso: memberRow?.expiryDateIso,
      fallbackPlanId: memberRow?.planId,
      branchId: memberRow?.branchId || activeWriteBranchId,
    });

    if (!res.success || !res.allowed || !res.record) {
      showError(
        res.error ||
          `Cannot check in ${memberName}: membership status is ${
            res.status || memberRow?.membershipStatus || 'inactive'
          }.`
      );
      return false;
    }

    if (!res.persistedInFirestore) {
      const fsRes = await commitAttendanceRecordFirestore(res.record);
      if (fsRes.duplicateBlocked) {
        showError(
          `Duplicate check-in blocked: ${memberName} already checked in within the last 12 hours.`
        );
        return false;
      }
    }

    upsertLocalAttendanceRecord(res.record);
    showStatus(`Check-in recorded for ${memberName}.`);
    return true;
  };

  const handleDeskCheckIn = async (member: MemberDirectoryRow): Promise<boolean> => {
    if (!staffPermissions.viewAttendance) {
      showError('Your role does not currently have permission to check in members.');
      return false;
    }
    const eligible = isMembershipAccessAllowed({
      status: member.membershipStatus,
      expiryDateIso: member.expiryDateIso,
      expiryAtMs: member.expiryAtMs,
      timezone: member.timezone,
    });
    if (!eligible) {
      showError(
        `Cannot check in ${member.displayName}: status is ${member.membershipStatus.replace(
          '_',
          ' '
        )}.`
      );
      return false;
    }
    return handleLogAttendance(member.uid, 'front_desk', 'Front-desk assisted check-in');
  };

  const handleRecordMemberDeparture = async (
    memberUid: string,
    recordId?: string
  ): Promise<boolean> => {
    if (!staffPermissions.viewAttendance) {
      showError('Your role does not currently have permission to record member departures.');
      return false;
    }
    const memberRow = members.find((m) => m.uid === memberUid);
    const memberName = memberRow?.displayName || 'Member';
    const currentPreviewUid =
      user?.uid || (staffRole === 'receptionist' ? 'demo_reception_1' : `demo_${staffRole}_1`);

    const res = await performMemberDepartureApi({
      targetUid: memberUid,
      recordId,
      departureMethod: 'staff_manual',
      notes: 'Manual departure recorded by staff',
      actorUid: currentPreviewUid,
      actorRole: staffRole,
    });

    if (!res.success || !res.record) {
      showError(res.error || `Unable to record departure for ${memberName}.`);
      return false;
    }

    const updatedRec = res.record;
    upsertLocalAttendanceRecord(updatedRec);

    if (!res.persistedInFirestore && hasLiveBackendStaff && user) {
      try {
        await updateDoc(
          doc(db, 'attendanceRecords', updatedRec.recordId),
          stripUndefined({
            status: 'checked_out',
            departureAtMs: updatedRec.departureAtMs ?? Date.now(),
            departureAtIso: updatedRec.departureAtIso || new Date().toISOString(),
            departureMethod: updatedRec.departureMethod || 'staff_manual',
            durationMinutes: updatedRec.durationMinutes,
            updatedAtIso: updatedRec.updatedAtIso || new Date().toISOString(),
            updatedAt: serverTimestamp(),
          })
        );
      } catch {
        // Non-blocking Firestore sync if record only existed on server engine
      }
    }

    showStatus(`Departure recorded for ${memberName}. Live occupancy updated.`);
    return true;
  };

  const handleCorrectAttendance = async (input: {
    recordId: string;
    checkInMethod: AttendanceCheckInMethod;
    status: AttendanceStatus;
    checkInAtIso?: string;
    departureAtIso?: string;
    notes: string;
    correctionReason?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!staffPermissions.manualAttendanceCorrection) {
      const msg = 'Your role does not currently have manual attendance correction permission.';
      showError(msg);
      return { ok: false, error: msg };
    }
    const reasonText = (input.correctionReason || '').trim();
    if (reasonText.length < 3) {
      const msg = 'Please enter a correction reason (at least 3 characters) for the audit record.';
      showError(msg);
      return { ok: false, error: msg };
    }

    const currentPreviewUid =
      user?.uid || (staffRole === 'receptionist' ? 'demo_reception_1' : `demo_${staffRole}_1`);
    const actorDisplayName = profile?.displayName || staffRole.toUpperCase();

    const existingTarget = attendanceRecords.find((r) => r.recordId === input.recordId);
    const serverRes = await correctAttendanceRecordApi({
      recordId: input.recordId,
      checkInMethod: input.checkInMethod,
      status: input.status,
      checkInAtIso: input.checkInAtIso,
      departureAtIso: input.departureAtIso,
      notes: input.notes,
      correctionReason: reasonText,
      actorUid: currentPreviewUid,
      actorName: actorDisplayName,
      actorRole: staffRole,
      branchId: existingTarget?.branchId,
    });

    if (!serverRes.success && !serverRes.networkError) {
      const msg = serverRes.error || 'Unable to save attendance correction on server.';
      showError(msg);
      return { ok: false, error: msg };
    }

    const existing = attendanceRecords.find((r) => r.recordId === input.recordId);
    const checkInIso = input.checkInAtIso || existing?.checkInAtIso || existing?.createdAtIso;
    const departureIso =
      input.status === 'checked_out'
        ? input.departureAtIso || existing?.departureAtIso || new Date().toISOString()
        : undefined;
    const checkInMs = checkInIso ? Date.parse(checkInIso) || undefined : undefined;
    const departureMs = departureIso ? Date.parse(departureIso) || undefined : undefined;
    const durationMinutes =
      input.status === 'checked_out' && checkInMs && departureMs && departureMs >= checkInMs
        ? Math.max(1, Math.round((departureMs - checkInMs) / 60000))
        : input.status === 'checked_in'
        ? undefined
        : existing?.durationMinutes;

    const mergedRecord: AttendanceRecord | undefined =
      serverRes.record ||
      (existing
        ? {
            ...existing,
            checkInMethod: input.checkInMethod,
            status: input.status,
            checkInAtMs: checkInMs,
            checkInAtIso: checkInIso,
            departureAtMs: departureMs,
            departureAtIso: departureIso,
            durationMinutes,
            notes: input.notes.trim().slice(0, 240),
            correctedBy: currentPreviewUid,
            correctionReason: reasonText.slice(0, 240),
            updatedAtIso: new Date().toISOString(),
          }
        : undefined);

    if (mergedRecord) {
      upsertLocalAttendanceRecord(mergedRecord);
    }

    const auditDoc: AttendanceAuditRecord = serverRes.auditLog || {
      auditId: `attaud_${Date.now().toString(36)}`,
      recordId: input.recordId,
      uid: existing?.uid || '',
      memberName: existing?.memberName || 'Member',
      action: 'attendance_corrected',
      previousStatus: existing?.status,
      nextStatus: input.status,
      previousMethod: existing?.checkInMethod,
      nextMethod: input.checkInMethod,
      previousCheckInAtIso: existing?.checkInAtIso || existing?.createdAtIso,
      nextCheckInAtIso: checkInIso,
      previousDepartureAtIso: existing?.departureAtIso,
      nextDepartureAtIso: departureIso,
      performedByUid: currentPreviewUid,
      performedByName: actorDisplayName,
      performedByRole: staffRole,
      reason: reasonText.slice(0, 240),
      notes: input.notes.trim().slice(0, 240) || undefined,
      createdAtIso: new Date().toISOString(),
    };

    setAttendanceAuditLogs((prev) => {
      const filtered = prev.filter((a) => a.auditId !== auditDoc.auditId);
      return [auditDoc, ...filtered].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    });

    if (!serverRes.persistedInFirestore && hasLiveBackendStaff && user) {
      try {
        const batch = writeBatch(db);
        const patch: Record<string, unknown> = {
          checkInMethod: input.checkInMethod,
          status: input.status,
          notes: input.notes.trim().slice(0, 240),
          correctedBy: user.uid,
          correctionReason: reasonText.slice(0, 240),
          updatedAtIso: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        };
        if (checkInIso) {
          patch.checkInAtIso = checkInIso;
          if (checkInMs) patch.checkInAtMs = checkInMs;
        }
        if (input.status === 'checked_out' && departureIso) {
          patch.departureAtIso = departureIso;
          if (departureMs) patch.departureAtMs = departureMs;
          if (typeof durationMinutes === 'number') patch.durationMinutes = durationMinutes;
          patch.departureMethod = 'staff_manual';
        } else if (input.status === 'checked_in') {
          patch.departureAtIso = deleteField();
          patch.departureAtMs = deleteField();
          patch.departureMethod = deleteField();
          patch.durationMinutes = deleteField();
        }
        batch.update(doc(db, 'attendanceRecords', input.recordId), patch);
        batch.set(
          doc(db, 'attendanceAuditLogs', auditDoc.auditId),
          stripUndefined({
            ...auditDoc,
            performedByUid: user.uid,
            performedByName: actorDisplayName.slice(0, 80),
            performedByRole: staffRole,
            createdAt: serverTimestamp(),
          })
        );
        await batch.commit();
      } catch {
        const msg = 'Updated server record, but Firestore audit write encountered an error.';
        showError(msg);
        return { ok: false, error: msg };
      }
    }

    showStatus('Attendance record corrected and logged to audit history.');
    return { ok: true };
  };

  const handleAssignTrainer = async (memberUid: string, trainerUid: string) => {
    if (!staffPermissions.editMembers && !staffPermissions.manageTrainers && staffRole !== 'owner') {
      showError('Your role does not currently have permission to assign trainers.');
      return;
    }
    if (!hasLiveBackendStaff || !user) {
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === memberUid ? { ...m, assignedTrainerId: trainerUid || undefined } : m
        )
      );
      showStatus('Trainer assignment updated in preview.');
      return;
    }
    try {
      const memRef = doc(db, 'memberships', memberUid);
      const snap = await getDoc(memRef);
      if (snap.exists()) {
        await updateDoc(memRef, {
          assignedTrainerId: trainerUid || deleteField(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(
          memRef,
          stripUndefined({
            uid: memberUid,
            planId: 'unassigned',
            planName: 'Unassigned',
            durationLabel: 'N/A',
            priceDisplay: '₹0',
            status: 'inactive',
            assignedTrainerId: trainerUid || undefined,
            autoPayConsent: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      showStatus('Assigned trainer saved.');
    } catch {
      showError('Unable to assign trainer.');
    }
  };

  const handleOrderDecision = async (
    order: MembershipOrder,
    decision: 'verified' | 'rejected' | 'cancelled',
    verifiedUtr?: string,
    rejectedReason?: string
  ) => {
    if (!staffPermissions.verifyPayments && staffRole !== 'owner') {
      showError('Your role does not currently have payment verification permission.');
      return;
    }

    const staffUid = user?.uid || `demo_${staffRole}_1`;
    const staffDisplayName = profile?.displayName || getStaffRoleLabel(staffRole);
    const existingMember = members.find((m) => m.uid === order.uid);

    if (decision === 'verified' && existingMember?.membershipStatus === 'suspended') {
      showError(
        `${order.memberName}'s account is suspended. Reinstate the membership before confirming renewal.`
      );
      return;
    }

    let verifiedPaymentId = order.paymentId || `pay_desk_${Date.now().toString(36)}`;
    let verifiedReceiptNo =
      order.receiptNumber || `REC-${verifiedPaymentId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`;
    const resolvedReference = (verifiedUtr || order.referenceNumber || '').trim() || undefined;
    const cleanRejectReason =
      (rejectedReason || '').trim() ||
      (decision === 'rejected' ? 'Payment proof rejected after bank verification check' : '');

    const isOnlineUpiOrder = order.paymentMethod === 'upi' && order.source === 'online_checkout';

    const backendCheck = await verifyOnlineOrderWithBackendApi({
      orderId: order.orderId,
      decision,
      rejectedReason: cleanRejectReason || undefined,
      referenceNumber: resolvedReference,
      planId: order.planId,
      planName: order.planName,
      durationLabel: order.durationLabel,
      priceDisplay: order.priceDisplay,
      amountInr: order.amountInr,
      memberName: order.memberName,
      paymentMethod: order.paymentMethod,
      paymentDateIso: order.paymentDateIso,
      actorUid: staffUid,
      actorRole: staffRole,
      actorName: staffDisplayName,
    });

    if (!backendCheck.success && (hasLiveBackendStaff || (decision === 'verified' && isOnlineUpiOrder))) {
      showError(
        backendCheck.error ||
          (decision === 'verified'
            ? 'Payment could not be verified on the server.'
            : decision === 'rejected'
            ? 'Payment rejection could not be persisted on the server.'
            : 'Order cancellation could not be persisted on the server.')
      );
      return;
    }

    if (backendCheck.payment?.paymentId) {
      verifiedPaymentId = String(backendCheck.payment.paymentId);
    } else if (backendCheck.paymentId) {
      verifiedPaymentId = String(backendCheck.paymentId);
    }
    if (backendCheck.receiptNumber) {
      verifiedReceiptNo = String(backendCheck.receiptNumber);
    }

    const nowIso = new Date().toISOString();
    const auditId = backendCheck.audit?.auditId || `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    if (!hasLiveBackendStaff || !user || backendCheck.persistedInFirestore) {
      setOrders((prev) =>
        prev.map((o) =>
          o.orderId === order.orderId
            ? {
                ...o,
                status: decision,
                paymentId: decision === 'verified' ? verifiedPaymentId : o.paymentId,
                referenceNumber: resolvedReference || o.referenceNumber,
                receiptNumber: decision === 'verified' ? verifiedReceiptNo : o.receiptNumber,
                verifiedByUid: decision === 'verified' ? staffUid : o.verifiedByUid,
                verifiedByName: decision === 'verified' ? staffDisplayName : o.verifiedByName,
                verifiedByRole: decision === 'verified' ? staffRole : o.verifiedByRole,
                verifiedAtIso: decision === 'verified' ? nowIso : o.verifiedAtIso,
                rejectedByUid: decision === 'rejected' ? staffUid : o.rejectedByUid,
                rejectedByName: decision === 'rejected' ? staffDisplayName : o.rejectedByName,
                rejectedAtIso: decision === 'rejected' ? nowIso : o.rejectedAtIso,
                rejectedReason: decision === 'rejected' ? cleanRejectReason : o.rejectedReason,
                failureReason:
                  decision === 'rejected'
                    ? cleanRejectReason
                    : decision === 'cancelled'
                    ? o.failureReason || 'Cancelled by staff'
                    : o.failureReason,
              }
            : o
        )
      );
      if (decision === 'verified') {
        const matchedPlan = managedPlans.find((p) => p.planId === order.planId);
        const windowDates = backendCheck.startDateIso && backendCheck.expiryDateIso
          ? {
              startDateIso: backendCheck.startDateIso,
              expiryDateIso: backendCheck.expiryDateIso,
              expiryAtMs:
                backendCheck.expiryAtMs ||
                parseIsoDateToEndOfDayMsClient(
                  backendCheck.expiryDateIso,
                  existingMember?.timezone || DEFAULT_GYM_TIMEZONE
                ),
            }
          : calculateRenewalWindowClient({
              currentStatus: existingMember?.membershipStatus,
              currentStartDateIso: existingMember?.startDateIso,
              currentExpiryDateIso: existingMember?.expiryDateIso,
              currentExpiryAtMs: existingMember?.expiryAtMs,
              planId: order.planId,
              durationLabel: order.durationLabel,
              durationDays: matchedPlan?.durationDays,
              timezone: existingMember?.timezone || DEFAULT_GYM_TIMEZONE,
            });
        setMembers((prev) =>
          prev.map((m) =>
            m.uid === order.uid
              ? {
                  ...m,
                  membershipStatus: 'active',
                  planName: order.planName,
                  planId: order.planId,
                  startDateIso: windowDates.startDateIso,
                  expiryDateIso: windowDates.expiryDateIso,
                  expiryAtMs: windowDates.expiryAtMs,
                  expiredAtIso: undefined,
                }
              : m
          )
        );
        setPaymentTransactions((prev) => [
          backendCheck.payment || {
            paymentId: verifiedPaymentId,
            orderId: order.orderId,
            uid: order.uid,
            memberName: order.memberName,
            planId: order.planId,
            planName: order.planName,
            amountInr: order.amountInr,
            currency: 'INR',
            status: 'captured',
            method: order.paymentMethod,
            paymentDateIso: nowIso.slice(0, 10),
            referenceNumber: resolvedReference || verifiedPaymentId,
            receiptNumber: verifiedReceiptNo,
            recordedByUid: staffUid,
            recordedByName: staffDisplayName,
            recordedByRole: staffRole,
            source: order.source || 'staff_offline',
            verificationMethod: order.paymentMethod === 'upi' ? 'direct_upi_utr' : 'staff_counter',
            createdAtIso: nowIso,
          },
          ...prev.filter((p) => p.orderId !== order.orderId || p.status !== 'captured'),
        ]);
        if (!backendCheck.persistedInFirestore) {
          void syncMembershipsWithServer([
            {
              uid: order.uid,
              memberName: order.memberName,
              planId: order.planId,
              planName: order.planName,
              durationLabel: order.durationLabel,
              priceDisplay: order.priceDisplay,
              status: 'active',
              startDateIso: windowDates.startDateIso,
              expiryDateIso: windowDates.expiryDateIso,
              expiryAtMs: windowDates.expiryAtMs,
              timezone: DEFAULT_GYM_TIMEZONE,
              lastVerifiedOrderId: order.orderId,
            },
          ]).then((res) => {
            if (res) setLifecycleState(res);
          });
        }
      }
      setPaymentAuditLogs((prev) => [
        backendCheck.audit || {
          auditId,
          action:
            decision === 'verified'
              ? 'pending_order_verified'
              : decision === 'rejected'
              ? 'payment_rejected'
              : 'order_cancelled',
          orderId: order.orderId,
          paymentId: decision === 'verified' ? verifiedPaymentId : undefined,
          uid: order.uid,
          memberName: order.memberName,
          amountInr: order.amountInr,
          paymentMethod: order.paymentMethod,
          referenceNumber: resolvedReference || verifiedPaymentId,
          paymentDateIso: nowIso.slice(0, 10),
          performedByUid: staffUid,
          performedByName: staffDisplayName,
          performedByRole: staffRole,
          reason:
            decision === 'verified'
              ? 'Pending order confirmed'
              : decision === 'rejected'
              ? cleanRejectReason
              : 'Pending order cancelled',
          createdAtIso: nowIso,
        },
        ...prev,
      ]);
      showStatus(
        decision === 'verified'
          ? `Payment confirmed & membership activated for ${order.memberName}${hasLiveBackendStaff ? '.' : ' (Preview).'}`
          : decision === 'rejected'
          ? `Payment rejected for ${order.memberName}${hasLiveBackendStaff ? '.' : ' (Preview).'}`
          : `Order ${order.orderId} marked as cancelled${hasLiveBackendStaff ? '.' : ' (Preview).'}`
      );
      return;
    }

    try {
      const memRef = doc(db, 'memberships', order.uid);
      const payRef = doc(db, 'payments', verifiedPaymentId);
      const [memSnap, paySnap] = await Promise.all([getDoc(memRef), getDoc(payRef)]);
      const existingData = memSnap.exists() ? (memSnap.data() as Partial<MembershipRecord>) : {};
      if (decision === 'verified' && existingData.status === 'suspended') {
        showError(
          `${order.memberName}'s membership is suspended. Reinstate it from Members Directory before activating renewal.`
        );
        return;
      }

      const batch = writeBatch(db);
      const orderPatch: Record<string, unknown> = {
        status: decision,
        updatedAt: serverTimestamp(),
      };
      if (decision === 'verified') {
        orderPatch.paymentId = verifiedPaymentId;
        orderPatch.receiptNumber = verifiedReceiptNo;
        orderPatch.verifiedByUid = user.uid;
        orderPatch.verifiedByName = staffDisplayName.slice(0, 80);
        orderPatch.verifiedByRole = staffRole;
        orderPatch.verifiedAtIso = nowIso;
        if (resolvedReference) {
          orderPatch.referenceNumber = resolvedReference;
        }
      } else if (decision === 'rejected') {
        orderPatch.rejectedByUid = user.uid;
        orderPatch.rejectedByName = staffDisplayName.slice(0, 80);
        orderPatch.rejectedAtIso = nowIso;
        orderPatch.rejectedReason = cleanRejectReason;
        orderPatch.failureReason = cleanRejectReason;
      } else if (decision === 'cancelled') {
        orderPatch.failureReason = cleanRejectReason || 'Cancelled by staff';
      }
      batch.update(doc(db, 'membershipOrders', order.orderId), orderPatch);

      if (decision === 'verified') {
        if (!paySnap.exists()) {
          batch.set(
            payRef,
            stripUndefined({
              paymentId: verifiedPaymentId,
              orderId: order.orderId,
              uid: order.uid,
              memberName: order.memberName.slice(0, 80),
              planId: order.planId,
              planName: order.planName,
              amountInr: order.amountInr,
              currency: 'INR',
              status: 'captured',
              method: order.paymentMethod,
              paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
              referenceNumber: resolvedReference || verifiedPaymentId,
              transactionRef: order.transactionRef,
              upiId: order.upiId,
              receiptNumber: verifiedReceiptNo,
              recordedByUid: user.uid,
              recordedByName: staffDisplayName.slice(0, 80),
              recordedByRole: staffRole,
              source: order.source || 'staff_offline',
              verificationMethod: order.paymentMethod === 'upi' ? 'direct_upi_utr' : 'staff_counter',
              createdAtIso: nowIso,
              createdAt: serverTimestamp(),
            })
          );
        }

        const matchedPlan = managedPlans.find((p) => p.planId === order.planId);
        const windowDates = calculateRenewalWindowClient({
          currentStatus: existingData.status as MembershipLifecycleStatus | undefined,
          currentStartDateIso: existingData.startDateIso,
          currentExpiryDateIso: existingData.expiryDateIso,
          currentExpiryAtMs: existingData.expiryAtMs,
          planId: order.planId,
          durationLabel: order.durationLabel,
          durationDays: matchedPlan?.durationDays,
          timezone: existingData.timezone || DEFAULT_GYM_TIMEZONE,
        });

        if (memSnap.exists()) {
          batch.update(memRef, {
            planId: order.planId,
            planName: order.planName,
            durationLabel: order.durationLabel,
            priceDisplay: order.priceDisplay,
            status: 'active',
            autoPayConsent: order.autoPayConsent,
            startDateIso: windowDates.startDateIso,
            expiryDateIso: windowDates.expiryDateIso,
            expiryAtMs: windowDates.expiryAtMs,
            timezone: existingData.timezone || DEFAULT_GYM_TIMEZONE,
            lastVerifiedOrderId: order.orderId,
            expiredAtIso: deleteField(),
            expiredAtMs: deleteField(),
            suspendedAtIso: deleteField(),
            cancelledAtIso: deleteField(),
            suspensionReason: deleteField(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(memRef, {
            uid: order.uid,
            planId: order.planId,
            planName: order.planName,
            durationLabel: order.durationLabel,
            priceDisplay: order.priceDisplay,
            status: 'active',
            autoPayConsent: order.autoPayConsent,
            startDateIso: windowDates.startDateIso,
            expiryDateIso: windowDates.expiryDateIso,
            expiryAtMs: windowDates.expiryAtMs,
            timezone: DEFAULT_GYM_TIMEZONE,
            lastVerifiedOrderId: order.orderId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        void syncMembershipsWithServer([
          {
            uid: order.uid,
            memberName: order.memberName,
            planId: order.planId,
            planName: order.planName,
            durationLabel: order.durationLabel,
            priceDisplay: order.priceDisplay,
            status: 'active',
            startDateIso: windowDates.startDateIso,
            expiryDateIso: windowDates.expiryDateIso,
            expiryAtMs: windowDates.expiryAtMs,
            timezone: existingData.timezone || DEFAULT_GYM_TIMEZONE,
            lastVerifiedOrderId: order.orderId,
          },
        ]).then((res) => {
          if (res) setLifecycleState(res);
        });
      }

      batch.set(
        doc(db, 'paymentAuditLogs', auditId),
        stripUndefined({
          auditId,
          action:
            decision === 'verified'
              ? 'pending_order_verified'
              : decision === 'rejected'
              ? 'payment_rejected'
              : 'order_cancelled',
          orderId: order.orderId,
          paymentId: decision === 'verified' ? verifiedPaymentId : undefined,
          uid: order.uid,
          memberName: order.memberName.slice(0, 80),
          amountInr: order.amountInr,
          paymentMethod: order.paymentMethod,
          referenceNumber: resolvedReference || (decision === 'verified' ? verifiedPaymentId : undefined),
          paymentDateIso: order.paymentDateIso || nowIso.slice(0, 10),
          performedByUid: user.uid,
          performedByName: staffDisplayName.slice(0, 80),
          performedByRole: staffRole,
          reason:
            decision === 'verified'
              ? 'Pending payment confirmed and verified'
              : decision === 'rejected'
              ? cleanRejectReason
              : 'Pending payment order cancelled by staff',
          createdAtIso: nowIso,
          createdAt: serverTimestamp(),
        })
      );

      await batch.commit();
      showStatus(
        decision === 'verified'
          ? `Payment confirmed & membership activated for ${order.memberName}.`
          : decision === 'rejected'
          ? `Payment rejected for ${order.memberName}.`
          : `Order ${order.orderId} marked as cancelled.`
      );
    } catch {
      showError('Unable to update payment order.');
    }
  };

  const handleCancelClassBooking = async (bookingId: string, classId?: string) => {
    if (!staffPermissions.manageClasses) {
      showError('Your role does not currently have class schedule management permission.');
      return;
    }

    const serverRes = await cancelClassBookingApi({
      bookingId,
      classId,
      cancelledBy: 'staff',
      actorUid: resolvedStaffUid,
      actorRole: staffRole,
    });

    if (!serverRes.success) {
      showError(serverRes.error || 'Unable to cancel class booking on the server.');
      return;
    }

    if (!hasLiveBackendStaff) {
      setClassBookings((prev) =>
        prev.map((b) => (b.bookingId === bookingId ? { ...b, status: 'cancelled' } : b))
      );
      const promotedCount = serverRes.promotedEntries?.length || 0;
      showStatus(
        promotedCount > 0
          ? `Booking cancelled and seat offered to ${serverRes.promotedEntries![0].memberName} from waitlist.`
          : 'Booking cancelled (Preview).'
      );
      return;
    }

    try {
      const existingFs = classBookings.find((b) => b.bookingId === bookingId);
      if (!serverRes.persistedInFirestore && existingFs) {
        await updateDoc(doc(db, 'classBookings', bookingId), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }
      const promotedCount = serverRes.promotedEntries?.length || 0;
      showStatus(
        promotedCount > 0
          ? `Class booking cancelled and seat confirmed for ${serverRes.promotedEntries![0].memberName} from waitlist.`
          : 'Class booking cancelled.'
      );
    } catch {
      showError('Unable to sync booking cancellation to Firestore.');
    }
  };

  const handleAddScheduleClass = async (session: ScheduleSession) => {
    if (!staffPermissions.manageClasses) {
      showError('Your role does not currently have class schedule management permission.');
      return;
    }
    const updated = [session, ...scheduleSessions];
    setScheduleSessions(updated);
    saveStoredScheduleSessions(updated);
    const serverSaved = await staffUpsertClassApi(session, { actorUid: resolvedStaffUid, actorRole: staffRole });
    if (!hasLiveBackendStaff || !user) {
      showStatus(`Added "${session.className}" to the ${session.day} schedule.`);
      return;
    }
    if (serverSaved) {
      showStatus(`Added "${session.className}" to the live ${session.day} schedule.`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'classSchedule', session.id),
        stripUndefined({
          ...session,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        })
      );
      showStatus(`Added "${session.className}" to the live ${session.day} schedule.`);
    } catch {
      showError('Unable to save new class to database.');
    }
  };

  const handleRemoveScheduleClass = async (session: ScheduleSession) => {
    if (!staffPermissions.manageClasses) {
      showError('Your role does not currently have class schedule management permission.');
      return;
    }
    const updated = scheduleSessions.filter((s) => s.id !== session.id);
    setScheduleSessions(updated);
    saveStoredScheduleSessions(updated);
    const serverDeleted = await staffDeleteClassApi(session.id, { actorUid: resolvedStaffUid, actorRole: staffRole });
    if (!hasLiveBackendStaff || !user) {
      showStatus(`Removed "${session.className}" from the ${session.day} schedule.`);
      return;
    }
    if (serverDeleted) {
      showStatus(`Removed "${session.className}" from the live ${session.day} schedule.`);
      return;
    }
    try {
      await deleteDoc(doc(db, 'classSchedule', session.id));
      showStatus(`Removed "${session.className}" from the live ${session.day} schedule.`);
    } catch {
      showError('Unable to remove class from database.');
    }
  };

  const handleResetScheduleClasses = async () => {
    if (!staffPermissions.manageClasses) {
      showError('Your role does not currently have class schedule management permission.');
      return;
    }
    setScheduleSessions(SAMPLE_SCHEDULE_SESSIONS);
    saveStoredScheduleSessions(SAMPLE_SCHEDULE_SESSIONS);
    void syncScheduleAndBookingsWithServer({ sessions: SAMPLE_SCHEDULE_SESSIONS });
    if (!hasLiveBackendStaff || !user) {
      showStatus('Reset schedule back to official standard sessions.');
      return;
    }
    try {
      const batch = writeBatch(db);
      scheduleSessions.forEach((existing) => {
        if (!SAMPLE_SCHEDULE_SESSIONS.some((def) => def.id === existing.id)) {
          batch.delete(doc(db, 'classSchedule', existing.id));
        }
      });
      SAMPLE_SCHEDULE_SESSIONS.forEach((def) => {
        batch.set(
          doc(db, 'classSchedule', def.id),
          stripUndefined({
            ...def,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          })
        );
      });
      await batch.commit();
      showStatus('Schedule restored to official Gym Revolution batches.');
    } catch {
      showError('Unable to reset class schedule in database.');
    }
  };

  const handleUpdateScheduleClass = async (session: ScheduleSession) => {
    if (!staffPermissions.manageClasses) return;
    const updated = scheduleSessions.map((s) => (s.id === session.id ? session : s));
    setScheduleSessions(updated);
    saveStoredScheduleSessions(updated);
    const serverSaved = await staffUpsertClassApi(session, { actorUid: resolvedStaffUid, actorRole: staffRole });
    if (!hasLiveBackendStaff || !user || serverSaved) return;
    try {
      await setDoc(
        doc(db, 'classSchedule', session.id),
        stripUndefined({
          ...session,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    } catch {
      // Server engine remains authoritative if Firestore sync fails
    }
  };

  const handleCancelEntireClassInDb = async (classId: string) => {
    if (!staffPermissions.manageClasses) return;
    const targetSession = scheduleSessions.find((s) => s.id === classId);
    const updatedSessions = scheduleSessions.map((s) =>
      s.id === classId ? { ...s, status: 'cancelled' as const } : s
    );
    setScheduleSessions(updatedSessions);
    saveStoredScheduleSessions(updatedSessions);
    if (!hasLiveBackendStaff || !user) {
      setClassBookings((prev) =>
        prev.map((b) =>
          b.status === 'booked' &&
          (b.classId === classId ||
            (targetSession &&
              b.classTitle === targetSession.className &&
              b.dayLabel === targetSession.day))
            ? { ...b, status: 'cancelled' }
            : b
        )
      );
      return;
    }
    // Live backend staff cancellation is already persisted atomically by /api/classes/staff/cancel-class.
  };

  const handleSavePlan = async (plan: ManagedMembershipPlan) => {
    if (!staffPermissions.manageMemberships && staffRole !== 'owner') {
      showError('Your role does not currently have membership plan management permission.');
      return;
    }
    const planToSave: ManagedMembershipPlan = {
      ...plan,
      updatedAtIso: new Date().toISOString(),
    };
    const nextPlans = [planToSave, ...managedPlans.filter((p) => p.planId !== planToSave.planId)];
    setManagedPlans(nextPlans);
    try {
      localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(nextPlans));
      window.dispatchEvent(new CustomEvent(PLANS_CHANGE_EVENT, { detail: nextPlans }));
    } catch {
      // Ignore storage errors
    }

    if (!hasLiveBackendStaff) {
      showStatus(`Saved plan "${planToSave.tierName}" in preview.`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'membershipPlans', planToSave.planId),
        stripUndefined({
          ...planToSave,
          updatedAt: serverTimestamp(),
        })
      );
      showStatus(`Membership plan "${planToSave.tierName}" saved.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Database write rejected';
      showError(`Unable to save membership plan: ${msg}`);
    }
  };

  const handleDeletePlan = async (plan: ManagedMembershipPlan) => {
    if (staffRole !== 'owner') {
      showError('Only authorized Owner accounts can delete membership plans.');
      return;
    }
    const nextPlans = managedPlans.filter((p) => p.planId !== plan.planId);
    setManagedPlans(nextPlans);
    try {
      localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(nextPlans));
      window.dispatchEvent(new CustomEvent(PLANS_CHANGE_EVENT, { detail: nextPlans }));
    } catch {
      // Ignore storage errors
    }

    if (!hasLiveBackendStaff) {
      showStatus(`Deleted membership plan "${plan.tierName}" in preview.`);
      return;
    }
    try {
      await deleteDoc(doc(db, 'membershipPlans', plan.planId));
      showStatus(`Deleted membership plan "${plan.tierName}".`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Database delete rejected';
      showError(`Unable to delete membership plan: ${msg}`);
    }
  };

  const handleCreateEnquiry = async (payload: {
    name: string;
    phone: string;
    email?: string;
    interest: string;
    interestedPlanId?: string;
    source?: string;
    message?: string;
    status?: EnquiryStatus;
    followUpDate?: string;
    assignedStaffId?: string;
    assignedStaffName?: string;
    notes?: string;
  }) => {
    if (!staffPermissions.manageEnquiries && staffRole !== 'owner') {
      showError('Your role does not currently have enquiry management permission.');
      return;
    }
    const enquiryId = `enq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const initialStatus: EnquiryStatus = payload.status || 'new';
    const initialSource = payload.source || 'Walk-In';
    if (!hasLiveBackendStaff) {
      setEnquiries((prev) => [
        {
          enquiryId,
          ...payload,
          source: initialSource,
          status: initialStatus,
          createdAtIso: new Date().toISOString(),
        },
        ...prev,
      ]);
      showStatus(`Recorded enquiry for ${payload.name} (Preview).`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'enquiries', enquiryId),
        stripUndefined({
          enquiryId,
          name: payload.name.slice(0, 80),
          phone: payload.phone.slice(0, 24),
          email: payload.email ? payload.email.slice(0, 160) : undefined,
          interest: payload.interest.slice(0, 120),
          interestedPlanId: payload.interestedPlanId ? payload.interestedPlanId.slice(0, 64) : undefined,
          source: initialSource.slice(0, 60),
          message: payload.message ? payload.message.slice(0, 600) : undefined,
          status: initialStatus,
          followUpDate: payload.followUpDate ? payload.followUpDate.slice(0, 32) : undefined,
          assignedStaffId: payload.assignedStaffId ? payload.assignedStaffId.slice(0, 128) : undefined,
          assignedStaffName: payload.assignedStaffName ? payload.assignedStaffName.slice(0, 80) : undefined,
          notes: payload.notes ? payload.notes.slice(0, 600) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      showStatus(`Enquiry recorded for ${payload.name}.`);
    } catch {
      showError('Unable to create enquiry.');
    }
  };

  const handleUpdateEnquiry = async (
    enquiryId: string,
    updates: Partial<Omit<EnquiryRecord, 'enquiryId' | 'createdAtIso'>>
  ) => {
    if (!staffPermissions.manageEnquiries && staffRole !== 'owner') {
      showError('Your role does not currently have enquiry update permission.');
      return;
    }
    if (!hasLiveBackendStaff) {
      setEnquiries((prev) =>
        prev.map((e) =>
          e.enquiryId === enquiryId
            ? { ...e, ...updates, updatedAtIso: new Date().toISOString() }
            : e
        )
      );
      showStatus('Enquiry record updated (Preview).');
      return;
    }
    try {
      const firestoreUpdates: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (updates.name !== undefined) {
        firestoreUpdates.name = updates.name.slice(0, 80);
      }
      if (updates.phone !== undefined) {
        firestoreUpdates.phone = updates.phone.slice(0, 24);
      }
      if ('email' in updates) {
        firestoreUpdates.email = updates.email ? updates.email.slice(0, 160) : deleteField();
      }
      if (updates.interest !== undefined) {
        firestoreUpdates.interest = updates.interest.slice(0, 120);
      }
      if ('interestedPlanId' in updates) {
        firestoreUpdates.interestedPlanId = updates.interestedPlanId
          ? updates.interestedPlanId.slice(0, 64)
          : deleteField();
      }
      if ('source' in updates) {
        firestoreUpdates.source = updates.source ? updates.source.slice(0, 60) : deleteField();
      }
      if ('message' in updates) {
        firestoreUpdates.message = updates.message ? updates.message.slice(0, 600) : deleteField();
      }
      if (updates.status !== undefined) {
        firestoreUpdates.status = updates.status;
      }
      if ('followUpDate' in updates) {
        firestoreUpdates.followUpDate = updates.followUpDate
          ? updates.followUpDate.slice(0, 32)
          : deleteField();
      }
      if ('assignedStaffId' in updates) {
        firestoreUpdates.assignedStaffId = updates.assignedStaffId
          ? updates.assignedStaffId.slice(0, 128)
          : deleteField();
      }
      if ('assignedStaffName' in updates) {
        firestoreUpdates.assignedStaffName = updates.assignedStaffName
          ? updates.assignedStaffName.slice(0, 80)
          : deleteField();
      }
      if ('notes' in updates) {
        firestoreUpdates.notes = updates.notes ? updates.notes.slice(0, 600) : deleteField();
      }
      if ('interactions' in updates) {
        firestoreUpdates.interactions = Array.isArray(updates.interactions)
          ? updates.interactions.slice(0, 50).map((item) => stripUndefined(item as unknown as Record<string, unknown>))
          : deleteField();
      }
      if ('trialVisits' in updates) {
        firestoreUpdates.trialVisits = Array.isArray(updates.trialVisits)
          ? updates.trialVisits.slice(0, 20).map((tv) => stripUndefined(tv as unknown as Record<string, unknown>))
          : deleteField();
      }
      if ('convertedMemberUid' in updates) {
        firestoreUpdates.convertedMemberUid = updates.convertedMemberUid
          ? updates.convertedMemberUid.slice(0, 128)
          : deleteField();
      }
      if ('convertedMemberName' in updates) {
        firestoreUpdates.convertedMemberName = updates.convertedMemberName
          ? updates.convertedMemberName.slice(0, 80)
          : deleteField();
      }
      if ('convertedAtIso' in updates) {
        firestoreUpdates.convertedAtIso = updates.convertedAtIso
          ? updates.convertedAtIso.slice(0, 40)
          : deleteField();
      }

      await updateDoc(doc(db, 'enquiries', enquiryId), firestoreUpdates);
      showStatus('Enquiry record updated.');
    } catch {
      showError('Unable to update enquiry.');
    }
  };

  const handleCompleteEnquiryConversion = async (
    enquiryId: string,
    memberUid: string,
    memberName: string
  ) => {
    const existingEnq = enquiries.find((e) => e.enquiryId === enquiryId);
    const convertedAtIso = new Date().toISOString();
    const conversionLog: EnquiryInteractionRecord = {
      interactionId: `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      type: 'status_change',
      summary: `Converted to member account: ${memberName} (${memberUid.slice(0, 12)})`,
      staffUid: resolvedStaffUid,
      staffName:
        profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`,
      staffRole,
      createdAtIso: convertedAtIso,
    };
    const nextInteractions = [conversionLog, ...(existingEnq?.interactions || [])].slice(0, 50);
    await handleUpdateEnquiry(enquiryId, {
      status: 'converted',
      convertedMemberUid: memberUid,
      convertedMemberName: memberName,
      convertedAtIso,
      interactions: nextInteractions,
    });
    showStatus(`Enquiry converted and linked to member ${memberName}.`);
  };

  const handleSaveGymContent = async (item: GymContentRecord, isNew: boolean) => {
    const isWorkoutAsset =
      item.type === 'exercise' ||
      item.type === 'video' ||
      item.type === 'note' ||
      item.type === 'guide';
    const isTrainerWorkoutAsset = staffRole === 'trainer' && isWorkoutAsset;
    const isManagerWorkoutAsset = staffRole === 'manager' && staffPermissions.manageTrainers && isWorkoutAsset;
    if (!staffPermissions.manageGymContent && !isTrainerWorkoutAsset && !isManagerWorkoutAsset && staffRole !== 'owner') {
      showError('Trainers may only manage exercise & workout guides, not club-wide announcements or gym info.');
      return;
    }
    if (!hasLiveBackendStaff) {
      setGymContent((prev) =>
        isNew ? [item, ...prev] : prev.map((c) => (c.contentId === item.contentId ? item : c))
      );
      showStatus(`Saved "${item.title}" in preview.`);
      return;
    }
    try {
      const payload = stripUndefined({ ...item, updatedAt: serverTimestamp() });
      await setDoc(doc(db, 'gymContent', item.contentId), payload, { merge: !isNew });
      showStatus(`Content "${item.title}" ${isNew ? 'published' : 'updated'}.`);
    } catch {
      showError('Unable to save exercise or workout resource.');
    }
  };

  const handleDeleteGymContent = async (contentId: string) => {
    const existingItem = gymContent.find((c) => c.contentId === contentId);
    const isWorkoutAsset =
      existingItem &&
      (existingItem.type === 'exercise' ||
        existingItem.type === 'video' ||
        existingItem.type === 'note' ||
        existingItem.type === 'guide');
    const isTrainerWorkoutAsset = staffRole === 'trainer' && isWorkoutAsset;
    const isManagerWorkoutAsset = staffRole === 'manager' && staffPermissions.manageTrainers && isWorkoutAsset;
    if (!staffPermissions.manageGymContent && !isTrainerWorkoutAsset && !isManagerWorkoutAsset && staffRole !== 'owner') {
      showError('Your role does not currently have exercise management permission.');
      return;
    }
    if (!hasLiveBackendStaff) {
      setGymContent((prev) => prev.filter((c) => c.contentId !== contentId));
      showStatus('Removed content item in preview.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'gymContent', contentId));
      setGymContent((prev) => prev.filter((c) => c.contentId !== contentId));
      showStatus('Exercise resource removed.');
    } catch {
      showError('Unable to delete content item.');
    }
  };

  const handleCreateAnnouncement = async (
    ann: Omit<AnnouncementRecord, 'announcementId'>
  ) => {
    if (!staffPermissions.sendAnnouncements) {
      showError('Your role does not currently have announcement publishing permission.');
      return;
    }
    const announcementId = `ann_${Date.now().toString(36)}`;
    const nextRecord: AnnouncementRecord = { announcementId, ...ann };
    if (!hasLiveBackendStaff) {
      setAnnouncements((prev) => {
        const next = [nextRecord, ...prev];
        saveStoredAnnouncements(next);
        return next;
      });
      showStatus('Announcement published.');
      return;
    }
    try {
      await setDoc(
        doc(db, 'announcements', announcementId),
        stripUndefined({
          announcementId,
          ...ann,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      setAnnouncements((prev) => {
        const next = [nextRecord, ...prev.filter((a) => a.announcementId !== announcementId)];
        saveStoredAnnouncements(next);
        return next;
      });
      showStatus('Announcement broadcast saved.');
    } catch {
      showError('Unable to publish announcement.');
    }
  };

  const handleDeleteAnnouncement = async (announcementId: string) => {
    if (!staffPermissions.sendAnnouncements) {
      showError('Your role does not currently have announcement management permission.');
      return;
    }
    if (!hasLiveBackendStaff) {
      setAnnouncements((prev) => {
        const next = prev.filter((a) => a.announcementId !== announcementId);
        saveStoredAnnouncements(next);
        return next;
      });
      showStatus('Announcement removed.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'announcements', announcementId));
      setAnnouncements((prev) => {
        const next = prev.filter((a) => a.announcementId !== announcementId);
        saveStoredAnnouncements(next);
        return next;
      });
      showStatus('Announcement deleted.');
    } catch {
      showError('Unable to delete announcement.');
    }
  };

  const handleCreateInvitation = async (
    fullName: string,
    email: string,
    invRole: 'manager' | 'receptionist' | 'trainer'
  ) => {
    if (!staffPermissions.manageStaff) {
      showError('Your role does not currently have permission to invite staff members.');
      return;
    }
    const normalizedEmail = email.trim().toLowerCase().slice(0, 160);
    const inviteId = `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    if (!hasLiveBackendStaff || !user) {
      setInvitations((prev) => [
        {
          inviteId,
          fullName: fullName.trim().slice(0, 80),
          email: normalizedEmail,
          role: invRole,
          status: 'pending',
          invitedBy: 'preview_owner',
        },
        ...prev,
      ]);
      showStatus(`Issued ${invRole} invitation for ${normalizedEmail} (Preview).`);
      return;
    }
    try {
      await setDoc(doc(db, 'staffInvitations', inviteId), {
        inviteId,
        email: normalizedEmail,
        fullName: fullName.trim().slice(0, 80),
        role: invRole,
        status: 'pending',
        invitedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showStatus(`Invitation sent to ${normalizedEmail} as ${invRole}.`);
    } catch {
      showError('Unable to issue staff invitation.');
    }
  };

  const handleRevokeInvitation = async (inviteId: string) => {
    if (!staffPermissions.manageStaff) {
      showError('Your role does not currently have permission to revoke staff invitations.');
      return;
    }
    if (!hasLiveBackendStaff) {
      setInvitations((prev) =>
        prev.map((i) => (i.inviteId === inviteId ? { ...i, status: 'revoked' } : i))
      );
      showStatus('Invitation revoked (Preview).');
      return;
    }
    try {
      await updateDoc(doc(db, 'staffInvitations', inviteId), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
      showStatus('Invitation revoked.');
    } catch {
      showError('Unable to revoke invitation.');
    }
  };

  const handleSaveInventoryItem = async (
    item: InventoryItemRecord,
    isNew: boolean,
    initialOrAdjustmentMovement?: InventoryMovementRecord
  ) => {
    if (!staffPermissions.manageInventory && staffRole !== 'owner') {
      showError('Your role does not have permission to manage inventory.');
      return;
    }
    const canEditFinancialFields =
      staffRole === 'owner' || staffPermissions.viewFinancialReports;
    const existingItemRecord = inventoryItems.find((i) => i.itemId === item.itemId);
    const sanitizedItem: InventoryItemRecord = canEditFinancialFields
      ? item
      : {
          ...item,
          purchasePriceInr: isNew ? undefined : existingItemRecord?.purchasePriceInr,
          supplierInfo: isNew ? undefined : existingItemRecord?.supplierInfo,
        };

    const next = [sanitizedItem, ...inventoryItems.filter((i) => i.itemId !== sanitizedItem.itemId)];
    setInventoryItems(next);
    const nextMovs = initialOrAdjustmentMovement
      ? [initialOrAdjustmentMovement, ...inventoryMovements]
      : inventoryMovements;
    if (initialOrAdjustmentMovement) {
      setInventoryMovements(nextMovs);
    }
    try {
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(next));
      if (initialOrAdjustmentMovement) {
        localStorage.setItem(MOVEMENTS_STORAGE_KEY, JSON.stringify(nextMovs));
      }
    } catch {}
    if (!hasLiveBackendStaff) {
      showStatus(`Inventory item "${sanitizedItem.name}" ${isNew ? 'added' : 'updated'} in preview.`);
      return;
    }
    try {
      const itemRef = doc(db, 'inventoryItems', sanitizedItem.itemId);
      const existingSnap = isNew ? null : await getDoc(itemRef);
      const batch = writeBatch(db);
      if (isNew || !existingSnap?.exists()) {
        const createPayload = {
          ...sanitizedItem,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (!canEditFinancialFields) {
          delete (createPayload as Partial<InventoryItemRecord>).purchasePriceInr;
          delete (createPayload as Partial<InventoryItemRecord>).supplierInfo;
        }
        batch.set(itemRef, stripUndefined(createPayload));
      } else {
        const updatePayload: Record<string, unknown> = {
          ...sanitizedItem,
          updatedAt: serverTimestamp(),
        };
        if (!canEditFinancialFields) {
          delete updatePayload.purchasePriceInr;
          delete updatePayload.supplierInfo;
        }
        batch.update(itemRef, stripUndefined(updatePayload));
      }
      if (initialOrAdjustmentMovement) {
        batch.set(
          doc(db, 'inventoryMovements', initialOrAdjustmentMovement.movementId),
          stripUndefined({
            ...initialOrAdjustmentMovement,
            createdAt: serverTimestamp(),
          })
        );
      }
      await batch.commit();
      showStatus(`Inventory item "${sanitizedItem.name}" saved successfully.`);
    } catch (err) {
      showError('Unable to save inventory item.');
      handleFirestoreError(err, OperationType.WRITE, `inventoryItems/${sanitizedItem.itemId}`);
    }
  };

  const handleDeleteInventoryItem = async (itemId: string) => {
    if (!staffPermissions.manageInventory && staffRole !== 'owner') {
      showError('Your role does not have permission to manage inventory.');
      return;
    }
    const next = inventoryItems.filter((i) => i.itemId !== itemId);
    setInventoryItems(next);
    try {
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (!hasLiveBackendStaff) {
      showStatus('Inventory item deleted in preview.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'inventoryItems', itemId));
      showStatus('Inventory item deleted.');
    } catch (err) {
      showError('Unable to delete inventory item.');
      handleFirestoreError(err, OperationType.DELETE, `inventoryItems/${itemId}`);
    }
  };

  const handleRecordStockMovement = async (
    movement: InventoryMovementRecord,
    updatedItem: InventoryItemRecord,
    optionalExpense?: ExpenseRecord
  ) => {
    if (!staffPermissions.manageInventory && staffRole !== 'owner') {
      const msg = 'Your role does not have permission to record stock movements.';
      showError(msg);
      throw new Error(msg);
    }
    const canEditFinancialFields =
      staffRole === 'owner' || staffPermissions.viewFinancialReports;
    if (optionalExpense && !canEditFinancialFields) {
      const msg = 'Your role does not have permission to log restock purchases as expenses.';
      showError(msg);
      throw new Error(msg);
    }
    if (
      optionalExpense &&
      (optionalExpense.expenseId !== `exp_${movement.movementId}` ||
        optionalExpense.linkedMovementId !== movement.movementId)
    ) {
      const msg = 'Expense and inventory movement linkage mismatch.';
      showError(msg);
      throw new Error(msg);
    }

    const existingItemRecord = inventoryItems.find((i) => i.itemId === updatedItem.itemId);
    const sanitizedUpdatedItem: InventoryItemRecord = canEditFinancialFields
      ? updatedItem
      : {
          ...updatedItem,
          purchasePriceInr: existingItemRecord?.purchasePriceInr,
          supplierInfo: existingItemRecord?.supplierInfo,
        };
    const sanitizedMovement: InventoryMovementRecord = canEditFinancialFields
      ? movement
      : {
          ...movement,
          linkedExpenseId: undefined,
          supplierName: undefined,
          unitCostInr: undefined,
        };

    const nextItems = inventoryItems.map((i) =>
      i.itemId === sanitizedUpdatedItem.itemId ? sanitizedUpdatedItem : i
    );
    const nextMovs = [sanitizedMovement, ...inventoryMovements];

    if (!hasLiveBackendStaff) {
      if (
        optionalExpense &&
        expenses.some(
          (e) =>
            e.expenseId === optionalExpense.expenseId ||
            e.linkedMovementId === sanitizedMovement.movementId
        )
      ) {
        const dupMsg = 'This restock expense has already been recorded.';
        showError(dupMsg);
        throw new Error(dupMsg);
      }
      setInventoryItems(nextItems);
      setInventoryMovements(nextMovs);
      if (optionalExpense) {
        const nextExpenses = [
          optionalExpense,
          ...expenses.filter((e) => e.expenseId !== optionalExpense.expenseId),
        ];
        setExpenses(nextExpenses);
        try {
          localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(nextExpenses));
        } catch {}
      }
      try {
        localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(nextItems));
        localStorage.setItem(MOVEMENTS_STORAGE_KEY, JSON.stringify(nextMovs));
      } catch {}
      showStatus(
        optionalExpense
          ? `Restock saved and expense (${formatInr(optionalExpense.amountInr)}) logged for "${sanitizedUpdatedItem.name}".`
          : `Stock movement recorded for "${sanitizedUpdatedItem.name}".`
      );
      return;
    }

    try {
      const itemRef = doc(db, 'inventoryItems', sanitizedUpdatedItem.itemId);
      const movRef = doc(db, 'inventoryMovements', sanitizedMovement.movementId);
      const expRef = optionalExpense ? doc(db, 'expenses', optionalExpense.expenseId) : null;

      const [existingSnap, existingExpSnap] = await Promise.all([
        getDoc(itemRef),
        expRef ? getDoc(expRef) : Promise.resolve(null),
      ]);

      if (existingExpSnap?.exists()) {
        const dupMsg = 'Duplicate restock expense prevented: this restock was already logged.';
        showError(dupMsg);
        throw new Error(dupMsg);
      }

      const batch = writeBatch(db);
      if (existingSnap.exists()) {
        const updatePayload: Record<string, unknown> = {
          ...sanitizedUpdatedItem,
          updatedAt: serverTimestamp(),
        };
        if (!canEditFinancialFields) {
          delete updatePayload.purchasePriceInr;
          delete updatePayload.supplierInfo;
        }
        batch.update(itemRef, stripUndefined(updatePayload));
      } else {
        const createPayload: Record<string, unknown> = {
          ...sanitizedUpdatedItem,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (!canEditFinancialFields) {
          delete createPayload.purchasePriceInr;
          delete createPayload.supplierInfo;
        }
        batch.set(itemRef, stripUndefined(createPayload));
      }

      batch.set(
        movRef,
        stripUndefined({
          ...sanitizedMovement,
          createdAt: serverTimestamp(),
        })
      );

      if (expRef && optionalExpense) {
        batch.set(
          expRef,
          stripUndefined({
            ...optionalExpense,
            createdAt: serverTimestamp(),
          })
        );
      }

      await batch.commit();

      setInventoryItems(nextItems);
      setInventoryMovements(nextMovs);
      if (optionalExpense) {
        const nextExpenses = [
          optionalExpense,
          ...expenses.filter((e) => e.expenseId !== optionalExpense.expenseId),
        ];
        setExpenses(nextExpenses);
        try {
          localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(nextExpenses));
        } catch {}
      }
      try {
        localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(nextItems));
        localStorage.setItem(MOVEMENTS_STORAGE_KEY, JSON.stringify(nextMovs));
      } catch {}

      showStatus(
        optionalExpense
          ? `Restock saved and expense (${formatInr(optionalExpense.amountInr)}) logged to Expenses Ledger.`
          : `Stock adjustment saved for "${sanitizedUpdatedItem.name}".`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to record stock movement and expense. No changes were saved.';
      showError(msg);
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  const handleUpdateStaffRoleAccount = async (
    row: StaffRoleRecord,
    updates: Partial<StaffRoleRecord>
  ) => {
    const permissionCheck = canModifyStaffTarget(staffRole, staffPermissions, row, updates);
    if (!permissionCheck.allowed) {
      showError(permissionCheck.reason || 'Permission denied to update staff record.');
      return;
    }
    const isRoleOrActiveChange =
      'role' in updates || 'active' in updates || 'employmentStatus' in updates;
    if (!isRoleOrActiveChange && !staffPermissions.manageStaff && !staffPermissions.manageTrainers && staffRole !== 'owner') {
      showError('Your role does not currently have permission to edit staff profiles.');
      return;
    }

    const sanitizedUpdates: Partial<StaffRoleRecord> = {
      ...updates,
    };
    if (updates.employmentStatus === 'inactive') {
      sanitizedUpdates.active = false;
    } else if (updates.active === false && !updates.employmentStatus) {
      sanitizedUpdates.employmentStatus = 'inactive';
    } else if (updates.active === true && (!updates.employmentStatus || updates.employmentStatus === 'active')) {
      sanitizedUpdates.employmentStatus = 'active';
    }

    if (!hasLiveBackendStaff) {
      setStaffRoles((prev) =>
        prev.map((s) => (s.uid === row.uid ? { ...s, ...sanitizedUpdates } : s))
      );
      showStatus(`Updated staff profile for ${row.displayName} (Preview).`);
      return;
    }
    try {
      await updateDoc(
        doc(db, 'staffRoles', row.uid),
        stripUndefined({
          ...sanitizedUpdates,
          updatedAt: serverTimestamp(),
        })
      );
      showStatus(`Updated staff record for ${row.displayName}.`);
    } catch {
      showError('Unable to update staff account.');
    }
  };

  const handleAddStaffAccount = async (input: AddStaffAccountInput) => {
    if (!staffPermissions.manageStaff && staffRole !== 'owner') {
      showError('Your role does not currently have permission to add staff members.');
      return;
    }
    if (input.role === 'owner' && staffRole !== 'owner') {
      showError('Managers cannot grant Owner permissions.');
      return;
    }
    const normalizedEmail = input.email.trim().toLowerCase().slice(0, 160);
    if (!normalizedEmail) {
      showError('A valid email address is required.');
      return;
    }
    const duplicateStaff = staffRoles.find(
      (s) => s.email.trim().toLowerCase() === normalizedEmail
    );
    if (duplicateStaff) {
      showError(`Staff account already exists for ${normalizedEmail}. Edit the existing record instead.`);
      return;
    }

    const staffUid = `staff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const inviteId = `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const isActive = input.employmentStatus !== 'inactive';
    const shouldCreateInvite = input.issueInvite && input.role !== 'owner';

    const newStaffRecord: StaffRoleRecord = {
      uid: staffUid,
      email: normalizedEmail,
      displayName: input.displayName.trim().slice(0, 80),
      role: input.role,
      inviteId: shouldCreateInvite ? inviteId : undefined,
      active: isActive,
      phone: input.phone?.trim() || undefined,
      joiningDate: input.joiningDate || undefined,
      employmentStatus: input.employmentStatus,
      responsibilities: input.responsibilities?.trim() || undefined,
      specialty: input.specialty?.trim() || undefined,
      qualifications: input.qualifications?.trim() || undefined,
      address: input.address?.trim() || undefined,
      emergencyContactName: input.emergencyContactName?.trim() || undefined,
      emergencyContactPhone: input.emergencyContactPhone?.trim() || undefined,
      photoURL: input.photoURL?.trim() || undefined,
      weeklySchedule: normalizeWeeklySchedule(input.weeklySchedule),
    };

    if (!hasLiveBackendStaff || !user) {
      setStaffRoles((prev) => [newStaffRecord, ...prev]);
      if (shouldCreateInvite) {
        setInvitations((prev) => [
          {
            inviteId,
            email: normalizedEmail,
            fullName: newStaffRecord.displayName,
            role: input.role === 'owner' ? 'manager' : input.role,
            status: 'pending',
            invitedBy: 'preview_owner',
          },
          ...prev,
        ]);
      }
      showStatus(`Added ${newStaffRecord.displayName} (${newStaffRecord.role}) in preview.`);
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'staffRoles', staffUid),
        stripUndefined({
          ...newStaffRecord,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      if (shouldCreateInvite) {
        batch.set(doc(db, 'staffInvitations', inviteId), {
          inviteId,
          email: normalizedEmail,
          fullName: newStaffRecord.displayName,
          role: input.role,
          status: 'pending',
          invitedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showStatus(
        shouldCreateInvite
          ? `Added ${newStaffRecord.displayName} and issued staff invitation.`
          : `Added ${newStaffRecord.displayName} to staff directory.`
      );
    } catch {
      showError('Unable to create staff account.');
    }
  };

  const handleSaveStaffSchedule = async (
    staff: StaffRoleRecord,
    schedule: StaffWeeklySchedule
  ) => {
    const check = canModifyStaffTarget(staffRole, staffPermissions, staff, {});
    if (!check.allowed) {
      showError(check.reason || 'Permission denied to update staff schedule.');
      return;
    }
    const normalized = normalizeWeeklySchedule({
      ...schedule,
      updatedAtIso: new Date().toISOString(),
    });
    await handleUpdateStaffRoleAccount(staff, { weeklySchedule: normalized });
  };

  const handleSubmitScheduleRequest = async (input: {
    requestedDays: WeekdayKey[];
    requestedStartTime: string;
    requestedEndTime: string;
    reason: string;
  }) => {
    const reqId = `sreq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const nowIso = new Date().toISOString();
    const record: StaffScheduleChangeRequest = {
      requestId: reqId,
      staffUid: resolvedStaffUid,
      staffName: sharedProps.currentStaffName,
      staffRole,
      requestedDays: input.requestedDays,
      requestedStartTime: input.requestedStartTime,
      requestedEndTime: input.requestedEndTime,
      reason: input.reason.trim().slice(0, 400),
      status: 'pending',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    if (!hasLiveBackendStaff || !user) {
      setStaffScheduleRequests((prev) => [record, ...prev]);
      showStatus('Schedule change request submitted (Preview).');
      return;
    }
    try {
      await setDoc(
        doc(db, 'staffScheduleRequests', reqId),
        stripUndefined({
          ...record,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      showStatus('Schedule change request submitted for review.');
    } catch {
      showError('Unable to submit schedule change request.');
    }
  };

  const handleReviewScheduleRequest = async (
    request: StaffScheduleChangeRequest,
    decision: 'approved' | 'rejected',
    reviewNotes?: string
  ) => {
    if (!staffPermissions.manageStaff && staffRole !== 'owner') {
      showError('Only Owners or authorized Managers can approve or reject schedule requests.');
      return;
    }
    const targetStaff = staffRoles.find((s) => s.uid === request.staffUid);
    if (
      (targetStaff?.role === 'owner' || targetStaff?.role === 'admin' || request.staffRole === 'owner') &&
      staffRole !== 'owner'
    ) {
      showError('Managers cannot modify Owner working schedules.');
      return;
    }

    const nowIso = new Date().toISOString();
    const nextSchedule: StaffWeeklySchedule = normalizeWeeklySchedule({
      workingDays: request.requestedDays,
      startTime: request.requestedStartTime,
      endTime: request.requestedEndTime,
      notes: reviewNotes?.trim() ? `Approved change: ${reviewNotes.trim()}` : undefined,
      updatedAtIso: nowIso,
    });

    if (!hasLiveBackendStaff || !user) {
      setStaffScheduleRequests((prev) =>
        prev.map((r) =>
          r.requestId === request.requestId
            ? {
                ...r,
                status: decision,
                reviewedByUid: resolvedStaffUid,
                reviewedByName: sharedProps.currentStaffName,
                reviewNotes: reviewNotes?.trim() || undefined,
                updatedAtIso: nowIso,
              }
            : r
        )
      );
      if (decision === 'approved') {
        setStaffRoles((prev) =>
          prev.map((s) =>
            s.uid === request.staffUid ? { ...s, weeklySchedule: nextSchedule } : s
          )
        );
      }
      showStatus(`Schedule request ${decision} for ${request.staffName} (Preview).`);
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(
        doc(db, 'staffScheduleRequests', request.requestId),
        stripUndefined({
          status: decision,
          reviewedByUid: user.uid,
          reviewedByName: sharedProps.currentStaffName,
          reviewNotes: reviewNotes?.trim() || undefined,
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        })
      );
      if (decision === 'approved' && targetStaff) {
        batch.update(
          doc(db, 'staffRoles', targetStaff.uid),
          stripUndefined({
            weeklySchedule: nextSchedule,
            updatedAt: serverTimestamp(),
          })
        );
      }
      await batch.commit();
      showStatus(
        decision === 'approved'
          ? `Approved schedule change and updated ${request.staffName}'s shift schedule.`
          : `Rejected schedule change request for ${request.staffName}.`
      );
    } catch {
      showError('Unable to review schedule request.');
    }
  };

  const handleSaveSalaryProfile = async (salaryProfile: StaffSalaryProfileRecord) => {
    if (!canAccessStaffSalary(staffRole, staffPermissions)) {
      showError('Unauthorized: salary information is restricted.');
      return;
    }
    if (!hasLiveBackendStaff || !user) {
      setStaffSalaryProfiles((prev) => [
        salaryProfile,
        ...prev.filter((p) => p.staffUid !== salaryProfile.staffUid),
      ]);
      showStatus('Salary structure saved (Preview).');
      return;
    }
    try {
      await setDoc(
        doc(db, 'staffSalaries', salaryProfile.staffUid),
        stripUndefined({
          ...salaryProfile,
          updatedByUid: user.uid,
          updatedByName: sharedProps.currentStaffName,
          updatedAt: serverTimestamp(),
        })
      );
      showStatus('Confidential salary structure saved.');
    } catch (err) {
      showError('Unable to save salary structure.');
      handleFirestoreError(err, OperationType.WRITE, `staffSalaries/${salaryProfile.staffUid}`);
    }
  };

  const handleRecordSalaryPayment = async (payment: StaffSalaryPaymentRecord) => {
    if (!canAccessStaffSalary(staffRole, staffPermissions)) {
      showError('Unauthorized: salary payment recording is restricted.');
      return;
    }
    if (!hasLiveBackendStaff || !user) {
      setStaffSalaryPayments((prev) => [payment, ...prev]);
      showStatus(`Recorded salary payment of ${formatInr(payment.amountInr)} (Preview).`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'staffSalaryPayments', payment.paymentId),
        stripUndefined({
          ...payment,
          recordedByUid: user.uid,
          recordedByName: sharedProps.currentStaffName,
          createdAt: serverTimestamp(),
        })
      );
      showStatus(`Recorded salary payment of ${formatInr(payment.amountInr)} for ${payment.staffName}.`);
    } catch (err) {
      showError('Unable to record salary payment.');
      handleFirestoreError(err, OperationType.WRITE, `staffSalaryPayments/${payment.paymentId}`);
    }
  };

  const handleSaveExpense = async (record: ExpenseRecord) => {
    if (staffRole !== 'owner' && !staffPermissions.viewFinancialReports) {
      showError('Your role does not have financial reporting permissions.');
      return;
    }
    const next = [record, ...expenses.filter((e) => e.expenseId !== record.expenseId)];
    setExpenses(next);
    try {
      localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (!hasLiveBackendStaff) {
      showStatus(`Expense "${record.title}" recorded in preview.`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'expenses', record.expenseId),
        stripUndefined({
          ...record,
          createdAt: serverTimestamp(),
        })
      );
      showStatus(`Expense "${record.title}" recorded successfully.`);
    } catch {
      showError('Unable to save expense record.');
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (staffRole !== 'owner' && !staffPermissions.viewFinancialReports) {
      showError('Your role does not have financial reporting permissions.');
      return;
    }
    const next = expenses.filter((e) => e.expenseId !== expenseId);
    setExpenses(next);
    try {
      localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (!hasLiveBackendStaff) {
      showStatus('Expense removed in preview.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'expenses', expenseId));
      showStatus('Expense deleted.');
    } catch {
      showError('Unable to delete expense.');
    }
  };

  const handleSaveWorkoutPlan = async (plan: AdvancedWorkoutPlan) => {
    if (staffRole !== 'owner' && staffRole !== 'trainer' && !staffPermissions.manageTrainers) {
      showError('Your role does not currently have permission to save workout plans.');
      return;
    }
    const nextPlans = [plan, ...workoutPlans.filter((w) => w.planId !== plan.planId)];
    setWorkoutPlans(nextPlans);
    try {
      localStorage.setItem(WORKOUT_PLANS_STORAGE_KEY, JSON.stringify(nextPlans));
    } catch {
      // Ignore storage errors
    }
    if (!hasLiveBackendStaff) {
      showStatus(`Workout plan "${plan.title}" saved in preview.`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'workoutPlans', plan.planId),
        stripUndefined({
          ...plan,
          updatedAt: serverTimestamp(),
        })
      );
      showStatus(`Workout plan "${plan.title}" saved.`);
    } catch {
      showError('Unable to save workout plan.');
    }
  };

  const handleDeleteWorkoutPlan = async (planId: string) => {
    if (staffRole !== 'owner' && staffRole !== 'trainer' && !staffPermissions.manageTrainers) {
      showError('Your role does not currently have permission to delete workout plans.');
      return;
    }
    const nextPlans = workoutPlans.filter((w) => w.planId !== planId);
    setWorkoutPlans(nextPlans);
    try {
      localStorage.setItem(WORKOUT_PLANS_STORAGE_KEY, JSON.stringify(nextPlans));
    } catch {
      // Ignore storage errors
    }
    if (!hasLiveBackendStaff) {
      showStatus('Workout plan removed in preview.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'workoutPlans', planId));
      showStatus('Workout plan deleted.');
    } catch {
      showError('Unable to delete workout plan.');
    }
  };

  const handleApproveClaim = async (claim: MembershipClaimRequest) => {
    if (!staffPermissions.verifyPayments) {
      showError('Your role does not currently have permission to approve membership claims.');
      return;
    }
    const reviewedAtIso = new Date().toISOString();
    const nextClaims = membershipClaims.map((c) =>
      c.claimId === claim.claimId
        ? { ...c, status: 'approved' as const, reviewedBy: resolvedStaffUid, reviewedAtIso }
        : c
    );
    setMembershipClaims(nextClaims);
    const physicalMatch = physicalMembers.find((pm) => pm.memberId === claim.memberId);
    const nextPhysical = physicalMembers.map((pm) =>
      pm.memberId === claim.memberId ? { ...pm, linkedUid: claim.uid } : pm
    );
    setPhysicalMembers(nextPhysical);
    try {
      localStorage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(nextClaims));
      localStorage.setItem(PHYSICAL_MEMBERS_STORAGE_KEY, JSON.stringify(nextPhysical));
    } catch {
      // Ignore storage errors
    }

    if (!hasLiveBackendStaff || !user) {
      showStatus('Membership claim approved and online account successfully linked.');
      return;
    }
    try {
      await updateDoc(
        doc(db, 'membershipClaims', claim.claimId),
        {
          status: 'approved',
          reviewedBy: user.uid,
          reviewedAtIso,
          updatedAt: serverTimestamp(),
        }
      );
      if (physicalMatch) {
        await setDoc(
          doc(db, 'physicalMembers', physicalMatch.memberId),
          stripUndefined({
            ...physicalMatch,
            linkedUid: claim.uid,
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
      if (claim.uid && !claim.uid.startsWith('unauth_') && !claim.uid.startsWith('user_demo_')) {
        const memRef = doc(db, 'memberships', claim.uid);
        const memSnap = await getDoc(memRef);
        const windowDates = calculateRenewalWindowClient({
          planId: 'physical-claim',
          durationLabel: physicalMatch?.durationLabel || '12 Months',
          timezone: DEFAULT_GYM_TIMEZONE,
        });
        const startDateIso = physicalMatch?.startDateIso || windowDates.startDateIso;
        const expiryDateIso = physicalMatch?.expiryDateIso || windowDates.expiryDateIso;
        const expiryAtMs = windowDates.expiryAtMs;

        if (memSnap.exists()) {
          await updateDoc(memRef, {
            planId: 'physical-claim',
            planName: physicalMatch?.planName || 'Offline Membership Transfer',
            durationLabel: physicalMatch?.durationLabel || 'Active Term',
            priceDisplay: 'Verified Offline',
            status: 'active',
            autoPayConsent: false,
            startDateIso,
            expiryDateIso,
            expiryAtMs,
            timezone: DEFAULT_GYM_TIMEZONE,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(memRef, {
            uid: claim.uid,
            planId: 'physical-claim',
            planName: physicalMatch?.planName || 'Offline Membership Transfer',
            durationLabel: physicalMatch?.durationLabel || 'Active Term',
            priceDisplay: 'Verified Offline',
            status: 'active',
            autoPayConsent: false,
            startDateIso,
            expiryDateIso,
            expiryAtMs,
            timezone: DEFAULT_GYM_TIMEZONE,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        void syncMembershipsWithServer([
          {
            uid: claim.uid,
            memberName: claim.fullName,
            planId: 'physical-claim',
            planName: physicalMatch?.planName || 'Offline Membership Transfer',
            durationLabel: physicalMatch?.durationLabel || 'Active Term',
            priceDisplay: 'Verified Offline',
            status: 'active',
            startDateIso,
            expiryDateIso,
            expiryAtMs,
            timezone: DEFAULT_GYM_TIMEZONE,
          },
        ]).then((res) => {
          if (res) setLifecycleState(res);
        });
      }
      showStatus('Membership claim approved and online account linked.');
    } catch {
      showError('Unable to finalize membership claim in database.');
    }
  };

  const handleRejectClaim = async (claim: MembershipClaimRequest) => {
    if (!staffPermissions.verifyPayments) {
      showError('Your role does not currently have permission to reject membership claims.');
      return;
    }
    const reviewedAtIso = new Date().toISOString();
    const nextClaims = membershipClaims.map((c) =>
      c.claimId === claim.claimId
        ? { ...c, status: 'rejected' as const, reviewedBy: resolvedStaffUid, reviewedAtIso }
        : c
    );
    setMembershipClaims(nextClaims);
    try {
      localStorage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(nextClaims));
    } catch {
      // Ignore storage errors
    }

    if (!hasLiveBackendStaff || !user) {
      showError('Membership claim rejected.');
      return;
    }
    try {
      await updateDoc(
        doc(db, 'membershipClaims', claim.claimId),
        {
          status: 'rejected',
          reviewedBy: user.uid,
          reviewedAtIso,
          updatedAt: serverTimestamp(),
        }
      );
      showStatus('Membership claim marked as rejected.');
    } catch {
      showError('Unable to update claim status.');
    }
  };

  const handleAddPhysicalMember = async (rec: PhysicalMemberRecord) => {
    if (
      !staffPermissions.editMembers &&
      !staffPermissions.verifyPayments &&
      !staffPermissions.manageMemberships
    ) {
      showError('Your role does not currently have permission to add physical members.');
      return;
    }
    const next = [rec, ...physicalMembers.filter((m) => m.memberId !== rec.memberId)];
    setPhysicalMembers(next);
    try {
      localStorage.setItem(PHYSICAL_MEMBERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    if (!hasLiveBackendStaff) {
      showStatus(`Created physical member record ${rec.memberId} for ${rec.fullName}.`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'physicalMembers', rec.memberId),
        stripUndefined({
          ...rec,
          updatedAt: serverTimestamp(),
        })
      );
      showStatus(`Created physical member record ${rec.memberId} for ${rec.fullName}.`);
    } catch {
      showError('Unable to save physical member record.');
    }
  };

  const handleImportPhysicalMembers = async (records: PhysicalMemberRecord[]) => {
    if (
      !staffPermissions.editMembers &&
      !staffPermissions.verifyPayments &&
      !staffPermissions.manageMemberships
    ) {
      showError('Your role does not currently have permission to import physical members.');
      return;
    }
    const merged = [
      ...records,
      ...physicalMembers.filter((existing) => !records.some((r) => r.memberId === existing.memberId)),
    ];
    setPhysicalMembers(merged);
    try {
      localStorage.setItem(PHYSICAL_MEMBERS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage errors
    }
    if (!hasLiveBackendStaff) {
      showStatus(`Imported ${records.length} physical member records from offline roster.`);
      return;
    }
    try {
      const batch = writeBatch(db);
      records.forEach((rec) => {
        batch.set(
          doc(db, 'physicalMembers', rec.memberId),
          stripUndefined({
            ...rec,
            updatedAt: serverTimestamp(),
          })
        );
      });
      await batch.commit();
      showStatus(`Imported ${records.length} physical member records to database.`);
    } catch {
      showError('Unable to import physical member records.');
    }
  };

  const handleSaveCrowdSettings = async (
    next: Omit<CrowdManagementConfig, 'settingId' | 'updatedBy'>
  ) => {
    if (!staffPermissions.manageCrowdSettings) {
      showError('Your role does not currently have crowd settings permission.');
      return;
    }
    await saveCrowdConfig({ settingId: 'crowdConfig', ...next });
    showStatus('Crowd safe capacity & alert thresholds saved.');
  };

  const handleSaveLegalSettings = async (payload: {
    documentVersion: string;
    gymRulesText: string;
    liabilityWaiverText: string;
    healthDeclarationText: string;
  }) => {
    if (staffRole !== 'owner') {
      showError('Only the Owner can edit digital waiver & legal terms.');
      return;
    }
    setLegalDocData(payload);
    try {
      localStorage.setItem(LEGAL_DOCS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
    if (!hasLiveBackendStaff || !user) {
      showStatus('Legal waiver settings updated (Preview).');
      return;
    }
    try {
      await setDoc(doc(db, 'gymSettings', 'legal'), {
        settingId: 'legal',
        ...payload,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      showStatus('Digital waiver & legal terms published.');
    } catch {
      showError('Unable to save legal waiver settings.');
    }
  };

  const handleAdjustMembership = async (input: {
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
  }) => {
    if (!staffPermissions.manageMemberships && staffRole !== 'owner') {
      showError('Only Owners or Managers with membership management permission can modify lifecycle state.');
      return;
    }

    const targetMemberRow = members.find((m) => m.uid === input.uid);
    const matchedPlan = input.planId ? managedPlans.find((p) => p.planId === input.planId) : undefined;
    const res = await adjustMemberMembershipApi({
      ...input,
      durationLabel: input.durationLabel || matchedPlan?.durationLabel,
      priceDisplay: input.priceDisplay || matchedPlan?.priceDisplay,
      durationDays: input.durationDays || matchedPlan?.durationDays,
      staffUid: resolvedStaffUid,
      staffName: sharedProps.currentStaffName,
      staffRole,
      branchId: targetMemberRow?.branchId || activeWriteBranchId,
    });

    if (!res.success || !res.membership) {
      showError(res.error || 'Unable to update membership lifecycle state.');
      return;
    }

    const updated = res.membership as Partial<MembershipRecord> & {
      status: MembershipLifecycleStatus;
    };

    setMembers((prev) =>
      prev.map((m) =>
        m.uid === input.uid
          ? {
              ...m,
              membershipStatus: updated.status,
              planId: updated.planId || m.planId,
              planName: updated.planName || m.planName,
              durationLabel: updated.durationLabel || m.durationLabel,
              priceDisplay: updated.priceDisplay || m.priceDisplay,
              startDateIso: updated.startDateIso || m.startDateIso,
              expiryDateIso: updated.expiryDateIso || m.expiryDateIso,
              expiryAtMs: updated.expiryAtMs ?? m.expiryAtMs,
              expiredAtIso: updated.expiredAtIso,
              suspendedAtIso: updated.suspendedAtIso,
              cancelledAtIso: updated.cancelledAtIso,
              suspensionReason: updated.suspensionReason,
              correctedBy: resolvedStaffUid,
            }
          : m
      )
    );

    if (!res.persistedInFirestore && hasLiveBackendStaff && user) {
      try {
        const memRef = doc(db, 'memberships', input.uid);
        const memSnap = await getDoc(memRef);
        const patch: Record<string, unknown> = {
          uid: input.uid,
          planId: updated.planId || 'plan-annual',
          planName: updated.planName || 'Club Membership',
          durationLabel: updated.durationLabel || 'Standard Term',
          priceDisplay: updated.priceDisplay || '₹5,999',
          status: updated.status,
          startDateIso: updated.startDateIso || new Date().toISOString().slice(0, 10),
          expiryDateIso: updated.expiryDateIso || new Date().toISOString().slice(0, 10),
          expiryAtMs: updated.expiryAtMs ?? Date.now(),
          timezone: updated.timezone || DEFAULT_GYM_TIMEZONE,
          correctedBy: user.uid,
          manualCorrectionReason: input.reason || `Staff ${input.action}`,
          updatedAt: serverTimestamp(),
        };
        if (updated.status === 'suspended') {
          patch.suspendedAtIso = updated.suspendedAtIso || new Date().toISOString();
          patch.suspensionReason = updated.suspensionReason || input.reason || 'Suspended by staff';
        } else if (updated.status === 'cancelled') {
          patch.cancelledAtIso = updated.cancelledAtIso || new Date().toISOString();
          patch.suspensionReason = updated.suspensionReason || input.reason || 'Cancelled by staff';
        } else if (memSnap.exists()) {
          patch.suspendedAtIso = deleteField();
          patch.cancelledAtIso = deleteField();
          patch.suspensionReason = deleteField();
          if (updated.status === 'active' || updated.status === 'expiring_soon') {
            patch.expiredAtIso = deleteField();
            patch.expiredAtMs = deleteField();
          }
        }

        if (memSnap.exists()) {
          await updateDoc(memRef, patch);
        } else {
          await setDoc(memRef, { ...patch, autoPayConsent: false, createdAt: serverTimestamp() });
        }
      } catch {
        showError('Updated server lifecycle state, but Firestore sync encountered an error.');
      }
    }

    const refreshed = await fetchMembershipLifecycleState();
    if (refreshed) setLifecycleState(refreshed);
    showStatus(
      `Membership updated (${input.action.replace('_', ' ')} -> ${updated.status.replace('_', ' ')}).`
    );
  };

  const handleRunExpirySweep = async () => {
    const res = await runMembershipExpirySweepApi();
    if (!res.success) {
      showError('Unable to run membership expiry sweep.');
      return;
    }
    const refreshed = await fetchMembershipLifecycleState();
    if (refreshed) {
      setLifecycleState(refreshed);
      const serverMap = new Map(refreshed.memberships.map((m) => [String(m.uid), m]));
      if (!res.persistedInFirestore && hasLiveBackendStaff && user && (staffPermissions.manageMemberships || staffRole === 'owner')) {
        for (const m of members) {
          const srv = serverMap.get(m.uid);
          if (!srv) continue;
          if (
            (srv.status === 'expired' || srv.status === 'expiring_soon') &&
            srv.status !== m.membershipStatus &&
            (m.membershipStatus === 'active' || m.membershipStatus === 'expiring_soon')
          ) {
            try {
              const memRef = doc(db, 'memberships', m.uid);
              const existingSnap = await getDoc(memRef);
              if (existingSnap.exists()) {
                await updateDoc(memRef, {
                  status: srv.status,
                  ...(srv.expiredAtIso ? { expiredAtIso: String(srv.expiredAtIso) } : {}),
                  ...(typeof srv.expiredAtMs === 'number' ? { expiredAtMs: srv.expiredAtMs } : {}),
                  updatedAt: serverTimestamp(),
                });
              }
            } catch {
              // Non-blocking sync write
            }
          }
        }
      }
      setMembers((prev) =>
        prev.map((m) => {
          const srv = serverMap.get(m.uid);
          if (!srv) return m;
          return {
            ...m,
            membershipStatus: (srv.status as MembershipLifecycleStatus) || m.membershipStatus,
            expiredAtIso: srv.expiredAtIso ? String(srv.expiredAtIso) : m.expiredAtIso,
          };
        })
      );
    }
    showStatus(
      `Expiry sweep complete (${res.timezone || DEFAULT_GYM_TIMEZONE}): ${res.evaluatedCount || 0} checked, ${res.expiredTransitionCount || 0} expired, ${res.remindersEmitted || 0} in-app reminders emitted.`
    );
  };

  const handleSaveLifecycleConfig = async (input: {
    timezone: string;
    expiringSoonDays: number;
    reminderIntervalsDays: number[];
  }) => {
    if (!staffPermissions.manageMemberships && staffRole !== 'owner') {
      showError('Only Owners or authorized Managers can update expiry & reminder rules.');
      return;
    }
    const res = await saveMembershipLifecycleConfigApi({
      ...input,
      updatedBy: resolvedStaffUid,
    });
    if (!res.success) {
      showError('Invalid timezone or lifecycle configuration.');
      return;
    }
    if (!res.persistedInFirestore && hasLiveBackendStaff && user) {
      try {
        await setDoc(doc(db, 'gymSettings', 'membershipConfig'), {
          settingId: 'membershipConfig',
          timezone: res.config?.timezone || input.timezone,
          expiringSoonDays: res.config?.expiringSoonDays ?? input.expiringSoonDays,
          reminderIntervalsDays: res.config?.reminderIntervalsDays ?? input.reminderIntervalsDays,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking if settings rule rejects manager without manageSettings
      }
    }
    const refreshed = await fetchMembershipLifecycleState();
    if (refreshed) setLifecycleState(refreshed);
    showStatus('Automated expiry & in-app reminder rules saved.');
  };

  const handleSaveSystemConfig = async (
    next: SystemPreferencesConfig,
    auditSummary?: string,
    auditSection: SettingsAuditEntry['section'] = 'system_preferences'
  ) => {
    if (!staffPermissions.manageSettings && staffRole !== 'owner') {
      showError('Your role does not have permission to update system configuration.');
      return;
    }
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    const nowIso = new Date().toISOString();
    const updatedAuditLogs = auditSummary
      ? appendSettingsAuditLog(next.auditLogs || systemConfig.auditLogs, {
          section: auditSection,
          summary: auditSummary,
          updatedByUid: resolvedStaffUid,
          updatedByName: actorName,
          updatedAtIso: nowIso,
        })
      : next.auditLogs || systemConfig.auditLogs || [];

    const payload = normalizeSystemPreferences({
      ...next,
      auditLogs: updatedAuditLogs,
      updatedBy: resolvedStaffUid,
      updatedByName: actorName,
      updatedAtIso: nowIso,
    });

    setSystemConfig(payload);
    try {
      localStorage.setItem(SYSTEM_CONFIG_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }

    void syncStaffRolesWithServer(
      staffRoles.map((r) => ({
        uid: r.uid,
        role: r.role,
        active: r.active,
        email: r.email,
        primaryBranchId: r.primaryBranchId,
        assignedBranchIds: r.assignedBranchIds,
      })),
      {
        managerManualAttendanceCorrection: managerPermissionsConfig.manualAttendanceCorrection,
        multiBranchEnabled: payload.multiBranchEnabled,
      }
    );

    if (!hasLiveBackendStaff || !user) {
      showStatus(auditSummary || 'System preferences updated (Preview).');
      return;
    }

    try {
      await setDoc(
        doc(db, 'gymSettings', 'systemConfig'),
        stripUndefined({
          ...payload,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        })
      );
      showStatus(auditSummary || 'System preferences saved to cloud.');
    } catch {
      showError('Unable to save system preferences to Firestore.');
    }
  };

  const handleRecordSettingsAudit = async (
    section: SettingsAuditEntry['section'],
    summary: string
  ) => {
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    const nextLogs = appendSettingsAuditLog(systemConfig.auditLogs, {
      section,
      summary,
      updatedByUid: resolvedStaffUid,
      updatedByName: actorName,
    });
    const nextConfig: SystemPreferencesConfig = {
      ...systemConfig,
      auditLogs: nextLogs,
      updatedBy: resolvedStaffUid,
      updatedByName: actorName,
      updatedAtIso: new Date().toISOString(),
    };
    setSystemConfig(nextConfig);
    try {
      localStorage.setItem(SYSTEM_CONFIG_STORAGE_KEY, JSON.stringify(nextConfig));
    } catch {
      // Ignore storage errors
    }
    if (hasLiveBackendStaff && user) {
      try {
        await setDoc(
          doc(db, 'gymSettings', 'systemConfig'),
          stripUndefined({
            ...nextConfig,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          })
        );
      } catch {
        // Non-blocking audit log write
      }
    }
  };

  const handleSaveBranch = async (
    input: Partial<GymBranchRecord> & { name: string; address: string; phone: string }
  ) => {
    if (staffRole !== 'owner') {
      showError('Only the Owner can add or edit gym branches.');
      return;
    }
    const nowIso = new Date().toISOString();
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    const isNew = !input.branchId;
    const branchId =
      input.branchId ||
      `branch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const existing = branches.find((b) => b.branchId === branchId);
    const managerRecord = input.managerUid
      ? staffRoles.find((s) => s.uid === input.managerUid)
      : undefined;

    const branchDoc = normalizeBranchRecord(
      {
        ...existing,
        ...input,
        branchId,
        managerUid: input.managerUid || undefined,
        managerName: input.managerUid
          ? input.managerName || managerRecord?.displayName || existing?.managerName
          : undefined,
        status: input.status || existing?.status || 'active',
        isPrimary:
          typeof input.isPrimary === 'boolean'
            ? input.isPrimary
            : existing?.isPrimary ?? false,
        createdAtIso: existing?.createdAtIso || nowIso,
        updatedAtIso: nowIso,
        updatedBy: resolvedStaffUid,
        updatedByName: actorName,
      },
      branchId
    );

    const nextBranches = (() => {
      const filtered = branches.filter((b) => b.branchId !== branchId);
      const merged = branchDoc.isPrimary
        ? [branchDoc, ...filtered.map((b) => ({ ...b, isPrimary: false }))]
        : [branchDoc, ...filtered];
      return merged.sort((a, b) => {
        if (a.isPrimary && !b.isPrimary) return -1;
        if (!a.isPrimary && b.isPrimary) return 1;
        return a.name.localeCompare(b.name);
      });
    })();

    setBranches(nextBranches);
    try {
      localStorage.setItem(BRANCHES_STORAGE_KEY, JSON.stringify(nextBranches));
    } catch {
      // Ignore storage errors
    }

    if (branchDoc.managerUid && managerRecord) {
      const mergedAssigned = Array.from(
        new Set([...(managerRecord.assignedBranchIds || []), branchId])
      );
      setStaffRoles((prev) =>
        prev.map((s) =>
          s.uid === branchDoc.managerUid
            ? {
                ...s,
                primaryBranchId: s.primaryBranchId || branchId,
                assignedBranchIds: mergedAssigned,
              }
            : s
        )
      );
    }

    if (!hasLiveBackendStaff || !user) {
      await handleRecordSettingsAudit(
        'branches',
        `${isNew ? 'Added branch' : 'Updated branch'}: ${branchDoc.name}`
      );
      showStatus(`${isNew ? 'Created' : 'Updated'} branch "${branchDoc.name}" (Preview).`);
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'branches', branchId),
        stripUndefined({
          ...branchDoc,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        })
      );
      if (branchDoc.isPrimary) {
        for (const other of branches) {
          if (other.branchId !== branchId && other.isPrimary) {
            batch.update(doc(db, 'branches', other.branchId), {
              isPrimary: false,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      if (branchDoc.managerUid && managerRecord) {
        const mergedAssigned = Array.from(
          new Set([...(managerRecord.assignedBranchIds || []), branchId])
        );
        batch.update(doc(db, 'staffRoles', branchDoc.managerUid), {
          primaryBranchId: managerRecord.primaryBranchId || branchId,
          assignedBranchIds: mergedAssigned,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await handleRecordSettingsAudit(
        'branches',
        `${isNew ? 'Added branch' : 'Updated branch'}: ${branchDoc.name}`
      );
      showStatus(`${isNew ? 'Created' : 'Updated'} branch "${branchDoc.name}".`);
    } catch {
      showError('Unable to save branch configuration to Firestore.');
    }
  };

  const handleToggleBranchStatus = async (branch: GymBranchRecord) => {
    if (staffRole !== 'owner') {
      showError('Only the Owner can activate or deactivate branches.');
      return;
    }
    if (branch.isPrimary && branch.status === 'active') {
      showError('Cannot deactivate the Primary Club branch. Set another branch as primary first.');
      return;
    }
    const nextStatus: GymBranchRecord['status'] =
      branch.status === 'active' ? 'inactive' : 'active';
    const nowIso = new Date().toISOString();
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    const updatedBranch: GymBranchRecord = {
      ...branch,
      status: nextStatus,
      updatedAtIso: nowIso,
      updatedBy: resolvedStaffUid,
      updatedByName: actorName,
    };

    const nextList = branches.map((b) => (b.branchId === branch.branchId ? updatedBranch : b));
    setBranches(nextList);
    try {
      localStorage.setItem(BRANCHES_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage errors
    }

    if (!hasLiveBackendStaff || !user) {
      await handleRecordSettingsAudit(
        'branches',
        `${nextStatus === 'active' ? 'Activated' : 'Deactivated'} branch ${branch.name}`
      );
      showStatus(`Branch "${branch.name}" marked ${nextStatus}.`);
      return;
    }

    try {
      await updateDoc(doc(db, 'branches', branch.branchId), {
        status: nextStatus,
        updatedAtIso: nowIso,
        updatedBy: user.uid,
        updatedByName: actorName,
        updatedAt: serverTimestamp(),
      });
      await handleRecordSettingsAudit(
        'branches',
        `${nextStatus === 'active' ? 'Activated' : 'Deactivated'} branch ${branch.name}`
      );
      showStatus(`Branch "${branch.name}" marked ${nextStatus}.`);
    } catch {
      showError('Unable to update branch status.');
    }
  };

  const handleAssignBranchManager = async (branchId: string, managerUid: string) => {
    if (staffRole !== 'owner') {
      showError('Only the Owner can assign branch managers.');
      return;
    }
    const targetBranch = branches.find((b) => b.branchId === branchId);
    if (!targetBranch) return;
    const managerRecord = managerUid
      ? staffRoles.find((s) => s.uid === managerUid)
      : undefined;
    const nowIso = new Date().toISOString();
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;

    const updatedBranch: GymBranchRecord = {
      ...targetBranch,
      managerUid: managerUid || undefined,
      managerName: managerRecord?.displayName || undefined,
      updatedAtIso: nowIso,
      updatedBy: resolvedStaffUid,
      updatedByName: actorName,
    };

    const nextList = branches.map((b) => (b.branchId === branchId ? updatedBranch : b));
    setBranches(nextList);
    try {
      localStorage.setItem(BRANCHES_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage errors
    }

    if (managerRecord) {
      const mergedAssigned = Array.from(
        new Set([...(managerRecord.assignedBranchIds || []), branchId])
      );
      setStaffRoles((prev) =>
        prev.map((s) =>
          s.uid === managerRecord.uid
            ? {
                ...s,
                primaryBranchId: s.primaryBranchId || branchId,
                assignedBranchIds: mergedAssigned,
              }
            : s
        )
      );
    }

    if (!hasLiveBackendStaff || !user) {
      await handleRecordSettingsAudit(
        'branches',
        managerRecord
          ? `Assigned ${managerRecord.displayName} as manager for ${targetBranch.name}`
          : `Cleared manager assignment on ${targetBranch.name}`
      );
      showStatus(
        managerRecord
          ? `Assigned ${managerRecord.displayName} to ${targetBranch.name}.`
          : `Cleared manager on ${targetBranch.name}.`
      );
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'branches', branchId),
        stripUndefined({
          ...updatedBranch,
          managerUid: managerUid || deleteField(),
          managerName: managerRecord?.displayName || deleteField(),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
      if (managerRecord) {
        const mergedAssigned = Array.from(
          new Set([...(managerRecord.assignedBranchIds || []), branchId])
        );
        batch.update(doc(db, 'staffRoles', managerRecord.uid), {
          primaryBranchId: managerRecord.primaryBranchId || branchId,
          assignedBranchIds: mergedAssigned,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await handleRecordSettingsAudit(
        'branches',
        managerRecord
          ? `Assigned ${managerRecord.displayName} as manager for ${targetBranch.name}`
          : `Cleared manager assignment on ${targetBranch.name}`
      );
      showStatus(
        managerRecord
          ? `Assigned ${managerRecord.displayName} to ${targetBranch.name}.`
          : `Cleared manager on ${targetBranch.name}.`
      );
    } catch {
      showError('Unable to assign branch manager in Firestore.');
    }
  };

  const handleSwitchPreviewRole = (targetRole: StaffPortalRole) => {
    setDemoRole(mapStaffPortalRoleToUserRole(targetRole), targetRole);
    showStatus(`Switched Staff Portal view to ${getStaffRoleLabel(targetRole)}.`);
  };

  const resolvedStaffUid =
    user?.uid || (staffRole === 'receptionist' ? 'demo_reception_1' : `demo_${staffRole}_1`);

  const currentStaffRecord = useMemo(
    () =>
      staffRoles.find(
        (r) =>
          r.uid === resolvedStaffUid ||
          (user?.email && r.email.toLowerCase() === user.email.toLowerCase())
      ) || null,
    [staffRoles, resolvedStaffUid, user?.email]
  );

  const effectiveBranches = useMemo(
    () => (branches.length > 0 ? branches : [DEFAULT_PRIMARY_BRANCH]),
    [branches]
  );

  const activeWriteBranchId = useMemo(() => {
    if (!systemConfig.multiBranchEnabled) return undefined;
    if (activeBranchFilter !== 'all') return activeBranchFilter;
    return currentStaffRecord?.primaryBranchId || systemConfig.defaultBranchId || 'branch_main';
  }, [
    systemConfig.multiBranchEnabled,
    systemConfig.defaultBranchId,
    activeBranchFilter,
    currentStaffRecord?.primaryBranchId,
  ]);

  const scopedMembers = useMemo(() => {
    const baseMembers =
      staffRole === 'trainer'
        ? members.filter((m) => m.assignedTrainerId === resolvedStaffUid)
        : members;
    return filterRecordsByBranchAccess(
      baseMembers,
      staffRole,
      currentStaffRecord,
      systemConfig.multiBranchEnabled,
      activeBranchFilter
    );
  }, [
    members,
    staffRole,
    resolvedStaffUid,
    currentStaffRecord,
    systemConfig.multiBranchEnabled,
    activeBranchFilter,
  ]);

  const scopedOrders = useMemo(
    () =>
      staffPermissions.viewPayments
        ? filterRecordsByBranchAccess(
            orders,
            staffRole,
            currentStaffRecord,
            systemConfig.multiBranchEnabled,
            activeBranchFilter
          )
        : [],
    [
      orders,
      staffPermissions.viewPayments,
      staffRole,
      currentStaffRecord,
      systemConfig.multiBranchEnabled,
      activeBranchFilter,
    ]
  );

  const scopedAttendanceRecords = useMemo(
    () =>
      filterRecordsByBranchAccess(
        attendanceRecords,
        staffRole,
        currentStaffRecord,
        systemConfig.multiBranchEnabled,
        activeBranchFilter
      ),
    [
      attendanceRecords,
      staffRole,
      currentStaffRecord,
      systemConfig.multiBranchEnabled,
      activeBranchFilter,
    ]
  );

  const scopedScheduleSessions = useMemo(
    () =>
      filterRecordsByBranchAccess(
        scheduleSessions,
        staffRole,
        currentStaffRecord,
        systemConfig.multiBranchEnabled,
        activeBranchFilter
      ),
    [
      scheduleSessions,
      staffRole,
      currentStaffRecord,
      systemConfig.multiBranchEnabled,
      activeBranchFilter,
    ]
  );

  const scopedInventoryItems = useMemo(
    () =>
      filterRecordsByBranchAccess(
        inventoryItems,
        staffRole,
        currentStaffRecord,
        systemConfig.multiBranchEnabled,
        activeBranchFilter
      ),
    [
      inventoryItems,
      staffRole,
      currentStaffRecord,
      systemConfig.multiBranchEnabled,
      activeBranchFilter,
    ]
  );

  const handleSaveRenewalFollowUp = async (input: {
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
  }): Promise<{ success: boolean; error?: string }> => {
    if (!staffPermissions.viewMemberships && staffRole !== 'owner' && staffRole !== 'receptionist') {
      const msg = 'Permission denied to record renewal follow-ups.';
      showError(msg);
      return { success: false, error: msg };
    }

    const followUpId = `fu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const staffUid = resolvedStaffUid;
    const staffName = profile?.displayName || currentStaffDisplayName;

    const followUpRecord: RenewalFollowUpRecord = {
      followUpId,
      uid: input.uid,
      memberName: input.memberName,
      memberPhone: input.memberPhone,
      planId: input.planId,
      planName: input.planName,
      expiryDateIso: input.expiryDateIso,
      outcome: input.outcome,
      promisedDateIso: input.promisedDateIso,
      nextFollowUpDateIso: input.nextFollowUpDateIso,
      note: input.note?.trim().slice(0, 400),
      staffUid,
      staffName,
      staffRole,
      followedUpAtIso: nowIso,
      createdAtIso: nowIso,
    };

    if (hasLiveBackendStaff) {
      try {
        await setDoc(doc(db, 'renewalFollowUps', followUpId), {
          ...followUpRecord,
          createdAt: serverTimestamp(),
        });
        showStatus(`Renewal follow-up for ${input.memberName} saved successfully.`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Database error';
        showError(`Failed to save follow-up: ${msg}`);
        return { success: false, error: msg };
      }
    } else {
      showStatus(`Recorded renewal follow-up for ${input.memberName} (Preview).`);
    }

    setRenewalFollowUps((prev) => [followUpRecord, ...prev]);
    return { success: true };
  };

  const sharedProps: StaffPortalSharedProps = {
    staffRole,
    staffPermissions,
    currentStaffUid: resolvedStaffUid,
    currentStaffName:
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`,
    isDemoPreview: isDemoOverride,
    members: scopedMembers,
    orders: scopedOrders,
    enquiries: staffPermissions.viewEnquiries ? enquiries : [],
    attendanceRecords: scopedAttendanceRecords,
    expectedPlans,
    classBookings,
    scheduleSessions: scopedScheduleSessions,
    staffRoles,
    invitations: staffPermissions.manageStaff ? invitations : [],
    gymContent,
    announcements,
    managedPlans,
    workoutPlans,
    physicalMembers,
    membershipClaims,
    crowdConfig,
    supportTickets,
    systemConfig,
    branches: effectiveBranches,
    activeBranchFilter,
    globalSearch,
    renewalFollowUps: staffRole === 'trainer' ? [] : renewalFollowUps,
    onSaveRenewalFollowUp: handleSaveRenewalFollowUp,
    onNavigateSection: (sec) => {
      navigateConsolidatedSection(sec, true);
    },
    onSetStatus: showStatus,
    onSetError: showError,
  };

  const handleAddMember = async (
    formData: MemberFormData
  ): Promise<{ success: boolean; memberUid?: string; error?: string }> => {
    if (
      !staffPermissions.editMembers &&
      !staffPermissions.manageMemberships &&
      staffRole !== 'owner' &&
      staffRole !== 'receptionist'
    ) {
      showError('You do not have permission to add new members.');
      return { success: false, error: 'Unauthorized' };
    }

    const cleanName = formData.displayName.trim();
    const cleanPhone = formData.phone.trim();
    if (!cleanName) {
      showError('Member full name is required.');
      return { success: false, error: 'Member full name is required.' };
    }
    if (!cleanPhone) {
      showError('Member contact phone number is required.');
      return { success: false, error: 'Member contact phone number is required.' };
    }

    // Check duplicate phone or email in existing roster
    const existing = findDuplicateMemberForEnquiry(
      { phone: cleanPhone, email: formData.email?.trim() },
      members
    );

    if (existing && formData.preventDuplicate) {
      const msg = `Duplicate member prevented: ${existing.displayName} (${existing.phone}) is already registered.`;
      showError(msg);
      return { success: false, error: msg };
    }

    const targetUid =
      formData.uid ||
      (existing ? existing.uid : `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

    const userPayload: Record<string, unknown> = {
      uid: targetUid,
      displayName: cleanName,
      phone: cleanPhone,
      email: formData.email?.trim() || '',
      gender: formData.gender || '',
      address: formData.address?.trim() || '',
      dateOfBirth: formData.dateOfBirth || '',
      emergencyContactName: formData.emergencyContactName?.trim() || '',
      emergencyContactPhone: formData.emergencyContactPhone?.trim() || '',
      photoURL: formData.photoURL || '',
      preferredGoal: formData.preferredGoal || 'General Fitness',
      profileCompleted: true,
      waiverAccepted: false,
      updatedAt: serverTimestamp(),
    };

    const startDate = formData.startDateIso || new Date().toISOString().slice(0, 10);
    const expiryDate =
      formData.expiryDateIso ||
      new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
    const expiryAtMs = new Date(expiryDate).getTime();
    const planId = formData.planId || 'plan-annual';
    const planName = formData.planName || 'Annual Membership';
    const durationLabel = formData.durationLabel || '12 Months';
    const priceDisplay = formData.priceDisplay || '₹5,999';
    const status = formData.membershipStatus || 'active';

    const membershipPayload: Record<string, unknown> = {
      uid: targetUid,
      planId,
      planName,
      durationLabel,
      priceDisplay,
      status,
      startDateIso: startDate,
      expiryDateIso: expiryDate,
      expiryAtMs,
      autoPayConsent: false,
      timezone: DEFAULT_GYM_TIMEZONE,
      ...(staffPermissions.manageMemberships || staffRole === 'owner'
        ? { correctedBy: resolvedStaffUid }
        : {}),
      updatedAt: serverTimestamp(),
    };

    if (hasLiveBackendStaff) {
      try {
        const userRef = doc(db, 'users', targetUid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          await updateDoc(userRef, stripUndefined(userPayload));
        } else {
          await setDoc(
            userRef,
            stripUndefined({
              ...userPayload,
              createdAt: serverTimestamp(),
            })
          );
        }

        const memRef = doc(db, 'memberships', targetUid);
        const memSnap = await getDoc(memRef);
        if (memSnap.exists()) {
          await updateDoc(memRef, stripUndefined(membershipPayload));
        } else {
          await setDoc(
            memRef,
            stripUndefined({
              ...membershipPayload,
              createdAt: serverTimestamp(),
            })
          );
        }

        if (formData.paymentCollected && formData.amountInr && formData.amountInr > 0) {
          const orderId = `ORD_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
          const canVerifyDirectly = staffPermissions.verifyPayments || staffRole === 'owner';
          const orderDoc: MembershipOrder = {
            orderId,
            uid: targetUid,
            memberName: cleanName,
            memberContact: cleanPhone,
            planId,
            planName,
            durationLabel,
            priceDisplay,
            amountInr: formData.amountInr,
            paymentMethod: formData.paymentMethod || 'front_desk',
            autoPayConsent: false,
            status: canVerifyDirectly ? 'verified' : 'pending_verification',
            createdAtIso: new Date().toISOString(),
          };
          await setDoc(
            doc(db, 'membershipOrders', orderId),
            stripUndefined({
              ...orderDoc,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          setOrders((prev) => [orderDoc, ...prev]);
        }

        showStatus(`Registered member ${cleanName} (${targetUid.slice(0, 8)}).`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unknown database error';
        showError(`Failed to save member in database: ${msg}`);
        return { success: false, error: msg };
      }
    } else {
      showStatus(`Registered member ${cleanName} (Preview Mode).`);
    }

    const newRow: MemberDirectoryRow = {
      uid: targetUid,
      displayName: cleanName,
      email: formData.email?.trim() || '',
      phone: cleanPhone,
      gender: formData.gender || '',
      address: formData.address?.trim() || '',
      dateOfBirth: formData.dateOfBirth || '',
      emergencyContactName: formData.emergencyContactName?.trim() || '',
      emergencyContactPhone: formData.emergencyContactPhone?.trim() || '',
      photoURL: formData.photoURL || '',
      preferredGoal: formData.preferredGoal || 'General Fitness',
      profileCompleted: true,
      waiverAccepted: false,
      membershipStatus: status,
      planId,
      planName,
      durationLabel,
      priceDisplay,
      startDateIso: startDate,
      expiryDateIso: expiryDate,
      expiryAtMs,
      timezone: DEFAULT_GYM_TIMEZONE,
      joinedAtIso: new Date().toISOString(),
    };

    setMembers((prev) => {
      const filtered = prev.filter((m) => m.uid !== targetUid);
      return [newRow, ...filtered];
    });

    return { success: true, memberUid: targetUid };
  };

  const handleEditMember = async (
    memberUid: string,
    formData: Partial<MemberFormData>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!staffPermissions.editMembers && staffRole !== 'owner') {
      showError('You do not have permission to edit member records.');
      return { success: false, error: 'Unauthorized' };
    }

    const existing = members.find((m) => m.uid === memberUid);
    if (!existing) {
      showError('Member record not found.');
      return { success: false, error: 'Member not found' };
    }

    const cleanName = formData.displayName?.trim() || existing.displayName;
    const cleanPhone = formData.phone !== undefined ? formData.phone.trim() : existing.phone;
    const cleanEmail = formData.email !== undefined ? formData.email.trim() : existing.email;
    const gender = formData.gender !== undefined ? formData.gender : existing.gender;
    const address = formData.address !== undefined ? formData.address.trim() : existing.address;
    const dateOfBirth =
      formData.dateOfBirth !== undefined ? formData.dateOfBirth : existing.dateOfBirth;
    const emergencyContactName =
      formData.emergencyContactName !== undefined
        ? formData.emergencyContactName.trim()
        : existing.emergencyContactName;
    const emergencyContactPhone =
      formData.emergencyContactPhone !== undefined
        ? formData.emergencyContactPhone.trim()
        : existing.emergencyContactPhone;
    const preferredGoal =
      formData.preferredGoal !== undefined ? formData.preferredGoal : existing.preferredGoal;
    const photoURL = formData.photoURL !== undefined ? formData.photoURL : existing.photoURL;

    const userPayload: Record<string, unknown> = {
      displayName: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      gender,
      address,
      dateOfBirth,
      emergencyContactName,
      emergencyContactPhone,
      preferredGoal,
      photoURL,
      updatedAt: serverTimestamp(),
    };

    if (hasLiveBackendStaff) {
      try {
        const userRef = doc(db, 'users', memberUid);
        await updateDoc(userRef, stripUndefined(userPayload));

        const canModifyPlan = staffPermissions.manageMemberships || staffRole === 'owner';
        if (
          canModifyPlan &&
          (formData.planName || formData.membershipStatus || formData.expiryDateIso)
        ) {
          const memRef = doc(db, 'memberships', memberUid);
          const memPatch: Record<string, unknown> = {
            updatedAt: serverTimestamp(),
          };
          if (formData.planId) memPatch.planId = formData.planId;
          if (formData.planName) memPatch.planName = formData.planName;
          if (formData.durationLabel) memPatch.durationLabel = formData.durationLabel;
          if (formData.priceDisplay) memPatch.priceDisplay = formData.priceDisplay;
          if (formData.membershipStatus) memPatch.status = formData.membershipStatus;
          if (formData.startDateIso) memPatch.startDateIso = formData.startDateIso;
          if (formData.expiryDateIso) {
            memPatch.expiryDateIso = formData.expiryDateIso;
            memPatch.expiryAtMs = new Date(formData.expiryDateIso).getTime();
          }
          await updateDoc(memRef, stripUndefined(memPatch));
        }

        showStatus(`Updated member profile for ${cleanName}.`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unknown database error';
        showError(`Failed to update member: ${msg}`);
        return { success: false, error: msg };
      }
    } else {
      showStatus(`Updated member profile for ${cleanName}.`);
    }

    setMembers((prev) =>
      prev.map((m) =>
        m.uid === memberUid
          ? {
              ...m,
              displayName: cleanName,
              phone: cleanPhone,
              email: cleanEmail,
              gender,
              address,
              dateOfBirth,
              emergencyContactName,
              emergencyContactPhone,
              preferredGoal,
              photoURL,
              planName: formData.planName || m.planName,
              planId: formData.planId || m.planId,
              durationLabel: formData.durationLabel || m.durationLabel,
              priceDisplay: formData.priceDisplay || m.priceDisplay,
              membershipStatus: formData.membershipStatus || m.membershipStatus,
              startDateIso: formData.startDateIso || m.startDateIso,
              expiryDateIso: formData.expiryDateIso || m.expiryDateIso,
            }
          : m
      )
    );

    return { success: true };
  };

  const handleRecordPayment = async (orderInput: {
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
  }): Promise<{ success: boolean; orderId?: string; error?: string }> => {
    if (
      !staffPermissions.verifyPayments &&
      !staffPermissions.manageMemberships &&
      staffRole !== 'owner'
    ) {
      showError('You do not have permission to verify payments or process memberships.');
      return { success: false, error: 'Unauthorized' };
    }

    const existingMember = members.find((m) => m.uid === orderInput.uid);
    if (orderInput.status === 'verified' && existingMember?.membershipStatus === 'suspended') {
      const msg = `${orderInput.memberName}'s membership is currently suspended. Reinstate the membership before recording a verified activation.`;
      showError(msg);
      return { success: false, error: msg };
    }

    const matchedPlan = managedPlans.find((p) => p.planId === orderInput.planId);
    const computedWindow = calculateRenewalWindowClient({
      currentStatus: existingMember?.membershipStatus,
      currentStartDateIso: existingMember?.startDateIso,
      currentExpiryDateIso: existingMember?.expiryDateIso,
      currentExpiryAtMs: existingMember?.expiryAtMs,
      planId: orderInput.planId,
      durationLabel: orderInput.durationLabel,
      durationDays: matchedPlan?.durationDays,
      timezone: existingMember?.timezone || DEFAULT_GYM_TIMEZONE,
    });

    const startIso = orderInput.startDateIso || computedWindow.startDateIso;
    const expiryIso = orderInput.expiryDateIso || computedWindow.expiryDateIso;
    const expiryAtMs =
      parseIsoDateToEndOfDayMsClient(expiryIso, existingMember?.timezone || DEFAULT_GYM_TIMEZONE) ||
      new Date(expiryIso).getTime();

    const isVerifiedPayment = orderInput.status === 'verified';
    const orderId = `ORD_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const orderDoc: MembershipOrder = {
      orderId,
      uid: orderInput.uid,
      memberName: orderInput.memberName,
      memberContact: orderInput.memberContact,
      planId: orderInput.planId,
      planName: orderInput.planName,
      durationLabel: orderInput.durationLabel,
      priceDisplay: orderInput.priceDisplay,
      amountInr: orderInput.amountInr,
      paymentMethod: orderInput.paymentMethod,
      autoPayConsent: false,
      status: orderInput.status,
      createdAtIso: new Date().toISOString(),
    };

    const hasUnexpiredExisting =
      existingMember?.membershipStatus === 'active' ||
      existingMember?.membershipStatus === 'expiring_soon';
    const shouldActivateMembership = isVerifiedPayment && orderInput.renewMembership !== false;
    const shouldMarkPendingMembership = !isVerifiedPayment && !hasUnexpiredExisting;

    if (hasLiveBackendStaff) {
      try {
        await setDoc(
          doc(db, 'membershipOrders', orderId),
          stripUndefined({
            ...orderDoc,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );

        if (shouldActivateMembership) {
          const memRef = doc(db, 'memberships', orderInput.uid);
          const memPatch: Record<string, unknown> = {
            uid: orderInput.uid,
            planId: orderInput.planId,
            planName: orderInput.planName,
            durationLabel: orderInput.durationLabel,
            priceDisplay: orderInput.priceDisplay,
            status: 'active',
            startDateIso: startIso,
            expiryDateIso: expiryIso,
            expiryAtMs,
            lastVerifiedOrderId: orderId,
            updatedAt: serverTimestamp(),
          };
          const memSnap = await getDoc(memRef);
          if (memSnap.exists()) {
            await updateDoc(memRef, {
              ...stripUndefined(memPatch),
              expiredAtIso: deleteField(),
              expiredAtMs: deleteField(),
              suspendedAtIso: deleteField(),
              cancelledAtIso: deleteField(),
              suspensionReason: deleteField(),
            });
          } else {
            await setDoc(
              memRef,
              stripUndefined({
                ...memPatch,
                autoPayConsent: false,
                timezone: DEFAULT_GYM_TIMEZONE,
                createdAt: serverTimestamp(),
              })
            );
          }
        } else if (shouldMarkPendingMembership) {
          const memRef = doc(db, 'memberships', orderInput.uid);
          const memSnap = await getDoc(memRef);
          const pendingPatch: Record<string, unknown> = {
            uid: orderInput.uid,
            planId: orderInput.planId,
            planName: orderInput.planName,
            durationLabel: orderInput.durationLabel,
            priceDisplay: orderInput.priceDisplay,
            status: 'pending_verification',
            updatedAt: serverTimestamp(),
          };
          if (memSnap.exists()) {
            await updateDoc(memRef, stripUndefined(pendingPatch));
          } else {
            await setDoc(
              memRef,
              stripUndefined({
                ...pendingPatch,
                autoPayConsent: false,
                timezone: DEFAULT_GYM_TIMEZONE,
                createdAt: serverTimestamp(),
              })
            );
          }
        }
        showStatus(
          isVerifiedPayment
            ? `Verified payment (${formatInr(orderInput.amountInr)}) & updated membership for ${orderInput.memberName}.`
            : `Created pending payment order (${formatInr(orderInput.amountInr)}) for ${orderInput.memberName}. Membership stays awaiting payment until verified.`
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Database error';
        showError(`Failed to save payment: ${msg}`);
        return { success: false, error: msg };
      }
    } else {
      showStatus(
        isVerifiedPayment
          ? `Recorded verified payment of ${formatInr(orderInput.amountInr)} for ${orderInput.memberName} (Preview).`
          : `Created pending payment order of ${formatInr(orderInput.amountInr)} for ${orderInput.memberName} (Preview).`
      );
    }

    setOrders((prev) => [orderDoc, ...prev]);

    if (shouldActivateMembership) {
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === orderInput.uid
            ? {
                ...m,
                planId: orderInput.planId,
                planName: orderInput.planName,
                durationLabel: orderInput.durationLabel,
                priceDisplay: orderInput.priceDisplay,
                membershipStatus: 'active',
                startDateIso: startIso,
                expiryDateIso: expiryIso,
                expiryAtMs,
                expiredAtIso: undefined,
              }
            : m
        )
      );

      void syncMembershipsWithServer([
        {
          uid: orderInput.uid,
          memberName: orderInput.memberName,
          planId: orderInput.planId,
          planName: orderInput.planName,
          durationLabel: orderInput.durationLabel,
          priceDisplay: orderInput.priceDisplay,
          status: 'active',
          startDateIso: startIso,
          expiryDateIso: expiryIso,
          expiryAtMs,
          timezone: existingMember?.timezone || DEFAULT_GYM_TIMEZONE,
          lastVerifiedOrderId: orderId,
        },
      ]).then((res) => {
        if (res) setLifecycleState(res);
      });
    } else if (shouldMarkPendingMembership) {
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === orderInput.uid
            ? {
                ...m,
                planId: orderInput.planId,
                planName: orderInput.planName,
                durationLabel: orderInput.durationLabel,
                priceDisplay: orderInput.priceDisplay,
                membershipStatus: 'pending_verification',
              }
            : m
        )
      );
    }

    return { success: true, orderId };
  };

  const handleRecordOfflinePayment = async (input: {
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
  }): Promise<{ success: boolean; orderId?: string; paymentId?: string; error?: string }> => {
    if (!staffPermissions.verifyPayments && staffRole !== 'owner') {
      const msg = 'Your role does not have permission to record offline payments.';
      showError(msg);
      return { success: false, error: msg };
    }

    const existingMember = members.find((m) => m.uid === input.uid);
    if (input.activateMembership !== false && existingMember?.membershipStatus === 'suspended') {
      const msg = `${input.memberName}'s membership is suspended. Reinstate it before activating via offline payment.`;
      showError(msg);
      return { success: false, error: msg };
    }

    const staffUid = user?.uid || `demo_${staffRole}_1`;
    const staffName = profile?.displayName || getStaffRoleLabel(staffRole);
    const trimmedRef = (input.referenceNumber || '').trim();

    if (trimmedRef) {
      const normIncoming = trimmedRef.toLowerCase().replace(/[^a-z0-9]/g, '');
      const localDup = orders.find(
        (o) =>
          o.status !== 'cancelled' &&
          o.status !== 'failed' &&
          (o.referenceNumber || o.paymentId || '')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '') === normIncoming
      );
      if (localDup) {
        const msg = `Duplicate transaction blocked: reference "${trimmedRef}" is already recorded on order ${localDup.orderId}.`;
        showError(msg);
        return { success: false, error: msg };
      }
    }

    const backendRes = await recordOfflinePaymentOnBackendApi({
      uid: input.uid,
      memberName: input.memberName,
      memberContact: input.memberContact,
      planId: input.planId,
      planName: input.planName,
      durationLabel: input.durationLabel,
      priceDisplay: input.priceDisplay,
      amountInr: input.amountInr,
      paymentMethod: input.paymentMethod,
      paymentDateIso: input.paymentDateIso,
      referenceNumber: trimmedRef || undefined,
      notes: input.notes,
      activateMembership: input.activateMembership,
      idempotencyKey: generateIdempotencyKey('offline_pay'),
      actorUid: staffUid,
      actorRole: staffRole,
      actorName: staffName,
      branchId: existingMember?.branchId || activeWriteBranchId,
    });

    if (!backendRes.success) {
      showError(backendRes.error || 'Failed to validate offline payment.');
      return { success: false, error: backendRes.error };
    }

    const nowIso = new Date().toISOString();
    const orderId =
      backendRes.order?.orderId ||
      `ord_off_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const paymentId =
      backendRes.payment?.paymentId ||
      `pay_off_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const receiptNumber =
      backendRes.payment?.receiptNumber ||
      `REC-${paymentId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`;
    const auditId =
      backendRes.audit?.auditId ||
      `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const matchedPlan = managedPlans.find((p) => p.planId === input.planId);
    const computedWindow = calculateRenewalWindowClient({
      currentStatus: existingMember?.membershipStatus,
      currentStartDateIso: existingMember?.startDateIso,
      currentExpiryDateIso: existingMember?.expiryDateIso,
      currentExpiryAtMs: existingMember?.expiryAtMs,
      planId: input.planId,
      durationLabel: input.durationLabel,
      durationDays: matchedPlan?.durationDays,
      timezone: existingMember?.timezone || DEFAULT_GYM_TIMEZONE,
    });
    const startIso = backendRes.startDateIso || computedWindow.startDateIso;
    const expiryIso = backendRes.expiryDateIso || computedWindow.expiryDateIso;
    const expiryAtMs =
      parseIsoDateToEndOfDayMsClient(expiryIso, existingMember?.timezone || DEFAULT_GYM_TIMEZONE) ||
      new Date(expiryIso).getTime();

    const shouldActivate =
      input.activateMembership !== false && input.planId !== 'custom_charge';

    const orderDoc: MembershipOrder = {
      orderId,
      uid: input.uid,
      memberName: input.memberName.slice(0, 80),
      memberContact: input.memberContact,
      planId: input.planId,
      planName: input.planName,
      durationLabel: input.durationLabel,
      priceDisplay: input.priceDisplay,
      amountInr: input.amountInr,
      paymentMethod: input.paymentMethod,
      autoPayConsent: false,
      status: 'verified',
      paymentId,
      paymentDateIso: input.paymentDateIso,
      referenceNumber: trimmedRef || receiptNumber,
      receiptNumber,
      recordedByUid: staffUid,
      recordedByName: staffName.slice(0, 80),
      recordedByRole: staffRole,
      source: 'staff_offline',
      notes: input.notes?.trim().slice(0, 240) || undefined,
      createdAtIso: nowIso,
    };

    const payDoc: PaymentTransactionRecord = {
      paymentId,
      orderId,
      uid: input.uid,
      memberName: input.memberName.slice(0, 80),
      planId: input.planId,
      planName: input.planName,
      amountInr: input.amountInr,
      status: 'captured',
      method: input.paymentMethod,
      paymentDateIso: input.paymentDateIso,
      referenceNumber: trimmedRef || receiptNumber,
      receiptNumber,
      recordedByUid: staffUid,
      recordedByName: staffName.slice(0, 80),
      recordedByRole: staffRole,
      source: 'staff_offline',
      notes: input.notes?.trim().slice(0, 240) || undefined,
      verificationMethod: 'staff_offline_counter',
      createdAtIso: nowIso,
    };

    const auditDoc: PaymentAuditRecord = {
      auditId,
      action: 'offline_payment_recorded',
      orderId,
      paymentId,
      uid: input.uid,
      memberName: input.memberName.slice(0, 80),
      amountInr: input.amountInr,
      paymentMethod: input.paymentMethod,
      referenceNumber: trimmedRef || receiptNumber,
      paymentDateIso: input.paymentDateIso,
      performedByUid: staffUid,
      performedByName: staffName.slice(0, 80),
      performedByRole: staffRole,
      reason: 'Authorized offline payment recorded',
      notes: input.notes?.trim().slice(0, 240) || undefined,
      createdAtIso: nowIso,
    };

    if (hasLiveBackendStaff && user && !backendRes.persistedInFirestore) {
      try {
        await runTransaction(db, async (tx) => {
          if (trimmedRef) {
            const refKey = trimmedRef
              .toLowerCase()
              .replace(/[^a-z0-9]/g, '_')
              .slice(0, 120);
            if (refKey) {
              const lockRef = doc(db, 'paymentReferenceLocks', refKey);
              const lockSnap = await tx.get(lockRef);
              if (lockSnap.exists()) {
                throw new Error(
                  `Duplicate reference number "${trimmedRef}" already exists in the ledger.`
                );
              }
              tx.set(lockRef, {
                refKey,
                referenceNumber: trimmedRef.slice(0, 120),
                orderId,
                paymentId,
                uid: input.uid,
                recordedByUid: user.uid,
                createdAt: serverTimestamp(),
              });
            }
          }

          let existingMemData: Record<string, unknown> | null = null;
          const memRef = doc(db, 'memberships', input.uid);
          if (shouldActivate) {
            const memSnap = await tx.get(memRef);
            existingMemData = memSnap.exists() ? memSnap.data() : null;
          }

          tx.set(
            doc(db, 'membershipOrders', orderId),
            stripUndefined({
              ...orderDoc,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );

          tx.set(
            doc(db, 'payments', paymentId),
            stripUndefined({
              ...payDoc,
              createdAt: serverTimestamp(),
            })
          );

          tx.set(
            doc(db, 'paymentAuditLogs', auditId),
            stripUndefined({
              ...auditDoc,
              createdAt: serverTimestamp(),
            })
          );

          if (shouldActivate) {
            const memPatch: Record<string, unknown> = {
              uid: input.uid,
              planId: input.planId,
              planName: input.planName,
              durationLabel: input.durationLabel,
              priceDisplay: input.priceDisplay,
              status: 'active',
              startDateIso: startIso,
              expiryDateIso: expiryIso,
              expiryAtMs,
              lastVerifiedOrderId: orderId,
              updatedAt: serverTimestamp(),
            };
            if (existingMemData) {
              tx.update(memRef, {
                ...stripUndefined(memPatch),
                expiredAtIso: deleteField(),
                expiredAtMs: deleteField(),
                suspendedAtIso: deleteField(),
                cancelledAtIso: deleteField(),
                suspensionReason: deleteField(),
              });
            } else {
              tx.set(
                memRef,
                stripUndefined({
                  ...memPatch,
                  autoPayConsent: false,
                  timezone: DEFAULT_GYM_TIMEZONE,
                  createdAt: serverTimestamp(),
                })
              );
            }
          }
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Transaction failed';
        showError(msg);
        return { success: false, error: msg };
      }
    }

    setOrders((prev) => [orderDoc, ...prev.filter((o) => o.orderId !== orderId)]);
    setPaymentTransactions((prev) => [payDoc, ...prev.filter((p) => p.paymentId !== paymentId)]);
    setPaymentAuditLogs((prev) => [auditDoc, ...prev.filter((a) => a.auditId !== auditId)]);

    if (shouldActivate) {
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === input.uid
            ? {
                ...m,
                planId: input.planId,
                planName: input.planName,
                durationLabel: input.durationLabel,
                priceDisplay: input.priceDisplay,
                membershipStatus: 'active',
                startDateIso: startIso,
                expiryDateIso: expiryIso,
                expiryAtMs,
                expiredAtIso: undefined,
              }
            : m
        )
      );
      if (!backendRes.persistedInFirestore) {
        void syncMembershipsWithServer([
          {
            uid: input.uid,
            memberName: input.memberName,
            planId: input.planId,
            planName: input.planName,
            durationLabel: input.durationLabel,
            priceDisplay: input.priceDisplay,
            status: 'active',
            startDateIso: startIso,
            expiryDateIso: expiryIso,
            expiryAtMs,
            timezone: existingMember?.timezone || DEFAULT_GYM_TIMEZONE,
            lastVerifiedOrderId: orderId,
          },
        ]).then((res) => {
          if (res) setLifecycleState(res);
        });
      }
    }

    showStatus(
      `Recorded offline ${input.paymentMethod.replace('_', ' ').toUpperCase()} payment of ${formatInr(
        input.amountInr
      )} for ${input.memberName}.`
    );
    return { success: true, orderId, paymentId };
  };

  const handleRecordRefundOrAdjustment = async (input: {
    order: MembershipOrder;
    parentPaymentId?: string;
    adjustmentType: PaymentAdjustmentType;
    amountInr: number;
    reason: string;
    notes?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const canRefund =
      staffRole === 'owner' || (staffRole === 'manager' && staffPermissions.verifyPayments);
    if (!canRefund) {
      const msg = 'Only the Owner or authorized Manager can process refunds or payment adjustments.';
      showError(msg);
      return { success: false, error: msg };
    }

    const staffUid = user?.uid || `demo_${staffRole}_1`;
    const staffName = profile?.displayName || getStaffRoleLabel(staffRole);
    const backendRes = await recordRefundOrAdjustmentOnBackendApi({
      orderId: input.order.orderId,
      parentPaymentId: input.parentPaymentId || input.order.paymentId || input.order.orderId,
      uid: input.order.uid,
      memberName: input.order.memberName,
      planId: input.order.planId,
      planName: input.order.planName,
      originalAmountInr: input.order.amountInr,
      paymentMethod: input.order.paymentMethod,
      adjustmentType: input.adjustmentType,
      amountInr: input.amountInr,
      reason: input.reason,
      notes: input.notes,
      idempotencyKey: generateIdempotencyKey('pay_adj'),
      actorUid: staffUid,
      actorRole: staffRole,
      actorName: staffName,
      branchId: input.order.branchId || activeWriteBranchId,
    });

    if (!backendRes.success) {
      showError(backendRes.error || 'Refund or adjustment rejected.');
      return { success: false, error: backendRes.error };
    }

    const nowIso = new Date().toISOString();
    const isRefund =
      input.adjustmentType === 'refund' || input.adjustmentType === 'partial_refund';
    const isFullRefund = Boolean(backendRes.isFullRefund);
    const totalRefundedInr =
      typeof backendRes.totalRefundedInr === 'number'
        ? backendRes.totalRefundedInr
        : (input.order.refundedAmountInr || 0) + (isRefund ? input.amountInr : 0);

    const adjPayment: PaymentTransactionRecord = backendRes.adjustmentPayment || {
      paymentId: `adj_${Date.now().toString(36)}`,
      orderId: input.order.orderId,
      uid: input.order.uid,
      memberName: input.order.memberName,
      planId: input.order.planId,
      planName: input.order.planName,
      amountInr:
        input.adjustmentType === 'correction_credit'
          ? Math.abs(input.amountInr)
          : -Math.abs(input.amountInr),
      status: isFullRefund ? 'refunded' : isRefund ? 'partially_refunded' : 'adjustment',
      method: input.order.paymentMethod,
      paymentDateIso: nowIso.slice(0, 10),
      recordedByUid: staffUid,
      recordedByName: staffName.slice(0, 80),
      recordedByRole: staffRole,
      source: 'refund_adjustment',
      parentPaymentId: input.parentPaymentId || input.order.paymentId || input.order.orderId,
      adjustmentType: input.adjustmentType,
      reason: input.reason.trim().slice(0, 240),
      notes: input.notes?.trim().slice(0, 240) || undefined,
      verificationMethod: 'staff_offline_counter',
      createdAtIso: nowIso,
    };

    const auditDoc: PaymentAuditRecord = backendRes.audit || {
      auditId: `aud_${Date.now().toString(36)}`,
      action: isRefund ? 'refund_recorded' : 'adjustment_recorded',
      orderId: input.order.orderId,
      paymentId: adjPayment.paymentId,
      uid: input.order.uid,
      memberName: input.order.memberName,
      amountInr: adjPayment.amountInr,
      paymentMethod: input.order.paymentMethod,
      referenceNumber: adjPayment.paymentId,
      paymentDateIso: nowIso.slice(0, 10),
      performedByUid: staffUid,
      performedByName: staffName.slice(0, 80),
      performedByRole: staffRole,
      reason: input.reason.trim().slice(0, 240),
      notes: input.notes?.trim().slice(0, 240) || undefined,
      createdAtIso: nowIso,
    };

    if (hasLiveBackendStaff && user && !backendRes.persistedInFirestore) {
      try {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'payments', adjPayment.paymentId),
          stripUndefined({
            ...adjPayment,
            createdAt: serverTimestamp(),
          })
        );
        batch.set(
          doc(db, 'paymentAuditLogs', auditDoc.auditId),
          stripUndefined({
            ...auditDoc,
            createdAt: serverTimestamp(),
          })
        );
        if (isRefund && isFullRefund && input.order.status === 'verified') {
          batch.update(doc(db, 'membershipOrders', input.order.orderId), {
            status: 'refunded',
            refundedAmountInr: totalRefundedInr,
            refundedAtIso: nowIso,
            refundReason: input.reason.trim().slice(0, 240),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Database write error';
        showError(`Failed to save adjustment: ${msg}`);
        return { success: false, error: msg };
      }
    }

    if (isRefund) {
      setOrders((prev) =>
        prev.map((o) =>
          o.orderId === input.order.orderId
            ? {
                ...o,
                status: isFullRefund ? 'refunded' : o.status,
                refundedAmountInr: totalRefundedInr,
                refundedAtIso: nowIso,
                refundReason: input.reason.trim().slice(0, 240),
              }
            : o
        )
      );
    }
    setPaymentTransactions((prev) => [adjPayment, ...prev]);
    setPaymentAuditLogs((prev) => [auditDoc, ...prev]);
    showStatus(
      `${isRefund ? 'Refund' : 'Adjustment'} of ${formatInr(Math.abs(input.amountInr))} recorded for ${input.order.memberName}.`
    );
    return { success: true };
  };

  const handleSyncPaymentsLedger = async () => {
    const staffUid = user?.uid || `demo_${staffRole}_1`;
    const res = await fetchServerPaymentsLedgerApi({
      actorUid: staffUid,
      actorRole: staffRole,
    });
    if (!res.success) {
      showError(res.error || 'Unable to sync server payment ledger.');
      return;
    }

    const srvOrders = Array.isArray(res.orders) ? res.orders : [];
    const srvPayments = Array.isArray(res.payments) ? res.payments : [];
    const srvAudits = Array.isArray(res.auditLogs) ? res.auditLogs : [];

    if (srvOrders.length > 0) {
      setOrders((prev) => {
        const map = new Map(prev.map((o) => [o.orderId, o]));
        for (const raw of srvOrders) {
          if (!raw?.orderId) continue;
          const mapped: MembershipOrder = {
            orderId: String(raw.orderId),
            uid: String(raw.uid || ''),
            memberName: String(raw.memberName || 'Member'),
            memberContact: raw.memberContact ? String(raw.memberContact) : '',
            planId: String(raw.planId || ''),
            planName: String(raw.planName || ''),
            durationLabel: String(raw.durationLabel || ''),
            priceDisplay: String(raw.priceDisplay || `₹${Number(raw.amountInr || 0)}`),
            amountInr: Number(raw.amountInr || 0),
            paymentMethod: (raw.paymentMethod as PaymentMethodType) || 'upi',
            autoPayConsent: false,
            status: normalizeOrderStatus(raw.status),
            paymentId: raw.paymentId,
            transactionRef: raw.transactionRef,
            upiId: raw.upiId,
            beneficiaryName: raw.beneficiaryName,
            upiSubmittedAtIso: raw.upiSubmittedAtIso,
            expiresAtIso: raw.expiresAtIso,
            paymentDateIso: raw.paymentDateIso,
            referenceNumber: raw.referenceNumber,
            receiptNumber: raw.receiptNumber,
            recordedByUid: raw.recordedByUid,
            recordedByName: raw.recordedByName,
            recordedByRole: raw.recordedByRole,
            verifiedByUid: raw.verifiedByUid,
            verifiedByName: raw.verifiedByName,
            verifiedByRole: raw.verifiedByRole,
            verifiedAtIso: raw.verifiedAtIso,
            rejectedByUid: raw.rejectedByUid,
            rejectedByName: raw.rejectedByName,
            rejectedAtIso: raw.rejectedAtIso,
            rejectedReason: raw.rejectedReason,
            source:
              raw.source === 'webhook'
                ? 'historical_gateway'
                : raw.source,
            failureReason: raw.failureReason,
            refundedAmountInr: raw.refundedAmountInr,
            refundedAtIso: raw.refundedAtIso,
            refundReason: raw.refundReason,
            notes: raw.notes,
            createdAtIso: String(raw.createdAt || raw.createdAtIso || new Date().toISOString()),
          };
          map.set(mapped.orderId, mapped);
        }
        return Array.from(map.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      });
    }

    if (srvPayments.length > 0) {
      setPaymentTransactions((prev) => {
        const map = new Map(prev.map((p) => [p.paymentId, p]));
        for (const raw of srvPayments) {
          if (!raw?.paymentId) continue;
          const mapped: PaymentTransactionRecord = {
            paymentId: String(raw.paymentId),
            orderId: String(raw.orderId || ''),
            uid: String(raw.uid || ''),
            memberName: String(raw.memberName || 'Member'),
            planId: String(raw.planId || ''),
            planName: String(raw.planName || 'Membership'),
            amountInr: Number(raw.amountInr || 0),
            currency: 'INR',
            status: raw.status || 'captured',
            method: (raw.method as PaymentMethodType) || 'upi',
            paymentDateIso: String(raw.paymentDateIso || String(raw.createdAt || '').slice(0, 10)),
            referenceNumber: raw.referenceNumber,
            transactionRef: raw.transactionRef,
            upiId: raw.upiId,
            receiptNumber: raw.receiptNumber,
            recordedByUid: raw.recordedByUid,
            recordedByName: raw.recordedByName,
            recordedByRole: raw.recordedByRole,
            source:
              raw.source === 'webhook'
                ? 'historical_gateway'
                : raw.source,
            parentPaymentId: raw.parentPaymentId,
            adjustmentType: raw.adjustmentType,
            reason: raw.reason || raw.errorDescription,
            notes: raw.notes,
            verificationMethod: raw.verificationMethod,
            createdAtIso: String(raw.createdAt || raw.createdAtIso || new Date().toISOString()),
          };
          map.set(mapped.paymentId, mapped);
        }
        return Array.from(map.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      });
    }

    if (srvAudits.length > 0) {
      setPaymentAuditLogs((prev) => {
        const map = new Map(prev.map((a) => [a.auditId, a]));
        for (const a of srvAudits) {
          if (a?.auditId) map.set(a.auditId, a);
        }
        return Array.from(map.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      });
    }

    showStatus(
      `Synced gateway ledger (${srvOrders.length} server orders, ${srvPayments.length} transactions).`
    );
  };

  const renderMembershipsModule = (viewMode: 'full' | 'renewals_expiries' | 'catalog_rules') => (
    <StaffMembershipsSection
      {...sharedProps}
      viewMode={viewMode}
      onSavePlan={handleSavePlan}
      onDeletePlan={staffRole === 'owner' ? handleDeletePlan : undefined}
      lifecycleState={lifecycleState}
      onRunExpirySweep={handleRunExpirySweep}
      onSaveLifecycleConfig={handleSaveLifecycleConfig}
      onAdjustMembership={handleAdjustMembership}
      onRecordPayment={handleRecordPayment}
      onVerifyOrder={handleOrderDecision}
      paymentTransactions={paymentTransactions}
      renewalFollowUps={renewalFollowUps}
      onSaveRenewalFollowUp={handleSaveRenewalFollowUp}
      onOpenMemberProfile={(memberUid) => {
        setFocusedMemberUid(memberUid);
        setMembersSubTab('directory');
        setActiveSection('members');
        navigate('/staff/members');
      }}
    />
  );

  const renderTrainersModule = (initialSubTab?: 'directory' | 'workouts' | 'exercises') => (
    <StaffTrainersSection
      {...sharedProps}
      initialSubTab={initialSubTab}
      scheduleSessions={scheduleSessions}
      onUpdateStaffProfile={(uid, updates) => {
        const row = staffRoles.find((r) => r.uid === uid);
        if (!row) return Promise.resolve();
        return handleUpdateStaffRoleAccount(row, updates);
      }}
      onAssignTrainer={handleAssignTrainer}
      onAddStaffTrainer={async (newStaff) => {
        if (!staffPermissions.manageStaff && staffRole !== 'owner') {
          showError('Permission denied to add staff trainers.');
          return;
        }
        if (!hasLiveBackendStaff) {
          setStaffRoles((prev) => [newStaff, ...prev]);
          showStatus(`Trainer ${newStaff.displayName} added in preview.`);
          return;
        }
        try {
          await setDoc(doc(db, 'staffRoles', newStaff.uid), stripUndefined({
            ...newStaff,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }));
          showStatus(`Trainer ${newStaff.displayName} added successfully.`);
        } catch {
          showError('Unable to add trainer record.');
        }
      }}
      onSaveWorkoutPlan={handleSaveWorkoutPlan}
      onDeleteWorkoutPlan={handleDeleteWorkoutPlan}
      onSaveGymContent={handleSaveGymContent}
      onDeleteGymContent={handleDeleteGymContent}
    />
  );

  const renderReportsModule = (
    initialTab?: 'overview' | 'memberships' | 'attendance' | 'financial' | 'enquiries'
  ) => (
    <StaffReportsSection
      {...sharedProps}
      initialTab={initialTab}
      expenses={expenses}
      onSaveExpense={handleSaveExpense}
      onDeleteExpense={handleDeleteExpense}
    />
  );

  const renderSettingsModule = (
    allowedTabs?: SettingsTabKey[],
    initialTab?: SettingsTabKey
  ) => (
    <StaffSettingsAndTeamSection
      {...sharedProps}
      allowedTabs={allowedTabs}
      initialTab={initialTab}
      renderMembershipPlansTab={() => renderMembershipsModule('catalog_rules')}
      members={members}
      orders={staffPermissions.viewPayments ? orders : []}
      attendanceRecords={attendanceRecords}
      scheduleSessions={scheduleSessions}
      managerPermissionsConfig={managerPermissionsConfig}
      systemConfigData={systemConfig}
      branchesList={effectiveBranches}
      legalDocData={legalDocData}
      onSaveManagerPermissions={async (next: StaffPermissionSet) => {
        if (staffRole !== 'owner') {
          showError('Only the Owner can modify Manager permissions.');
          return;
        }
        await saveManagerPermissions(next);
        showStatus('Manager role permissions saved.');
      }}
      onSaveCrowdSettings={handleSaveCrowdSettings}
      onCreateInvitation={handleCreateInvitation}
      onRevokeInvitation={handleRevokeInvitation}
      onUpdateStaffRoleAccount={(row, updates) => handleUpdateStaffRoleAccount(row, updates)}
      onSaveLegalSettings={handleSaveLegalSettings}
      onSaveSystemConfig={handleSaveSystemConfig}
      onSaveLifecycleConfig={handleSaveLifecycleConfig}
      onSaveBranch={handleSaveBranch}
      onToggleBranchStatus={handleToggleBranchStatus}
      onAssignBranchManager={handleAssignBranchManager}
      onRecordSettingsAudit={handleRecordSettingsAudit}
    />
  );

  const renderSubTabBar = <T extends string>(
    tabs: { id: T; label: string; show: boolean }[],
    current: T,
    onSelect: (id: T) => void
  ) => {
    const visibleTabs = tabs.filter((t) => t.show);
    if (visibleTabs.length <= 1) return null;
    return (
      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-[#242424] bg-[#101010] p-2">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelect(t.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
              current === t.id
                ? 'bg-[#E11D2E] text-white'
                : 'text-[#A3A3A3] hover:bg-[#191919] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    );
  };

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        if (staffRole === 'owner') {
          return (
            <OwnerDashboardView
              {...sharedProps}
              onOpenUpiSettings={openOwnerUpiSettings}
            />
          );
        }
        if (staffRole === 'manager') {
          return <ManagerDashboardView {...sharedProps} />;
        }
        if (staffRole === 'receptionist') {
          return (
            <ReceptionistDashboardView
              {...sharedProps}
              staffDutyRecords={staffDutyRecords}
              onDeskCheckIn={handleDeskCheckIn}
              onRecordMemberDeparture={handleRecordMemberDeparture}
              onVerifyOrder={handleOrderDecision}
              onOpenReceptionQrDestination={() => navigate('/member/attendance?source=reception_qr')}
            />
          );
        }
        return <TrainerDashboardView {...sharedProps} />;

      case 'members': {
        if (staffRole === 'trainer') {
          return (
            <StaffMembersSection
              {...sharedProps}
              onAssignTrainer={handleAssignTrainer}
              onDeskCheckIn={handleDeskCheckIn}
              onAdjustMembership={handleAdjustMembership}
              lifecycleHistory={lifecycleState?.history || []}
              onAddMember={handleAddMember}
              onEditMember={handleEditMember}
              onRecordPayment={handleRecordPayment}
              initialSelectedMemberUid={focusedMemberUid}
              onClearInitialSelectedMember={() => setFocusedMemberUid(null)}
            />
          );
        }

        const canSeePlans = staffPermissions.viewMemberships;
        const canSeeVerification =
          staffPermissions.editMembers ||
          staffPermissions.verifyPayments ||
          staffPermissions.manageMemberships;
        const activeMembersTab =
          membersSubTab === 'plans' && !canSeePlans
            ? 'directory'
            : membersSubTab === 'verification' && !canSeeVerification
            ? 'directory'
            : membersSubTab;

        return (
          <div>
            {renderSubTabBar(
              [
                { id: 'directory' as const, label: 'Member Directory', show: staffPermissions.viewMembers },
                { id: 'plans' as const, label: 'Plans & Expiries', show: canSeePlans },
                { id: 'verification' as const, label: 'Verification & Claims', show: canSeeVerification },
              ],
              activeMembersTab,
              setMembersSubTab
            )}
            {activeMembersTab === 'plans' && canSeePlans ? (
              renderMembershipsModule('renewals_expiries')
            ) : activeMembersTab === 'verification' && canSeeVerification ? (
              <StaffMemberVerificationSection
                {...sharedProps}
                onApproveClaim={handleApproveClaim}
                onRejectClaim={handleRejectClaim}
                onAddPhysicalMember={handleAddPhysicalMember}
                onImportPhysicalMembers={handleImportPhysicalMembers}
              />
            ) : (
              <StaffMembersSection
                {...sharedProps}
                onAssignTrainer={handleAssignTrainer}
                onDeskCheckIn={handleDeskCheckIn}
                onAdjustMembership={handleAdjustMembership}
                lifecycleHistory={lifecycleState?.history || []}
                onRecordWalkInEnquiry={
                  staffPermissions.manageEnquiries ? handleCreateEnquiry : undefined
                }
                onAddMember={handleAddMember}
                onEditMember={handleEditMember}
                onRecordPayment={handleRecordPayment}
                initialSelectedMemberUid={focusedMemberUid}
                onClearInitialSelectedMember={() => setFocusedMemberUid(null)}
                pendingEnquiryConversion={pendingEnquiryConversion}
                onClearPendingEnquiryConversion={() => setPendingEnquiryConversion(null)}
                onEnquiryConverted={handleCompleteEnquiryConversion}
              />
            )}
          </div>
        );
      }

      case 'attendance': {
        const canSeeClasses = staffPermissions.viewClasses;
        const activeAttTab =
          attendanceSubTab === 'classes' && !canSeeClasses ? 'checkin' : attendanceSubTab;

        return (
          <div>
            {renderSubTabBar(
              [
                { id: 'checkin' as const, label: 'Check-In, QR & Occupancy', show: staffPermissions.viewAttendance },
                { id: 'classes' as const, label: 'Group Classes', show: canSeeClasses },
              ],
              activeAttTab,
              setAttendanceSubTab
            )}
            {activeAttTab === 'classes' && canSeeClasses ? (
              <StaffClassesSection
                {...sharedProps}
                onCancelBooking={handleCancelClassBooking}
                onAddScheduleClass={handleAddScheduleClass}
                onRemoveScheduleClass={handleRemoveScheduleClass}
                onResetScheduleClasses={handleResetScheduleClasses}
                onUpdateScheduleClass={handleUpdateScheduleClass}
                onCancelEntireClassInDb={handleCancelEntireClassInDb}
              />
            ) : (
              <StaffAttendanceSection
                {...sharedProps}
                staffDutyRecords={staffDutyRecords}
                attendanceAuditLogs={attendanceAuditLogs}
                scheduleRequests={staffScheduleRequests}
                onManualStaffClockToggle={handleManualStaffClockToggle}
                onStaffSelfCheckIn={handleStaffSelfCheckIn}
                onStaffSelfCheckOut={handleStaffSelfCheckOut}
                onCorrectStaffAttendanceRecord={handleCorrectStaffAttendanceRecord}
                onLogSessionAttendance={handleLogAttendance}
                onRecordMemberDeparture={handleRecordMemberDeparture}
                onCorrectAttendanceRecord={handleCorrectAttendance}
                onSubmitScheduleRequest={handleSubmitScheduleRequest}
                onOpenReceptionQrDestination={() => navigate('/member/attendance?source=reception_qr')}
                onOpenMemberProfile={(memberUid) => {
                  setFocusedMemberUid(memberUid);
                  setMembersSubTab('directory');
                  setActiveSection('members');
                  navigate('/staff/members');
                }}
              />
            )}
          </div>
        );
      }

      case 'payments': {
        const canSeeExpenses = staffRole === 'owner' || staffPermissions.viewFinancialReports;
        const activePayTab =
          paymentsSubTab === 'expenses' && !canSeeExpenses ? 'ledger' : paymentsSubTab;

        return (
          <div>
            {renderSubTabBar(
              [
                { id: 'ledger' as const, label: 'Payments, Dues & Receipts', show: true },
                { id: 'expenses' as const, label: 'Expenses Ledger', show: canSeeExpenses },
              ],
              activePayTab,
              setPaymentsSubTab
            )}
            {activePayTab === 'expenses' && canSeeExpenses ? (
              renderReportsModule('financial')
            ) : (
              <StaffPaymentsSection
                {...sharedProps}
                paymentTransactions={paymentTransactions}
                paymentAuditLogs={paymentAuditLogs}
                onVerifyOrder={handleOrderDecision}
                onRecordOfflinePayment={handleRecordOfflinePayment}
                onRecordRefundOrAdjustment={handleRecordRefundOrAdjustment}
                onSyncGatewayLedger={handleSyncPaymentsLedger}
                onOpenUpiSettings={staffRole === 'owner' ? openOwnerUpiSettings : undefined}
                onOpenMemberProfile={(memberUid) => {
                  setFocusedMemberUid(memberUid);
                  setMembersSubTab('directory');
                  setActiveSection('members');
                  navigate('/staff/members');
                }}
              />
            )}
          </div>
        );
      }

      case 'classes':
        return (
          <StaffClassesSection
            {...sharedProps}
            onCancelBooking={handleCancelClassBooking}
            onAddScheduleClass={handleAddScheduleClass}
            onRemoveScheduleClass={handleRemoveScheduleClass}
            onResetScheduleClasses={handleResetScheduleClasses}
            onUpdateScheduleClass={handleUpdateScheduleClass}
            onCancelEntireClassInDb={handleCancelEntireClassInDb}
          />
        );

      case 'trainers':
        return renderTrainersModule(trainersSubTab);

      case 'enquiries':
        return (
          <StaffEnquiriesSection
            {...sharedProps}
            onCreateEnquiry={handleCreateEnquiry}
            onUpdateEnquiry={handleUpdateEnquiry}
            onStartConvertEnquiry={(enq) => {
              if (enq.status === 'converted') {
                if (enq.convertedMemberUid) {
                  setFocusedMemberUid(enq.convertedMemberUid);
                  setMembersSubTab('directory');
                  setActiveSection('members');
                  navigate('/staff/members');
                }
                return;
              }
              setPendingEnquiryConversion(enq);
              setMembersSubTab('directory');
              setActiveSection('members');
              navigate('/staff/members');
            }}
            onLinkExistingMemberToEnquiry={async (enq, existingMember) => {
              await handleCompleteEnquiryConversion(
                enq.enquiryId,
                existingMember.uid,
                existingMember.displayName
              );
            }}
            onOpenMemberProfile={(memberUid) => {
              setFocusedMemberUid(memberUid);
              setMembersSubTab('directory');
              setActiveSection('members');
              navigate('/staff/members');
            }}
          />
        );

      case 'inventory':
        return (
          <StaffInventorySection
            {...sharedProps}
            inventoryItems={scopedInventoryItems}
            inventoryMovements={inventoryMovements}
            onSaveInventoryItem={handleSaveInventoryItem}
            onDeleteInventoryItem={handleDeleteInventoryItem}
            onRecordStockMovement={handleRecordStockMovement}
          />
        );

      case 'staff': {
        const showTeam = staffPermissions.viewStaff || staffPermissions.manageStaff;
        const showCoaches = staffPermissions.viewTrainers;
        const showMgrReports = staffRole === 'manager' && staffPermissions.viewReports;
        const showMgrComm = staffRole === 'manager' && staffPermissions.viewCommunication;
        const showMgrSettings =
          staffRole === 'manager' &&
          (staffPermissions.manageSettings ||
            staffPermissions.manageCrowdSettings ||
            staffPermissions.manageStaff);

        const staffTabs = [
          {
            id: 'team' as const,
            label: canAccessStaffSalary(staffRole, staffPermissions)
              ? 'Staff Directory & Payroll'
              : 'Staff Directory & Schedules',
            show: showTeam,
          },
          { id: 'coaches' as const, label: 'Coaches & Trainers', show: showCoaches },
          { id: 'reports' as const, label: 'Operational Reports', show: showMgrReports },
          { id: 'communication' as const, label: 'Announcements', show: showMgrComm },
          { id: 'settings' as const, label: 'Capacity & Settings', show: showMgrSettings },
        ];
        const firstValidStaffTab = staffTabs.find((t) => t.show)?.id || 'team';
        const activeStaffTab = staffTabs.some((t) => t.id === staffSubTab && t.show)
          ? staffSubTab
          : firstValidStaffTab;

        return (
          <div>
            {renderSubTabBar(staffTabs, activeStaffTab, setStaffSubTab)}
            {activeStaffTab === 'coaches' ? (
              renderTrainersModule('directory')
            ) : activeStaffTab === 'reports' ? (
              renderReportsModule('overview')
            ) : activeStaffTab === 'communication' ? (
              <StaffCommunicationSection
                {...sharedProps}
                onCreateAnnouncement={handleCreateAnnouncement}
                onDeleteAnnouncement={handleDeleteAnnouncement}
              />
            ) : activeStaffTab === 'settings' ? (
              renderSettingsModule(
                staffPermissions.manageSettings
                  ? [
                      'profile',
                      'hours',
                      'plans',
                      'policies',
                      'attendance_capacity',
                      'staff_permissions',
                      'branches',
                    ]
                  : ['attendance_capacity', 'staff_permissions'],
                'attendance_capacity'
              )
            ) : (
              <StaffManagementSection
                {...sharedProps}
                staffDutyRecords={staffDutyRecords}
                staffSalaryProfiles={
                  canAccessStaffSalary(staffRole, staffPermissions) ? staffSalaryProfiles : []
                }
                staffSalaryPayments={
                  canAccessStaffSalary(staffRole, staffPermissions) ? staffSalaryPayments : []
                }
                scheduleRequests={staffScheduleRequests}
                onAddStaffAccount={handleAddStaffAccount}
                onUpdateStaffRoleAccount={handleUpdateStaffRoleAccount}
                onRevokeInvitation={handleRevokeInvitation}
                onManualStaffClockToggle={handleManualStaffClockToggle}
                onSaveStaffSchedule={handleSaveStaffSchedule}
                onSubmitScheduleRequest={handleSubmitScheduleRequest}
                onReviewScheduleRequest={handleReviewScheduleRequest}
                onSaveSalaryProfile={handleSaveSalaryProfile}
                onRecordSalaryPayment={handleRecordSalaryPayment}
              />
            )}
          </div>
        );
      }

      case 'website':
        if (staffRole !== 'owner') {
          return <ManagerDashboardView {...sharedProps} />;
        }
        return (
          <StaffWebsiteManagementSection
            {...sharedProps}
            renderMembershipPlansTab={() => renderMembershipsModule('catalog_rules')}
            renderScheduleTab={() => (
              <StaffClassesSection
                {...sharedProps}
                onCancelBooking={handleCancelClassBooking}
                onAddScheduleClass={handleAddScheduleClass}
                onRemoveScheduleClass={handleRemoveScheduleClass}
                onResetScheduleClasses={handleResetScheduleClasses}
                onUpdateScheduleClass={handleUpdateScheduleClass}
                onCancelEntireClassInDb={handleCancelEntireClassInDb}
              />
            )}
          />
        );

      case 'settings': {
        const ownerSettingsTabs = [
          {
            id: 'club' as const,
            label: 'Business Settings & Plans',
            show:
              staffRole === 'owner' ||
              staffPermissions.manageSettings ||
              staffPermissions.manageCrowdSettings,
          },
          {
            id: 'reports' as const,
            label: 'Business Reports',
            show: staffPermissions.viewReports || staffPermissions.viewFinancialReports,
          },
          {
            id: 'communication' as const,
            label: 'Announcements',
            show: staffPermissions.viewCommunication,
          },
        ];
        const normalizedSettingsTab = settingsSubTab === 'plans' ? 'club' : settingsSubTab;
        const firstValidSettingsTab = ownerSettingsTabs.find((t) => t.show)?.id || 'club';
        const activeSettingsTab = ownerSettingsTabs.some(
          (t) => t.id === normalizedSettingsTab && t.show
        )
          ? normalizedSettingsTab
          : firstValidSettingsTab;

        return (
          <div>
            {renderSubTabBar(ownerSettingsTabs, activeSettingsTab, (nextTab) => {
              setSettingsInitialTab(undefined);
              setSettingsSubTab(nextTab);
            })}
            {activeSettingsTab === 'reports' ? (
              renderReportsModule('overview')
            ) : activeSettingsTab === 'communication' ? (
              <StaffCommunicationSection
                {...sharedProps}
                onCreateAnnouncement={handleCreateAnnouncement}
                onDeleteAnnouncement={handleDeleteAnnouncement}
              />
            ) : (
              renderSettingsModule(
                undefined,
                settingsSubTab === 'plans' ? 'plans' : settingsInitialTab
              )
            )}
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <StaffPortalLayout
      activeSection={activeSection}
      onSelectSection={(sec) => {
        navigateConsolidatedSection(sec, true);
      }}
      staffRole={staffRole}
      staffPermissions={staffPermissions}
      hasAssignedClasses={hasAssignedClasses}
      staffName={sharedProps.currentStaffName}
      staffEmail={user?.email || profile?.email || ''}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      notifications={notifications}
      isDemoPreview={isDemoOverride}
      onSwitchPreviewRole={handleSwitchPreviewRole}
      onSignOut={() => void signOutUser()}
      authBusy={authBusy}
    >
      {systemConfig.multiBranchEnabled && effectiveBranches.length > 1 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#262626] bg-[#121212] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#A1A1A1]">
            <span className="inline-block h-2 w-2 rounded-full bg-[#E11D2E]" />
            <span className="font-semibold text-white">Multi-Branch Scope</span>
            <span className="hidden sm:inline text-[#737373]">
              · Filter portal records by club branch
            </span>
          </div>
          <select
            aria-label="Active Branch Filter"
            value={activeBranchFilter}
            onChange={(e) => setActiveBranchFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
          >
            <option value="all">
              {staffRole === 'owner' ? 'All Branches (Owner View)' : 'All Assigned Branches'}
            </option>
            {effectiveBranches.map((b) => (
              <option key={b.branchId} value={b.branchId}>
                {b.name} {b.status === 'inactive' ? '(Inactive)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {statusMsg && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#1E3A2A] bg-[#0B1E14] px-4 py-3 text-xs text-[#6EE7B7]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMsg('')}
            className="text-[11px] uppercase font-bold text-[#A7F3D0] hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#451417] bg-[#19090A] px-4 py-3 text-xs text-[#FCA5A5]"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-[11px] uppercase font-bold text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {renderSection()}
    </StaffPortalLayout>
  );
};
