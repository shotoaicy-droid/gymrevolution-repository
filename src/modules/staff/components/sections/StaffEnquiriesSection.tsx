/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { MessageSquare, Plus, Search, ShieldAlert, X } from 'lucide-react';
import { EnquiryRecord, EnquiryStatus } from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffEnquiriesSectionProps extends StaffPortalSharedProps {
  onCreateEnquiry: (payload: {
    name: string;
    phone: string;
    email?: string;
    interest: string;
    message?: string;
  }) => Promise<void>;
  onUpdateEnquiry: (
    enquiryId: string,
    updates: Partial<Pick<EnquiryRecord, 'status' | 'followUpDate' | 'assignedStaffId' | 'assignedStaffName' | 'notes'>>
  ) => Promise<void>;
}

const ENQUIRY_STATUSES: { id: EnquiryStatus; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'interested', label: 'Interested' },
  { id: 'converted', label: 'Converted' },
  { id: 'closed', label: 'Closed' },
];

export const StaffEnquiriesSection: React.FC<StaffEnquiriesSectionProps> = ({
  staffPermissions,
  enquiries,
  staffRoles,
  onCreateEnquiry,
  onUpdateEnquiry,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EnquiryStatus>('all');
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [interest, setInterest] = useState('Annual Membership (₹5,999)');
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);

  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryRecord | null>(null);
  const [editStatus, setEditStatus] = useState<EnquiryStatus>('contacted');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editAssigneeId, setEditAssigneeId] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  if (!staffPermissions.viewEnquiries) {
    return (
      <div className="rounded-xl border border-[#451417] bg-[#160A0B] p-8 text-center space-y-2">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#EF3340]" />
        <h2 className="font-display text-lg font-bold uppercase text-white">Enquiries Access Restricted</h2>
        <p className="text-xs text-[#FCA5A5]">
          Only authorized reception, manager, and owner roles can manage prospect enquiries.
        </p>
      </div>
    );
  }

  const filtered = enquiries.filter((e) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      e.name.toLowerCase().includes(q) ||
      e.phone.toLowerCase().includes(q) ||
      e.interest.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || e.status === statusFilter;
    return matchesQ && matchesStatus;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setCreating(true);
    try {
      await onCreateEnquiry({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        interest,
        message: message.trim() || undefined,
      });
      setName('');
      setPhone('');
      setEmail('');
      setMessage('');
      setCreateOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const openManage = (enq: EnquiryRecord) => {
    setSelectedEnquiry(enq);
    setEditStatus(enq.status);
    setEditFollowUp(enq.followUpDate || '');
    setEditAssigneeId(enq.assignedStaffId || '');
    setEditNotes(enq.notes || '');
  };

  const handleSaveManage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry) return;
    setSaving(true);
    try {
      const staffMatch = staffRoles.find((s) => s.uid === editAssigneeId);
      await onUpdateEnquiry(selectedEnquiry.enquiryId, {
        status: editStatus,
        followUpDate: editFollowUp.trim() || undefined,
        assignedStaffId: editAssigneeId || undefined,
        assignedStaffName: staffMatch?.displayName || undefined,
        notes: editNotes.trim() || undefined,
      });
      setSelectedEnquiry(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[#EF3340]" />
              <span>Lead Pipeline &amp; Enquiries ({filtered.length})</span>
            </h2>
            <p className="text-xs text-[#8E8E8E] mt-0.5">
              Track public website submissions and front-desk walk-in enquiries through conversion.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search lead name or phone..."
                className="w-full h-9 rounded-lg border border-[#262626] bg-[#0B0B0B] pl-8 pr-3 text-xs text-white"
              />
            </div>
            {staffPermissions.manageEnquiries && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Walk-In Lead</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap gap-2 border-t border-[#1D1D1D] pt-3">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-[#E11D2E] text-white'
                : 'border border-[#262626] bg-[#161616] text-[#A3A3A3] hover:text-white'
            }`}
          >
            All ({enquiries.length})
          </button>
          {ENQUIRY_STATUSES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase cursor-pointer ${
                statusFilter === st.id
                  ? 'bg-[#E11D2E] text-white'
                  : 'border border-[#262626] bg-[#161616] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {st.label} ({enquiries.filter((e) => e.status === st.id).length})
            </button>
          ))}
        </div>
      </div>

      {/* Enquiries Table */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-10 text-center text-xs text-[#8E8E8E]">No matching enquiries found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#202020] bg-[#0B0B0B] text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                  <th className="py-3 px-4">Prospect</th>
                  <th className="py-3 px-4">Interest</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 hidden md:table-cell">Follow-Up &amp; Assignee</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D1D]">
                {filtered.map((enq) => (
                  <tr key={enq.enquiryId} className="hover:bg-[#151515]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-white">{enq.name}</p>
                      <p className="text-[11px] text-[#8E8E8E]">
                        {enq.phone} {enq.email ? `· ${enq.email}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#D4D4D4]">{enq.interest}</p>
                      {enq.message && (
                        <p className="text-[11px] text-[#7A7A7A] line-clamp-1">{enq.message}</p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          enq.status === 'converted'
                            ? 'border-[#164E35] bg-[#0B2218] text-[#6EE7B7]'
                            : enq.status === 'new'
                            ? 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]'
                            : 'border-[#2C2C2C] bg-[#161616] text-[#D4D4D4]'
                        }`}
                      >
                        {enq.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 hidden md:table-cell text-[11px] text-[#A3A3A3]">
                      <p>Follow-up: {enq.followUpDate || 'Unscheduled'}</p>
                      <p>Assigned: {enq.assignedStaffName || 'Unassigned'}</p>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {staffPermissions.manageEnquiries && (
                        <button
                          type="button"
                          onClick={() => openManage(enq)}
                          className="rounded-md border border-[#2C2C2C] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#E11D2E] cursor-pointer"
                        >
                          Manage Lead
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Walk-In Lead Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <h3 className="font-display text-lg font-bold uppercase text-white">Add Walk-In Enquiry</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-[#8E8E8E] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Interest</label>
                <input
                  type="text"
                  required
                  value={interest}
                  onChange={(e) => setInterest(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Notes / Message</label>
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="h-9 rounded-lg bg-[#E11D2E] px-4 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {creating ? 'Saving...' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Lead Modal */}
      {selectedEnquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#111111] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF3340]">MANAGE ENQUIRY</p>
                <h3 className="font-display text-lg font-bold uppercase text-white">{selectedEnquiry.name}</h3>
              </div>
              <button type="button" onClick={() => setSelectedEnquiry(null)} className="text-[#8E8E8E] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveManage} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Lead Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as EnquiryStatus)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                >
                  {ENQUIRY_STATUSES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Follow-Up Date</label>
                <input
                  type="date"
                  value={editFollowUp}
                  onChange={(e) => setEditFollowUp(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Assign Staff Member</label>
                <select
                  value={editAssigneeId}
                  onChange={(e) => setEditAssigneeId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                >
                  <option value="">Unassigned</option>
                  {staffRoles.filter((s) => s.active).map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.displayName} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Follow-Up Notes</label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Call outcome, requested batch timing, offer quoted..."
                  className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedEnquiry(null)}
                  className="h-9 rounded-lg border border-[#262626] bg-[#171717] px-4 font-semibold uppercase text-[#A3A3A3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 rounded-lg bg-[#E11D2E] px-4 font-semibold uppercase text-white hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {saving ? 'Updating...' : 'Save Updates'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
