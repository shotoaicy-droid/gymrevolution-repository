/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  BadgeCheck,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  Dumbbell,
  Eye,
  History,
  Link2,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CustomCheckbox } from '../../../../components/ui/CustomCheckbox';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import {
  findDuplicateMemberForEnquiry,
  matchPlanIdFromEnquiry,
} from '../../../../lib/enquiriesUtils';
import { ConfirmActionModal } from '../../../../components/attendance/ConfirmActionModal';
import {
  AnimatedStatNumber,
  AnimatedStatusBadge,
  GR_EASE,
  GR_TIMING,
  MotionAlertBanner,
  MotionButton,
  MotionModalShell,
  MotionPageSection,
} from '../../../../components/ui/MotionPrimitives';
import {
  formatMembershipStatusLabel,
  formatVisitDurationMinutes,
  getMembershipStatusBadgeClass,
  isAttendanceSessionIncomplete,
  isMembershipAccessAllowed,
} from '../../../../lib/membershipLifecycleService';
import {
  createOrResendMemberInvitation,
  formatMemberAccountStatus,
} from '../../../../lib/memberActivationService';
import {
  AttendanceRecord,
  EnquiryRecord,
  MembershipHistoryRecord,
  PhysicalMemberRecord,
} from '../../../../types/platform';
import {
  formatInr,
  MemberDirectoryRow,
  MemberFormData,
  StaffPortalSharedProps,
} from '../../types/staffPortal';
import { PreRegisterMemberModal } from './PreRegisterMemberModal';
import { StaffMemberProfileView } from './StaffMemberProfileView';

interface StaffMembersSectionProps extends StaffPortalSharedProps {
  onAssignTrainer: (memberUid: string, trainerUid: string) => Promise<void>;
  onDeskCheckIn: (member: MemberDirectoryRow) => Promise<boolean | void>;
  onRecordMemberDeparture?: (memberUid: string, recordId?: string) => Promise<boolean | void>;
  onAdjustMembership?: (input: {
    uid: string;
    memberName?: string;
    action: 'suspend' | 'cancel' | 'reinstate' | 'extend' | 'manual_correct' | 'activate';
    reason?: string;
    startDateIso?: string;
    expiryDateIso?: string;
    extendDays?: number;
    planId?: string;
    planName?: string;
  }) => Promise<void>;
  lifecycleHistory?: MembershipHistoryRecord[];
  onRecordWalkInEnquiry?: (data: {
    name: string;
    phone: string;
    email?: string;
    interest: string;
    notes?: string;
  }) => Promise<void>;
  onAddMember?: (
    formData: MemberFormData
  ) => Promise<{ success: boolean; memberUid?: string; error?: string }>;
  onEditMember?: (
    memberUid: string,
    formData: Partial<MemberFormData>
  ) => Promise<{ success: boolean; error?: string }>;
  onRecordPayment?: (orderInput: {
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
  }) => Promise<{ success: boolean; orderId?: string; error?: string }>;
  initialSelectedMemberUid?: string | null;
  onClearInitialSelectedMember?: () => void;
  pendingEnquiryConversion?: EnquiryRecord | null;
  onClearPendingEnquiryConversion?: () => void;
  onEnquiryConverted?: (
    enquiryId: string,
    memberUid: string,
    memberName: string
  ) => Promise<void>;
  onPreRegisteredMemberSaved?: (
    member: PhysicalMemberRecord,
    mode: 'create' | 'edit'
  ) => Promise<void> | void;
}

const DEFAULT_PLANS = [
  { id: 'plan-annual', name: 'Annual Membership', duration: '365-Day Access', priceDisplay: '₹5,999', priceInr: 5999, days: 365 },
  { id: 'plan-female-annual', name: 'Female Annual Offer', duration: '12 Months', priceDisplay: '₹4,999', priceInr: 4999, days: 365 },
  { id: 'plan-monthly', name: 'Monthly Membership', duration: '1 Month Term', priceDisplay: '₹2,000', priceInr: 2000, days: 30 },
  { id: 'plan-couple', name: 'Couple Membership', duration: '12 Months · 2 Persons', priceDisplay: '₹10,999', priceInr: 10999, days: 365 },
  { id: 'plan-group', name: 'Group Membership', duration: '12 Months · 4 Persons', priceDisplay: '₹19,999', priceInr: 19999, days: 365 },
];

export const StaffMembersSection: React.FC<StaffMembersSectionProps> = (props) => {
  const shouldReduceMotion = useReducedMotion();
  const {
    staffRole,
    staffPermissions,
    currentStaffUid,
    currentStaffName,
    members,
    orders,
    attendanceRecords,
    staffRoles,
    workoutPlans,
    managedPlans,
    physicalMembers,
    globalSearch,
    onAssignTrainer,
    onDeskCheckIn,
    onRecordMemberDeparture,
    onAdjustMembership,
    lifecycleHistory = [],
    onRecordWalkInEnquiry,
    onAddMember,
    onEditMember,
    onRecordPayment,
    onPreRegisteredMemberSaved,
    onSetStatus,
    onSetError,
    initialSelectedMemberUid,
    onClearInitialSelectedMember,
    pendingEnquiryConversion,
    onClearPendingEnquiryConversion,
    onEnquiryConverted,
  } = props;
  const prefersReduced = useReducedMotion();
  const [search, setSearch] = useState(globalSearch);
  const [statusFilter, setStatusFilter] = useState<
    | 'all'
    | 'acct_not_activated'
    | 'acct_invitation_pending'
    | 'acct_verification_pending'
    | 'acct_active'
    | 'active'
    | 'expiring_soon'
    | 'expired'
    | 'restricted'
    | 'mine'
  >('all');
  const [selectedMember, setSelectedMember] = useState<MemberDirectoryRow | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDepartMember, setConfirmDepartMember] = useState<{
    member: MemberDirectoryRow;
    record: AttendanceRecord;
  } | null>(null);
  const [departBusyUid, setDepartBusyUid] = useState<string | null>(null);

  // Modal states
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [preRegisterModalOpen, setPreRegisterModalOpen] = useState(false);
  const [editingPhysicalMember, setEditingPhysicalMember] = useState<PhysicalMemberRecord | null>(null);
  const [preRegInviteModal, setPreRegInviteModal] = useState<{
    memberId: string;
    memberName: string;
    phoneMasked: string;
    activationUrl: string;
    expiresAtIso: string;
  } | null>(null);
  const [copiedInviteUrl, setCopiedInviteUrl] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [memberToEdit, setMemberToEdit] = useState<MemberDirectoryRow | null>(null);

  // Add Member form state
  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addGender, setAddGender] = useState('male');
  const [addDob, setAddDob] = useState('');
  const [addAddress, setAddAddress] = useState('');
  const [addEmergName, setAddEmergName] = useState('');
  const [addEmergPhone, setAddEmergPhone] = useState('');
  const [addGoal, setAddGoal] = useState('General Fitness');
  const [addPlanId, setAddPlanId] = useState('plan-annual');
  const [addJoiningDate, setAddJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [addStatus, setAddStatus] = useState<'active' | 'pending_verification' | 'inactive'>('active');
  const [addCollectPayment, setAddCollectPayment] = useState(true);
  const [addPaymentMethod, setAddPaymentMethod] = useState<'upi' | 'front_desk' | 'card'>('upi');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState('');
  const [convertingEnquiry, setConvertingEnquiry] = useState<EnquiryRecord | null>(null);
  const [linkingExistingBusy, setLinkingExistingBusy] = useState(false);

  // Edit Member form state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editGender, setEditGender] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editEmergName, setEditEmergName] = useState('');
  const [editEmergPhone, setEditEmergPhone] = useState('');
  const [editGoal, setEditGoal] = useState('');
  const [editPlanId, setEditPlanId] = useState('');
  const [editStatus, setEditStatus] = useState<MemberDirectoryRow['membershipStatus']>('active');
  const [editStartDate, setEditStartDate] = useState('');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  // Lifecycle override fields inside detail drawer
  const [assignBusy, setAssignBusy] = useState(false);
  const [adjustBusy, setAdjustBusy] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideStartDate, setOverrideStartDate] = useState('');
  const [overrideExpiryDate, setOverrideExpiryDate] = useState('');

  // Walk-In lead modal
  const [walkInModalOpen, setWalkInModalOpen] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInEmail, setWalkInEmail] = useState('');
  const [walkInInterest, setWalkInInterest] = useState('Annual Membership (₹5,999)');
  const [walkInNotes, setWalkInNotes] = useState('');
  const [walkInBusy, setWalkInBusy] = useState(false);

  useEffect(() => {
    if (globalSearch) setSearch(globalSearch);
  }, [globalSearch]);

  useEffect(() => {
    if (!selectedMember) return;
    setOverrideStartDate(selectedMember.startDateIso || new Date().toISOString().slice(0, 10));
    setOverrideExpiryDate(selectedMember.expiryDateIso || new Date().toISOString().slice(0, 10));
    setOverrideReason('');
  }, [selectedMember?.uid]);

  useEffect(() => {
    if (!selectedMember) return;
    const latest = members.find((m) => m.uid === selectedMember.uid);
    if (latest && latest !== selectedMember) {
      setSelectedMember(latest);
    }
  }, [members, selectedMember]);

  useEffect(() => {
    if (!initialSelectedMemberUid) return;
    const match = members.find((m) => m.uid === initialSelectedMemberUid);
    if (match) {
      setSelectedMember(match);
      onClearInitialSelectedMember?.();
    }
  }, [initialSelectedMemberUid, members, onClearInitialSelectedMember]);

  const coaches = useMemo(() => staffRoles.filter((s) => s.active), [staffRoles]);

  const availablePlans = useMemo(() => {
    if (managedPlans && managedPlans.length > 0) {
      return managedPlans
        .filter((p) => p.active !== false)
        .map((p) => ({
          id: p.planId,
          name: p.tierName,
          duration: p.durationLabel,
          priceDisplay: p.priceDisplay,
          priceInr: p.amountInr,
          days:
            typeof p.durationDays === 'number' && p.durationDays > 0
              ? p.durationDays
              : p.durationLabel.toLowerCase().includes('quarter')
              ? 90
              : p.durationLabel.toLowerCase().includes('half')
              ? 180
              : p.durationLabel.toLowerCase().includes('month') && !p.durationLabel.toLowerCase().includes('12')
              ? (parseInt(p.durationLabel, 10) || 1) * 30
              : 365,
        }));
    }
    return DEFAULT_PLANS;
  }, [managedPlans]);

  // Live duplicate phone or email check for Add Member form
  const duplicatePhoneMatch = useMemo(() => {
    return findDuplicateMemberForEnquiry(
      {
        phone: addPhone.trim(),
        email: addEmail.trim() || undefined,
      },
      members
    );
  }, [addPhone, addEmail, members]);

  useEffect(() => {
    if (!pendingEnquiryConversion) return;
    setSelectedMember(null);
    setConvertingEnquiry(pendingEnquiryConversion);
    setAddName(pendingEnquiryConversion.name || '');
    setAddPhone(pendingEnquiryConversion.phone || '');
    setAddEmail(pendingEnquiryConversion.email || '');
    setAddPlanId(matchPlanIdFromEnquiry(pendingEnquiryConversion, availablePlans));
    const interestAndMsg = `${pendingEnquiryConversion.interest || ''} ${pendingEnquiryConversion.message || ''}`.toLowerCase();
    if (interestAndMsg.includes('zumba') || interestAndMsg.includes('toning')) {
      setAddGoal('Zumba & Toning');
    } else if (interestAndMsg.includes('fat') || interestAndMsg.includes('weight loss')) {
      setAddGoal('Fat Loss & Conditioning');
    } else if (interestAndMsg.includes('strength') || interestAndMsg.includes('muscle')) {
      setAddGoal('Hypertrophy & Strength');
    } else {
      setAddGoal('General Fitness');
    }
    setAddError('');
    setAddModalOpen(true);
    onClearPendingEnquiryConversion?.();
  }, [pendingEnquiryConversion, availablePlans, onClearPendingEnquiryConversion]);

  // Filter members
  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();

    return members.filter((m) => {
      const matchesSearch =
        !q ||
        m.displayName.toLowerCase().includes(q) ||
        (m.memberId || '').toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (staffRole !== 'trainer' && m.phone.toLowerCase().includes(q)) ||
        m.uid.toLowerCase().includes(q) ||
        m.planName.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (statusFilter === 'acct_not_activated') {
        return (
          m.accountStatus === 'not_activated' ||
          (Boolean(m.isPreRegistered) && !m.accountStatus && !m.linkedUid)
        );
      }
      if (statusFilter === 'acct_invitation_pending') {
        return m.accountStatus === 'invitation_pending';
      }
      if (statusFilter === 'acct_verification_pending') {
        return (
          m.accountStatus === 'verification_pending' ||
          m.membershipStatus === 'pending_verification'
        );
      }
      if (statusFilter === 'acct_active') {
        return (
          m.accountStatus === 'active' ||
          (!m.isPreRegistered &&
            Boolean(m.linkedUid) &&
            m.accountStatus !== 'suspended' &&
            m.accountStatus !== 'rejected' &&
            m.accountStatus !== 'verification_pending')
        );
      }
      if (statusFilter === 'active') {
        return m.membershipStatus === 'active' || m.membershipStatus === 'expiring_soon';
      }
      if (statusFilter === 'expiring_soon') return m.membershipStatus === 'expiring_soon';
      if (statusFilter === 'expired') {
        return m.membershipStatus === 'expired' || m.membershipStatus === 'inactive';
      }
      if (statusFilter === 'restricted') {
        return (
          m.membershipStatus === 'frozen' ||
          m.membershipStatus === 'suspended' ||
          m.membershipStatus === 'cancelled'
        );
      }
      if (statusFilter === 'mine') return m.assignedTrainerId === currentStaffUid;
      return true;
    });
  }, [members, search, statusFilter, currentStaffUid, staffRole]);

  // Counts for tabs
  const tabCounts = useMemo(() => {
    return {
      all: members.length,
      acct_not_activated: members.filter(
        (m) =>
          m.accountStatus === 'not_activated' ||
          (Boolean(m.isPreRegistered) && !m.accountStatus && !m.linkedUid)
      ).length,
      acct_invitation_pending: members.filter(
        (m) => m.accountStatus === 'invitation_pending'
      ).length,
      acct_verification_pending: members.filter(
        (m) =>
          m.accountStatus === 'verification_pending' ||
          m.membershipStatus === 'pending_verification'
      ).length,
      acct_active: members.filter(
        (m) =>
          m.accountStatus === 'active' ||
          (!m.isPreRegistered &&
            Boolean(m.linkedUid) &&
            m.accountStatus !== 'suspended' &&
            m.accountStatus !== 'rejected' &&
            m.accountStatus !== 'verification_pending')
      ).length,
      active: members.filter(
        (m) => m.membershipStatus === 'active' || m.membershipStatus === 'expiring_soon'
      ).length,
      expiring_soon: members.filter((m) => m.membershipStatus === 'expiring_soon').length,
      expired: members.filter(
        (m) => m.membershipStatus === 'expired' || m.membershipStatus === 'inactive'
      ).length,
      restricted: members.filter(
        (m) =>
          m.membershipStatus === 'frozen' ||
          m.membershipStatus === 'suspended' ||
          m.membershipStatus === 'cancelled'
      ).length,
      mine: members.filter((m) => m.assignedTrainerId === currentStaffUid).length,
    };
  }, [members, currentStaffUid]);

  const copyToClipboard = (text: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(text);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const getMemberPaymentSummary = (member: MemberDirectoryRow) => {
    const memberOrders = orders.filter((o) => o.uid === member.uid);
    if (memberOrders.length > 0) {
      const latestOrder = [...memberOrders].sort(
        (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
      )[0];
      if (latestOrder.status === 'verified') {
        return {
          label: 'Paid & Verified',
          detail: `${formatInr(latestOrder.amountInr)} via ${latestOrder.paymentMethod.replace('_', ' ').toUpperCase()}`,
          badgeColor: 'border-[#065F46] bg-[#064E3B]/60 text-[#34D399]',
        };
      }
      if (latestOrder.status === 'pending_verification') {
        return {
          label: 'Pending Verification',
          detail: `${formatInr(latestOrder.amountInr)} awaiting approval`,
          badgeColor: 'border-[#78350F] bg-[#451A03]/60 text-[#FBBF24]',
        };
      }
    }
    if (member.isPreRegistered || member.paymentStatus) {
      switch (member.paymentStatus) {
        case 'verified':
          return {
            label: 'Verified Externally',
            detail: member.paymentReference || 'Offline receipt reference',
            badgeColor: 'border-[#065F46] bg-[#064E3B]/60 text-[#34D399]',
          };
        case 'partial':
          return {
            label: 'Partial Payment',
            detail: member.paymentReference || 'Balance reference on file',
            badgeColor: 'border-[#78350F] bg-[#451A03]/60 text-[#FBBF24]',
          };
        case 'pending_verification':
          return {
            label: 'Pending Verification',
            detail: member.paymentReference || 'Reference awaiting review',
            badgeColor: 'border-[#78350F] bg-[#451A03]/60 text-[#FBBF24]',
          };
        case 'unpaid':
          return {
            label: 'Unpaid / Due',
            detail: member.paymentReference || 'No verified online payment yet',
            badgeColor: 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]',
          };
        default:
          return {
            label: 'Not Recorded',
            detail: 'Reference only — no ledger entry',
            badgeColor: 'border-[#374151] bg-[#1F2937]/50 text-[#9CA3AF]',
          };
      }
    }
    if (member.membershipStatus === 'active' || member.membershipStatus === 'expiring_soon') {
      return {
        label: 'Paid & Active',
        detail: member.priceDisplay ? `${member.priceDisplay} direct` : 'Desk Verified',
        badgeColor: 'border-[#065F46] bg-[#064E3B]/60 text-[#34D399]',
      };
    }
    if (member.membershipStatus === 'pending_verification') {
      return {
        label: 'Awaiting Payment',
        detail: 'Plan assigned, pending dues',
        badgeColor: 'border-[#78350F] bg-[#451A03]/60 text-[#FBBF24]',
      };
    }
    return {
      label: 'Payment Due',
      detail: 'No active pass',
      badgeColor: 'border-[#374151] bg-[#1F2937]/50 text-[#9CA3AF]',
    };
  };

  const openEditModal = (member: MemberDirectoryRow) => {
    if (member.isPreRegistered) {
      const existingPm =
        physicalMembers.find((pm) => pm.memberId === member.memberId) || {
          memberId: member.memberId || member.uid.replace(/^pre_/, ''),
          fullName: member.displayName,
          phone: member.phone,
          email: member.email || undefined,
          dateOfBirth: member.dateOfBirth,
          gender: member.gender,
          photoURL: member.photoURL || undefined,
          address: member.address,
          emergencyContactName: member.emergencyContactName,
          emergencyContactPhone: member.emergencyContactPhone,
          preferredGoal: member.preferredGoal || undefined,
          planId: member.planId || undefined,
          planName: member.planName,
          membershipType: member.membershipType,
          durationLabel: member.durationLabel || '1 Month',
          startDateIso: member.startDateIso || new Date().toISOString().slice(0, 10),
          expiryDateIso: member.expiryDateIso || new Date().toISOString().slice(0, 10),
          status:
            member.membershipStatus === 'frozen' ||
            member.membershipStatus === 'suspended' ||
            member.membershipStatus === 'cancelled' ||
            member.membershipStatus === 'expired' ||
            member.membershipStatus === 'expiring_soon'
              ? member.membershipStatus
              : 'active',
          paymentStatus: member.paymentStatus,
          paymentReference: member.paymentReference,
          notes: member.notes,
          accountStatus: member.accountStatus || 'not_activated',
          createdAtIso: member.joinedAtIso,
        };
      setEditingPhysicalMember(existingPm);
      setPreRegisterModalOpen(true);
      return;
    }
    setMemberToEdit(member);
    setEditName(member.displayName || '');
    setEditPhone(member.phone || '');
    setEditEmail(member.email || '');
    setEditGender(member.gender || 'male');
    setEditDob(member.dateOfBirth || '');
    setEditAddress(member.address || '');
    setEditEmergName(member.emergencyContactName || '');
    setEditEmergPhone(member.emergencyContactPhone || '');
    setEditGoal(member.preferredGoal || 'General Fitness');
    setEditPlanId(member.planId || 'plan-annual');
    setEditStatus(member.membershipStatus);
    setEditStartDate(member.startDateIso || new Date().toISOString().slice(0, 10));
    setEditExpiryDate(member.expiryDateIso || new Date().toISOString().slice(0, 10));
    setEditError('');
    setEditModalOpen(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddMember) return;
    if (!addName.trim() || !addPhone.trim()) {
      setAddError('Full name and phone number are required.');
      return;
    }
    if (duplicatePhoneMatch) {
      setAddError(
        `A member with matching phone or email already exists (${duplicatePhoneMatch.displayName}). Link or update the existing member instead of creating a duplicate.`
      );
      return;
    }
    setAddBusy(true);
    setAddError('');

    const chosenPlan = availablePlans.find((p) => p.id === addPlanId) || availablePlans[0];
    const durationDays = chosenPlan.days || 365;
    const startIso = addJoiningDate || new Date().toISOString().slice(0, 10);
    const startMs = new Date(startIso).getTime();
    const expiryIso = new Date(startMs + durationDays * 86400000).toISOString().slice(0, 10);

    const formData: MemberFormData = {
      displayName: addName.trim(),
      phone: addPhone.trim(),
      email: addEmail.trim() || undefined,
      gender: addGender,
      dateOfBirth: addDob || undefined,
      address: addAddress.trim() || undefined,
      emergencyContactName: addEmergName.trim() || undefined,
      emergencyContactPhone: addEmergPhone.trim() || undefined,
      preferredGoal: addGoal,
      planId: chosenPlan.id,
      planName: chosenPlan.name,
      durationLabel: chosenPlan.duration,
      priceDisplay: chosenPlan.priceDisplay,
      startDateIso: startIso,
      expiryDateIso: expiryIso,
      membershipStatus: addStatus,
      paymentCollected: addCollectPayment,
      paymentMethod: addPaymentMethod,
      amountInr: chosenPlan.priceInr,
      preventDuplicate: true,
      sourceEnquiryId: convertingEnquiry?.enquiryId,
    };

    try {
      const res = await onAddMember(formData);
      if (res.success) {
        if (convertingEnquiry && res.memberUid && onEnquiryConverted) {
          await onEnquiryConverted(
            convertingEnquiry.enquiryId,
            res.memberUid,
            formData.displayName
          );
        }
        setConvertingEnquiry(null);
        setAddName('');
        setAddPhone('');
        setAddEmail('');
        setAddAddress('');
        setAddEmergName('');
        setAddEmergPhone('');
        setAddModalOpen(false);
      } else {
        setAddError(res.error || 'Failed to create member record.');
      }
    } finally {
      setAddBusy(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEditMember || !memberToEdit) return;
    if (!editName.trim() || !editPhone.trim()) {
      setEditError('Full name and phone number are required.');
      return;
    }
    setEditBusy(true);
    setEditError('');

    const chosenPlan = availablePlans.find((p) => p.id === editPlanId);

    const patch: Partial<MemberFormData> = {
      displayName: editName.trim(),
      phone: editPhone.trim(),
      email: editEmail.trim(),
      gender: editGender,
      dateOfBirth: editDob,
      address: editAddress.trim(),
      emergencyContactName: editEmergName.trim(),
      emergencyContactPhone: editEmergPhone.trim(),
      preferredGoal: editGoal,
    };

    if (chosenPlan) {
      patch.planId = chosenPlan.id;
      patch.planName = chosenPlan.name;
      patch.durationLabel = chosenPlan.duration;
      patch.priceDisplay = chosenPlan.priceDisplay;
    }

    if (staffPermissions.manageMemberships || staffRole === 'owner') {
      patch.membershipStatus = editStatus === 'frozen' ? 'suspended' : editStatus;
      patch.startDateIso = editStartDate;
      patch.expiryDateIso = editExpiryDate;
    }

    try {
      const res = await onEditMember(memberToEdit.uid, patch);
      if (res.success) {
        setEditModalOpen(false);
        setMemberToEdit(null);
      } else {
        setEditError(res.error || 'Failed to update member.');
      }
    } finally {
      setEditBusy(false);
    }
  };

  const handleAssignChange = async (memberUid: string, trainerUid: string) => {
    setAssignBusy(true);
    try {
      await onAssignTrainer(memberUid, trainerUid);
      setSelectedMember((prev) =>
        prev && prev.uid === memberUid
          ? {
              ...prev,
              assignedTrainerId: trainerUid || undefined,
              assignedTrainerName: coaches.find((c) => c.uid === trainerUid)?.displayName,
            }
          : prev
      );
    } finally {
      setAssignBusy(false);
    }
  };

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRecordWalkInEnquiry || !walkInName.trim() || !walkInPhone.trim()) return;
    setWalkInBusy(true);
    try {
      await onRecordWalkInEnquiry({
        name: walkInName.trim(),
        phone: walkInPhone.trim(),
        email: walkInEmail.trim() || undefined,
        interest: walkInInterest,
        notes: walkInNotes.trim() || 'Front-desk walk-in assisted registration',
      });
      setWalkInName('');
      setWalkInPhone('');
      setWalkInEmail('');
      setWalkInNotes('');
      setWalkInModalOpen(false);
    } finally {
      setWalkInBusy(false);
    }
  };

  const canPreRegister =
    staffRole === 'owner' || Boolean(staffPermissions.preRegisterMembers);
  const canInviteMembers =
    staffRole === 'owner' || Boolean(staffPermissions.inviteMembers);

  const canAddMembers =
    staffPermissions.editMembers ||
    staffPermissions.manageMemberships ||
    staffRole === 'owner' ||
    staffRole === 'receptionist';

  const canEditMembers = staffPermissions.editMembers || staffRole === 'owner';
  const canEditPreRegistered = canPreRegister || canEditMembers;
  const canManageMembershipLifecycle = staffPermissions.manageMemberships || staffRole === 'owner';

  const handleQuickInvite = async (pm: PhysicalMemberRecord) => {
    if (!canInviteMembers) {
      onSetError('Your role does not have permission to send activation invitations.');
      return;
    }
    const res = await createOrResendMemberInvitation({
      actorName: currentStaffName || staffRole,
      memberId: pm.memberId,
    });
    if (!res.success || !res.activationUrl) {
      onSetError(res.error || 'Could not generate activation link.');
      return;
    }
    setPreRegInviteModal({
      memberId: pm.memberId,
      memberName: pm.fullName,
      phoneMasked: res.phoneMasked || pm.phone,
      activationUrl: res.activationUrl,
      expiresAtIso: res.expiresAtIso || '',
    });
    setCopiedInviteUrl(false);
    onSetStatus(
      `Activation invitation ready for ${pm.fullName} (${pm.memberId}). Share the link securely — OTP verification still applies.`
    );
  };

  return (
    <AnimatePresence mode="wait">
      {selectedMember ? (
        <MotionPageSection key={`member-profile-${selectedMember.uid}`} sectionKey={`member-profile-${selectedMember.uid}`}>
          <StaffMemberProfileView
            {...props}
            member={selectedMember}
            onBackToDirectory={() => setSelectedMember(null)}
            onSelectMember={(m) => setSelectedMember(m)}
            onDeskCheckIn={onDeskCheckIn}
            onAssignTrainer={onAssignTrainer}
            onAdjustMembership={onAdjustMembership}
            lifecycleHistory={lifecycleHistory}
            onEditMember={onEditMember}
            onRecordPayment={onRecordPayment}
            onPreRegisteredMemberSaved={onPreRegisteredMemberSaved}
          />
        </MotionPageSection>
      ) : (
        <MotionPageSection key="members-directory" sectionKey="members-directory" className="space-y-5">
      {/* Top Toolbar */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-[#EF4444]" />
              <span>Member Management Directory</span>
              <span className="text-xs font-normal normal-case text-[#A3A3A3] bg-[#222222] px-2.5 py-0.5 rounded-full border border-[#303030] inline-flex items-center gap-1">
                <AnimatedStatNumber value={filteredMembers.length} />
                <span>{filteredMembers.length === 1 ? 'member' : 'members'}</span>
              </span>
            </h2>
            <p className="text-xs text-[#A3A3A3] mt-0.5">
              Comprehensive member database, lifecycle controls, attendance, and protected contact profiles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Name, Phone, Member ID..."
                className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] pl-8 pr-3 text-xs text-white placeholder:text-[#737373] focus:outline-none focus:border-[#DC2626] transition-colors"
              />
            </div>

            {canPreRegister && (
              <MotionButton
                type="button"
                onClick={() => {
                  setEditingPhysicalMember(null);
                  setPreRegisterModalOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-amber-300 cursor-pointer shadow-md shadow-amber-500/20 transition-colors"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Pre-Register Member</span>
              </MotionButton>
            )}

            {canAddMembers && (
              <MotionButton
                type="button"
                onClick={() => {
                  setAddError('');
                  setAddModalOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer shadow-md shadow-[#DC2626]/20 transition-colors"
              >
                <UserPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>Add Member</span>
              </MotionButton>
            )}

            {staffPermissions.manageEnquiries && onRecordWalkInEnquiry && (
              <MotionButton
                type="button"
                onClick={() => setWalkInModalOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] px-3 text-xs font-semibold uppercase tracking-wider text-[#D4D4D4] hover:text-white hover:border-[#4B4B4B] cursor-pointer transition-colors"
              >
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-[#A3A3A3] group-hover:text-white transition-colors" strokeWidth={1.75} />
                <span>Log Walk-In</span>
              </MotionButton>
            )}
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 border-t border-[#242424] pt-3.5">
          {[
            { id: 'all', label: 'All Members', count: tabCounts.all, show: true },
            { id: 'acct_not_activated', label: 'Account Not Activated', count: tabCounts.acct_not_activated, show: staffRole !== 'trainer' },
            { id: 'acct_invitation_pending', label: 'Invitation Pending', count: tabCounts.acct_invitation_pending, show: staffRole !== 'trainer' },
            { id: 'acct_verification_pending', label: 'Verification Pending', count: tabCounts.acct_verification_pending, show: staffRole !== 'trainer' },
            { id: 'acct_active', label: 'Account Active', count: tabCounts.acct_active, show: staffRole !== 'trainer' },
            { id: 'active', label: 'Membership Active', count: tabCounts.active, show: true },
            { id: 'expiring_soon', label: 'Expiring Soon', count: tabCounts.expiring_soon, show: true },
            { id: 'expired', label: 'Membership Expired', count: tabCounts.expired, show: true },
            { id: 'restricted', label: 'Frozen / Suspended', count: tabCounts.restricted, show: true },
            { id: 'mine', label: 'Assigned to Me', count: tabCounts.mine, show: staffRole === 'trainer' || tabCounts.mine > 0 },
          ]
            .filter((tab) => tab.show)
            .map((tab) => (
            <MotionButton
              key={tab.id}
              type="button"
              disableLift
              onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] cursor-pointer transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-[#2A2A2A] bg-[#121212] text-[#A3A3A3] hover:text-white hover:border-[#3A3A3A]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-black/30 text-white'
                    : 'bg-[#202020] text-[#8A8A8A]'
                }`}
              >
                {tab.count}
              </span>
            </MotionButton>
          ))}
        </div>
      </div>

      {/* Main Members Responsive Card Grid */}
      <div className="space-y-4">
        {filteredMembers.length === 0 ? (
          <motion.div
            key="members-empty-state"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: GR_TIMING.base, ease: GR_EASE }}
            className="rounded-2xl border border-[#303030] bg-[#141417] p-12 text-center space-y-3"
          >
            <Users className="h-10 w-10 text-[#444444] mx-auto" />
            <p className="text-sm font-semibold text-white">No members match your search criteria</p>
            <p className="text-xs text-[#A3A3A3] max-w-sm mx-auto">
              Try adjusting your search terms or filters, or use the &quot;Add Member&quot; button above to register a new member.
            </p>
            {canAddMembers && (
              <MotionButton
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 py-2 text-xs font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer transition-colors"
              >
                <UserPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>Register First Member</span>
              </MotionButton>
            )}
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredMembers.map((member, index) => {
              const paymentSummary = getMemberPaymentSummary(member);
              const shortId =
                member.memberId ||
                (member.uid.startsWith('demo_')
                  ? member.uid.toUpperCase()
                  : `MEM-${member.uid.slice(0, 8).toUpperCase()}`);
              const activeVisit = attendanceRecords.find(
                (r) => r.uid === member.uid && r.status === 'checked_in' && !r.departureAtIso
              );
              const incomplete = activeVisit
                ? isAttendanceSessionIncomplete(activeVisit, 4)
                : false;
              const initials = member.displayName
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((s) => s[0])
                .join('')
                .toUpperCase() || 'M';
              const eligible = isMembershipAccessAllowed({
                status: member.membershipStatus,
                expiryDateIso: member.expiryDateIso,
                expiryAtMs: member.expiryAtMs,
                timezone: member.timezone,
              });

              return (
                <motion.div
                  key={member.uid}
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: GR_TIMING.base,
                    delay: prefersReduced ? 0 : Math.min(index, 8) * 0.025,
                    ease: GR_EASE,
                  }}
                  whileHover={
                    prefersReduced
                      ? undefined
                      : { y: -2, transition: { duration: 0.16, ease: GR_EASE } }
                  }
                  className={`group rounded-2xl border bg-[#141417] p-4 flex flex-col gap-3.5 transition-colors hover:border-zinc-600 ${
                    activeVisit
                      ? incomplete
                        ? 'border-amber-500/45'
                        : 'border-emerald-500/35'
                      : 'border-zinc-800'
                  }`}
                >
                  {/* Top Row: Circular Avatar + Identity */}
                  <div className="flex items-start gap-3">
                    {member.photoURL ? (
                      <div className="h-12 w-12 rounded-full overflow-hidden border border-zinc-700 shrink-0">
                        <img
                          src={member.photoURL}
                          alt={member.displayName}
                          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.05]"
                        />
                      </div>
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 font-black text-white text-sm overflow-hidden">
                        <span className="transition-transform duration-300 ease-out group-hover:scale-105">
                          {initials}
                        </span>
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setSelectedMember(member)}
                        className="text-sm font-black text-white hover:text-[#E50914] transition-colors truncate block text-left cursor-pointer"
                      >
                        {member.displayName}
                      </button>
                      <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                        {member.preferredGoal || 'General Fitness'}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <AnimatedStatusBadge
                          statusKey={member.membershipStatus}
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getMembershipStatusBadgeClass(
                            member.membershipStatus
                          )}`}
                        >
                          {formatMembershipStatusLabel(member.membershipStatus)}
                        </AnimatedStatusBadge>
                        {(() => {
                          const acctBadge = formatMemberAccountStatus(
                            member.accountStatus,
                            member.linkedUid
                          );
                          return (
                            <AnimatedStatusBadge
                              statusKey={`${member.accountStatus || 'none'}-${Boolean(member.linkedUid)}`}
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${acctBadge.className}`}
                            >
                              {acctBadge.label}
                            </AnimatedStatusBadge>
                          );
                        })()}
                        {activeVisit && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              incomplete
                                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {incomplete ? (
                              <AlertTriangle className="h-2.5 w-2.5" />
                            ) : (
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            )}
                            <span>
                              {incomplete ? 'Incomplete' : 'Inside'}{' '}
                              {formatVisitDurationMinutes(undefined, activeVisit.checkInAtIso || activeVisit.createdAtIso)}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Metadata Box */}
                  <div className="rounded-xl bg-[#09090B] border border-zinc-800/80 p-3 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-500">ID</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-zinc-300 tabular-nums">{shortId}</span>
                        <MotionButton
                          type="button"
                          disableLift
                          onClick={() => copyToClipboard(member.memberId || member.uid)}
                          title={member.memberId ? 'Copy Member ID' : 'Copy UID'}
                          className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
                        >
                          {copiedId === (member.memberId || member.uid) ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </MotionButton>
                      </div>
                    </div>
                    {staffRole !== 'trainer' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-500">Phone</span>
                        <span className="text-zinc-200 inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-zinc-500" />
                          {member.phone || '—'}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-500">Plan</span>
                      <span className="text-zinc-200 font-semibold truncate max-w-[65%]">
                        {member.planName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-500">Expiry</span>
                      <span className="text-zinc-300 font-mono tabular-nums">
                        {member.expiryDateIso || '—'}
                      </span>
                    </div>
                    {staffPermissions.viewPayments && staffRole !== 'trainer' && (
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-800/80">
                        <span className="text-zinc-500">Payment</span>
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${paymentSummary.badgeColor}`}
                        >
                          {paymentSummary.label}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 mt-auto">
                    <MotionButton
                      type="button"
                      onClick={() => setSelectedMember(member)}
                      className="flex-1 min-w-[88px] inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-[#09090B] px-3 text-[11px] font-bold uppercase text-white hover:border-[#E50914] hover:text-[#E50914] cursor-pointer transition-colors"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Profile</span>
                    </MotionButton>

                    {(member.isPreRegistered ? canEditPreRegistered : canEditMembers) && (
                      <MotionButton
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-700 bg-[#09090B] text-zinc-400 hover:text-white hover:border-zinc-500 cursor-pointer transition-colors"
                        title="Edit Member Information"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </MotionButton>
                    )}

                    {staffPermissions.viewAttendance && activeVisit && onRecordMemberDeparture && (
                      <MotionButton
                        type="button"
                        disabled={departBusyUid === member.uid}
                        onClick={() => setConfirmDepartMember({ member, record: activeVisit })}
                        className="flex-1 min-w-[100px] inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 text-[11px] font-black uppercase text-amber-300 hover:bg-amber-500/25 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Check Out</span>
                      </MotionButton>
                    )}

                    {staffPermissions.viewAttendance && !activeVisit && (
                      <MotionButton
                        type="button"
                        disabled={!eligible || Boolean(member.isPreRegistered)}
                        onClick={() => void onDeskCheckIn(member)}
                        className="flex-1 min-w-[100px] inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 text-[11px] font-black uppercase text-emerald-300 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-35 disabled:pointer-events-none transition-colors"
                        title={
                          member.isPreRegistered
                            ? 'Pre-registered member — attendance unlocks after account activation'
                            : eligible
                            ? 'Check In Member at Desk'
                            : 'Membership must be active or expiring soon'
                        }
                      >
                        <BadgeCheck className="h-3.5 w-3.5" />
                        <span>{member.isPreRegistered ? 'Not Activated' : 'Check In'}</span>
                      </MotionButton>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(confirmDepartMember)}
        title="Confirm Member Check-Out"
        description={`Mark ${confirmDepartMember?.member.displayName || 'this member'} as checked out? Live gym occupancy updates immediately.`}
        confirmLabel="Confirm Check-Out"
        variant="warning"
        busy={Boolean(confirmDepartMember && departBusyUid === confirmDepartMember.member.uid)}
        details={
          confirmDepartMember
            ? [
                { label: 'Member', value: confirmDepartMember.member.displayName },
                {
                  label: 'Checked In At',
                  value: new Date(
                    confirmDepartMember.record.checkInAtIso || confirmDepartMember.record.createdAtIso
                  ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                },
              ]
            : undefined
        }
        onCancel={() => setConfirmDepartMember(null)}
        onConfirm={async () => {
          if (!confirmDepartMember || !onRecordMemberDeparture) return;
          setDepartBusyUid(confirmDepartMember.member.uid);
          try {
            await onRecordMemberDeparture(
              confirmDepartMember.member.uid,
              confirmDepartMember.record.recordId
            );
          } finally {
            setDepartBusyUid(null);
            setConfirmDepartMember(null);
          }
        }}
      />

      {/* =========================================================================
          ADD NEW MEMBER MODAL
      ========================================================================== */}
      <MotionModalShell
        open={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setConvertingEnquiry(null);
        }}
        busy={addBusy}
        zIndexClass="z-50"
        maxWidthClass="max-w-2xl"
        scrollable
        panelClassName="rounded-2xl border border-[#303030] bg-[#181818] shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#303030] flex items-center justify-between bg-[#101010]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
              MEMBERSHIP REGISTRATION DESK
            </p>
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Add New Member Record
            </h3>
          </div>
          <MotionButton
            type="button"
            disabled={addBusy}
            disableLift
            onClick={() => {
              setAddModalOpen(false);
              setConvertingEnquiry(null);
            }}
            className="text-[#A3A3A3] hover:text-white cursor-pointer transition-colors disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </MotionButton>
        </div>

        <form onSubmit={handleAddSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
          {convertingEnquiry && (
            <div className="rounded-lg border border-[#164E35] bg-[#0B2218] p-3.5 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                Converting Enquiry to Member
              </p>
              <p className="text-xs text-white">
                Lead: <span className="font-semibold">{convertingEnquiry.name}</span> ({convertingEnquiry.interest})
                {convertingEnquiry.source ? ` · Source: ${convertingEnquiry.source}` : ''}
              </p>
              {convertingEnquiry.message && (
                <p className="text-[11px] text-[#A7F3D0]">
                  Enquiry note: {convertingEnquiry.message}
                </p>
              )}
            </div>
          )}

          <MotionAlertBanner
            visible={Boolean(addError)}
            bannerKey="add-member-error"
            role="alert"
            className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-3 text-xs text-[#FCA5A5] flex items-center gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" />
            <span>{addError}</span>
          </MotionAlertBanner>

          {/* Duplicate Phone/Email Notice & Linking */}
          <MotionAlertBanner
            visible={Boolean(duplicatePhoneMatch)}
            bannerKey="add-member-duplicate"
            className="rounded-lg border border-[#854D0E] bg-[#2E1805] p-3.5 space-y-2"
          >
            {duplicatePhoneMatch && (
              <>
                <div className="flex items-center gap-2 text-[#FBBF24]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="font-bold uppercase tracking-wider text-[11px]">
                    Existing Member Account Detected
                  </span>
                </div>
                <p className="text-white text-xs">
                  Contact details match an existing registered member:{' '}
                  <span className="font-bold">{duplicatePhoneMatch.displayName}</span> ({duplicatePhoneMatch.phone} · {duplicatePhoneMatch.planName}).
                </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {convertingEnquiry && onEnquiryConverted && (
                      <button
                        type="button"
                        disabled={linkingExistingBusy}
                        onClick={async () => {
                          setLinkingExistingBusy(true);
                          try {
                            await onEnquiryConverted(
                              convertingEnquiry.enquiryId,
                              duplicatePhoneMatch.uid,
                              duplicatePhoneMatch.displayName
                            );
                            setConvertingEnquiry(null);
                            setAddModalOpen(false);
                            setSelectedMember(duplicatePhoneMatch);
                          } finally {
                            setLinkingExistingBusy(false);
                          }
                        }}
                        className="rounded bg-[#10B981] px-3 py-1.5 text-[11px] font-bold uppercase text-black hover:bg-[#34D399] cursor-pointer disabled:opacity-50"
                      >
                        {linkingExistingBusy ? 'Linking...' : 'Link Existing Member & Mark Converted'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAddModalOpen(false);
                        setConvertingEnquiry(null);
                        openEditModal(duplicatePhoneMatch);
                      }}
                      className="rounded bg-[#FBBF24] px-3 py-1.5 text-[11px] font-bold uppercase text-black hover:bg-[#F59E0B] cursor-pointer"
                    >
                      Update Existing Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddModalOpen(false);
                        setConvertingEnquiry(null);
                        setSelectedMember(duplicatePhoneMatch);
                      }}
                      className="rounded border border-[#A16207] bg-transparent px-3 py-1.5 text-[11px] font-semibold uppercase text-[#FDE68A] hover:bg-[#A16207]/20 cursor-pointer"
                    >
                      View Existing Profile
                    </button>
                  </div>
                </>
              )}
              </MotionAlertBanner>

              {/* Personal Information */}
              <div className="space-y-3">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] border-b border-[#262626] pb-1.5">
                  1. Personal &amp; Contact Details
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Full Name <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={addName}
                      onChange={(e) => setAddName(e.target.value)}
                      placeholder="e.g. Vikram Sharma"
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Phone Number <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={addPhone}
                      onChange={(e) => setAddPhone(e.target.value)}
                      placeholder="+91 98250 00000"
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] tabular-nums focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={addEmail}
                      onChange={(e) => setAddEmail(e.target.value)}
                      placeholder="member@example.com"
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Gender
                    </label>
                    <CustomSelect
                      value={addGender}
                      onChange={setAddGender}
                      ariaLabel="Select gender"
                      className="w-full"
                      options={[
                        { value: 'male', label: 'Male' },
                        { value: 'female', label: 'Female' },
                        { value: 'other', label: 'Other' },
                        { value: 'prefer_not_to_say', label: 'Prefer not to say' },
                      ]}
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Date of Birth
                    </label>
                    <CustomDatePicker
                      value={addDob}
                      onChange={setAddDob}
                      ariaLabel="Select date of birth"
                      align="right"
                      allowClear
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Residential Address
                  </label>
                  <input
                    type="text"
                    value={addAddress}
                    onChange={(e) => setAddAddress(e.target.value)}
                    placeholder="House/Flat, Street, Locality, Ahmedabad"
                    className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="space-y-3 pt-1">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] border-b border-[#262626] pb-1.5">
                  2. Emergency Contact
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Emergency Contact Name
                    </label>
                    <input
                      type="text"
                      value={addEmergName}
                      onChange={(e) => setAddEmergName(e.target.value)}
                      placeholder="e.g. Ramesh Patel (Father)"
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Emergency Contact Phone
                    </label>
                    <input
                      type="tel"
                      value={addEmergPhone}
                      onChange={(e) => setAddEmergPhone(e.target.value)}
                      placeholder="+91 98250 99999"
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] tabular-nums focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                </div>
              </div>

              {/* Fitness Goal */}
              <div className="space-y-3 pt-1">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] border-b border-[#262626] pb-1.5">
                  3. Fitness Profile
                </h4>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Primary Fitness Goal
                  </label>
                  <CustomSelect
                    value={addGoal}
                    onChange={setAddGoal}
                    ariaLabel="Select primary fitness goal"
                    className="w-full"
                    options={[
                      { value: 'General Fitness', label: 'General Fitness' },
                      { value: 'Hypertrophy & Strength', label: 'Hypertrophy & Strength' },
                      { value: 'Fat Loss & Conditioning', label: 'Fat Loss & Conditioning' },
                      { value: 'Strength & Power', label: 'Strength & Power' },
                      { value: 'Zumba & Toning', label: 'Zumba & Toning' },
                      { value: 'Athletic Conditioning', label: 'Athletic Conditioning' },
                    ]}
                  />
                </div>
              </div>

              {/* Membership Plan & Initial Validity */}
              <div className="space-y-3 pt-1">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] border-b border-[#262626] pb-1.5">
                  4. Membership Plan &amp; Billing
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Select Membership Plan
                    </label>
                    <CustomSelect
                      value={addPlanId}
                      onChange={setAddPlanId}
                      ariaLabel="Select membership plan"
                      className="w-full"
                      options={availablePlans.map((p) => ({
                        value: p.id,
                        label: `${p.name} (${p.duration} · ${p.priceDisplay})`,
                      }))}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Joining / Start Date
                    </label>
                    <CustomDatePicker
                      value={addJoiningDate}
                      onChange={setAddJoiningDate}
                      ariaLabel="Select joining date"
                      align="right"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Initial Membership Status
                    </label>
                    <CustomSelect
                      value={addStatus}
                      onChange={(val) => setAddStatus(val as typeof addStatus)}
                      ariaLabel="Select initial membership status"
                      className="w-full"
                      options={[
                        { value: 'active', label: 'Active (Access Allowed)' },
                        { value: 'pending_verification', label: 'Pending Verification' },
                        { value: 'inactive', label: 'Inactive' },
                      ]}
                    />
                  </div>

                  <div className="h-9 flex items-center">
                    <CustomCheckbox
                      checked={addCollectPayment}
                      onChange={setAddCollectPayment}
                      label="Record front desk payment collected"
                    />
                  </div>
                </div>

                {addCollectPayment && (
                  <div className="rounded-lg border border-[#262626] bg-[#121212] p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] block">
                        Payment Method
                      </span>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {[
                          { id: 'upi', label: 'UPI / QR' },
                          { id: 'front_desk', label: 'Cash Desk' },
                          { id: 'card', label: 'POS Card' },
                        ].map((pm) => (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setAddPaymentMethod(pm.id as typeof addPaymentMethod)}
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                              addPaymentMethod === pm.id
                                ? 'bg-[#DC2626] text-white'
                                : 'border border-[#2E2E2E] bg-[#181818] text-[#A3A3A3] hover:text-white'
                            }`}
                          >
                            {pm.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] block">
                        Amount to Collect
                      </span>
                      <span className="text-[15px] font-semibold text-white tabular-nums">
                        {availablePlans.find((p) => p.id === addPlanId)?.priceDisplay || '₹5,999'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#303030]">
                <MotionButton
                  type="button"
                  disabled={addBusy}
                  onClick={() => {
                    setAddModalOpen(false);
                    setConvertingEnquiry(null);
                  }}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer transition-colors disabled:opacity-40"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={addBusy || Boolean(duplicatePhoneMatch)}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-md shadow-[#DC2626]/20 transition-colors"
                >
                  {addBusy
                    ? 'Registering Member...'
                    : convertingEnquiry
                    ? 'Convert & Register Member'
                    : 'Register Member'}
                </MotionButton>
              </div>
            </form>
      </MotionModalShell>

      {/* =========================================================================
          EDIT MEMBER MODAL
      ========================================================================== */}
      <MotionModalShell
        open={Boolean(editModalOpen && memberToEdit)}
        onClose={() => setEditModalOpen(false)}
        busy={editBusy}
        zIndexClass="z-50"
        maxWidthClass="max-w-2xl"
        scrollable
        panelClassName="rounded-2xl border border-[#303030] bg-[#181818] shadow-2xl overflow-hidden"
      >
        {memberToEdit && (
          <>
            <div className="px-6 py-4 border-b border-[#303030] flex items-center justify-between bg-[#101010]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
                  EDIT MEMBER RECORD
                </p>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Update {memberToEdit.displayName}
                </h3>
              </div>
              <MotionButton
                type="button"
                disabled={editBusy}
                disableLift
                onClick={() => setEditModalOpen(false)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer transition-colors disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              <MotionAlertBanner
                visible={Boolean(editError)}
                bannerKey="edit-member-error"
                role="alert"
                className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-3 text-xs text-[#FCA5A5] flex items-center gap-2"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" />
                <span>{editError}</span>
              </MotionAlertBanner>

              {/* Personal Information */}
              <div className="space-y-3">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] border-b border-[#262626] pb-1.5">
                  Contact &amp; Identification
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Full Name <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Phone Number <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Gender
                    </label>
                    <CustomSelect
                      value={editGender}
                      onChange={setEditGender}
                      ariaLabel="Select gender"
                      className="w-full"
                      options={[
                        { value: 'male', label: 'Male' },
                        { value: 'female', label: 'Female' },
                        { value: 'other', label: 'Other' },
                        { value: 'prefer_not_to_say', label: 'Prefer not to say' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Date of Birth
                    </label>
                    <CustomDatePicker
                      value={editDob}
                      onChange={setEditDob}
                      ariaLabel="Select date of birth"
                      align="right"
                      allowClear
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="space-y-3 pt-2">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] border-b border-[#262626] pb-1.5">
                  Emergency Contact
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Emergency Contact Name
                    </label>
                    <input
                      type="text"
                      value={editEmergName}
                      onChange={(e) => setEditEmergName(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Emergency Contact Phone
                    </label>
                    <input
                      type="tel"
                      value={editEmergPhone}
                      onChange={(e) => setEditEmergPhone(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Fitness Goal */}
              <div className="space-y-3 pt-2">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] border-b border-[#262626] pb-1.5">
                  Fitness Goal
                </h4>
                <div>
                  <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                    Preferred Goal
                  </label>
                  <input
                    type="text"
                    value={editGoal}
                    onChange={(e) => setEditGoal(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              {/* Membership Plan & Lifecycle (Authorized Staff only) */}
              {canManageMembershipLifecycle && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] border-b border-[#262626] pb-1.5">
                    Membership Plan &amp; Status (Authorized Only)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                        Membership Plan
                      </label>
                      <CustomSelect
                        value={editPlanId}
                        onChange={setEditPlanId}
                        ariaLabel="Select membership plan"
                        className="w-full"
                        options={availablePlans.map((p) => ({
                          value: p.id,
                          label: `${p.name} (${p.duration})`,
                        }))}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                        Membership Status
                      </label>
                      <CustomSelect
                        value={editStatus}
                        onChange={(val) => setEditStatus(val as typeof editStatus)}
                        ariaLabel="Select membership status"
                        align="right"
                        className="w-full"
                        options={[
                          { value: 'active', label: 'Active' },
                          { value: 'expiring_soon', label: 'Expiring Soon' },
                          { value: 'pending_verification', label: 'Pending Verification' },
                          { value: 'expired', label: 'Expired' },
                          { value: 'suspended', label: 'Suspended' },
                          { value: 'cancelled', label: 'Cancelled' },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                        Start Date
                      </label>
                      <CustomDatePicker
                        value={editStartDate}
                        onChange={setEditStartDate}
                        ariaLabel="Select start date"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                        Expiry Date
                      </label>
                      <CustomDatePicker
                        value={editExpiryDate}
                        onChange={setEditExpiryDate}
                        ariaLabel="Select expiry date"
                        align="right"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#303030]">
                <MotionButton
                  type="button"
                  disabled={editBusy}
                  onClick={() => setEditModalOpen(false)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer transition-colors disabled:opacity-40"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={editBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  {editBusy ? 'Saving...' : 'Save Changes'}
                </MotionButton>
              </div>
            </form>
          </>
        )}
      </MotionModalShell>

      {/* =========================================================================
          WALK-IN QUICK LEAD MODAL
      ========================================================================== */}
      <MotionModalShell
        open={walkInModalOpen}
        onClose={() => setWalkInModalOpen(false)}
        busy={walkInBusy}
        zIndexClass="z-50"
        maxWidthClass="max-w-lg"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 shadow-2xl"
      >
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
                  FRONT-DESK REGISTRATION DESK
                </p>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Log Walk-In Prospect
                </h3>
              </div>
              <MotionButton
                type="button"
                disabled={walkInBusy}
                disableLift
                onClick={() => setWalkInModalOpen(false)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer transition-colors disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>
            <p className="text-xs text-[#8A8A8A]">
              Records a verified prospect lead into Enquiries for follow-up and trial pass scheduling.
            </p>
            <form onSubmit={handleWalkInSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                  Full Name <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                  placeholder="Prospect Name"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Phone <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] tabular-nums focus:outline-none focus:border-[#DC2626]"
                    placeholder="+91 ..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={walkInEmail}
                    onChange={(e) => setWalkInEmail(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                    placeholder="prospect@example.com"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                  Plan Interest
                </label>
                <CustomSelect
                  value={walkInInterest}
                  onChange={setWalkInInterest}
                  ariaLabel="Select plan interest"
                  className="w-full"
                  options={[
                    { value: 'Annual Membership (₹5,999)', label: 'Annual Membership (₹5,999)' },
                    { value: 'Monthly Membership (₹2,500)', label: 'Monthly Membership (₹2,500)' },
                    { value: 'Female Annual Offer (₹4,999 · 12–3 PM)', label: 'Female Annual Offer (₹4,999 · 12–3 PM)' },
                    { value: 'Couple Membership (₹10,999)', label: 'Couple Membership (₹10,999)' },
                    { value: 'Group of 4 Membership (₹19,999)', label: 'Group of 4 Membership (₹19,999)' },
                    { value: 'Day Pass / Facility Tour', label: 'Day Pass / Facility Tour' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                  Desk Notes
                </label>
                <input
                  type="text"
                  value={walkInNotes}
                  onChange={(e) => setWalkInNotes(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                  placeholder="Preferred training batch timing, goals..."
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <MotionButton
                  type="button"
                  disabled={walkInBusy}
                  onClick={() => setWalkInModalOpen(false)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer transition-colors disabled:opacity-40"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={walkInBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  {walkInBusy ? 'Saving...' : 'Save Walk-In Record'}
                </MotionButton>
              </div>
            </form>
      </MotionModalShell>

      {/* =========================================================================
          PRE-REGISTER MEMBER MODAL (Create / Edit Offline Gym Member Profiles)
      ========================================================================== */}
      <PreRegisterMemberModal
        isOpen={preRegisterModalOpen}
        onClose={() => {
          setPreRegisterModalOpen(false);
          setEditingPhysicalMember(null);
        }}
        actorName={currentStaffName || staffRole}
        managedPlans={managedPlans}
        canInviteMembers={canInviteMembers}
        editingMember={editingPhysicalMember}
        onSuccess={(savedMember, mode) => {
          void onPreRegisteredMemberSaved?.(savedMember, mode);
        }}
        onViewExisting={(existingMemberId) => {
          const found = members.find(
            (m) => m.memberId === existingMemberId || m.uid === `pre_${existingMemberId}`
          );
          if (found) {
            setSelectedMember(found);
          } else {
            setSearch(existingMemberId);
          }
        }}
        onTriggerInvite={(pm) => {
          void handleQuickInvite(pm);
        }}
      />

      {/* =========================================================================
          COPYABLE SINGLE-USE ACTIVATION LINK MODAL
      ========================================================================== */}
      <MotionModalShell
        open={Boolean(preRegInviteModal)}
        onClose={() => setPreRegInviteModal(null)}
        zIndexClass="z-50"
        maxWidthClass="max-w-lg"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-5 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        {preRegInviteModal && (
          <>
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <Link2 className="h-4 w-4" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Activation Link Ready
                </h3>
              </div>
              <MotionButton
                type="button"
                disableLift
                onClick={() => setPreRegInviteModal(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#101010] p-3.5 space-y-1">
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Member</span>
                <span className="font-semibold text-white">{preRegInviteModal.memberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Gym Member ID</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">{preRegInviteModal.memberId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Mobile</span>
                <span className="font-mono text-white tabular-nums">{preRegInviteModal.phoneMasked}</span>
              </div>
            </div>
            <p className="text-[11px] text-[#A3A3A3]">
              Share this single-use activation URL with the member. They must verify their registered mobile number via OTP to link their online login account.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={preRegInviteModal.activationUrl}
                className="flex-1 h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 font-mono text-[11px] text-white"
              />
              <MotionButton
                type="button"
                onClick={() => {
                  if (navigator?.clipboard) {
                    void navigator.clipboard.writeText(preRegInviteModal.activationUrl);
                    setCopiedInviteUrl(true);
                    window.setTimeout(() => setCopiedInviteUrl(false), 2000);
                  }
                }}
                className="h-9 px-3.5 rounded-lg bg-[#DC2626] text-white font-bold uppercase inline-flex items-center gap-1.5 hover:bg-[#EF4444] cursor-pointer transition-colors"
              >
                {copiedInviteUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedInviteUrl ? 'Copied' : 'Copy'}</span>
              </MotionButton>
            </div>
            <div className="flex justify-end">
              <MotionButton
                type="button"
                onClick={() => setPreRegInviteModal(null)}
                className="rounded-lg border border-[#303030] bg-[#121212] px-4 py-2 font-semibold text-white hover:bg-white/5 cursor-pointer transition-colors"
              >
                Done
              </MotionButton>
            </div>
          </>
        )}
      </MotionModalShell>
        </MotionPageSection>
      )}
    </AnimatePresence>
  );
};
