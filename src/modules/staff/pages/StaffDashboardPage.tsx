/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  MotionAlertBanner,
  MotionButton,
  MotionPageSection,
} from '../../../components/ui/MotionPrimitives';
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
  AnnouncementAcknowledgementRecord,
  StaffTaskRecord,
  StaffTaskHistoryRecord,
  SupportRequestHistoryRecord,
  OperationalNotificationRecord,
} from '../../../types/platform';
import {
  apiManualAdjustAttendance,
  apiReviewAttendanceCorrection,
  apiStaffCheckIn,
  apiStaffCheckOut,
  apiSubmitAttendanceCorrection,
  DEFAULT_STAFF_ATTENDANCE_SETTINGS,
  evaluateDutyRecordMetrics,
  normalizeStaffAttendanceSettings,
} from '../../../lib/staffAttendanceService';
import {
  importPhysicalMembersServer,
  syncClaimLookupIndex,
} from '../../../lib/memberActivationService';
import { ManagerDashboardView } from '../components/dashboards/ManagerDashboardView';
import { OwnerDashboardView } from '../components/dashboards/OwnerDashboardView';
import { ReceptionistDashboardView } from '../components/dashboards/ReceptionistDashboardView';
import { TrainerDashboardView } from '../components/dashboards/TrainerDashboardView';
import { StaffAttendanceWorkspace } from '../components/attendance/StaffAttendanceWorkspace';
import { StaffPortalLayout } from '../components/StaffPortalLayout';
import { StaffAttendanceSection } from '../components/sections/StaffAttendanceSection';
import { StaffClassesSection } from '../components/sections/StaffClassesSection';
import { StaffAnnouncementsSection } from '../components/sections/StaffAnnouncementsSection';
import { StaffTasksSection } from '../components/sections/StaffTasksSection';
import { StaffSupportRequestsSection } from '../components/sections/StaffSupportRequestsSection';
import { StaffEnquiriesSection } from '../components/sections/StaffEnquiriesSection';
import { MembersAttendanceSubHub } from '../../../components/attendance/MembersAttendanceSubHub';
import { StaffMembersSection } from '../components/sections/StaffMembersSection';
import { StaffMemberVerificationSection } from '../components/sections/StaffMemberVerificationSection';
import { StaffMembershipsSection } from '../components/sections/StaffMembershipsSection';
import { StaffPaymentsSection } from '../components/sections/StaffPaymentsSection';
import { StaffExpensesPanel } from '../components/sections/StaffExpensesPanel';
import { StaffReportsSection } from '../components/sections/StaffReportsSection';
import {
  SettingsTabKey,
  StaffSettingsAndTeamSection,
} from '../components/sections/StaffSettingsAndTeamSection';
import { StaffTrainersSection } from '../components/sections/StaffTrainersSection';
import { StaffInventorySection } from '../components/sections/StaffInventorySection';
import { StaffWebsiteManagementSection } from '../components/sections/StaffWebsiteManagementSection';
import { FrontDeskManagementVisibilitySection } from '../components/sections/FrontDeskManagementVisibilitySection';
import {
  AddStaffAccountInput,
  StaffManagementSection,
} from '../components/sections/StaffManagementSection';
import {
  checkTaskDeadlinesClient,
  markOperationalNotificationsReadClient,
} from '../../../lib/operationsHubService';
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

// No hardcoded preview/fake records — portal displays real Firestore data only.
const PREVIEW_MEMBERS: MemberDirectoryRow[] = [];
const PREVIEW_ORDERS: MembershipOrder[] = [];
const PREVIEW_PAYMENTS: PaymentTransactionRecord[] = [];
const PREVIEW_PAYMENT_AUDITS: PaymentAuditRecord[] = [];
const PREVIEW_STAFF: StaffRoleRecord[] = [];
const PREVIEW_SALARY_PROFILES: StaffSalaryProfileRecord[] = [];
const PREVIEW_SALARY_PAYMENTS: StaffSalaryPaymentRecord[] = [];
const PREVIEW_SCHEDULE_REQUESTS: StaffScheduleChangeRequest[] = [];

const STAFF_DUTY_STORAGE_KEY = 'gymrev_staff_duty_attendance';
const STAFF_CORRECTIONS_STORAGE_KEY = 'gymrev_staff_attendance_corrections';
const STAFF_AUDIT_STORAGE_KEY = 'gymrev_staff_attendance_audit';
const STAFF_ATTENDANCE_CONFIG_STORAGE_KEY = 'gymrev_staff_attendance_config';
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
  return [];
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
  return [];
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
  return [];
}

function getInitialStaffCorrections(): StaffAttendanceCorrectionRequest[] {
  try {
    const raw = localStorage.getItem(STAFF_CORRECTIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as StaffAttendanceCorrectionRequest[];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function getInitialStaffAudit(): StaffAttendanceAuditRecord[] {
  try {
    const raw = localStorage.getItem(STAFF_AUDIT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as StaffAttendanceAuditRecord[];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function getInitialStaffAttendanceConfig(): StaffAttendanceSettingsConfig {
  try {
    const raw = localStorage.getItem(STAFF_ATTENDANCE_CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeStaffAttendanceSettings(JSON.parse(raw) as Partial<StaffAttendanceSettingsConfig>);
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_STAFF_ATTENDANCE_SETTINGS;
}

const INITIAL_PHYSICAL_MEMBERS: PhysicalMemberRecord[] = [];
const INITIAL_CLAIMS: MembershipClaimRequest[] = [];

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
  return [];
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
  const { navigate, currentSearch } = useRouter();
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
  const [membersSubTab, setMembersSubTab] = useState<
    'directory' | 'live_attendance' | 'history' | 'exceptions' | 'analytics' | 'plans' | 'verification'
  >('directory');
  const [frontDeskViewTab, setFrontDeskViewTab] = useState<
    'attendance' | 'occupancy' | 'enquiries' | 'reception_qr' | 'staff_shift' | 'audit_shift' | 'management_overview'
  >('management_overview');
  const [attendanceSubTab, setAttendanceSubTab] = useState<'checkin' | 'classes'>('checkin');
  const [financeTab, setFinanceTab] = useState<
    'transactions' | 'upi' | 'offline' | 'expenses' | 'reports' | 'audit'
  >('transactions');
  const [trainingViewTab, setTrainingViewTab] = useState<'classes' | 'trainers' | 'workouts'>(
    'classes'
  );
  const [teamViewTab, setTeamViewTab] = useState<
    'directory' | 'schedules' | 'invitations' | 'shifts' | 'salaries'
  >('directory');
  const [communicationTab, setCommunicationTab] = useState<'announcements' | 'support'>(
    'announcements'
  );
  const [personalShiftBusy, setPersonalShiftBusy] = useState(false);
  const [trainersSubTab, setTrainersSubTab] = useState<'directory' | 'workouts' | 'exercises'>('workouts');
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
  const [staffAttendanceCorrections, setStaffAttendanceCorrections] = useState<
    StaffAttendanceCorrectionRequest[]
  >(getInitialStaffCorrections);
  const [staffAttendanceAudit, setStaffAttendanceAudit] = useState<StaffAttendanceAuditRecord[]>(
    getInitialStaffAudit
  );
  const [staffAttendanceConfig, setStaffAttendanceConfig] = useState<StaffAttendanceSettingsConfig>(
    getInitialStaffAttendanceConfig
  );
  const [staffAttendanceBusy, setStaffAttendanceBusy] = useState(false);
  const [classBookings, setClassBookings] = useState<ClassBookingRecord[]>([]);
  const [scheduleSessions, setScheduleSessions] = useState<ScheduleSession[]>(
    getStoredScheduleSessions
  );
  const [staffRoles, setStaffRoles] = useState<StaffRoleRecord[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitation[]>([]);
  const [gymContent, setGymContent] = useState<GymContentRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>(getStoredAnnouncements);
  const [announcementAcknowledgements, setAnnouncementAcknowledgements] = useState<AnnouncementAcknowledgementRecord[]>([]);
  const [staffTasks, setStaffTasks] = useState<StaffTaskRecord[]>([]);
  const [staffTaskHistory, setStaffTaskHistory] = useState<StaffTaskHistoryRecord[]>([]);
  const [supportRequestHistory, setSupportRequestHistory] = useState<SupportRequestHistoryRecord[]>([]);
  const [operationalNotifications, setOperationalNotifications] = useState<OperationalNotificationRecord[]>([]);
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
  const [renewalFollowUps, setRenewalFollowUps] = useState<RenewalFollowUpRecord[]>([]);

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
    if (res.frontDeskSubTab) {
      setFrontDeskViewTab(res.frontDeskSubTab === 'enquiries' ? 'enquiries' : 'attendance');
    }
    if (res.attendanceSubTab) setAttendanceSubTab(res.attendanceSubTab);
    if (res.paymentsSubTab) {
      setFinanceTab(res.paymentsSubTab === 'expenses' ? 'expenses' : 'transactions');
    }
    if (res.trainingSubTab) {
      if (res.trainingSubTab === 'classes') {
        setTrainingViewTab('classes');
      } else {
        setTrainingViewTab(
          staffRole === 'trainer' || res.trainersSubTab === 'workouts' || res.trainersSubTab === 'exercises'
            ? 'workouts'
            : 'trainers'
        );
      }
    }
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
      if (res.frontDeskSubTab) {
        setFrontDeskViewTab(res.frontDeskSubTab === 'enquiries' ? 'enquiries' : 'attendance');
      }
      if (res.attendanceSubTab) setAttendanceSubTab(res.attendanceSubTab);
      if (res.paymentsSubTab) {
        setFinanceTab(res.paymentsSubTab === 'expenses' ? 'expenses' : 'transactions');
      }
      if (res.trainingSubTab) {
        if (res.trainingSubTab === 'classes') {
          setTrainingViewTab('classes');
        } else {
          setTrainingViewTab(
            staffRole === 'trainer' || res.trainersSubTab === 'workouts' || res.trainersSubTab === 'exercises'
              ? 'workouts'
              : 'trainers'
          );
        }
      }
      if (res.trainersSubTab) setTrainersSubTab(res.trainersSubTab);
      if (res.staffSubTab) setStaffSubTab(res.staffSubTab);
      if (res.settingsSubTab) setSettingsSubTab(res.settingsSubTab);
    }
    if (res.section !== initialSection) {
      preserveSubTabForSectionRef.current = res.section;
      const baseCanonicalRoute =
        res.section === 'dashboard' ? '/staff' : `/staff/${res.section}`;
      navigate(`${baseCanonicalRoute}${currentSearch || ''}` as Parameters<typeof navigate>[0]);
    }
  }, [initialSection, staffRole, staffPermissions, hasAssignedClasses, navigate, currentSearch]);

  // Redirect unauthenticated users ONLY if not in demo preview override
  useEffect(() => {
    if (!loading && !user && !isDemoOverride) {
      navigate('/signin');
    }
  }, [loading, user, isDemoOverride, navigate]);

  // Keep preview mode free of fake/demo records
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
    setAttendanceRecords([]);
    setExpectedPlans([]);
    setEnquiries([]);
    setAnnouncements(getStoredAnnouncements());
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
    let physicalMemberDocs: Record<string, PhysicalMemberRecord> = {};
    let pendingClaimMemberIds = new Set<string>();
    let expiringSoonWindowDays = 7;

    const rebuildDirectory = () => {
      const physicalByLinkedUid: Record<string, PhysicalMemberRecord> = {};
      Object.values(physicalMemberDocs).forEach((pm) => {
        if (pm.linkedUid) {
          physicalByLinkedUid[pm.linkedUid] = pm;
        }
      });
      const matchedPhysicalMemberIds = new Set<string>();

      const list: MemberDirectoryRow[] = Object.entries(userDocs).map(([uid, d]) => {
        const mem = membershipDocs[uid];
        const rawMemberId = d.memberId ? String(d.memberId) : undefined;
        const matchedPm =
          physicalByLinkedUid[uid] ||
          (rawMemberId ? physicalMemberDocs[rawMemberId] : undefined);
        if (matchedPm?.memberId) {
          matchedPhysicalMemberIds.add(matchedPm.memberId);
        }
        const memberId = rawMemberId || matchedPm?.memberId;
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
        const hasPendingClaim = Boolean(memberId && pendingClaimMemberIds.has(memberId));
        const resolvedAccountStatus: MemberDirectoryRow['accountStatus'] =
          hasPendingClaim && d.accountStatus !== 'active'
            ? 'verification_pending'
            : ((d.accountStatus as MemberDirectoryRow['accountStatus']) ||
              matchedPm?.accountStatus ||
              'active');
        return {
          uid,
          memberId,
          linkedUid: uid,
          isPreRegistered: false,
          accountStatus: resolvedAccountStatus,
          invitationStatus: matchedPm?.invitationStatus,
          activeInvitationId: matchedPm?.activeInvitationId,
          invitedAtIso: matchedPm?.invitedAtIso,
          invitedByName: matchedPm?.invitedByName,
          displayName: String(d.displayName || matchedPm?.fullName || 'Member'),
          email: String(d.email || matchedPm?.email || ''),
          phone: String(d.phone || matchedPm?.phone || ''),
          preferredGoal: String(d.preferredGoal || matchedPm?.preferredGoal || ''),
          profileCompleted: Boolean(d.profileCompleted),
          waiverAccepted: Boolean(d.waiverAccepted),
          membershipStatus: effectiveStatus,
          membershipType: matchedPm?.membershipType,
          paymentStatus: matchedPm?.paymentStatus,
          paymentReference: matchedPm?.paymentReference,
          notes: matchedPm?.notes,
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
          photoURL: String(d.photoURL || matchedPm?.photoURL || ''),
          joinedAtIso: createdIso || (d.joinedAtIso ? String(d.joinedAtIso) : mem?.startDateIso || ''),
          createdByName: matchedPm?.createdByName,
          updatedAtIso: matchedPm?.updatedAtIso,
          updatedByName: matchedPm?.updatedByName,
          gender: d.gender ? String(d.gender) : matchedPm?.gender,
          dateOfBirth: d.dateOfBirth ? String(d.dateOfBirth) : matchedPm?.dateOfBirth,
          address: d.address ? String(d.address) : matchedPm?.address,
          emergencyContactName: d.emergencyContactName
            ? String(d.emergencyContactName)
            : matchedPm?.emergencyContactName,
          emergencyContactPhone: d.emergencyContactPhone
            ? String(d.emergencyContactPhone)
            : matchedPm?.emergencyContactPhone,
          branchId: mem?.branchId || (d.branchId ? String(d.branchId) : matchedPm?.branchId),
        };
      });

      // Merge unlinked pre-registered members into unified directory for non-trainer staff
      if (staffRole !== 'trainer') {
        Object.values(physicalMemberDocs).forEach((pm) => {
          if (!pm?.memberId) return;
          if (pm.linkedUid && userDocs[pm.linkedUid]) return;
          if (matchedPhysicalMemberIds.has(pm.memberId)) return;

          const effectiveStatus: MemberDirectoryRow['membershipStatus'] =
            pm.status === 'frozen'
              ? 'frozen'
              : evaluateEffectiveMembershipStatus({
                  rawStatus: pm.status,
                  expiryDateIso: pm.expiryDateIso,
                  timezone: DEFAULT_GYM_TIMEZONE,
                  expiringSoonDays: expiringSoonWindowDays,
                });

          const hasPendingClaim = pendingClaimMemberIds.has(pm.memberId);
          const resolvedAccountStatus: MemberDirectoryRow['accountStatus'] =
            hasPendingClaim && pm.accountStatus !== 'active'
              ? 'verification_pending'
              : pm.accountStatus ||
                (pm.invitationStatus === 'sent' ? 'invitation_pending' : 'not_activated');

          list.push({
            uid: `pre_${pm.memberId}`,
            memberId: pm.memberId,
            linkedUid: pm.linkedUid,
            isPreRegistered: true,
            accountStatus: resolvedAccountStatus,
            invitationStatus: pm.invitationStatus,
            activeInvitationId: pm.activeInvitationId,
            invitedAtIso: pm.invitedAtIso,
            invitedByName: pm.invitedByName,
            displayName: pm.fullName || 'Pre-Registered Member',
            email: pm.email || '',
            phone: pm.phone || '',
            preferredGoal: pm.preferredGoal || '',
            profileCompleted: false,
            waiverAccepted: false,
            membershipStatus: effectiveStatus,
            membershipType: pm.membershipType,
            paymentStatus: pm.paymentStatus,
            paymentReference: pm.paymentReference,
            notes: pm.notes,
            planId: pm.planId || '',
            planName: pm.planName || 'Pre-Registered Plan',
            durationLabel: pm.durationLabel || '',
            priceDisplay: '',
            startDateIso: pm.startDateIso,
            expiryDateIso: pm.expiryDateIso,
            timezone: DEFAULT_GYM_TIMEZONE,
            photoURL: pm.photoURL || '',
            joinedAtIso: pm.createdAtIso || pm.startDateIso || '',
            createdByName: pm.createdByName,
            updatedAtIso: pm.updatedAtIso,
            updatedByName: pm.updatedByName,
            gender: pm.gender,
            dateOfBirth: pm.dateOfBirth,
            address: pm.address,
            emergencyContactName: pm.emergencyContactName,
            emergencyContactPhone: pm.emergencyContactPhone,
            branchId: pm.branchId,
          });
        });
      }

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
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, 'inventoryItems');
            } catch (err) {
              console.warn('Inventory items listener warning:', err);
            }
          }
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
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, 'inventoryMovements');
            } catch (err) {
              console.warn('Inventory movements listener warning:', err);
            }
          }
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
              const rawAction = String(d.action || 'attendance_corrected');
              const validActions = new Set([
                'attendance_corrected',
                'duplicate_attempt',
                'invalid_qr_attempt',
                'ineligible_attempt',
                'conflict_attempt',
              ]);
              rows.push({
                auditId: String(d.auditId || docSnap.id),
                recordId: String(d.recordId || ''),
                uid: String(d.uid || ''),
                memberName: String(d.memberName || ''),
                action: (validActions.has(rawAction)
                  ? rawAction
                  : 'attendance_corrected') as AttendanceAuditRecord['action'],
                previousStatus: d.previousStatus as AttendanceStatus | undefined,
                nextStatus: d.nextStatus as AttendanceStatus | undefined,
                previousMethod: d.previousMethod as AttendanceCheckInMethod | undefined,
                nextMethod: d.nextMethod as AttendanceCheckInMethod | undefined,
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
          if (staffRole === 'owner') {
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
          }
        },
        safeOnSnapError
      )
    );

    if (staffPermissions.manageStaff || staffRole === 'owner') {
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
                fullName: String(d.displayName || ''),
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
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, 'staffSalaries');
            } catch (err) {
              console.warn('Staff salaries listener warning:', err);
            }
          }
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
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, 'staffSalaryPayments');
            } catch (err) {
              console.warn('Staff salary payments listener warning:', err);
            }
          }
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
          setGymContent(remote);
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
        collection(db, 'announcementAcknowledgements'),
        (snap) => {
          const rows: AnnouncementAcknowledgementRecord[] = snap.docs.map((d) => d.data() as AnnouncementAcknowledgementRecord);
          setAnnouncementAcknowledgements(rows);
        },
        safeOnSnapError
      )
    );

    const canViewAllTasks = staffRole === 'owner' || staffPermissions.manageTasks;
    unsubs.push(
      onSnapshot(
        canViewAllTasks
          ? collection(db, 'staffTasks')
          : query(collection(db, 'staffTasks'), where('assigneeUids', 'array-contains', user.uid)),
        (snap) => {
          const rows: StaffTaskRecord[] = snap.docs.map((d) => d.data() as StaffTaskRecord);
          rows.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
          setStaffTasks(rows);
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        canViewAllTasks
          ? collection(db, 'staffTaskHistory')
          : query(collection(db, 'staffTaskHistory'), where('assigneeUids', 'array-contains', user.uid)),
        (snap) => {
          const rows: StaffTaskHistoryRecord[] = snap.docs.map((d) => d.data() as StaffTaskHistoryRecord);
          rows.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
          setStaffTaskHistory(rows);
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'supportTickets'), staffRole === 'owner' || staffPermissions.manageSupportRequests ? limit(250) : where('uid', '==', user.uid)),
        (snap) => {
          const rows: SharedSupportTicketRecord[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              ticketId: String(d.ticketId || docSnap.id),
              uid: String(d.uid || ''),
              memberName: String(d.memberName || 'Member'),
              requesterType: d.requesterType === 'staff' ? 'staff' : 'member',
              requesterRole: d.requesterRole ? String(d.requesterRole) : undefined,
              subject: String(d.subject || ''),
              category: (d.category as any) || 'General enquiry',
              description: String(d.description || ''),
              status: (d.status as any) || 'Submitted',
              staffResponse: d.staffResponse ? String(d.staffResponse) : undefined,
              internalNotes: d.internalNotes ? String(d.internalNotes) : undefined,
              decisionReason: d.decisionReason ? String(d.decisionReason) : undefined,
              additionalNote: d.additionalNote ? String(d.additionalNote) : undefined,
              assignedToUid: d.assignedToUid ? String(d.assignedToUid) : undefined,
              assignedToName: d.assignedToName ? String(d.assignedToName) : undefined,
              attachments: Array.isArray(d.attachments) ? d.attachments : [],
              createdAtIso: String(d.createdAtIso || new Date().toISOString()),
              updatedAtIso: d.updatedAtIso ? String(d.updatedAtIso) : undefined,
              closedAtIso: d.closedAtIso ? String(d.closedAtIso) : undefined,
            };
          });
          rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
          setSupportTickets(rows);
          saveStoredSupportTickets(rows);
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'supportRequestHistory'),
        (snap) => {
          const rows: SupportRequestHistoryRecord[] = snap.docs.map((d) => d.data() as SupportRequestHistoryRecord);
          rows.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
          setSupportRequestHistory(rows);
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'operationalNotifications'), where('recipientUid', '==', user.uid)),
        (snap) => {
          const rows: OperationalNotificationRecord[] = snap.docs.map((d) => d.data() as OperationalNotificationRecord);
          rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
          setOperationalNotifications(rows);
        },
        safeOnSnapError
      )
    );

    void checkTaskDeadlinesClient(user);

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

    const canViewAllStaffDuty =
      staffRole === 'owner' ||
      (staffRole === 'manager' && Boolean(staffPermissions.viewStaffAttendance));
    const canViewAllStaffCorrections =
      canViewAllStaffDuty ||
      (staffRole === 'manager' && Boolean(staffPermissions.approveStaffAttendanceCorrections));

    unsubs.push(
      onSnapshot(
        canViewAllStaffDuty
          ? collection(db, 'staffDutyAttendance')
          : query(collection(db, 'staffDutyAttendance'), where('staffId', '==', user.uid)),
        (snap) => {
          const rows: StaffDutyAttendanceRecord[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              recordId: String(d.recordId || docSnap.id),
              staffId: String(d.staffId || ''),
              staffName: String(d.staffName || 'Staff'),
              role: (d.role as StaffPortalRole) || 'receptionist',
              designation: d.designation ? String(d.designation) : undefined,
              photoURL: d.photoURL ? String(d.photoURL) : undefined,
              attendanceDateIso: d.attendanceDateIso ? String(d.attendanceDateIso) : undefined,
              clockInIso: String(d.clockInIso || new Date().toISOString()),
              clockOutIso: d.clockOutIso ? String(d.clockOutIso) : undefined,
              originalClockInIso: d.originalClockInIso ? String(d.originalClockInIso) : undefined,
              originalClockOutIso: d.originalClockOutIso ? String(d.originalClockOutIso) : undefined,
              shiftType: (d.shiftType as StaffShiftType) || 'Morning Shift (06:00 - 14:00)',
              status:
                d.status === 'completed' || d.status === 'missed_checkout'
                  ? d.status
                  : 'on_duty',
              workingMinutes: typeof d.workingMinutes === 'number' ? d.workingMinutes : undefined,
              lateMinutes: typeof d.lateMinutes === 'number' ? d.lateMinutes : undefined,
              isLate: typeof d.isLate === 'boolean' ? d.isLate : undefined,
              earlyDepartureMinutes:
                typeof d.earlyDepartureMinutes === 'number' ? d.earlyDepartureMinutes : undefined,
              isEarlyDeparture:
                typeof d.isEarlyDeparture === 'boolean' ? d.isEarlyDeparture : undefined,
              isCorrected: typeof d.isCorrected === 'boolean' ? d.isCorrected : undefined,
              correctedByUid: d.correctedByUid || d.lastCorrectedBy ? String(d.correctedByUid || d.lastCorrectedBy) : undefined,
              correctedByName: d.correctedByName || d.lastCorrectedByName ? String(d.correctedByName || d.lastCorrectedByName) : undefined,
              correctedAtIso: d.correctedAtIso || d.lastCorrectedAtIso ? String(d.correctedAtIso || d.lastCorrectedAtIso) : undefined,
              correctionReason: d.correctionReason ? String(d.correctionReason) : undefined,
              notes: d.notes ? String(d.notes) : undefined,
              verifiedMethod: (d.verifiedMethod as StaffAttendanceMethod) || 'self_portal',
              terminalLocation: d.terminalLocation ? String(d.terminalLocation) : undefined,
              branchId: d.branchId ? String(d.branchId) : undefined,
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

    unsubs.push(
      onSnapshot(
        canViewAllStaffCorrections
          ? collection(db, 'staffAttendanceCorrections')
          : query(collection(db, 'staffAttendanceCorrections'), where('staffId', '==', user.uid)),
        (snap) => {
          const rows: StaffAttendanceCorrectionRequest[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              correctionId: String(d.correctionId || docSnap.id),
              recordId: d.recordId ? String(d.recordId) : undefined,
              staffId: String(d.staffId || ''),
              staffName: String(d.staffName || 'Staff'),
              staffRole: (d.staffRole as StaffPortalRole) || 'receptionist',
              attendanceDateIso: String(d.attendanceDateIso || ''),
              requestType: (d.requestType as StaffAttendanceCorrectionType) || 'time_adjustment',
              originalClockInIso: d.originalClockInIso ? String(d.originalClockInIso) : undefined,
              originalClockOutIso: d.originalClockOutIso ? String(d.originalClockOutIso) : undefined,
              requestedClockInIso: d.requestedClockInIso ? String(d.requestedClockInIso) : undefined,
              requestedClockOutIso: d.requestedClockOutIso ? String(d.requestedClockOutIso) : undefined,
              reason: String(d.reason || ''),
              status:
                d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
              reviewedByUid: d.reviewedByUid ? String(d.reviewedByUid) : undefined,
              reviewedByName: d.reviewedByName ? String(d.reviewedByName) : undefined,
              reviewNote: d.reviewNote ? String(d.reviewNote) : undefined,
              reviewedAtIso: d.reviewedAtIso ? String(d.reviewedAtIso) : undefined,
              createdAtIso: String(d.createdAtIso || new Date().toISOString()),
              updatedAtIso: String(d.updatedAtIso || d.createdAtIso || new Date().toISOString()),
              branchId: d.branchId ? String(d.branchId) : undefined,
            };
          });
          rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
          setStaffAttendanceCorrections(rows);
          try {
            localStorage.setItem(STAFF_CORRECTIONS_STORAGE_KEY, JSON.stringify(rows));
          } catch {
            // Ignore storage errors
          }
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        canViewAllStaffCorrections
          ? collection(db, 'staffAttendanceAudit')
          : query(collection(db, 'staffAttendanceAudit'), where('staffId', '==', user.uid)),
        (snap) => {
          const rows: StaffAttendanceAuditRecord[] = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              auditId: String(d.auditId || docSnap.id),
              recordId: d.recordId ? String(d.recordId) : undefined,
              correctionId: d.correctionId ? String(d.correctionId) : undefined,
              staffId: String(d.staffId || ''),
              staffName: String(d.staffName || 'Staff'),
              action: d.action || 'check_in',
              performedByUid: String(d.performedByUid || d.actorUid || ''),
              performedByName: String(d.performedByName || d.actorName || 'System'),
              performedByRole: ((d.performedByRole || d.actorRole) as StaffPortalRole) || 'receptionist',
              beforeStatus: d.beforeStatus || d.previousStatus,
              afterStatus: d.afterStatus || d.newStatus,
              beforeClockInIso:
                d.beforeClockInIso || d.previousClockInIso
                  ? String(d.beforeClockInIso || d.previousClockInIso)
                  : undefined,
              afterClockInIso:
                d.afterClockInIso || d.newClockInIso
                  ? String(d.afterClockInIso || d.newClockInIso)
                  : undefined,
              beforeClockOutIso:
                d.beforeClockOutIso || d.previousClockOutIso
                  ? String(d.beforeClockOutIso || d.previousClockOutIso)
                  : undefined,
              afterClockOutIso:
                d.afterClockOutIso || d.newClockOutIso
                  ? String(d.afterClockOutIso || d.newClockOutIso)
                  : undefined,
              reason: d.reason ? String(d.reason) : undefined,
              createdAtIso: String(d.createdAtIso || new Date().toISOString()),
            };
          });
          rows.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
          setStaffAttendanceAudit(rows);
          try {
            localStorage.setItem(STAFF_AUDIT_STORAGE_KEY, JSON.stringify(rows));
          } catch {
            // Ignore storage errors
          }
        },
        safeOnSnapError
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'gymSettings', 'staffAttendanceConfig'),
        (snap) => {
          if (!snap.exists()) return;
          const normalized = normalizeStaffAttendanceSettings(
            snap.data() as Partial<StaffAttendanceSettingsConfig>
          );
          setStaffAttendanceConfig(normalized);
          try {
            localStorage.setItem(
              STAFF_ATTENDANCE_CONFIG_STORAGE_KEY,
              JSON.stringify(normalized)
            );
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
      staffRole !== 'trainer' &&
      (staffRole === 'owner' ||
        staffRole === 'receptionist' ||
        staffPermissions.preRegisterMembers ||
        staffPermissions.verifyPayments ||
        staffPermissions.editMembers ||
        staffPermissions.manageMemberships)
    ) {
      unsubs.push(
        onSnapshot(
          collection(db, 'physicalMembers'),
          (snap) => {
            const rows = snap.docs.map((d) => d.data() as PhysicalMemberRecord);
            setPhysicalMembers(rows);
            const nextMap: Record<string, PhysicalMemberRecord> = {};
            rows.forEach((r) => {
              if (r.memberId) nextMap[r.memberId] = r;
            });
            physicalMemberDocs = nextMap;
            rebuildDirectory();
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
            const rows = snap.docs.map((d) => d.data() as MembershipClaimRequest);
            rows.sort((a, b) => b.submittedAtIso.localeCompare(a.submittedAtIso));
            setMembershipClaims(rows);
            pendingClaimMemberIds = new Set(
              rows.filter((c) => c.status === 'pending' && c.memberId).map((c) => c.memberId)
            );
            rebuildDirectory();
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
    staffPermissions.preRegisterMembers,
    staffPermissions.editMembers,
    staffPermissions.manageMemberships,
    staffPermissions.viewAttendance,
    staffPermissions.viewStaffAttendance,
    staffPermissions.approveStaffAttendanceCorrections,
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
      const syncableMembers = members.filter((m) => !m.isPreRegistered);
      if (syncableMembers.length > 0) {
        const res = await syncMembershipsWithServer(
          syncableMembers.map((m) => ({
            uid: m.uid,
            memberName: m.displayName,
            memberEmail: m.email,
            planId: m.planId,
            planName: m.planName,
            durationLabel: m.durationLabel,
            priceDisplay: m.priceDisplay,
            status: m.membershipStatus === 'frozen' ? 'suspended' : m.membershipStatus,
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
    if (!isAuthorized || staffRole !== 'owner' || staffRoles.length === 0) return;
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
    staffRole,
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

    operationalNotifications
      .filter((n) => !n.read)
      .forEach((n) => {
        items.push({
          id: `ops_notif_${n.notificationId}`,
          notificationId: n.notificationId,
          sourceId: n.sourceId,
          read: n.read,
          title: n.title,
          detail: n.detail,
          category: n.sourceType === 'announcement' ? 'announcement' : n.sourceType === 'task' ? 'task' : 'support',
          priority: n.priority,
          timestampLabel: n.createdAtIso ? new Date(n.createdAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'New',
          targetSection: n.targetSection as StaffPortalSection,
        });
      });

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
      <section className="min-h-screen bg-[#0A0A0A] flex items-center justify-center px-4">
        <div className="h-8 w-8 rounded-full border-2 border-[#303030] border-t-[#DC2626] animate-spin" />
      </section>
    );
  }

  if (!isAuthorized) {
    return (
      <section className="min-h-screen bg-[#0A0A0A] py-16 px-4 flex items-center justify-center">
        <div className="w-full max-w-md rounded-xl border border-[#303030] bg-[#181818] p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#303030] bg-[#101010] text-[#EF4444]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
            Staff Portal Restricted
          </h1>
          <p className="text-xs leading-relaxed text-[#A3A3A3]">
            Access to the GYM REVOLUTION Staff Portal is restricted to verified Owner, Manager, Receptionist, and Trainer accounts.
          </p>
          <button
            type="button"
            onClick={() => navigate(role === 'member' ? '/member' : '/')}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#DC2626] px-6 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#EF4444] transition-colors cursor-pointer"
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
    notes?: string,
    qrMeta?: {
      verifiedMethod: 'staff_qr_scan' | 'manual_terminal';
      qrToken?: string;
      presenceCode?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    const isSelfToggle = staff.uid === resolvedStaffUid;
    if (!isSelfToggle && !staffPermissions.viewAttendance && !staffPermissions.manageStaff) {
      const msg = 'Your role does not currently have permission to clock other staff shifts.';
      showError(msg);
      return { ok: false, error: msg };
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
      verifiedMethod: qrMeta?.verifiedMethod || (isSelfToggle ? 'staff_qr_scan' : 'manual_terminal'),
      qrToken: qrMeta?.qrToken,
      presenceCode: qrMeta?.presenceCode,
      actorName: profile?.displayName || user?.displayName || staff.displayName,
      actorUid: currentPreviewUid,
      actorRole: staffRole,
    });

    if (!punchRes.success || !punchRes.record) {
      const msg = punchRes.error || 'Unable to clock staff shift.';
      showError(msg);
      return { ok: false, error: msg };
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
    return { ok: true };
  };

  const handleStaffSelfCheckIn = async (input?: {
    notes?: string;
    verifiedMethod?: 'staff_qr_scan' | 'manual_terminal';
    qrToken?: string;
    presenceCode?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const existingActive = hasActiveShiftCheckIn(resolvedStaffUid, staffDutyRecords);
    if (existingActive) {
      const msg = 'You are already checked in for an active shift today.';
      showError(msg);
      return { ok: false, error: msg };
    }
    const matchingStaff: StaffRoleRecord = staffRoles.find((s) => s.uid === resolvedStaffUid) || {
      uid: resolvedStaffUid,
      displayName:
        profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`,
      role: staffRole,
      email: user?.email || '',
      active: true,
    };
    const method: 'staff_qr_scan' | 'manual_terminal' =
      input?.verifiedMethod === 'staff_qr_scan' && input?.qrToken?.trim()
        ? 'staff_qr_scan'
        : 'manual_terminal';
    return handleManualStaffClockToggle(
      matchingStaff,
      'Morning Shift (06:00 - 14:00)' as StaffShiftType,
      input?.notes || (method === 'staff_qr_scan' ? 'Self QR check-in' : 'Self check-in'),
      {
        verifiedMethod: method,
        qrToken: method === 'staff_qr_scan' ? input?.qrToken : undefined,
        presenceCode: method === 'staff_qr_scan' ? input?.presenceCode : undefined,
      }
    );
  };

  const handleStaffSelfCheckOut = async (input?: {
    verifiedMethod?: 'staff_qr_scan' | 'manual_terminal';
    qrToken?: string;
    presenceCode?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const myTodayRecord = staffDutyRecords.find(
      (r) => r.staffId === resolvedStaffUid && isTodayIso(r.clockInIso) && r.status === 'on_duty'
    );
    if (!myTodayRecord) {
      const msg = 'No active check-in found for today.';
      showError(msg);
      return { ok: false, error: msg };
    }
    const matchingStaff: StaffRoleRecord = staffRoles.find((s) => s.uid === resolvedStaffUid) || {
      uid: resolvedStaffUid,
      displayName:
        profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`,
      role: staffRole,
      email: user?.email || '',
      active: true,
    };
    const method: 'staff_qr_scan' | 'manual_terminal' =
      input?.verifiedMethod === 'staff_qr_scan' && input?.qrToken?.trim()
        ? 'staff_qr_scan'
        : 'manual_terminal';
    const res = await handleManualStaffClockToggle(
      matchingStaff,
      'Morning Shift (06:00 - 14:00)' as StaffShiftType,
      method === 'staff_qr_scan' ? 'Self QR check-out' : 'Self check-out',
      {
        verifiedMethod: method,
        qrToken: method === 'staff_qr_scan' ? input?.qrToken : undefined,
        presenceCode: method === 'staff_qr_scan' ? input?.presenceCode : undefined,
      }
    );
    if (res.ok) {
      showStatus('Successfully checked out for today.');
    }
    return res;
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
    if (member.isPreRegistered) {
      showError(
        `${member.displayName} is pre-registered (${member.memberId || 'offline profile'}). Attendance check-in becomes available once their online account is activated.`
      );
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

  const handleUpdateSupportTicket = async (
    ticket: SharedSupportTicketRecord,
    nextStatus: SharedSupportTicketRecord['status'],
    staffResponse: string
  ): Promise<boolean> => {
    const canUpdate =
      staffRole !== 'trainer' &&
      (staffRole === 'owner' || staffPermissions.editMembers || staffRole === 'receptionist');
    if (!canUpdate) {
      showError('Your role does not have permission to update support tickets.');
      return false;
    }
    const cleanResponse = staffResponse.trim().slice(0, 2000);
    if (!hasLiveBackendStaff) {
      setSupportTickets((prev) => {
        const next = prev.map((t) =>
          t.ticketId === ticket.ticketId
            ? { ...t, status: nextStatus, staffResponse: cleanResponse }
            : t
        );
        saveStoredSupportTickets(next);
        return next;
      });
      showStatus('Support ticket updated in preview.');
      return true;
    }
    if (!isVerifiedUser) {
      showError('Please verify your email address before updating support tickets.');
      return false;
    }
    try {
      await updateDoc(doc(db, 'supportTickets', ticket.ticketId), {
        status: nextStatus,
        staffResponse: cleanResponse,
        updatedAt: serverTimestamp(),
      });
      setSupportTickets((prev) => {
        const next = prev.map((t) =>
          t.ticketId === ticket.ticketId
            ? { ...t, status: nextStatus, staffResponse: cleanResponse }
            : t
        );
        saveStoredSupportTickets(next);
        return next;
      });
      showStatus(`Ticket "${ticket.subject}" updated to ${nextStatus}.`);
      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      showError(
        code === 'permission-denied'
          ? 'Firestore denied updating this ticket. Check your role permissions and email verification.'
          : 'Unable to save support ticket update.'
      );
      return false;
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
      pm.memberId === claim.memberId
        ? {
            ...pm,
            linkedUid: claim.uid,
            accountStatus: 'active' as const,
            activatedAtIso: reviewedAtIso,
            invitationStatus: pm.activeInvitationId ? ('activated' as const) : pm.invitationStatus,
          }
        : pm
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
            accountStatus: 'active',
            activatedAtIso: reviewedAtIso,
            invitationStatus: physicalMatch.activeInvitationId
              ? 'activated'
              : physicalMatch.invitationStatus,
            updatedAtIso: reviewedAtIso,
            updatedByName: currentStaffDisplayName || staffRole,
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
      }
      if (claim.uid && !claim.uid.startsWith('unauth_') && !claim.uid.startsWith('user_demo_')) {
        await setDoc(
          doc(db, 'users', claim.uid),
          stripUndefined({
            memberId: claim.memberId,
            accountStatus: 'active',
            activatedAtIso: reviewedAtIso,
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );

        const memRef = doc(db, 'memberships', claim.uid);
        const memSnap = await getDoc(memRef);
        const windowDates = calculateRenewalWindowClient({
          planId: physicalMatch?.planId || 'physical-claim',
          durationLabel: physicalMatch?.durationLabel || '12 Months',
          timezone: DEFAULT_GYM_TIMEZONE,
        });
        const startDateIso = physicalMatch?.startDateIso || windowDates.startDateIso;
        const expiryDateIso = physicalMatch?.expiryDateIso || windowDates.expiryDateIso;
        const expiryAtMs = expiryDateIso
          ? new Date(`${expiryDateIso}T23:59:59`).getTime()
          : windowDates.expiryAtMs;
        const resolvedPlanId = physicalMatch?.planId || 'physical-claim';
        const resolvedPlanName = physicalMatch?.planName || 'Offline Membership Transfer';
        const resolvedDuration = physicalMatch?.durationLabel || 'Active Term';
        const resolvedStatus: MembershipLifecycleStatus =
          physicalMatch?.status === 'frozen'
            ? 'suspended'
            : physicalMatch?.status === 'suspended' ||
              physicalMatch?.status === 'cancelled' ||
              physicalMatch?.status === 'expired'
            ? physicalMatch.status
            : evaluateEffectiveMembershipStatus({
                rawStatus: physicalMatch?.status || 'active',
                expiryDateIso,
                expiryAtMs,
                timezone: DEFAULT_GYM_TIMEZONE,
              });

        if (memSnap.exists()) {
          await updateDoc(memRef, {
            planId: resolvedPlanId,
            planName: resolvedPlanName,
            durationLabel: resolvedDuration,
            priceDisplay: 'Verified Offline',
            status: resolvedStatus,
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
            planId: resolvedPlanId,
            planName: resolvedPlanName,
            durationLabel: resolvedDuration,
            priceDisplay: 'Verified Offline',
            status: resolvedStatus,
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
            memberName: physicalMatch?.fullName || claim.fullName,
            planId: resolvedPlanId,
            planName: resolvedPlanName,
            durationLabel: resolvedDuration,
            priceDisplay: 'Verified Offline',
            status: resolvedStatus,
            startDateIso,
            expiryDateIso,
            expiryAtMs,
            timezone: DEFAULT_GYM_TIMEZONE,
          },
        ]).then((res) => {
          if (res) setLifecycleState(res);
        });
        void syncClaimLookupIndex({
          memberId: claim.memberId,
          phone: physicalMatch?.phone || claim.phone,
          linkedUid: claim.uid,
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

  const handleSavePreRegisteredMember = async (
    rec: PhysicalMemberRecord,
    mode: 'create' | 'edit' = 'create'
  ) => {
    const next = [rec, ...physicalMembers.filter((m) => m.memberId !== rec.memberId)];
    setPhysicalMembers(next);
    try {
      localStorage.setItem(PHYSICAL_MEMBERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }

    const effectiveStatus: MemberDirectoryRow['membershipStatus'] =
      rec.status === 'frozen'
        ? 'frozen'
        : evaluateEffectiveMembershipStatus({
            rawStatus: rec.status,
            expiryDateIso: rec.expiryDateIso,
            timezone: DEFAULT_GYM_TIMEZONE,
          });
    const rowUid = rec.linkedUid || `pre_${rec.memberId}`;
    setMembers((prev) => {
      const updatedRow: MemberDirectoryRow = {
        uid: rowUid,
        memberId: rec.memberId,
        linkedUid: rec.linkedUid,
        isPreRegistered: !rec.linkedUid,
        accountStatus: rec.accountStatus || 'not_activated',
        invitationStatus: rec.invitationStatus,
        activeInvitationId: rec.activeInvitationId,
        invitedAtIso: rec.invitedAtIso,
        invitedByName: rec.invitedByName,
        displayName: rec.fullName,
        email: rec.email || '',
        phone: rec.phone || '',
        preferredGoal: rec.preferredGoal || '',
        profileCompleted: Boolean(rec.linkedUid),
        waiverAccepted: Boolean(rec.linkedUid),
        membershipStatus: effectiveStatus,
        membershipType: rec.membershipType,
        paymentStatus: rec.paymentStatus,
        paymentReference: rec.paymentReference,
        notes: rec.notes,
        planId: rec.planId || '',
        planName: rec.planName,
        durationLabel: rec.durationLabel || '',
        priceDisplay: '',
        startDateIso: rec.startDateIso,
        expiryDateIso: rec.expiryDateIso,
        timezone: DEFAULT_GYM_TIMEZONE,
        photoURL: rec.photoURL || '',
        joinedAtIso: rec.createdAtIso || rec.startDateIso || '',
        createdByName: rec.createdByName,
        updatedAtIso: rec.updatedAtIso,
        updatedByName: rec.updatedByName,
        gender: rec.gender,
        dateOfBirth: rec.dateOfBirth,
        address: rec.address,
        emergencyContactName: rec.emergencyContactName,
        emergencyContactPhone: rec.emergencyContactPhone,
        branchId: rec.branchId,
      };
      const exists = prev.some((m) => m.uid === rowUid || m.memberId === rec.memberId);
      const nextList = exists
        ? prev.map((m) => (m.uid === rowUid || m.memberId === rec.memberId ? { ...m, ...updatedRow } : m))
        : [updatedRow, ...prev];
      return nextList.sort((a, b) => a.displayName.localeCompare(b.displayName));
    });

    if (mode === 'create') {
      showStatus(
        `Member profile created successfully. Gym Member ID: ${rec.memberId}. Online account: Not Activated.`
      );
    } else {
      showStatus(`Updated pre-registered member profile ${rec.memberId} (${rec.fullName}).`);
    }
  };

  const handleAddPhysicalMember = async (rec: PhysicalMemberRecord) => {
    await handleSavePreRegisteredMember(rec, 'create');
  };

  const handleImportPhysicalMembers = async (records: PhysicalMemberRecord[]) => {
    if (staffRole !== 'owner' && !staffPermissions.preRegisterMembers) {
      showError('Only Owner or authorized Manager roles can import pre-registered members.');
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
      const res = await importPhysicalMembersServer({
        actorName: staffRole,
        rows: records,
      });
      if (!res.success || !res.imported) {
        showError(res.error || 'Unable to import physical member records.');
        return;
      }
      const nextMerged = [
        ...res.imported,
        ...physicalMembers.filter(
          (existing) => !res.imported!.some((r) => r.memberId === existing.memberId)
        ),
      ];
      setPhysicalMembers(nextMerged);
      showStatus(
        `Imported ${res.imported.length} physical member records${
          res.skipped ? ` (${res.skipped} skipped)` : ''
        }.`
      );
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

    if (staffRole === 'owner') {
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
    }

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

  const persistStaffAttendanceCorrections = (
    updater: (
      prev: StaffAttendanceCorrectionRequest[]
    ) => StaffAttendanceCorrectionRequest[]
  ) => {
    setStaffAttendanceCorrections((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STAFF_CORRECTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const persistStaffAttendanceAudit = (
    updater: (prev: StaffAttendanceAuditRecord[]) => StaffAttendanceAuditRecord[]
  ) => {
    setStaffAttendanceAudit((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STAFF_AUDIT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleV2StaffCheckIn = async (input: {
    targetStaffUid?: string;
    targetStaffName?: string;
    targetStaffRole?: StaffPortalRole;
    shiftType?: string;
    notes?: string;
    method?: StaffAttendanceMethod;
    qrToken?: string;
    presenceCode?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    const targetUid = input.targetStaffUid || resolvedStaffUid;
    const targetStaffRow = staffRoles.find((s) => s.uid === targetUid);
    const targetName = input.targetStaffName || targetStaffRow?.displayName || actorName;
    const targetRole: StaffPortalRole =
      input.targetStaffRole ||
      (targetStaffRow?.role === 'owner' || targetStaffRow?.role === 'admin'
        ? 'owner'
        : targetStaffRow?.role === 'manager'
        ? 'manager'
        : targetStaffRow?.role === 'receptionist'
        ? 'receptionist'
        : staffRole);
    const method: StaffAttendanceMethod = input.method || 'self_portal';

    if (!staffAttendanceConfig.permittedMethods.includes(method === 'staff_qr_scan' ? 'qr_common' : method === 'manual_terminal' ? 'desk_manual' : (method as 'qr_common' | 'self_portal' | 'desk_manual'))) {
      const msg = 'This attendance check-in method is disabled by the Club Owner.';
      showError(msg);
      return { success: false, error: msg };
    }

    setStaffAttendanceBusy(true);
    try {
      if (hasLiveBackendStaff && user) {
        const res = await apiStaffCheckIn({
          staffUid: targetUid,
          staffName: targetName,
          staffRole: targetRole,
          designation: targetStaffRow?.specialty,
          photoURL: targetStaffRow?.photoURL,
          shiftType: input.shiftType,
          notes: input.notes,
          verifiedMethod: method,
          qrToken: input.qrToken,
          presenceCode: input.presenceCode,
          actorName,
          branchId: activeWriteBranchId,
        });
        if (!res.success || !res.record) {
          const msg = res.error || 'Unable to complete staff check-in.';
          showError(msg);
          return { success: false, error: msg };
        }
        persistStaffDutyRecords((prev) => [
          res.record!,
          ...prev.filter((r) => r.recordId !== res.record!.recordId),
        ]);
        if (res.auditRecord) {
          persistStaffAttendanceAudit((prev) => [
            res.auditRecord!,
            ...prev.filter((a) => a.auditId !== res.auditRecord!.auditId),
          ]);
        }
        return { success: true };
      }

      // Demo Preview local persistence fallback
      const existingOpen = staffDutyRecords.find(
        (r) => r.staffId === targetUid && r.status === 'on_duty'
      );
      if (existingOpen) {
        const msg = `${targetName} is already checked in (since ${existingOpen.clockInIso.slice(
          11,
          16
        )}). Check out first before checking in again.`;
        showError(msg);
        return { success: false, error: msg };
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const todayIso = formatIsoDateInTimezoneClient(nowMs, DEFAULT_GYM_TIMEZONE);
      const record: StaffDutyAttendanceRecord = {
        recordId: `sd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        staffId: targetUid,
        staffName: targetName,
        role: targetRole,
        designation: targetStaffRow?.specialty,
        photoURL: targetStaffRow?.photoURL,
        attendanceDateIso: todayIso,
        clockInIso: nowIso,
        originalClockInIso: nowIso,
        shiftType: (input.shiftType as StaffShiftType) || 'Morning Shift (06:00 - 14:00)',
        status: 'on_duty',
        notes: input.notes,
        verifiedMethod: method,
        terminalLocation: 'Gym Revolution Staff Portal',
        branchId: activeWriteBranchId,
      };
      const m = evaluateDutyRecordMetrics(
        record,
        staffAttendanceConfig,
        nowMs,
        DEFAULT_GYM_TIMEZONE
      );
      record.isLate = m.isLate;
      record.lateMinutes = m.lateMinutes;

      const audit: StaffAttendanceAuditRecord = {
        auditId: `saud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        recordId: record.recordId,
        staffId: targetUid,
        staffName: targetName,
        action: method === 'qr_common' ? 'qr_check_in' : 'check_in',
        performedByUid: resolvedStaffUid,
        performedByName: actorName,
        performedByRole: staffRole,
        afterStatus: 'on_duty',
        afterClockInIso: nowIso,
        reason: input.notes || 'Preview shift check-in',
        createdAtIso: nowIso,
      };

      persistStaffDutyRecords((prev) => [record, ...prev]);
      persistStaffAttendanceAudit((prev) => [audit, ...prev]);
      return { success: true };
    } finally {
      setStaffAttendanceBusy(false);
    }
  };

  const handleV2StaffCheckOut = async (input: {
    targetStaffUid?: string;
    recordId?: string;
    notes?: string;
    method?: StaffAttendanceMethod;
    qrToken?: string;
    presenceCode?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    const targetUid = input.targetStaffUid || resolvedStaffUid;
    const method: StaffAttendanceMethod = input.method || 'self_portal';

    setStaffAttendanceBusy(true);
    try {
      if (hasLiveBackendStaff && user) {
        const res = await apiStaffCheckOut({
          staffUid: targetUid,
          recordId: input.recordId,
          notes: input.notes,
          verifiedMethod: method,
          qrToken: input.qrToken,
          presenceCode: input.presenceCode,
          actorName,
        });
        if (!res.success || !res.record) {
          const msg = res.error || 'No active check-in found to check out.';
          showError(msg);
          return { success: false, error: msg };
        }
        persistStaffDutyRecords((prev) => [
          res.record!,
          ...prev.filter((r) => r.recordId !== res.record!.recordId),
        ]);
        if (res.auditRecord) {
          persistStaffAttendanceAudit((prev) => [
            res.auditRecord!,
            ...prev.filter((a) => a.auditId !== res.auditRecord!.auditId),
          ]);
        }
        return { success: true };
      }

      const openRecord = input.recordId
        ? staffDutyRecords.find((r) => r.recordId === input.recordId)
        : staffDutyRecords.find((r) => r.staffId === targetUid && r.status === 'on_duty');

      if (!openRecord || openRecord.status !== 'on_duty') {
        const msg = 'No active check-in found. Staff must check in before checking out.';
        showError(msg);
        return { success: false, error: msg };
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const inMs = Date.parse(openRecord.clockInIso);
      const workingMinutes = Number.isFinite(inMs)
        ? Math.max(0, Math.round((nowMs - inMs) / 60_000))
        : 0;
      const shortfall = staffAttendanceConfig.expectedWorkingMinutes - workingMinutes;
      const updated: StaffDutyAttendanceRecord = {
        ...openRecord,
        status: 'completed',
        clockOutIso: nowIso,
        originalClockOutIso: openRecord.originalClockOutIso || nowIso,
        workingMinutes,
        earlyDepartureMinutes: shortfall > 0 ? shortfall : 0,
        isEarlyDeparture: shortfall > 15,
        notes: input.notes || openRecord.notes,
      };
      const audit: StaffAttendanceAuditRecord = {
        auditId: `saud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        recordId: updated.recordId,
        staffId: updated.staffId,
        staffName: updated.staffName,
        action: method === 'qr_common' ? 'qr_check_out' : 'check_out',
        performedByUid: resolvedStaffUid,
        performedByName: actorName,
        performedByRole: staffRole,
        beforeStatus: 'on_duty',
        afterStatus: 'completed',
        afterClockOutIso: nowIso,
        reason: input.notes || 'Preview shift check-out',
        createdAtIso: nowIso,
      };
      persistStaffDutyRecords((prev) =>
        prev.map((r) => (r.recordId === updated.recordId ? updated : r))
      );
      persistStaffAttendanceAudit((prev) => [audit, ...prev]);
      return { success: true };
    } finally {
      setStaffAttendanceBusy(false);
    }
  };

  const handleV2SubmitCorrection = async (input: {
    recordId?: string;
    attendanceDateIso: string;
    requestType: StaffAttendanceCorrectionType;
    requestedClockInIso?: string;
    requestedClockOutIso?: string;
    reason: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    setStaffAttendanceBusy(true);
    try {
      if (hasLiveBackendStaff && user) {
        const res = await apiSubmitAttendanceCorrection({
          staffName: actorName,
          recordId: input.recordId,
          attendanceDateIso: input.attendanceDateIso,
          requestType: input.requestType,
          requestedClockInIso: input.requestedClockInIso,
          requestedClockOutIso: input.requestedClockOutIso,
          reason: input.reason,
          branchId: activeWriteBranchId,
        });
        if (!res.success || !res.correction) {
          const msg = res.error || 'Unable to submit correction request.';
          showError(msg);
          return { success: false, error: msg };
        }
        persistStaffAttendanceCorrections((prev) => [
          res.correction!,
          ...prev.filter((c) => c.correctionId !== res.correction!.correctionId),
        ]);
        if (res.auditRecord) {
          persistStaffAttendanceAudit((prev) => [
            res.auditRecord!,
            ...prev.filter((a) => a.auditId !== res.auditRecord!.auditId),
          ]);
        }
        return { success: true };
      }

      const nowIso = new Date().toISOString();
      const linked = input.recordId
        ? staffDutyRecords.find((r) => r.recordId === input.recordId)
        : undefined;
      const correction: StaffAttendanceCorrectionRequest = {
        correctionId: `corr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        recordId: input.recordId,
        staffId: resolvedStaffUid,
        staffName: actorName,
        staffRole,
        attendanceDateIso: input.attendanceDateIso,
        requestType: input.requestType,
        originalClockInIso: linked?.originalClockInIso || linked?.clockInIso,
        originalClockOutIso: linked?.originalClockOutIso || linked?.clockOutIso,
        requestedClockInIso: input.requestedClockInIso,
        requestedClockOutIso: input.requestedClockOutIso,
        reason: input.reason,
        status: 'pending',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      const audit: StaffAttendanceAuditRecord = {
        auditId: `saud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        recordId: input.recordId,
        correctionId: correction.correctionId,
        staffId: resolvedStaffUid,
        staffName: actorName,
        action: 'correction_requested',
        performedByUid: resolvedStaffUid,
        performedByName: actorName,
        performedByRole: staffRole,
        reason: input.reason,
        createdAtIso: nowIso,
      };
      persistStaffAttendanceCorrections((prev) => [correction, ...prev]);
      persistStaffAttendanceAudit((prev) => [audit, ...prev]);
      return { success: true };
    } finally {
      setStaffAttendanceBusy(false);
    }
  };

  const handleV2ReviewCorrection = async (input: {
    correctionId: string;
    decision: 'approved' | 'rejected';
    reviewNote?: string;
    overrideClockInIso?: string;
    overrideClockOutIso?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    setStaffAttendanceBusy(true);
    try {
      if (hasLiveBackendStaff && user) {
        const res = await apiReviewAttendanceCorrection({
          correctionId: input.correctionId,
          decision: input.decision,
          reviewNote: input.reviewNote,
          overrideClockInIso: input.overrideClockInIso,
          overrideClockOutIso: input.overrideClockOutIso,
          actorName,
        });
        if (!res.success) {
          const msg = res.error || 'Unable to process correction review.';
          showError(msg);
          return { success: false, error: msg };
        }
        persistStaffAttendanceCorrections((prev) =>
          prev.map((c) =>
            c.correctionId === input.correctionId
              ? {
                  ...c,
                  status: input.decision,
                  reviewedByUid: user.uid,
                  reviewedByName: actorName,
                  reviewNote: input.reviewNote,
                  reviewedAtIso: new Date().toISOString(),
                }
              : c
          )
        );
        if (res.record) {
          persistStaffDutyRecords((prev) => [
            res.record!,
            ...prev.filter((r) => r.recordId !== res.record!.recordId),
          ]);
        }
        if (res.auditRecord) {
          persistStaffAttendanceAudit((prev) => [
            res.auditRecord!,
            ...prev.filter((a) => a.auditId !== res.auditRecord!.auditId),
          ]);
        }
        return { success: true };
      }

      const targetCorr = staffAttendanceCorrections.find(
        (c) => c.correctionId === input.correctionId
      );
      if (!targetCorr || targetCorr.status !== 'pending') {
        return { success: false, error: 'Correction request not found or already decided.' };
      }
      const nowIso = new Date().toISOString();
      persistStaffAttendanceCorrections((prev) =>
        prev.map((c) =>
          c.correctionId === input.correctionId
            ? {
                ...c,
                status: input.decision,
                reviewedByUid: resolvedStaffUid,
                reviewedByName: actorName,
                reviewNote: input.reviewNote,
                reviewedAtIso: nowIso,
                updatedAtIso: nowIso,
              }
            : c
        )
      );

      let updatedRec: StaffDutyAttendanceRecord | undefined;
      if (input.decision === 'approved') {
        const existingRec = targetCorr.recordId
          ? staffDutyRecords.find((r) => r.recordId === targetCorr.recordId)
          : staffDutyRecords.find(
              (r) =>
                r.staffId === targetCorr.staffId &&
                r.attendanceDateIso === targetCorr.attendanceDateIso
            );
        const finalIn =
          input.overrideClockInIso ||
          targetCorr.requestedClockInIso ||
          existingRec?.clockInIso ||
          `${targetCorr.attendanceDateIso}T06:00:00.000Z`;
        const finalOut =
          input.overrideClockOutIso ||
          targetCorr.requestedClockOutIso ||
          existingRec?.clockOutIso;
        const workingMinutes =
          finalOut && Date.parse(finalOut) >= Date.parse(finalIn)
            ? Math.round((Date.parse(finalOut) - Date.parse(finalIn)) / 60_000)
            : existingRec?.workingMinutes;

        updatedRec = {
          recordId: existingRec?.recordId || `sd_${Date.now().toString(36)}`,
          staffId: targetCorr.staffId,
          staffName: targetCorr.staffName,
          role: targetCorr.staffRole,
          attendanceDateIso: targetCorr.attendanceDateIso,
          clockInIso: finalIn,
          clockOutIso: finalOut,
          originalClockInIso: existingRec?.originalClockInIso || existingRec?.clockInIso,
          originalClockOutIso: existingRec?.originalClockOutIso || existingRec?.clockOutIso,
          shiftType: existingRec?.shiftType || 'Morning Shift (06:00 - 14:00)',
          status: finalOut ? 'completed' : existingRec?.status || 'on_duty',
          workingMinutes,
          isCorrected: true,
          correctedByUid: resolvedStaffUid,
          correctedByName: actorName,
          correctedAtIso: nowIso,
          correctionReason: input.reviewNote || targetCorr.reason,
          notes: existingRec?.notes || targetCorr.reason,
          verifiedMethod: existingRec?.verifiedMethod || 'owner_override',
        };
        persistStaffDutyRecords((prev) => [
          updatedRec!,
          ...prev.filter((r) => r.recordId !== updatedRec!.recordId),
        ]);
      }

      const audit: StaffAttendanceAuditRecord = {
        auditId: `saud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        recordId: updatedRec?.recordId || targetCorr.recordId,
        correctionId: targetCorr.correctionId,
        staffId: targetCorr.staffId,
        staffName: targetCorr.staffName,
        action: input.decision === 'approved' ? 'correction_approved' : 'correction_rejected',
        performedByUid: resolvedStaffUid,
        performedByName: actorName,
        performedByRole: staffRole,
        afterClockInIso: updatedRec?.clockInIso,
        afterClockOutIso: updatedRec?.clockOutIso,
        reason: input.reviewNote || targetCorr.reason,
        createdAtIso: nowIso,
      };
      persistStaffAttendanceAudit((prev) => [audit, ...prev]);
      return { success: true };
    } finally {
      setStaffAttendanceBusy(false);
    }
  };

  const handleV2ManualAdjustAttendance = async (input: {
    recordId: string;
    status?: 'on_duty' | 'completed' | 'missed_checkout';
    clockInIso?: string;
    clockOutIso?: string;
    notes?: string;
    reason: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    setStaffAttendanceBusy(true);
    try {
      if (hasLiveBackendStaff && user) {
        const res = await apiManualAdjustAttendance({
          recordId: input.recordId,
          status: input.status,
          clockInIso: input.clockInIso,
          clockOutIso: input.clockOutIso,
          notes: input.notes,
          reason: input.reason,
          actorName,
        });
        if (!res.success || !res.record) {
          const msg = res.error || 'Unable to save manual attendance adjustment.';
          showError(msg);
          return { success: false, error: msg };
        }
        persistStaffDutyRecords((prev) => [
          res.record!,
          ...prev.filter((r) => r.recordId !== res.record!.recordId),
        ]);
        if (res.auditRecord) {
          persistStaffAttendanceAudit((prev) => [
            res.auditRecord!,
            ...prev.filter((a) => a.auditId !== res.auditRecord!.auditId),
          ]);
        }
        return { success: true };
      }

      const existing = staffDutyRecords.find((r) => r.recordId === input.recordId);
      if (!existing) return { success: false, error: 'Shift record not found.' };
      const nowIso = new Date().toISOString();
      const nextIn = input.clockInIso || existing.clockInIso;
      const nextOut = input.clockOutIso !== undefined ? input.clockOutIso : existing.clockOutIso;
      const workingMinutes =
        nextOut && Date.parse(nextOut) >= Date.parse(nextIn)
          ? Math.round((Date.parse(nextOut) - Date.parse(nextIn)) / 60_000)
          : existing.workingMinutes;
      const updated: StaffDutyAttendanceRecord = {
        ...existing,
        status: input.status || existing.status,
        clockInIso: nextIn,
        clockOutIso: nextOut,
        originalClockInIso: existing.originalClockInIso || existing.clockInIso,
        originalClockOutIso: existing.originalClockOutIso || existing.clockOutIso,
        workingMinutes,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        isCorrected: true,
        correctedByUid: resolvedStaffUid,
        correctedByName: actorName,
        correctedAtIso: nowIso,
        correctionReason: input.reason,
      };
      const audit: StaffAttendanceAuditRecord = {
        auditId: `saud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        recordId: updated.recordId,
        staffId: updated.staffId,
        staffName: updated.staffName,
        action: input.status === 'missed_checkout' ? 'marked_missed_checkout' : 'manual_adjustment',
        performedByUid: resolvedStaffUid,
        performedByName: actorName,
        performedByRole: staffRole,
        beforeStatus: existing.status,
        afterStatus: updated.status,
        beforeClockInIso: existing.clockInIso,
        afterClockInIso: updated.clockInIso,
        beforeClockOutIso: existing.clockOutIso,
        afterClockOutIso: updated.clockOutIso,
        reason: input.reason,
        createdAtIso: nowIso,
      };
      persistStaffDutyRecords((prev) =>
        prev.map((r) => (r.recordId === updated.recordId ? updated : r))
      );
      persistStaffAttendanceAudit((prev) => [audit, ...prev]);
      return { success: true };
    } finally {
      setStaffAttendanceBusy(false);
    }
  };

  const handleSaveStaffAttendanceConfig = async (
    next: StaffAttendanceSettingsConfig
  ): Promise<{ success: boolean; error?: string }> => {
    if (staffRole !== 'owner') {
      const msg = 'Only the Club Owner can modify staff attendance policy settings.';
      showError(msg);
      return { success: false, error: msg };
    }
    const actorName =
      profile?.displayName || user?.displayName || `${getStaffRoleLabel(staffRole)} User`;
    const nowIso = new Date().toISOString();
    const normalized = normalizeStaffAttendanceSettings({
      ...next,
      updatedBy: resolvedStaffUid,
      updatedByName: actorName,
      updatedAtIso: nowIso,
    });
    setStaffAttendanceConfig(normalized);
    try {
      localStorage.setItem(STAFF_ATTENDANCE_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage errors
    }

    if (!hasLiveBackendStaff || !user) {
      return { success: true };
    }
    try {
      await setDoc(
        doc(db, 'gymSettings', 'staffAttendanceConfig'),
        stripUndefined({
          ...normalized,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        })
      );
      return { success: true };
    } catch {
      const msg = 'Unable to save staff attendance settings to Firestore.';
      showError(msg);
      return { success: false, error: msg };
    }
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
    staffDutyRecords,
    staffAttendanceCorrections,
    staffAttendanceAudit,
    staffAttendanceConfig,
    staffAttendanceBusy,
    onStaffCheckIn: handleV2StaffCheckIn,
    onStaffCheckOut: handleV2StaffCheckOut,
    onSubmitStaffAttendanceCorrection: handleV2SubmitCorrection,
    onReviewStaffAttendanceCorrection: handleV2ReviewCorrection,
    onManualAdjustStaffAttendance: handleV2ManualAdjustAttendance,
    onSaveStaffAttendanceConfig: handleSaveStaffAttendanceConfig,
    invitations: staffPermissions.manageStaff ? invitations : [],
    gymContent,
    announcements,
    announcementAcknowledgements,
    staffTasks,
    staffTaskHistory,
    supportRequestHistory,
    operationalNotifications,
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
    onOpenMemberProfile: (memberUid) => {
      setFocusedMemberUid(memberUid);
      setMembersSubTab('directory');
      setActiveSection('members');
      navigate('/staff/members');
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

  const renderTrainersModule = (
    initialSubTab?: 'directory' | 'workouts' | 'exercises',
    options?: { hideDirectoryTab?: boolean; hideInternalSubTabBar?: boolean }
  ) => (
    <StaffTrainersSection
      {...sharedProps}
      initialSubTab={initialSubTab}
      hideDirectoryTab={options?.hideDirectoryTab}
      hideInternalSubTabBar={options?.hideInternalSubTabBar}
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
    initialTab?: 'overview' | 'memberships' | 'attendance' | 'financial' | 'enquiries' | 'team'
  ) => (
    <StaffReportsSection
      {...sharedProps}
      initialTab={initialTab}
      expenses={expenses}
      staffDutyRecords={staffDutyRecords}
      onOpenExpenses={
        staffRole === 'owner' || staffPermissions.viewFinancialReports
          ? () => {
              preserveSubTabForSectionRef.current = 'finance';
              setFinanceTab('expenses');
              setActiveSection('finance');
              navigate('/staff/finance');
            }
          : undefined
      }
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
      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-[#303030] bg-[#181818] p-2">
        {visibleTabs.map((t) => (
          <MotionButton
            key={t.id}
            disableLift
            type="button"
            onClick={() => onSelect(t.id)}
            className={`min-h-[38px] rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap ${
              current === t.id
                ? 'bg-[#DC2626] text-white'
                : 'text-[#A3A3A3] hover:bg-[#222222] hover:text-white'
            }`}
          >
            {t.label}
          </MotionButton>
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
              onOpenReceptionQrDestination={() => navigate('/attendance?source=entrance_qr')}
              onOpenMemberProfile={(memberUid) => {
                setFocusedMemberUid(memberUid);
                setMembersSubTab('directory');
                setActiveSection('members');
                navigate('/staff/members');
              }}
            />
          );
        }
        return <TrainerDashboardView {...sharedProps} />;

      case 'staff-attendance': {
        const params = new URLSearchParams(currentSearch || '');
        const qrSource = params.get('source') || '';
        const qrToken = params.get('token') || '';
        const openQrFlow = params.get('qr_scan') === '1' || params.get('open_qr') === '1';
        return (
          <StaffAttendanceWorkspace
            {...sharedProps}
            qrSource={qrSource}
            qrToken={qrToken}
            openQrFlow={openQrFlow}
            managerPermissionsConfig={managerPermissionsConfig}
            onSaveManagerPermissions={async (next: StaffPermissionSet) => {
              if (staffRole !== 'owner') {
                showError('Only the Owner can modify Manager permissions.');
                return;
              }
              await saveManagerPermissions(next);
            }}
          />
        );
      }

      case 'members': {
        const canSeePlans = staffPermissions.viewMemberships;
        const canSeeVerification =
          staffPermissions.editMembers ||
          staffPermissions.verifyPayments ||
          staffPermissions.manageMemberships;
        const canSeeMemberAttendance =
          staffRole !== 'trainer' && Boolean(staffPermissions.viewAttendance);
        const canSeeAttendanceAnalytics =
          staffRole === 'owner' || staffRole === 'manager';
        const canCorrectAttendance =
          staffRole === 'owner' || Boolean(staffPermissions.manualAttendanceCorrection);

        const activeMembersTab =
          membersSubTab === 'plans' && !canSeePlans
            ? 'directory'
            : membersSubTab === 'verification' && !canSeeVerification
            ? 'directory'
            : (membersSubTab === 'live_attendance' ||
                membersSubTab === 'history' ||
                membersSubTab === 'exceptions') &&
              !canSeeMemberAttendance
            ? 'directory'
            : membersSubTab === 'analytics' && !canSeeAttendanceAnalytics
            ? 'directory'
            : membersSubTab;

        if (staffRole === 'trainer') {
          return (
            <StaffMembersSection
              {...sharedProps}
              onAssignTrainer={handleAssignTrainer}
              onDeskCheckIn={handleDeskCheckIn}
              onRecordMemberDeparture={handleRecordMemberDeparture}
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

        const openProfileFromAttendance = (memberUid: string) => {
          setFocusedMemberUid(memberUid);
          setMembersSubTab('directory');
        };

        return (
          <div>
            {renderSubTabBar(
              [
                { id: 'directory' as const, label: 'Directory', show: staffPermissions.viewMembers },
                { id: 'live_attendance' as const, label: 'Live Attendance', show: canSeeMemberAttendance },
                { id: 'history' as const, label: 'Attendance History', show: canSeeMemberAttendance },
                { id: 'exceptions' as const, label: 'Exceptions & Audit', show: canSeeMemberAttendance },
                { id: 'analytics' as const, label: 'Analytics', show: canSeeAttendanceAnalytics },
                { id: 'plans' as const, label: 'Memberships & Renewals', show: canSeePlans },
                { id: 'verification' as const, label: 'Verification', show: canSeeVerification },
              ],
              activeMembersTab,
              setMembersSubTab
            )}
            <AnimatePresence mode="wait" initial={false}>
              <MotionPageSection sectionKey={`members-subtab-${activeMembersTab}`}>
            {activeMembersTab === 'live_attendance' ||
            activeMembersTab === 'history' ||
            activeMembersTab === 'exceptions' ||
            activeMembersTab === 'analytics' ? (
              <MembersAttendanceSubHub
                mode={
                  activeMembersTab === 'live_attendance'
                    ? 'live'
                    : activeMembersTab
                }
                members={members.filter((m) => !m.isPreRegistered)}
                attendanceRecords={attendanceRecords}
                attendanceAuditLogs={attendanceAuditLogs}
                canManageAttendance={canSeeMemberAttendance}
                canCorrectAttendance={canCorrectAttendance}
                canViewAnalytics={canSeeAttendanceAnalytics}
                canExportCsv={staffRole === 'owner' || staffRole === 'manager'}
                onCheckIn={async (memberUid) => {
                  const member = members.find((m) => m.uid === memberUid);
                  if (!member) return { allowed: false, message: 'Member not found.' };
                  const ok = await handleDeskCheckIn(member);
                  return {
                    allowed: ok !== false,
                    message:
                      ok !== false
                        ? `${member.displayName} checked in.`
                        : `Could not check in ${member.displayName}.`,
                  };
                }}
                onDepart={async (memberUid, recordId) => {
                  const ok = await handleRecordMemberDeparture(memberUid, recordId);
                  return {
                    success: ok !== false,
                    error: ok === false ? 'Could not complete check-out.' : undefined,
                  };
                }}
                onCorrectAttendance={
                  canCorrectAttendance
                    ? async (input) => {
                        const existing = attendanceRecords.find((r) => r.recordId === input.recordId);
                        const res = await handleCorrectAttendance({
                          recordId: input.recordId,
                          checkInMethod: input.checkInMethod ?? existing?.checkInMethod ?? 'front_desk',
                          status: input.status ?? existing?.status ?? 'checked_in',
                          checkInAtIso: input.checkInAtIso,
                          departureAtIso: input.departureAtIso,
                          notes: input.notes ?? existing?.notes ?? '',
                          correctionReason: input.correctionReason,
                        });
                        return { ok: Boolean(res?.ok !== false) };
                      }
                    : undefined
                }
                onOpenMemberProfile={openProfileFromAttendance}
              />
            ) : activeMembersTab === 'plans' && canSeePlans ? (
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
                onRecordMemberDeparture={handleRecordMemberDeparture}
                onAdjustMembership={handleAdjustMembership}
                lifecycleHistory={lifecycleState?.history || []}
                onRecordWalkInEnquiry={
                  staffPermissions.manageEnquiries ? handleCreateEnquiry : undefined
                }
                onAddMember={handleAddMember}
                onEditMember={handleEditMember}
                onRecordPayment={handleRecordPayment}
                onPreRegisteredMemberSaved={handleSavePreRegisteredMember}
                initialSelectedMemberUid={focusedMemberUid}
                onClearInitialSelectedMember={() => setFocusedMemberUid(null)}
                pendingEnquiryConversion={pendingEnquiryConversion}
                onClearPendingEnquiryConversion={() => setPendingEnquiryConversion(null)}
                onEnquiryConverted={handleCompleteEnquiryConversion}
              />
            )}
              </MotionPageSection>
            </AnimatePresence>
          </div>
        );
      }

      case 'front-desk':
      case 'attendance':
      case 'enquiries': {
        const isOwnerOrManager = staffRole === 'owner' || staffRole === 'manager';
        const canSeeAttendance = staffPermissions.viewAttendance;
        const canSeeEnquiries = staffPermissions.viewEnquiries;
        const urlTab = new URLSearchParams(currentSearch || '').get('tab');
        const urlSource = new URLSearchParams(currentSearch || '').get('source') || '';
        const urlToken = new URLSearchParams(currentSearch || '').get('token') || '';
        const requestedStaffShift = urlTab === 'staff_shift' || urlSource === 'entrance_qr';

        const allowedFrontDeskTabs: ('attendance' | 'occupancy' | 'enquiries' | 'reception_qr' | 'staff_shift' | 'audit_shift' | 'management_overview')[] = [
          'staff_shift',
          ...(isOwnerOrManager ? (['management_overview'] as const) : []),
          ...(canSeeAttendance ? (['attendance', 'occupancy'] as const) : []),
          ...(canSeeEnquiries ? (['enquiries'] as const) : []),
          ...(canSeeAttendance ? (['reception_qr', 'audit_shift'] as const) : []),
        ];
        const fallbackFdTab = isOwnerOrManager
          ? 'management_overview'
          : requestedStaffShift
          ? 'staff_shift'
          : canSeeAttendance
          ? 'attendance'
          : canSeeEnquiries
          ? 'enquiries'
          : 'staff_shift';
        const activeFdTab =
          requestedStaffShift && frontDeskViewTab === 'attendance'
            ? 'staff_shift'
            : allowedFrontDeskTabs.includes(frontDeskViewTab)
            ? frontDeskViewTab
            : fallbackFdTab;

        const handleSelectFrontDeskTab = (
          tab: 'attendance' | 'occupancy' | 'enquiries' | 'reception_qr' | 'staff_shift' | 'audit_shift' | 'management_overview'
        ) => {
          setFrontDeskViewTab(tab);
        };

        const renderAttendanceSubView = (
          subTab: 'members' | 'occupancy' | 'reception_qr' | 'reports' | 'staff_shift'
        ) => {
          return (
            <StaffAttendanceSection
              {...sharedProps}
              staffDutyRecords={staffDutyRecords}
              attendanceAuditLogs={attendanceAuditLogs}
              scheduleRequests={staffScheduleRequests}
              controlledSubTab={subTab}
              hideInternalSubTabBar
              qrSource={urlSource}
              qrToken={urlToken}
              onManualStaffClockToggle={handleManualStaffClockToggle}
              onStaffSelfCheckIn={handleStaffSelfCheckIn}
              onStaffSelfCheckOut={handleStaffSelfCheckOut}
              onCorrectStaffAttendanceRecord={handleCorrectStaffAttendanceRecord}
              onLogSessionAttendance={handleLogAttendance}
              onRecordMemberDeparture={handleRecordMemberDeparture}
              onCorrectAttendanceRecord={handleCorrectAttendance}
              onSubmitScheduleRequest={handleSubmitScheduleRequest}
              onOpenReceptionQrDestination={() => navigate('/attendance?source=entrance_qr')}
              onOpenMemberProfile={(memberUid) => {
                setFocusedMemberUid(memberUid);
                setMembersSubTab('directory');
                setActiveSection('members');
                navigate('/staff/members');
              }}
            />
          );
        };

        return (
          <div>
            {renderSubTabBar(
              [
                { id: 'staff_shift' as const, label: 'My Shift Check-In', show: true },
                { id: 'management_overview' as const, label: 'Management & Audit Overview', show: isOwnerOrManager },
                { id: 'attendance' as const, label: 'Attendance', show: canSeeAttendance },
                { id: 'occupancy' as const, label: 'Occupancy', show: canSeeAttendance },
                { id: 'enquiries' as const, label: 'Enquiries', show: canSeeEnquiries },
                { id: 'reception_qr' as const, label: 'Entrance QR', show: canSeeAttendance },
                { id: 'audit_shift' as const, label: 'Attendance Audit', show: canSeeAttendance },
              ],
              activeFdTab,
              handleSelectFrontDeskTab
            )}
            {activeFdTab === 'management_overview' && isOwnerOrManager ? (
              <FrontDeskManagementVisibilitySection
                {...sharedProps}
                onOpenMemberProfile={(memberUid) => {
                  setFocusedMemberUid(memberUid);
                  setMembersSubTab('directory');
                  setActiveSection('members');
                  navigate('/staff/members');
                }}
                onOpenFinanceSection={() => {
                  setActiveSection('finance');
                  navigate('/staff/finance');
                }}
              />
            ) : activeFdTab === 'staff_shift' ? (
              renderAttendanceSubView('staff_shift')
            ) : activeFdTab === 'enquiries' && canSeeEnquiries ? (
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
            ) : activeFdTab === 'occupancy' ? (
              renderAttendanceSubView('occupancy')
            ) : activeFdTab === 'reception_qr' ? (
              renderAttendanceSubView('reception_qr')
            ) : activeFdTab === 'audit_shift' ? (
              renderAttendanceSubView('reports')
            ) : (
              renderAttendanceSubView('members')
            )}
          </div>
        );
      }

      case 'finance':
      case 'payments': {
        const canSeeFinancialExtras =
          staffRole === 'owner' || staffPermissions.viewFinancialReports;
        const pendingUpiCount = orders.filter((o) => o.status === 'pending_verification').length;
        const activeFinanceTab: 'transactions' | 'upi' | 'offline' | 'expenses' | 'reports' | 'audit' =
          (financeTab === 'expenses' || financeTab === 'reports') && !canSeeFinancialExtras
            ? 'transactions'
            : financeTab;

        const handleSelectFinanceTab = (
          tab: 'transactions' | 'upi' | 'offline' | 'expenses' | 'reports' | 'audit'
        ) => {
          setFinanceTab(tab);
        };

        return (
          <div>
            {renderSubTabBar(
              [
                { id: 'transactions' as const, label: 'Transactions', show: true },
                {
                  id: 'upi' as const,
                  label:
                    pendingUpiCount > 0
                      ? `UPI Verification (${pendingUpiCount})`
                      : 'UPI Verification',
                  show: true,
                },
                { id: 'offline' as const, label: 'Offline Payments', show: true },
                { id: 'expenses' as const, label: 'Expenses', show: canSeeFinancialExtras },
                { id: 'reports' as const, label: 'Financial Reports', show: canSeeFinancialExtras },
                { id: 'audit' as const, label: 'Audit Log', show: true },
              ],
              activeFinanceTab,
              handleSelectFinanceTab
            )}
            {activeFinanceTab === 'expenses' && canSeeFinancialExtras ? (
              <StaffExpensesPanel
                {...sharedProps}
                expenses={expenses}
                onSaveExpense={handleSaveExpense}
                onDeleteExpense={handleDeleteExpense}
              />
            ) : (
              <StaffPaymentsSection
                {...sharedProps}
                paymentTransactions={paymentTransactions}
                paymentAuditLogs={paymentAuditLogs}
                controlledTab={
                  activeFinanceTab === 'reports'
                    ? 'reports'
                    : activeFinanceTab === 'audit'
                    ? 'audit'
                    : 'transactions'
                }
                controlledStatusFilter={
                  activeFinanceTab === 'upi' ? 'pending_verification' : 'all'
                }
                hideInternalTabBar
                sectionHint={
                  activeFinanceTab === 'upi'
                    ? 'Showing member UPI submissions awaiting verification. Confirm UTR details and approve or reject directly below.'
                    : activeFinanceTab === 'offline'
                    ? 'Record cash, card, bank transfer, or offline UPI payments and issue member receipts immediately.'
                    : undefined
                }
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

      case 'training':
      case 'classes':
      case 'trainers': {
        const canSeeClasses =
          staffPermissions.viewClasses && (staffRole !== 'trainer' || hasAssignedClasses);
        const canSeeTrainerDirectory =
          staffPermissions.viewTrainers && staffRole !== 'trainer';
        const canSeeWorkouts = staffPermissions.viewTrainers;
        const allowedTrainingTabs: ('classes' | 'trainers' | 'workouts')[] = [
          ...(canSeeClasses ? (['classes'] as const) : []),
          ...(canSeeTrainerDirectory ? (['trainers'] as const) : []),
          ...(canSeeWorkouts ? (['workouts'] as const) : []),
        ];
        const activeTrainingTab = allowedTrainingTabs.includes(trainingViewTab)
          ? trainingViewTab
          : allowedTrainingTabs[0] || 'workouts';

        return (
          <div>
            {renderSubTabBar(
              [
                { id: 'classes' as const, label: 'Classes', show: canSeeClasses },
                { id: 'trainers' as const, label: 'Trainers', show: canSeeTrainerDirectory },
                {
                  id: 'workouts' as const,
                  label: 'Workouts & Exercises',
                  show: canSeeWorkouts,
                },
              ],
              activeTrainingTab,
              setTrainingViewTab
            )}
            {activeTrainingTab === 'trainers' && canSeeTrainerDirectory ? (
              renderTrainersModule('directory', { hideInternalSubTabBar: true })
            ) : activeTrainingTab === 'workouts' && canSeeWorkouts ? (
              renderTrainersModule(
                trainersSubTab === 'exercises' ? 'exercises' : 'workouts',
                { hideDirectoryTab: true }
              )
            ) : (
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
          </div>
        );
      }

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

      case 'team':
      case 'staff': {
        const canSeeTeamShifts = staffPermissions.viewAttendance;
        const canSeeTeamSalaries = canAccessStaffSalary(staffRole, staffPermissions);
        const allowedTeamTabs: (
          | 'directory'
          | 'schedules'
          | 'invitations'
          | 'shifts'
          | 'salaries'
        )[] = [
          'directory',
          'schedules',
          'invitations',
          ...(canSeeTeamShifts ? (['shifts'] as const) : []),
          ...(canSeeTeamSalaries ? (['salaries'] as const) : []),
        ];
        const activeTeamTab = allowedTeamTabs.includes(teamViewTab)
          ? teamViewTab
          : 'directory';

        return (
          <div>
            {renderSubTabBar(
              [
                { id: 'directory' as const, label: 'Staff Directory', show: true },
                { id: 'schedules' as const, label: 'Schedules', show: true },
                {
                  id: 'invitations' as const,
                  label: `Invitations (${invitations.length})`,
                  show: true,
                },
                {
                  id: 'shifts' as const,
                  label: 'Attendance & Shifts',
                  show: canSeeTeamShifts,
                },
                { id: 'salaries' as const, label: 'Salaries', show: canSeeTeamSalaries },
              ],
              activeTeamTab,
              setTeamViewTab
            )}
            {activeTeamTab === 'shifts' && canSeeTeamShifts ? (
              <StaffAttendanceSection
                {...sharedProps}
                staffDutyRecords={staffDutyRecords}
                attendanceAuditLogs={attendanceAuditLogs}
                scheduleRequests={staffScheduleRequests}
                controlledSubTab="staff_shift"
                hideInternalSubTabBar
                qrSource={new URLSearchParams(currentSearch || '').get('source') || ''}
                qrToken={new URLSearchParams(currentSearch || '').get('token') || ''}
                onManualStaffClockToggle={handleManualStaffClockToggle}
                onStaffSelfCheckIn={handleStaffSelfCheckIn}
                onStaffSelfCheckOut={handleStaffSelfCheckOut}
                onCorrectStaffAttendanceRecord={handleCorrectStaffAttendanceRecord}
                onLogSessionAttendance={handleLogAttendance}
                onRecordMemberDeparture={handleRecordMemberDeparture}
                onCorrectAttendanceRecord={handleCorrectAttendance}
                onSubmitScheduleRequest={handleSubmitScheduleRequest}
                onOpenReceptionQrDestination={() =>
                  navigate('/attendance?source=entrance_qr')
                }
                onOpenMemberProfile={(memberUid) => {
                  setFocusedMemberUid(memberUid);
                  setMembersSubTab('directory');
                  setActiveSection('members');
                  navigate('/staff/members');
                }}
              />
            ) : (
              <StaffManagementSection
                {...sharedProps}
                controlledTab={
                  activeTeamTab === 'schedules'
                    ? 'schedules'
                    : activeTeamTab === 'invitations'
                    ? 'invitations'
                    : activeTeamTab === 'salaries' && canSeeTeamSalaries
                    ? 'salaries'
                    : 'directory'
                }
                hideInternalSubTabBar
                staffDutyRecords={staffDutyRecords}
                staffSalaryProfiles={canSeeTeamSalaries ? staffSalaryProfiles : []}
                staffSalaryPayments={canSeeTeamSalaries ? staffSalaryPayments : []}
                scheduleRequests={staffScheduleRequests}
                onAddStaffAccount={handleAddStaffAccount}
                onUpdateStaffRoleAccount={handleUpdateStaffRoleAccount}
                onRevokeInvitation={handleRevokeInvitation}
                onManualStaffClockToggle={async (staff, shiftType, notes) => {
                  await handleManualStaffClockToggle(staff, shiftType, notes);
                }}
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

      case 'announcements': {
        return (
          <StaffAnnouncementsSection
            {...sharedProps}
            announcements={announcements}
            announcementAcknowledgements={announcementAcknowledgements}
            onCreateAnnouncement={(ann) =>
              setAnnouncements((prev) => [ann, ...prev.filter((a) => a.announcementId !== ann.announcementId)])
            }
            onUpdateAnnouncement={(ann) =>
              setAnnouncements((prev) => prev.map((a) => (a.announcementId === ann.announcementId ? ann : a)))
            }
            onRemoveAnnouncement={(id) =>
              setAnnouncements((prev) => prev.filter((a) => a.announcementId !== id))
            }
            onAddAnnouncementAck={(ack) =>
              setAnnouncementAcknowledgements((prev) => [ack, ...prev.filter((a) => a.ackId !== ack.ackId)])
            }
          />
        );
      }

      case 'tasks': {
        return (
          <StaffTasksSection
            {...sharedProps}
            staffTasks={staffTasks}
            staffTaskHistory={staffTaskHistory}
            onUpsertStaffTask={(task, hist) => {
              setStaffTasks((prev) => [task, ...prev.filter((t) => t.taskId !== task.taskId)]);
              if (hist) {
                setStaffTaskHistory((prev) => [hist, ...prev.filter((h) => h.historyId !== hist.historyId)]);
              }
            }}
          />
        );
      }

      case 'support-requests': {
        return (
          <StaffSupportRequestsSection
            {...sharedProps}
            supportTickets={supportTickets}
            supportRequestHistory={supportRequestHistory}
            onUpsertSupportTicket={(ticket, hist) => {
              setSupportTickets((prev) => [ticket, ...prev.filter((t) => t.ticketId !== ticket.ticketId)]);
              if (hist) {
                setSupportRequestHistory((prev) => [hist, ...prev.filter((h) => h.historyId !== hist.historyId)]);
              }
            }}
          />
        );
      }

      case 'reports':
        return renderReportsModule('overview');

      case 'website':
        if (
          staffRole !== 'owner' ||
          !staffPermissions.manageGymContent ||
          !staffPermissions.manageSettings
        ) {
          return <ManagerDashboardView {...sharedProps} />;
        }
        return (
          <StaffWebsiteManagementSection
            {...sharedProps}
            renderMembershipPlansTab={() => (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold uppercase text-white">
                      Public Membership Plans Preview (Read-Only)
                    </h3>
                    <p className="text-xs text-[#A3A3A3] max-w-2xl">
                      Plan pricing, duration, visibility, and rules are configured canonically in Settings &rarr; Membership Plans to avoid duplicate editors.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      preserveSubTabForSectionRef.current = 'settings';
                      setSettingsSubTab('plans');
                      setSettingsInitialTab('plans');
                      setActiveSection('settings');
                      navigate('/staff/settings');
                    }}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#DC2626] px-4 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer whitespace-nowrap"
                  >
                    Manage in Settings &rarr; Plans
                  </button>
                </div>

                {managedPlans.length === 0 ? (
                  <div className="rounded-xl border border-[#303030] bg-[#181818] p-6 text-xs text-[#A3A3A3]">
                    No membership plans configured yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {managedPlans.map((plan) => (
                      <div
                        key={plan.planId}
                        className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-display text-base font-bold uppercase text-white">
                              {plan.tierName}
                            </p>
                            <p className="text-[11px] text-[#A3A3A3]">{plan.durationLabel}</p>
                          </div>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              plan.active && plan.publicVisible !== false
                                ? 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399]'
                                : 'border-[#303030] bg-[#101010] text-[#A3A3A3]'
                            }`}
                          >
                            {!plan.active
                              ? 'Inactive'
                              : plan.publicVisible === false
                              ? 'Hidden'
                              : 'Live'}
                          </span>
                        </div>
                        <p className="font-display text-xl font-bold text-[#EF4444] tabular-nums">
                          {plan.priceDisplay || `₹${plan.amountInr}`}
                        </p>
                        <p className="text-[#B8B8B8] line-clamp-2">{plan.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            renderScheduleTab={() => (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold uppercase text-white">
                      Public Class Schedule Preview (Read-Only)
                    </h3>
                    <p className="text-xs text-[#A3A3A3] max-w-2xl">
                      Manage group class batches, schedules, bookings, waitlists, and public visibility canonically inside Training &rarr; Classes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      preserveSubTabForSectionRef.current = 'training';
                      setTrainingViewTab('classes');
                      setActiveSection('training');
                      navigate('/staff/training');
                    }}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#DC2626] px-4 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer whitespace-nowrap"
                  >
                    Open Training &rarr; Classes
                  </button>
                </div>

                {scheduleSessions.length === 0 ? (
                  <div className="rounded-xl border border-[#303030] bg-[#181818] p-6 text-xs text-[#A3A3A3]">
                    No class sessions scheduled yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#303030] bg-[#181818]">
                    <table className="w-full text-left text-xs min-w-[600px]">
                      <thead className="bg-[#101010] border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                        <tr>
                          <th className="px-4 py-2.5">Day &amp; Time</th>
                          <th className="px-4 py-2.5">Class</th>
                          <th className="px-4 py-2.5">Coach</th>
                          <th className="px-4 py-2.5">Capacity</th>
                          <th className="px-4 py-2.5">Public Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#262626]">
                        {scheduleSessions.slice(0, 20).map((session) => (
                          <tr key={session.id} className="hover:bg-[#202020]">
                            <td className="px-4 py-2.5 text-[#D4D4D4] whitespace-nowrap">
                              {session.day} &middot; {session.slotLabel}
                            </td>
                            <td className="px-4 py-2.5 font-semibold text-white">
                              {session.className}
                            </td>
                            <td className="px-4 py-2.5 text-[#A3A3A3]">
                              {session.trainerLabel}
                            </td>
                            <td className="px-4 py-2.5 text-[#A3A3A3] tabular-nums">
                              {session.maxCapacity ?? session.sampleCapacityLabel}
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  session.status === 'cancelled'
                                    ? 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]'
                                    : session.publicVisible === false
                                    ? 'border-[#303030] bg-[#101010] text-[#A3A3A3]'
                                    : 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399]'
                                }`}
                              >
                                {session.status === 'cancelled'
                                  ? 'Cancelled'
                                  : session.publicVisible === false
                                  ? 'Hidden'
                                  : 'Live'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          />
        );

      case 'settings': {
        const managerAllowedTabs: SettingsTabKey[] | undefined =
          staffRole === 'owner'
            ? undefined
            : staffPermissions.manageSettings
            ? [
                'profile',
                'hours',
                'plans',
                'policies',
                'attendance_capacity',
                'staff_permissions',
                'branches',
              ]
            : ['attendance_capacity', 'staff_permissions'];
        return renderSettingsModule(
          managerAllowedTabs,
          settingsSubTab === 'plans'
            ? 'plans'
            : settingsInitialTab ||
              (staffRole !== 'owner' ? 'attendance_capacity' : undefined)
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
      staffAttendanceNavBadge={(() => {
        const isOnDuty = Boolean(hasActiveShiftCheckIn(resolvedStaffUid, staffDutyRecords));
        const canSeeTeamAtt =
          staffRole === 'owner' ||
          (staffRole === 'manager' && Boolean(staffPermissions.viewStaffAttendance));
        const pendingCorrCount = staffAttendanceCorrections.filter(
          (c) => c.status === 'pending' && (canSeeTeamAtt || c.staffId === resolvedStaffUid)
        ).length;
        return {
          isOnDuty,
          attentionCount: pendingCorrCount,
        };
      })()}
      personalShiftAction={{
        isOnDuty: Boolean(hasActiveShiftCheckIn(resolvedStaffUid, staffDutyRecords)),
        busy: staffAttendanceBusy || personalShiftBusy,
        onToggle: () => {
          if (staffAttendanceBusy || personalShiftBusy) return;
          setPersonalShiftBusy(true);
          const isOn = hasActiveShiftCheckIn(resolvedStaffUid, staffDutyRecords);
          const run = isOn
            ? handleV2StaffCheckOut({ method: 'self_portal', notes: 'Header punch check-out' })
            : handleV2StaffCheckIn({
                shiftType: 'Morning Shift (06:00 - 14:00)',
                method: 'self_portal',
                notes: 'Header punch check-in',
              });
          void run.finally(() => setPersonalShiftBusy(false));
        },
      }}
    >
      {systemConfig.multiBranchEnabled && effectiveBranches.length > 1 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#303030] bg-[#181818] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#A3A3A3] min-w-0">
            <span className="inline-block h-2 w-2 rounded-full bg-[#DC2626] shrink-0" />
            <span className="font-semibold text-white whitespace-nowrap">Multi-Branch Scope</span>
            <span className="hidden sm:inline text-[#A3A3A3] truncate">
              · Filter portal records by club branch
            </span>
          </div>
          <select
            aria-label="Active Branch Filter"
            value={activeBranchFilter}
            onChange={(e) => setActiveBranchFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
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

      <MotionAlertBanner
        visible={Boolean(statusMsg)}
        bannerKey={statusMsg ? `dash-status-${statusMsg}` : 'dash-status-none'}
        className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#1E3A2A] bg-[#0B1E14] px-4 py-3 text-xs text-[#6EE7B7]"
      >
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
      </MotionAlertBanner>

      <MotionAlertBanner
        visible={Boolean(errorMsg)}
        bannerKey={errorMsg ? `dash-error-${errorMsg}` : 'dash-error-none'}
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
      </MotionAlertBanner>

      {renderSection()}
    </StaffPortalLayout>
  );
};
