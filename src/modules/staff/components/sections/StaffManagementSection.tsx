/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Dumbbell,
  Edit3,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { CustomCheckbox } from '../../../../components/ui/CustomCheckbox';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { CustomTimePicker } from '../../../../components/ui/CustomTimePicker';
import { getStaffRoleLabel } from '../../../../lib/permissions';
import {
  ALL_WEEKDAYS,
  canAccessStaffSalary,
  canModifyStaffTarget,
  computeStaffOverviewMetrics,
  deduplicateStaffRoster,
  formatWeekdayShortList,
  getStaffPortalRoleNormalized,
  getTodayStaffAttendanceForMember,
  hasActiveShiftCheckIn,
  isStaffAccountActive,
  normalizeWeeklySchedule,
  resolveStaffEmploymentStatus,
} from '../../../../lib/staffManagementUtils';
import {
  StaffDutyAttendanceRecord,
  StaffEmploymentStatus,
  StaffPortalRole,
  StaffRoleRecord,
  StaffSalaryFrequency,
  StaffSalaryPaymentMethod,
  StaffSalaryPaymentRecord,
  StaffSalaryProfileRecord,
  StaffScheduleChangeRequest,
  StaffShiftType,
  StaffWeeklySchedule,
  WeekdayKey,
} from '../../../../types/platform';
import { formatInr, StaffPortalSharedProps } from '../../types/staffPortal';

export interface AddStaffAccountInput {
  displayName: string;
  email: string;
  phone?: string;
  role: 'owner' | 'manager' | 'receptionist' | 'trainer';
  joiningDate?: string;
  employmentStatus: StaffEmploymentStatus;
  responsibilities?: string;
  specialty?: string;
  qualifications?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  photoURL?: string;
  weeklySchedule: StaffWeeklySchedule;
  issueInvite: boolean;
}

interface StaffManagementSectionProps extends StaffPortalSharedProps {
  staffDutyRecords: StaffDutyAttendanceRecord[];
  staffSalaryProfiles: StaffSalaryProfileRecord[];
  staffSalaryPayments: StaffSalaryPaymentRecord[];
  scheduleRequests: StaffScheduleChangeRequest[];
  onAddStaffAccount: (input: AddStaffAccountInput) => Promise<void>;
  onUpdateStaffRoleAccount: (
    row: StaffRoleRecord,
    updates: Partial<StaffRoleRecord>
  ) => Promise<void>;
  onRevokeInvitation: (inviteId: string) => Promise<void>;
  onManualStaffClockToggle: (
    staff: StaffRoleRecord,
    shiftType: StaffShiftType,
    notes?: string
  ) => Promise<void>;
  onSaveStaffSchedule: (staff: StaffRoleRecord, schedule: StaffWeeklySchedule) => Promise<void>;
  onSubmitScheduleRequest: (input: {
    requestedDays: WeekdayKey[];
    requestedStartTime: string;
    requestedEndTime: string;
    reason: string;
  }) => Promise<void>;
  onReviewScheduleRequest: (
    request: StaffScheduleChangeRequest,
    decision: 'approved' | 'rejected',
    reviewNotes?: string
  ) => Promise<void>;
  onSaveSalaryProfile: (profile: StaffSalaryProfileRecord) => Promise<void>;
  onRecordSalaryPayment: (payment: StaffSalaryPaymentRecord) => Promise<void>;
  controlledTab?: TeamInternalTab;
  hideInternalSubTabBar?: boolean;
  onTabChange?: (tab: TeamInternalTab) => void;
}

export type TeamInternalTab = 'directory' | 'schedules' | 'invitations' | 'salaries';

const EMPLOYMENT_STATUS_LABELS: Record<StaffEmploymentStatus, string> = {
  active: 'Active',
  on_leave: 'On Leave',
  inactive: 'Inactive',
};

const SALARY_FREQUENCY_LABELS: Record<StaffSalaryFrequency, string> = {
  monthly: 'Monthly',
  biweekly: 'Bi-Weekly',
  weekly: 'Weekly',
  per_session: 'Per Session',
};

const SALARY_METHOD_LABELS: Record<StaffSalaryPaymentMethod, string> = {
  bank_transfer: 'Bank Transfer',
  upi: 'UPI',
  cash: 'Cash',
  card: 'Card',
  cheque: 'Cheque',
};

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRoleBadgeClasses(role: StaffPortalRole): string {
  switch (role) {
    case 'owner':
      return 'border-[#5C1A20] bg-[#210A0C] text-[#FCA5A5]';
    case 'manager':
      return 'border-[#1E3A8A] bg-[#0B1736] text-[#93C5FD]';
    case 'receptionist':
      return 'border-[#78350F] bg-[#291404] text-[#FCD34D]';
    case 'trainer':
      return 'border-[#065F46] bg-[#06241B] text-[#6EE7B7]';
  }
}

export const StaffManagementSection: React.FC<StaffManagementSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  members = [],
  scheduleSessions = [],
  staffRoles = [],
  invitations = [],
  staffDutyRecords = [],
  staffSalaryProfiles = [],
  staffSalaryPayments = [],
  scheduleRequests = [],
  onAddStaffAccount,
  onUpdateStaffRoleAccount,
  onRevokeInvitation,
  onManualStaffClockToggle,
  onSaveStaffSchedule,
  onSubmitScheduleRequest,
  onReviewScheduleRequest,
  onSaveSalaryProfile,
  onRecordSalaryPayment,
  onSetError,
  controlledTab,
  hideInternalSubTabBar = false,
  onTabChange,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const isOwner = staffRole === 'owner';
  const canManageStaff = isOwner || Boolean(staffPermissions.manageStaff);
  const canViewSalary = canAccessStaffSalary(staffRole, staffPermissions);

  const roster = useMemo(() => deduplicateStaffRoster(staffRoles), [staffRoles]);
  const overview = useMemo(
    () => computeStaffOverviewMetrics(roster, staffDutyRecords),
    [roster, staffDutyRecords]
  );

  const [internalTab, setInternalTab] = useState<TeamInternalTab>(controlledTab || 'directory');
  const rawActiveTab: TeamInternalTab = controlledTab || internalTab;
  const activeTab: TeamInternalTab =
    rawActiveTab === 'salaries' && !canViewSalary ? 'directory' : rawActiveTab;
  const setActiveTab = (next: TeamInternalTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | StaffPortalRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StaffEmploymentStatus>('all');

  // Selected profile modal
  const [selectedStaffUid, setSelectedStaffUid] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<'details' | 'attendance' | 'schedule' | 'salary'>('details');

  const selectedStaff = useMemo(
    () => roster.find((r) => r.uid === selectedStaffUid) || null,
    [roster, selectedStaffUid]
  );

  // Add / Edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<StaffRoleRecord | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  const [fName, setFName] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fRole, setFRole] = useState<'owner' | 'manager' | 'receptionist' | 'trainer'>('trainer');
  const [fJoiningDate, setFJoiningDate] = useState('');
  const [fEmpStatus, setFEmpStatus] = useState<StaffEmploymentStatus>('active');
  const [fResponsibilities, setFResponsibilities] = useState('');
  const [fSpecialty, setFSpecialty] = useState('');
  const [fQualifications, setFQualifications] = useState('');
  const [fAddress, setFAddress] = useState('');
  const [fEmergencyName, setFEmergencyName] = useState('');
  const [fEmergencyPhone, setFEmergencyPhone] = useState('');
  const [fWorkDays, setFWorkDays] = useState<WeekdayKey[]>([
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ]);
  const [fShiftStart, setFShiftStart] = useState('06:00');
  const [fShiftEnd, setFShiftEnd] = useState('14:00');
  const [fIssueInvite, setFIssueInvite] = useState(true);

  // Inline schedule edit inside Profile > Schedule
  const [schedDays, setSchedDays] = useState<WeekdayKey[]>([]);
  const [schedStart, setSchedStart] = useState('06:00');
  const [schedEnd, setSchedEnd] = useState('14:00');
  const [schedNotes, setSchedNotes] = useState('');
  const [schedBusy, setSchedBusy] = useState(false);

  // Self schedule change request modal
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [reqDays, setReqDays] = useState<WeekdayKey[]>(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
  const [reqStart, setReqStart] = useState('10:00');
  const [reqEnd, setReqEnd] = useState('18:00');
  const [reqReason, setReqReason] = useState('');
  const [reqBusy, setReqBusy] = useState(false);

  // Review schedule request notes
  const [reviewingRequestId, setReviewingRequestId] = useState<string | null>(null);
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});

  // Private salary editor & payment recorder (only usable when canViewSalary)
  const [salAmount, setSalAmount] = useState('');
  const [salFreq, setSalFreq] = useState<StaffSalaryFrequency>('monthly');
  const [salNotes, setSalNotes] = useState('');
  const [salBusy, setSalBusy] = useState(false);

  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<StaffSalaryPaymentMethod>('bank_transfer');
  const [payNotes, setPayNotes] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roster.filter((st) => {
      const normalizedRole = getStaffPortalRoleNormalized(st.role);
      const empStatus = resolveStaffEmploymentStatus(st);
      const matchesSearch =
        !q ||
        st.displayName.toLowerCase().includes(q) ||
        st.email.toLowerCase().includes(q) ||
        (st.phone || '').toLowerCase().includes(q) ||
        (st.responsibilities || '').toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || normalizedRole === roleFilter;
      const matchesStatus = statusFilter === 'all' || empStatus === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [roster, searchQuery, roleFilter, statusFilter]);

  const pendingScheduleRequests = useMemo(
    () => scheduleRequests.filter((r) => r.status === 'pending'),
    [scheduleRequests]
  );

  const openAddModal = () => {
    setEditingTarget(null);
    setFName('');
    setFEmail('');
    setFPhone('');
    setFRole('trainer');
    setFJoiningDate(new Date().toISOString().slice(0, 10));
    setFEmpStatus('active');
    setFResponsibilities('');
    setFSpecialty('');
    setFQualifications('');
    setFAddress('');
    setFEmergencyName('');
    setFEmergencyPhone('');
    setFWorkDays(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    setFShiftStart('06:00');
    setFShiftEnd('14:00');
    setFIssueInvite(true);
    setEditorOpen(true);
  };

  const openEditModal = (st: StaffRoleRecord) => {
    const normalizedRole = getStaffPortalRoleNormalized(st.role);
    const schedule = normalizeWeeklySchedule(st.weeklySchedule);
    setEditingTarget(st);
    setFName(st.displayName);
    setFEmail(st.email);
    setFPhone(st.phone || '');
    setFRole(normalizedRole);
    setFJoiningDate(st.joiningDate || '');
    setFEmpStatus(resolveStaffEmploymentStatus(st));
    setFResponsibilities(st.responsibilities || '');
    setFSpecialty(st.specialty || '');
    setFQualifications(st.qualifications || '');
    setFAddress(st.address || '');
    setFEmergencyName(st.emergencyContactName || '');
    setFEmergencyPhone(st.emergencyContactPhone || '');
    setFWorkDays(schedule.workingDays);
    setFShiftStart(schedule.startTime);
    setFShiftEnd(schedule.endTime);
    setFIssueInvite(false);
    setEditorOpen(true);
  };

  const openProfile = (st: StaffRoleRecord, initialTab: typeof profileTab = 'details') => {
    setSelectedStaffUid(st.uid);
    setProfileTab(initialTab === 'salary' && !canViewSalary ? 'details' : initialTab);
    const sched = normalizeWeeklySchedule(st.weeklySchedule);
    setSchedDays(sched.workingDays);
    setSchedStart(sched.startTime);
    setSchedEnd(sched.endTime);
    setSchedNotes(sched.notes || '');

    if (canViewSalary) {
      const existingSalary = staffSalaryProfiles.find((p) => p.staffUid === st.uid);
      setSalAmount(existingSalary ? String(existingSalary.salaryAmountInr) : '');
      setSalFreq(existingSalary?.paymentFrequency || 'monthly');
      setSalNotes(existingSalary?.notes || '');
      setPayAmount(existingSalary ? String(existingSalary.salaryAmountInr) : '');
      setPayDate(new Date().toISOString().slice(0, 10));
      setPayMethod('bank_transfer');
      setPayNotes('');
    }
  };

  const toggleDayInList = (days: WeekdayKey[], day: WeekdayKey): WeekdayKey[] => {
    if (days.includes(day)) {
      return days.filter((d) => d !== day);
    }
    return ALL_WEEKDAYS.filter((d) => days.includes(d) || d === day);
  };

  const handleSaveStaffForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStaff) {
      onSetError('Your role does not have permission to manage staff records.');
      return;
    }
    if (!fName.trim()) {
      onSetError('Please enter the staff member full name.');
      return;
    }
    if (!editingTarget && !fEmail.trim()) {
      onSetError('Please enter a valid email address for the staff account.');
      return;
    }
    if (fRole === 'owner' && !isOwner) {
      onSetError('Managers cannot grant Owner permissions.');
      return;
    }

    setFormBusy(true);
    try {
      const schedulePayload: StaffWeeklySchedule = {
        workingDays: fWorkDays.length > 0 ? fWorkDays : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        startTime: fShiftStart || '06:00',
        endTime: fShiftEnd || '14:00',
        updatedAtIso: new Date().toISOString(),
      };

      if (editingTarget) {
        const check = canModifyStaffTarget(staffRole, staffPermissions, editingTarget, {
          role: fRole,
          active: fEmpStatus !== 'inactive',
          employmentStatus: fEmpStatus,
        });
        if (!check.allowed) {
          onSetError(check.reason || 'Permission denied.');
          return;
        }
        await onUpdateStaffRoleAccount(editingTarget, {
          displayName: fName.trim().slice(0, 80),
          phone: fPhone.trim() || undefined,
          role: fRole,
          active: fEmpStatus !== 'inactive',
          employmentStatus: fEmpStatus,
          joiningDate: fJoiningDate || undefined,
          responsibilities: fResponsibilities.trim() || undefined,
          specialty: fSpecialty.trim() || undefined,
          qualifications: fQualifications.trim() || undefined,
          address: fAddress.trim() || undefined,
          emergencyContactName: fEmergencyName.trim() || undefined,
          emergencyContactPhone: fEmergencyPhone.trim() || undefined,
          weeklySchedule: schedulePayload,
        });
      } else {
        await onAddStaffAccount({
          displayName: fName.trim().slice(0, 80),
          email: fEmail.trim().toLowerCase().slice(0, 160),
          phone: fPhone.trim() || undefined,
          role: fRole,
          joiningDate: fJoiningDate || new Date().toISOString().slice(0, 10),
          employmentStatus: fEmpStatus,
          responsibilities: fResponsibilities.trim() || undefined,
          specialty: fSpecialty.trim() || undefined,
          qualifications: fQualifications.trim() || undefined,
          address: fAddress.trim() || undefined,
          emergencyContactName: fEmergencyName.trim() || undefined,
          emergencyContactPhone: fEmergencyPhone.trim() || undefined,
          weeklySchedule: schedulePayload,
          issueInvite: fIssueInvite,
        });
      }
      setEditorOpen(false);
    } finally {
      setFormBusy(false);
    }
  };

  const handleToggleAccess = async (st: StaffRoleRecord) => {
    const nextActive = !isStaffAccountActive(st);
    const check = canModifyStaffTarget(staffRole, staffPermissions, st, {
      active: nextActive,
      employmentStatus: nextActive ? 'active' : 'inactive',
    });
    if (!check.allowed) {
      onSetError(check.reason || 'Permission denied.');
      return;
    }
    await onUpdateStaffRoleAccount(st, {
      active: nextActive,
      employmentStatus: nextActive ? 'active' : 'inactive',
    });
  };

  const handleSaveProfileSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff) return;
    setSchedBusy(true);
    try {
      await onSaveStaffSchedule(selectedStaff, {
        workingDays: schedDays.length > 0 ? schedDays : ['Monday'],
        startTime: schedStart || '06:00',
        endTime: schedEnd || '14:00',
        notes: schedNotes.trim() || undefined,
        updatedAtIso: new Date().toISOString(),
      });
    } finally {
      setSchedBusy(false);
    }
  };

  const handleSaveProfileSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff || !canViewSalary) return;
    const amt = Number(salAmount);
    if (!Number.isFinite(amt) || amt < 0) {
      onSetError('Enter a valid non-negative salary amount.');
      return;
    }
    setSalBusy(true);
    try {
      await onSaveSalaryProfile({
        staffUid: selectedStaff.uid,
        salaryAmountInr: Math.round(amt),
        paymentFrequency: salFreq,
        notes: salNotes.trim() || undefined,
        updatedByUid: currentStaffUid,
        updatedByName: currentStaffName,
        updatedAtIso: new Date().toISOString(),
      });
    } finally {
      setSalBusy(false);
    }
  };

  const handleRecordProfilePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff || !canViewSalary) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onSetError('Salary payment amount must be greater than 0.');
      return;
    }
    setPayBusy(true);
    try {
      const paymentId = `salpay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      await onRecordSalaryPayment({
        paymentId,
        staffUid: selectedStaff.uid,
        staffName: selectedStaff.displayName,
        amountInr: Math.round(amt),
        paymentDateIso: payDate || new Date().toISOString().slice(0, 10),
        paymentFrequency: salFreq,
        paymentMethod: payMethod,
        notes: payNotes.trim() || undefined,
        recordedByUid: currentStaffUid,
        recordedByName: currentStaffName,
        createdAtIso: new Date().toISOString(),
      });
      setPayNotes('');
    } finally {
      setPayBusy(false);
    }
  };

  const handleCreateScheduleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqReason.trim()) {
      onSetError('Please provide a reason for the schedule change request.');
      return;
    }
    setReqBusy(true);
    try {
      await onSubmitScheduleRequest({
        requestedDays: reqDays.length > 0 ? reqDays : ['Monday'],
        requestedStartTime: reqStart || '06:00',
        requestedEndTime: reqEnd || '14:00',
        reason: reqReason.trim(),
      });
      setReqReason('');
      setRequestModalOpen(false);
    } finally {
      setReqBusy(false);
    }
  };

  // Profile scoped computed data
  const selectedAttendanceHistory = useMemo(() => {
    if (!selectedStaff) return [];
    return staffDutyRecords
      .filter((r) => r.staffId === selectedStaff.uid)
      .sort((a, b) => b.clockInIso.localeCompare(a.clockInIso));
  }, [selectedStaff, staffDutyRecords]);

  const selectedTodayAttendance = useMemo(() => {
    if (!selectedStaff) return null;
    return getTodayStaffAttendanceForMember(selectedStaff.uid, staffDutyRecords);
  }, [selectedStaff, staffDutyRecords]);

  const selectedAssignedMembers = useMemo(() => {
    if (!selectedStaff) return [];
    return members.filter((m) => m.assignedTrainerId === selectedStaff.uid);
  }, [selectedStaff, members]);

  const selectedAssignedClasses = useMemo(() => {
    if (!selectedStaff) return [];
    const nameLower = selectedStaff.displayName.toLowerCase();
    return scheduleSessions.filter(
      (s) =>
        s.status !== 'cancelled' &&
        (s.trainerLabel.toLowerCase().includes(nameLower) ||
          nameLower.includes(s.trainerLabel.toLowerCase()))
    );
  }, [selectedStaff, scheduleSessions]);

  const selectedSalaryPayments = useMemo(() => {
    if (!selectedStaff || !canViewSalary) return [];
    return staffSalaryPayments
      .filter((p) => p.staffUid === selectedStaff.uid)
      .sort((a, b) => b.paymentDateIso.localeCompare(a.paymentDateIso));
  }, [selectedStaff, staffSalaryPayments, canViewSalary]);

  const selectedScheduleRequests = useMemo(() => {
    if (!selectedStaff) return [];
    return scheduleRequests
      .filter((r) => r.staffUid === selectedStaff.uid)
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }, [selectedStaff, scheduleRequests]);

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <UserCog className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Staff Management System</span>
          </h2>
          <p className="text-xs text-[#A3A3A3]">
            Centralized team profiles, roles, shift attendance, working schedules, and private compensation records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRequestModalOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] transition-colors hover:border-[#404040] hover:text-white cursor-pointer"
          >
            <CalendarClock className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Request Schedule Change</span>
          </button>

          {canManageStaff && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Add Staff Member</span>
            </button>
          )}
        </div>
      </div>

      {/* 1. STAFF OVERVIEW KPI STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
        <div className="bg-[#121212] p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            <span>Total Staff</span>
            <Users className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">{overview.totalStaff}</p>
          <p className="text-xs text-[#737373]">Registered accounts</p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            <span>Active Staff</span>
            <UserCheck className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className={`text-[20px] leading-tight font-semibold tabular-nums ${overview.activeStaff > 0 ? 'text-[#10B981]' : 'text-white'}`}>{overview.activeStaff}</p>
          <p className="text-xs text-[#737373]">Portal access enabled</p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            <span>Inactive Staff</span>
            <UserX className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">{overview.inactiveStaff}</p>
          <p className="text-xs text-[#737373]">Deactivated / history kept</p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            <span>Present Today</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">{overview.presentTodayCount}</p>
          <p className="text-xs text-[#737373]">Checked in today</p>
        </div>

        <div className="bg-[#121212] p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            <span>Absent Today</span>
            <AlertTriangle className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className={`text-[20px] leading-tight font-semibold tabular-nums ${overview.absentTodayCount > 0 ? 'text-[#F59E0B]' : 'text-white'}`}>{overview.absentTodayCount}</p>
          <p className="text-xs text-[#737373]">Active, not checked in</p>
        </div>
      </div>

      {/* SUB-TABS */}
      {!hideInternalSubTabBar && (
        <div
          role="tablist"
          aria-label="Team management tabs"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#262626] bg-[#121212] p-1"
        >
          {[
            { id: 'directory' as const, label: `Staff Directory (${roster.length})`, icon: Users, show: true },
            {
              id: 'schedules' as const,
              label: `Schedules & Requests${
                pendingScheduleRequests.length > 0 ? ` (${pendingScheduleRequests.length} Pending)` : ''
              }`,
              icon: Calendar,
              show: true,
            },
            { id: 'invitations' as const, label: `Invitations (${invitations.length})`, icon: Mail, show: true },
            { id: 'salaries' as const, label: 'Salaries', icon: CreditCard, show: canViewSalary },
          ]
            .filter((t) => t.show)
            .map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`relative inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="team-internal-subtab-pill"
                      className="absolute inset-0 bg-[#DC2626]"
                      style={{ borderRadius: 8 }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                      }
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" strokeWidth={1.75} />
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
        </div>
      )}

      {/* TAB 1: STAFF DIRECTORY */}
      {activeTab === 'directory' && (
        <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by staff name, phone, email, or responsibility..."
                className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] pl-8 pr-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="w-40">
              <CustomSelect
                value={roleFilter}
                onChange={(val) => setRoleFilter(val as 'all' | StaffPortalRole)}
                ariaLabel="Filter by staff role"
                options={[
                  { value: 'all', label: 'All Roles' },
                  { value: 'owner', label: 'Owner' },
                  { value: 'manager', label: 'Manager' },
                  { value: 'receptionist', label: 'Receptionist' },
                  { value: 'trainer', label: 'Trainer' },
                ]}
              />
            </div>

            <div className="w-40">
              <CustomSelect
                value={statusFilter}
                onChange={(val) => setStatusFilter(val as 'all' | StaffEmploymentStatus)}
                ariaLabel="Filter by employment status"
                align="right"
                options={[
                  { value: 'all', label: 'All Statuses' },
                  { value: 'active', label: 'Active' },
                  { value: 'on_leave', label: 'On Leave' },
                  { value: 'inactive', label: 'Inactive' },
                ]}
              />
            </div>
          </div>

          {filteredRoster.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">No staff members match your filters.</p>
              <p className="text-xs text-[#A3A3A3]">Try clearing the search query or filters above.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#303030] bg-[#101010]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Assigned Role</th>
                    <th className="py-3 px-4">Joining Date</th>
                    <th className="py-3 px-4">Employment Status</th>
                    <th className="py-3 px-4">Today&apos;s Attendance</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303030]/70">
                  {filteredRoster.map((st) => {
                    const normalizedRole = getStaffPortalRoleNormalized(st.role);
                    const empStatus = resolveStaffEmploymentStatus(st);
                    const todayAtt = getTodayStaffAttendanceForMember(st.uid, staffDutyRecords);
                    const isTargetOwner = normalizedRole === 'owner';
                    const canToggleThis = canManageStaff && (!isTargetOwner || isOwner);
                    const initials = st.displayName
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();

                    return (
                      <tr key={st.uid} className="hover:bg-[#181818]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-full bg-[#222222] border border-[#303030] flex items-center justify-center text-[11px] font-bold text-[#EF4444] shrink-0">
                              {initials || 'ST'}
                            </div>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openProfile(st, 'details')}
                                className="font-semibold text-white hover:text-[#EF4444] text-left cursor-pointer"
                              >
                                {st.displayName}
                              </button>
                              <p className="text-[11px] text-[#A3A3A3] truncate">{st.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#D4D4D4]">{st.phone || '—'}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getRoleBadgeClasses(
                              normalizedRole
                            )}`}
                          >
                            {getStaffRoleLabel(normalizedRole)}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#A3A3A3]">{st.joiningDate || '—'}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              empStatus === 'active'
                                ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                : empStatus === 'on_leave'
                                ? 'border-[#78350F] bg-[#291404] text-[#FCD34D]'
                                : 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                            }`}
                          >
                            {EMPLOYMENT_STATUS_LABELS[empStatus]}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-0.5">
                            <span
                              className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                todayAtt.status === 'on_duty'
                                  ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                                  : todayAtt.status === 'completed'
                                  ? 'border-[#1E3A8A] bg-[#0B1736] text-[#93C5FD]'
                                  : 'border-[#2B2B2B] bg-[#171717] text-[#A3A3A3]'
                              }`}
                            >
                              {todayAtt.status === 'on_duty'
                                ? 'Present (On Duty)'
                                : todayAtt.status === 'completed'
                                ? 'Checked Out'
                                : 'Absent / Not Clocked'}
                            </span>
                            {todayAtt.latestRecord && (
                              <p className="text-[10px] font-mono text-[#7E7E7E]">
                                In {todayAtt.checkInTimeLabel}
                                {todayAtt.latestRecord.clockOutIso
                                  ? ` · Out ${todayAtt.checkOutTimeLabel}`
                                  : ''}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openProfile(st, 'details')}
                              className="h-7 rounded border border-[#303030] bg-[#181818] px-2.5 text-[10px] font-bold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                            >
                              Profile
                            </button>
                            {canToggleThis && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(st)}
                                  className="h-7 rounded border border-[#303030] bg-[#181818] px-2 text-[10px] font-bold uppercase text-[#D4D4D4] hover:text-white cursor-pointer"
                                  title="Edit staff"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                                {!isTargetOwner && (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleAccess(st)}
                                    className={`h-7 rounded border px-2.5 text-[10px] font-bold uppercase cursor-pointer ${
                                      isStaffAccountActive(st)
                                        ? 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5] hover:bg-[#2A0E12]'
                                        : 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7] hover:bg-[#103324]'
                                    }`}
                                  >
                                    {isStaffAccountActive(st) ? 'Deactivate' : 'Activate'}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SCHEDULES & CHANGE REQUESTS */}
      {activeTab === 'schedules' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  Staff Working Schedules ({roster.length})
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Assigned weekly working days and shift timings across active staff.
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010] text-xs">
              {roster.map((st) => {
                const sched = normalizeWeeklySchedule(st.weeklySchedule);
                const normalizedRole = getStaffPortalRoleNormalized(st.role);
                const canEditThis = canManageStaff && (normalizedRole !== 'owner' || isOwner);
                return (
                  <div key={st.uid} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{st.displayName}</span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${getRoleBadgeClasses(
                            normalizedRole
                          )}`}
                        >
                          {getStaffRoleLabel(normalizedRole)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A3A3A3]">
                        Days: <span className="text-white">{formatWeekdayShortList(sched.workingDays)}</span>
                      </p>
                      <p className="text-[11px] font-mono text-[#6EE7B7]">
                        Shift: {sched.startTime} – {sched.endTime}
                        {sched.notes ? ` · ${sched.notes}` : ''}
                      </p>
                    </div>
                    {canEditThis && (
                      <button
                        type="button"
                        onClick={() => openProfile(st, 'schedule')}
                        className="h-8 rounded border border-[#303030] bg-[#181818] px-3 text-[10px] font-bold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                      >
                        Edit Schedule
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  Schedule Change Requests ({scheduleRequests.length})
                </h3>
                <p className="text-xs text-[#A3A3A3]">
                  Review staff shift change requests. Approving updates their assigned schedule automatically.
                </p>
              </div>
            </div>

            {scheduleRequests.length === 0 ? (
              <p className="text-xs text-[#A3A3A3] py-6 text-center">
                No schedule change requests submitted yet.
              </p>
            ) : (
              <div className="space-y-3">
                {scheduleRequests.map((req) => {
                  const isPending = req.status === 'pending';
                  const targetRow = roster.find((r) => r.uid === req.staffUid);
                  const isTargetOwner =
                    req.staffRole === 'owner' ||
                    targetRow?.role === 'owner' ||
                    targetRow?.role === 'admin';
                  const canReviewThis = canManageStaff && (!isTargetOwner || isOwner);

                  return (
                    <div
                      key={req.requestId}
                      className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-white">{req.staffName}</p>
                          <p className="text-[10px] uppercase text-[#A3A3A3]">
                            {getStaffRoleLabel(req.staffRole)} · {formatDateTime(req.createdAtIso)}
                          </p>
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            req.status === 'approved'
                              ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                              : req.status === 'rejected'
                              ? 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                              : 'border-[#78350F] bg-[#291404] text-[#FCD34D]'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>

                      <div className="rounded border border-[#303030] bg-[#181818] p-2.5 space-y-1">
                        <p className="text-[11px] text-white">
                          Requested Days: <span className="font-semibold">{formatWeekdayShortList(req.requestedDays)}</span>
                        </p>
                        <p className="text-[11px] font-mono text-[#93C5FD]">
                          Requested Hours: {req.requestedStartTime} – {req.requestedEndTime}
                        </p>
                        <p className="text-[11px] text-[#A3A3A3]">Reason: {req.reason}</p>
                      </div>

                      {req.reviewNotes && (
                        <p className="text-[11px] text-[#A3A3A3]">
                          Review Note ({req.reviewedByName || 'Manager'}): {req.reviewNotes}
                        </p>
                      )}

                      {isPending && canReviewThis && (
                        <div className="space-y-2 pt-1">
                          <input
                            type="text"
                            value={reviewNotesMap[req.requestId] || ''}
                            onChange={(e) =>
                              setReviewNotesMap((prev) => ({
                                ...prev,
                                [req.requestId]: e.target.value,
                              }))
                            }
                            placeholder="Optional approval or rejection note..."
                            className="w-full h-8 rounded border border-[#303030] bg-[#181818] px-2.5 text-[11px] text-white"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={reviewingRequestId === req.requestId}
                              onClick={async () => {
                                setReviewingRequestId(req.requestId);
                                try {
                                  await onReviewScheduleRequest(
                                    req,
                                    'approved',
                                    reviewNotesMap[req.requestId]
                                  );
                                } finally {
                                  setReviewingRequestId(null);
                                }
                              }}
                              className="flex-1 h-8 rounded bg-[#10B981] text-[10px] font-bold uppercase text-black hover:bg-[#34D399] cursor-pointer disabled:opacity-50"
                            >
                              Approve &amp; Apply
                            </button>
                            <button
                              type="button"
                              disabled={reviewingRequestId === req.requestId}
                              onClick={async () => {
                                setReviewingRequestId(req.requestId);
                                try {
                                  await onReviewScheduleRequest(
                                    req,
                                    'rejected',
                                    reviewNotesMap[req.requestId]
                                  );
                                } finally {
                                  setReviewingRequestId(null);
                                }
                              }}
                              className="flex-1 h-8 rounded border border-[#5C1A20] bg-[#1C0A0C] text-[10px] font-bold uppercase text-[#FCA5A5] hover:bg-[#2A0E12] cursor-pointer disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INVITATIONS */}
      {activeTab === 'invitations' && (
        <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Staff Google Sign-In Invitations ({invitations.length})
              </h3>
              <p className="text-xs text-[#A3A3A3]">
                Staff claim these invitations automatically when signing in with their invited Google email.
              </p>
            </div>
            {canManageStaff && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 text-xs font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Invite Staff</span>
              </button>
            )}
          </div>

          {invitations.length === 0 ? (
            <p className="text-xs text-[#A3A3A3] py-6 text-center">No staff invitations issued yet.</p>
          ) : (
            <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010] text-xs">
              {invitations.map((inv) => (
                <div key={inv.inviteId} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">{inv.fullName}</p>
                    <p className="text-[11px] text-[#A3A3A3]">
                      {inv.email} · Role: <span className="uppercase text-white">{inv.role}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        inv.status === 'accepted'
                          ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                          : inv.status === 'revoked'
                          ? 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                          : 'border-[#78350F] bg-[#291404] text-[#FCD34D]'
                      }`}
                    >
                      {inv.status}
                    </span>
                    {inv.status === 'pending' && canManageStaff && (
                      <button
                        type="button"
                        onClick={() => void onRevokeInvitation(inv.inviteId)}
                        className="h-7 rounded border border-[#5C1A20] bg-[#1C0A0C] px-2.5 text-[10px] font-bold uppercase text-[#FCA5A5] cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SALARIES OVERVIEW (REUSES EXISTING PROFILE SALARY EDITOR) */}
      {activeTab === 'salaries' && canViewSalary && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-[#EF4444]" />
                <span>Staff Salaries &amp; Payouts</span>
              </h3>
              <p className="text-xs text-[#A3A3A3] mt-0.5">
                View configured compensation profiles and open any staff profile to update salary details or record a payout.
              </p>
            </div>

            {roster.length === 0 ? (
              <p className="text-xs text-[#A3A3A3] py-6 text-center">No staff records found.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#303030]">
                <table className="w-full text-left text-xs min-w-[640px]">
                  <thead className="bg-[#101010] border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    <tr>
                      <th className="px-4 py-3">Staff Member</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Salary</th>
                      <th className="px-4 py-3">Frequency</th>
                      <th className="px-4 py-3">Last Payout</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] bg-[#181818]">
                    {roster.map((st) => {
                      const salProfile = staffSalaryProfiles.find((p) => p.staffUid === st.uid);
                      const staffPayments = staffSalaryPayments
                        .filter((p) => p.staffUid === st.uid)
                        .sort((a, b) => (b.paymentDateIso || '').localeCompare(a.paymentDateIso || ''));
                      const lastPay = staffPayments[0];
                      return (
                        <tr key={st.uid} className="hover:bg-[#202020]">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-white">{st.displayName}</p>
                            <p className="text-[11px] text-[#A3A3A3]">{st.email}</p>
                          </td>
                          <td className="px-4 py-3 uppercase text-[11px] text-[#D4D4D4]">
                            {getStaffRoleLabel(getStaffPortalRoleNormalized(st.role))}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-white tabular-nums">
                            {salProfile ? formatInr(salProfile.salaryAmountInr) : 'Not set'}
                          </td>
                          <td className="px-4 py-3 text-[#A3A3A3]">
                            {salProfile
                              ? SALARY_FREQUENCY_LABELS[salProfile.paymentFrequency] || salProfile.paymentFrequency
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-[#A3A3A3] tabular-nums">
                            {lastPay
                              ? `${formatInr(lastPay.amountInr)} · ${lastPay.paymentDateIso}`
                              : 'No payouts yet'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openProfile(st, 'salary')}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#101010] px-3 text-[11px] font-semibold uppercase tracking-wider text-white hover:border-[#DC2626] hover:text-[#EF4444] cursor-pointer"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              <span>Manage</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
            <h4 className="text-[13px] font-semibold text-white">
              Recent Salary Payouts ({staffSalaryPayments.length})
            </h4>
            {staffSalaryPayments.length === 0 ? (
              <p className="text-xs text-[#A3A3A3]">No salary payouts recorded yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#303030]">
                <table className="w-full text-left text-xs min-w-[560px]">
                  <thead className="bg-[#101010] border-b border-[#303030] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Staff Member</th>
                      <th className="px-4 py-2.5">Method</th>
                      <th className="px-4 py-2.5">Notes</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626]">
                    {[...staffSalaryPayments]
                      .sort((a, b) => (b.paymentDateIso || '').localeCompare(a.paymentDateIso || ''))
                      .slice(0, 20)
                      .map((pay) => (
                        <tr key={pay.paymentId} className="hover:bg-[#202020]">
                          <td className="px-4 py-2.5 font-mono text-[#A3A3A3] tabular-nums">
                            {pay.paymentDateIso}
                          </td>
                          <td className="px-4 py-2.5 text-white font-medium">
                            {pay.staffName || pay.staffUid}
                          </td>
                          <td className="px-4 py-2.5 text-[#D4D4D4]">
                            {SALARY_METHOD_LABELS[pay.paymentMethod] || pay.paymentMethod}
                          </td>
                          <td className="px-4 py-2.5 text-[#A3A3A3]">
                            {pay.notes || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#34D399] tabular-nums">
                            {formatInr(pay.amountInr)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STAFF PROFILE MODAL (4 TABS) */}
      <AnimatePresence>
      {selectedStaff && (
        <motion.div
          key="staff-profile-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setSelectedStaffUid(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-5 text-xs"
          >
            {/* Profile Modal Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#262626] pb-4">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-[#1E1E1E] border border-[#2E2E2E] flex items-center justify-center text-sm font-semibold text-white">
                  {selectedStaff.displayName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-semibold tracking-tight text-white">
                      {selectedStaff.displayName}
                    </h3>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getRoleBadgeClasses(
                        getStaffPortalRoleNormalized(selectedStaff.role)
                      )}`}
                    >
                      {getStaffRoleLabel(getStaffPortalRoleNormalized(selectedStaff.role))}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isStaffAccountActive(selectedStaff)
                          ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                          : 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                      }`}
                    >
                      {EMPLOYMENT_STATUS_LABELS[resolveStaffEmploymentStatus(selectedStaff)]}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A3A3A3] mt-1">
                    Staff ID: <span className="font-mono text-[#D4D4D4]">{selectedStaff.uid}</span> ·{' '}
                    {selectedStaff.email}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canManageStaff &&
                  (getStaffPortalRoleNormalized(selectedStaff.role) !== 'owner' || isOwner) && (
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedStaff)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 text-[11px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#EF4444]" />
                      <span>Edit Profile</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setSelectedStaffUid(null)}
                  className="text-[#A3A3A3] hover:text-white cursor-pointer"
                  aria-label="Close staff profile"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Profile Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#303030] pb-3">
              {[
                { id: 'details' as const, label: 'Personal & Employment', icon: Briefcase },
                { id: 'attendance' as const, label: 'Attendance & Work Info', icon: Clock },
                { id: 'schedule' as const, label: 'Working Schedule', icon: Calendar },
                ...(canViewSalary
                  ? [{ id: 'salary' as const, label: 'Salary Information (Private)', icon: Lock }]
                  : []),
              ].map((t) => {
                const Icon = t.icon;
                const active = profileTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setProfileTab(t.id)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold uppercase cursor-pointer ${
                      active
                        ? 'bg-[#DC2626] text-white'
                        : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* PROFILE TAB 1: PERSONAL & EMPLOYMENT */}
            {profileTab === 'details' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                    Personal Details
                  </p>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 border-b border-[#191919] pb-1.5">
                      <span className="text-[#A3A3A3]">Full Name</span>
                      <span className="font-semibold text-white">{selectedStaff.displayName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-[#191919] pb-1.5">
                      <span className="text-[#A3A3A3] flex items-center gap-1">
                        <Phone className="h-3 w-3" /> Phone Number
                      </span>
                      <span className="font-mono text-white">{selectedStaff.phone || 'Not provided'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-[#191919] pb-1.5">
                      <span className="text-[#A3A3A3] flex items-center gap-1">
                        <Mail className="h-3 w-3" /> Email
                      </span>
                      <span className="text-white">{selectedStaff.email}</span>
                    </div>
                    <div className="flex items-start justify-between gap-2 border-b border-[#191919] pb-1.5">
                      <span className="text-[#A3A3A3] flex items-center gap-1 shrink-0">
                        <MapPin className="h-3 w-3" /> Address
                      </span>
                      <span className="text-right text-white">{selectedStaff.address || 'Optional — Not set'}</span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[#A3A3A3] shrink-0">Emergency Contact</span>
                      <span className="text-right text-white">
                        {selectedStaff.emergencyContactName || selectedStaff.emergencyContactPhone
                          ? `${selectedStaff.emergencyContactName || 'Contact'} ${
                              selectedStaff.emergencyContactPhone
                                ? `(${selectedStaff.emergencyContactPhone})`
                                : ''
                            }`
                          : 'Optional — Not set'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                    Employment Details
                  </p>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 border-b border-[#191919] pb-1.5">
                      <span className="text-[#A3A3A3]">Staff ID</span>
                      <span className="font-mono text-white">{selectedStaff.uid}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-[#191919] pb-1.5">
                      <span className="text-[#A3A3A3]">Assigned Role</span>
                      <span className="font-semibold uppercase text-white">
                        {getStaffRoleLabel(getStaffPortalRoleNormalized(selectedStaff.role))}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-[#191919] pb-1.5">
                      <span className="text-[#A3A3A3]">Joining Date</span>
                      <span className="font-mono text-white">{selectedStaff.joiningDate || 'Not recorded'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-[#191919] pb-1.5">
                      <span className="text-[#A3A3A3]">Employment Status</span>
                      <span className="font-semibold text-white">
                        {EMPLOYMENT_STATUS_LABELS[resolveStaffEmploymentStatus(selectedStaff)]}
                      </span>
                    </div>
                    <div className="space-y-1 pt-0.5">
                      <span className="text-[#A3A3A3] block">Assigned Responsibilities</span>
                      <p className="text-white leading-relaxed">
                        {selectedStaff.responsibilities ||
                          selectedStaff.specialty ||
                          'Standard role duties'}
                      </p>
                    </div>
                    {selectedStaff.qualifications && (
                      <div className="space-y-0.5 pt-1">
                        <span className="text-[#A3A3A3] block">Certifications &amp; Qualifications</span>
                        <p className="text-[#93C5FD]">{selectedStaff.qualifications}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* PROFILE TAB 2: ATTENDANCE & WORK INFO */}
            {profileTab === 'attendance' && (
              <div className="space-y-4">
                {/* Today's Shift + Quick Clock */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                      Today&apos;s Attendance ({selectedTodayAttendance?.attendanceDateIso})
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-semibold text-white">
                        Status:{' '}
                        {selectedTodayAttendance?.status === 'on_duty'
                          ? 'Present (On Duty)'
                          : selectedTodayAttendance?.status === 'completed'
                          ? 'Checked Out'
                          : 'Not Checked In'}
                      </span>
                      <span className="font-mono text-[#6EE7B7]">
                        In: {selectedTodayAttendance?.checkInTimeLabel}
                      </span>
                      <span className="font-mono text-[#D4D4D4]">
                        Out: {selectedTodayAttendance?.checkOutTimeLabel}
                      </span>
                    </div>
                  </div>

                  {staffPermissions.viewAttendance && isStaffAccountActive(selectedStaff) && (
                    <button
                      type="button"
                      onClick={() => {
                        const isCurrentlyActive = hasActiveShiftCheckIn(
                          selectedStaff.uid,
                          staffDutyRecords
                        );
                        void onManualStaffClockToggle(
                          selectedStaff,
                          'Morning Shift (06:00 - 14:00)',
                          isCurrentlyActive ? 'Checked out from Staff Profile' : 'Checked in from Staff Profile'
                        );
                      }}
                      className={`h-9 rounded-lg px-4 text-xs font-bold uppercase cursor-pointer ${
                        selectedTodayAttendance?.status === 'on_duty'
                          ? 'bg-[#DC2626] text-white hover:bg-[#EF4444]'
                          : 'bg-[#10B981] text-black hover:bg-[#34D399]'
                      }`}
                    >
                      {selectedTodayAttendance?.status === 'on_duty' ? 'Clock Out Now' : 'Clock In Now'}
                    </button>
                  )}
                </div>

                {/* Trainer Work Assignments (Classes & Members) */}
                {(getStaffPortalRoleNormalized(selectedStaff.role) === 'trainer' ||
                  selectedAssignedMembers.length > 0 ||
                  selectedAssignedClasses.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444] flex items-center gap-1.5">
                        <Dumbbell className="h-3.5 w-3.5" /> Assigned Classes ({selectedAssignedClasses.length})
                      </p>
                      {selectedAssignedClasses.length === 0 ? (
                        <p className="text-[#7E7E7E]">No active classes assigned.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {selectedAssignedClasses.map((cls) => (
                            <div
                              key={cls.id}
                              className="rounded border border-[#303030] bg-[#181818] px-3 py-2 flex items-center justify-between"
                            >
                              <span className="font-semibold text-white">{cls.className}</span>
                              <span className="text-[11px] text-[#A3A3A3]">
                                {cls.day} · {cls.slotLabel}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444] flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5" /> Assigned Members ({selectedAssignedMembers.length})
                      </p>
                      {selectedAssignedMembers.length === 0 ? (
                        <p className="text-[#7E7E7E]">No members assigned to this coach yet.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {selectedAssignedMembers.map((mem) => (
                            <div
                              key={mem.uid}
                              className="rounded border border-[#303030] bg-[#181818] px-3 py-2 flex items-center justify-between"
                            >
                              <span className="font-semibold text-white">{mem.displayName}</span>
                              <span className="text-[10px] uppercase text-[#6EE7B7]">{mem.membershipStatus}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Attendance History */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Attendance History ({selectedAttendanceHistory.length} Records)
                  </p>
                  {selectedAttendanceHistory.length === 0 ? (
                    <p className="text-[#7E7E7E] py-4 text-center">No shift logs recorded yet for this employee.</p>
                  ) : (
                    <div className="max-h-60 overflow-x-auto overflow-y-auto rounded border border-[#303030]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#303030] text-[10px] font-bold uppercase text-[#A3A3A3]">
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Check-In</th>
                            <th className="py-2 px-3">Check-Out</th>
                            <th className="py-2 px-3">Method</th>
                            <th className="py-2 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#171717]">
                          {selectedAttendanceHistory.map((rec) => (
                            <tr key={rec.recordId}>
                              <td className="py-2 px-3 font-mono text-white">
                                {rec.clockInIso ? rec.clockInIso.slice(0, 10) : '—'}
                              </td>
                              <td className="py-2 px-3 font-mono text-[#6EE7B7]">
                                {rec.clockInIso
                                  ? new Date(rec.clockInIso).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : '—'}
                              </td>
                              <td className="py-2 px-3 font-mono text-[#D4D4D4]">
                                {rec.clockOutIso
                                  ? new Date(rec.clockOutIso).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : rec.status === 'on_duty'
                                  ? 'Active'
                                  : '—'}
                              </td>
                              <td className="py-2 px-3 text-[#A3A3A3]">
                                {rec.verifiedMethod === 'staff_qr_scan' ? 'QR Scan' : 'Terminal'}
                              </td>
                              <td className="py-2 px-3 uppercase text-[10px] font-bold text-white">
                                {rec.status === 'on_duty' ? 'On Duty' : 'Completed'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* PROFILE TAB 3: WORKING SCHEDULE */}
            {profileTab === 'schedule' && (
              <div className="space-y-4">
                <form
                  onSubmit={handleSaveProfileSchedule}
                  className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                        Assigned Weekly Working Schedule
                      </p>
                      <p className="text-[11px] text-[#A3A3A3]">
                        Set regular working days and shift start/end times for {selectedStaff.displayName}.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-semibold uppercase text-[#B8B8B8]">Working Days</label>
                    <div className="flex flex-wrap gap-2">
                      {ALL_WEEKDAYS.map((day) => {
                        const selected = schedDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            disabled={!canManageStaff}
                            onClick={() => setSchedDays((prev) => toggleDayInList(prev, day))}
                            className={`h-8 rounded-lg px-3 text-[11px] font-semibold uppercase cursor-pointer disabled:opacity-60 ${
                              selected
                                ? 'bg-[#DC2626] text-white'
                                : 'border border-[#303030] bg-[#181818] text-[#A3A3A3]'
                            }`}
                          >
                            {day.slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Shift Start Time
                      </label>
                      <CustomTimePicker
                        disabled={!canManageStaff}
                        value={schedStart}
                        onChange={setSchedStart}
                        ariaLabel="Shift start time"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Shift End Time
                      </label>
                      <CustomTimePicker
                        disabled={!canManageStaff}
                        value={schedEnd}
                        onChange={setSchedEnd}
                        ariaLabel="Shift end time"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Schedule Notes
                      </label>
                      <input
                        type="text"
                        disabled={!canManageStaff}
                        value={schedNotes}
                        onChange={(e) => setSchedNotes(e.target.value)}
                        placeholder="Floor zone or desk note"
                        className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {canManageStaff &&
                    (getStaffPortalRoleNormalized(selectedStaff.role) !== 'owner' || isOwner) && (
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={schedBusy}
                          className="h-9 rounded-lg bg-[#DC2626] px-4 text-xs font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                        >
                          {schedBusy ? 'Saving...' : 'Save Weekly Schedule'}
                        </button>
                      </div>
                    )}
                </form>

                {selectedScheduleRequests.length > 0 && (
                  <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                      Schedule Change Requests ({selectedScheduleRequests.length})
                    </p>
                    <div className="space-y-2">
                      {selectedScheduleRequests.map((req) => (
                        <div
                          key={req.requestId}
                          className="rounded border border-[#303030] bg-[#181818] p-3 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <p className="text-white font-semibold">
                              {formatWeekdayShortList(req.requestedDays)} ({req.requestedStartTime} –{' '}
                              {req.requestedEndTime})
                            </p>
                            <p className="text-[11px] text-[#A3A3A3]">{req.reason}</p>
                          </div>
                          <span className="rounded border border-[#303030] bg-[#181818] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            {req.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PROFILE TAB 4: PRIVATE SALARY INFORMATION */}
            {profileTab === 'salary' && canViewSalary && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#3B191D] bg-[#140A0B] p-3 flex items-center gap-2 text-[11px] text-[#FCA5A5]">
                  <Shield className="h-4 w-4 shrink-0" />
                  <span>
                    Confidential Compensation Record — Restricted to authorized Owner / Salary-permitted roles only.
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <form
                    onSubmit={handleSaveProfileSalary}
                    className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
                      Compensation Structure
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                          Salary Amount (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={salAmount}
                          onChange={(e) => setSalAmount(e.target.value)}
                          placeholder="e.g. 25000"
                          className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                          Payment Frequency
                        </label>
                        <CustomSelect
                          value={salFreq}
                          onChange={(val) => setSalFreq(val as StaffSalaryFrequency)}
                          ariaLabel="Payment frequency"
                          align="right"
                          options={[
                            { value: 'monthly', label: 'Monthly' },
                            { value: 'biweekly', label: 'Bi-Weekly' },
                            { value: 'weekly', label: 'Weekly' },
                            { value: 'per_session', label: 'Per Session' },
                          ]}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Payment Notes
                      </label>
                      <textarea
                        rows={2}
                        value={salNotes}
                        onChange={(e) => setSalNotes(e.target.value)}
                        placeholder="Bank payout cycle, incentives, deductions, or contract notes..."
                        className="w-full rounded-lg border border-[#303030] bg-[#181818] p-2.5 text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={salBusy}
                      className="w-full h-9 rounded-lg bg-[#DC2626] text-xs font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
                    >
                      {salBusy ? 'Saving...' : 'Save Salary Structure'}
                    </button>
                  </form>

                  <form
                    onSubmit={handleRecordProfilePayment}
                    className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#34D399] flex items-center gap-1.5">
                      <CreditCard className="h-3.5 w-3.5" /> Record Salary Payout
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                          Date
                        </label>
                        <CustomDatePicker
                          value={payDate}
                          onChange={setPayDate}
                          placeholder="Select date"
                          ariaLabel="Salary payment date"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                          Method
                        </label>
                        <CustomSelect
                          value={payMethod}
                          onChange={(val) => setPayMethod(val as StaffSalaryPaymentMethod)}
                          ariaLabel="Salary payment method"
                          align="right"
                          options={[
                            { value: 'bank_transfer', label: 'Bank Transfer' },
                            { value: 'upi', label: 'UPI' },
                            { value: 'cash', label: 'Cash' },
                            { value: 'card', label: 'Card' },
                            { value: 'cheque', label: 'Cheque' },
                          ]}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Payout Note / Reference
                      </label>
                      <input
                        type="text"
                        value={payNotes}
                        onChange={(e) => setPayNotes(e.target.value)}
                        placeholder="e.g. Monthly salary payout + bonus"
                        className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-3 text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={payBusy}
                      className="w-full h-9 rounded-lg bg-[#10B981] text-xs font-bold uppercase text-black hover:bg-[#34D399] cursor-pointer disabled:opacity-50"
                    >
                      {payBusy ? 'Recording...' : 'Record Salary Payment'}
                    </button>
                  </form>
                </div>

                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Salary Payment History ({selectedSalaryPayments.length})
                  </p>
                  {selectedSalaryPayments.length === 0 ? (
                    <p className="text-[#7E7E7E] py-4 text-center">No salary payments recorded yet.</p>
                  ) : (
                    <div className="max-h-56 overflow-x-auto overflow-y-auto rounded border border-[#303030]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#303030] text-[10px] font-bold uppercase text-[#A3A3A3]">
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Amount</th>
                            <th className="py-2 px-3">Frequency</th>
                            <th className="py-2 px-3">Method</th>
                            <th className="py-2 px-3">Notes</th>
                            <th className="py-2 px-3">Recorded By</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#171717]">
                          {selectedSalaryPayments.map((pay) => (
                            <tr key={pay.paymentId}>
                              <td className="py-2 px-3 font-mono text-white">{pay.paymentDateIso}</td>
                              <td className="py-2 px-3 font-mono font-bold text-[#6EE7B7]">
                                {formatInr(pay.amountInr)}
                              </td>
                              <td className="py-2 px-3 text-[#D4D4D4]">
                                {SALARY_FREQUENCY_LABELS[pay.paymentFrequency]}
                              </td>
                              <td className="py-2 px-3 text-[#D4D4D4]">
                                {SALARY_METHOD_LABELS[pay.paymentMethod]}
                              </td>
                              <td className="py-2 px-3 text-[#A3A3A3]">{pay.notes || '—'}</td>
                              <td className="py-2 px-3 text-[#A3A3A3]">{pay.recordedByName}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* ADD / EDIT STAFF MODAL */}
      <AnimatePresence>
      {editorOpen && (
        <motion.div
          key="staff-editor-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setEditorOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.form
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveStaffForm}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <div>
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  {editingTarget ? `Edit Staff: ${editingTarget.displayName}` : 'Add Staff Member'}
                </h3>
                <p className="text-[11px] text-[#A3A3A3]">
                  {editingTarget
                    ? 'Update personal info, role permissions, employment status, and weekly schedule.'
                    : 'Register staff details and issue a Google Sign-In invitation using the existing staff auth system.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Full Name <span className="text-[#EF4444]">*</span></label>
                <input
                  type="text"
                  required
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Email <span className="text-[#EF4444]">*</span></label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editingTarget)}
                  value={fEmail}
                  onChange={(e) => setFEmail(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Phone Number</label>
                <input
                  type="text"
                  value={fPhone}
                  onChange={(e) => setFPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Assigned Role</label>
                <CustomSelect
                  value={fRole}
                  onChange={(val) =>
                    setFRole(val as 'owner' | 'manager' | 'receptionist' | 'trainer')
                  }
                  ariaLabel="Assigned role"
                  align="right"
                  options={[
                    ...(isOwner ? [{ value: 'owner', label: 'Owner (Full Access)' }] : []),
                    { value: 'manager', label: 'Manager' },
                    { value: 'receptionist', label: 'Receptionist' },
                    { value: 'trainer', label: 'Trainer' },
                  ]}
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Joining Date</label>
                <CustomDatePicker
                  value={fJoiningDate}
                  onChange={setFJoiningDate}
                  placeholder="Select joining date"
                  ariaLabel="Joining date"
                  allowClear
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Employment Status</label>
                <CustomSelect
                  value={fEmpStatus}
                  onChange={(val) => setFEmpStatus(val as StaffEmploymentStatus)}
                  ariaLabel="Employment status"
                  align="right"
                  options={[
                    { value: 'active', label: 'Active' },
                    { value: 'on_leave', label: 'On Leave' },
                    { value: 'inactive', label: 'Inactive (Disable Access)' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Assigned Responsibilities
              </label>
              <input
                type="text"
                value={fResponsibilities}
                onChange={(e) => setFResponsibilities(e.target.value)}
                placeholder="e.g. Front desk opening, membership onboarding & evening classes"
                className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Specialty (Optional)
                </label>
                <input
                  type="text"
                  value={fSpecialty}
                  onChange={(e) => setFSpecialty(e.target.value)}
                  placeholder="e.g. Strength & Conditioning"
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Qualifications (Optional)
                </label>
                <input
                  type="text"
                  value={fQualifications}
                  onChange={(e) => setFQualifications(e.target.value)}
                  placeholder="e.g. ACE CPT, First Aid"
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Emergency Contact Name (Optional)
                </label>
                <input
                  type="text"
                  value={fEmergencyName}
                  onChange={(e) => setFEmergencyName(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Emergency Contact Phone (Optional)
                </label>
                <input
                  type="text"
                  value={fEmergencyPhone}
                  onChange={(e) => setFEmergencyPhone(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                Address (Optional)
              </label>
              <input
                type="text"
                value={fAddress}
                onChange={(e) => setFAddress(e.target.value)}
                className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
              />
            </div>


            <div className="rounded-lg border border-[#303030] bg-[#101010] p-3 space-y-2.5">
              <label className="block font-semibold uppercase text-[#B8B8B8]">
                Weekly Working Schedule
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_WEEKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setFWorkDays((prev) => toggleDayInList(prev, day))}
                    className={`h-7 rounded px-2.5 text-[10px] font-bold uppercase cursor-pointer ${
                      fWorkDays.includes(day)
                        ? 'bg-[#DC2626] text-white'
                        : 'border border-[#303030] bg-[#181818] text-[#A3A3A3]'
                    }`}
                  >
                    {day.slice(0, 3)}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase text-[#A3A3A3] mb-1">Shift Start</label>
                  <CustomTimePicker
                    value={fShiftStart}
                    onChange={setFShiftStart}
                    ariaLabel="Shift start"
                    placement="up"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-[#A3A3A3] mb-1">Shift End</label>
                  <CustomTimePicker
                    value={fShiftEnd}
                    onChange={setFShiftEnd}
                    ariaLabel="Shift end"
                    placement="up"
                    align="right"
                  />
                </div>
              </div>
            </div>

            {!editingTarget && fRole !== 'owner' && (
              <CustomCheckbox
                checked={fIssueInvite}
                onChange={setFIssueInvite}
                label={
                  <span className="text-xs text-[#D4D4D4]">
                    Send Google Sign-In Invitation so staff can claim this account upon sign-in
                  </span>
                }
              />
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#303030]">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="h-9 rounded-lg border border-[#303030] bg-[#181818] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formBusy}
                className="h-9 rounded-lg bg-[#DC2626] px-5 font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {formBusy ? 'Saving...' : editingTarget ? 'Save Changes' : 'Create Staff Account'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
      </AnimatePresence>

      {/* SELF SCHEDULE CHANGE REQUEST MODAL */}
      <AnimatePresence>
      {requestModalOpen && (
        <motion.div
          key="schedule-req-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          onClick={() => setRequestModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.form
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateScheduleRequest}
            className="w-full max-w-md rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="text-[13px] font-semibold text-white">
                Request Schedule Change
              </h3>
              <button
                type="button"
                onClick={() => setRequestModalOpen(false)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold uppercase text-[#B8B8B8]">Requested Working Days</label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_WEEKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setReqDays((prev) => toggleDayInList(prev, day))}
                    className={`h-7 rounded px-2.5 text-[10px] font-bold uppercase cursor-pointer ${
                      reqDays.includes(day)
                        ? 'bg-[#DC2626] text-white'
                        : 'border border-[#303030] bg-[#181818] text-[#A3A3A3]'
                    }`}
                  >
                    {day.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Start Time</label>
                <CustomTimePicker
                  value={reqStart}
                  onChange={setReqStart}
                  ariaLabel="Requested start time"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">End Time</label>
                <CustomTimePicker
                  value={reqEnd}
                  onChange={setReqEnd}
                  ariaLabel="Requested end time"
                  align="right"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Reason <span className="text-[#EF4444]">*</span></label>
              <textarea
                rows={3}
                required
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                placeholder="Explain why you need this shift or working days adjustment..."
                className="w-full rounded-lg border border-[#303030] bg-[#101010] p-2.5 text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#303030]">
              <button
                type="button"
                onClick={() => setRequestModalOpen(false)}
                className="h-9 rounded-lg border border-[#303030] bg-[#181818] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reqBusy}
                className="h-9 rounded-lg bg-[#DC2626] px-4 font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {reqBusy ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
