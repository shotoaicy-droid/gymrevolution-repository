/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../../../../lib/firebase';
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
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  Dumbbell,
  FileText,
  History,
  Link2,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  formatMembershipStatusLabel,
  getMembershipStatusBadgeClass,
  isMembershipAccessAllowed,
} from '../../../../lib/membershipLifecycleService';
import {
  cancelMemberInvitation,
  createOrResendMemberInvitation,
  fetchMemberAuditLogs,
  formatInvitationStatus,
  formatMemberAccountStatus,
} from '../../../../lib/memberActivationService';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { buildWhatsAppChatUrl } from '../../../../lib/whatsappService';
import {
  MemberActivationAuditLogRecord,
  MembershipHistoryRecord,
  MembershipOrder,
  PhysicalMemberRecord,
} from '../../../../types/platform';
import {
  formatInr,
  MemberDirectoryRow,
  MemberFormData,
  MemberInternalNote,
  StaffPortalSharedProps,
} from '../../types/staffPortal';
import { PreRegisterMemberModal } from './PreRegisterMemberModal';

interface StaffMemberProfileViewProps extends StaffPortalSharedProps {
  member: MemberDirectoryRow;
  onBackToDirectory: () => void;
  onSelectMember: (member: MemberDirectoryRow) => void;
  onDeskCheckIn: (member: MemberDirectoryRow) => Promise<boolean | void>;
  onAssignTrainer: (memberUid: string, trainerUid: string) => Promise<void>;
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
    durationLabel?: string;
    priceDisplay?: string;
    durationDays?: number;
  }) => Promise<void>;
  lifecycleHistory?: MembershipHistoryRecord[];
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
  onPreRegisteredMemberSaved?: (
    member: PhysicalMemberRecord,
    mode: 'create' | 'edit'
  ) => Promise<void> | void;
}

const DEFAULT_PLANS = [
  { id: 'plan-annual', name: 'Annual Membership', duration: '12 Months', priceDisplay: '₹5,999', priceInr: 5999, days: 365 },
  { id: 'plan-female-annual', name: 'Female Annual Offer (12–3 PM)', duration: '12 Months', priceDisplay: '₹4,999', priceInr: 4999, days: 365 },
  { id: 'plan-monthly', name: 'Monthly Membership', duration: '1 Month', priceDisplay: '₹2,500', priceInr: 2500, days: 30 },
  { id: 'plan-quarterly', name: '3-Month Term Pass', duration: '3 Months', priceDisplay: '₹4,500', priceInr: 4500, days: 90 },
  { id: 'plan-couple-annual', name: 'Couple Membership', duration: '12 Months', priceDisplay: '₹10,999', priceInr: 10999, days: 365 },
  { id: 'plan-group4-annual', name: 'Group of 4 Membership', duration: '12 Months', priceDisplay: '₹19,999', priceInr: 19999, days: 365 },
];

export const StaffMemberProfileView: React.FC<StaffMemberProfileViewProps> = ({
  member,
  members,
  orders,
  attendanceRecords,
  staffRoles,
  workoutPlans,
  managedPlans,
  physicalMembers,
  supportTickets = [],
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  lifecycleHistory = [],
  onBackToDirectory,
  onSelectMember,
  onDeskCheckIn,
  onAssignTrainer,
  onAdjustMembership,
  onEditMember,
  onRecordPayment,
  onPreRegisteredMemberSaved,
  onNavigateSection,
  onSetStatus,
  onSetError,
}) => {
  const prefersReduced = useReducedMotion();
  const { businessProfile } = useGymPolicies();

  // Active Profile Tab
  const [activeTab, setActiveTab] = useState<
    'overview' | 'membership' | 'payments' | 'attendance' | 'workouts' | 'notes'
  >('overview');

  // Quick Switcher search
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  // Modals
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [preRegEditOpen, setPreRegEditOpen] = useState(false);
  const [renewalModalOpen, setRenewalModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<MembershipOrder | null>(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteModal, setInviteModal] = useState<{
    memberId: string;
    memberName: string;
    phoneMasked: string;
    activationUrl: string;
    expiresAtIso: string;
    isResend: boolean;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Audit logs for memberId
  const [auditLogs, setAuditLogs] = useState<MemberActivationAuditLogRecord[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Edit form state
  const [editName, setEditName] = useState(member.displayName || '');
  const [editPhone, setEditPhone] = useState(member.phone || '');
  const [editEmail, setEditEmail] = useState(member.email || '');
  const [editGender, setEditGender] = useState(member.gender || 'male');
  const [editDob, setEditDob] = useState(member.dateOfBirth || '');
  const [editAddress, setEditAddress] = useState(member.address || '');
  const [editEmergName, setEditEmergName] = useState(member.emergencyContactName || '');
  const [editEmergPhone, setEditEmergPhone] = useState(member.emergencyContactPhone || '');
  const [editGoal, setEditGoal] = useState(member.preferredGoal || 'General Fitness');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  // Renewal form state
  const [renewalPlanId, setRenewalPlanId] = useState('plan-annual');
  const [renewalStartDate, setRenewalStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [renewalPaymentMethod, setRenewalPaymentMethod] = useState<'upi' | 'front_desk' | 'card'>('upi');
  const [renewalBusy, setRenewalBusy] = useState(false);

  // Payment form state
  const [payAmount, setPayAmount] = useState('5999');
  const [payPlanName, setPayPlanName] = useState('Annual Membership');
  const [payMethod, setPayMethod] = useState<'upi' | 'front_desk' | 'card'>('front_desk');
  const [payBusy, setPayBusy] = useState(false);

  // Lifecycle override fields
  const [overrideStartDate, setOverrideStartDate] = useState(member.startDateIso || '');
  const [overrideExpiryDate, setOverrideExpiryDate] = useState(member.expiryDateIso || '');
  const [overrideReason, setOverrideReason] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const loadAudit = async () => {
      if (!member.memberId || staffRole === 'trainer') {
        setAuditLogs([]);
        return;
      }
      setAuditLoading(true);
      const res = await fetchMemberAuditLogs(member.memberId);
      if (active) {
        setAuditLogs(res.success && res.logs ? res.logs : []);
        setAuditLoading(false);
      }
    };
    void loadAudit();
    return () => {
      active = false;
    };
  }, [member.memberId, member.updatedAtIso, member.invitedAtIso, staffRole]);

  // Internal Notes state subscribed from Firestore collection memberInternalNotes
  const [internalNotes, setInternalNotes] = useState<MemberInternalNote[]>([]);
  useEffect(() => {
    if (!member?.uid) return;
    let unsub: (() => void) | undefined;
    try {
      const q = query(collection(db, 'memberInternalNotes'), where('memberUid', '==', member.uid));
      unsub = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as MemberInternalNote);
          rows.sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          setInternalNotes(rows);
        },
        () => {}
      );
    } catch {}
    return () => {
      if (unsub) unsub();
    };
  }, [member?.uid]);

  const [newNoteCategory, setNewNoteCategory] = useState<MemberInternalNote['category']>('service');
  const [newNoteContent, setNewNoteContent] = useState('');

  const coaches = useMemo(() => staffRoles.filter((s) => s.active), [staffRoles]);

  const availablePlans = useMemo(() => {
    if (managedPlans && managedPlans.length > 0) {
      return managedPlans.map((p) => ({
        id: p.planId,
        name: p.tierName,
        duration: p.durationLabel,
        priceDisplay: p.priceDisplay,
        priceInr: p.amountInr,
        days: p.durationLabel.toLowerCase().includes('month')
          ? (parseInt(p.durationLabel, 10) || 12) * 30
          : 365,
      }));
    }
    return DEFAULT_PLANS;
  }, [managedPlans]);

  // Member's specific records
  const memberOrders = useMemo(
    () => orders.filter((o) => o.uid === member.uid).sort(
      (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
    ),
    [orders, member.uid]
  );

  const memberAttendance = useMemo(
    () => attendanceRecords.filter((a) => a.uid === member.uid).sort(
      (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
    ),
    [attendanceRecords, member.uid]
  );

  const memberWorkouts = useMemo(
    () => workoutPlans.filter(
      (w) =>
        w.assignmentType === 'all' ||
        (w.assignedMemberIds && w.assignedMemberIds.includes(member.uid))
    ),
    [workoutPlans, member.uid]
  );

  const memberSupportTickets = useMemo(
    () => supportTickets.filter((t) => t.uid === member.uid).sort(
      (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
    ),
    [supportTickets, member.uid]
  );

  // Financial summary
  const totalPaymentsRecorded = useMemo(
    () => memberOrders.filter((o) => o.status === 'verified').reduce((sum, o) => sum + (o.amountInr || 0), 0),
    [memberOrders]
  );

  const pendingDuesOrders = useMemo(
    () => memberOrders.filter((o) => o.status === 'pending_verification'),
    [memberOrders]
  );

  const pendingDuesTotal = useMemo(
    () => pendingDuesOrders.reduce((sum, o) => sum + (o.amountInr || 0), 0),
    [pendingDuesOrders]
  );

  // Expiry calculation
  const expiryInfo = useMemo(() => {
    if (!member.expiryDateIso) return { daysLeft: null, isExpired: false, isUrgent: false };
    const expMs = new Date(member.expiryDateIso).getTime();
    const now = Date.now();
    const diffDays = Math.ceil((expMs - now) / (1000 * 60 * 60 * 24));
    return {
      daysLeft: diffDays,
      isExpired: diffDays <= 0,
      isUrgent: diffDays > 0 && diffDays <= 7,
    };
  }, [member.expiryDateIso]);

  // Last check-in
  const lastCheckIn = memberAttendance.length > 0 ? memberAttendance[0] : null;

  const copyToClipboard = (text: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteContent.trim()) return;
    const nowIso = new Date().toISOString();
    const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newNote: MemberInternalNote = {
      noteId,
      memberUid: member.uid,
      authorStaffUid: currentStaffUid,
      authorStaffName: currentStaffName,
      authorStaffRole: staffRole,
      category: newNoteCategory,
      content: newNoteContent.trim(),
      createdAtIso: nowIso,
    };
    try {
      await setDoc(doc(db, 'memberInternalNotes', noteId), {
        ...newNote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.warn('[StaffMemberProfileView] Failed to save internal note:', err);
    }
    setNewNoteContent('');
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await deleteDoc(doc(db, 'memberInternalNotes', noteId));
    } catch (err) {
      console.warn('[StaffMemberProfileView] Failed to delete internal note:', err);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEditMember) return;
    setEditBusy(true);
    setEditError('');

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

    try {
      const res = await onEditMember(member.uid, patch);
      if (res.success) {
        setEditModalOpen(false);
      } else {
        setEditError(res.error || 'Failed to update member.');
      }
    } finally {
      setEditBusy(false);
    }
  };

  const handleRenewalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRecordPayment) return;
    setRenewalBusy(true);

    const plan = availablePlans.find((p) => p.id === renewalPlanId) || availablePlans[0];
    const durationDays = plan.days || 365;
    const startMs = new Date(renewalStartDate).getTime();
    const expiryIso = new Date(startMs + durationDays * 86400000).toISOString().slice(0, 10);

    try {
      await onRecordPayment({
        uid: member.uid,
        memberName: member.displayName,
        memberContact: member.phone,
        planId: plan.id,
        planName: plan.name,
        durationLabel: plan.duration,
        priceDisplay: plan.priceDisplay,
        amountInr: plan.priceInr,
        paymentMethod: renewalPaymentMethod,
        status: 'verified',
        renewMembership: true,
        startDateIso: renewalStartDate,
        expiryDateIso: expiryIso,
      });
      setRenewalModalOpen(false);
    } finally {
      setRenewalBusy(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRecordPayment) return;
    const amountNum = parseInt(payAmount, 10) || 0;
    if (amountNum <= 0) return;
    setPayBusy(true);

    try {
      await onRecordPayment({
        uid: member.uid,
        memberName: member.displayName,
        memberContact: member.phone,
        planId: member.planId || 'plan-annual',
        planName: payPlanName,
        durationLabel: member.durationLabel || 'Standard Access',
        priceDisplay: formatInr(amountNum),
        amountInr: amountNum,
        paymentMethod: payMethod,
        status: 'verified',
      });
      setPaymentModalOpen(false);
    } finally {
      setPayBusy(false);
    }
  };

  const handleAssignChange = async (trainerUid: string) => {
    setAssignBusy(true);
    try {
      await onAssignTrainer(member.uid, trainerUid);
    } finally {
      setAssignBusy(false);
    }
  };

  const shortId =
    member.memberId ||
    (member.uid.startsWith('demo_')
      ? member.uid.toUpperCase()
      : `MEM-${member.uid.slice(0, 8).toUpperCase()}`);

  const whatsappUrl = member.phone
    ? buildWhatsAppChatUrl(
        member.phone,
        `Hello ${member.displayName}, greetings from GYM REVOLUTION! Regarding your membership (${member.planName || 'Gym Membership'}): `
      ).url
    : null;

  const canEdit = staffPermissions.editMembers || staffRole === 'owner';
  const canEditPreRegistered =
    staffRole === 'owner' ||
    Boolean(staffPermissions.preRegisterMembers) ||
    canEdit;
  const canInviteMembers =
    staffRole === 'owner' || Boolean(staffPermissions.inviteMembers);
  const canManageMemberships = staffPermissions.manageMemberships || staffRole === 'owner';

  const accountBadge = formatMemberAccountStatus(member.accountStatus, member.linkedUid);
  const inviteBadge = formatInvitationStatus(member.invitationStatus, member.linkedUid);

  const physicalRecordForEdit: PhysicalMemberRecord | null = useMemo(() => {
    if (!member.memberId && !member.isPreRegistered) return null;
    const mid = member.memberId || member.uid.replace(/^pre_/, '');
    const found = physicalMembers.find((pm) => pm.memberId === mid);
    if (found) return found;
    return {
      memberId: mid,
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
      linkedUid: member.linkedUid,
      invitationStatus: member.invitationStatus,
      activeInvitationId: member.activeInvitationId,
      invitedAtIso: member.invitedAtIso,
      invitedByName: member.invitedByName,
      createdAtIso: member.joinedAtIso,
    };
  }, [member, physicalMembers]);

  const handleOpenEditAction = () => {
    if (member.isPreRegistered) {
      setPreRegEditOpen(true);
      return;
    }
    setEditName(member.displayName);
    setEditPhone(member.phone);
    setEditEmail(member.email);
    setEditGender(member.gender || 'male');
    setEditDob(member.dateOfBirth || '');
    setEditAddress(member.address || '');
    setEditEmergName(member.emergencyContactName || '');
    setEditEmergPhone(member.emergencyContactPhone || '');
    setEditGoal(member.preferredGoal || 'General Fitness');
    setEditError('');
    setEditModalOpen(true);
  };

  const handleSendOrResendInvite = async () => {
    if (!member.memberId || !canInviteMembers) return;
    setInviteBusy(true);
    try {
      const res = await createOrResendMemberInvitation({
        actorName: currentStaffName || staffRole,
        memberId: member.memberId,
      });
      if (!res.success || !res.activationUrl) {
        onSetError(res.error || 'Could not generate activation invitation.');
        return;
      }
      setInviteModal({
        memberId: member.memberId,
        memberName: member.displayName,
        phoneMasked: res.phoneMasked || member.phone,
        activationUrl: res.activationUrl,
        expiresAtIso: res.expiresAtIso || '',
        isResend: Boolean(res.isResend),
      });
      setCopiedInvite(false);
      onSetStatus(
        `${res.isResend ? 'Resent' : 'Created'} activation link for ${member.displayName} (${member.memberId}).`
      );
      const refreshedLogs = await fetchMemberAuditLogs(member.memberId);
      if (refreshedLogs.success && refreshedLogs.logs) {
        setAuditLogs(refreshedLogs.logs);
      }
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCancelActiveInvite = async () => {
    if (!member.memberId || !canInviteMembers) return;
    setInviteBusy(true);
    try {
      const res = await cancelMemberInvitation({
        actorName: currentStaffName || staffRole,
        memberId: member.memberId,
        inviteId: member.activeInvitationId,
      });
      if (!res.success) {
        onSetError(res.error || 'Could not cancel invitation.');
        return;
      }
      onSetStatus(`Cancelled pending activation invitation for ${member.displayName}.`);
      const refreshedLogs = await fetchMemberAuditLogs(member.memberId);
      if (refreshedLogs.success && refreshedLogs.logs) {
        setAuditLogs(refreshedLogs.logs);
      }
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation & Member Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-4">
        <MotionButton
          type="button"
          onClick={onBackToDirectory}
          className="inline-flex items-center gap-2 rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#EF4444] hover:text-[#EF4444] cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Members Directory</span>
        </MotionButton>

        {/* Quick Switcher dropdown for Receptionist/Manager */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-[#A3A3A3] hidden sm:inline">
            Quick Switch Member:
          </span>
          <div className="relative w-64">
            <select
              value={member.uid}
              onChange={(e) => {
                const target = members.find((m) => m.uid === e.target.value);
                if (target) onSelectMember(target);
              }}
              className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white cursor-pointer focus:border-[#DC2626]"
            >
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName} {m.memberId ? `(${m.memberId})` : `(${formatMembershipStatusLabel(m.membershipStatus)})`}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Central Profile Header Card */}
      <motion.div
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: GR_TIMING.base, ease: GR_EASE }}
        className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 shadow-xl relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 h-40 w-40 bg-[#EF4444]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
          {/* Avatar & Core Identity */}
          <div className="flex items-start sm:items-center gap-4">
            <div className="group h-20 w-20 rounded-2xl bg-[#222222] border-2 border-[#303030] flex items-center justify-center overflow-hidden shrink-0 font-bold text-white text-2xl shadow-lg">
              {member.photoURL ? (
                <img
                  src={member.photoURL}
                  alt={member.displayName}
                  className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05]"
                />
              ) : (
                member.displayName.slice(0, 2).toUpperCase()
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white tracking-wide">
                  {member.displayName}
                </h1>
                <AnimatedStatusBadge
                  statusKey={member.membershipStatus}
                  className={`inline-block rounded-md border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${getMembershipStatusBadgeClass(
                    member.membershipStatus
                  )}`}
                >
                  {formatMembershipStatusLabel(member.membershipStatus)}
                </AnimatedStatusBadge>
                <AnimatedStatusBadge
                  statusKey={`${member.accountStatus || 'none'}_${member.linkedUid ? 'linked' : 'unlinked'}`}
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${accountBadge.className}`}
                >
                  {accountBadge.label}
                </AnimatedStatusBadge>
                {member.isPreRegistered && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border border-amber-500/35 bg-amber-500/10 text-amber-200">
                    Pre-Registered Profile
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-[#A3A3A3]">
                {/* Monospace Member ID with Copy */}
                <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/35 px-2.5 py-0.5 rounded-md transition-colors">
                  <span className="text-[10px] uppercase tracking-wider text-amber-300/80 font-semibold">
                    ID
                  </span>
                  <span className="font-mono font-bold text-amber-200">{shortId}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(member.memberId || member.uid)}
                    title={member.memberId ? 'Copy Member ID' : 'Copy full UID'}
                    className="text-amber-300/70 hover:text-white transition-colors cursor-pointer"
                  >
                    {copiedId ? (
                      <Check className="h-3 w-3 text-[#10B981]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>

                {/* Phone */}
                {staffRole !== 'trainer' && (
                  <div className="flex items-center gap-1 text-[#E5E5E5]">
                    <Phone className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>{member.phone || 'No phone registered'}</span>
                  </div>
                )}

                {/* Joined Date */}
                <div className="flex items-center gap-1 text-[#A3A3A3]">
                  <Calendar className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>
                    Joined {member.joinedAtIso ? member.joinedAtIso.slice(0, 10) : 'Recent'}
                  </span>
                </div>
              </div>

              {/* Goal subtitle */}
              <p className="text-xs text-[#A3A3A3]">
                Goal: <span className="text-[#D4D4D4] font-medium">{member.preferredGoal || 'General Fitness'}</span>
                {member.address ? ` · ${member.address}` : ''}
              </p>
            </div>
          </div>

          {/* Quick Actions Cluster */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            {(member.isPreRegistered ? canEditPreRegistered : canEdit) && (
              <MotionButton
                type="button"
                onClick={handleOpenEditAction}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#EF4444] cursor-pointer transition-colors"
              >
                <Pencil className="h-3.5 w-3.5 text-[#EF4444]" />
                <span>Edit Profile</span>
              </MotionButton>
            )}

            {!member.linkedUid && member.memberId && canInviteMembers && (
              <>
                <MotionButton
                  type="button"
                  disabled={inviteBusy}
                  onClick={() => void handleSendOrResendInvite()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold uppercase tracking-wider text-amber-200 hover:bg-amber-500/25 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {inviteBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : member.invitationStatus === 'sent' ? (
                    <RefreshCw className="h-3.5 w-3.5" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {member.invitationStatus === 'sent' ? 'Resend Invite' : 'Send Invite'}
                  </span>
                </MotionButton>
                {member.invitationStatus === 'sent' && (
                  <MotionButton
                    type="button"
                    disabled={inviteBusy}
                    onClick={() => void handleCancelActiveInvite()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[#FCA5A5] hover:border-red-500/40 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>Cancel Invite</span>
                  </MotionButton>
                )}
              </>
            )}

            {!member.isPreRegistered && canManageMemberships && (
              <MotionButton
                type="button"
                onClick={() => setRenewalModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#10B981] cursor-pointer transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#10B981]" />
                <span>Renew Plan</span>
              </MotionButton>
            )}

            {!member.isPreRegistered && staffPermissions.viewPayments && (
              <MotionButton
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#FBBF24] cursor-pointer transition-colors"
              >
                <CreditCard className="h-3.5 w-3.5 text-[#FBBF24]" />
                <span>Record Payment</span>
              </MotionButton>
            )}

            {staffPermissions.viewAttendance && (
              <MotionButton
                type="button"
                disabled={
                  Boolean(member.isPreRegistered) ||
                  !isMembershipAccessAllowed({
                    status: member.membershipStatus,
                    expiryDateIso: member.expiryDateIso,
                    expiryAtMs: member.expiryAtMs,
                    timezone: member.timezone,
                  })
                }
                onClick={() => void onDeskCheckIn(member)}
                title={
                  member.isPreRegistered
                    ? 'Attendance check-in unlocks after the member activates their online account'
                    : undefined
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#34D399] cursor-pointer disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <BadgeCheck className="h-4 w-4" />
                <span>{member.isPreRegistered ? 'Account Not Activated' : 'Check In'}</span>
              </MotionButton>
            )}

            <MotionButton
              type="button"
              onClick={() => setContactModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[#A3A3A3] hover:text-white cursor-pointer transition-colors"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Contact</span>
            </MotionButton>
          </div>
        </div>

        {/* Pre-registered onboarding status callout */}
        <MotionAlertBanner
          visible={Boolean(member.isPreRegistered)}
          bannerKey={`prereg-callout-${member.memberId || member.uid}`}
          className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3 transition-colors duration-200"
        >
          <div className="space-y-0.5">
            <p className="font-semibold text-amber-200">
              Pre-Registered Member Profile &middot; Online Account: {accountBadge.label}
            </p>
            <p className="text-[11px] text-amber-100/80">
              Permanent Gym Member ID <span className="font-mono font-bold">{shortId}</span> is reserved. Portal login, turnstile attendance, and payment ledger entries remain disabled until online activation completes. Invitation status: <strong className="text-white">{inviteBadge.label}</strong>.
            </p>
          </div>
        </MotionAlertBanner>

        {/* Quick Highlights Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-[#1F1F1F] text-xs">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#737373]">Current Plan</span>
            <p className="font-semibold text-white mt-0.5 truncate">{member.planName}</p>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-[#737373]">Expiry Status</span>
            <p className="font-semibold mt-0.5">
              {expiryInfo.isExpired ? (
                <span className="text-[#EF4444]">Expired ({member.expiryDateIso})</span>
              ) : expiryInfo.daysLeft !== null ? (
                <span className={expiryInfo.isUrgent ? 'text-[#FBBF24]' : 'text-[#10B981]'}>
                  {expiryInfo.daysLeft} days left ({member.expiryDateIso})
                </span>
              ) : (
                <span className="text-[#A3A3A3]">No Expiry Set</span>
              )}
            </p>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-[#737373]">Total Visits</span>
            <p className="font-semibold text-white mt-0.5">
              <AnimatedStatNumber value={memberAttendance.length} /> check-ins
            </p>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-[#737373]">Assigned Coach</span>
            <p className="font-semibold text-white mt-0.5 truncate">
              {coaches.find((c) => c.uid === member.assignedTrainerId)?.displayName || 'Unassigned'}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#303030] pb-3">
        {[
          { id: 'overview', label: '1. Personal Information', count: null, visible: true },
          {
            id: 'membership',
            label: '2. Membership & Lifecycle',
            count: null,
            visible: staffPermissions.viewMemberships || staffRole === 'owner',
          },
          {
            id: 'payments',
            label: '3. Payments & Receipts',
            count: staffPermissions.viewPayments ? memberOrders.length : null,
            visible: staffPermissions.viewPayments,
          },
          {
            id: 'attendance',
            label: '4. Attendance',
            count: memberAttendance.length,
            visible: staffPermissions.viewAttendance,
          },
          { id: 'workouts', label: '5. Workouts', count: memberWorkouts.length, visible: true },
          {
            id: 'notes',
            label: staffRole === 'trainer' ? '6. Coaching Notes' : '6. Notes & Support',
            count:
              internalNotes.length +
              (staffRole !== 'trainer' ? memberSupportTickets.length : 0),
            visible: true,
          },
        ]
          .filter((tab) => tab.visible)
          .map((tab) => (
          <MotionButton
            key={tab.id}
            disableLift
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-[#DC2626] text-white shadow-md shadow-[#DC2626]/20'
                : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white hover:border-[#383838]'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== null && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                  activeTab === tab.id ? 'bg-black/30 text-white' : 'bg-[#222222] text-[#A3A3A3]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </MotionButton>
        ))}
      </div>

      {/* =======================================================================
          TAB CONTENT WITH SMOOTH SUB-TRANSITION
      ======================================================================== */}
      <AnimatePresence mode="wait" initial={false}>
      {activeTab === 'overview' && (
        <MotionPageSection sectionKey="profile-tab-overview" className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Identity & Contact Card */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#303030] pb-3">
                <h3 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                  <UserCheck className="h-4 w-4 text-[#EF4444]" />
                  <span>Personal Identity &amp; Contact</span>
                </h3>
                {(member.isPreRegistered ? canEditPreRegistered : canEdit) && (
                  <button
                    type="button"
                    onClick={handleOpenEditAction}
                    className="text-[11px] font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
                  >
                    Edit Info
                  </button>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-1 border-b border-[#303030]">
                  <span className="text-[#A3A3A3]">Full Legal Name</span>
                  <span className="font-semibold text-white">{member.displayName}</span>
                </div>
                {staffRole !== 'trainer' && (
                  <div className="flex justify-between py-1 border-b border-[#303030]">
                    <span className="text-[#A3A3A3]">Primary Phone</span>
                    <span className="font-mono text-white">{member.phone || '—'}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-[#303030]">
                  <span className="text-[#A3A3A3]">Email Address</span>
                  <span className="text-white">{member.email || '—'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#303030]">
                  <span className="text-[#A3A3A3]">Date of Birth</span>
                  <span className="text-white">
                    {member.dateOfBirth ? member.dateOfBirth : 'Not recorded'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#303030]">
                  <span className="text-[#A3A3A3]">Gender</span>
                  <span className="capitalize text-white">{member.gender || 'Not specified'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#A3A3A3]">Residential Address</span>
                  <span className="text-white text-right max-w-xs">{member.address || '—'}</span>
                </div>
              </div>
            </div>

            {/* Emergency & Health Card */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#303030] pb-3">
                <h3 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                  <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
                  <span>Emergency Contact &amp; Waivers</span>
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-1 border-b border-[#303030]">
                  <span className="text-[#A3A3A3]">Emergency Contact Person</span>
                  <span className="font-semibold text-white">
                    {member.emergencyContactName || 'Not specified'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#303030]">
                  <span className="text-[#A3A3A3]">Emergency Contact Phone</span>
                  <span className="font-mono text-[#34D399]">
                    {member.emergencyContactPhone ? (
                      <a href={`tel:${member.emergencyContactPhone}`} className="hover:underline">
                        {member.emergencyContactPhone}
                      </a>
                    ) : (
                      '—'
                    )}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#303030]">
                  <span className="text-[#A3A3A3]">Digital Liability Waiver</span>
                  <span
                    className={`font-semibold ${
                      member.waiverAccepted ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {member.waiverAccepted ? 'Signed & Verified' : 'Pending Signature'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#303030]">
                  <span className="text-[#A3A3A3]">Profile Completion</span>
                  <span
                    className={`font-semibold ${
                      member.profileCompleted ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {member.profileCompleted ? 'Complete' : 'Incomplete'}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#A3A3A3]">Target Fitness Objective</span>
                  <span className="font-semibold text-white">{member.preferredGoal || 'General Fitness'}</span>
                </div>
              </div>
            </div>
          </div>

          {member.notes && (
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-2">
              <h3 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                <FileText className="h-4 w-4 text-amber-400" />
                <span>Pre-Registration Notes</span>
              </h3>
              <p className="text-xs text-[#D4D4D4] whitespace-pre-wrap">{member.notes}</p>
            </div>
          )}

          {/* Profile & Activation Audit Trail */}
          {member.memberId && staffRole !== 'trainer' && (
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#303030] pb-2">
                <h3 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                  <History className="h-4 w-4 text-[#EF4444]" />
                  <span>Profile &amp; Activation Audit Trail ({auditLogs.length})</span>
                </h3>
                {member.createdByName && (
                  <span className="text-[10px] text-[#A3A3A3]">
                    Created by {member.createdByName}
                    {member.updatedByName ? ` · Updated by ${member.updatedByName}` : ''}
                  </span>
                )}
              </div>
              {auditLoading ? (
                <p className="text-xs text-[#A3A3A3] py-2">Loading audit entries...</p>
              ) : auditLogs.length === 0 ? (
                <p className="text-xs text-[#A3A3A3] py-2">
                  No activation or profile audit events recorded yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs">
                  {auditLogs.map((log) => (
                    <div
                      key={log.logId}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-2 text-[11px]"
                    >
                      <div className="space-y-0.5">
                        <span className="font-semibold text-white uppercase">
                          {log.action.replace(/_/g, ' ')}
                        </span>
                        {log.actorName && (
                          <span className="text-[#A3A3A3] ml-2">by {log.actorName}</span>
                        )}
                        {log.details && <p className="text-[#D4D4D4] text-[11px]">{log.details}</p>}
                      </div>
                      <span className="font-mono text-[10px] text-[#737373]">
                        {new Date(log.createdAtIso).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Assigned Trainer & Coaching Panel */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <h3 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                <Dumbbell className="h-4 w-4 text-[#EF4444]" />
                <span>Assigned Personal Trainer / Fitness Coach</span>
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#A3A3A3]">Designated Coach:</p>
                <p className="text-base font-semibold text-white mt-0.5">
                  {coaches.find((c) => c.uid === member.assignedTrainerId)?.displayName || 'No trainer assigned'}
                </p>
                <p className="text-xs text-[#737373]">
                  {coaches.find((c) => c.uid === member.assignedTrainerId)?.specialty || 'General Floor Support'}
                </p>
              </div>

              {member.isPreRegistered ? (
                <p className="text-[11px] text-[#A3A3A3]">
                  Trainer assignment activates once the member links an online account.
                </p>
              ) : canEdit ? (
                <div className="w-full sm:w-64">
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Reassign Coach:
                  </label>
                  <select
                    disabled={assignBusy}
                    value={member.assignedTrainerId || ''}
                    onChange={(e) => void handleAssignChange(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-2 text-xs text-white"
                  >
                    <option value="">Unassigned</option>
                    {coaches.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {c.displayName} ({c.specialty || c.role})
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          </div>
        </MotionPageSection>
      )}

      {/* =======================================================================
          TAB 2: MEMBERSHIP & LIFECYCLE
      ======================================================================== */}
      {activeTab === 'membership' && (
        <MotionPageSection sectionKey="profile-tab-membership" className="space-y-5">
          {/* Membership Plan Banner */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#303030] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
                  ACTIVE MEMBERSHIP PLAN
                </span>
                <h3 className="font-display text-2xl font-bold uppercase text-white mt-1">
                  {member.planName}
                </h3>
                <p className="text-xs text-[#A3A3A3] mt-0.5">
                  {member.durationLabel || 'Standard Access'} · {member.priceDisplay || '—'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {member.isPreRegistered ? (
                  canEditPreRegistered && (
                    <MotionButton
                      type="button"
                      onClick={() => setPreRegEditOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold uppercase text-black hover:bg-amber-300 cursor-pointer transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Update Membership &amp; Status</span>
                    </MotionButton>
                  )
                ) : (
                  <>
                    {canManageMemberships && (
                      <MotionButton
                        type="button"
                        onClick={() => setRenewalModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer shadow-md shadow-[#DC2626]/20 transition-colors"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Renew Membership</span>
                      </MotionButton>
                    )}
                    <MotionButton
                      type="button"
                      onClick={() => onNavigateSection('memberships')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-2 text-xs font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer transition-colors"
                    >
                      <span>Open Memberships Manager</span>
                    </MotionButton>
                  </>
                )}
              </div>
            </div>

            {/* Dates & Status Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Start Date
                </span>
                <p className="font-mono text-sm font-semibold text-white">
                  {member.startDateIso || 'Not recorded'}
                </p>
              </div>

              <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Expiry Date
                </span>
                <p className="font-mono text-sm font-semibold text-white">
                  {member.expiryDateIso || 'No expiry date'}
                </p>
                {expiryInfo.daysLeft !== null && (
                  <p className={`text-[11px] font-medium ${expiryInfo.isExpired ? 'text-[#EF4444]' : 'text-[#10B981]'}`}>
                    {expiryInfo.isExpired ? 'Expired' : `${expiryInfo.daysLeft} days remaining`}
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Turnstile Access
                </span>
                <p className="font-semibold text-sm">
                  {!member.isPreRegistered &&
                  isMembershipAccessAllowed({
                    status: member.membershipStatus,
                    expiryDateIso: member.expiryDateIso,
                    expiryAtMs: member.expiryAtMs,
                    timezone: member.timezone,
                  }) ? (
                    <span className="text-[#10B981] flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4" /> Granted (Active)
                    </span>
                  ) : (
                    <span className="text-[#EF4444] flex items-center gap-1">
                      <ShieldAlert className="h-4 w-4" />{' '}
                      {member.isPreRegistered ? 'Pending Activation' : 'Restricted / Locked'}
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Authorized Lifecycle Overrides */}
          {!member.isPreRegistered && canManageMemberships && onAdjustMembership && (
            <div className="rounded-xl border border-[#3B171B] bg-[#140A0B] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C1316] pb-3">
                <h4 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                  <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
                  <span>Membership Lifecycle Overrides &amp; Date Adjustments</span>
                </h4>
                <span className="text-[10px] uppercase font-semibold text-[#FCA5A5] bg-[#3B171B] px-2 py-0.5 rounded border border-[#5C1A20]">
                  Owner / Manager Audit Trail
                </span>
              </div>

              <MotionAlertBanner
                visible={Boolean(member.suspensionReason)}
                bannerKey="suspension-reason-banner"
                className="rounded border border-[#5C1A20] bg-[#1C0A0C] px-3.5 py-2 text-xs text-[#FCA5A5]"
              >
                Active Restriction Reason: {member.suspensionReason}
              </MotionAlertBanner>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                    Correct Start Date
                  </label>
                  <input
                    type="date"
                    value={overrideStartDate}
                    onChange={(e) => setOverrideStartDate(e.target.value)}
                    className="w-full h-8 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                    Correct Expiry Date
                  </label>
                  <input
                    type="date"
                    value={overrideExpiryDate}
                    onChange={(e) => setOverrideExpiryDate(e.target.value)}
                    className="w-full h-8 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                    Audit Override Reason
                  </label>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="e.g. Front desk medical freeze / Renewal verified"
                    className="w-full h-8 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  disabled={adjustBusy}
                  onClick={async () => {
                    setAdjustBusy(true);
                    try {
                      await onAdjustMembership({
                        uid: member.uid,
                        memberName: member.displayName,
                        action: 'extend',
                        extendDays: 30,
                        reason: overrideReason.trim() || 'Staff extended validity by 30 days',
                      });
                    } finally {
                      setAdjustBusy(false);
                    }
                  }}
                  className="rounded-md border border-[#164E35] bg-[#0B2218] px-3 py-1.5 text-xs font-semibold uppercase text-[#6EE7B7] hover:bg-[#113825] cursor-pointer disabled:opacity-50"
                >
                  Extend +30 Days
                </button>

                <button
                  type="button"
                  disabled={adjustBusy}
                  onClick={async () => {
                    setAdjustBusy(true);
                    try {
                      await onAdjustMembership({
                        uid: member.uid,
                        memberName: member.displayName,
                        action: 'manual_correct',
                        startDateIso: overrideStartDate,
                        expiryDateIso: overrideExpiryDate,
                        reason: overrideReason.trim() || 'Manual validity dates correction',
                      });
                    } finally {
                      setAdjustBusy(false);
                    }
                  }}
                  className="rounded-md border border-[#303030] bg-[#171717] px-3 py-1.5 text-xs font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer disabled:opacity-50"
                >
                  Save Dates
                </button>

                {member.membershipStatus === 'suspended' || member.membershipStatus === 'cancelled' ? (
                  <button
                    type="button"
                    disabled={adjustBusy}
                    onClick={async () => {
                      setAdjustBusy(true);
                      try {
                        await onAdjustMembership({
                          uid: member.uid,
                          memberName: member.displayName,
                          action: 'reinstate',
                          reason: overrideReason.trim() || 'Staff reinstated access',
                        });
                      } finally {
                        setAdjustBusy(false);
                      }
                    }}
                    className="rounded-md bg-[#10B981] px-3 py-1.5 text-xs font-semibold uppercase text-black hover:bg-[#34D399] cursor-pointer disabled:opacity-50"
                  >
                    Reinstate Pass
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={adjustBusy}
                      onClick={async () => {
                        setAdjustBusy(true);
                        try {
                          await onAdjustMembership({
                            uid: member.uid,
                            memberName: member.displayName,
                            action: 'suspend',
                            reason: overrideReason.trim() || 'Membership suspended by staff',
                          });
                        } finally {
                          setAdjustBusy(false);
                        }
                      }}
                      className="rounded-md border border-[#9A3412] bg-[#2A1008] px-3 py-1.5 text-xs font-semibold uppercase text-[#FB923C] hover:bg-[#3D160B] cursor-pointer disabled:opacity-50"
                    >
                      Suspend Pass
                    </button>
                    <button
                      type="button"
                      disabled={adjustBusy}
                      onClick={async () => {
                        setAdjustBusy(true);
                        try {
                          await onAdjustMembership({
                            uid: member.uid,
                            memberName: member.displayName,
                            action: 'cancel',
                            reason: overrideReason.trim() || 'Membership cancelled by staff',
                          });
                        } finally {
                          setAdjustBusy(false);
                        }
                      }}
                      className="rounded-md border border-[#5C1A20] bg-[#1C0A0C] px-3 py-1.5 text-xs font-semibold uppercase text-[#FCA5A5] hover:bg-[#351014] cursor-pointer disabled:opacity-50"
                    >
                      Cancel Pass
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Historical Membership Audit Trail */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
            <h4 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
              <History className="h-4 w-4 text-[#EF4444]" />
              <span>Membership Lifecycle History ({lifecycleHistory.filter((h) => h.uid === member.uid).length})</span>
            </h4>

            {lifecycleHistory.filter((h) => h.uid === member.uid).length === 0 ? (
              <p className="text-xs text-[#A3A3A3] py-3">No previous status modifications recorded.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {lifecycleHistory
                  .filter((h) => h.uid === member.uid)
                  .map((h) => (
                    <div
                      key={h.historyId}
                      className="flex items-center justify-between border-b border-[#303030] pb-2 text-[11px]"
                    >
                      <div>
                        <span className="font-semibold text-white uppercase">
                          {h.event.replace('_', ' ')}
                        </span>
                        <span className="text-[#A3A3A3] ml-2">
                          Status: {h.previousStatus} &rarr; {h.nextStatus}
                        </span>
                        {h.reason && <span className="text-[#D4D4D4] ml-2">({h.reason})</span>}
                      </div>
                      <span className="font-mono text-[#737373]">
                        {new Date(h.timestampIso).toLocaleString()}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </MotionPageSection>
      )}

      {/* =======================================================================
          TAB 3: PAYMENTS & FINANCIALS
      ======================================================================== */}
      {activeTab === 'payments' && (
        <MotionPageSection sectionKey="profile-tab-payments" className="space-y-5">
          {!staffPermissions.viewPayments ? (
            <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
              <ShieldAlert className="mx-auto h-8 w-8 text-[#EF4444]" />
              <h2 className="font-display text-lg font-bold uppercase text-white">
                Financial Access Restricted
              </h2>
              <p className="text-xs text-[#FCA5A5]">
                Your staff role does not have permission to view billing orders or payment receipts.
              </p>
            </div>
          ) : (
            <>
              {/* Financial KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Total Payments Verified
                  </span>
                  <p className="font-display text-2xl font-bold text-[#10B981] tabular-nums">
                    {formatInr(totalPaymentsRecorded)}
                  </p>
                  <p className="text-[11px] text-[#737373]">
                    {memberOrders.filter((o) => o.status === 'verified').length} verified transactions
                  </p>
                </div>

                <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Pending Dues
                  </span>
                  <p className="font-display text-2xl font-bold text-[#FBBF24] tabular-nums">
                    {formatInr(pendingDuesTotal)}
                  </p>
                  <p className="text-[11px] text-[#737373]">
                    {pendingDuesOrders.length} orders awaiting desk settlement
                  </p>
                </div>

                <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                      {member.isPreRegistered ? 'Pre-Registered Payment Reference' : 'Financial Management'}
                    </span>
                    <p className="text-xs text-[#A3A3A3] mt-0.5">
                      {member.isPreRegistered
                        ? `Status: ${(member.paymentStatus || 'not_recorded').replace(/_/g, ' ')}${member.paymentReference ? ` · Ref: ${member.paymentReference}` : ''}`
                        : 'Record offline payment or print official receipts.'}
                    </p>
                  </div>
                  <div className="flex gap-2 pt-2">
                    {!member.isPreRegistered && (
                      <button
                        type="button"
                        onClick={() => setPaymentModalOpen(true)}
                        className="rounded bg-[#DC2626] px-3 py-1.5 text-xs font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                      >
                        Record Payment
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigateSection('payments')}
                      className="rounded border border-[#303030] bg-[#171717] px-3 py-1.5 text-xs font-semibold uppercase text-[#A3A3A3] hover:text-white"
                    >
                      Payments Ledger
                    </button>
                  </div>
                </div>
              </div>

              {/* Transactions Table */}
              <div className="rounded-xl border border-[#303030] bg-[#181818] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#303030] flex items-center justify-between">
                  <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-[#10B981]" />
                    <span>Payment History &amp; Orders ({memberOrders.length})</span>
                  </h3>
                </div>

                {memberOrders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#A3A3A3]">
                    No payment transactions recorded for this member.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#303030] bg-[#101010] text-[10px] uppercase font-bold text-[#A3A3A3]">
                          <th className="py-3 px-4">Order / Receipt ID</th>
                          <th className="py-3 px-4">Plan</th>
                          <th className="py-3 px-4">Payment Method</th>
                          <th className="py-3 px-4">Amount</th>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Receipt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1D1D1D]">
                        {memberOrders.map((o) => (
                          <tr key={o.orderId} className="hover:bg-[#181818]">
                            <td className="py-3 px-4 font-mono text-[11px] text-[#A3A3A3]">{o.orderId}</td>
                            <td className="py-3 px-4 font-semibold text-white">{o.planName}</td>
                            <td className="py-3 px-4 uppercase text-[11px] text-[#D4D4D4]">
                              {o.paymentMethod.replace('_', ' ')}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-white">
                              {formatInr(o.amountInr)}
                            </td>
                            <td className="py-3 px-4 text-[#A3A3A3]">
                              {o.createdAtIso ? o.createdAtIso.slice(0, 10) : '—'}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  o.status === 'verified'
                                    ? 'border border-[#065F46] bg-[#064E3B]/50 text-[#34D399]'
                                    : 'border border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]'
                                }`}
                              >
                                {o.status.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setReceiptOrder(o)}
                                className="inline-flex items-center gap-1 rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[11px] font-semibold uppercase text-white hover:border-[#EF4444] cursor-pointer"
                              >
                                <Printer className="h-3 w-3 text-[#EF4444]" />
                                <span>Receipt</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </MotionPageSection>
      )}

      {/* =======================================================================
          TAB 4: ATTENDANCE & VISITS
      ======================================================================== */}
      {activeTab === 'attendance' && (
        <MotionPageSection sectionKey="profile-tab-attendance" className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Total Visits
              </span>
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                <AnimatedStatNumber value={memberAttendance.length} />
              </p>
              <p className="text-[11px] text-[#737373]">Logged turnstile &amp; desk punches</p>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Last Check-In
              </span>
              <p className="font-mono text-sm font-semibold text-white mt-1">
                {lastCheckIn?.createdAtIso
                  ? new Date(lastCheckIn.createdAtIso).toLocaleString()
                  : 'No check-in yet'}
              </p>
              <p className="text-[11px] text-[#737373] capitalize">
                {lastCheckIn?.checkInMethod ? lastCheckIn.checkInMethod.replace('_', ' ') : '—'}
              </p>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-1 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Attendance Actions
                </span>
                <p className="text-xs text-[#A3A3A3] mt-0.5">Punch in or view full terminal logs.</p>
              </div>
              {staffPermissions.viewAttendance && (
                <div className="flex gap-2 pt-2">
                  {!member.isPreRegistered ? (
                    <button
                      type="button"
                      onClick={() => void onDeskCheckIn(member)}
                      className="rounded bg-[#10B981] px-3 py-1.5 text-xs font-bold uppercase text-black hover:bg-[#34D399] cursor-pointer"
                    >
                      Punch Check-In Now
                    </button>
                  ) : (
                    <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                      Unlocks after activation
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigateSection('attendance')}
                    className="rounded border border-[#303030] bg-[#171717] px-3 py-1.5 text-xs font-semibold uppercase text-[#A3A3A3] hover:text-white"
                  >
                    Full Attendance Desk
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#303030] bg-[#181818] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#303030] flex items-center justify-between">
              <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#EF4444]" />
                <span>Attendance History Log ({memberAttendance.length})</span>
              </h3>
            </div>

            {memberAttendance.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#A3A3A3]">
                No check-in sessions recorded for this member.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#303030] bg-[#101010] text-[10px] uppercase font-bold text-[#A3A3A3]">
                      <th className="py-3 px-4">Date &amp; Time</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Recorded By</th>
                      <th className="py-3 px-4">Session Notes</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D1D1D]">
                    {memberAttendance.map((a) => (
                      <tr key={a.recordId} className="hover:bg-[#181818]">
                        <td className="py-3 px-4 font-mono text-[#E5E5E5]">
                          {a.createdAtIso ? new Date(a.createdAtIso).toLocaleString() : 'Logged'}
                        </td>
                        <td className="py-3 px-4 font-medium text-white capitalize">
                          {a.checkInMethod.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 text-[#A3A3A3]">{a.recordedBy}</td>
                        <td className="py-3 px-4 text-[#A3A3A3]">{a.notes || '—'}</td>
                        <td className="py-3 px-4 text-right">
                          <span className="inline-block rounded border border-[#065F46] bg-[#064E3B]/50 px-2 py-0.5 text-[10px] font-bold uppercase text-[#34D399]">
                            Verified Entry
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </MotionPageSection>
      )}

      {/* =======================================================================
          TAB 5: WORKOUTS & COACHING
      ======================================================================== */}
      {activeTab === 'workouts' && (
        <MotionPageSection sectionKey="profile-tab-workouts" className="space-y-5">
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303030] pb-3">
              <div>
                <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                  <Dumbbell className="h-4 w-4 text-[#EF4444]" />
                  <span>Assigned Workout Programs ({memberWorkouts.length})</span>
                </h3>
                <p className="text-xs text-[#A3A3A3] mt-0.5">
                  Synchronized with the GYM REVOLUTION Workout Plan Builder and Trainer Portal.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigateSection('trainers')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3.5 py-2 text-xs font-semibold uppercase text-white hover:border-[#EF4444]"
              >
                <span>Open Trainer Hub</span>
              </button>
            </div>

            {memberWorkouts.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#A3A3A3]">
                No structured workout plan is currently assigned to this member.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {memberWorkouts.map((w) => (
                  <div
                    key={w.planId}
                    className="rounded-lg border border-[#303030] bg-[#101010] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-white text-sm">{w.title}</h4>
                        <p className="text-xs text-[#A3A3A3] mt-0.5">
                          Coach: <span className="text-[#D4D4D4]">{w.trainerName}</span> · Level:{' '}
                          <span className="text-[#EF4444]">{w.trainingLevel || 'All Levels'}</span>
                        </p>
                      </div>
                      <span className="rounded bg-[#EF4444]/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#EF4444] border border-[#EF4444]/20">
                        {w.status.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-xs text-[#A3A3A3] line-clamp-2">
                      {w.description || 'Custom structured routine'}
                    </p>

                    {w.exercises && w.exercises.length > 0 && (
                      <div className="border-t border-[#303030] pt-2 space-y-1 text-[11px]">
                        <span className="text-[10px] font-bold uppercase text-[#737373]">
                          Exercise Breakdown ({w.exercises.length}):
                        </span>
                        <div className="space-y-1">
                          {w.exercises.slice(0, 4).map((ex, i) => (
                            <div key={ex.exerciseId || i} className="flex justify-between text-[#D4D4D4]">
                              <span>{ex.name}</span>
                              <span className="font-mono text-[#A3A3A3]">
                                {ex.sets} sets &times; {ex.repetitions}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </MotionPageSection>
      )}

      {/* =======================================================================
          TAB 6: NOTES & SUPPORT
      ======================================================================== */}
      {activeTab === 'notes' && (
        <MotionPageSection sectionKey="profile-tab-notes" className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Internal Staff Notes */}
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#303030] pb-3">
                <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#EF4444]" />
                  <span>Internal Member-Service Notes</span>
                </h3>
                <span className="text-[10px] uppercase font-bold text-[#A3A3A3]">Staff Only</span>
              </div>

              {/* Add Note Form */}
              <form onSubmit={handleSaveNote} className="space-y-3">
                <div className="flex gap-2">
                  <select
                    value={newNoteCategory}
                    onChange={(e) =>
                      setNewNoteCategory(e.target.value as typeof newNoteCategory)
                    }
                    className="h-8 rounded border border-[#303030] bg-[#101010] px-2 text-xs text-white"
                  >
                    <option value="service">Front Desk Service</option>
                    <option value="billing">Billing / Dues</option>
                    <option value="workout">Fitness / Coaching</option>
                    <option value="alert">Staff Alert</option>
                    <option value="general">General Note</option>
                  </select>
                </div>

                <textarea
                  required
                  rows={2}
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  placeholder="Record an internal service log or interaction note..."
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-2.5 text-xs text-white placeholder:text-[#737373] focus:border-[#EF4444]"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 py-1.5 text-xs font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
                  >
                    <Send className="h-3 w-3" />
                    <span>Save Note</span>
                  </button>
                </div>
              </form>

              {/* Notes List */}
              <div className="space-y-2.5 pt-2">
                {internalNotes.map((note) => (
                  <div
                    key={note.noteId}
                    className="rounded-lg border border-[#303030] bg-[#101010] p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{note.authorStaffName}</span>
                        <span className="text-[10px] uppercase font-mono text-[#A3A3A3] bg-[#171717] px-1.5 py-0.2 rounded border border-[#303030]">
                          {note.authorStaffRole}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-[#EF4444]">
                          {note.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-[#737373]">
                          {new Date(note.createdAtIso).toLocaleDateString()}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(note.noteId)}
                            className="text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                            title="Delete note"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[#D4D4D4] text-xs leading-relaxed">{note.content}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Member Support Tickets (Restricted from Trainer role) */}
            {staffRole !== 'trainer' && (
              <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#303030] pb-3">
                  <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#EF4444]" />
                    <span>Member Support Requests ({memberSupportTickets.length})</span>
                  </h3>
                </div>

                {memberSupportTickets.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#A3A3A3]">
                    No support inquiries submitted by this member.
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    {memberSupportTickets.map((t) => (
                      <div
                        key={t.ticketId}
                        className="rounded-lg border border-[#303030] bg-[#101010] p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{t.subject}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              t.status === 'Resolved'
                                ? 'border border-[#065F46] bg-[#064E3B]/50 text-[#34D399]'
                                : 'border border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]'
                            }`}
                          >
                            {t.status}
                          </span>
                        </div>
                        <p className="text-xs text-[#A3A3A3]">{t.description}</p>
                        {t.staffResponse && (
                          <div className="rounded border border-[#1F2937] bg-[#111827]/40 p-2 text-[11px] text-[#93C5FD]">
                            <span className="font-bold">Staff Response: </span>
                            {t.staffResponse}
                          </div>
                        )}
                        <p className="text-[10px] font-mono text-[#737373]">
                          Submitted {new Date(t.createdAtIso).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </MotionPageSection>
      )}
      </AnimatePresence>

      {/* =======================================================================
          MODAL: EDIT PROFILE
      ======================================================================== */}
      <MotionModalShell
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        busy={editBusy}
        maxWidthClass="max-w-xl"
        scrollable
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#303030] pb-3">
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Edit Member Details
          </h3>
          <MotionButton
            type="button"
            disabled={editBusy}
            onClick={() => setEditModalOpen(false)}
            className="text-[#A3A3A3] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </MotionButton>
        </div>

        <MotionAlertBanner
          visible={Boolean(editError)}
          bannerKey="edit-member-error"
          role="alert"
          className="rounded border border-[#7F1D1D] bg-[#2B0E11] p-2.5 text-[#FCA5A5]"
        >
          {editError}
        </MotionAlertBanner>

            <form onSubmit={handleEditSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Full Name <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Phone <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Gender
                  </label>
                  <select
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value)}
                    className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={editDob}
                    onChange={(e) => setEditDob(e.target.value)}
                    className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Emergency Contact Name
                  </label>
                  <input
                    type="text"
                    value={editEmergName}
                    onChange={(e) => setEditEmergName(e.target.value)}
                    className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Emergency Contact Phone
                  </label>
                  <input
                    type="tel"
                    value={editEmergPhone}
                    onChange={(e) => setEditEmergPhone(e.target.value)}
                    className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                    Fitness Goal
                  </label>
                  <input
                    type="text"
                    value={editGoal}
                    onChange={(e) => setEditGoal(e.target.value)}
                    className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#303030]">
                <MotionButton
                  type="button"
                  disabled={editBusy}
                  onClick={() => setEditModalOpen(false)}
                  className="rounded-lg border border-[#303030] bg-[#181818] px-4 py-2 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={editBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-5 py-2 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {editBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editBusy ? 'Saving...' : 'Save Profile'}</span>
                </MotionButton>
              </div>
            </form>
      </MotionModalShell>

      {/* =======================================================================
          MODAL: RENEW MEMBERSHIP
      ======================================================================== */}
      <MotionModalShell
        open={renewalModalOpen}
        onClose={() => setRenewalModalOpen(false)}
        busy={renewalBusy}
        maxWidthClass="max-w-md"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#303030] pb-3">
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Renew Membership
          </h3>
          <MotionButton
            type="button"
            disabled={renewalBusy}
            onClick={() => setRenewalModalOpen(false)}
            className="text-[#A3A3A3] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </MotionButton>
        </div>

            <form onSubmit={handleRenewalSubmit} className="space-y-3">
              <div>
                <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                  Select Plan
                </label>
                <select
                  value={renewalPlanId}
                  onChange={(e) => setRenewalPlanId(e.target.value)}
                  className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                >
                  {availablePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.duration} · {p.priceDisplay})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={renewalStartDate}
                  onChange={(e) => setRenewalStartDate(e.target.value)}
                  className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                  Payment Method
                </label>
                <select
                  value={renewalPaymentMethod}
                  onChange={(e) =>
                    setRenewalPaymentMethod(e.target.value as typeof renewalPaymentMethod)
                  }
                  className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                >
                  <option value="upi">UPI / QR Code</option>
                  <option value="front_desk">Cash at Front Desk</option>
                  <option value="card">POS Card Machine</option>
                </select>
              </div>

              <div className="rounded-lg border border-[#303030] bg-[#101010] p-3 flex justify-between items-center">
                <span className="font-bold uppercase text-white">Total to Collect:</span>
                <span className="font-mono text-base font-bold text-[#10B981]">
                  {availablePlans.find((p) => p.id === renewalPlanId)?.priceDisplay || '₹5,999'}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#303030]">
                <MotionButton
                  type="button"
                  disabled={renewalBusy}
                  onClick={() => setRenewalModalOpen(false)}
                  className="rounded-lg border border-[#303030] bg-[#181818] px-4 py-2 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={renewalBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-5 py-2 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {renewalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{renewalBusy ? 'Processing...' : 'Confirm Renewal & Payment'}</span>
                </MotionButton>
              </div>
            </form>
      </MotionModalShell>

      {/* =======================================================================
          MODAL: RECORD PAYMENT
      ======================================================================== */}
      <MotionModalShell
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        busy={payBusy}
        maxWidthClass="max-w-md"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#303030] pb-3">
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Record Front-Desk Payment
          </h3>
          <MotionButton
            type="button"
            disabled={payBusy}
            onClick={() => setPaymentModalOpen(false)}
            className="text-[#A3A3A3] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </MotionButton>
        </div>

            <form onSubmit={handlePaymentSubmit} className="space-y-3">
              <div>
                <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                  Payment For Plan / Service
                </label>
                <input
                  type="text"
                  required
                  value={payPlanName}
                  onChange={(e) => setPayPlanName(e.target.value)}
                  className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                  Amount in INR (₹)
                </label>
                <input
                  type="number"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-3 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#A3A3A3] mb-1">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                  className="w-full h-9 rounded border border-[#303030] bg-[#101010] px-2 text-white"
                >
                  <option value="front_desk">Cash (Front Desk)</option>
                  <option value="upi">UPI / QR Code</option>
                  <option value="card">Card POS Terminal</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#303030]">
                <MotionButton
                  type="button"
                  disabled={payBusy}
                  onClick={() => setPaymentModalOpen(false)}
                  className="rounded-lg border border-[#303030] bg-[#181818] px-4 py-2 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={payBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-5 py-2 font-semibold uppercase text-black hover:bg-[#34D399] disabled:opacity-50 cursor-pointer"
                >
                  {payBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{payBusy ? 'Recording...' : 'Record Payment Order'}</span>
                </MotionButton>
              </div>
            </form>
      </MotionModalShell>

      {/* =======================================================================
          MODAL: OFFICIAL PRINTABLE RECEIPT
      ======================================================================== */}
      <MotionModalShell
        open={Boolean(receiptOrder)}
        onClose={() => setReceiptOrder(null)}
        maxWidthClass="max-w-md"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        {receiptOrder && (
          <>
            <div className="flex items-start justify-between border-b border-[#303030] pb-4">
              <div>
                <p className="font-display text-xl font-bold uppercase text-white tracking-wider">
                  {businessProfile.gymName}
                </p>
                <p className="text-[11px] text-[#A3A3A3]">
                  {businessProfile.address} &middot; Official Payment Receipt
                </p>
              </div>
              <MotionButton
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>

            <div className="space-y-2 rounded-lg border border-[#303030] bg-[#101010] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Receipt / Order ID</span>
                <span className="font-mono text-white">{receiptOrder.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Member Name</span>
                <span className="font-semibold text-white">{receiptOrder.memberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Membership Plan</span>
                <span className="text-white">{receiptOrder.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Payment Method</span>
                <span className="uppercase text-white">{receiptOrder.paymentMethod.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Status</span>
                <span className="uppercase font-bold text-[#10B981]">
                  {receiptOrder.status.replace('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#303030] pt-2 mt-2">
                <span className="font-bold uppercase text-white">Amount Paid</span>
                <span className="font-display text-lg font-bold text-white tabular-nums">
                  {formatInr(receiptOrder.amountInr)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <MotionButton
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Receipt</span>
              </MotionButton>
            </div>
          </>
        )}
      </MotionModalShell>

      {/* =======================================================================
          MODAL: CONTACT MEMBER
      ======================================================================== */}
      <MotionModalShell
        open={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        maxWidthClass="max-w-sm"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#303030] pb-3">
          <h3 className="font-display text-base font-bold uppercase text-white">
            Contact {member.displayName}
          </h3>
          <MotionButton
            type="button"
            onClick={() => setContactModalOpen(false)}
            className="text-[#A3A3A3] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </MotionButton>
        </div>

        <p className="text-xs text-[#A3A3A3]">
          Initiate communication regarding membership renewal, workout schedule, or front desk inquiry:
        </p>

        <div className="space-y-2">
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-lg border border-[#164E35] bg-[#0A261A] p-3 text-xs font-semibold text-[#34D399] hover:bg-[#0D3323] transition-colors"
            >
              <span className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" /> Message on WhatsApp
              </span>
              <span>&rarr;</span>
            </a>
          )}

          {member.phone && (
            <a
              href={`tel:${member.phone}`}
              className="flex items-center justify-between rounded-lg border border-[#303030] bg-[#181818] p-3 text-xs font-semibold text-white hover:border-[#444444] transition-colors"
            >
              <span className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#10B981]" /> Call Phone Number
              </span>
              <span>{member.phone}</span>
            </a>
          )}

          {member.email && (
            <a
              href={`mailto:${member.email}?subject=GYM%20REVOLUTION%20Update`}
              className="flex items-center justify-between rounded-lg border border-[#303030] bg-[#181818] p-3 text-xs font-semibold text-white hover:border-[#444444] transition-colors"
            >
              <span className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#EF4444]" /> Send Email
              </span>
              <span className="truncate max-w-[140px]">{member.email}</span>
            </a>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <MotionButton
            type="button"
            onClick={() => setContactModalOpen(false)}
            className="rounded-lg border border-[#303030] bg-[#171717] px-4 py-1.5 font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
          >
            Close
          </MotionButton>
        </div>
      </MotionModalShell>

      {/* =======================================================================
          MODAL: PRE-REGISTERED PROFILE EDITOR
      ======================================================================== */}
      <PreRegisterMemberModal
        isOpen={preRegEditOpen}
        onClose={() => setPreRegEditOpen(false)}
        actorName={currentStaffName || staffRole}
        managedPlans={managedPlans}
        canInviteMembers={canInviteMembers}
        editingMember={physicalRecordForEdit}
        onSuccess={(updated, mode) => {
          void onPreRegisteredMemberSaved?.(updated, mode);
        }}
        onTriggerInvite={() => {
          void handleSendOrResendInvite();
        }}
      />

      {/* =======================================================================
          MODAL: ACTIVATION INVITE LINK
      ======================================================================== */}
      <MotionModalShell
        open={Boolean(inviteModal)}
        onClose={() => setInviteModal(null)}
        maxWidthClass="max-w-lg"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-5 sm:p-6 space-y-4 text-xs shadow-2xl"
      >
        {inviteModal && (
          <>
            <div className="flex items-center justify-between border-b border-[#303030] pb-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <Link2 className="h-4 w-4" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  {inviteModal.isResend ? 'New Activation Link Ready' : 'Activation Link Ready'}
                </h3>
              </div>
              <MotionButton
                type="button"
                onClick={() => setInviteModal(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#101010] p-3.5 space-y-1">
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Member</span>
                <span className="font-semibold text-white">{inviteModal.memberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Gym Member ID</span>
                <span className="font-mono font-bold text-amber-300">{inviteModal.memberId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Mobile</span>
                <span className="font-mono text-white">{inviteModal.phoneMasked}</span>
              </div>
            </div>
            <p className="text-[11px] text-[#A3A3A3]">
              Share this single-use link securely with the member. Mobile OTP verification is still required before linking their online account.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={inviteModal.activationUrl}
                className="flex-1 h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 font-mono text-[11px] text-white"
              />
              <MotionButton
                type="button"
                onClick={() => {
                  if (navigator?.clipboard) {
                    void navigator.clipboard.writeText(inviteModal.activationUrl);
                    setCopiedInvite(true);
                    window.setTimeout(() => setCopiedInvite(false), 2000);
                  }
                }}
                className="h-9 px-3.5 rounded-lg bg-[#DC2626] text-white font-bold uppercase inline-flex items-center gap-1.5 hover:bg-[#EF4444] cursor-pointer"
              >
                {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
              </MotionButton>
            </div>
            <div className="flex justify-end">
              <MotionButton
                type="button"
                onClick={() => setInviteModal(null)}
                className="rounded-lg border border-[#303030] bg-[#121212] px-4 py-2 font-semibold text-white hover:bg-white/5 cursor-pointer"
              >
                Done
              </MotionButton>
            </div>
          </>
        )}
      </MotionModalShell>
    </div>
  );
};
