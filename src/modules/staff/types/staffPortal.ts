/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AdvancedWorkoutPlan,
  AnnouncementRecord,
  AttendanceRecord,
  ClassBookingRecord,
  CrowdManagementConfig,
  EnquiryRecord,
  ExpectedAttendancePlan,
  GymBranchRecord,
  GymContentRecord,
  ManagedMembershipPlan,
  MemberAccountStatus,
  MemberInvitationStatus,
  MembershipClaimRequest,
  MembershipLifecycleStatus,
  MembershipOrder,
  PhysicalMemberPaymentStatus,
  PhysicalMemberRecord,
  PaymentTransactionRecord,
  RenewalFollowUpOutcome,
  RenewalFollowUpRecord,
  ScheduleSession,
  StaffInvitation,
  StaffPermissionSet,
  StaffPortalRole,
  StaffPortalSection,
  StaffRoleRecord,
  SystemPreferencesConfig,
} from '../../../types/platform';
import { SharedSupportTicketRecord } from '../../../lib/notifications';

export interface MemberDirectoryRow {
  uid: string;
  memberId?: string;
  linkedUid?: string;
  isPreRegistered?: boolean;
  accountStatus?: MemberAccountStatus;
  invitationStatus?: MemberInvitationStatus;
  activeInvitationId?: string;
  invitedAtIso?: string;
  invitedByName?: string;
  displayName: string;
  email: string;
  phone: string;
  preferredGoal: string;
  profileCompleted: boolean;
  waiverAccepted: boolean;
  membershipStatus: MembershipLifecycleStatus | 'frozen';
  membershipType?: string;
  paymentStatus?: PhysicalMemberPaymentStatus;
  paymentReference?: string;
  notes?: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  startDateIso?: string;
  expiryDateIso?: string;
  expiryAtMs?: number;
  expiredAtIso?: string;
  suspendedAtIso?: string;
  cancelledAtIso?: string;
  suspensionReason?: string;
  timezone?: string;
  correctedBy?: string;
  totalFeeInr?: number;
  dueDateIso?: string;
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  photoURL?: string;
  joinedAtIso?: string;
  createdByName?: string;
  updatedAtIso?: string;
  updatedByName?: string;
  gender?: string;
  dateOfBirth?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  branchId?: string;
}

export interface MemberFormData {
  uid?: string;
  displayName: string;
  phone: string;
  email?: string;
  gender?: string;
  dateOfBirth?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  preferredGoal?: string;
  photoURL?: string;
  planId?: string;
  planName?: string;
  durationLabel?: string;
  priceDisplay?: string;
  startDateIso?: string;
  expiryDateIso?: string;
  membershipStatus?: MembershipLifecycleStatus;
  paymentCollected?: boolean;
  paymentMethod?: 'upi' | 'cash' | 'card' | 'front_desk';
  amountInr?: number;
  preventDuplicate?: boolean;
  sourceEnquiryId?: string;
}

export interface MemberInternalNote {
  noteId: string;
  memberUid: string;
  authorStaffUid: string;
  authorStaffName: string;
  authorStaffRole: StaffPortalRole;
  category: 'general' | 'service' | 'billing' | 'attendance' | 'workout' | 'alert';
  content: string;
  createdAtIso: string;
}

export interface StaffNotificationItem {
  id: string;
  title: string;
  detail: string;
  category: 'payment' | 'enquiry' | 'attendance' | 'announcement' | 'expiry' | 'claim' | 'support' | 'crowd';
  priority?: 'normal' | 'important' | 'urgent';
  timestampLabel: string;
  targetSection: StaffPortalSection;
}

export interface StaffPortalSharedProps {
  staffRole: StaffPortalRole;
  staffPermissions: StaffPermissionSet;
  currentStaffUid: string;
  currentStaffName: string;
  isDemoPreview: boolean;
  members: MemberDirectoryRow[];
  orders: MembershipOrder[];
  enquiries: EnquiryRecord[];
  attendanceRecords: AttendanceRecord[];
  expectedPlans?: ExpectedAttendancePlan[];
  classBookings: ClassBookingRecord[];
  scheduleSessions: ScheduleSession[];
  staffRoles: StaffRoleRecord[];
  invitations: StaffInvitation[];
  gymContent: GymContentRecord[];
  announcements: AnnouncementRecord[];
  managedPlans: ManagedMembershipPlan[];
  workoutPlans: AdvancedWorkoutPlan[];
  physicalMembers: PhysicalMemberRecord[];
  membershipClaims: MembershipClaimRequest[];
  crowdConfig: CrowdManagementConfig;
  systemConfig?: SystemPreferencesConfig;
  branches?: GymBranchRecord[];
  activeBranchFilter?: string;
  supportTickets?: SharedSupportTicketRecord[];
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
  globalSearch: string;
  onNavigateSection: (section: StaffPortalSection) => void;
  onSetStatus: (message: string) => void;
  onSetError: (message: string) => void;
}

export function isTodayIso(isoString?: string): boolean {
  if (!isoString) return false;
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return false;
  const now = new Date();
  return (
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate()
  );
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
