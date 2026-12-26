/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AdvancedWorkoutPlan,
  AnnouncementAcknowledgementRecord,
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
  OperationalAttachmentRef,
  OperationalNotificationRecord,
  PhysicalMemberPaymentStatus,
  PhysicalMemberRecord,
  PaymentTransactionRecord,
  RenewalFollowUpOutcome,
  RenewalFollowUpRecord,
  ScheduleSession,
  StaffAttendanceAuditRecord,
  StaffAttendanceCorrectionRequest,
  StaffAttendanceCorrectionType,
  StaffAttendanceMethod,
  StaffAttendanceSettingsConfig,
  StaffDutyAttendanceRecord,
  StaffInvitation,
  StaffPermissionSet,
  StaffPortalRole,
  StaffPortalSection,
  StaffRoleRecord,
  StaffTaskHistoryRecord,
  StaffTaskRecord,
  SupportRequestHistoryRecord,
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
  notificationId?: string;
  sourceId?: string;
  read?: boolean;
  title: string;
  detail: string;
  category:
    | 'payment'
    | 'enquiry'
    | 'attendance'
    | 'announcement'
    | 'expiry'
    | 'claim'
    | 'support'
    | 'crowd'
    | 'task';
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
  staffDutyRecords?: StaffDutyAttendanceRecord[];
  staffAttendanceCorrections?: StaffAttendanceCorrectionRequest[];
  staffAttendanceAudit?: StaffAttendanceAuditRecord[];
  staffAttendanceConfig?: StaffAttendanceSettingsConfig;
  staffAttendanceBusy?: boolean;
  onStaffCheckIn?: (input: {
    targetStaffUid?: string;
    targetStaffName?: string;
    targetStaffRole?: StaffPortalRole;
    shiftType?: string;
    notes?: string;
    method?: StaffAttendanceMethod;
    qrToken?: string;
    presenceCode?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onStaffCheckOut?: (input: {
    targetStaffUid?: string;
    recordId?: string;
    notes?: string;
    method?: StaffAttendanceMethod;
    qrToken?: string;
    presenceCode?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onSubmitStaffAttendanceCorrection?: (input: {
    recordId?: string;
    attendanceDateIso: string;
    requestType: StaffAttendanceCorrectionType;
    requestedClockInIso?: string;
    requestedClockOutIso?: string;
    reason: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onReviewStaffAttendanceCorrection?: (input: {
    correctionId: string;
    decision: 'approved' | 'rejected';
    reviewNote?: string;
    overrideClockInIso?: string;
    overrideClockOutIso?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onManualAdjustStaffAttendance?: (input: {
    recordId: string;
    status?: 'on_duty' | 'completed' | 'missed_checkout';
    clockInIso?: string;
    clockOutIso?: string;
    notes?: string;
    reason: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onSaveStaffAttendanceConfig?: (
    config: StaffAttendanceSettingsConfig
  ) => Promise<{ success: boolean; error?: string }>;
  invitations: StaffInvitation[];
  gymContent: GymContentRecord[];
  announcements: AnnouncementRecord[];
  announcementAcknowledgements?: AnnouncementAcknowledgementRecord[];
  staffTasks?: StaffTaskRecord[];
  staffTaskHistory?: StaffTaskHistoryRecord[];
  supportRequestHistory?: SupportRequestHistoryRecord[];
  operationalNotifications?: OperationalNotificationRecord[];
  onUploadOperationalAttachment?: (
    file: File
  ) => Promise<{ success: boolean; attachment?: OperationalAttachmentRef; error?: string }>;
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
  onOpenMemberProfile?: (memberUid: string) => void;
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
