import {
  CrowdManagementConfig,
  StaffPermissionSet,
  StaffPortalRole,
  StaffPortalSection,
  UserRole,
} from '../types/platform';

export const OWNER_FULL_PERMISSIONS: StaffPermissionSet = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: true,
  preRegisterMembers: true,
  inviteMembers: true,
  viewAttendance: true,
  manualAttendanceCorrection: true,
  viewStaffAttendance: true,
  manageStaffAttendance: true,
  approveStaffAttendanceCorrections: true,
  exportStaffAttendanceReports: true,
  viewMemberships: true,
  manageMemberships: true,
  viewPayments: true,
  verifyPayments: true,
  viewClasses: true,
  manageClasses: true,
  viewTrainers: true,
  manageTrainers: true,
  viewGymContent: true,
  manageGymContent: true,
  viewEnquiries: true,
  manageEnquiries: true,
  viewCommunication: true,
  sendAnnouncements: true,
  manageTasks: true,
  manageSupportRequests: true,
  viewReports: true,
  viewFinancialReports: true,
  viewStaff: true,
  manageStaff: true,
  viewStaffSalary: true,
  viewInventory: true,
  manageInventory: true,
  manageSettings: true,
  manageCrowdSettings: true,
};

export const DEFAULT_MANAGER_PERMISSIONS: StaffPermissionSet = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: true,
  preRegisterMembers: true,
  inviteMembers: true,
  viewAttendance: true,
  manualAttendanceCorrection: false,
  viewStaffAttendance: true,
  manageStaffAttendance: false,
  approveStaffAttendanceCorrections: false,
  exportStaffAttendanceReports: true,
  viewMemberships: true,
  manageMemberships: true,
  viewPayments: true,
  verifyPayments: false,
  viewClasses: true,
  manageClasses: true,
  viewTrainers: true,
  manageTrainers: true,
  viewGymContent: true,
  manageGymContent: true,
  viewEnquiries: true,
  manageEnquiries: true,
  viewCommunication: true,
  sendAnnouncements: true,
  manageTasks: true,
  manageSupportRequests: true,
  viewReports: true,
  viewFinancialReports: false,
  viewStaff: true,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: true,
  manageInventory: true,
  manageSettings: false,
  manageCrowdSettings: true,
};

export const RECEPTIONIST_PERMISSIONS: StaffPermissionSet = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: true,
  preRegisterMembers: true,
  inviteMembers: true,
  viewAttendance: true,
  manualAttendanceCorrection: false,
  viewStaffAttendance: false,
  manageStaffAttendance: false,
  approveStaffAttendanceCorrections: false,
  exportStaffAttendanceReports: false,
  viewMemberships: true,
  manageMemberships: false,
  viewPayments: true,
  verifyPayments: true,
  viewClasses: true,
  manageClasses: false,
  viewTrainers: true,
  manageTrainers: false,
  viewGymContent: true,
  manageGymContent: false,
  viewEnquiries: true,
  manageEnquiries: true,
  viewCommunication: true,
  sendAnnouncements: false,
  manageTasks: false,
  manageSupportRequests: false,
  viewReports: false,
  viewFinancialReports: false,
  viewStaff: false,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: false,
  manageInventory: false,
  manageSettings: false,
  manageCrowdSettings: false,
};

export const TRAINER_PERMISSIONS: StaffPermissionSet = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: false,
  preRegisterMembers: false,
  inviteMembers: false,
  viewAttendance: false,
  manualAttendanceCorrection: false,
  viewStaffAttendance: false,
  manageStaffAttendance: false,
  approveStaffAttendanceCorrections: false,
  exportStaffAttendanceReports: false,
  viewMemberships: false,
  manageMemberships: false,
  viewPayments: false,
  verifyPayments: false,
  viewClasses: true,
  manageClasses: false,
  viewTrainers: true,
  manageTrainers: false,
  viewGymContent: false,
  manageGymContent: false,
  viewEnquiries: false,
  manageEnquiries: false,
  viewCommunication: true,
  sendAnnouncements: false,
  manageTasks: false,
  manageSupportRequests: false,
  viewReports: false,
  viewFinancialReports: false,
  viewStaff: false,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: false,
  manageInventory: false,
  manageSettings: false,
  manageCrowdSettings: false,
};

export const DEFAULT_CROWD_CONFIG: CrowdManagementConfig = {
  settingId: 'crowdConfig',
  safeCapacity: 80,
  warningThresholdPercent: 75,
  criticalThresholdPercent: 90,
  zoneCapacities: {
    strengthFloor: 32,
    cardioZone: 20,
    functionalTurf: 14,
    groupStudio: 14,
  },
};

export const FULL_MANAGER_PERMISSIONS: StaffPermissionSet = {
  ...OWNER_FULL_PERMISSIONS,
  viewStaffSalary: false,
};

export const FLOOR_LEAD_MANAGER_PERMISSIONS: StaffPermissionSet = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: true,
  preRegisterMembers: false,
  inviteMembers: true,
  viewAttendance: true,
  manualAttendanceCorrection: true,
  viewStaffAttendance: true,
  manageStaffAttendance: true,
  approveStaffAttendanceCorrections: true,
  exportStaffAttendanceReports: true,
  viewMemberships: true,
  manageMemberships: false,
  viewPayments: true,
  verifyPayments: true,
  viewClasses: true,
  manageClasses: true,
  viewTrainers: true,
  manageTrainers: false,
  viewGymContent: true,
  manageGymContent: true,
  viewEnquiries: true,
  manageEnquiries: true,
  viewCommunication: true,
  sendAnnouncements: true,
  manageTasks: true,
  manageSupportRequests: true,
  viewReports: true,
  viewFinancialReports: false,
  viewStaff: true,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: true,
  manageInventory: true,
  manageSettings: false,
  manageCrowdSettings: true,
};

export function normalizeManagerPermissions(
  raw?: Partial<StaffPermissionSet> | null
): StaffPermissionSet {
  const base = { ...DEFAULT_MANAGER_PERMISSIONS };
  if (!raw || typeof raw !== 'object') return base;
  (Object.keys(base) as (keyof StaffPermissionSet)[]).forEach((key) => {
    if (typeof raw[key] === 'boolean') {
      base[key] = raw[key] as boolean;
    }
  });
  base.viewDashboard = true;
  return base;
}

export function normalizeCrowdConfig(
  raw?: Partial<CrowdManagementConfig> | null
): CrowdManagementConfig {
  const zones = raw?.zoneCapacities;
  return {
    settingId: 'crowdConfig',
    safeCapacity: Math.max(10, Math.min(1000, Number(raw?.safeCapacity) || DEFAULT_CROWD_CONFIG.safeCapacity)),
    warningThresholdPercent: Math.max(
      40,
      Math.min(95, Number(raw?.warningThresholdPercent) || DEFAULT_CROWD_CONFIG.warningThresholdPercent)
    ),
    criticalThresholdPercent: Math.max(
      50,
      Math.min(100, Number(raw?.criticalThresholdPercent) || DEFAULT_CROWD_CONFIG.criticalThresholdPercent)
    ),
    zoneCapacities: {
      strengthFloor: Math.max(5, Number(zones?.strengthFloor) || DEFAULT_CROWD_CONFIG.zoneCapacities.strengthFloor),
      cardioZone: Math.max(5, Number(zones?.cardioZone) || DEFAULT_CROWD_CONFIG.zoneCapacities.cardioZone),
      functionalTurf: Math.max(5, Number(zones?.functionalTurf) || DEFAULT_CROWD_CONFIG.zoneCapacities.functionalTurf),
      groupStudio: Math.max(5, Number(zones?.groupStudio) || DEFAULT_CROWD_CONFIG.zoneCapacities.groupStudio),
    },
    updatedBy: typeof raw?.updatedBy === 'string' ? raw.updatedBy : undefined,
  };
}

export function mapRawRoleToStaffPortalRole(rawRole?: string | null): StaffPortalRole {
  switch (rawRole) {
    case 'admin':
    case 'owner':
      return 'owner';
    case 'manager':
      return 'manager';
    case 'trainer':
      return 'trainer';
    case 'receptionist':
    case 'staff':
    default:
      return 'receptionist';
  }
}

export function mapStaffPortalRoleToUserRole(staffRole: StaffPortalRole): UserRole {
  return staffRole === 'owner' ? 'admin' : 'staff';
}

export function getEffectivePermissions(
  staffRole: StaffPortalRole,
  managerConfig?: StaffPermissionSet | null
): StaffPermissionSet {
  switch (staffRole) {
    case 'owner':
      return OWNER_FULL_PERMISSIONS;
    case 'manager':
      return managerConfig ? { ...DEFAULT_MANAGER_PERMISSIONS, ...managerConfig } : DEFAULT_MANAGER_PERMISSIONS;
    case 'receptionist':
      return RECEPTIONIST_PERMISSIONS;
    case 'trainer':
      return TRAINER_PERMISSIONS;
  }
}

export function canAccessStaffSection(
  section: StaffPortalSection,
  perms: StaffPermissionSet,
  staffRole?: StaffPortalRole,
  hasAssignedClasses = false
): boolean {
  switch (section) {
    case 'dashboard':
      return perms.viewDashboard;
    case 'staff-attendance':
      return true;
    case 'members':
      return perms.viewMembers || perms.viewMemberships;
    case 'front-desk':
      return perms.viewAttendance || perms.viewEnquiries;
    case 'finance':
      return perms.viewPayments;
    case 'training':
      return (
        perms.viewTrainers ||
        (perms.viewClasses && (staffRole !== 'trainer' || hasAssignedClasses))
      );
    case 'team':
      return perms.viewStaff || perms.manageStaff;
    case 'announcements':
      return true;
    case 'tasks':
      return true;
    case 'support-requests':
      return true;
    case 'inventory':
      return perms.viewInventory;
    case 'reports':
      return perms.viewReports || perms.viewFinancialReports;
    case 'settings':
      return perms.manageSettings || perms.manageStaff || perms.manageCrowdSettings;
    case 'website':
      return (
        (staffRole === undefined || staffRole === 'owner') &&
        perms.manageGymContent &&
        perms.manageSettings
      );
    // Legacy section IDs mapped to their existing permissions
    case 'verification':
      return perms.editMembers || perms.verifyPayments || perms.manageMemberships;
    case 'attendance':
      return perms.viewAttendance;
    case 'memberships':
      return perms.viewMemberships;
    case 'payments':
      return perms.viewPayments;
    case 'classes':
      return perms.viewClasses && (staffRole !== 'trainer' || hasAssignedClasses);
    case 'trainers':
      return perms.viewTrainers;
    case 'enquiries':
      return perms.viewEnquiries;
    case 'staff':
      return perms.viewStaff || perms.manageStaff;
  }
}

export function getStaffRoleLabel(staffRole: StaffPortalRole): string {
  switch (staffRole) {
    case 'owner':
      return 'Owner';
    case 'manager':
      return 'Manager';
    case 'receptionist':
      return 'Receptionist';
    case 'trainer':
      return 'Trainer';
  }
}

export interface ConsolidatedStaffNavConfig {
  id: StaffPortalSection;
  label: string;
  shortTitle: string;
  route: string;
}

export interface ConsolidatedSectionResolution {
  section: StaffPortalSection;
  membersSubTab?: 'directory' | 'plans' | 'verification';
  frontDeskSubTab?: 'attendance' | 'enquiries';
  attendanceSubTab?: 'checkin' | 'classes';
  paymentsSubTab?: 'ledger' | 'expenses';
  trainingSubTab?: 'classes' | 'trainers';
  trainersSubTab?: 'directory' | 'workouts' | 'exercises';
  staffSubTab?: 'team' | 'coaches' | 'reports' | 'communication' | 'settings';
  settingsSubTab?: 'reports' | 'plans' | 'communication' | 'club';
}

const CANONICAL_STAFF_NAV_DEFS: ConsolidatedStaffNavConfig[] = [
  { id: 'dashboard', label: 'Overview', shortTitle: 'Overview', route: '/staff' },
  {
    id: 'staff-attendance',
    label: 'Staff Attendance',
    shortTitle: 'Staff Check-In & Attendance',
    route: '/staff/staff-attendance',
  },
  { id: 'members', label: 'Members', shortTitle: 'Members & Plans', route: '/staff/members' },
  { id: 'front-desk', label: 'Front Desk', shortTitle: 'Front Desk Operations', route: '/staff/front-desk' },
  { id: 'finance', label: 'Finance', shortTitle: 'Payments & Expenses', route: '/staff/finance' },
  { id: 'training', label: 'Training', shortTitle: 'Classes & Coaches', route: '/staff/training' },
  { id: 'team', label: 'Team', shortTitle: 'Staff & Schedules', route: '/staff/team' },
  {
    id: 'announcements',
    label: 'Announcements',
    shortTitle: 'Announcements & Notices',
    route: '/staff/announcements',
  },
  {
    id: 'tasks',
    label: 'Tasks & Instructions',
    shortTitle: 'Tasks & Instructions',
    route: '/staff/tasks',
  },
  {
    id: 'support-requests',
    label: 'Support & Requests',
    shortTitle: 'Support & Requests',
    route: '/staff/support-requests',
  },
  { id: 'inventory', label: 'Inventory', shortTitle: 'Equipment & Stock', route: '/staff/inventory' },
  { id: 'reports', label: 'Reports', shortTitle: 'Analytics & Reports', route: '/staff/reports' },
  { id: 'settings', label: 'Settings', shortTitle: 'Club Settings & Plans', route: '/staff/settings' },
  { id: 'website', label: 'Website', shortTitle: 'Website & Content', route: '/staff/website' },
];

export function getConsolidatedStaffNav(
  staffRole: StaffPortalRole,
  perms: StaffPermissionSet,
  hasAssignedClasses = false
): ConsolidatedStaffNavConfig[] {
  return CANONICAL_STAFF_NAV_DEFS.filter((item) =>
    canAccessStaffSection(item.id, perms, staffRole, hasAssignedClasses)
  );
}

export function resolveConsolidatedStaffSection(
  rawSection: StaffPortalSection,
  staffRole: StaffPortalRole,
  perms: StaffPermissionSet,
  hasAssignedClasses = false
): ConsolidatedSectionResolution {
  const canAccess = (sec: StaffPortalSection) =>
    canAccessStaffSection(sec, perms, staffRole, hasAssignedClasses);

  switch (rawSection) {
    case 'dashboard':
      return { section: 'dashboard' };

    case 'staff-attendance':
      return { section: 'staff-attendance' };

    case 'members':
      if (!canAccess('members')) return { section: 'dashboard' };
      return {
        section: 'members',
        membersSubTab: perms.viewMembers ? 'directory' : 'plans',
      };

    case 'memberships':
      if (!canAccess('memberships')) return { section: 'dashboard' };
      return { section: 'members', membersSubTab: 'plans' };

    case 'verification':
      if (!canAccess('verification') || !canAccess('members')) return { section: 'dashboard' };
      return { section: 'members', membersSubTab: 'verification' };

    case 'front-desk':
      if (!canAccess('front-desk')) return { section: 'dashboard' };
      return {
        section: 'front-desk',
        frontDeskSubTab: perms.viewAttendance ? 'attendance' : 'enquiries',
        attendanceSubTab: 'checkin',
      };

    case 'attendance':
      if (!canAccess('attendance')) return { section: 'dashboard' };
      return {
        section: 'front-desk',
        frontDeskSubTab: 'attendance',
        attendanceSubTab: 'checkin',
      };

    case 'enquiries':
      if (!canAccess('enquiries')) return { section: 'dashboard' };
      return {
        section: 'front-desk',
        frontDeskSubTab: 'enquiries',
      };

    case 'finance':
    case 'payments':
      if (!canAccess('finance')) return { section: 'dashboard' };
      return { section: 'finance', paymentsSubTab: 'ledger' };

    case 'training': {
      if (!canAccess('training')) return { section: 'dashboard' };
      const canSeeClasses = canAccess('classes');
      const canSeeTrainers = canAccess('trainers');
      const defaultTrainingTab: 'classes' | 'trainers' =
        staffRole === 'trainer' && canSeeTrainers
          ? 'trainers'
          : canSeeClasses
          ? 'classes'
          : 'trainers';
      return {
        section: 'training',
        trainingSubTab: defaultTrainingTab,
        attendanceSubTab: 'classes',
        trainersSubTab: staffRole === 'trainer' ? 'workouts' : 'directory',
      };
    }

    case 'classes':
      if (!canAccess('classes')) return { section: 'dashboard' };
      return {
        section: 'training',
        trainingSubTab: 'classes',
        attendanceSubTab: 'classes',
      };

    case 'trainers':
      if (!canAccess('trainers')) return { section: 'dashboard' };
      return {
        section: 'training',
        trainingSubTab: 'trainers',
        trainersSubTab: staffRole === 'trainer' ? 'workouts' : 'directory',
      };

    case 'team':
    case 'staff':
      if (!canAccess('team')) return { section: 'dashboard' };
      return { section: 'team', staffSubTab: 'team' };

    case 'announcements':
      return { section: 'announcements' };

    case 'tasks':
      return { section: 'tasks' };

    case 'support-requests':
      return { section: 'support-requests' };

    case 'inventory':
      if (!canAccess('inventory')) return { section: 'dashboard' };
      return { section: 'inventory' };

    case 'reports':
      if (!canAccess('reports')) return { section: 'dashboard' };
      return { section: 'reports' };

    case 'settings':
      if (!canAccess('settings')) return { section: 'dashboard' };
      return { section: 'settings', settingsSubTab: 'club' };

    case 'website':
      if (!canAccess('website')) return { section: 'dashboard' };
      return { section: 'website' };

    default:
      return { section: 'dashboard' };
  }
}

export const PERMISSION_TOGGLE_DEFINITIONS: {
  key: keyof StaffPermissionSet;
  label: string;
  description: string;
  category: 'Operations' | 'Financials' | 'Content & Leads' | 'Administration';
}[] = [
  {
    key: 'viewMembers',
    label: 'View Member Directory',
    description: 'Access searchable list and member profiles.',
    category: 'Operations',
  },
  {
    key: 'editMembers',
    label: 'Assign Staff & Edit Members',
    description: 'Assign trainers/staff and update member rosters.',
    category: 'Operations',
  },
  {
    key: 'preRegisterMembers',
    label: 'Pre-Register Gym Members',
    description: 'Create physical gym member profiles and generate permanent Gym Member IDs before online signup.',
    category: 'Operations',
  },
  {
    key: 'inviteMembers',
    label: 'Invite Existing Members to Online Portal',
    description: 'Generate, resend, and cancel single-use activation invitations for existing gym members.',
    category: 'Operations',
  },
  {
    key: 'viewAttendance',
    label: 'View Attendance & Check-Ins',
    description: 'View member front-desk check-ins and staff QR duty logs.',
    category: 'Operations',
  },
  {
    key: 'manualAttendanceCorrection',
    label: 'Manual Attendance Corrections',
    description: 'Record or adjust walk-in and correction logs.',
    category: 'Operations',
  },
  {
    key: 'viewMemberships',
    label: 'View Membership Plans & Status',
    description: 'Inspect member subscription plans and expiry schedules.',
    category: 'Operations',
  },
  {
    key: 'manageMemberships',
    label: 'Create & Edit Membership Plans',
    description: 'Configure plans, pricing, and ladies-only timing rules.',
    category: 'Operations',
  },
  {
    key: 'viewClasses',
    label: 'View Group Classes',
    description: 'View scheduled classes, rosters, and bookings.',
    category: 'Operations',
  },
  {
    key: 'manageClasses',
    label: 'Manage Class Schedules',
    description: 'Create classes, adjust capacities, and assign coaches.',
    category: 'Operations',
  },
  {
    key: 'viewTrainers',
    label: 'View Trainer Directory',
    description: 'Inspect trainer profiles, loads, and specializations.',
    category: 'Operations',
  },
  {
    key: 'manageTrainers',
    label: 'Manage Trainer Assignments',
    description: 'Assign members and update coaching profiles.',
    category: 'Operations',
  },
  {
    key: 'viewPayments',
    label: 'View Payments & Receipts',
    description: 'View order records, payment modes, and printable receipts.',
    category: 'Financials',
  },
  {
    key: 'verifyPayments',
    label: 'Verify & Activate Payments',
    description: 'Confirm pending UPI/desk payments to activate passes.',
    category: 'Financials',
  },
  {
    key: 'viewReports',
    label: 'Access Operational Reports',
    description: 'View attendance, retention, and class analytics.',
    category: 'Financials',
  },
  {
    key: 'viewFinancialReports',
    label: 'View Revenue & Financial Reports',
    description: 'View monthly revenue totals and financial breakdowns.',
    category: 'Financials',
  },
  {
    key: 'viewEnquiries',
    label: 'View Visitor Enquiries',
    description: 'Inspect callback requests and walk-in lead inquiries.',
    category: 'Content & Leads',
  },
  {
    key: 'manageEnquiries',
    label: 'Update Enquiries & Follow-ups',
    description: 'Change lead status, add notes, and assign staff.',
    category: 'Content & Leads',
  },
  {
    key: 'sendAnnouncements',
    label: 'Publish Announcements',
    description: 'Create, edit, pin, and archive member and staff announcements.',
    category: 'Content & Leads',
  },
  {
    key: 'manageTasks',
    label: 'Create & Manage Staff Tasks',
    description: 'Assign operational tasks, monitor deadlines, reassign work, and review completions.',
    category: 'Operations',
  },
  {
    key: 'manageSupportRequests',
    label: 'Manage & Approve Support Requests',
    description: 'Assign staff and member requests, approve/reject leave or operational requests, and add internal notes.',
    category: 'Operations',
  },
  {
    key: 'manageCrowdSettings',
    label: 'Configure Crowd Capacity Thresholds',
    description: 'Adjust gym safe capacity limits and warning percentages.',
    category: 'Administration',
  },
  {
    key: 'manageSettings',
    label: 'Edit Gym Rules & Facility Settings',
    description: 'Modify operating hours, floor rules, and policies.',
    category: 'Administration',
  },
  {
    key: 'viewStaff',
    label: 'View Staff Directory & Schedules',
    description: 'View employee profiles, team schedules, and directory info.',
    category: 'Administration',
  },
  {
    key: 'viewStaffAttendance',
    label: 'View Team Staff Attendance',
    description: 'View all staff check-ins, live duty status, history, and daily metrics.',
    category: 'Administration',
  },
  {
    key: 'manageStaffAttendance',
    label: 'Manage & Adjust Staff Attendance',
    description: 'Clock staff in/out manually, flag missed check-outs, and adjust records with audit reasons.',
    category: 'Administration',
  },
  {
    key: 'approveStaffAttendanceCorrections',
    label: 'Approve Staff Correction Requests',
    description: 'Approve or reject staff attendance correction requests while preserving original timestamps.',
    category: 'Administration',
  },
  {
    key: 'exportStaffAttendanceReports',
    label: 'Export Staff Attendance Reports (CSV)',
    description: 'Generate and export daily, weekly, monthly, and staff-wise attendance reports.',
    category: 'Administration',
  },
  {
    key: 'manageStaff',
    label: 'Invite & Manage Staff Team',
    description: 'Add/edit staff profiles, assign non-owner roles, approve schedules, and activate/deactivate staff.',
    category: 'Administration',
  },
  {
    key: 'viewStaffSalary',
    label: 'View & Record Staff Salaries (Private)',
    description: 'Restricted access to employee salary structures and salary payment history.',
    category: 'Financials',
  },
  {
    key: 'viewInventory',
    label: 'View Gym Inventory & Stock',
    description: 'Inspect equipment, supplies, and low-stock alerts.',
    category: 'Operations',
  },
  {
    key: 'manageInventory',
    label: 'Manage Inventory & Stock Movements',
    description: 'Add items, adjust quantities, and record usage/damage.',
    category: 'Operations',
  },
];
