export type PlatformMode = 'visitor' | 'member' | 'staff' | 'admin';

export type UserRole = 'member' | 'staff' | 'admin';

export type StaffPortalRole = 'owner' | 'manager' | 'receptionist' | 'trainer';

export type StaffPortalSection =
  | 'dashboard'
  | 'members'
  | 'front-desk'
  | 'finance'
  | 'training'
  | 'team'
  | 'communication'
  | 'inventory'
  | 'reports'
  | 'settings'
  | 'website'
  // Legacy section IDs kept for backward-compatible deep links & notifications
  | 'verification'
  | 'attendance'
  | 'memberships'
  | 'payments'
  | 'classes'
  | 'trainers'
  | 'enquiries'
  | 'staff';

export interface StaffPermissionSet {
  viewDashboard: boolean;
  viewMembers: boolean;
  editMembers: boolean;
  preRegisterMembers: boolean;
  inviteMembers: boolean;
  viewAttendance: boolean;
  manualAttendanceCorrection: boolean;
  viewMemberships: boolean;
  manageMemberships: boolean;
  viewPayments: boolean;
  verifyPayments: boolean;
  viewClasses: boolean;
  manageClasses: boolean;
  viewTrainers: boolean;
  manageTrainers: boolean;
  viewGymContent: boolean;
  manageGymContent: boolean;
  viewEnquiries: boolean;
  manageEnquiries: boolean;
  viewCommunication: boolean;
  sendAnnouncements: boolean;
  viewReports: boolean;
  viewFinancialReports: boolean;
  viewStaff: boolean;
  manageStaff: boolean;
  viewStaffSalary: boolean;
  viewInventory: boolean;
  manageInventory: boolean;
  manageSettings: boolean;
  manageCrowdSettings: boolean;
}

export interface ManagerPermissionsConfig {
  settingId: 'managerPermissions';
  permissions: StaffPermissionSet;
  updatedBy?: string;
}

export interface CrowdManagementConfig {
  settingId: 'crowdConfig';
  safeCapacity: number;
  warningThresholdPercent: number;
  criticalThresholdPercent: number;
  zoneCapacities: {
    strengthFloor: number;
    cardioZone: number;
    functionalTurf: number;
    groupStudio: number;
  };
  updatedBy?: string;
}

export interface AnnouncementRecord {
  announcementId: string;
  title: string;
  message: string;
  audience: 'all_members' | 'active_members' | 'staff_only' | 'trainers_only';
  priority: 'normal' | 'important' | 'urgent';
  authorId: string;
  authorName: string;
  publishDateIso: string;
  status: 'published' | 'scheduled' | 'archived';
  createdAtIso: string;
}

export interface ManagedMembershipPlan {
  planId: string;
  tierName: string;
  durationLabel: string;
  durationDays?: number;
  priceDisplay: string;
  amountInr: number;
  category: 'individual' | 'group';
  description: string;
  features: string[];
  applicableConditions?: string;
  ladiesRestrictedTiming: boolean;
  restrictedWindowLabel?: string;
  active: boolean;
  publicVisible?: boolean;
  sortOrder?: number;
  updatedAtIso?: string;
}

export type VisitorRoute =
  | '/'
  | '/about'
  | '/programs'
  | '/membership'
  | '/schedule'
  | '/gallery'
  | '/contact'
  | '/signin'
  | '/signup'
  | '/activate'
  | '/onboarding/profile'
  | '/onboarding/waiver'
  | '/checkout'
  | '/checkout/pending'
  | '/checkout/success'
  | '/checkout/failed'
  | '/member'
  | '/member/profile'
  | '/member/membership'
  | '/member/payments'
  | '/member/attendance'
  | '/attendance'
  | '/member/training'
  | '/member/workouts'
  | '/member/classes'
  | '/member/security'
  | '/trainer'
  | '/staff'
  | '/staff/members'
  | '/staff/front-desk'
  | '/staff/finance'
  | '/staff/training'
  | '/staff/team'
  | '/staff/communication'
  | '/staff/inventory'
  | '/staff/reports'
  | '/staff/settings'
  | '/staff/website'
  // Legacy staff routes preserved for backward compatibility
  | '/staff/verification'
  | '/staff/attendance'
  | '/staff/memberships'
  | '/staff/payments'
  | '/staff/classes'
  | '/staff/trainers'
  | '/staff/enquiries'
  | '/staff/staff'
  | '/admin'
  | '/member/support';

export interface SelectedMembershipPlan {
  id: string;
  tierName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  peopleCovered?: number;
  billingNote?: string;
}

export interface HealthSafetyDisclosure {
  uid: string;
  hasConditions: boolean;
  conditionsSummary: string;
  injuries: string;
  medications: string;
  consentGiven: boolean;
}

export interface WaiverAgreement {
  uid: string;
  memberName: string;
  acceptedRules: boolean;
  acceptedLiability: boolean;
  acceptedHealthDeclaration: boolean;
  documentVersion: string;
  acceptedAtIso: string;
}

export type MembershipLifecycleStatus =
  | 'inactive'
  | 'pending_verification'
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'suspended'
  | 'cancelled';

export interface MembershipRecord {
  uid: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  status: MembershipLifecycleStatus;
  assignedTrainerId?: string;
  autoPayConsent?: boolean;
  startDateIso?: string;
  expiryDateIso?: string;
  expiryAtMs?: number;
  expiredAtIso?: string;
  expiredAtMs?: number;
  suspendedAtIso?: string;
  cancelledAtIso?: string;
  suspensionReason?: string;
  manualCorrectionReason?: string;
  correctedBy?: string;
  timezone?: string;
  lastVerifiedOrderId?: string;
  totalFeeInr?: number;
  dueDateIso?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
  branchId?: string;
}

export type RenewalFollowUpOutcome =
  | 'called'
  | 'no_answer'
  | 'interested'
  | 'promised_to_renew'
  | 'renewed'
  | 'not_interested'
  | 'dropped';

export interface RenewalFollowUpRecord {
  followUpId: string;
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
  staffUid: string;
  staffName: string;
  staffRole: string;
  followedUpAtIso: string;
  branchId?: string;
  createdAtIso?: string;
}

export interface MembershipHistoryRecord {
  historyId: string;
  uid: string;
  memberName: string;
  event:
    | 'activated'
    | 'renewed'
    | 'expiring_soon'
    | 'expired'
    | 'suspended'
    | 'cancelled'
    | 'reinstated'
    | 'manual_correction'
    | 'payment_failed';
  planId: string;
  planName: string;
  previousStatus?: MembershipLifecycleStatus;
  nextStatus: MembershipLifecycleStatus;
  previousExpiryIso?: string;
  nextExpiryIso?: string;
  orderId?: string;
  paymentId?: string;
  performedByUid?: string;
  performedByName?: string;
  performedByRole?: string;
  reason?: string;
  timestampMs: number;
  timestampIso: string;
}

export interface MembershipNotificationRecord {
  notificationId: string;
  dedupeKey: string;
  uid: string;
  audience: 'member' | 'staff';
  type:
    | 'expiry_reminder'
    | 'membership_expired'
    | 'membership_renewed'
    | 'membership_suspended'
    | 'membership_cancelled'
    | 'membership_reinstated'
    | 'membership_corrected'
    | 'renewal_payment_failed';
  title: string;
  detail: string;
  priority: 'normal' | 'important' | 'urgent';
  createdAtMs: number;
  createdAtIso: string;
}

export interface MembershipLifecycleConfig {
  timezone: string;
  expiringSoonDays: number;
  reminderIntervalsDays: number[];
  sweepIntervalSeconds: number;
  updatedAtIso: string;
  updatedBy?: string;
}

export type PaymentMethodType =
  | 'upi'
  | 'front_desk'
  | 'cash'
  | 'card'
  | 'bank_transfer';

export interface UpiPaymentSettings {
  settingId: 'upiConfig';
  enabled: boolean;
  upiId: string;
  beneficiaryName: string;
  description: string;
  updatedBy?: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export type MembershipOrderStatus =
  | 'initiated'
  | 'awaiting_member_submission'
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'failed'
  | 'refunded';

export type OrderSourceType = 'online_checkout' | 'staff_offline' | 'historical_gateway';

export interface MembershipOrder {
  orderId: string;
  uid: string;
  memberName: string;
  memberContact?: string;
  planId: string;
  planName: string;
  durationLabel: string;
  priceDisplay: string;
  amountInr: number;
  currency?: 'INR';
  paymentMethod: PaymentMethodType;
  autoPayConsent: boolean;
  status: MembershipOrderStatus;
  isBalanceSettlement?: boolean;
  paymentId?: string;
  transactionRef?: string;
  upiId?: string;
  beneficiaryName?: string;
  upiSubmittedAtIso?: string;
  expiresAtIso?: string;
  paymentDateIso?: string;
  referenceNumber?: string;
  receiptNumber?: string;
  recordedByUid?: string;
  recordedByName?: string;
  recordedByRole?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: string;
  verifiedAtIso?: string;
  verificationNotes?: string;
  rejectedByUid?: string;
  rejectedByName?: string;
  rejectedAtIso?: string;
  rejectedReason?: string;
  source?: OrderSourceType;
  failureReason?: string;
  refundedAmountInr?: number;
  refundedAtIso?: string;
  refundReason?: string;
  notes?: string;
  createdAtIso: string;
  branchId?: string;
}

export type PaymentTransactionStatus =
  | 'captured'
  | 'pending'
  | 'failed'
  | 'refunded'
  | 'partially_refunded'
  | 'adjustment';

export type PaymentAdjustmentType =
  | 'refund'
  | 'partial_refund'
  | 'correction_credit'
  | 'correction_debit';

export interface PaymentTransactionRecord {
  paymentId: string;
  orderId: string;
  uid: string;
  memberName: string;
  planId: string;
  planName: string;
  amountInr: number;
  currency?: 'INR';
  status: PaymentTransactionStatus;
  method: PaymentMethodType;
  paymentDateIso: string;
  referenceNumber?: string;
  transactionRef?: string;
  upiId?: string;
  receiptNumber?: string;
  recordedByUid?: string;
  recordedByName?: string;
  recordedByRole?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: string;
  verifiedAtIso?: string;
  verificationMethod?: 'direct_upi_staff_verified' | 'staff_offline_counter' | 'historical_gateway';
  source?: 'online_checkout' | 'staff_offline' | 'historical_gateway' | 'refund_adjustment';
  parentPaymentId?: string;
  adjustmentType?: PaymentAdjustmentType;
  reason?: string;
  notes?: string;
  createdAtIso: string;
  branchId?: string;
}

export type PaymentAuditAction =
  | 'upi_intent_initiated'
  | 'upi_awaiting_submission'
  | 'upi_proof_submitted'
  | 'offline_payment_recorded'
  | 'online_payment_verified'
  | 'pending_order_verified'
  | 'payment_rejected'
  | 'order_cancelled'
  | 'payment_expired'
  | 'payment_failed'
  | 'refund_recorded'
  | 'adjustment_recorded';

export interface PaymentAuditRecord {
  auditId: string;
  action: PaymentAuditAction;
  orderId: string;
  paymentId?: string;
  uid: string;
  memberName: string;
  amountInr: number;
  paymentMethod?: PaymentMethodType;
  referenceNumber?: string;
  paymentDateIso?: string;
  performedByUid: string;
  performedByName: string;
  performedByRole: string;
  reason?: string;
  notes?: string;
  createdAtIso: string;
}

export interface ActiveSessionRecord {
  uid: string;
  sessionId: string;
  deviceLabel: string;
  authMethod: string;
  active: boolean;
  lastSeenIso: string;
  createdAtIso: string;
}

export interface StaffInvitation {
  inviteId: string;
  email: string;
  fullName: string;
  role: 'manager' | 'receptionist' | 'trainer' | 'staff';
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
}

export type StaffEmploymentStatus = 'active' | 'on_leave' | 'inactive';

export type WeekdayKey =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export interface StaffWeeklySchedule {
  workingDays: WeekdayKey[];
  startTime: string;
  endTime: string;
  notes?: string;
  updatedAtIso?: string;
}

export interface StaffRoleRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'owner' | 'manager' | 'receptionist' | 'trainer' | 'staff';
  inviteId?: string;
  active: boolean;
  specialty?: string;
  qualifications?: string;
  phone?: string;
  photoURL?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  joiningDate?: string;
  employmentStatus?: StaffEmploymentStatus;
  responsibilities?: string;
  weeklySchedule?: StaffWeeklySchedule;
  primaryBranchId?: string;
  assignedBranchIds?: string[];
  branchId?: string;
}

export type StaffSalaryFrequency = 'monthly' | 'weekly' | 'biweekly' | 'per_session';

export type StaffSalaryPaymentMethod = 'bank_transfer' | 'upi' | 'cash' | 'card' | 'cheque';

export interface StaffSalaryProfileRecord {
  staffUid: string;
  salaryAmountInr: number;
  paymentFrequency: StaffSalaryFrequency;
  notes?: string;
  updatedByUid: string;
  updatedByName?: string;
  updatedAtIso: string;
}

export interface StaffSalaryPaymentRecord {
  paymentId: string;
  staffUid: string;
  staffName: string;
  amountInr: number;
  paymentDateIso: string;
  paymentFrequency: StaffSalaryFrequency;
  paymentMethod: StaffSalaryPaymentMethod;
  notes?: string;
  recordedByUid: string;
  recordedByName: string;
  createdAtIso: string;
}

export type StaffScheduleRequestStatus = 'pending' | 'approved' | 'rejected';

export interface StaffScheduleChangeRequest {
  requestId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffPortalRole;
  requestedDays: WeekdayKey[];
  requestedStartTime: string;
  requestedEndTime: string;
  reason: string;
  status: StaffScheduleRequestStatus;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewNotes?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type DayAttendanceStatus = 'present' | 'planned' | 'absent';

export interface AttendanceScheduleDay {
  dateStr: string; // YYYY-MM-DD
  status: DayAttendanceStatus;
  notes?: string;
  checkInTime?: string;
  locationStatus?: string;
  updatedAtIso?: string;
}

export type AttendanceCheckInMethod =
  | 'reception_qr'
  | 'online'
  | 'front_desk'
  | 'trainer_session'
  | 'qr_scan';

export type AttendanceStatus = 'checked_in' | 'checked_out';

export type AttendanceDepartureMethod =
  | 'member_dashboard'
  | 'reception_qr'
  | 'staff_manual';

export interface AttendanceRecord {
  recordId: string;
  uid: string;
  memberName: string;
  checkInMethod: AttendanceCheckInMethod;
  recordedBy: string;
  status?: AttendanceStatus;
  checkInAtMs?: number;
  checkInAtIso?: string;
  departureAtMs?: number;
  departureAtIso?: string;
  departureMethod?: AttendanceDepartureMethod;
  durationMinutes?: number;
  expectedArrivalTime?: string;
  expectedDepartureTime?: string;
  locationGranted?: boolean;
  locationStatus?: string;
  presenceVerified?: boolean;
  qrTokenVersion?: number;
  correctedBy?: string;
  correctionReason?: string;
  notes?: string;
  createdAtIso: string;
  updatedAtIso?: string;
  branchId?: string;
}

export type AttendanceAuditAction =
  | 'attendance_corrected'
  | 'duplicate_attempt'
  | 'invalid_qr_attempt'
  | 'ineligible_attempt'
  | 'conflict_attempt';

export interface AttendanceAuditRecord {
  auditId: string;
  recordId: string;
  uid: string;
  memberName: string;
  action: AttendanceAuditAction;
  previousStatus?: AttendanceStatus;
  nextStatus?: AttendanceStatus;
  previousMethod?: AttendanceCheckInMethod;
  nextMethod?: AttendanceCheckInMethod;
  previousCheckInAtIso?: string;
  nextCheckInAtIso?: string;
  previousDepartureAtIso?: string;
  nextDepartureAtIso?: string;
  performedByUid: string;
  performedByName: string;
  performedByRole: string;
  reason: string;
  notes?: string;
  createdAtIso: string;
}

export interface EntranceQrConfig {
  tokenId: string;
  version: number;
  presenceVerificationEnabled: boolean;
  presenceWindowSeconds: number;
  incompleteThresholdHours: number;
  updatedAtIso?: string;
  regeneratedAtIso?: string;
}

export interface PresenceCodeData {
  code: string;
  expiresAtMs: number;
  remainingSeconds: number;
  windowSeconds: number;
  tokenId: string;
  version: number;
  presenceVerificationEnabled: boolean;
}

export interface ExpectedAttendancePlan {
  planId: string;
  uid: string;
  memberName: string;
  dateIso: string;
  expectedArrivalTime: string;
  expectedDepartureTime?: string;
  status: 'expected' | 'arrived' | 'cancelled';
  notes?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type StaffShiftType =
  | 'Morning Shift (06:00 - 14:00)'
  | 'General Shift (10:00 - 18:00)'
  | 'Evening Shift (14:00 - 22:00)'
  | 'Weekend Shift';

export interface StaffDutyAttendanceRecord {
  recordId: string;
  staffId: string;
  staffName: string;
  role: StaffPortalRole;
  clockInIso: string;
  clockOutIso?: string;
  shiftType: StaffShiftType;
  status: 'on_duty' | 'completed';
  notes?: string;
  verifiedMethod: 'staff_qr_scan' | 'manual_terminal';
  terminalLocation?: string;
  branchId?: string;
}

export interface WorkoutPlanRecord {
  planId: string;
  memberId: string;
  trainerId: string;
  title: string;
  focus: string;
  exercisesSummary: string;
  progressNotes?: string;
}

export type ClassBookingStatus = 'booked' | 'cancelled' | 'waitlisted' | 'promoted' | 'expired';

export interface ClassBookingRecord {
  bookingId: string;
  classId?: string;
  uid: string;
  memberName: string;
  classTitle: string;
  dayLabel: string;
  slotLabel: string;
  status: ClassBookingStatus;
  waitlistPosition?: number;
  offerExpiresAtIso?: string;
  promotedAtIso?: string;
  joinedAtIso?: string;
}

export interface ClassWaitlistEntry {
  entryId: string;
  classId: string;
  classTitle: string;
  dayLabel: string;
  slotLabel: string;
  uid: string;
  memberName: string;
  membershipActive: boolean;
  status: 'waitlisted' | 'promoted' | 'accepted' | 'declined' | 'expired' | 'left' | 'cancelled';
  waitlistPosition: number | null;
  joinedAtMs: number;
  joinedAtIso: string;
  promotionId?: string;
  promotedAtMs?: number;
  promotedAtIso?: string;
  offerExpiresAtMs?: number;
  offerExpiresAtIso?: string;
  updatedAtIso: string;
}

export interface ClassPromotionHistoryRecord {
  historyId: string;
  promotionId: string;
  classId: string;
  classTitle: string;
  uid: string;
  memberName: string;
  event:
    | 'offered'
    | 'accepted'
    | 'declined'
    | 'expired'
    | 'left_while_promoted'
    | 'class_cancelled'
    | 'skipped_ineligible';
  reason?: string;
  timestampMs: number;
  timestampIso: string;
}

export interface ClassNotificationRecord {
  notificationId: string;
  dedupeKey: string;
  uid: string;
  classId: string;
  classTitle: string;
  type:
    | 'waitlist_joined'
    | 'waitlist_position_changed'
    | 'seat_offered'
    | 'promotion_accepted'
    | 'promotion_expired'
    | 'class_cancelled';
  title: string;
  detail: string;
  priority: 'normal' | 'important' | 'urgent';
  createdAtMs: number;
  createdAtIso: string;
}

export interface ClassLiveSummary {
  classId: string;
  className: string;
  day: ScheduleSession['day'];
  slotLabel: string;
  maxCapacity: number;
  confirmedCount: number;
  reservedPromotionCount: number;
  occupiedCount: number;
  availableSeats: number;
  waitlistCount: number;
  isFull: boolean;
  status: 'active' | 'cancelled';
  promotionWindowSeconds: number;
  activePromotion: {
    promotionId: string;
    uid: string;
    memberName: string;
    offerExpiresAtMs: number;
    offerExpiresAtIso: string;
  } | null;
  waitlistQueue: ClassWaitlistEntry[];
  confirmedBookings: Array<{
    bookingId: string;
    uid: string;
    memberName: string;
    bookedAtIso: string;
  }>;
}

export type EnquiryStatus =
  | 'new'
  | 'contacted'
  | 'interested'
  | 'trial_scheduled'
  | 'converted'
  | 'not_interested'
  | 'closed';

export type EnquiryInteractionType =
  | 'call'
  | 'in_person'
  | 'message'
  | 'email'
  | 'note'
  | 'trial_update'
  | 'status_change';

export interface EnquiryInteractionRecord {
  interactionId: string;
  type: EnquiryInteractionType;
  summary: string;
  outcome?: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffPortalRole;
  createdAtIso: string;
}

export type TrialVisitStatus = 'scheduled' | 'completed' | 'no_show' | 'cancelled';

export interface EnquiryTrialVisitRecord {
  visitId: string;
  visitorName: string;
  visitorPhone: string;
  visitDate: string;
  visitTime?: string;
  status: TrialVisitStatus;
  assignedStaffId?: string;
  assignedStaffName?: string;
  notes?: string;
  updatedAtIso: string;
}

export interface EnquiryRecord {
  enquiryId: string;
  name: string;
  phone: string;
  email?: string;
  interest: string;
  interestedPlanId?: string;
  source?: string;
  message?: string;
  status: EnquiryStatus;
  followUpDate?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  notes?: string;
  interactions?: EnquiryInteractionRecord[];
  trialVisits?: EnquiryTrialVisitRecord[];
  convertedMemberUid?: string;
  convertedMemberName?: string;
  convertedAtIso?: string;
  createdAtIso: string;
  updatedAtIso?: string;
}

export interface GymLegalContent {
  documentVersion: string;
  gymRulesText: string;
  liabilityWaiverText: string;
  healthDeclarationText: string;
}

export interface GymOperatingHoursMap {
  monday: string;
  tuesday: string;
  wednesday: string;
  thursday: string;
  friday: string;
  saturday: string;
  sunday: string;
}

export interface GymLadiesRestrictionPolicy {
  enabled: boolean;
  planIds: string[];
  title: string;
  windowLabel: string;
  startHour24: number;
  endHour24: number;
  summary: string;
}

export interface GymClientAppPolicy {
  trackingNote: string;
  buttonLabel: string;
  downloadUrl: string;
}

export interface GymFloorGuidelinesPolicy {
  title: string;
  subtitle: string;
  footwear: string;
  hygiene: string;
  equipment: string;
  substances: string;
}

export interface GymHolidayClosure {
  id: string;
  dateIso: string;
  title: string;
  note?: string;
}

export interface GymSpecialHoursEntry {
  id: string;
  label: string;
  dateOrRange: string;
  hours: string;
  note?: string;
}

export interface GymFacilityPolicies {
  settingId: 'policies';
  rulesTitle: string;
  rulesSubtitle: string;
  operatingHours: GymOperatingHoursMap;
  defaultOpeningTime?: string;
  defaultClosingTime?: string;
  weeklyOperatingDays?: WeekdayKey[];
  holidayClosures?: GymHolidayClosure[];
  specialHours?: GymSpecialHoursEntry[];
  membershipRequirement: string;
  cancellationPolicy?: string;
  attendanceRulesText?: string;
  memberInstructions?: string;
  generalFacilityInfo?: string;
  groupClassesList: string[];
  ladiesRestriction: GymLadiesRestrictionPolicy;
  clientApp: GymClientAppPolicy;
  floorGuidelines: GymFloorGuidelinesPolicy;
  updatedBy?: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export interface BusinessProfileSettings {
  settingId: 'businessProfile';
  gymName: string;
  tagline: string;
  logoUrl: string;
  contactNumber: string;
  whatsappNumber?: string;
  email: string;
  address: string;
  addressLandmark?: string;
  websiteUrl?: string;
  instagramHandle?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  googleMapsUrl?: string;
  description: string;
  updatedBy?: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export interface SettingsAuditEntry {
  id: string;
  section: 'business_profile' | 'operating_hours' | 'policies' | 'system_preferences' | 'branches' | 'legal' | 'permissions' | 'upi_settings';
  summary: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAtIso: string;
}

export interface SystemPreferencesConfig {
  settingId: 'systemConfig';
  attendanceRules: {
    requireActiveMembership: boolean;
    preventDuplicateCheckIn: boolean;
    duplicateWindowHours: number;
    allowManualCorrections: boolean;
    trackMemberDepartures: boolean;
  };
  qrCheckIn: {
    qrEnabled: boolean;
    requireLocationVerification: boolean;
    allowReceptionFallback: boolean;
    allowMemberSelfCheckout: boolean;
  };
  expiryReminders: {
    enabled: boolean;
    timezone: string;
    expiringSoonDays: number;
    reminderIntervalsDays: number[];
  };
  notifications: {
    enableExpiryAlerts: boolean;
    enableEnquiryAlerts: boolean;
    enablePaymentAlerts: boolean;
    enableCapacityAlerts: boolean;
  };
  staffAccess: {
    requireVerifiedEmail: boolean;
    allowStaffScheduleRequests: boolean;
    enableSelfDutyClockIn: boolean;
  };
  multiBranchEnabled: boolean;
  defaultBranchId?: string;
  auditLogs?: SettingsAuditEntry[];
  updatedBy?: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export type BranchStatus = 'active' | 'inactive';

export interface GymBranchRecord {
  branchId: string;
  name: string;
  code?: string;
  address: string;
  phone: string;
  email?: string;
  operatingHoursSummary: string;
  operatingHours?: GymOperatingHoursMap;
  managerUid?: string;
  managerName?: string;
  status: BranchStatus;
  isPrimary?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  updatedBy?: string;
  updatedByName?: string;
}

export interface SiteConfig {
  brandName: string;
  proposalSubtitle: string;
  isSampleNoticeVisible: boolean;
  contact: {
    addressLabel: string;
    addressValue: string;
    phoneValue: string;
    emailValue: string;
    hoursSummary: { dayGroup: string; hours: string; isSample: boolean }[];
    mapStatusNote: string;
  };
  socialLinks: {
    platform: string;
    href: string;
    handlePlaceholder: string;
  }[];
  footerTagline: string;
}

export interface ValuePillar {
  id: string;
  indexLabel: string;
  title: string;
  description: string;
  isSample: boolean;
  branchId?: string;
}

export interface TrainingProgram {
  id: string;
  category: 'Strength' | 'Conditioning' | 'Functional & Combat' | 'Personal Coaching';
  title: string;
  summary: string;
  equipmentFocus: string;
  targetAudience: string;
  image: string;
  imageAlt: string;
  isSample: boolean;
}

export interface TrainerProfile {
  id: string;
  sampleLabel: string;
  roleTitle: string;
  specialty: string;
  qualificationStatus: string;
  bio: string;
  image: string;
  imageAlt: string;
  isSample: boolean;
}

export interface MembershipPlan {
  id: string;
  tierName: string;
  durationLabel: string;
  priceDisplay: string;
  billingNote: string;
  highlighted?: boolean;
  features: string[];
  ctaLabel: string;
  isSample: boolean;
}

export interface ComparisonRow {
  feature: string;
  values: Record<string, string>;
}

export interface MembershipFaq {
  id: string;
  question: string;
  answer: string;
  isSample: boolean;
}

export type ScheduleCategory = 'All' | 'Strength' | 'Conditioning' | 'Combat & Mobility';

export interface ScheduleSession {
  id: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  slotLabel: string;
  className: string;
  category: Exclude<ScheduleCategory, 'All'>;
  trainerLabel: string;
  durationLabel: string;
  sampleCapacityLabel: string;
  maxCapacity?: number;
  promotionWindowSeconds?: number;
  status?: 'active' | 'cancelled';
  description: string;
  isSample: boolean;
  publicVisible?: boolean;
  branchId?: string;
}

export type GalleryCategory =
  | 'All'
  | 'Gym Interior'
  | 'Equipment'
  | 'Training Sessions'
  | 'Group Classes'
  | 'Events';

export interface GalleryItem {
  id: string;
  title: string;
  category: Exclude<GalleryCategory, 'All'>;
  caption: string;
  image: string;
  imageAlt: string;
  featuredWide?: boolean;
  isSample: boolean;
}

export interface TestimonialItem {
  id: string;
  quote: string;
  authorLabel: string;
  contextLabel: string;
  isSample: boolean;
}

export type GymContentType =
  | 'note'
  | 'info'
  | 'exercise'
  | 'video'
  | 'image'
  | 'guide'
  | 'announcement'
  | 'other';

export type ContentVisibility = 'all' | 'specific' | 'group' | 'staff_only';

export type GymContentStatus = 'published' | 'draft' | 'archived';

export type OtherResourceType =
  | 'pdf'
  | 'diet_sheet'
  | 'workout_plan'
  | 'checklist'
  | 'document'
  | 'image'
  | 'external_link';

export interface GymGalleryImageItem {
  id: string;
  url: string;
  caption?: string;
  description?: string;
}

export interface GymRuleCardItem {
  id: string;
  title: string;
  badge?: string;
  description: string;
  bullets?: string[];
}

export interface GymContentRecord {
  contentId: string;
  type: GymContentType;
  title: string;
  description: string;
  coverImage?: string;
  videoUrl?: string;
  imageUrl?: string;
  category: string;
  targetMuscleGroup?: string;
  equipment?: string;
  difficultyLevel?: 'Beginner' | 'Intermediate' | 'Advanced';
  duration?: string;
  authorName: string;
  authorId: string;
  visibility: ContentVisibility;
  assignedMemberIds?: string[];
  assignedGroupIds?: string[];
  writtenContent?: string;
  steps?: string[];
  commonMistakes?: string[];
  safetyTips?: string[];
  trainerNotes?: string;
  galleryImages?: GymGalleryImageItem[];
  priority?: 'normal' | 'important' | 'urgent';
  expiresAtIso?: string;
  pinned?: boolean;
  notificationSent?: boolean;
  resourceType?: OtherResourceType;
  attachmentUrl?: string;
  externalUrl?: string;
  fileName?: string;
  fileMimeType?: string;
  fileSizeBytes?: number;
  infoSectionKey?: string;
  infoOrder?: number;
  infoIcon?: string;
  infoEnabled?: boolean;
  ruleCards?: GymRuleCardItem[];
  publishedAtIso: string;
  status: GymContentStatus;
}

export interface WorkoutExerciseItem {
  exerciseId: string;
  name: string;
  description: string;
  mediaUrl?: string;
  sets: number;
  repetitions: string;
  restDuration: string;
  weightOrResistance?: string;
  instructions: string;
  notes?: string;
  precautions?: string;
  targetMuscleGroup?: string;
  equipment?: string;
}

export interface WorkoutDaySchedule {
  dayKey: string; // e.g. 'Monday', 'Tuesday', etc.
  label: string; // e.g. 'Chest and Triceps'
  isRestDay: boolean;
  exercises: WorkoutExerciseItem[];
  instructions?: string;
}

export interface AdvancedWorkoutPlan {
  planId: string;
  memberId?: string;
  assignedMemberName?: string;
  title: string;
  description: string;
  category: string;
  trainingObjectives?: string;
  trainingLevel?: 'Beginner' | 'Intermediate' | 'Advanced';
  coverImage?: string;
  trainerName: string;
  trainerId: string;
  exercises: WorkoutExerciseItem[];
  scheduleFrequency: string;
  scheduledDays?: string[];
  restDays?: string[];
  estimatedDuration?: string;
  startDate: string;
  endDate?: string;
  trainerInstructions?: string;
  assignmentType: 'all' | 'specific' | 'group';
  assignedMemberIds?: string[];
  assignedGroupIds?: string[];
  daySchedules?: WorkoutDaySchedule[];
  status: 'new' | 'in_progress' | 'completed' | 'draft' | 'published';
  createdAtIso: string;
}

export interface WorkoutHistoryEntry {
  entryId: string;
  completedAtIso: string;
  completedExerciseCount: number;
  totalExercises: number;
  notes?: string;
  difficultyFeedback?: 'easy' | 'moderate' | 'challenging' | 'too_hard';
}

export interface MemberWorkoutProgressRecord {
  progressId: string;
  uid: string;
  memberName?: string;
  planId: string;
  planTitle?: string;
  trainerId?: string;
  completedExerciseIds: string[];
  completedSessionsCount?: number;
  status: 'new' | 'in_progress' | 'completed';
  lastActivityIso?: string;
  sessionNotes?: string;
  difficultyFeedback?: 'easy' | 'moderate' | 'challenging' | 'too_hard';
  exerciseWeights?: Record<string, string>;
  exerciseNotes?: Record<string, string>;
  completedSets?: Record<string, number>;
  skippedExercises?: string[];
  durationSeconds?: number;
  history?: WorkoutHistoryEntry[];
  completedAtIso?: string;
  updatedAtIso: string;
}

export type MemberAccountStatus =
  | 'not_activated'
  | 'invitation_pending'
  | 'verification_pending'
  | 'active'
  | 'rejected'
  | 'suspended';
export type MemberInvitationStatus = 'not_invited' | 'sent' | 'activated' | 'expired' | 'cancelled';
export type PhysicalMemberStatus =
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'frozen'
  | 'suspended'
  | 'cancelled';
export type PhysicalMemberPaymentStatus =
  | 'not_recorded'
  | 'unpaid'
  | 'pending_verification'
  | 'partial'
  | 'verified';

export interface MemberActivationInviteRecord {
  inviteId: string;
  memberId: string;
  memberName?: string;
  phoneMasked: string;
  status: 'sent' | 'activated' | 'expired' | 'cancelled';
  expiresAtMs: number;
  expiresAtIso: string;
  createdAtIso: string;
  createdByUid: string;
  createdByName?: string;
  createdByRole?: string;
  deliveryChannel?: 'link_manual' | 'sms' | 'whatsapp_manual';
  deliveryStatus?: 'pending_manual_share' | 'sms_not_configured' | 'sent' | 'failed';
  usedAtIso?: string;
  linkedUid?: string;
  cancelledAtIso?: string;
  cancelledByUid?: string;
}

export interface PhysicalMemberRecord {
  memberId: string;
  fullName: string;
  phone: string;
  phoneE164?: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  photoURL?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  preferredGoal?: string;
  planId?: string;
  planName: string;
  membershipType?: string;
  durationLabel: string;
  startDateIso: string;
  expiryDateIso: string;
  status: PhysicalMemberStatus;
  paymentStatus?: PhysicalMemberPaymentStatus;
  paymentReference?: string;
  notes?: string;
  linkedUid?: string;
  accountStatus?: MemberAccountStatus;
  activatedAtIso?: string;
  invitationStatus?: MemberInvitationStatus;
  activeInvitationId?: string;
  invitedAtIso?: string;
  invitedByUid?: string;
  invitedByName?: string;
  createdByUid?: string;
  createdByName?: string;
  createdAtIso?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAtIso?: string;
  branchId?: string;
}

export interface MemberActivationAuditLogRecord {
  logId: string;
  memberId: string;
  action:
    | 'member_preregistered'
    | 'member_profile_updated'
    | 'member_status_updated'
    | 'member_id_generated'
    | 'self_activation_completed'
    | 'self_activation_failed'
    | 'invite_created'
    | 'invite_resent'
    | 'invite_cancelled'
    | 'invite_activated'
    | 'claim_approved';
  actorUid?: string;
  actorName?: string;
  actorRole?: string;
  targetUid?: string;
  details?: string;
  createdAtIso: string;
}

export interface MembershipClaimRequest {
  claimId: string;
  memberId: string;
  fullName: string;
  phone: string;
  email: string;
  uid: string;
  status: 'pending' | 'approved' | 'rejected' | 'needs_info';
  submittedAtIso: string;
  reviewedBy?: string;
  reviewNotes?: string;
  reviewedAtIso?: string;
}

export type ExpenseCategory =
  | 'Rent'
  | 'Electricity'
  | 'Staff salaries'
  | 'Equipment'
  | 'Maintenance'
  | 'Cleaning'
  | 'Marketing'
  | 'Other';

export interface ExpenseRecord {
  expenseId: string;
  title: string;
  category: ExpenseCategory;
  amountInr: number;
  dateIso: string;
  paymentMethod: PaymentMethodType;
  description?: string;
  receiptUrl?: string;
  linkedMovementId?: string;
  linkedInventoryItemId?: string;
  supplierName?: string;
  unitCostInr?: number;
  quantityPurchased?: number;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: string;
  createdAtIso: string;
}

export type InventoryCategory =
  | 'Gym equipment'
  | 'Accessories'
  | 'Cleaning supplies'
  | 'Maintenance supplies'
  | 'Retail products'
  | 'Other';

export type ItemCondition = 'Good' | 'Needs maintenance' | 'Under repair' | 'Unusable';

export interface InventoryItemRecord {
  itemId: string;
  name: string;
  category: InventoryCategory;
  description?: string;
  quantity: number;
  unit: string;
  minStockLevel: number;
  purchasePriceInr?: number;
  supplierInfo?: string;
  purchaseDateIso?: string;
  condition: ItemCondition;
  maintenanceNotes?: string;
  imageUrl?: string;
  lastUpdatedByName?: string;
  lastUpdatedIso: string;
  createdAtIso: string;
  branchId?: string;
}

export type InventoryMovementType = 'stock_added' | 'stock_used' | 'damaged' | 'lost' | 'adjusted';

export interface InventoryMovementRecord {
  movementId: string;
  itemId: string;
  itemName: string;
  delta: number;
  previousQuantity: number;
  newQuantity: number;
  movementType: InventoryMovementType;
  reason: string;
  linkedExpenseId?: string;
  supplierName?: string;
  unitCostInr?: number;
  purchaseDateIso?: string;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: string;
  timestampIso: string;
}

