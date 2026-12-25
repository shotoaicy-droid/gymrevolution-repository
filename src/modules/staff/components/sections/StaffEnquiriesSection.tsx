/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { CustomTimePicker } from '../../../../components/ui/CustomTimePicker';
import {
  computeEnquiryOverviewMetrics,
  ENQUIRY_INTERACTION_TYPES,
  ENQUIRY_SOURCES,
  ENQUIRY_STATUS_OPTIONS,
  findDuplicateMemberForEnquiry,
  getEnquiryStatusBadgeClass,
  getEnquiryStatusLabel,
  getScheduledTrialVisits,
  getTodayDateIso,
  getTrialVisitBadgeClass,
  isFollowUpDueOrOverdue,
  isFollowUpDueToday,
  isFollowUpOverdue,
  matchPlanIdFromEnquiry,
  normalizePhoneDigits,
  TRIAL_VISIT_STATUS_OPTIONS,
} from '../../../../lib/enquiriesUtils';
import {
  EnquiryInteractionRecord,
  EnquiryInteractionType,
  EnquiryRecord,
  EnquiryStatus,
  EnquiryTrialVisitRecord,
  TrialVisitStatus,
} from '../../../../types/platform';
import { MemberDirectoryRow, StaffPortalSharedProps } from '../../types/staffPortal';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { WhatsAppMessageModal } from '../../../../components/ui/WhatsAppMessageModal';
import {
  generateEnquiryWhatsAppMessage,
  generateTrialVisitWhatsAppMessage,
} from '../../../../lib/whatsappService';

interface StaffEnquiriesSectionProps extends StaffPortalSharedProps {
  onCreateEnquiry: (payload: {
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
  }) => Promise<void>;
  onUpdateEnquiry: (
    enquiryId: string,
    updates: Partial<Omit<EnquiryRecord, 'enquiryId' | 'createdAtIso'>>
  ) => Promise<void>;
  onStartConvertEnquiry: (enquiry: EnquiryRecord) => void;
  onLinkExistingMemberToEnquiry: (
    enquiry: EnquiryRecord,
    existingMember: MemberDirectoryRow
  ) => Promise<void>;
  onOpenMemberProfile: (memberUid: string) => void;
}

const DEFAULT_INTEREST_FALLBACKS = [
  { id: 'plan-annual', name: 'Annual Membership (₹5,999)' },
  { id: 'plan-female-annual', name: 'Female Annual Offer (₹4,999)' },
  { id: 'plan-monthly', name: 'Monthly Membership (₹2,500)' },
  { id: 'plan-quarterly', name: '3-Month Term Pass (₹4,500)' },
  { id: 'plan-couple-annual', name: 'Couple Membership (₹10,999)' },
  { id: 'plan-group4-annual', name: 'Group of 4 Membership (₹19,999)' },
];

function addDaysIso(baseDateIso: string, days: number): string {
  const dt = new Date(`${baseDateIso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return baseDateIso;
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatDateLabel(iso?: string): string {
  if (!iso) return 'Recent';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatTimestampLabel(iso?: string): string {
  if (!iso) return 'Just now';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const StaffEnquiriesSection: React.FC<StaffEnquiriesSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  members,
  enquiries,
  staffRoles,
  managedPlans,
  globalSearch,
  onCreateEnquiry,
  onUpdateEnquiry,
  onStartConvertEnquiry,
  onLinkExistingMemberToEnquiry,
  onOpenMemberProfile,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [search, setSearch] = useState(globalSearch);
  const [statusFilter, setStatusFilter] = useState<'all' | 'follow_ups_due' | EnquiryStatus>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<'all' | 'mine' | 'unassigned'>('all');
  const { businessProfile } = useGymPolicies();

  // WhatsApp click-to-chat modal state
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waRecipientName, setWaRecipientName] = useState('');
  const [waRecipientPhone, setWaRecipientPhone] = useState('');
  const [waDefaultMessage, setWaDefaultMessage] = useState('');
  const [waModalTitle, setWaModalTitle] = useState('Send WhatsApp Message');
  const [waCategoryBadge, setWaCategoryBadge] = useState<string | undefined>(undefined);

  const handleOpenEnquiryWhatsApp = (enquiry: EnquiryRecord) => {
    const defaultMsg = generateEnquiryWhatsAppMessage({
      enquiryName: enquiry.name,
      interest: enquiry.interest,
      gymName: businessProfile?.gymName || 'GYM REVOLUTION',
    });
    setWaRecipientName(enquiry.name);
    setWaRecipientPhone(enquiry.phone);
    setWaDefaultMessage(defaultMsg);
    setWaModalTitle(`WhatsApp Enquiry · ${enquiry.name}`);
    setWaCategoryBadge('Enquiry Lead');
    setWaModalOpen(true);
  };

  const handleOpenTrialVisitWhatsApp = (
    enquiry: EnquiryRecord,
    visit: EnquiryTrialVisitRecord
  ) => {
    const defaultMsg = generateTrialVisitWhatsAppMessage({
      visitorName: visit.visitorName || enquiry.name,
      visitDateIso: visit.visitDate,
      timeSlot: visit.visitTime,
      gymName: businessProfile?.gymName || 'GYM REVOLUTION',
      gymLocation: businessProfile?.address,
      contactNumber: businessProfile?.contactNumber,
    });
    setWaRecipientName(visit.visitorName || enquiry.name);
    setWaRecipientPhone(visit.visitorPhone || enquiry.phone);
    setWaDefaultMessage(defaultMsg);
    setWaModalTitle(`Confirm Trial Visit · ${visit.visitorName || enquiry.name}`);
    setWaCategoryBadge('Trial Visit');
    setWaModalOpen(true);
  };

  // Create Enquiry Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [source, setSource] = useState('Walk-In');
  const [interest, setInterest] = useState('Annual Membership (₹5,999)');
  const [createStatus, setCreateStatus] = useState<EnquiryStatus>('new');
  const [createFollowUp, setCreateFollowUp] = useState(() => getTodayDateIso());
  const [createAssigneeId, setCreateAssigneeId] = useState('');
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);

  // Selected Enquiry Details Drawer/Modal
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editInterest, setEditInterest] = useState('');
  const [editSource, setEditSource] = useState('Walk-In');
  const [editStatus, setEditStatus] = useState<EnquiryStatus>('contacted');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editAssigneeId, setEditAssigneeId] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Interaction Log composer
  const [interactionType, setInteractionType] = useState<EnquiryInteractionType>('call');
  const [interactionSummary, setInteractionSummary] = useState('');
  const [loggingInteraction, setLoggingInteraction] = useState(false);

  // Trial Visit composer
  const [trialFormOpen, setTrialFormOpen] = useState(false);
  const [trialVisitorName, setTrialVisitorName] = useState('');
  const [trialVisitorPhone, setTrialVisitorPhone] = useState('');
  const [trialVisitDate, setTrialVisitDate] = useState(() => getTodayDateIso());
  const [trialVisitTime, setTrialVisitTime] = useState('18:00');
  const [trialAssigneeId, setTrialAssigneeId] = useState('');
  const [trialNotes, setTrialNotes] = useState('');
  const [savingTrial, setSavingTrial] = useState(false);

  const [linkingDuplicate, setLinkingDuplicate] = useState(false);

  useEffect(() => {
    if (globalSearch) setSearch(globalSearch);
  }, [globalSearch]);

  const todayIso = getTodayDateIso();

  const planOptions = useMemo(() => {
    if (managedPlans && managedPlans.length > 0) {
      return managedPlans
        .filter((p) => p.active !== false)
        .map((p) => ({ id: p.planId, name: `${p.tierName} (${p.priceDisplay})` }));
    }
    return DEFAULT_INTEREST_FALLBACKS;
  }, [managedPlans]);

  const activeStaff = useMemo(() => staffRoles.filter((s) => s.active), [staffRoles]);

  const metrics = useMemo(() => computeEnquiryOverviewMetrics(enquiries), [enquiries]);

  const dueOrOverdueList = useMemo(
    () =>
      enquiries
        .filter((e) => isFollowUpDueOrOverdue(e))
        .sort((a, b) => (a.followUpDate || '').localeCompare(b.followUpDate || '')),
    [enquiries]
  );

  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => e.enquiryId === selectedEnquiryId) || null,
    [enquiries, selectedEnquiryId]
  );

  const openManage = (enq: EnquiryRecord) => {
    setSelectedEnquiryId(enq.enquiryId);
    setEditName(enq.name);
    setEditPhone(enq.phone);
    setEditEmail(enq.email || '');
    setEditInterest(enq.interest);
    setEditSource(enq.source || 'Walk-In');
    setEditStatus(enq.status);
    setEditFollowUp(enq.followUpDate || '');
    setEditAssigneeId(enq.assignedStaffId || '');
    setEditNotes(enq.notes || '');
    setInteractionType('call');
    setInteractionSummary('');
    setTrialFormOpen(false);
    setTrialVisitorName(enq.name);
    setTrialVisitorPhone(enq.phone);
    setTrialVisitDate(todayIso);
    setTrialVisitTime('18:00');
    setTrialAssigneeId(enq.assignedStaffId || '');
    setTrialNotes('');
  };

  const closeManage = () => {
    setSelectedEnquiryId(null);
    setTrialFormOpen(false);
  };

  // Duplicate check inside Create Lead modal
  const createExistingMemberMatch = useMemo(() => {
    const cleanPhone = normalizePhoneDigits(phone);
    const cleanEmail = email.trim().toLowerCase();
    if (cleanPhone.length < 7 && !cleanEmail) return null;
    return findDuplicateMemberForEnquiry(
      { phone: phone.trim(), email: email.trim() || undefined },
      members
    );
  }, [phone, email, members]);

  // Duplicate check inside Selected Enquiry details
  const selectedDuplicateMember = useMemo(() => {
    if (!selectedEnquiry) return null;
    return findDuplicateMemberForEnquiry(selectedEnquiry, members);
  }, [selectedEnquiry, members]);

  if (!staffPermissions.viewEnquiries) {
    return (
      <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#EF4444]" />
        <h2 className="font-display text-lg font-bold uppercase text-white">
          Enquiries Access Restricted
        </h2>
        <p className="text-xs text-[#FCA5A5]">
          Only authorized reception, manager, and owner roles can view or manage prospect enquiries.
        </p>
      </div>
    );
  }

  const canManage = staffPermissions.manageEnquiries || staffRole === 'owner';
  const canConvertToMember =
    canManage &&
    (staffPermissions.editMembers ||
      staffPermissions.manageMemberships ||
      staffRole === 'owner' ||
      staffRole === 'receptionist');

  const filtered = enquiries.filter((e) => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizePhoneDigits(q);
    const matchesQ =
      !q ||
      e.name.toLowerCase().includes(q) ||
      e.phone.toLowerCase().includes(q) ||
      (qDigits.length >= 4 && normalizePhoneDigits(e.phone).includes(qDigits)) ||
      (e.email || '').toLowerCase().includes(q) ||
      e.interest.toLowerCase().includes(q) ||
      (e.source || '').toLowerCase().includes(q);

    if (!matchesQ) return false;

    if (statusFilter === 'follow_ups_due') {
      if (!isFollowUpDueOrOverdue(e)) return false;
    } else if (statusFilter !== 'all' && e.status !== statusFilter) {
      return false;
    }

    if (assigneeFilter === 'mine' && e.assignedStaffId !== currentStaffUid) return false;
    if (assigneeFilter === 'unassigned' && e.assignedStaffId) return false;

    return true;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setCreating(true);
    try {
      const assignedStaff = activeStaff.find((s) => s.uid === createAssigneeId);
      const matchedPlanId = matchPlanIdFromEnquiry(
        { interest },
        planOptions
      );
      await onCreateEnquiry({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        interest: interest.trim() || 'Membership Enquiry',
        interestedPlanId: matchedPlanId,
        source: source || 'Walk-In',
        status: createStatus,
        followUpDate: createFollowUp.trim() || undefined,
        assignedStaffId: assignedStaff?.uid || undefined,
        assignedStaffName: assignedStaff?.displayName || undefined,
        message: message.trim() || undefined,
      });
      setName('');
      setPhone('');
      setEmail('');
      setSource('Walk-In');
      setCreateStatus('new');
      setCreateFollowUp(todayIso);
      setCreateAssigneeId('');
      setMessage('');
      setCreateOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const handleSaveManage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry || !canManage) return;
    setSaving(true);
    try {
      const staffMatch = activeStaff.find((s) => s.uid === editAssigneeId);
      const existingInteractions = selectedEnquiry.interactions || [];
      let nextInteractions = existingInteractions;

      if (editStatus !== selectedEnquiry.status) {
        const statusLog: EnquiryInteractionRecord = {
          interactionId: `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'status_change',
          summary: `Status updated from ${getEnquiryStatusLabel(selectedEnquiry.status)} to ${getEnquiryStatusLabel(editStatus)}`,
          staffUid: currentStaffUid,
          staffName: currentStaffName,
          staffRole,
          createdAtIso: new Date().toISOString(),
        };
        nextInteractions = [statusLog, ...existingInteractions].slice(0, 50);
      }

      await onUpdateEnquiry(selectedEnquiry.enquiryId, {
        name: editName.trim() || selectedEnquiry.name,
        phone: editPhone.trim() || selectedEnquiry.phone,
        email: editEmail.trim() || undefined,
        interest: editInterest.trim() || selectedEnquiry.interest,
        source: editSource || undefined,
        status: editStatus,
        followUpDate: editFollowUp.trim() || undefined,
        assignedStaffId: editAssigneeId || undefined,
        assignedStaffName: staffMatch?.displayName || undefined,
        notes: editNotes.trim() || undefined,
        interactions: nextInteractions,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (nextStatus: EnquiryStatus) => {
    if (!selectedEnquiry || !canManage) return;
    setSaving(true);
    try {
      const logEntry: EnquiryInteractionRecord = {
        interactionId: `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        type: 'status_change',
        summary: `Marked enquiry as ${getEnquiryStatusLabel(nextStatus)}`,
        staffUid: currentStaffUid,
        staffName: currentStaffName,
        staffRole,
        createdAtIso: new Date().toISOString(),
      };
      const nextInteractions = [logEntry, ...(selectedEnquiry.interactions || [])].slice(0, 50);
      setEditStatus(nextStatus);
      await onUpdateEnquiry(selectedEnquiry.enquiryId, {
        status: nextStatus,
        interactions: nextInteractions,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry || !canManage || !interactionSummary.trim()) return;
    setLoggingInteraction(true);
    try {
      const entry: EnquiryInteractionRecord = {
        interactionId: `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        type: interactionType,
        summary: interactionSummary.trim().slice(0, 400),
        staffUid: currentStaffUid,
        staffName: currentStaffName,
        staffRole,
        createdAtIso: new Date().toISOString(),
      };
      const nextInteractions = [entry, ...(selectedEnquiry.interactions || [])].slice(0, 50);
      const nextStatus: EnquiryStatus =
        selectedEnquiry.status === 'new' ? 'contacted' : selectedEnquiry.status;
      setEditStatus(nextStatus);

      await onUpdateEnquiry(selectedEnquiry.enquiryId, {
        status: nextStatus,
        interactions: nextInteractions,
      });
      setInteractionSummary('');
    } finally {
      setLoggingInteraction(false);
    }
  };

  const handleScheduleTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry || !canManage || !trialVisitDate) return;
    setSavingTrial(true);
    try {
      const assigned = activeStaff.find((s) => s.uid === trialAssigneeId);
      const newVisit: EnquiryTrialVisitRecord = {
        visitId: `trl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        visitorName: (trialVisitorName.trim() || selectedEnquiry.name).slice(0, 80),
        visitorPhone: (trialVisitorPhone.trim() || selectedEnquiry.phone).slice(0, 24),
        visitDate: trialVisitDate,
        visitTime: trialVisitTime.trim() || undefined,
        status: 'scheduled',
        assignedStaffId: assigned?.uid || undefined,
        assignedStaffName: assigned?.displayName || undefined,
        notes: trialNotes.trim().slice(0, 300) || undefined,
        updatedAtIso: new Date().toISOString(),
      };
      const nextTrials = [newVisit, ...(selectedEnquiry.trialVisits || [])].slice(0, 20);
      const logEntry: EnquiryInteractionRecord = {
        interactionId: `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        type: 'trial_update',
        summary: `Scheduled trial visit for ${newVisit.visitDate}${newVisit.visitTime ? ` at ${newVisit.visitTime}` : ''}${assigned ? ` with ${assigned.displayName}` : ''}`,
        staffUid: currentStaffUid,
        staffName: currentStaffName,
        staffRole,
        createdAtIso: new Date().toISOString(),
      };
      const nextInteractions = [logEntry, ...(selectedEnquiry.interactions || [])].slice(0, 50);
      const nextStatus: EnquiryStatus =
        selectedEnquiry.status === 'converted' ? 'converted' : 'trial_scheduled';
      setEditStatus(nextStatus);
      setEditFollowUp(trialVisitDate);

      await onUpdateEnquiry(selectedEnquiry.enquiryId, {
        status: nextStatus,
        followUpDate: trialVisitDate,
        trialVisits: nextTrials,
        interactions: nextInteractions,
      });
      setTrialNotes('');
      setTrialFormOpen(false);
    } finally {
      setSavingTrial(false);
    }
  };

  const handleUpdateTrialStatus = async (visitId: string, nextTrialStatus: TrialVisitStatus) => {
    if (!selectedEnquiry || !canManage) return;
    setSavingTrial(true);
    try {
      const updatedTrials = (selectedEnquiry.trialVisits || []).map((tv) =>
        tv.visitId === visitId
          ? { ...tv, status: nextTrialStatus, updatedAtIso: new Date().toISOString() }
          : tv
      );
      const targetVisit = (selectedEnquiry.trialVisits || []).find((tv) => tv.visitId === visitId);
      const logEntry: EnquiryInteractionRecord = {
        interactionId: `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        type: 'trial_update',
        summary: `Trial visit (${targetVisit?.visitDate || ''}) marked ${nextTrialStatus.replace('_', ' ')}`,
        staffUid: currentStaffUid,
        staffName: currentStaffName,
        staffRole,
        createdAtIso: new Date().toISOString(),
      };
      const nextInteractions = [logEntry, ...(selectedEnquiry.interactions || [])].slice(0, 50);
      const nextStatus: EnquiryStatus =
        nextTrialStatus === 'completed' && selectedEnquiry.status === 'trial_scheduled'
          ? 'interested'
          : selectedEnquiry.status;
      setEditStatus(nextStatus);

      await onUpdateEnquiry(selectedEnquiry.enquiryId, {
        status: nextStatus,
        trialVisits: updatedTrials,
        interactions: nextInteractions,
      });
    } finally {
      setSavingTrial(false);
    }
  };

  const handleLinkDuplicate = async (enq: EnquiryRecord, member: MemberDirectoryRow) => {
    setLinkingDuplicate(true);
    try {
      await onLinkExistingMemberToEnquiry(enq, member);
    } finally {
      setLinkingDuplicate(false);
    }
  };

  const conversionRate =
    metrics.total > 0 ? Math.round((metrics.converted / metrics.total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* 1. Enquiry Overview KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className="text-left rounded-xl border border-[#2A2A2A] bg-[#161616] px-4 py-3.5 space-y-1 hover:border-[#3A3A3A] hover:bg-[#1B1B1B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8A8A8A]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">Total</span>
            <MessageSquare className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">{metrics.total}</p>
          <p className="text-xs text-[#7A7A7A]">Website &amp; desk</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('new')}
          className="text-left rounded-xl border border-[#2A2A2A] bg-[#161616] px-4 py-3.5 space-y-1 hover:border-[#3A3A3A] hover:bg-[#1B1B1B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8A8A8A]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">New</span>
            <Plus className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className={`text-[20px] leading-tight font-semibold tabular-nums ${metrics.newCount > 0 ? 'text-[#FCA5A5]' : 'text-white'}`}>
            {metrics.newCount}
          </p>
          <p className="text-xs text-[#7A7A7A]">Awaiting contact</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('follow_ups_due')}
          className="text-left rounded-xl border border-[#2A2A2A] bg-[#161616] px-4 py-3.5 space-y-1 hover:border-[#3A3A3A] hover:bg-[#1B1B1B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8A8A8A]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">Follow-Ups</span>
            <Clock className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className={`text-[20px] leading-tight font-semibold tabular-nums ${metrics.followUpsDue > 0 ? 'text-[#FBBF24]' : 'text-white'}`}>
            {metrics.followUpsDue}
          </p>
          <p className="text-xs text-[#7A7A7A]">
            {metrics.followUpsOverdue} overdue &middot; {metrics.followUpsDueToday} today
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('trial_scheduled')}
          className="text-left rounded-xl border border-[#2A2A2A] bg-[#161616] px-4 py-3.5 space-y-1 hover:border-[#3A3A3A] hover:bg-[#1B1B1B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8A8A8A]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">Trials</span>
            <Calendar className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className={`text-[20px] leading-tight font-semibold tabular-nums ${metrics.trialVisitsScheduled > 0 ? 'text-[#D8B4FE]' : 'text-white'}`}>
            {metrics.trialVisitsScheduled}
          </p>
          <p className="text-xs text-[#7A7A7A]">Scheduled visits</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('converted')}
          className="text-left rounded-xl border border-[#2A2A2A] bg-[#161616] px-4 py-3.5 space-y-1 hover:border-[#3A3A3A] hover:bg-[#1B1B1B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8A8A8A]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">Converted</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className={`text-[20px] leading-tight font-semibold tabular-nums ${metrics.converted > 0 ? 'text-emerald-400' : 'text-white'}`}>
            {metrics.converted}
          </p>
          <p className="text-xs text-[#7A7A7A]">{conversionRate}% rate</p>
        </button>

        <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] px-4 py-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#8A8A8A]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em]">Unconverted</span>
            <Users className="h-3.5 w-3.5 text-[#525252]" strokeWidth={1.75} />
          </div>
          <p className="text-[20px] leading-tight font-semibold text-white tabular-nums">
            {metrics.unconverted}
          </p>
          <p className="text-xs text-[#7A7A7A]">Open &amp; closed</p>
        </div>
      </div>

      {/* 2. Due Today & Overdue Follow-Ups Highlight Strip */}
      {dueOrOverdueList.length > 0 && (
        <div className="rounded-xl border border-[#78350F] bg-[#1B1106] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#FBBF24]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider">
                Follow-Up Queue Attention ({dueOrOverdueList.length})
              </span>
              <span className="text-[11px] text-[#FDE68A]/80 font-normal normal-case">
                — {metrics.followUpsOverdue} overdue, {metrics.followUpsDueToday} due today
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStatusFilter('follow_ups_due')}
              className="text-[11px] font-bold uppercase text-[#FBBF24] hover:underline cursor-pointer"
            >
              Filter Due List
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {dueOrOverdueList.slice(0, 6).map((enq) => {
              const overdue = isFollowUpOverdue(enq.followUpDate, enq.status);
              return (
                <button
                  key={enq.enquiryId}
                  type="button"
                  onClick={() => openManage(enq)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                    overdue
                      ? 'border-[#7F1D1D] bg-[#2B0E11] text-[#FCA5A5] hover:border-[#EF4444]'
                      : 'border-[#78350F] bg-[#2D1A08] text-[#FDE68A] hover:border-[#F59E0B]'
                  }`}
                >
                  <span className="font-semibold text-white">{enq.name}</span>
                  <span className="text-[10px] uppercase font-bold">
                    {overdue ? `Overdue (${enq.followUpDate})` : 'Due Today'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Search, Filter Tabs & Action Bar */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
              <span>Enquiries &amp; Follow-Ups ({filtered.length})</span>
            </h2>
            <p className="text-xs text-[#8A8A8A] mt-0.5">
              Track website leads, walk-ins, trial visits, follow-up calls, and convert visitors into members.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or phone number..."
                className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] pl-9 pr-3 text-xs text-white placeholder:text-[#6E6E6E] focus:outline-none focus:border-[#DC2626]"
              />
            </div>

            <CustomSelect
              value={assigneeFilter}
              onChange={(val) => setAssigneeFilter(val as typeof assigneeFilter)}
              ariaLabel="Filter by assigned staff"
              align="right"
              className="min-w-[152px]"
              options={[
                { value: 'all', label: 'All Assignees' },
                { value: 'mine', label: 'Assigned to Me' },
                { value: 'unassigned', label: 'Unassigned Only' },
              ]}
            />

            {canManage && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>Add Enquiry</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Filter Bar */}
        <div className="flex flex-wrap gap-2 border-t border-[#1D1D1D] pt-3">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase cursor-pointer transition-colors ${
              statusFilter === 'all'
                ? 'bg-[#DC2626] text-white'
                : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white'
            }`}
          >
            All ({enquiries.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('follow_ups_due')}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] cursor-pointer transition-colors ${
              statusFilter === 'follow_ups_due'
                ? 'bg-[#DC2626] text-white'
                : metrics.followUpsDue > 0
                ? 'border border-[#78350F] bg-[#1F1407] text-[#FBBF24] hover:border-[#F59E0B]'
                : 'border border-[#2A2A2A] bg-[#121212] text-[#A3A3A3] hover:text-white hover:border-[#3A3A3A]'
            }`}
          >
            Follow-Ups Due ({metrics.followUpsDue})
          </button>
          {ENQUIRY_STATUS_OPTIONS.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase cursor-pointer transition-colors ${
                statusFilter === st.id
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-[#303030] bg-[#181818] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {st.label} ({enquiries.filter((e) => e.status === st.id).length})
            </button>
          ))}
        </div>
      </div>

      {/* 4. Enquiries Table */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] overflow-hidden shadow-lg">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <MessageSquare className="h-8 w-8 text-[#444444] mx-auto" />
            <p className="text-sm font-semibold text-white">No enquiries match these filters</p>
            <p className="text-xs text-[#A3A3A3]">
              Try clearing your search query or switching the status filter above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#303030] bg-[#101010] text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  <th className="py-3 px-4">Person &amp; Contact</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Date &amp; Source</th>
                  <th className="py-3 px-4">Interested Plan</th>
                  <th className="py-3 px-4 hidden lg:table-cell">Assigned Staff</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 hidden md:table-cell">Next Follow-Up</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D1D]">
                {filtered.map((enq) => {
                  const overdue = isFollowUpOverdue(enq.followUpDate, enq.status);
                  const dueToday = isFollowUpDueToday(enq.followUpDate, enq.status);
                  const scheduledTrials = getScheduledTrialVisits(enq);
                  const interactionCount = enq.interactions?.length || 0;

                  return (
                    <tr key={enq.enquiryId} className="hover:bg-[#181818] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openManage(enq)}
                            className="font-semibold text-white hover:text-[#EF4444] text-left cursor-pointer"
                          >
                            {enq.name}
                          </button>
                          {overdue && (
                            <span className="rounded bg-[#7F1D1D] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#FCA5A5]">
                              Overdue
                            </span>
                          )}
                          {dueToday && (
                            <span className="rounded bg-[#78350F] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#FDE68A]">
                              Due Today
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#A3A3A3] mt-0.5 font-mono">
                          {enq.phone}
                          {enq.email ? <span className="font-sans text-[#A3A3A3]"> · {enq.email}</span> : null}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 hidden sm:table-cell">
                        <p className="text-[#D4D4D4]">{formatDateLabel(enq.createdAtIso)}</p>
                        <p className="text-[10px] uppercase tracking-wider text-[#A3A3A3] mt-0.5">
                          {enq.source || 'Direct / Walk-In'}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 max-w-[220px]">
                        <p className="text-[#E5E5E5] font-medium truncate">{enq.interest}</p>
                        <p className="text-[11px] text-[#A3A3A3] truncate">
                          {enq.message
                            ? enq.message
                            : interactionCount > 0
                            ? `${interactionCount} interaction note(s)`
                            : 'No message notes'}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 hidden lg:table-cell text-[#A3A3A3]">
                        {enq.assignedStaffName ? (
                          <span className="text-white font-medium">{enq.assignedStaffName}</span>
                        ) : (
                          <span className="text-[#6E6E6E]">Unassigned</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${getEnquiryStatusBadgeClass(
                            enq.status
                          )}`}
                        >
                          {getEnquiryStatusLabel(enq.status)}
                        </span>
                        {scheduledTrials.length > 0 && enq.status !== 'converted' && (
                          <p className="text-[10px] text-[#D8B4FE] mt-1">
                            Trial: {scheduledTrials[0].visitDate}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 hidden md:table-cell text-[11px]">
                        {enq.status === 'converted' ? (
                          <span className="text-[#6EE7B7] font-medium">
                            {enq.convertedMemberName
                              ? `Member: ${enq.convertedMemberName}`
                              : 'Converted'}
                          </span>
                        ) : enq.followUpDate ? (
                          <span
                            className={`font-mono ${
                              overdue
                                ? 'text-[#FCA5A5] font-bold'
                                : dueToday
                                ? 'text-[#FCD34D] font-bold'
                                : 'text-[#D4D4D4]'
                            }`}
                          >
                            {enq.followUpDate}
                          </span>
                        ) : (
                          <span className="text-[#6E6E6E]">Not scheduled</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {enq.status === 'converted' && enq.convertedMemberUid ? (
                            <button
                              type="button"
                              onClick={() => onOpenMemberProfile(enq.convertedMemberUid!)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#164E35] bg-[#0B2218] px-2.5 py-1.5 text-[11px] font-semibold uppercase text-[#6EE7B7] hover:bg-[#113825] cursor-pointer whitespace-nowrap"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>Member</span>
                            </button>
                          ) : (
                            canConvertToMember &&
                            enq.status !== 'converted' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const dup = findDuplicateMemberForEnquiry(enq, members);
                                  if (dup) {
                                    openManage(enq);
                                  } else {
                                    onStartConvertEnquiry(enq);
                                  }
                                }}
                                className="rounded-md bg-[#DC2626] px-2.5 py-1.5 text-[11px] font-semibold uppercase text-white hover:bg-[#EF4444] cursor-pointer whitespace-nowrap"
                              >
                                Convert
                              </button>
                            )
                          )}
                          {enq.phone && (
                            <button
                              type="button"
                              onClick={() => handleOpenEnquiryWhatsApp(enq)}
                              className="rounded-md border border-[#164E35] bg-[#0B2218] px-2 py-1.5 text-[11px] font-semibold text-[#6EE7B7] hover:bg-[#113825] cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                              title={`Chat with ${enq.name} on WhatsApp`}
                            >
                              <MessageSquare className="h-3 w-3" />
                              <span className="hidden xl:inline">WhatsApp</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openManage(enq)}
                            className="rounded-md border border-[#303030] bg-[#181818] px-2.5 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer whitespace-nowrap"
                          >
                            {canManage ? 'Details' : 'View'}
                          </button>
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

      {/* 5. Add Walk-In / Phone Enquiry Modal */}
      <AnimatePresence>
      {createOpen && (
        <motion.div
          key="create-enquiry-backdrop"
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            key="create-enquiry-dialog"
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
            className="w-full max-w-lg rounded-2xl border border-[#2A2A2A] bg-[#161616] p-5 space-y-4 my-auto shadow-2xl shadow-black/75 font-sans"
          >
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#EF4444]">
                  Front Desk Enquiry
                </p>
                <h3 className="text-[15px] font-semibold tracking-tight text-white mt-0.5">
                  Record New Enquiry
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {createExistingMemberMatch && (
              <div className="rounded-lg border border-[#854D0E] bg-[#2E1805] p-3 text-xs space-y-1">
                <p className="font-bold text-[#FBBF24] uppercase text-[11px] flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Matching Member Found in Directory</span>
                </p>
                <p className="text-[#FDE68A]">
                  <span className="font-semibold text-white">{createExistingMemberMatch.displayName}</span>{' '}
                  already exists ({createExistingMemberMatch.phone} · {createExistingMemberMatch.planName}).
                </p>
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Visitor Name <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rohan Mehta"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Phone Number <span className="text-[#EF4444]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98250 00000"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="visitor@example.com"
                    className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Enquiry Source
                  </label>
                  <CustomSelect
                    value={source}
                    onChange={setSource}
                    ariaLabel="Select enquiry source"
                    className="w-full"
                    options={ENQUIRY_SOURCES.map((src) => ({ value: src, label: src }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Interested Plan
                  </label>
                  <CustomSelect
                    value={interest}
                    onChange={setInterest}
                    ariaLabel="Select interested plan"
                    className="w-full"
                    options={[
                      ...planOptions.map((pl) => ({ value: pl.name, label: pl.name })),
                      { value: 'Trial Visit & Facility Tour', label: 'Trial Visit & Facility Tour' },
                      { value: 'Personal Training Coaching', label: 'Personal Training Coaching' },
                      { value: 'General Gym Inquiry', label: 'General Gym Inquiry' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Initial Status
                  </label>
                  <CustomSelect
                    value={createStatus}
                    onChange={(val) => setCreateStatus(val as EnquiryStatus)}
                    ariaLabel="Select initial status"
                    align="right"
                    className="w-full"
                    options={ENQUIRY_STATUS_OPTIONS.filter((s) => s.id !== 'converted').map((st) => ({
                      value: st.id,
                      label: st.label,
                    }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Next Follow-Up Date
                  </label>
                  <CustomDatePicker
                    value={createFollowUp}
                    onChange={setCreateFollowUp}
                    ariaLabel="Select next follow-up date"
                    allowClear
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                    Assign Staff Member
                  </label>
                  <CustomSelect
                    value={createAssigneeId}
                    onChange={setCreateAssigneeId}
                    ariaLabel="Assign staff member"
                    align="right"
                    className="w-full"
                    options={[
                      { value: '', label: 'Unassigned' },
                      ...activeStaff.map((s) => ({
                        value: s.uid,
                        label: `${s.displayName} (${s.role})`,
                      })),
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Questions or Message
                </label>
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Preferred batch timing, fitness goal, or questions asked..."
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-lg border border-[#303030] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="h-9 rounded-lg bg-[#DC2626] px-5 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                >
                  {creating ? 'Saving...' : 'Save Enquiry'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* 6. Enquiry Details, Follow-Up Log, Trial Visits & Member Conversion Modal */}
      <AnimatePresence>
      {selectedEnquiry && (
        <motion.div
          key="enquiry-detail-backdrop"
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedEnquiryId(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            key="enquiry-detail-dialog"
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
            className="w-full max-w-5xl rounded-2xl border border-[#2A2A2A] bg-[#161616] shadow-2xl my-auto font-sans"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#303030] bg-[#101010] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444]">
                    ENQUIRY DETAILS
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getEnquiryStatusBadgeClass(
                      selectedEnquiry.status
                    )}`}
                  >
                    {getEnquiryStatusLabel(selectedEnquiry.status)}
                  </span>
                  {selectedEnquiry.source && (
                    <span className="rounded border border-[#303030] bg-[#181818] px-2 py-0.5 text-[10px] text-[#B8B8B8]">
                      Source: {selectedEnquiry.source}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-xl font-bold uppercase text-white mt-1">
                  {selectedEnquiry.name}
                </h3>
                <p className="text-[11px] text-[#A3A3A3]">
                  Enquired {formatDateLabel(selectedEnquiry.createdAtIso)} &middot; {selectedEnquiry.phone}
                  {selectedEnquiry.email ? ` · ${selectedEnquiry.email}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedEnquiry.phone && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleOpenEnquiryWhatsApp(selectedEnquiry)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#164E35] bg-[#0B2218] px-3.5 text-xs font-semibold uppercase text-[#6EE7B7] hover:bg-[#113825] cursor-pointer"
                      title="Open WhatsApp Click-to-Chat with prefilled introductory message"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </button>
                    <a
                      href={`tel:${selectedEnquiry.phone}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs font-semibold text-white hover:border-[#DC2626]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#EF4444]" />
                      <span>Call</span>
                    </a>
                  </>
                )}
                {selectedEnquiry.email && (
                  <a
                    href={`mailto:${selectedEnquiry.email}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 text-xs font-semibold text-white hover:border-[#DC2626]"
                  >
                    <Mail className="h-3.5 w-3.5 text-[#EF4444]" />
                    <span>Email</span>
                  </a>
                )}

                {selectedEnquiry.status === 'converted' && selectedEnquiry.convertedMemberUid ? (
                  <button
                    type="button"
                    onClick={() => {
                      const uid = selectedEnquiry.convertedMemberUid!;
                      closeManage();
                      onOpenMemberProfile(uid);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#164E35] bg-[#0B2218] px-3.5 text-xs font-semibold uppercase text-[#6EE7B7] hover:bg-[#113825] cursor-pointer"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Open Member Profile</span>
                  </button>
                ) : (
                  canConvertToMember &&
                  !selectedDuplicateMember && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedEnquiry;
                        closeManage();
                        onStartConvertEnquiry(target);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Convert to Member</span>
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={closeManage}
                  className="p-2 text-[#A3A3A3] hover:text-white cursor-pointer"
                  aria-label="Close details"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Body — 2 Columns */}
            <div className="p-6 max-h-[82vh] overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
              {/* Left Column: Prospect Summary, Duplicate Guard, Lead Status & Follow-Up Controls */}
              <div className="lg:col-span-6 space-y-5">
                {/* Converted Banner */}
                {selectedEnquiry.status === 'converted' && (
                  <div className="rounded-xl border border-[#164E35] bg-[#0B2218] p-3.5 space-y-1">
                    <p className="text-[11px] font-bold uppercase text-[#6EE7B7] flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Converted to Gym Member</span>
                    </p>
                    <p className="text-white">
                      Linked Member:{' '}
                      <span className="font-semibold">
                        {selectedEnquiry.convertedMemberName || selectedEnquiry.name}
                      </span>
                      {selectedEnquiry.convertedAtIso && (
                        <span className="text-[#A7F3D0]">
                          {' '}
                          on {formatDateLabel(selectedEnquiry.convertedAtIso)}
                        </span>
                      )}
                    </p>
                  </div>
                )}

                {/* Duplicate Member Prevention Notice */}
                {selectedEnquiry.status !== 'converted' && selectedDuplicateMember && (
                  <div className="rounded-xl border border-[#854D0E] bg-[#2E1805] p-4 space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#FBBF24] flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4" />
                      <span>Existing Member Account Detected</span>
                    </p>
                    <p className="text-[#FDE68A]">
                      <span className="font-semibold text-white">
                        {selectedDuplicateMember.displayName}
                      </span>{' '}
                      already exists with matching phone or email ({selectedDuplicateMember.phone} ·{' '}
                      {selectedDuplicateMember.planName}). Link this member instead of creating a duplicate.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {canManage && (
                        <button
                          type="button"
                          disabled={linkingDuplicate}
                          onClick={() => handleLinkDuplicate(selectedEnquiry, selectedDuplicateMember)}
                          className="rounded-lg bg-[#FBBF24] px-3 py-1.5 text-[11px] font-bold uppercase text-black hover:bg-[#F59E0B] cursor-pointer disabled:opacity-50"
                        >
                          {linkingDuplicate ? 'Linking...' : 'Link Existing Member & Mark Converted'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          closeManage();
                          onOpenMemberProfile(selectedDuplicateMember.uid);
                        }}
                        className="rounded-lg border border-[#A16207] px-3 py-1.5 text-[11px] font-semibold uppercase text-[#FDE68A] hover:bg-[#A16207]/20 cursor-pointer"
                      >
                        Inspect Member Profile
                      </button>
                    </div>
                  </div>
                )}

                {/* Questions / Original Visitor Message */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Prospect Questions &amp; Initial Interest
                  </p>
                  <p className="text-white font-semibold">{selectedEnquiry.interest}</p>
                  <p className="text-[#B8B8B8] leading-relaxed">
                    {selectedEnquiry.message || 'No specific questions or initial message recorded.'}
                  </p>
                </div>

                {/* Follow-Up, Status & Assignment Form */}
                <form
                  onSubmit={handleSaveManage}
                  className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between border-b border-[#1D1D1D] pb-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                      Follow-Up Schedule &amp; Assignment
                    </p>
                    {!canManage && (
                      <span className="text-[10px] text-[#FBBF24]">View-Only Access</span>
                    )}
                  </div>

                  {/* Quick Status Actions */}
                  {canManage && selectedEnquiry.status !== 'converted' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleQuickStatus('interested')}
                        className="rounded border border-[#78350F] bg-[#311705] px-2.5 py-1 text-[10px] font-bold uppercase text-[#FCD34D] hover:bg-[#451F07] cursor-pointer"
                      >
                        Mark Interested
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleQuickStatus('not_interested')}
                        className="rounded border border-[#3F3F46] bg-[#18181B] px-2.5 py-1 text-[10px] font-bold uppercase text-[#A1A1AA] hover:text-white cursor-pointer"
                      >
                        Mark Not Interested
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleQuickStatus('closed')}
                        className="rounded border border-[#303030] bg-[#181818] px-2.5 py-1 text-[10px] font-bold uppercase text-[#A3A3A3] hover:text-white cursor-pointer"
                      >
                        Close Lead
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                        Current Status
                      </label>
                      <CustomSelect
                        disabled={!canManage}
                        value={editStatus}
                        onChange={(val) => setEditStatus(val as EnquiryStatus)}
                        ariaLabel="Current status"
                        className="w-full"
                        options={ENQUIRY_STATUS_OPTIONS.map((st) => ({
                          value: st.id,
                          label: st.label,
                        }))}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                        Assigned Staff Member
                      </label>
                      <CustomSelect
                        disabled={!canManage}
                        value={editAssigneeId}
                        onChange={setEditAssigneeId}
                        ariaLabel="Assigned staff member"
                        align="right"
                        className="w-full"
                        options={[
                          { value: '', label: 'Unassigned' },
                          ...activeStaff.map((s) => ({
                            value: s.uid,
                            label: `${s.displayName} (${s.role})`,
                          })),
                        ]}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold uppercase text-[#B8B8B8]">
                        Next Follow-Up Date
                      </label>
                      {canManage && (
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <button
                            type="button"
                            onClick={() => setEditFollowUp(todayIso)}
                            className="text-[#EF4444] hover:underline cursor-pointer"
                          >
                            Today
                          </button>
                          <span className="text-[#444]">·</span>
                          <button
                            type="button"
                            onClick={() => setEditFollowUp(addDaysIso(todayIso, 1))}
                            className="text-[#D4D4D4] hover:underline cursor-pointer"
                          >
                            Tomorrow
                          </button>
                          <span className="text-[#444]">·</span>
                          <button
                            type="button"
                            onClick={() => setEditFollowUp(addDaysIso(todayIso, 3))}
                            className="text-[#D4D4D4] hover:underline cursor-pointer"
                          >
                            +3 Days
                          </button>
                          {editFollowUp && (
                            <>
                              <span className="text-[#444]">·</span>
                              <button
                                type="button"
                                onClick={() => setEditFollowUp('')}
                                className="text-[#A3A3A3] hover:underline cursor-pointer"
                              >
                                Clear
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    <CustomDatePicker
                      disabled={!canManage}
                      value={editFollowUp}
                      onChange={setEditFollowUp}
                      ariaLabel="Select next follow-up date"
                      allowClear
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Name
                      </label>
                      <input
                        type="text"
                        disabled={!canManage}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-white disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        disabled={!canManage}
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-white disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        disabled={!canManage}
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-white disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                        Source
                      </label>
                      <CustomSelect
                        disabled={!canManage}
                        value={editSource}
                        onChange={setEditSource}
                        ariaLabel="Select source"
                        align="right"
                        className="w-full"
                        options={[
                          ...ENQUIRY_SOURCES.map((src) => ({ value: src, label: src })),
                          ...(!ENQUIRY_SOURCES.includes(editSource)
                            ? [{ value: editSource, label: editSource }]
                            : []),
                        ]}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                      Interested Membership Plan
                    </label>
                    <input
                      type="text"
                      disabled={!canManage}
                      value={editInterest}
                      onChange={(e) => setEditInterest(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#303030] bg-[#181818] px-2.5 text-white disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                      Summary Notes
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canManage}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Preferred batch timing, fee discussion, special requests..."
                      className="w-full rounded-lg border border-[#303030] bg-[#181818] p-2.5 text-white disabled:opacity-60"
                    />
                  </div>

                  {canManage && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={saving}
                        className="h-9 rounded-lg bg-[#DC2626] px-4 font-semibold uppercase text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                      >
                        {saving ? 'Saving...' : 'Save Lead Changes'}
                      </button>
                    </div>
                  )}
                </form>
              </div>

              {/* Right Column: Trial Visits & Previous Interactions Timeline */}
              <div className="lg:col-span-6 space-y-5">
                {/* Trial Visits Section (inside Enquiry workflow) */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-[#1D1D1D] pb-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#D8B4FE] flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>Trial Visits ({selectedEnquiry.trialVisits?.length || 0})</span>
                      </p>
                      <p className="text-[11px] text-[#A3A3A3]">
                        Schedule and track gym floor trials directly on this enquiry.
                      </p>
                    </div>
                    {canManage && selectedEnquiry.status !== 'converted' && (
                      <button
                        type="button"
                        onClick={() => setTrialFormOpen((prev) => !prev)}
                        className="rounded-lg border border-[#581C87] bg-[#240B3B] px-3 py-1.5 text-[10px] font-bold uppercase text-[#D8B4FE] hover:bg-[#331054] cursor-pointer"
                      >
                        {trialFormOpen ? 'Close Form' : '+ Schedule Trial'}
                      </button>
                    )}
                  </div>

                  {trialFormOpen && canManage && (
                    <form
                      onSubmit={handleScheduleTrial}
                      className="rounded-lg border border-[#2E2040] bg-[#130D1B] p-3.5 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#C4B5FD] mb-1">
                            Visitor Name
                          </label>
                          <input
                            type="text"
                            required
                            value={trialVisitorName}
                            onChange={(e) => setTrialVisitorName(e.target.value)}
                            className="w-full h-8 rounded border border-[#3B2654] bg-[#101010] px-2.5 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#C4B5FD] mb-1">
                            Phone Number
                          </label>
                          <input
                            type="tel"
                            required
                            value={trialVisitorPhone}
                            onChange={(e) => setTrialVisitorPhone(e.target.value)}
                            className="w-full h-8 rounded border border-[#3B2654] bg-[#101010] px-2.5 text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#C4B5FD] mb-1">
                            Visit Date <span className="text-[#EF4444]">*</span>
                          </label>
                          <CustomDatePicker
                            value={trialVisitDate}
                            onChange={setTrialVisitDate}
                            ariaLabel="Select trial visit date"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#C4B5FD] mb-1">
                            Time Slot
                          </label>
                          <CustomTimePicker
                            value={trialVisitTime}
                            onChange={setTrialVisitTime}
                            ariaLabel="Select trial visit time slot"
                            allowClear
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#C4B5FD] mb-1">
                            Host Staff
                          </label>
                          <CustomSelect
                            value={trialAssigneeId}
                            onChange={setTrialAssigneeId}
                            ariaLabel="Select host staff"
                            align="right"
                            className="w-full"
                            options={[
                              { value: '', label: 'Unassigned' },
                              ...activeStaff.map((s) => ({
                                value: s.uid,
                                label: s.displayName,
                              })),
                            ]}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-[#C4B5FD] mb-1">
                          Trial Notes
                        </label>
                        <input
                          type="text"
                          value={trialNotes}
                          onChange={(e) => setTrialNotes(e.target.value)}
                          placeholder="e.g. Wants facility tour + strength assessment"
                          className="w-full h-8 rounded border border-[#3B2654] bg-[#101010] px-2.5 text-white"
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="submit"
                          disabled={savingTrial}
                          className="h-8 rounded-lg bg-[#7E22CE] hover:bg-[#9333EA] px-3.5 text-[11px] font-bold uppercase text-white cursor-pointer disabled:opacity-50"
                        >
                          {savingTrial ? 'Scheduling...' : 'Confirm Trial Visit'}
                        </button>
                      </div>
                    </form>
                  )}

                  {(selectedEnquiry.trialVisits || []).length === 0 ? (
                    <p className="text-[11px] text-[#A3A3A3]">
                      No trial visits recorded yet for this prospect.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(selectedEnquiry.trialVisits || []).map((tv) => (
                        <div
                          key={tv.visitId}
                          className="rounded-lg border border-[#303030] bg-[#181818] p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold text-white">
                                {tv.visitDate}
                                {tv.visitTime ? ` · ${tv.visitTime}` : ''} — {tv.visitorName}
                              </p>
                              <p className="text-[11px] text-[#A3A3A3]">
                                {tv.visitorPhone}
                                {tv.assignedStaffName ? ` · Host: ${tv.assignedStaffName}` : ''}
                              </p>
                            </div>
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getTrialVisitBadgeClass(
                                tv.status
                              )}`}
                            >
                              {TRIAL_VISIT_STATUS_OPTIONS.find((o) => o.id === tv.status)?.label ||
                                tv.status}
                            </span>
                          </div>
                          {tv.notes && <p className="text-[11px] text-[#B8B8B8]">{tv.notes}</p>}
                          {canManage && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => handleOpenTrialVisitWhatsApp(selectedEnquiry, tv)}
                                className="rounded border border-[#164E35] bg-[#0B2218] px-2.5 py-1 text-[10px] font-bold uppercase text-[#6EE7B7] hover:bg-[#113825] cursor-pointer inline-flex items-center gap-1"
                                title="Send trial session confirmation on WhatsApp"
                              >
                                <MessageSquare className="h-3 w-3" />
                                <span>WhatsApp Confirmation</span>
                              </button>
                              {tv.status === 'scheduled' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={savingTrial}
                                    onClick={() => handleUpdateTrialStatus(tv.visitId, 'completed')}
                                    className="rounded border border-[#164E35] bg-[#0B2218] px-2.5 py-1 text-[10px] font-bold uppercase text-[#6EE7B7] cursor-pointer"
                                  >
                                    Mark Completed
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingTrial}
                                    onClick={() => handleUpdateTrialStatus(tv.visitId, 'no_show')}
                                    className="rounded border border-[#78350F] bg-[#311705] px-2.5 py-1 text-[10px] font-bold uppercase text-[#FCD34D] cursor-pointer"
                                  >
                                    No Show
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingTrial}
                                    onClick={() => handleUpdateTrialStatus(tv.visitId, 'cancelled')}
                                    className="rounded border border-[#3F3F46] bg-[#18181B] px-2.5 py-1 text-[10px] font-bold uppercase text-[#A1A1AA] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Record Call / Conversation / Note */}
                {canManage && (
                  <form
                    onSubmit={handleLogInteraction}
                    className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#1D1D1D] pb-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444] flex items-center gap-1.5">
                        <PhoneCall className="h-3.5 w-3.5" />
                        <span>Record Call / Conversation / Follow-Up Note</span>
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-[#A3A3A3] mb-1">
                          Interaction Type
                        </label>
                        <CustomSelect
                          value={interactionType}
                          onChange={(val) =>
                            setInteractionType(val as EnquiryInteractionType)
                          }
                          ariaLabel="Select interaction type"
                          className="w-full"
                          options={ENQUIRY_INTERACTION_TYPES.map((opt) => ({
                            value: opt.id,
                            label: opt.label,
                          }))}
                        />
                      </div>
                      <div className="flex items-end">
                        <p className="text-[10px] text-[#A3A3A3] pb-1">
                          Logs manual staff communication for front-desk continuity.
                        </p>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      required
                      value={interactionSummary}
                      onChange={(e) => setInteractionSummary(e.target.value)}
                      placeholder="What was discussed? e.g. Called prospect, asked for 7 PM visit tomorrow..."
                      className="w-full rounded-lg border border-[#303030] bg-[#181818] p-2.5 text-white"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={loggingInteraction || !interactionSummary.trim()}
                        className="h-8 rounded-lg bg-[#1F1F1F] border border-[#303030] hover:border-[#DC2626] px-3.5 text-[11px] font-semibold uppercase text-white cursor-pointer disabled:opacity-50"
                      >
                        {loggingInteraction ? 'Logging...' : 'Log Interaction'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Previous Interactions History */}
                <div className="rounded-xl border border-[#303030] bg-[#101010] p-4 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] border-b border-[#1D1D1D] pb-2">
                    Previous Interactions ({selectedEnquiry.interactions?.length || 0})
                  </p>
                  {(selectedEnquiry.interactions || []).length === 0 ? (
                    <p className="text-[11px] text-[#A3A3A3]">
                      No interactions logged yet. Record a phone call or conversation above.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                      {(selectedEnquiry.interactions || []).map((item) => (
                        <div
                          key={item.interactionId}
                          className="rounded-lg border border-[#303030] bg-[#131313] p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-bold uppercase tracking-wider text-[#EF4444]">
                              {item.type.replace('_', ' ')}
                            </span>
                            <span className="text-[#A3A3A3] font-mono">
                              {formatTimestampLabel(item.createdAtIso)}
                            </span>
                          </div>
                          <p className="text-white text-xs">{item.summary}</p>
                          <p className="text-[10px] text-[#A3A3A3]">
                            Logged by {item.staffName} ({item.staffRole})
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* WhatsApp Click-to-Chat Message Review Modal */}
      <WhatsAppMessageModal
        isOpen={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        recipientName={waRecipientName}
        recipientPhone={waRecipientPhone}
        defaultMessage={waDefaultMessage}
        title={waModalTitle}
        categoryBadge={waCategoryBadge}
      />
    </div>
  );
};
