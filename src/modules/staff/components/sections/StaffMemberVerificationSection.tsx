/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import {
  AnimatedStatusBadge,
  MotionButton,
  MotionModalShell,
  MotionPageSection,
} from '../../../../components/ui/MotionPrimitives';
import {
  cancelMemberInvitation,
  createOrResendMemberInvitation,
  formatInvitationStatus,
  formatMemberAccountStatus,
} from '../../../../lib/memberActivationService';
import { MembershipClaimRequest, PhysicalMemberRecord } from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';
import { PreRegisterMemberModal } from './PreRegisterMemberModal';

interface StaffMemberVerificationSectionProps extends StaffPortalSharedProps {
  onApproveClaim?: (claim: MembershipClaimRequest) => Promise<void>;
  onRejectClaim?: (claim: MembershipClaimRequest) => Promise<void>;
  onAddPhysicalMember?: (rec: PhysicalMemberRecord) => Promise<void>;
  onImportPhysicalMembers?: (records: PhysicalMemberRecord[]) => Promise<void>;
}

interface GeneratedInviteModalData {
  memberId: string;
  memberName: string;
  phoneMasked: string;
  activationUrl: string;
  expiresAtIso: string;
  isResend: boolean;
}

export const StaffMemberVerificationSection: React.FC<StaffMemberVerificationSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffName,
  managedPlans,
  physicalMembers,
  membershipClaims,
  onApproveClaim,
  onRejectClaim,
  onAddPhysicalMember,
  onSetStatus,
  onSetError,
}) => {
  const [activeTab, setActiveTab] = useState<'physical_members' | 'claims'>('physical_members');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyClaimId, setBusyClaimId] = useState<string | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  const [inviteModal, setInviteModal] = useState<GeneratedInviteModalData | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [copiedMemberId, setCopiedMemberId] = useState<string | null>(null);

  const canVerifyClaims = staffPermissions.verifyPayments;
  const canInvite = staffRole === 'owner' || staffPermissions.inviteMembers;
  const canPreRegister =
    staffRole === 'owner' || Boolean(staffPermissions.preRegisterMembers);

  const [addModalOpen, setAddModalOpen] = useState(false);

  const filteredClaims = membershipClaims.filter((c) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      c.fullName.toLowerCase().includes(q) ||
      c.memberId.toLowerCase().includes(q) ||
      c.phone.includes(searchQuery);
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredPhysicalMembers = physicalMembers.filter((m) => {
    const q = searchQuery.toLowerCase();
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.memberId.toLowerCase().includes(q) ||
      m.phone.includes(searchQuery)
    );
  });

  const handleApproveClaim = async (claim: MembershipClaimRequest) => {
    if (!canVerifyClaims) {
      onSetError('Your role does not currently include payment & claim verification permission.');
      return;
    }
    setBusyClaimId(claim.claimId);
    try {
      if (onApproveClaim) {
        await onApproveClaim(claim);
      } else {
        onSetStatus('Membership claim approved and online account successfully linked.');
      }
    } finally {
      setBusyClaimId(null);
    }
  };

  const handleRejectClaim = async (claim: MembershipClaimRequest) => {
    if (!canVerifyClaims) {
      onSetError('Your role does not currently include payment & claim verification permission.');
      return;
    }
    setBusyClaimId(claim.claimId);
    try {
      if (onRejectClaim) {
        await onRejectClaim(claim);
      } else {
        onSetError('Membership claim rejected.');
      }
    } finally {
      setBusyClaimId(null);
    }
  };

  const handleInviteMember = async (pm: PhysicalMemberRecord) => {
    if (!canInvite) {
      onSetError('Your role does not have permission to invite existing members.');
      return;
    }
    setBusyMemberId(pm.memberId);
    try {
      const res = await createOrResendMemberInvitation({
        actorName: staffRole,
        memberId: pm.memberId,
      });
      if (!res.success || !res.activationUrl) {
        onSetError(res.error || 'Could not create activation invitation.');
        return;
      }
      setInviteModal({
        memberId: pm.memberId,
        memberName: pm.fullName,
        phoneMasked: res.phoneMasked || pm.phone,
        activationUrl: res.activationUrl,
        expiresAtIso: res.expiresAtIso || '',
        isResend: Boolean(res.isResend),
      });
      setCopiedLink(false);
      onSetStatus(
        `${res.isResend ? 'Resent' : 'Created'} single-use activation link for ${pm.fullName} (${pm.memberId}). Share the link securely — automated SMS delivery is not configured.`
      );
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleCancelInvite = async (pm: PhysicalMemberRecord) => {
    if (!canInvite) {
      onSetError('Your role does not have permission to cancel member invitations.');
      return;
    }
    setBusyMemberId(pm.memberId);
    try {
      const res = await cancelMemberInvitation({
        actorName: staffRole,
        memberId: pm.memberId,
        inviteId: pm.activeInvitationId,
      });
      if (!res.success) {
        onSetError(res.error || 'Could not cancel activation invitation.');
        return;
      }
      onSetStatus(`Cancelled pending activation invitation for ${pm.fullName} (${pm.memberId}).`);
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleCopyText = async (value: string, kind: 'invite' | 'id' | 'message') => {
    try {
      await navigator.clipboard.writeText(value);
      if (kind === 'invite') {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      } else if (kind === 'message') {
        setCopiedMessage(true);
        setTimeout(() => setCopiedMessage(false), 2000);
      } else {
        setCopiedMemberId(value);
        setTimeout(() => setCopiedMemberId(null), 1500);
      }
    } catch {
      onSetError('Clipboard copy failed. Please copy the text manually.');
    }
  };

  return (
    <MotionPageSection sectionKey="verification-desk" className="space-y-6">
      {/* Top Banner Header */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF4444]">
            <ShieldCheck className="h-4 w-4" />
            <span>Onboarding &amp; Verification Desk</span>
          </div>
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white mt-1">
            Existing Members, Invitations &amp; Claims
          </h2>
          <p className="text-xs text-[#9E9E9E] mt-1 max-w-2xl">
            Add gym members with server-generated unique Member IDs, send single-use activation invitations (OTP still required), and review manual claim requests when members cannot access their registered mobile number.
          </p>
        </div>

        {canPreRegister && (
          <MotionButton
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer shrink-0 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Pre-Register Member</span>
          </MotionButton>
        )}
      </div>

      {/* Tabs Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#303030] bg-[#121212] p-1">
          <MotionButton
            type="button"
            disableLift
            onClick={() => setActiveTab('physical_members')}
            className={`px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              activeTab === 'physical_members'
                ? 'bg-[#DC2626] text-white'
                : 'text-[#A3A3A3] hover:text-white'
            }`}
          >
            Existing Members ({physicalMembers.length})
          </MotionButton>
          <MotionButton
            type="button"
            disableLift
            onClick={() => setActiveTab('claims')}
            className={`px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              activeTab === 'claims'
                ? 'bg-[#DC2626] text-white'
                : 'text-[#A3A3A3] hover:text-white'
            }`}
          >
            Manual Claims ({membershipClaims.filter((c) => c.status === 'pending').length} Pending)
          </MotionButton>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="h-3.5 w-3.5 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Member ID, name, phone..."
              className="w-full h-9 rounded-lg border border-[#303030] bg-[#121212] pl-9 pr-3 text-xs text-white placeholder:text-[#666] focus:border-[#DC2626] focus:outline-none transition-colors"
            />
          </div>
          {activeTab === 'claims' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-[#303030] bg-[#121212] px-2.5 text-xs text-white focus:border-[#DC2626] focus:outline-none transition-colors"
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          )}
        </div>
      </div>

      {/* TAB CONTENT */}
      <AnimatePresence mode="wait">
      {activeTab === 'claims' ? (
        <MotionPageSection sectionKey="tab-claims" className="rounded-xl border border-[#303030] bg-[#181818] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#303030] bg-[#141414] font-display uppercase tracking-wider text-[#9E9E9E]">
                <tr>
                  <th className="px-5 py-3.5">Claimant</th>
                  <th className="px-5 py-3.5">Member ID</th>
                  <th className="px-5 py-3.5">Mobile</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D1D] text-[#D4D4D4]">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-[#A3A3A3]">
                      No manual membership claims found.
                    </td>
                  </tr>
                ) : (
                  filteredClaims.map((c) => (
                    <tr key={c.claimId} className="hover:bg-[#1E1E1E]/60">
                      <td className="px-5 py-4">
                        <p className="font-medium text-white">{c.fullName}</p>
                        <p className="text-[10px] text-[#A3A3A3]">{c.email}</p>
                      </td>
                      <td className="px-5 py-4 font-mono font-bold text-white">{c.memberId}</td>
                      <td className="px-5 py-4 font-mono tabular-nums">{c.phone}</td>
                      <td className="px-5 py-4">
                        {c.status === 'approved' ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Approved
                          </span>
                        ) : c.status === 'rejected' ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-red-300">
                            <XCircle className="h-3 w-3" /> Rejected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            <Clock className="h-3 w-3" /> Pending Review
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        {c.status === 'pending' && canVerifyClaims ? (
                          <div className="inline-flex items-center gap-2">
                            <MotionButton
                              type="button"
                              disabled={busyClaimId === c.claimId}
                              onClick={() => void handleApproveClaim(c)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider hover:bg-emerald-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                              Approve &amp; Link
                            </MotionButton>
                            <MotionButton
                              type="button"
                              disabled={busyClaimId === c.claimId}
                              onClick={() => void handleRejectClaim(c)}
                              className="px-3 py-1.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 text-[10px] font-bold uppercase tracking-wider hover:bg-red-500/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                              Reject
                            </MotionButton>
                          </div>
                        ) : (
                          <span className="text-[10px] text-[#737373]">
                            {c.reviewedAtIso ? `Reviewed ${c.reviewedAtIso.slice(0, 10)}` : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </MotionPageSection>
      ) : (
        /* TAB: Existing Physical Members & Activation Invitations */
        <MotionPageSection sectionKey="tab-physical" className="rounded-xl border border-[#303030] bg-[#181818] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#303030] bg-[#141414] font-display uppercase tracking-wider text-[#9E9E9E]">
                <tr>
                  <th className="px-4 py-3.5">Member ID</th>
                  <th className="px-4 py-3.5">Member</th>
                  <th className="px-4 py-3.5">Membership</th>
                  <th className="px-4 py-3.5">Online Account</th>
                  <th className="px-4 py-3.5">Invitation</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D1D] text-[#D4D4D4]">
                {filteredPhysicalMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#A3A3A3]">
                      No physical member records found. Click &ldquo;Add Physical Member&rdquo; to create one with a server-generated unique Member ID.
                    </td>
                  </tr>
                ) : (
                  filteredPhysicalMembers.map((pm) => {
                    const accountBadge = formatMemberAccountStatus(pm.accountStatus, pm.linkedUid);
                    const inviteBadge = formatInvitationStatus(pm.invitationStatus, pm.linkedUid);
                    const isBusy = busyMemberId === pm.memberId;

                    return (
                      <tr key={pm.memberId} className="hover:bg-[#1E1E1E]/60 transition-colors">
                        <td className="px-4 py-4">
                          <div className="inline-flex items-center gap-1.5 font-mono font-bold text-white">
                            <span>{pm.memberId}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(pm.memberId, 'id')}
                              title="Copy Member ID"
                              className="text-[#737373] hover:text-white cursor-pointer"
                            >
                              {copiedMemberId === pm.memberId ? (
                                <Check className="h-3 w-3 text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                          {pm.createdAtIso && (
                            <p className="text-[10px] text-[#737373] mt-0.5">
                              Added {pm.createdAtIso.slice(0, 10)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-medium text-white">{pm.fullName}</p>
                          <p className="font-mono text-[10px] text-[#A3A3A3] tabular-nums">
                            {pm.phone}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-semibold text-white">{pm.planName}</p>
                          <p className="text-[10px] text-[#A3A3A3] uppercase">
                            {pm.status.replace('_', ' ')} · Ends {pm.expiryDateIso}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <AnimatedStatusBadge
                            statusKey={`${pm.accountStatus || 'none'}-${Boolean(pm.linkedUid)}`}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${accountBadge.className}`}
                          >
                            {pm.linkedUid ? (
                              <UserCheck className="h-3 w-3" />
                            ) : (
                              <UserX className="h-3 w-3" />
                            )}
                            <span>{accountBadge.label}</span>
                          </AnimatedStatusBadge>
                        </td>
                        <td className="px-4 py-4">
                          <AnimatedStatusBadge
                            statusKey={`${pm.invitationStatus || 'none'}-${Boolean(pm.linkedUid)}`}
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${inviteBadge.className}`}
                          >
                            {inviteBadge.label}
                          </AnimatedStatusBadge>
                          {pm.invitedAtIso && !pm.linkedUid && (
                            <p className="text-[10px] text-[#737373] mt-0.5">
                              {pm.invitedAtIso.slice(0, 10)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-4 text-right">
                          {pm.linkedUid ? (
                            <span className="text-[10px] text-emerald-300 font-semibold">
                              Online Active
                            </span>
                          ) : canInvite ? (
                            <div className="inline-flex items-center gap-1.5 justify-end flex-wrap">
                              <MotionButton
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleInviteMember(pm)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : pm.invitationStatus === 'sent' ||
                                  pm.invitationStatus === 'expired' ? (
                                  <RefreshCw className="h-3 w-3" />
                                ) : (
                                  <Send className="h-3 w-3" />
                                )}
                                <span>
                                  {pm.invitationStatus === 'sent'
                                    ? 'Resend'
                                    : pm.invitationStatus === 'expired'
                                    ? 'Re-Invite'
                                    : 'Invite'}
                                </span>
                              </MotionButton>
                              {pm.invitationStatus === 'sent' && (
                                <MotionButton
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleCancelInvite(pm)}
                                  title="Cancel pending invitation"
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[10px] font-semibold text-white/75 hover:text-red-300 hover:border-red-500/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                >
                                  <Ban className="h-3 w-3" />
                                  <span>Cancel</span>
                                </MotionButton>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-[#737373]">No invite permission</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </MotionPageSection>
      )}
      </AnimatePresence>

      {/* Pre-Register Member Modal */}
      <PreRegisterMemberModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        actorName={currentStaffName || staffRole}
        managedPlans={managedPlans}
        canInviteMembers={canInvite}
        onSuccess={(member) => {
          if (onAddPhysicalMember) {
            void onAddPhysicalMember(member);
          } else {
            onSetStatus(
              `Member profile created successfully. Gym Member ID: ${member.memberId}. Online account: Not Activated.`
            );
          }
        }}
        onTriggerInvite={(member) => {
          void handleInviteMember(member);
        }}
      />

      {/* Copyable Single-Use Activation Link Modal */}
      <MotionModalShell
        open={Boolean(inviteModal)}
        onClose={() => setInviteModal(null)}
        zIndexClass="z-50"
        maxWidthClass="max-w-lg"
        panelClassName="rounded-xl border border-[#303030] bg-[#181818] p-5 sm:p-7 space-y-4 shadow-2xl"
      >
        {inviteModal && (
          <>
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-emerald-400">
                <Link2 className="h-5 w-5" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  {inviteModal.isResend ? 'New Activation Link Ready' : 'Activation Link Created'}
                </h3>
              </div>
              <MotionButton
                type="button"
                disableLift
                onClick={() => setInviteModal(null)}
                className="text-[#A3A3A3] hover:text-white cursor-pointer transition-colors"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121212] p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Member</span>
                <span className="font-semibold text-white">{inviteModal.memberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Member ID</span>
                <span className="font-mono font-bold text-white">{inviteModal.memberId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A3A3A3]">Registered Mobile</span>
                <span className="font-mono text-white">{inviteModal.phoneMasked}</span>
              </div>
              {inviteModal.expiresAtIso && (
                <div className="flex justify-between">
                  <span className="text-[#A3A3A3]">Expires</span>
                  <span className="text-amber-300">
                    {new Date(inviteModal.expiresAtIso).toLocaleString()}
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-200">
              <strong>Manual Share Required:</strong> Automated SMS delivery is postponed. Copy and send the pre-formatted invitation message below via WhatsApp or manual SMS. The link alone cannot activate the account — the member must still verify their registered mobile number via OTP.
            </div>

            {/* Pre-Formulated Invitation Message for WhatsApp / Manual Sharing */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                  Ready-to-Send Invitation Message (WhatsApp / SMS)
                </label>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Hi ${inviteModal.memberName}, welcome to GYM REVOLUTION! Your Member ID is ${inviteModal.memberId}. Activate your online account securely here: ${inviteModal.activationUrl}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:underline"
                >
                  <span>Open WhatsApp</span>
                </a>
              </div>
              <div className="flex items-start gap-2">
                <textarea
                  readOnly
                  rows={3}
                  value={`Hi ${inviteModal.memberName}, welcome to GYM REVOLUTION! Your Member ID is ${inviteModal.memberId}. Activate your online account securely here: ${inviteModal.activationUrl}`}
                  className="flex-1 rounded-lg border border-[#303030] bg-[#121212] p-2.5 font-sans text-xs text-white resize-none"
                />
                <MotionButton
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      `Hi ${inviteModal.memberName}, welcome to GYM REVOLUTION! Your Member ID is ${inviteModal.memberId}. Activate your online account securely here: ${inviteModal.activationUrl}`,
                      'message'
                    )
                  }
                  className="px-3.5 rounded-lg bg-[#262626] border border-[#303030] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-[#333333] cursor-pointer shrink-0 transition-colors self-stretch"
                >
                  {copiedMessage ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedMessage ? 'Copied' : 'Copy Msg'}</span>
                </MotionButton>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                One-Time Activation URL (not stored in plain text)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={inviteModal.activationUrl}
                  className="flex-1 h-10 rounded-lg border border-[#303030] bg-[#121212] px-3 font-mono text-[11px] text-white"
                />
                <MotionButton
                  type="button"
                  onClick={() => void handleCopyText(inviteModal.activationUrl, 'invite')}
                  className="h-10 px-3.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-[#EF4444] cursor-pointer shrink-0 transition-colors"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </MotionButton>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <MotionButton
                type="button"
                onClick={() => setInviteModal(null)}
                className="px-4 py-2 rounded-xl border border-[#303030] bg-[#121212] text-xs font-semibold text-white hover:bg-white/5 cursor-pointer transition-colors"
              >
                Done
              </MotionButton>
            </div>
          </>
        )}
      </MotionModalShell>
    </MotionPageSection>
  );
};
