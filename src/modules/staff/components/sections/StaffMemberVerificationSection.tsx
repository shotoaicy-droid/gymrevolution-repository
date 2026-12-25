/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { MembershipClaimRequest, PhysicalMemberRecord } from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffMemberVerificationSectionProps extends StaffPortalSharedProps {
  onApproveClaim?: (claim: MembershipClaimRequest) => Promise<void>;
  onRejectClaim?: (claim: MembershipClaimRequest) => Promise<void>;
  onAddPhysicalMember?: (rec: PhysicalMemberRecord) => Promise<void>;
  onImportPhysicalMembers?: (records: PhysicalMemberRecord[]) => Promise<void>;
}

export const StaffMemberVerificationSection: React.FC<StaffMemberVerificationSectionProps> = ({
  staffPermissions,
  physicalMembers,
  membershipClaims,
  onApproveClaim,
  onRejectClaim,
  onAddPhysicalMember,
  onImportPhysicalMembers,
  onSetStatus,
  onSetError,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<'claims' | 'physical_members'>('claims');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyClaimId, setBusyClaimId] = useState<string | null>(null);
  const [savingMember, setSavingMember] = useState(false);

  const canVerifyClaims = staffPermissions.verifyPayments;
  const canManagePhysicalRoster =
    staffPermissions.editMembers || staffPermissions.verifyPayments || staffPermissions.manageMemberships;

  // Modal for adding new physical member
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newMemberId, setNewMemberId] = useState(`PHY-${Math.floor(1000 + Math.random() * 9000)}`);
  const [newFullName, setNewFullName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPlanName, setNewPlanName] = useState('Annual Membership');
  const [newExpiry, setNewExpiry] = useState('2026-12-31');

  const filteredClaims = membershipClaims.filter((c) => {
    const matchesSearch =
      c.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.memberId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.phone.includes(searchQuery);
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredPhysicalMembers = physicalMembers.filter((m) =>
    m.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.memberId.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.phone.includes(searchQuery)
  );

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

  const handleAddPhysicalMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePhysicalRoster) {
      onSetError('Your role does not currently have permission to add physical member records.');
      return;
    }
    if (!newFullName.trim() || !newPhone.trim()) {
      onSetError('Please provide full name and mobile number for the physical member.');
      return;
    }
    const rec: PhysicalMemberRecord = {
      memberId: newMemberId.trim(),
      fullName: newFullName.trim(),
      phone: newPhone.trim(),
      email: newEmail.trim() || undefined,
      planName: newPlanName,
      durationLabel: '12 Months',
      startDateIso: new Date().toISOString().slice(0, 10),
      expiryDateIso: newExpiry,
      status: 'active',
    };
    setSavingMember(true);
    try {
      if (onAddPhysicalMember) {
        await onAddPhysicalMember(rec);
      } else {
        onSetStatus(`Created physical member record ${rec.memberId} for ${rec.fullName}.`);
      }
      setAddModalOpen(false);
      setNewMemberId(`PHY-${Math.floor(1000 + Math.random() * 9000)}`);
      setNewFullName('');
      setNewPhone('');
      setNewEmail('');
    } finally {
      setSavingMember(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner Header */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#EF4444]">
            <ShieldCheck className="h-4 w-4 text-[#EF4444] shrink-0" strokeWidth={1.75} />
            <span>Staff Verification Portal</span>
          </div>
          <h2 className="text-[15px] font-semibold tracking-tight text-white mt-1">
            Physical Member Accounts &amp; Claims
          </h2>
          <p className="text-xs text-[#8A8A8A] mt-0.5 max-w-xl">
            Verify offline gym members who are claiming their online accounts, inspect membership IDs against offline records, and manage physical gym member rosters without duplicate charges.
          </p>
        </div>

        {canManagePhysicalRoster && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Add Physical Member</span>
            </button>
          </div>
        )}
      </div>

      {/* Tabs Switcher */}
      <div
        role="tablist"
        aria-label="Verification view"
        className="flex flex-nowrap items-center gap-1 rounded-xl border border-[#2A2A2A] bg-[#161616] p-1 w-fit max-w-full overflow-x-auto"
      >
        {(
          [
            {
              id: 'claims' as const,
              label: `Online Account Claims (${membershipClaims.filter((c) => c.status === 'pending').length} Pending)`,
            },
            {
              id: 'physical_members' as const,
              label: `Physical Member Database (${physicalMembers.length})`,
            },
          ]
        ).map(({ id, label }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(id)}
              className={`relative shrink-0 min-h-[34px] rounded-lg px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                isActive ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="owner-verification-tab-pill"
                  aria-hidden="true"
                  style={{ borderRadius: 8 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }}
                  className="pointer-events-none absolute inset-0 bg-[#DC2626]"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border border-[#2A2A2A] bg-[#161616] p-4">
        <div className="relative w-full sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Member ID, name or mobile..."
            className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] pl-9 pr-3 text-xs text-white placeholder:text-[#6E6E6E] focus:outline-none focus:border-[#DC2626]"
          />
        </div>

        {activeTab === 'claims' && (
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <span className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-[0.08em]">
              Status:
            </span>
            <CustomSelect
              value={statusFilter}
              onChange={setStatusFilter}
              ariaLabel="Filter claims by status"
              align="right"
              className="min-w-[176px]"
              options={[
                { value: 'all', label: 'All Claims' },
                { value: 'pending', label: 'Pending Verification' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Rejected' },
              ]}
            />
          </div>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'claims' ? (
        <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#262626] bg-[#121212] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]">
                <tr>
                  <th className="px-5 py-3.5">Member ID</th>
                  <th className="px-5 py-3.5">Applicant Name</th>
                  <th className="px-5 py-3.5">Mobile Number</th>
                  <th className="px-5 py-3.5">Submitted</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Verification Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D1D] text-[#D4D4D4]">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#A3A3A3]">
                      No membership claims matching your filter.
                    </td>
                  </tr>
                ) : (
                  filteredClaims.map((c) => {
                    const physicalMatch = physicalMembers.find((pm) => pm.memberId === c.memberId);
                    return (
                      <tr key={c.claimId} className="hover:bg-[#181818] transition-colors">
                        <td className="px-5 py-4 font-mono font-bold text-white">
                          {c.memberId}
                        </td>
                        <td className="px-5 py-4 font-medium text-white">
                          <p>{c.fullName}</p>
                          <p className="text-xs text-[#8A8A8A]">{c.email}</p>
                        </td>
                        <td className="px-5 py-4 font-mono text-[#D4D4D4] tabular-nums">
                          {c.phone}
                        </td>
                        <td className="px-5 py-4 text-[#A3A3A3]">
                          {new Date(c.submittedAtIso).toLocaleString()}
                        </td>
                        <td className="px-5 py-4">
                          {c.status === 'pending' ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3A2A12] bg-[#22180A] px-2.5 py-1 text-[11px] font-semibold text-[#FBBF24]">
                              <Clock className="h-3 w-3" strokeWidth={1.75} />
                              <span>Pending</span>
                            </span>
                          ) : c.status === 'approved' ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#143820] bg-[#0A1F11] px-2.5 py-1 text-[11px] font-semibold text-[#4ADE80]">
                              <UserCheck className="h-3 w-3" strokeWidth={1.75} />
                              <span>Approved &amp; Linked</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#451417] bg-[#19090A] px-2.5 py-1 text-[11px] font-semibold text-[#FCA5A5]">
                              <XCircle className="h-3 w-3" strokeWidth={1.75} />
                              <span>Rejected</span>
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {c.status === 'pending' && canVerifyClaims ? (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={busyClaimId === c.claimId}
                                onClick={() => void handleApproveClaim(c)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#143820] border border-[#22543D] px-3 py-1.5 font-semibold text-[#4ADE80] hover:bg-[#1B4D2C] cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Approve &amp; Link</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyClaimId === c.claimId}
                                onClick={() => void handleRejectClaim(c)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#451417] border border-[#631B20] px-3 py-1.5 font-semibold text-[#FCA5A5] hover:bg-[#52171B] cursor-pointer disabled:opacity-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : c.status === 'pending' ? (
                            <span className="text-[11px] text-[#737373] italic">
                              Verification permission required
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#737373] italic">
                              {physicalMatch?.linkedUid ? 'Linked to account' : 'Reviewed'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#2A2A2A] bg-[#161616] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#262626] bg-[#121212] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A]">
                <tr>
                  <th className="px-4 py-3.5 whitespace-nowrap">Member ID</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Full Name</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Mobile</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Membership Plan</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Expiry Date</th>
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">Online Account Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222] text-[#D4D4D4]">
                {filteredPhysicalMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#8A8A8A]">
                      No physical member records found.
                    </td>
                  </tr>
                ) : (
                  filteredPhysicalMembers.map((pm) => (
                    <tr key={pm.memberId} className="hover:bg-[#1C1C1C] transition-colors">
                      <td className="px-4 py-3.5 font-semibold text-white tabular-nums whitespace-nowrap">
                        {pm.memberId}
                      </td>
                      <td className="px-4 py-3.5 min-w-[160px]">
                        <p className="font-medium text-white truncate">{pm.fullName}</p>
                        <p className="text-xs text-[#8A8A8A] truncate">{pm.email || 'No email on file'}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[#D4D4D4] tabular-nums whitespace-nowrap">
                        {pm.phone}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-semibold text-white">{pm.planName}</span>
                        <p className="text-xs text-[#8A8A8A]">{pm.durationLabel}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[#D4D4D4] tabular-nums whitespace-nowrap">
                        {pm.expiryDateIso}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {pm.linkedUid ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#143820] bg-[#0A1F11] px-2.5 py-1 text-[11px] font-semibold text-[#4ADE80] whitespace-nowrap">
                            <UserCheck className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                            <span>Linked Online</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2E2E2E] bg-[#1C1C1C] px-2.5 py-1 text-[11px] font-semibold text-[#A3A3A3] whitespace-nowrap">
                            <UserX className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                            <span>Unlinked · Offline</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Physical Member Modal */}
      <AnimatePresence>
        {addModalOpen && (
          <motion.div
            key="add-physical-backdrop"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setAddModalOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              key="add-physical-dialog"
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
              className="w-full max-w-lg rounded-2xl border border-[#2A2A2A] bg-[#161616] shadow-2xl shadow-black/75 my-auto font-sans"
            >
              <div className="flex items-center justify-between rounded-t-2xl border-b border-[#262626] bg-[#121212] px-5 py-3.5">
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  Add Physical Gym Member Record
                </h3>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  aria-label="Close"
                  className="rounded-lg p-1.5 text-[#A3A3A3] hover:text-white hover:bg-[#222222] transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <form onSubmit={handleAddPhysicalMember} className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Physical Member ID <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newMemberId}
                      onChange={(e) => setNewMemberId(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs font-medium text-white tabular-nums focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Full Name <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Mobile Number <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="+91 98250 00000"
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] tabular-nums focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="rahul@example.com"
                      className="w-full h-9 rounded-lg border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Membership Plan
                    </label>
                    <CustomSelect
                      value={newPlanName}
                      onChange={setNewPlanName}
                      ariaLabel="Select membership plan"
                      className="w-full"
                      options={[
                        { value: 'Annual Membership', label: 'Annual Membership' },
                        { value: 'Female Annual Offer', label: 'Female Annual Offer' },
                        { value: 'Monthly Membership', label: 'Monthly Membership' },
                        { value: 'Quarterly Accelerator', label: 'Quarterly Accelerator' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8A8A] mb-1.5">
                      Expiry Date <span className="text-[#EF4444]">*</span>
                    </label>
                    <CustomDatePicker
                      value={newExpiry}
                      onChange={setNewExpiry}
                      ariaLabel="Select expiry date"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-[#262626]">
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(false)}
                    className="h-9 px-4 rounded-lg border border-[#2E2E2E] bg-[#1E1E1E] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D4D4D4] hover:border-[#444444] hover:text-white transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingMember}
                    className="h-9 px-4 rounded-lg bg-[#DC2626] text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {savingMember ? 'Saving...' : 'Save Physical Member'}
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
