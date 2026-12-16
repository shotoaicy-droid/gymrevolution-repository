/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../../../../lib/firebase';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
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
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { buildWhatsAppChatUrl } from '../../../../lib/whatsappService';
import { MembershipHistoryRecord, MembershipOrder } from '../../../../types/platform';
import {
  formatInr,
  MemberDirectoryRow,
  MemberFormData,
  MemberInternalNote,
  StaffPortalSharedProps,
} from '../../types/staffPortal';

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
    paymentMethod: 'upi' | 'card_gateway' | 'front_desk';
    status: 'verified' | 'pending_verification';
    renewMembership?: boolean;
    startDateIso?: string;
    expiryDateIso?: string;
  }) => Promise<{ success: boolean; orderId?: string; error?: string }>;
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
  onNavigateSection,
}) => {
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
  const [renewalModalOpen, setRenewalModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<MembershipOrder | null>(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);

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
  const [editPhoto, setEditPhoto] = useState(member.photoURL || '');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  // Renewal form state
  const [renewalPlanId, setRenewalPlanId] = useState('plan-annual');
  const [renewalStartDate, setRenewalStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [renewalPaymentMethod, setRenewalPaymentMethod] = useState<'upi' | 'front_desk' | 'card_gateway'>('upi');
  const [renewalBusy, setRenewalBusy] = useState(false);

  // Payment form state
  const [payAmount, setPayAmount] = useState('5999');
  const [payPlanName, setPayPlanName] = useState('Annual Membership');
  const [payMethod, setPayMethod] = useState<'upi' | 'front_desk' | 'card_gateway'>('front_desk');
  const [payBusy, setPayBusy] = useState(false);

  // Lifecycle override fields
  const [overrideStartDate, setOverrideStartDate] = useState(member.startDateIso || '');
  const [overrideExpiryDate, setOverrideExpiryDate] = useState(member.expiryDateIso || '');
  const [overrideReason, setOverrideReason] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);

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
      photoURL: editPhoto.trim(),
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

  const shortId = member.uid.startsWith('demo_')
    ? member.uid.toUpperCase()
    : `MEM-${member.uid.slice(0, 8).toUpperCase()}`;

  const whatsappUrl = member.phone
    ? buildWhatsAppChatUrl(
        member.phone,
        `Hello ${member.displayName}, greetings from GYM REVOLUTION! Regarding your membership (${member.planName || 'Gym Membership'}): `
      ).url
    : null;

  const canEdit = staffPermissions.editMembers || staffRole === 'owner';
  const canManageMemberships = staffPermissions.manageMemberships || staffRole === 'owner';

  return (
    <div className="space-y-6 animate-in fade-in-50">
      {/* Top Navigation & Member Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#202020] pb-4">
        <button
          type="button"
          onClick={onBackToDirectory}
          className="inline-flex items-center gap-2 rounded-lg border border-[#2E2E2E] bg-[#141414] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#EF3340] hover:text-[#EF3340] cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Members Directory</span>
        </button>

        {/* Quick Switcher dropdown for Receptionist/Manager */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-[#8E8E8E] hidden sm:inline">
            Quick Switch Member:
          </span>
          <div className="relative w-64">
            <select
              value={member.uid}
              onChange={(e) => {
                const target = members.find((m) => m.uid === e.target.value);
                if (target) onSelectMember(target);
              }}
              className="w-full h-9 rounded-lg border border-[#2C2C2C] bg-[#0E0E0E] px-3 text-xs text-white cursor-pointer focus:border-[#E11D2E]"
            >
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName} ({formatMembershipStatusLabel(m.membershipStatus)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Central Profile Header Card */}
      <div className="rounded-2xl border border-[#262626] bg-[#111111] p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 h-40 w-40 bg-[#EF3340]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
          {/* Avatar & Core Identity */}
          <div className="flex items-start sm:items-center gap-4">
            <div className="h-20 w-20 rounded-2xl bg-[#1C1C1C] border-2 border-[#2E2E2E] flex items-center justify-center overflow-hidden shrink-0 font-bold text-white text-2xl shadow-lg">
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

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white tracking-wide">
                  {member.displayName}
                </h1>
                <span
                  className={`inline-block rounded-md border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${getMembershipStatusBadgeClass(
                    member.membershipStatus
                  )}`}
                >
                  {formatMembershipStatusLabel(member.membershipStatus)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-[#A3A3A3]">
                {/* Monospace Member ID with Copy */}
                <div className="flex items-center gap-1.5 bg-[#181818] border border-[#2A2A2A] px-2 py-0.5 rounded-md">
                  <span className="font-mono text-[#D4D4D4]">{shortId}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(member.uid)}
                    title="Copy full UID"
                    className="text-[#737373] hover:text-white transition-colors"
                  >
                    {copiedId ? (
                      <Check className="h-3 w-3 text-[#10B981]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>

                {/* Phone */}
                <div className="flex items-center gap-1 text-[#E5E5E5]">
                  <Phone className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>{member.phone || 'No phone registered'}</span>
                </div>

                {/* Joined Date */}
                <div className="flex items-center gap-1 text-[#8E8E8E]">
                  <Calendar className="h-3.5 w-3.5 text-[#EF3340]" />
                  <span>
                    Joined {member.joinedAtIso ? member.joinedAtIso.slice(0, 10) : 'Recent'}
                  </span>
                </div>
              </div>

              {/* Goal subtitle */}
              <p className="text-xs text-[#8E8E8E]">
                Goal: <span className="text-[#D4D4D4] font-medium">{member.preferredGoal || 'General Fitness'}</span>
                {member.address ? ` · ${member.address}` : ''}
              </p>
            </div>
          </div>

          {/* Quick Actions Cluster */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditName(member.displayName);
                  setEditPhone(member.phone);
                  setEditEmail(member.email);
                  setEditGender(member.gender || 'male');
                  setEditDob(member.dateOfBirth || '');
                  setEditAddress(member.address || '');
                  setEditEmergName(member.emergencyContactName || '');
                  setEditEmergPhone(member.emergencyContactPhone || '');
                  setEditGoal(member.preferredGoal || 'General Fitness');
                  setEditPhoto(member.photoURL || '');
                  setEditError('');
                  setEditModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#EF3340] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5 text-[#EF3340]" />
                <span>Edit Profile</span>
              </button>
            )}

            {canManageMemberships && (
              <button
                type="button"
                onClick={() => setRenewalModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#10B981] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#10B981]" />
                <span>Renew Plan</span>
              </button>
            )}

            {staffPermissions.viewPayments && (
              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#FBBF24] cursor-pointer"
              >
                <CreditCard className="h-3.5 w-3.5 text-[#FBBF24]" />
                <span>Record Payment</span>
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#34D399] cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
              >
                <BadgeCheck className="h-4 w-4" />
                <span>Check In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setContactModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Contact</span>
            </button>
          </div>
        </div>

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
                <span className="text-[#EF3340]">Expired ({member.expiryDateIso})</span>
              ) : expiryInfo.daysLeft !== null ? (
                <span className={expiryInfo.isUrgent ? 'text-[#FBBF24]' : 'text-[#10B981]'}>
                  {expiryInfo.daysLeft} days left ({member.expiryDateIso})
                </span>
              ) : (
                <span className="text-[#8E8E8E]">No Expiry Set</span>
              )}
            </p>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-[#737373]">Total Visits</span>
            <p className="font-semibold text-white mt-0.5">
              {memberAttendance.length} check-ins
            </p>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-[#737373]">Assigned Coach</span>
            <p className="font-semibold text-white mt-0.5 truncate">
              {coaches.find((c) => c.uid === member.assignedTrainerId)?.displayName || 'Unassigned'}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#202020] pb-3">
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
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-[#E11D2E] text-white shadow-md shadow-[#E11D2E]/20'
                : 'border border-[#262626] bg-[#141414] text-[#A3A3A3] hover:text-white hover:border-[#383838]'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== null && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                  activeTab === tab.id ? 'bg-black/30 text-white' : 'bg-[#222222] text-[#8E8E8E]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* =======================================================================
          TAB 1: PERSONAL INFORMATION
      ======================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Identity & Contact Card */}
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E1E1E] pb-3">
                <h3 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                  <UserCheck className="h-4 w-4 text-[#EF3340]" />
                  <span>Personal Identity &amp; Contact</span>
                </h3>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(true)}
                    className="text-[11px] font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
                  >
                    Edit Info
                  </button>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Full Legal Name</span>
                  <span className="font-semibold text-white">{member.displayName}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Primary Phone</span>
                  <span className="font-mono text-white">{member.phone || '—'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Email Address</span>
                  <span className="text-white">{member.email || '—'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Date of Birth</span>
                  <span className="text-white">
                    {member.dateOfBirth ? member.dateOfBirth : 'Not recorded'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Gender</span>
                  <span className="capitalize text-white">{member.gender || 'Not specified'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#8E8E8E]">Residential Address</span>
                  <span className="text-white text-right max-w-xs">{member.address || '—'}</span>
                </div>
              </div>
            </div>

            {/* Emergency & Health Card */}
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E1E1E] pb-3">
                <h3 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                  <ShieldAlert className="h-4 w-4 text-[#EF3340]" />
                  <span>Emergency Contact &amp; Waivers</span>
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Emergency Contact Person</span>
                  <span className="font-semibold text-white">
                    {member.emergencyContactName || 'Not specified'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Emergency Contact Phone</span>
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
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Digital Liability Waiver</span>
                  <span
                    className={`font-semibold ${
                      member.waiverAccepted ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {member.waiverAccepted ? 'Signed & Verified' : 'Pending Signature'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1A1A1A]">
                  <span className="text-[#8E8E8E]">Profile Completion</span>
                  <span
                    className={`font-semibold ${
                      member.profileCompleted ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {member.profileCompleted ? 'Complete' : 'Incomplete'}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#8E8E8E]">Target Fitness Objective</span>
                  <span className="font-semibold text-white">{member.preferredGoal || 'General Fitness'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Assigned Trainer & Coaching Panel */}
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E1E1E] pb-3">
              <h3 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                <Dumbbell className="h-4 w-4 text-[#EF3340]" />
                <span>Assigned Personal Trainer / Fitness Coach</span>
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#8E8E8E]">Designated Coach:</p>
                <p className="text-base font-semibold text-white mt-0.5">
                  {coaches.find((c) => c.uid === member.assignedTrainerId)?.displayName || 'No trainer assigned'}
                </p>
                <p className="text-xs text-[#737373]">
                  {coaches.find((c) => c.uid === member.assignedTrainerId)?.specialty || 'General Floor Support'}
                </p>
              </div>

              {canEdit ? (
                <div className="w-full sm:w-64">
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Reassign Coach:
                  </label>
                  <select
                    disabled={assignBusy}
                    value={member.assignedTrainerId || ''}
                    onChange={(e) => void handleAssignChange(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#2C2C2C] bg-[#161616] px-2 text-xs text-white"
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
        </div>
      )}

      {/* =======================================================================
          TAB 2: MEMBERSHIP & LIFECYCLE
      ======================================================================== */}
      {activeTab === 'membership' && (
        <div className="space-y-5">
          {/* Membership Plan Banner */}
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E1E1E] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">
                  ACTIVE MEMBERSHIP PLAN
                </span>
                <h3 className="font-display text-2xl font-bold uppercase text-white mt-1">
                  {member.planName}
                </h3>
                <p className="text-xs text-[#8E8E8E] mt-0.5">
                  {member.durationLabel || 'Standard Access'} · {member.priceDisplay || '—'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {canManageMemberships && (
                  <button
                    type="button"
                    onClick={() => setRenewalModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 py-2 text-xs font-semibold uppercase text-white hover:bg-[#DC2626] cursor-pointer shadow-md shadow-[#E11D2E]/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Renew Membership</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateSection('memberships')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#161616] px-3.5 py-2 text-xs font-semibold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  <span>Open Memberships Manager</span>
                </button>
              </div>
            </div>

            {/* Dates & Status Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-[#202020] bg-[#0B0B0B] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                  Start Date
                </span>
                <p className="font-mono text-sm font-semibold text-white">
                  {member.startDateIso || 'Not recorded'}
                </p>
              </div>

              <div className="rounded-lg border border-[#202020] bg-[#0B0B0B] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                  Expiry Date
                </span>
                <p className="font-mono text-sm font-semibold text-white">
                  {member.expiryDateIso || 'No expiry date'}
                </p>
                {expiryInfo.daysLeft !== null && (
                  <p className={`text-[11px] font-medium ${expiryInfo.isExpired ? 'text-[#EF3340]' : 'text-[#10B981]'}`}>
                    {expiryInfo.isExpired ? 'Expired' : `${expiryInfo.daysLeft} days remaining`}
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-[#202020] bg-[#0B0B0B] p-4 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                  Turnstile Access
                </span>
                <p className="font-semibold text-sm">
                  {isMembershipAccessAllowed({
                    status: member.membershipStatus,
                    expiryDateIso: member.expiryDateIso,
                    expiryAtMs: member.expiryAtMs,
                    timezone: member.timezone,
                  }) ? (
                    <span className="text-[#10B981] flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4" /> Granted (Active)
                    </span>
                  ) : (
                    <span className="text-[#EF3340] flex items-center gap-1">
                      <ShieldAlert className="h-4 w-4" /> Restricted / Locked
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Authorized Lifecycle Overrides */}
          {canManageMemberships && onAdjustMembership && (
            <div className="rounded-xl border border-[#3B171B] bg-[#140A0B] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C1316] pb-3">
                <h4 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
                  <ShieldAlert className="h-4 w-4 text-[#EF3340]" />
                  <span>Membership Lifecycle Overrides &amp; Date Adjustments</span>
                </h4>
                <span className="text-[10px] uppercase font-semibold text-[#FCA5A5] bg-[#3B171B] px-2 py-0.5 rounded border border-[#5C1A20]">
                  Owner / Manager Audit Trail
                </span>
              </div>

              {member.suspensionReason && (
                <p className="rounded border border-[#5C1A20] bg-[#1C0A0C] px-3.5 py-2 text-xs text-[#FCA5A5]">
                  Active Restriction Reason: {member.suspensionReason}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                    Correct Start Date
                  </label>
                  <input
                    type="date"
                    value={overrideStartDate}
                    onChange={(e) => setOverrideStartDate(e.target.value)}
                    className="w-full h-8 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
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
                    className="w-full h-8 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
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
                    className="w-full h-8 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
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
                  className="rounded-md border border-[#2C2C2C] bg-[#171717] px-3 py-1.5 text-xs font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer disabled:opacity-50"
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
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-3">
            <h4 className="font-bold uppercase tracking-wider text-white flex items-center gap-2 text-xs">
              <History className="h-4 w-4 text-[#EF3340]" />
              <span>Membership Lifecycle History ({lifecycleHistory.filter((h) => h.uid === member.uid).length})</span>
            </h4>

            {lifecycleHistory.filter((h) => h.uid === member.uid).length === 0 ? (
              <p className="text-xs text-[#8E8E8E] py-3">No previous status modifications recorded.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {lifecycleHistory
                  .filter((h) => h.uid === member.uid)
                  .map((h) => (
                    <div
                      key={h.historyId}
                      className="flex items-center justify-between border-b border-[#1A1A1A] pb-2 text-[11px]"
                    >
                      <div>
                        <span className="font-semibold text-white uppercase">
                          {h.event.replace('_', ' ')}
                        </span>
                        <span className="text-[#8E8E8E] ml-2">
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
        </div>
      )}

      {/* =======================================================================
          TAB 3: PAYMENTS & FINANCIALS
      ======================================================================== */}
      {activeTab === 'payments' && (
        <div className="space-y-5">
          {!staffPermissions.viewPayments ? (
            <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
              <ShieldAlert className="mx-auto h-8 w-8 text-[#EF3340]" />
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
                <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                    Total Payments Verified
                  </span>
                  <p className="font-display text-2xl font-bold text-[#10B981] tabular-nums">
                    {formatInr(totalPaymentsRecorded)}
                  </p>
                  <p className="text-[11px] text-[#737373]">
                    {memberOrders.filter((o) => o.status === 'verified').length} verified transactions
                  </p>
                </div>

                <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                    Pending Dues
                  </span>
                  <p className="font-display text-2xl font-bold text-[#FBBF24] tabular-nums">
                    {formatInr(pendingDuesTotal)}
                  </p>
                  <p className="text-[11px] text-[#737373]">
                    {pendingDuesOrders.length} orders awaiting desk settlement
                  </p>
                </div>

                <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                      Financial Management
                    </span>
                    <p className="text-xs text-[#A3A3A3] mt-0.5">Record offline payment or print official receipts.</p>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setPaymentModalOpen(true)}
                      className="rounded bg-[#E11D2E] px-3 py-1.5 text-xs font-semibold uppercase text-white hover:bg-[#DC2626] cursor-pointer"
                    >
                      Record Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateSection('payments')}
                      className="rounded border border-[#2E2E2E] bg-[#171717] px-3 py-1.5 text-xs font-semibold uppercase text-[#A3A3A3] hover:text-white"
                    >
                      Payments Ledger
                    </button>
                  </div>
                </div>
              </div>

              {/* Transactions Table */}
              <div className="rounded-xl border border-[#242424] bg-[#111111] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#202020] flex items-center justify-between">
                  <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-[#10B981]" />
                    <span>Payment History &amp; Orders ({memberOrders.length})</span>
                  </h3>
                </div>

                {memberOrders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#8E8E8E]">
                    No payment transactions recorded for this member.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#202020] bg-[#0B0B0B] text-[10px] uppercase font-bold text-[#8E8E8E]">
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
                          <tr key={o.orderId} className="hover:bg-[#151515]">
                            <td className="py-3 px-4 font-mono text-[11px] text-[#A3A3A3]">{o.orderId}</td>
                            <td className="py-3 px-4 font-semibold text-white">{o.planName}</td>
                            <td className="py-3 px-4 uppercase text-[11px] text-[#D4D4D4]">
                              {o.paymentMethod.replace('_', ' ')}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-white">
                              {formatInr(o.amountInr)}
                            </td>
                            <td className="py-3 px-4 text-[#8E8E8E]">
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
                                className="inline-flex items-center gap-1 rounded border border-[#2E2E2E] bg-[#161616] px-2.5 py-1 text-[11px] font-semibold uppercase text-white hover:border-[#EF3340] cursor-pointer"
                              >
                                <Printer className="h-3 w-3 text-[#EF3340]" />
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
        </div>
      )}

      {/* =======================================================================
          TAB 4: ATTENDANCE & VISITS
      ======================================================================== */}
      {activeTab === 'attendance' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                Total Visits
              </span>
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                {memberAttendance.length}
              </p>
              <p className="text-[11px] text-[#737373]">Logged turnstile &amp; desk punches</p>
            </div>

            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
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

            <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                  Attendance Actions
                </span>
                <p className="text-xs text-[#A3A3A3] mt-0.5">Punch in or view full terminal logs.</p>
              </div>
              {staffPermissions.viewAttendance && (
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => void onDeskCheckIn(member)}
                    className="rounded bg-[#10B981] px-3 py-1.5 text-xs font-bold uppercase text-black hover:bg-[#34D399] cursor-pointer"
                  >
                    Punch Check-In Now
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('attendance')}
                    className="rounded border border-[#2E2E2E] bg-[#171717] px-3 py-1.5 text-xs font-semibold uppercase text-[#A3A3A3] hover:text-white"
                  >
                    Full Attendance Desk
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#242424] bg-[#111111] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#202020] flex items-center justify-between">
              <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#EF3340]" />
                <span>Attendance History Log ({memberAttendance.length})</span>
              </h3>
            </div>

            {memberAttendance.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8E8E8E]">
                No check-in sessions recorded for this member.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#202020] bg-[#0B0B0B] text-[10px] uppercase font-bold text-[#8E8E8E]">
                      <th className="py-3 px-4">Date &amp; Time</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Recorded By</th>
                      <th className="py-3 px-4">Session Notes</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D1D1D]">
                    {memberAttendance.map((a) => (
                      <tr key={a.recordId} className="hover:bg-[#151515]">
                        <td className="py-3 px-4 font-mono text-[#E5E5E5]">
                          {a.createdAtIso ? new Date(a.createdAtIso).toLocaleString() : 'Logged'}
                        </td>
                        <td className="py-3 px-4 font-medium text-white capitalize">
                          {a.checkInMethod.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 text-[#8E8E8E]">{a.recordedBy}</td>
                        <td className="py-3 px-4 text-[#8E8E8E]">{a.notes || '—'}</td>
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
        </div>
      )}

      {/* =======================================================================
          TAB 5: WORKOUTS & COACHING
      ======================================================================== */}
      {activeTab === 'workouts' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E1E1E] pb-3">
              <div>
                <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                  <Dumbbell className="h-4 w-4 text-[#EF3340]" />
                  <span>Assigned Workout Programs ({memberWorkouts.length})</span>
                </h3>
                <p className="text-xs text-[#8E8E8E] mt-0.5">
                  Synchronized with the GYM REVOLUTION Workout Plan Builder and Trainer Portal.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigateSection('trainers')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#161616] px-3.5 py-2 text-xs font-semibold uppercase text-white hover:border-[#EF3340]"
              >
                <span>Open Trainer Hub</span>
              </button>
            </div>

            {memberWorkouts.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8E8E8E]">
                No structured workout plan is currently assigned to this member.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {memberWorkouts.map((w) => (
                  <div
                    key={w.planId}
                    className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-white text-sm">{w.title}</h4>
                        <p className="text-xs text-[#8E8E8E] mt-0.5">
                          Coach: <span className="text-[#D4D4D4]">{w.trainerName}</span> · Level:{' '}
                          <span className="text-[#EF3340]">{w.trainingLevel || 'All Levels'}</span>
                        </p>
                      </div>
                      <span className="rounded bg-[#EF3340]/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#EF3340] border border-[#EF3340]/20">
                        {w.status.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-xs text-[#A3A3A3] line-clamp-2">
                      {w.description || 'Custom structured routine'}
                    </p>

                    {w.exercises && w.exercises.length > 0 && (
                      <div className="border-t border-[#1C1C1C] pt-2 space-y-1 text-[11px]">
                        <span className="text-[10px] font-bold uppercase text-[#737373]">
                          Exercise Breakdown ({w.exercises.length}):
                        </span>
                        <div className="space-y-1">
                          {w.exercises.slice(0, 4).map((ex, i) => (
                            <div key={ex.exerciseId || i} className="flex justify-between text-[#D4D4D4]">
                              <span>{ex.name}</span>
                              <span className="font-mono text-[#8E8E8E]">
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
        </div>
      )}

      {/* =======================================================================
          TAB 6: NOTES & SUPPORT
      ======================================================================== */}
      {activeTab === 'notes' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Internal Staff Notes */}
            <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E1E1E] pb-3">
                <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#EF3340]" />
                  <span>Internal Member-Service Notes</span>
                </h3>
                <span className="text-[10px] uppercase font-bold text-[#8E8E8E]">Staff Only</span>
              </div>

              {/* Add Note Form */}
              <form onSubmit={handleSaveNote} className="space-y-3">
                <div className="flex gap-2">
                  <select
                    value={newNoteCategory}
                    onChange={(e) =>
                      setNewNoteCategory(e.target.value as typeof newNoteCategory)
                    }
                    className="h-8 rounded border border-[#2C2C2C] bg-[#0E0E0E] px-2 text-xs text-white"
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
                  className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-2.5 text-xs text-white placeholder:text-[#555555] focus:border-[#EF3340]"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E11D2E] px-3.5 py-1.5 text-xs font-semibold uppercase text-white hover:bg-[#DC2626] cursor-pointer"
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
                    className="rounded-lg border border-[#1E1E1E] bg-[#0B0B0B] p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{note.authorStaffName}</span>
                        <span className="text-[10px] uppercase font-mono text-[#8E8E8E] bg-[#171717] px-1.5 py-0.2 rounded border border-[#262626]">
                          {note.authorStaffRole}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-[#EF3340]">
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
                            className="text-[#666666] hover:text-[#EF3340] cursor-pointer"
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
              <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E1E1E] pb-3">
                  <h3 className="font-bold uppercase tracking-wider text-white text-xs flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#EF3340]" />
                    <span>Member Support Requests ({memberSupportTickets.length})</span>
                  </h3>
                </div>

                {memberSupportTickets.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#8E8E8E]">
                    No support inquiries submitted by this member.
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    {memberSupportTickets.map((t) => (
                      <div
                        key={t.ticketId}
                        className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-3.5 space-y-2"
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
        </div>
      )}

      {/* =======================================================================
          MODAL: EDIT PROFILE
      ======================================================================== */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 text-xs animate-in fade-in-50">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Edit Member Details
              </h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="text-[#8E8E8E] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <p className="rounded border border-[#7F1D1D] bg-[#2B0E11] p-2 text-[#FCA5A5]">
                {editError}
              </p>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Gender
                  </label>
                  <select
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={editDob}
                    onChange={(e) => setEditDob(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Emergency Contact Name
                  </label>
                  <input
                    type="text"
                    value={editEmergName}
                    onChange={(e) => setEditEmergName(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Emergency Contact Phone
                  </label>
                  <input
                    type="tel"
                    value={editEmergPhone}
                    onChange={(e) => setEditEmergPhone(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Fitness Goal
                  </label>
                  <input
                    type="text"
                    value={editGoal}
                    onChange={(e) => setEditGoal(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                    Photo URL
                  </label>
                  <input
                    type="url"
                    value={editPhoto}
                    onChange={(e) => setEditPhoto(e.target.value)}
                    className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#202020]">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="rounded-lg border border-[#2C2C2C] bg-[#161616] px-4 py-2 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="rounded-lg bg-[#E11D2E] px-5 py-2 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {editBusy ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =======================================================================
          MODAL: RENEW MEMBERSHIP
      ======================================================================== */}
      {renewalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 text-xs animate-in fade-in-50">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Renew Membership
              </h3>
              <button
                type="button"
                onClick={() => setRenewalModalOpen(false)}
                className="text-[#8E8E8E] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRenewalSubmit} className="space-y-3">
              <div>
                <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                  Select Plan
                </label>
                <select
                  value={renewalPlanId}
                  onChange={(e) => setRenewalPlanId(e.target.value)}
                  className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
                >
                  {availablePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.duration} · {p.priceDisplay})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={renewalStartDate}
                  onChange={(e) => setRenewalStartDate(e.target.value)}
                  className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                  Payment Method
                </label>
                <select
                  value={renewalPaymentMethod}
                  onChange={(e) =>
                    setRenewalPaymentMethod(e.target.value as typeof renewalPaymentMethod)
                  }
                  className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
                >
                  <option value="upi">UPI / QR Code</option>
                  <option value="front_desk">Cash at Front Desk</option>
                  <option value="card_gateway">POS Card Machine</option>
                </select>
              </div>

              <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-3 flex justify-between items-center">
                <span className="font-bold uppercase text-white">Total to Collect:</span>
                <span className="font-mono text-base font-bold text-[#10B981]">
                  {availablePlans.find((p) => p.id === renewalPlanId)?.priceDisplay || '₹5,999'}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#202020]">
                <button
                  type="button"
                  onClick={() => setRenewalModalOpen(false)}
                  className="rounded-lg border border-[#2C2C2C] bg-[#161616] px-4 py-2 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={renewalBusy}
                  className="rounded-lg bg-[#E11D2E] px-5 py-2 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {renewalBusy ? 'Processing...' : 'Confirm Renewal & Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =======================================================================
          MODAL: RECORD PAYMENT
      ======================================================================== */}
      {paymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 text-xs animate-in fade-in-50">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Record Front-Desk Payment
              </h3>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="text-[#8E8E8E] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePaymentSubmit} className="space-y-3">
              <div>
                <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                  Payment For Plan / Service
                </label>
                <input
                  type="text"
                  required
                  value={payPlanName}
                  onChange={(e) => setPayPlanName(e.target.value)}
                  className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                  Amount in INR (₹)
                </label>
                <input
                  type="number"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-3 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#8E8E8E] mb-1">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                  className="w-full h-9 rounded border border-[#2C2C2C] bg-[#0B0B0B] px-2 text-white"
                >
                  <option value="front_desk">Cash (Front Desk)</option>
                  <option value="upi">UPI / QR Code</option>
                  <option value="card_gateway">Card POS Terminal</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#202020]">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="rounded-lg border border-[#2C2C2C] bg-[#161616] px-4 py-2 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={payBusy}
                  className="rounded-lg bg-[#10B981] px-5 py-2 font-semibold uppercase text-black hover:bg-[#34D399] disabled:opacity-50"
                >
                  {payBusy ? 'Recording...' : 'Record Payment Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =======================================================================
          MODAL: OFFICIAL PRINTABLE RECEIPT
      ======================================================================== */}
      {receiptOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 text-xs animate-in fade-in-50">
            <div className="flex items-start justify-between border-b border-[#202020] pb-4">
              <div>
                <p className="font-display text-xl font-bold uppercase text-white tracking-wider">
                  {businessProfile.gymName}
                </p>
                <p className="text-[11px] text-[#8E8E8E]">
                  {businessProfile.address} &middot; Official Payment Receipt
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="text-[#8E8E8E] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-[#222222] bg-[#0B0B0B] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#8E8E8E]">Receipt / Order ID</span>
                <span className="font-mono text-white">{receiptOrder.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E8E]">Member Name</span>
                <span className="font-semibold text-white">{receiptOrder.memberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E8E]">Membership Plan</span>
                <span className="text-white">{receiptOrder.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E8E]">Payment Method</span>
                <span className="uppercase text-white">{receiptOrder.paymentMethod.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E8E]">Status</span>
                <span className="uppercase font-bold text-[#10B981]">
                  {receiptOrder.status.replace('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#222222] pt-2 mt-2">
                <span className="font-bold uppercase text-white">Amount Paid</span>
                <span className="font-display text-lg font-bold text-white tabular-nums">
                  {formatInr(receiptOrder.amountInr)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 font-semibold uppercase text-white hover:bg-[#DC2626]"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =======================================================================
          MODAL: CONTACT MEMBER
      ======================================================================== */}
      {contactModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4 text-xs animate-in fade-in-50">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-base font-bold uppercase text-white">
                Contact {member.displayName}
              </h3>
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="text-[#8E8E8E] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-[#8E8E8E]">
              Initiate communication regarding membership renewal, workout schedule, or front desk inquiry:
            </p>

            <div className="space-y-2">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-lg border border-[#164E35] bg-[#0A261A] p-3 text-xs font-semibold text-[#34D399] hover:bg-[#0D3323]"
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
                  className="flex items-center justify-between rounded-lg border border-[#2C2C2C] bg-[#161616] p-3 text-xs font-semibold text-white hover:border-[#444444]"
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
                  className="flex items-center justify-between rounded-lg border border-[#2C2C2C] bg-[#161616] p-3 text-xs font-semibold text-white hover:border-[#444444]"
                >
                  <span className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-[#EF3340]" /> Send Email
                  </span>
                  <span className="truncate max-w-[140px]">{member.email}</span>
                </a>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="rounded-lg border border-[#2C2C2C] bg-[#171717] px-4 py-1.5 font-semibold uppercase text-[#A3A3A3]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
