/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Loader2,
  Send,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import {
  GR_EASE,
  GR_TIMING,
  MotionAlertBanner,
  MotionButton,
  MotionModalShell,
} from '../../../../components/ui/MotionPrimitives';
import type {
  ManagedMembershipPlan,
  PhysicalMemberPaymentStatus,
  PhysicalMemberRecord,
  PhysicalMemberStatus,
} from '../../../../types/platform';
import {
  DuplicateMemberMatch,
  checkPreRegisteredDuplicate,
  createPhysicalMemberServer,
  formatMemberAccountStatus,
  normalizePhoneE164Client,
  updatePhysicalMemberServer,
} from '../../../../lib/memberActivationService';

interface PreRegisterMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  actorName: string;
  managedPlans: ManagedMembershipPlan[];
  canInviteMembers?: boolean;
  editingMember?: PhysicalMemberRecord | null;
  onSuccess: (member: PhysicalMemberRecord, mode: 'create' | 'edit') => void;
  onViewExisting?: (memberId: string) => void;
  onTriggerInvite?: (member: PhysicalMemberRecord) => void;
}

const DEFAULT_START_DATE = () => new Date().toISOString().slice(0, 10);

function addMonthsToDateIso(dateIso: string, durationLabel: string): string {
  const base = new Date(`${dateIso || DEFAULT_START_DATE()}T00:00:00`);
  if (Number.isNaN(base.getTime())) return DEFAULT_START_DATE();
  const lower = durationLabel.toLowerCase();
  const numMatch = lower.match(/(\d+)/);
  const amount = numMatch ? Math.max(1, Number(numMatch[1])) : 1;
  if (lower.includes('year')) {
    base.setFullYear(base.getFullYear() + amount);
  } else if (lower.includes('week')) {
    base.setDate(base.getDate() + amount * 7);
  } else if (lower.includes('day')) {
    base.setDate(base.getDate() + amount);
  } else if (lower.includes('quarter')) {
    base.setMonth(base.getMonth() + 3);
  } else {
    base.setMonth(base.getMonth() + amount);
  }
  return base.toISOString().slice(0, 10);
}

async function compressImageToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image compression is not supported in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 105000 && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 118000) {
          reject(new Error('Compressed image is still too large. Please pick a smaller image.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const MEMBERSHIP_STATUS_OPTIONS: Array<{ value: PhysicalMemberStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'expiring_soon', label: 'Expiring Soon' },
  { value: 'expired', label: 'Expired' },
  { value: 'frozen', label: 'Frozen' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'cancelled', label: 'Cancelled' },
];

const PAYMENT_STATUS_OPTIONS: Array<{ value: PhysicalMemberPaymentStatus; label: string }> = [
  { value: 'not_recorded', label: 'Not Recorded' },
  { value: 'unpaid', label: 'Unpaid / Due' },
  { value: 'pending_verification', label: 'Pending Verification' },
  { value: 'partial', label: 'Partial Payment' },
  { value: 'verified', label: 'Verified Externally' },
];

export const PreRegisterMemberModal: React.FC<PreRegisterMemberModalProps> = ({
  isOpen,
  onClose,
  actorName,
  managedPlans,
  canInviteMembers = false,
  editingMember = null,
  onSuccess,
  onViewExisting,
  onTriggerInvite,
}) => {
  const prefersReduced = useReducedMotion();
  const isEditMode = Boolean(editingMember);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activePlans = useMemo(
    () => managedPlans.filter((p) => p.active !== false),
    [managedPlans]
  );

  // Form state — A. Basic Info
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [photoURL, setPhotoURL] = useState('');

  // Form state — B. Membership Info
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planName, setPlanName] = useState('');
  const [membershipType, setMembershipType] = useState('');
  const [durationLabel, setDurationLabel] = useState('1 Month');
  const [startDateIso, setStartDateIso] = useState(DEFAULT_START_DATE());
  const [expiryDateIso, setExpiryDateIso] = useState(addMonthsToDateIso(DEFAULT_START_DATE(), '1 Month'));
  const [status, setStatus] = useState<PhysicalMemberStatus>('active');
  const [paymentStatus, setPaymentStatus] = useState<PhysicalMemberPaymentStatus>('not_recorded');
  const [paymentReference, setPaymentReference] = useState('');

  // Form state — C. Additional Info
  const [address, setAddress] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [preferredGoal, setPreferredGoal] = useState('');
  const [notes, setNotes] = useState('');

  const [duplicateMatch, setDuplicateMatch] = useState<DuplicateMemberMatch | null>(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdMember, setCreatedMember] = useState<PhysicalMemberRecord | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const resetFormForCreate = () => {
    const start = DEFAULT_START_DATE();
    const defaultPlan = activePlans[0];
    const defaultPlanName = defaultPlan ? defaultPlan.tierName : 'Standard Membership';
    const defaultDuration = defaultPlan ? defaultPlan.durationLabel : '1 Month';

    setFullName('');
    setPhone('');
    setEmail('');
    setDateOfBirth('');
    setGender('');
    setPhotoURL('');
    setSelectedPlanId(defaultPlan?.planId || 'custom');
    setPlanName(defaultPlanName);
    setMembershipType(defaultPlan?.category || '');
    setDurationLabel(defaultDuration);
    setStartDateIso(start);
    setExpiryDateIso(addMonthsToDateIso(start, defaultDuration));
    setStatus('active');
    setPaymentStatus('not_recorded');
    setPaymentReference('');
    setAddress('');
    setEmergencyContactName('');
    setEmergencyContactPhone('');
    setPreferredGoal('');
    setNotes('');
    setDuplicateMatch(null);
    setFormError('');
    setCreatedMember(null);
    setCopiedId(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    if (editingMember) {
      setFullName(editingMember.fullName || '');
      setPhone(editingMember.phone || '');
      setEmail(editingMember.email || '');
      setDateOfBirth(editingMember.dateOfBirth || '');
      setGender(editingMember.gender || '');
      setPhotoURL(editingMember.photoURL || '');
      setSelectedPlanId(editingMember.planId || 'custom');
      setPlanName(editingMember.planName || '');
      setMembershipType(editingMember.membershipType || '');
      setDurationLabel(editingMember.durationLabel || '1 Month');
      setStartDateIso(editingMember.startDateIso || DEFAULT_START_DATE());
      setExpiryDateIso(editingMember.expiryDateIso || DEFAULT_START_DATE());
      setStatus(editingMember.status || 'active');
      setPaymentStatus(editingMember.paymentStatus || 'not_recorded');
      setPaymentReference(editingMember.paymentReference || '');
      setAddress(editingMember.address || '');
      setEmergencyContactName(editingMember.emergencyContactName || '');
      setEmergencyContactPhone(editingMember.emergencyContactPhone || '');
      setPreferredGoal(editingMember.preferredGoal || '');
      setNotes(editingMember.notes || '');
      setDuplicateMatch(null);
      setFormError('');
      setCreatedMember(null);
      setCopiedId(false);
    } else {
      resetFormForCreate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingMember?.memberId]);

  // Debounced duplicate check on phone/email
  useEffect(() => {
    if (!isOpen || createdMember) return;
    const normalizedPhone = normalizePhoneE164Client(phone);
    const trimmedEmail = email.trim().toLowerCase();
    const shouldCheckPhone = Boolean(normalizedPhone);
    const shouldCheckEmail = trimmedEmail.length >= 5 && trimmedEmail.includes('@');
    if (!shouldCheckPhone && !shouldCheckEmail) {
      setDuplicateMatch(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setCheckingDuplicate(true);
      const res = await checkPreRegisteredDuplicate({
        phone: shouldCheckPhone ? normalizedPhone : undefined,
        email: shouldCheckEmail ? trimmedEmail : undefined,
        excludeMemberId: editingMember?.memberId,
      });
      setCheckingDuplicate(false);
      if (res.success) {
        setDuplicateMatch(res.duplicate || null);
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [phone, email, isOpen, createdMember, editingMember?.memberId]);

  const handlePlanChange = (planIdValue: string) => {
    setSelectedPlanId(planIdValue);
    if (planIdValue === 'custom') return;
    const match = activePlans.find((p) => p.planId === planIdValue);
    if (match) {
      setPlanName(match.tierName);
      setDurationLabel(match.durationLabel);
      setMembershipType(match.category || '');
      setExpiryDateIso(addMonthsToDateIso(startDateIso, match.durationLabel));
    }
  };

  const handleStartDateChange = (nextStart: string) => {
    setStartDateIso(nextStart);
    if (!isEditMode && nextStart) {
      setExpiryDateIso(addMonthsToDateIso(nextStart, durationLabel));
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    try {
      const compressed = await compressImageToDataUri(file);
      setPhotoURL(compressed);
    } catch (err: any) {
      setFormError(err?.message || 'Could not process the selected photo.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = fullName.trim();
    const normalizedPhone = normalizePhoneE164Client(phone);
    if (!cleanName) {
      setFormError('Full name is required.');
      return;
    }
    if (!normalizedPhone) {
      setFormError('Please enter a valid 10-digit or international registered mobile number.');
      return;
    }
    if (!planName.trim()) {
      setFormError('Membership plan name is required.');
      return;
    }
    if (!expiryDateIso) {
      setFormError('Membership expiry date is required.');
      return;
    }
    if (duplicateMatch) {
      setFormError(
        `Duplicate detected: ${duplicateMatch.member.memberId} (${duplicateMatch.member.fullName}) already uses this ${duplicateMatch.matchField}. Please view or update the existing profile.`
      );
      return;
    }

    setSubmitting(true);
    try {
      if (isEditMode && editingMember) {
        const res = await updatePhysicalMemberServer(editingMember.memberId, {
          actorName,
          fullName: cleanName,
          phone: normalizedPhone,
          email: email.trim(),
          dateOfBirth: dateOfBirth.trim(),
          gender: gender.trim(),
          photoURL: photoURL.trim(),
          address: address.trim(),
          emergencyContactName: emergencyContactName.trim(),
          emergencyContactPhone: emergencyContactPhone.trim(),
          preferredGoal: preferredGoal.trim(),
          planId: selectedPlanId && selectedPlanId !== 'custom' ? selectedPlanId : '',
          planName: planName.trim(),
          membershipType: membershipType.trim(),
          durationLabel: durationLabel.trim() || '1 Month',
          startDateIso,
          expiryDateIso,
          status,
          paymentStatus,
          paymentReference: paymentReference.trim(),
          notes: notes.trim(),
        });
        if (!res.success || !res.member) {
          if (res.duplicate) setDuplicateMatch(res.duplicate);
          setFormError(res.error || 'Could not update member profile.');
          return;
        }
        onSuccess(res.member, 'edit');
        onClose();
        return;
      }

      const res = await createPhysicalMemberServer({
        actorName,
        fullName: cleanName,
        phone: normalizedPhone,
        email: email.trim() || undefined,
        dateOfBirth: dateOfBirth.trim() || undefined,
        gender: gender.trim() || undefined,
        photoURL: photoURL.trim() || undefined,
        address: address.trim() || undefined,
        emergencyContactName: emergencyContactName.trim() || undefined,
        emergencyContactPhone: emergencyContactPhone.trim() || undefined,
        preferredGoal: preferredGoal.trim() || undefined,
        planId: selectedPlanId && selectedPlanId !== 'custom' ? selectedPlanId : undefined,
        planName: planName.trim(),
        membershipType: membershipType.trim() || undefined,
        durationLabel: durationLabel.trim() || '1 Month',
        startDateIso,
        expiryDateIso,
        status,
        paymentStatus,
        paymentReference: paymentReference.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      if (!res.success || !res.member) {
        if (res.duplicate) setDuplicateMatch(res.duplicate);
        setFormError(res.error || 'Could not pre-register member.');
        return;
      }

      setCreatedMember(res.member);
      onSuccess(res.member, 'create');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const dupAccountBadge = duplicateMatch
    ? formatMemberAccountStatus(duplicateMatch.member.accountStatus, duplicateMatch.member.linkedUid)
    : null;

  const fieldInputClass =
    'w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 transition-[border-color,box-shadow,background-color] duration-200 focus:border-amber-400 focus:bg-black/70 focus:ring-2 focus:ring-amber-400/20 focus:outline-none';

  return (
    <MotionModalShell
      open={isOpen}
      onClose={onClose}
      busy={submitting}
      zIndexClass="z-50"
      maxWidthClass="max-w-3xl"
      panelClassName="max-h-[92vh] flex flex-col rounded-2xl border border-white/15 bg-[#0c0d10] shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 bg-white/[0.02]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
            <UserPlus className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">
              {isEditMode
                ? `Edit Pre-Registered Profile`
                : 'Pre-Register Gym Member'}
            </h2>
            <p className="text-xs text-white/55 truncate">
              {isEditMode && editingMember
                ? `Permanent Gym Member ID: ${editingMember.memberId} (read-only)`
                : 'Create an offline member record with a permanent Gym Member ID. No login account is created.'}
            </p>
          </div>
        </div>
        <MotionButton
          type="button"
          disabled={submitting}
          disableLift
          onClick={onClose}
          className="rounded-lg border border-white/10 bg-white/5 p-2 text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </MotionButton>
      </div>

      <AnimatePresence mode="wait">
        {/* Success Confirmation View */}
        {createdMember ? (
          <motion.div
            key="created-success"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: GR_TIMING.base, ease: GR_EASE }}
            className="p-6 sm:p-8 flex flex-col items-center text-center space-y-5 overflow-y-auto"
          >
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: GR_TIMING.base, delay: 0.05, ease: GR_EASE }}
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
            >
              <CheckCircle2 className="h-8 w-8" />
            </motion.div>
            <div className="space-y-2 max-w-lg">
              <h3 className="text-xl font-bold text-white">
                Member profile created successfully.
              </h3>
              <p className="text-sm text-white/75 leading-relaxed">
                Member profile created successfully. Gym Member ID:{' '}
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {createdMember.memberId}
                </span>
                . Online account:{' '}
                <span className="font-semibold text-white">Not Activated</span>.
              </p>
            </div>

            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: GR_TIMING.base, delay: 0.1, ease: GR_EASE }}
              className="w-full max-w-md rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-wider text-white/45">
                  Permanent Gym Member ID
                </span>
                <MotionButton
                  type="button"
                  disableLift
                  onClick={() => handleCopyId(createdMember.memberId)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy ID</span>
                    </>
                  )}
                </MotionButton>
              </div>
              <div className="relative overflow-hidden rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2">
                <motion.div
                  initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, delay: 0.16, ease: GR_EASE }}
                  className="font-mono text-2xl font-bold tracking-wider text-amber-300 tabular-nums"
                >
                  {createdMember.memberId}
                </motion.div>
                {!prefersReduced && (
                  <motion.div
                    initial={{ x: '-100%', opacity: 0.5 }}
                    animate={{ x: '160%', opacity: 0 }}
                    transition={{ duration: 0.65, delay: 0.18, ease: GR_EASE }}
                    className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-amber-300/20 to-transparent"
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
                <div>
                  <span className="text-white/45 block">Member</span>
                  <span className="text-white font-medium">{createdMember.fullName}</span>
                </div>
                <div>
                  <span className="text-white/45 block">Mobile</span>
                  <span className="text-white font-medium tabular-nums">{createdMember.phone}</span>
                </div>
                <div>
                  <span className="text-white/45 block">Plan</span>
                  <span className="text-white font-medium">{createdMember.planName}</span>
                </div>
                <div>
                  <span className="text-white/45 block">Online Account</span>
                  <span className="text-white/80 font-medium">Not Activated</span>
                </div>
              </div>
            </motion.div>

            <p className="text-xs text-white/45 max-w-md">
              This profile is preserved permanently. The member can later activate their online
              account via Self Activation, a Staff Invitation link, or front-desk verification.
              No Firebase Auth account or payment record was created.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {canInviteMembers && onTriggerInvite && (
                <MotionButton
                  type="button"
                  onClick={() => {
                    const target = createdMember;
                    onClose();
                    onTriggerInvite(target);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send Activation Invite</span>
                </MotionButton>
              )}
              {onViewExisting && (
                <MotionButton
                  type="button"
                  onClick={() => {
                    const id = createdMember.memberId;
                    onClose();
                    onViewExisting(id);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <span>View Profile</span>
                </MotionButton>
              )}
              <MotionButton
                type="button"
                onClick={resetFormForCreate}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <span>Pre-Register Another</span>
              </MotionButton>
              <MotionButton
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-white/90 transition-colors cursor-pointer"
              >
                <span>Done</span>
              </MotionButton>
            </div>
          </motion.div>
        ) : (
          <motion.form
            key="create-edit-form"
            onSubmit={handleSubmit}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: GR_TIMING.fast, ease: GR_EASE }}
            className="flex flex-col flex-1 min-h-0"
          >
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
              {/* Duplicate Detection Warning */}
              <MotionAlertBanner
                visible={Boolean(duplicateMatch)}
                bannerKey="prereg-duplicate-banner"
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5"
              >
                {duplicateMatch && (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="text-sm font-semibold text-amber-200">
                        Possible duplicate member found ({duplicateMatch.matchField === 'phone' ? 'registered mobile' : duplicateMatch.matchField === 'email' ? 'email address' : 'Member ID'})
                      </p>
                      <p className="text-xs text-amber-100/80">
                        To prevent duplicate member records, please review or update this existing profile instead of creating a new one.
                      </p>
                      <div className="mt-2 rounded-lg border border-white/10 bg-black/40 p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-amber-300">
                              {duplicateMatch.member.memberId}
                            </span>
                            <span className="font-semibold text-white">
                              {duplicateMatch.member.fullName}
                            </span>
                            {dupAccountBadge && (
                              <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${dupAccountBadge.className}`}>
                                {dupAccountBadge.label}
                              </span>
                            )}
                          </div>
                          <div className="text-white/60">
                            {duplicateMatch.member.phone}
                            {duplicateMatch.member.email ? ` • ${duplicateMatch.member.email}` : ''} •{' '}
                            {duplicateMatch.member.planName} ({duplicateMatch.member.status})
                          </div>
                        </div>
                        {onViewExisting && (
                          <MotionButton
                            type="button"
                            onClick={() => {
                              onClose();
                              onViewExisting(duplicateMatch.member.memberId);
                            }}
                            className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 transition-colors cursor-pointer"
                          >
                            View Existing Profile
                          </MotionButton>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </MotionAlertBanner>

              <MotionAlertBanner
                visible={Boolean(formError)}
                bannerKey="prereg-form-error"
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-200"
              >
                <ShieldAlert className="h-4 w-4 text-red-300 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </MotionAlertBanner>

              {/* Read-only ID banner in edit mode */}
              {isEditMode && editingMember && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider text-white/45 block">
                      Gym Member ID (Immutable)
                    </span>
                    <span className="font-mono text-base font-bold text-amber-300 tabular-nums">
                      {editingMember.memberId}
                    </span>
                  </div>
                  <span className="text-[11px] text-white/50">
                    Online Account:{' '}
                    <strong className="text-white">
                      {formatMemberAccountStatus(editingMember.accountStatus, editingMember.linkedUid).label}
                    </strong>
                  </span>
                </div>
              )}

              {/* Section A: Basic Information */}
              <motion.section
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: GR_TIMING.base, delay: 0.03, ease: GR_EASE }}
                className="space-y-3"
              >
                <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                    A. Basic Information
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Full Name <span className="text-amber-300">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rohan Deshmukh"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Registered Mobile Number <span className="text-amber-300">*</span>
                      {checkingDuplicate && (
                        <span className="ml-2 text-[10px] text-white/40 normal-case">
                          Checking duplicates...
                        </span>
                      )}
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={24}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Email Address <span className="text-white/35 normal-case">(optional)</span>
                    </label>
                    <input
                      type="email"
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="member@example.com"
                      className={fieldInputClass}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                        Gender
                      </label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                      >
                        <option value="">Optional</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Optional Photo */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {photoURL ? (
                    <img
                      src={photoURL}
                      alt="Member preview"
                      className="h-12 w-12 rounded-xl object-cover border border-white/15"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-white/20 bg-white/[0.02] text-white/35">
                      <ImagePlus className="h-5 w-5" />
                    </div>
                  )}
                  <div className="flex-1 min-w-[180px] space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition"
                      >
                        {photoURL ? 'Change Photo' : 'Upload Photo (optional)'}
                      </button>
                      {photoURL && (
                        <button
                          type="button"
                          onClick={() => setPhotoURL('')}
                          className="rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-200 hover:bg-red-500/20 transition"
                        >
                          Remove
                        </button>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </div>
                      <p className="text-[11px] text-white/40">
                      JPG, PNG, or WebP — auto-resized for fast loading.
                    </p>
                  </div>
                </div>
              </motion.section>

              {/* Section B: Membership Information */}
              <motion.section
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: GR_TIMING.base, delay: 0.08, ease: GR_EASE }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                    B. Membership Information
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Membership Plan
                    </label>
                    <select
                      value={selectedPlanId}
                      onChange={(e) => handlePlanChange(e.target.value)}
                      className={fieldInputClass}
                    >
                      {activePlans.map((plan) => (
                        <option key={plan.planId} value={plan.planId}>
                          {plan.tierName} — {plan.durationLabel}
                        </option>
                      ))}
                      <option value="custom">Custom / Offline Plan</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Plan Name <span className="text-amber-300">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="e.g. Annual Strength Pass"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Duration Label
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      value={durationLabel}
                      onChange={(e) => setDurationLabel(e.target.value)}
                      placeholder="e.g. 3 Months"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Membership Type <span className="text-white/35 normal-case">(optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      value={membershipType}
                      onChange={(e) => setMembershipType(e.target.value)}
                      placeholder="e.g. General, Personal Training, Ladies-Only"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Start Date <span className="text-amber-300">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={startDateIso}
                      onChange={(e) => handleStartDateChange(e.target.value)}
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Expiry Date <span className="text-amber-300">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={expiryDateIso}
                      onChange={(e) => setExpiryDateIso(e.target.value)}
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Membership Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as PhysicalMemberStatus)}
                      className={fieldInputClass}
                    >
                      {MEMBERSHIP_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Payment Status <span className="text-white/35 normal-case">(reference only)</span>
                    </label>
                    <select
                      value={paymentStatus}
                      onChange={(e) => setPaymentStatus(e.target.value as PhysicalMemberPaymentStatus)}
                      className={fieldInputClass}
                    >
                      {PAYMENT_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Payment Reference / Receipt No. <span className="text-white/35 normal-case">(optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="e.g. Offline Register Receipt #204"
                      className={fieldInputClass}
                    />
                    <p className="mt-1 text-[11px] text-white/40">
                      Saving this profile never creates a financial ledger entry or marks a payment completed. Record actual verified payments separately under Finance.
                    </p>
                  </div>
                </div>
              </motion.section>

              {/* Section C: Additional Information */}
              <motion.section
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: GR_TIMING.base, delay: 0.13, ease: GR_EASE }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                    C. Additional Information <span className="text-white/40 normal-case font-normal">(all optional)</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Address
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Locality or street address"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Emergency Contact Name
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={emergencyContactName}
                      onChange={(e) => setEmergencyContactName(e.target.value)}
                      placeholder="Optional"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Emergency Contact Phone
                    </label>
                    <input
                      type="tel"
                      maxLength={24}
                      value={emergencyContactPhone}
                      onChange={(e) => setEmergencyContactPhone(e.target.value)}
                      placeholder="Optional"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Fitness Goal
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={preferredGoal}
                      onChange={(e) => setPreferredGoal(e.target.value)}
                      placeholder="e.g. Strength, Weight Loss, General Fitness"
                      className={fieldInputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-white/60 mb-1.5">
                      Internal Notes
                    </label>
                    <input
                      type="text"
                      maxLength={600}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Existing paper register #118"
                      className={fieldInputClass}
                    />
                  </div>
                </div>
              </motion.section>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-4 bg-white/[0.02]">
              <p className="text-[11px] text-white/45">
                {isEditMode
                  ? 'Changes are logged in the member audit trail.'
                  : 'A unique sequential Gym Member ID (GR-XXXXXX) will be generated automatically.'}
              </p>
              <div className="flex items-center gap-2.5">
                <MotionButton
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white/80 hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="submit"
                  disabled={submitting || Boolean(duplicateMatch)}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-xs font-bold text-black hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {submitting
                      ? isEditMode
                        ? 'Saving...'
                        : 'Generating ID & Saving...'
                      : isEditMode
                      ? 'Save Profile Changes'
                      : 'Pre-Register Member'}
                  </span>
                </MotionButton>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </MotionModalShell>
  );
};
