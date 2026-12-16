/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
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
    paymentMethod: 'upi' | 'card_gateway' | 'front_desk';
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

const PRESET_AVATARS = [
  { id: 'av_1', label: 'Male Fit', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80' },
  { id: 'av_2', label: 'Female Athlete', url: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80' },
  { id: 'av_3', label: 'Powerlifter', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80' },
  { id: 'av_4', label: 'Conditioning', url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=150&q=80' },
];

const DEFAULT_PLANS = [
  { id: 'plan-annual', name: 'Annual Membership', duration: '12 Months', priceDisplay: '₹5,999', priceInr: 5999, days: 365 },
  { id: 'plan-female-annual', name: 'Female Annual Offer (12–3 PM)', duration: '12 Months', priceDisplay: '₹4,999', priceInr: 4999, days: 365 },
  { id: 'plan-monthly', name: 'Monthly Membership', duration: '1 Month', priceDisplay: '₹2,500', priceInr: 2500, days: 30 },
  { id: 'plan-quarterly', name: '3-Month Term Pass', duration: '3 Months', priceDisplay: '₹4,500', priceInr: 4500, days: 90 },
  { id: 'plan-couple-annual', name: 'Couple Membership', duration: '12 Months', priceDisplay: '₹10,999', priceInr: 10999, days: 365 },
  { id: 'plan-group4-annual', name: 'Group of 4 Membership', duration: '12 Months', priceDisplay: '₹19,999', priceInr: 19999, days: 365 },
];

export const StaffMembersSection: React.FC<StaffMembersSectionProps> = (props) => {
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
  const [addPhoto, setAddPhoto] = useState('');
  const [addPlanId, setAddPlanId] = useState('plan-annual');
  const [addJoiningDate, setAddJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [addStatus, setAddStatus] = useState<'active' | 'pending_verification' | 'inactive'>('active');
  const [addCollectPayment, setAddCollectPayment] = useState(true);
  const [addPaymentMethod, setAddPaymentMethod] = useState<'upi' | 'front_desk' | 'card_gateway'>('upi');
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
  const [editPhoto, setEditPhoto] = useState('');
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
    setEditPhoto(member.photoURL || '');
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
      photoURL: addPhoto.trim() || undefined,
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
        setAddPhoto('');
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
      photoURL: editPhoto.trim(),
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
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-[#EF3340]" />
              <span>Member Management Directory</span>
              <span className="text-xs font-normal normal-case text-[#8E8E8E] bg-[#1C1C1C] px-2.5 py-0.5 rounded-full border border-[#2A2A2A]">
                {filteredMembers.length} {filteredMembers.length === 1 ? 'member' : 'members'}
              </span>
            </h2>
            <p className="text-xs text-[#8E8E8E] mt-0.5">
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
                className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] pl-8 pr-3 text-xs text-white placeholder:text-[#555555] focus:outline-none focus:border-[#E11D2E]"
              />
            </div>

            {canAddMembers && (
              <button
                type="button"
                onClick={() => {
                  setAddError('');
                  setAddModalOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-3.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer shadow-md shadow-[#E11D2E]/20"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Member</span>
              </button>
            )}

            {staffPermissions.manageEnquiries && onRecordWalkInEnquiry && (
              <button
                type="button"
                onClick={() => setWalkInModalOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1A1A1A] px-3 text-xs font-semibold uppercase tracking-wider text-[#D4D4D4] hover:text-white hover:border-[#4B4B4B] cursor-pointer"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-[#EF3340]" />
                <span>Log Walk-In</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2 border-t border-[#1D1D1D] pt-3">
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
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#E11D2E] text-white'
                  : 'border border-[#262626] bg-[#161616] text-[#A3A3A3] hover:text-white hover:border-[#383838]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                  statusFilter === tab.id
                    ? 'bg-black/30 text-white'
                    : 'bg-[#222222] text-[#8E8E8E]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Members Table */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] overflow-hidden shadow-lg">
        {filteredMembers.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Users className="h-10 w-10 text-[#444444] mx-auto" />
            <p className="text-sm font-semibold text-white">No members match your search criteria</p>
            <p className="text-xs text-[#8E8E8E] max-w-sm mx-auto">
              Try adjusting your search terms or filters, or use the &quot;Add Member&quot; button above to register a new member.
            </p>
            {canAddMembers && (
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E11D2E] px-3.5 py-2 text-xs font-semibold uppercase text-white hover:bg-[#DC2626]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Register First Member</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#202020] bg-[#0B0B0B] text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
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
                    <tr key={member.uid} className="hover:bg-[#151515] transition-colors group">
                      {/* Name & Photo */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-[#1C1C1C] border border-[#2E2E2E] flex items-center justify-center overflow-hidden shrink-0 font-bold text-white text-xs">
                            {member.photoURL ? (
                              <img
                                src={member.photoURL}
                                alt={member.displayName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              member.displayName.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-white group-hover:text-[#EF3340] transition-colors">
                              {member.displayName}
                            </p>
                            <p className="text-[11px] text-[#8E8E8E]">
                              {member.preferredGoal || 'General Fitness'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* ID & Phone */}
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] bg-[#181818] px-1.5 py-0.5 rounded border border-[#2A2A2A] text-[#D4D4D4]">
                              {shortId}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(member.uid)}
                              title="Copy UID"
                              className="text-[#666666] hover:text-white transition-colors"
                            >
                              {copiedId === member.uid ? (
                                <Check className="h-3 w-3 text-[#10B981]" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center gap-1 text-[11px] text-[#A3A3A3]">
                            <Phone className="h-3 w-3 text-[#737373] shrink-0" />
                            <span>{member.phone || 'No phone'}</span>
                          </div>
                        </div>
                      </td>

                      {/* Plan & Status */}
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#E5E5E5]">{member.planName}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${getMembershipStatusBadgeClass(
                              member.membershipStatus
                            )}`}
                          >
                            {formatMembershipStatusLabel(member.membershipStatus)}
                          </span>
                          {member.durationLabel && (
                            <span className="text-[10px] text-[#737373] hidden sm:inline">
                              · {member.durationLabel}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Validity & Joined */}
                      <td className="py-3 px-4 hidden md:table-cell text-[11px]">
                        <div className="space-y-0.5 text-[#A3A3A3]">
                          {member.expiryDateIso ? (
                            <p className="font-mono text-[11px] text-[#E5E5E5]">
                              Exp: <span className="font-semibold">{member.expiryDateIso}</span>
                            </p>
                          ) : (
                            <p className="text-[11px] text-[#737373]">No expiry set</p>
                          )}
                          <p className="text-[10px] text-[#737373]">
                            Joined: {member.joinedAtIso ? member.joinedAtIso.slice(0, 10) : '—'}
                          </p>
                        </div>
                      </td>

                      {/* Payment Status */}
                      {staffPermissions.viewPayments && (
                        <td className="py-3 px-4 hidden lg:table-cell">
                          <div className="space-y-0.5">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${paymentSummary.badgeColor}`}
                            >
                              {paymentSummary.label}
                            </span>
                            <p className="text-[10px] text-[#737373]">{paymentSummary.detail}</p>
                          </div>
                        </td>
                      )}

                      {/* Action buttons */}
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedMember(member)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#2C2C2C] bg-[#171717] px-2.5 text-[11px] font-semibold uppercase text-white hover:border-[#EF3340] hover:text-[#EF3340] cursor-pointer transition-colors"
                            title="View complete member profile"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Details</span>
                          </button>

                          {canEditMembers && (
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#2C2C2C] bg-[#171717] px-2 text-[11px] font-semibold uppercase text-[#A3A3A3] hover:text-white hover:border-[#444444] cursor-pointer"
                              title="Edit Member Information"
                            >
                              <Pencil className="h-3 w-3" />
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
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#262626] bg-[#111111] shadow-2xl overflow-hidden my-auto animate-in fade-in-50">
            <div className="px-6 py-4 border-b border-[#202020] flex items-center justify-between bg-[#0B0B0B]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
                  MEMBERSHIP REGISTRATION DESK
                </p>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Add New Member Record
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddModalOpen(false);
                  setConvertingEnquiry(null);
                }}
                className="text-[#8E8E8E] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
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

              {addError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-3 text-xs text-[#FCA5A5] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF3340]" />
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
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1E1E1E] pb-1">
                  1. Personal &amp; Contact Details
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={addName}
                      onChange={(e) => setAddName(e.target.value)}
                      placeholder="e.g. Vikram Sharma"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white placeholder:text-[#555555] focus:border-[#E11D2E]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={addPhone}
                      onChange={(e) => setAddPhone(e.target.value)}
                      placeholder="+91 98250 00000"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white placeholder:text-[#555555] focus:border-[#E11D2E]"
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
                      value={addEmail}
                      onChange={(e) => setAddEmail(e.target.value)}
                      placeholder="member@example.com"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white placeholder:text-[#555555] focus:border-[#E11D2E]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Gender
                    </label>
                    <select
                      value={addGender}
                      onChange={(e) => setAddGender(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={addDob}
                      onChange={(e) => setAddDob(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                    Residential Address
                  </label>
                  <input
                    type="text"
                    value={addAddress}
                    onChange={(e) => setAddAddress(e.target.value)}
                    placeholder="House/Flat, Street, Locality, Ahmedabad"
                    className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white placeholder:text-[#555555]"
                  />
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="space-y-3 pt-2">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1E1E1E] pb-1">
                  2. Emergency Contact
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Emergency Contact Name
                    </label>
                    <input
                      type="text"
                      value={addEmergName}
                      onChange={(e) => setAddEmergName(e.target.value)}
                      placeholder="e.g. Ramesh Patel (Father)"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white placeholder:text-[#555555]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Emergency Contact Phone
                    </label>
                    <input
                      type="tel"
                      value={addEmergPhone}
                      onChange={(e) => setAddEmergPhone(e.target.value)}
                      placeholder="+91 98250 99999"
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white placeholder:text-[#555555]"
                    />
                  </div>
                </div>
              </div>

              {/* Fitness Goal & Profile Photo */}
              <div className="space-y-3 pt-2">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1E1E1E] pb-1">
                  3. Fitness Profile &amp; Photo
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Primary Fitness Goal
                    </label>
                    <select
                      value={addGoal}
                      onChange={(e) => setAddGoal(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                    >
                      <option>General Fitness</option>
                      <option>Hypertrophy &amp; Strength</option>
                      <option>Fat Loss &amp; Conditioning</option>
                      <option>Strength &amp; Power</option>
                      <option>Zumba &amp; Toning</option>
                      <option>Athletic Conditioning</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Profile Photo URL
                    </label>
                    <input
                      type="url"
                      value={addPhoto}
                      onChange={(e) => setAddPhoto(e.target.value)}
                      placeholder="https://..."
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white placeholder:text-[#555555]"
                    />
                  </div>
                </div>

                {/* Preset Avatars */}
                <div>
                  <span className="text-[10px] text-[#8E8E8E] block mb-1">Or choose preset avatar:</span>
                  <div className="flex gap-2">
                    {PRESET_AVATARS.map((av) => (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setAddPhoto(av.url)}
                        className={`h-9 w-9 rounded-full border overflow-hidden cursor-pointer ${
                          addPhoto === av.url ? 'border-[#EF3340] ring-2 ring-[#EF3340]' : 'border-[#333333]'
                        }`}
                      >
                        <img src={av.url} alt={av.label} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Membership Plan & Initial Validity */}
              <div className="space-y-3 pt-2">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1E1E1E] pb-1">
                  4. Membership Plan &amp; Billing
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Select Membership Plan
                    </label>
                    <select
                      value={addPlanId}
                      onChange={(e) => setAddPlanId(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                    >
                      {availablePlans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.duration} · {p.priceDisplay})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Joining / Start Date
                    </label>
                    <input
                      type="date"
                      value={addJoiningDate}
                      onChange={(e) => setAddJoiningDate(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Initial Membership Status
                    </label>
                    <select
                      value={addStatus}
                      onChange={(e) => setAddStatus(e.target.value as typeof addStatus)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                    >
                      <option value="active">Active (Access Allowed)</option>
                      <option value="pending_verification">Pending Verification</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>

                  <div className="flex flex-col justify-end">
                    <label className="flex items-center gap-2 cursor-pointer pb-2">
                      <input
                        type="checkbox"
                        checked={addCollectPayment}
                        onChange={(e) => setAddCollectPayment(e.target.checked)}
                        className="rounded border-[#333333] text-[#EF3340] focus:ring-0"
                      />
                      <span className="font-semibold text-white">Record front desk payment collected</span>
                    </label>
                  </div>
                </div>

                {addCollectPayment && (
                  <div className="rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#8E8E8E] block">
                        Payment Method
                      </span>
                      <div className="flex gap-2 mt-1">
                        {[
                          { id: 'upi', label: 'UPI / QR' },
                          { id: 'front_desk', label: 'Cash Desk' },
                          { id: 'card_gateway', label: 'POS Card' },
                        ].map((pm) => (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setAddPaymentMethod(pm.id as typeof addPaymentMethod)}
                            className={`rounded px-2.5 py-1 text-[11px] font-semibold uppercase ${
                              addPaymentMethod === pm.id
                                ? 'bg-[#10B981] text-black font-bold'
                                : 'border border-[#333333] text-[#A3A3A3]'
                            }`}
                          >
                            {pm.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-[#8E8E8E] block">
                        Amount to Collect
                      </span>
                      <span className="text-sm font-mono font-bold text-white">
                        {availablePlans.find((p) => p.id === addPlanId)?.priceDisplay || '₹5,999'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#1E1E1E]">
                <button
                  type="button"
                  onClick={() => {
                    setAddModalOpen(false);
                    setConvertingEnquiry(null);
                  }}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addBusy || Boolean(duplicatePhoneMatch)}
                  className="h-9 rounded-lg bg-[#E11D2E] px-5 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50 cursor-pointer shadow-md shadow-[#E11D2E]/20"
                >
                  {addBusy
                    ? 'Registering Member...'
                    : convertingEnquiry
                    ? 'Convert & Register Member'
                    : 'Register Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          EDIT MEMBER MODAL
      ========================================================================== */}
      {editModalOpen && memberToEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#262626] bg-[#111111] shadow-2xl overflow-hidden my-auto animate-in fade-in-50">
            <div className="px-6 py-4 border-b border-[#202020] flex items-center justify-between bg-[#0B0B0B]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
                  EDIT MEMBER RECORD
                </p>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Update {memberToEdit.displayName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="text-[#8E8E8E] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              {editError && (
                <div className="rounded-lg border border-[#7F1D1D] bg-[#2B0E11] p-3 text-xs text-[#FCA5A5] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF3340]" />
                  <span>{editError}</span>
                </div>
              )}

              {/* Personal Information */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1E1E1E] pb-1">
                  Contact &amp; Identification
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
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
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Gender
                    </label>
                    <select
                      value={editGender}
                      onChange={(e) => setEditGender(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={editDob}
                      onChange={(e) => setEditDob(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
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
                    className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="space-y-3 pt-2">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1E1E1E] pb-1">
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
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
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
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Goal & Photo */}
              <div className="space-y-3 pt-2">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1E1E1E] pb-1">
                  Fitness Goal &amp; Avatar
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Preferred Goal
                    </label>
                    <input
                      type="text"
                      value={editGoal}
                      onChange={(e) => setEditGoal(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                      Photo URL
                    </label>
                    <input
                      type="url"
                      value={editPhoto}
                      onChange={(e) => setEditPhoto(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Membership Plan & Lifecycle (Authorized Staff only) */}
              {canManageMembershipLifecycle && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1E1E1E] pb-1">
                    Membership Plan &amp; Status (Authorized Only)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                        Membership Plan
                      </label>
                      <select
                        value={editPlanId}
                        onChange={(e) => setEditPlanId(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                      >
                        {availablePlans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.duration})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                        Membership Status
                      </label>
                      <select
                        value={editStatus}
                        onChange={(e) =>
                          setEditStatus(e.target.value as typeof editStatus)
                        }
                        className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                      >
                        <option value="active">Active</option>
                        <option value="expiring_soon">Expiring Soon</option>
                        <option value="pending_verification">Pending Verification</option>
                        <option value="expired">Expired</option>
                        <option value="suspended">Suspended</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={editStartDate}
                        onChange={(e) => setEditStartDate(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="date"
                        value={editExpiryDate}
                        onChange={(e) => setEditExpiryDate(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] px-2 text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#1E1E1E]">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="h-9 rounded-lg bg-[#E11D2E] px-5 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50 cursor-pointer"
                >
                  {editBusy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          WALK-IN QUICK LEAD MODAL
      ========================================================================== */}
      {walkInModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 animate-in fade-in-50">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
                  FRONT-DESK REGISTRATION DESK
                </p>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Log Walk-In Prospect
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setWalkInModalOpen(false)}
                className="text-[#8E8E8E] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-[#8E8E8E]">
              Records a verified prospect lead into Enquiries for follow-up and trial pass scheduling.
            </p>
            <form onSubmit={handleWalkInSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  placeholder="Prospect Name"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                    Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                    placeholder="+91 ..."
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={walkInEmail}
                    onChange={(e) => setWalkInEmail(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                    placeholder="prospect@example.com"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                  Plan Interest
                </label>
                <select
                  value={walkInInterest}
                  onChange={(e) => setWalkInInterest(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                >
                  <option>Annual Membership (₹5,999)</option>
                  <option>Monthly Membership (₹2,500)</option>
                  <option>Female Annual Offer (₹4,999 · 12–3 PM)</option>
                  <option>Couple Membership (₹10,999)</option>
                  <option>Group of 4 Membership (₹19,999)</option>
                  <option>Day Pass / Facility Tour</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold uppercase tracking-wider text-[#B8B8B8] mb-1">
                  Desk Notes
                </label>
                <input
                  type="text"
                  value={walkInNotes}
                  onChange={(e) => setWalkInNotes(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                  placeholder="Preferred training batch timing, goals..."
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWalkInModalOpen(false)}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={walkInBusy}
                  className="h-9 rounded-lg bg-[#E11D2E] px-4 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50 cursor-pointer"
                >
                  {walkInBusy ? 'Saving...' : 'Save Walk-In Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
