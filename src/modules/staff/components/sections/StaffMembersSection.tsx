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
  Mail,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  Search,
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
import {
  formatMembershipStatusLabel,
  getMembershipStatusBadgeClass,
  isMembershipAccessAllowed,
} from '../../../../lib/membershipLifecycleService';
import { EnquiryRecord, MembershipHistoryRecord } from '../../../../types/platform';
import {
  formatInr,
  MemberDirectoryRow,
  MemberFormData,
  StaffPortalSharedProps,
} from '../../types/staffPortal';
import { StaffMemberProfileView } from './StaffMemberProfileView';

interface StaffMembersSectionProps extends StaffPortalSharedProps {
  onAssignTrainer: (memberUid: string, trainerUid: string) => Promise<void>;
  onDeskCheckIn: (member: MemberDirectoryRow) => Promise<boolean | void>;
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
    members,
    orders,
    attendanceRecords,
    staffRoles,
    workoutPlans,
    managedPlans,
    globalSearch,
    onAssignTrainer,
    onDeskCheckIn,
    onAdjustMembership,
    lifecycleHistory = [],
    onRecordWalkInEnquiry,
    onAddMember,
    onEditMember,
    onRecordPayment,
    initialSelectedMemberUid,
    onClearInitialSelectedMember,
    pendingEnquiryConversion,
    onClearPendingEnquiryConversion,
    onEnquiryConverted,
  } = props;
  const [search, setSearch] = useState(globalSearch);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'expiring_soon' | 'pending_verification' | 'recently_joined' | 'expired' | 'restricted' | 'mine'
  >('all');
  const [selectedMember, setSelectedMember] = useState<MemberDirectoryRow | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal states
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [memberToEdit, setMemberToEdit] = useState<MemberDirectoryRow | null>(null);
  const [registrationModalOpen, setRegistrationModalOpen] = useState(false);
  const [registrationMember, setRegistrationMember] = useState<MemberDirectoryRow | null>(null);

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
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 86400000;

    return members.filter((m) => {
      const matchesSearch =
        !q ||
        m.displayName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.uid.toLowerCase().includes(q) ||
        m.planName.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (statusFilter === 'active') return m.membershipStatus === 'active';
      if (statusFilter === 'expiring_soon') return m.membershipStatus === 'expiring_soon';
      if (statusFilter === 'pending_verification') return m.membershipStatus === 'pending_verification';
      if (statusFilter === 'recently_joined') {
        const joinMs = m.joinedAtIso ? new Date(m.joinedAtIso).getTime() : 0;
        const startMs = m.startDateIso ? new Date(m.startDateIso).getTime() : 0;
        return (joinMs && joinMs >= thirtyDaysAgo) || (startMs && startMs >= thirtyDaysAgo);
      }
      if (statusFilter === 'expired') {
        return m.membershipStatus === 'expired' || m.membershipStatus === 'inactive';
      }
      if (statusFilter === 'restricted') {
        return m.membershipStatus === 'suspended' || m.membershipStatus === 'cancelled';
      }
      if (statusFilter === 'mine') return m.assignedTrainerId === currentStaffUid;
      return true;
    });
  }, [members, search, statusFilter, currentStaffUid]);

  // Counts for tabs
  const tabCounts = useMemo(() => {
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 86400000;
    return {
      all: members.length,
      active: members.filter((m) => m.membershipStatus === 'active').length,
      expiring_soon: members.filter((m) => m.membershipStatus === 'expiring_soon').length,
      pending: members.filter((m) => m.membershipStatus === 'pending_verification').length,
      recently_joined: members.filter((m) => {
        const j = m.joinedAtIso ? new Date(m.joinedAtIso).getTime() : 0;
        const s = m.startDateIso ? new Date(m.startDateIso).getTime() : 0;
        return (j && j >= thirtyDaysAgo) || (s && s >= thirtyDaysAgo);
      }).length,
      expired: members.filter((m) => m.membershipStatus === 'expired' || m.membershipStatus === 'inactive').length,
      restricted: members.filter((m) => m.membershipStatus === 'suspended' || m.membershipStatus === 'cancelled').length,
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
      patch.membershipStatus = editStatus;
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

  const canAddMembers =
    staffPermissions.editMembers ||
    staffPermissions.manageMemberships ||
    staffRole === 'owner' ||
    staffRole === 'receptionist';

  const canEditMembers = staffPermissions.editMembers || staffRole === 'owner';
  const canManageMembershipLifecycle = staffPermissions.manageMemberships || staffRole === 'owner';
  if (selectedMember) {
    return (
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
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
              <span>Member Management Directory</span>
              <span className="text-[11px] font-medium text-[#A3A3A3] bg-[#202020] px-2 py-0.5 rounded-full border border-[#2E2E2E] tabular-nums">
                {filteredMembers.length} {filteredMembers.length === 1 ? 'member' : 'members'}
              </span>
            </h2>
            <p className="text-xs text-[#8A8A8A] mt-0.5">
              Comprehensive member database, lifecycle controls, attendance, and protected contact profiles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Name, Phone, Member ID..."
                className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] pl-9 pr-3 text-xs text-white placeholder:text-[#6E6E6E] focus:outline-none focus:border-[#DC2626]"
              />
            </div>

            {canAddMembers && (
              <button
                type="button"
                onClick={() => {
                  setAddError('');
                  setAddModalOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>Add Member</span>
              </button>
            )}

            {staffPermissions.manageEnquiries && onRecordWalkInEnquiry && (
              <button
                type="button"
                onClick={() => setWalkInModalOpen(true)}
                className="group inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5E5E5] hover:text-white hover:border-[#454545] hover:bg-[#262626] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-[#A3A3A3] group-hover:text-white transition-colors" strokeWidth={1.75} />
                <span>Log Walk-In</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 border-t border-[#242424] pt-3.5">
          {[
            { id: 'all', label: 'All Members', count: tabCounts.all },
            { id: 'active', label: 'Active', count: tabCounts.active },
            { id: 'expiring_soon', label: 'Expiring Soon', count: tabCounts.expiring_soon },
            { id: 'pending_verification', label: 'Pending', count: tabCounts.pending },
            { id: 'recently_joined', label: 'Recently Joined', count: tabCounts.recently_joined },
            { id: 'expired', label: 'Expired / Inactive', count: tabCounts.expired },
            { id: 'restricted', label: 'Suspended / Cancelled', count: tabCounts.restricted },
            { id: 'mine', label: 'Assigned to Me', count: tabCounts.mine },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] cursor-pointer transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-[#2A2A2A] bg-[#121212] text-[#A3A3A3] hover:text-white hover:border-[#3A3A3A]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${
                  statusFilter === tab.id
                    ? 'bg-black/30 text-white'
                    : 'bg-[#202020] text-[#8A8A8A]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Members Table */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] overflow-hidden">
        {filteredMembers.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Users className="h-9 w-9 text-[#4A4A4A] mx-auto" strokeWidth={1.5} />
            <p className="text-[15px] font-semibold tracking-tight text-white">No members match your search criteria</p>
            <p className="text-xs text-[#8A8A8A] max-w-sm mx-auto">
              Try adjusting your search terms or filters, or use the &quot;Add Member&quot; button above to register a new member.
            </p>
            {canAddMembers && (
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>Register First Member</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#262626] bg-[#121212] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]">
                  <th className="py-3 px-4">Member Name</th>
                  <th className="py-3 px-4">Member ID &amp; Contact</th>
                  <th className="py-3 px-4">Plan &amp; Status</th>
                  <th className="py-3 px-4 hidden md:table-cell">Validity &amp; Joined</th>
                  {staffPermissions.viewPayments && (
                    <th className="py-3 px-4 hidden lg:table-cell">Payment Status</th>
                  )}
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D1D] text-xs">
                {filteredMembers.map((member) => {
                  const paymentSummary = getMemberPaymentSummary(member);
                  const shortId = member.uid.startsWith('demo_')
                    ? member.uid.toUpperCase()
                    : `MEM-${member.uid.slice(0, 8).toUpperCase()}`;

                  return (
                    <tr key={member.uid} className="hover:bg-[#1C1C1C] transition-colors group">
                      {/* Name & Photo */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-[#202020] border border-[#2E2E2E] flex items-center justify-center overflow-hidden shrink-0 font-semibold text-white text-xs">
                            {member.displayName.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-white group-hover:text-[#EF4444] transition-colors">
                              {member.displayName}
                            </p>
                            <p className="text-xs text-[#8A8A8A]">
                              {member.preferredGoal || 'General Fitness'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* ID & Phone */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] bg-[#121212] px-1.5 py-0.5 rounded border border-[#2A2A2A] text-[#D4D4D4]">
                              {shortId}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(member.uid)}
                              title="Copy UID"
                              className="text-[#8A8A8A] hover:text-white transition-colors cursor-pointer"
                            >
                              {copiedId === member.uid ? (
                                <Check className="h-3.5 w-3.5 text-[#10B981]" strokeWidth={1.75} />
                              ) : (
                                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-[#8A8A8A]">
                            <Phone className="h-3 w-3 text-[#666666] shrink-0" strokeWidth={1.75} />
                            <span>{member.phone || 'No phone'}</span>
                          </div>
                        </div>
                      </td>

                      {/* Plan & Status */}
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#E5E5E5]">{member.planName}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] ${getMembershipStatusBadgeClass(
                              member.membershipStatus
                            )}`}
                          >
                            {formatMembershipStatusLabel(member.membershipStatus)}
                          </span>
                          {member.durationLabel && (
                            <span className="text-[11px] text-[#7A7A7A] hidden sm:inline">
                              · {member.durationLabel}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Validity & Joined */}
                      <td className="py-3.5 px-4 hidden md:table-cell text-xs">
                        <div className="space-y-0.5 text-[#8A8A8A]">
                          {member.expiryDateIso ? (
                            <p className="font-mono text-xs text-[#E5E5E5] tabular-nums">
                              Exp: <span className="font-semibold">{member.expiryDateIso}</span>
                            </p>
                          ) : (
                            <p className="text-xs text-[#7A7A7A]">No expiry set</p>
                          )}
                          <p className="text-[11px] text-[#7A7A7A] tabular-nums">
                            Joined: {member.joinedAtIso ? member.joinedAtIso.slice(0, 10) : '—'}
                          </p>
                        </div>
                      </td>

                      {/* Payment Status */}
                      {staffPermissions.viewPayments && (
                        <td className="py-3.5 px-4 hidden lg:table-cell">
                          <div className="space-y-0.5">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] ${paymentSummary.badgeColor}`}
                            >
                              {paymentSummary.label}
                            </span>
                            <p className="text-[11px] text-[#7A7A7A]">{paymentSummary.detail}</p>
                          </div>
                        </td>
                      )}

                      {/* Action buttons */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedMember(member)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1A1A1A] px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:border-[#4A4A4A] hover:bg-[#242424] cursor-pointer transition-colors"
                            title="View complete member profile"
                          >
                            <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span className="hidden sm:inline">Details</span>
                          </button>

                          {canEditMembers && (
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#2E2E2E] bg-[#1A1A1A] px-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white hover:border-[#4A4A4A] cursor-pointer transition-colors"
                              title="Edit Member Information"
                            >
                              <Pencil className="h-3 w-3" strokeWidth={1.75} />
                              <span className="hidden xl:inline">Edit</span>
                            </button>
                          )}

                          {staffPermissions.viewAttendance && (
                            <button
                              type="button"
                              disabled={
                                !isMembershipAccessAllowed({
                                  status: member.membershipStatus,
                                  expiryDateIso: member.expiryDateIso,
                                  expiryAtMs: member.expiryAtMs,
                                  timezone: member.timezone,
                                })
                              }
                              onClick={() => void onDeskCheckIn(member)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#164E35] bg-[#0A261A] px-2.5 text-[11px] font-semibold uppercase text-[#34D399] hover:bg-[#0D3323] cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                              title="Check In Member at Desk"
                            >
                              <BadgeCheck className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Check In</span>
                            </button>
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

      {/* =========================================================================
          ADD NEW MEMBER MODAL
      ========================================================================== */}
      <AnimatePresence>
      {addModalOpen && (
        <motion.div
          key="add-member-backdrop"
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setAddModalOpen(false);
              setConvertingEnquiry(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            key="add-member-dialog"
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
            }
            className="w-full max-w-2xl rounded-2xl border border-[#2A2A2A] bg-[#161616] shadow-2xl shadow-black/75 my-auto font-sans"
          >
            <div className="px-5 py-3.5 rounded-t-2xl border-b border-[#262626] flex items-center justify-between bg-[#121212]">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Add New Member Record
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setAddModalOpen(false);
                  setConvertingEnquiry(null);
                }}
                className="rounded-lg p-1.5 text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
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

              {addError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-3 text-xs text-[#FCA5A5] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" />
                  <span>{addError}</span>
                </div>
              )}

              {/* Duplicate Phone/Email Notice & Linking */}
              {duplicatePhoneMatch && (
                <div className="rounded-lg border border-[#854D0E] bg-[#2E1805] p-3.5 space-y-2">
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
                </div>
              )}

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
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => {
                    setAddModalOpen(false);
                    setConvertingEnquiry(null);
                  }}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#444444] hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addBusy || Boolean(duplicatePhoneMatch)}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {addBusy
                    ? 'Registering Member...'
                    : convertingEnquiry
                    ? 'Convert & Register Member'
                    : 'Register Member'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* =========================================================================
          EDIT MEMBER MODAL
      ========================================================================== */}
      <AnimatePresence>
      {editModalOpen && memberToEdit && (
        <motion.div
          key="edit-member-backdrop"
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            key="edit-member-dialog"
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
            }
            className="w-full max-w-2xl rounded-2xl border border-[#2A2A2A] bg-[#161616] shadow-2xl shadow-black/75 my-auto font-sans"
          >
            <div className="px-5 py-3.5 rounded-t-2xl border-b border-[#262626] flex items-center justify-between bg-[#121212]">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Update {memberToEdit.displayName}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setEditModalOpen(false)}
                className="rounded-lg p-1.5 text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              {editError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-3 text-xs text-[#FCA5A5] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" />
                  <span>{editError}</span>
                </div>
              )}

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
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {editBusy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* =========================================================================
          WALK-IN QUICK LEAD MODAL
      ========================================================================== */}
      <AnimatePresence>
      {walkInModalOpen && (
        <motion.div
          key="walkin-backdrop"
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setWalkInModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <motion.div
            key="walkin-dialog"
            role="dialog"
            aria-modal="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
            }
            className="w-full max-w-lg rounded-2xl border border-[#2A2A2A] bg-[#161616] p-5 space-y-4 shadow-2xl shadow-black/75 font-sans"
          >
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <h3 className="text-[15px] font-semibold tracking-tight text-white">
                Log Walk-In Prospect
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setWalkInModalOpen(false)}
                className="rounded-lg p-1.5 text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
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
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setWalkInModalOpen(false)}
                  className="h-9 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#444444] hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={walkInBusy}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {walkInBusy ? 'Saving...' : 'Save Walk-In Record'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
