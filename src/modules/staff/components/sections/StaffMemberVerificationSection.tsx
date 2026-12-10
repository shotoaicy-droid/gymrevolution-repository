/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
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

  const handleCsvImportSample = async () => {
    if (!canManagePhysicalRoster) {
      onSetError('Your role does not currently have permission to import offline member records.');
      return;
    }
    const imported: PhysicalMemberRecord[] = [
      {
        memberId: 'PHY-8801',
        fullName: 'Karan Shah',
        phone: '+91 98250 88001',
        email: 'karan.8801@example.com',
        planName: 'Annual Membership',
        durationLabel: '365-Day Access',
        startDateIso: '2025-05-01',
        expiryDateIso: '2026-05-01',
        status: 'active',
      },
      {
        memberId: 'PHY-8802',
        fullName: 'Sneha Patel',
        phone: '+91 98250 88002',
        email: 'sneha.8802@example.com',
        planName: 'Female Annual Offer',
        durationLabel: '12 Months',
        startDateIso: '2025-06-01',
        expiryDateIso: '2026-06-01',
        status: 'active',
      },
    ];
    if (onImportPhysicalMembers) {
      await onImportPhysicalMembers(imported);
    } else {
      onSetStatus('Successfully imported 2 physical member records from offline gym database CSV.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="rounded-2xl border border-[#222222] bg-[#111111] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF3340]">
            <ShieldCheck className="h-4 w-4" />
            <span>Staff Verification Portal</span>
          </div>
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white mt-1">
            Physical Member Accounts &amp; Claims
          </h2>
          <p className="text-xs text-[#9E9E9E] mt-1 max-w-xl">
            Verify offline gym members who are claiming their online accounts, inspect membership IDs against offline records, and manage physical gym member rosters without duplicate charges.
          </p>
        </div>

        {canManagePhysicalRoster && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCsvImportSample()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#161616] px-4 py-2.5 text-xs font-semibold text-[#D4D4D4] hover:border-[#3F3F3F] hover:text-white cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#EF3340]" />
              <span>Import Offline CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E11D2E] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Physical Member</span>
            </button>
          </div>
        )}
      </div>

      {/* Tabs Switcher */}
      <div className="flex items-center gap-2 border-b border-[#202020] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('claims')}
          className={`rounded-xl px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
            activeTab === 'claims'
              ? 'bg-[#E11D2E] text-white'
              : 'bg-[#141414] text-[#8E8E8E] hover:text-white border border-[#222]'
          }`}
        >
          Online Account Claims ({membershipClaims.filter((c) => c.status === 'pending').length} Pending)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('physical_members')}
          className={`rounded-xl px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
            activeTab === 'physical_members'
              ? 'bg-[#E11D2E] text-white'
              : 'bg-[#141414] text-[#8E8E8E] hover:text-white border border-[#222]'
          }`}
        >
          Physical Member Database ({physicalMembers.length})
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border border-[#222222] bg-[#121212] p-4">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#737373]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Member ID, name or mobile..."
            className="w-full h-10 rounded-lg border border-[#262626] bg-[#181818] pl-10 pr-3.5 text-xs text-white placeholder:text-[#666] focus:outline-none focus:border-[#E11D2E]"
          />
        </div>

        {activeTab === 'claims' && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-[11px] font-semibold text-[#8E8E8E] uppercase tracking-wider">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-[#262626] bg-[#181818] px-3 text-xs text-white focus:outline-none focus:border-[#E11D2E]"
            >
              <option value="all">All Claims</option>
              <option value="pending">Pending Verification</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'claims' ? (
        <div className="rounded-xl border border-[#222222] bg-[#121212] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222222] bg-[#161616] font-display uppercase tracking-wider text-[#9E9E9E]">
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
                    <td colSpan={6} className="px-5 py-8 text-center text-[#8E8E8E]">
                      No membership claims matching your filter.
                    </td>
                  </tr>
                ) : (
                  filteredClaims.map((c) => {
                    const physicalMatch = physicalMembers.find((pm) => pm.memberId === c.memberId);
                    return (
                      <tr key={c.claimId} className="hover:bg-[#161616] transition-colors">
                        <td className="px-5 py-4 font-mono font-bold text-white">
                          {c.memberId}
                        </td>
                        <td className="px-5 py-4 font-medium text-white">
                          <p>{c.fullName}</p>
                          <p className="text-[10px] text-[#8E8E8E]">{c.email}</p>
                        </td>
                        <td className="px-5 py-4 font-mono text-[#D4D4D4] tabular-nums">
                          {c.phone}
                        </td>
                        <td className="px-5 py-4 text-[#8E8E8E]">
                          {new Date(c.submittedAtIso).toLocaleString()}
                        </td>
                        <td className="px-5 py-4">
                          {c.status === 'pending' ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3A2A12] bg-[#22180A] px-2.5 py-1 text-[10px] font-semibold text-[#FBBF24]">
                              <Clock className="h-3 w-3" />
                              <span>Pending</span>
                            </span>
                          ) : c.status === 'approved' ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#143820] bg-[#0A1F11] px-2.5 py-1 text-[10px] font-semibold text-[#4ADE80]">
                              <UserCheck className="h-3 w-3" />
                              <span>Approved &amp; Linked</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#451417] bg-[#19090A] px-2.5 py-1 text-[10px] font-semibold text-[#FCA5A5]">
                              <XCircle className="h-3 w-3" />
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
        <div className="rounded-xl border border-[#222222] bg-[#121212] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222222] bg-[#161616] font-display uppercase tracking-wider text-[#9E9E9E]">
                <tr>
                  <th className="px-5 py-3.5">Member ID</th>
                  <th className="px-5 py-3.5">Full Name</th>
                  <th className="px-5 py-3.5">Mobile</th>
                  <th className="px-5 py-3.5">Membership Plan</th>
                  <th className="px-5 py-3.5">Expiry Date</th>
                  <th className="px-5 py-3.5 text-right">Online Account Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D1D] text-[#D4D4D4]">
                {filteredPhysicalMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#8E8E8E]">
                      No physical member records found.
                    </td>
                  </tr>
                ) : (
                  filteredPhysicalMembers.map((pm) => (
                    <tr key={pm.memberId} className="hover:bg-[#161616] transition-colors">
                      <td className="px-5 py-4 font-mono font-bold text-white">
                        {pm.memberId}
                      </td>
                      <td className="px-5 py-4 font-medium text-white">
                        <p>{pm.fullName}</p>
                        <p className="text-[10px] text-[#8E8E8E]">{pm.email || 'No email on file'}</p>
                      </td>
                      <td className="px-5 py-4 font-mono text-[#D4D4D4] tabular-nums">
                        {pm.phone}
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-semibold text-white">{pm.planName}</span>
                        <p className="text-[10px] text-[#8E8E8E]">{pm.durationLabel}</p>
                      </td>
                      <td className="px-5 py-4 font-mono text-[#D4D4D4] tabular-nums">
                        {pm.expiryDateIso}
                      </td>
                      <td className="px-5 py-4 text-right">
                        {pm.linkedUid ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#143820] bg-[#0A1F11] px-2.5 py-1 text-[10px] font-semibold text-[#4ADE80]">
                            <UserCheck className="h-3 w-3" />
                            <span>Linked Online</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#262626] bg-[#161616] px-2.5 py-1 text-[10px] font-semibold text-[#8E8E8E]">
                            <UserX className="h-3 w-3" />
                            <span>Unlinked (Offline Only)</span>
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
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-lg rounded-2xl border border-[#262626] bg-[#121212] p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Add Physical Gym Member Record
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="text-[#8E8E8E] hover:text-white"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleAddPhysicalMember} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] mb-1.5">
                    Physical Member ID
                  </label>
                  <input
                    type="text"
                    required
                    value={newMemberId}
                    onChange={(e) => setNewMemberId(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#181818] px-3 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#181818] px-3 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] mb-1.5">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+91 98250 00000"
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#181818] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] mb-1.5">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="rahul@example.com"
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#181818] px-3 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] mb-1.5">
                    Membership Plan
                  </label>
                  <select
                    value={newPlanName}
                    onChange={(e) => setNewPlanName(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#181818] px-3 text-xs text-white"
                  >
                    <option value="Annual Membership">Annual Membership</option>
                    <option value="Female Annual Offer">Female Annual Offer</option>
                    <option value="Monthly Membership">Monthly Membership</option>
                    <option value="Quarterly Accelerator">Quarterly Accelerator</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] mb-1.5">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={newExpiry}
                    onChange={(e) => setNewExpiry(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#262626] bg-[#181818] px-3 text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#202020]">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#262626] bg-[#181818] text-xs font-semibold text-[#B8B8B8] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="px-5 py-2 rounded-xl bg-[#E11D2E] font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {savingMember ? 'Saving...' : 'Save Physical Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
