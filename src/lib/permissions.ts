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
  viewAttendance: true,
  manualAttendanceCorrection: true,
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
  viewAttendance: true,
  manualAttendanceCorrection: true,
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
  viewReports: true,
  viewFinancialReports: false,
  viewStaff: true,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: true,
  manageInventory: true,
  manageSettings: true,
  manageCrowdSettings: true,
};

export const RECEPTIONIST_PERMISSIONS: StaffPermissionSet = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: false,
  viewAttendance: true,
  manualAttendanceCorrection: false,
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
  viewReports: false,
  viewFinancialReports: false,
  viewStaff: false,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: true,
  manageInventory: false,
  manageSettings: false,
  manageCrowdSettings: false,
};

export const TRAINER_PERMISSIONS: StaffPermissionSet = {
  viewDashboard: true,
  viewMembers: true,
  editMembers: false,
  viewAttendance: true,
  manualAttendanceCorrection: false,
  viewMemberships: false,
  manageMemberships: false,
  viewPayments: false,
  verifyPayments: false,
  viewClasses: true,
  manageClasses: false,
  viewTrainers: true,
  manageTrainers: false,
  viewGymContent: true,
  manageGymContent: true,
  viewEnquiries: false,
  manageEnquiries: false,
  viewCommunication: true,
  sendAnnouncements: false,
  viewReports: false,
  viewFinancialReports: false,
  viewStaff: false,
  manageStaff: false,
  viewStaffSalary: false,
  viewInventory: true,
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
  viewAttendance: true,
  manualAttendanceCorrection: true,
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
  perms: StaffPermissionSet
): boolean {
  switch (section) {
    case 'dashboard':
      return perms.viewDashboard;
    case 'members':
      return perms.viewMembers;
    case 'verification':
      return perms.viewMembers || perms.verifyPayments;
    case 'attendance':
      return perms.viewAttendance;
    case 'memberships':
      return perms.viewMemberships;
    case 'payments':
      return perms.viewPayments;
    case 'classes':
      return perms.viewClasses;
    case 'trainers':
      return perms.viewTrainers;
    case 'content':
      return perms.viewGymContent;
    case 'enquiries':
      return perms.viewEnquiries;
    case 'communication':
      return perms.viewCommunication;
    case 'reports':
      return perms.viewReports;
    case 'inventory':
      return perms.viewInventory;
    case 'staff':
      return perms.viewStaff || perms.manageStaff;
    case 'settings':
      return perms.manageSettings || perms.manageStaff || perms.manageCrowdSettings;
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
    key: 'manageGymContent',
    label: 'Publish & Edit Gym Content',
    description: 'Create, edit, publish, and delete Gym library assets.',
    category: 'Content & Leads',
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
    description: 'Send member and staff communication notices.',
    category: 'Content & Leads',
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
    description: 'View employee profiles, duty attendance, and team schedules.',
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
