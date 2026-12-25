/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Inbox,
  LifeBuoy,
  Save,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
import { SharedSupportTicketRecord } from '../../../../lib/notifications';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffSupportInboxPanelProps extends StaffPortalSharedProps {
  onUpdateTicket: (
    ticket: SharedSupportTicketRecord,
    nextStatus: SharedSupportTicketRecord['status'],
    staffResponse: string
  ) => Promise<boolean>;
}

const TICKET_STATUS_OPTIONS: SharedSupportTicketRecord['status'][] = [
  'Open',
  'In Progress',
  'Resolved',
];

function getStatusBadgeClass(status: SharedSupportTicketRecord['status']): string {
  if (status === 'Resolved') {
    return 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399]';
  }
  if (status === 'In Progress') {
    return 'border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]';
  }
  return 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]';
}

function formatTicketDate(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const StaffSupportInboxPanel: React.FC<StaffSupportInboxPanelProps> = ({
  staffRole,
  staffPermissions,
  supportTickets = [],
  members = [],
  onUpdateTicket,
}) => {
  // Exact match to firestore.rules:2593-2621
  const canReadTickets =
    staffRole !== 'trainer' &&
    (staffRole === 'owner' || staffPermissions.viewMembers || staffRole === 'receptionist');
  const canUpdateTickets =
    staffRole !== 'trainer' &&
    (staffRole === 'owner' || staffPermissions.editMembers || staffRole === 'receptionist');

  const shouldReduceMotion = useReducedMotion();
  const [statusFilter, setStatusFilter] = useState<'all' | SharedSupportTicketRecord['status']>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<SharedSupportTicketRecord['status']>('Open');
  const [draftResponse, setDraftResponse] = useState('');
  const [saving, setSaving] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const memberByUid = useMemo(() => {
    const map = new Map<string, (typeof members)[number]>();
    members.forEach((m) => map.set(m.uid, m));
    return map;
  }, [members]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return supportTickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.memberName.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [supportTickets, statusFilter, searchQuery]);

  const selectedTicket = useMemo(() => {
    if (selectedTicketId) {
      const found = supportTickets.find((t) => t.ticketId === selectedTicketId);
      if (found) return found;
    }
    return filteredTickets[0] || null;
  }, [selectedTicketId, supportTickets, filteredTickets]);

  const selectTicket = (ticket: SharedSupportTicketRecord) => {
    setSelectedTicketId(ticket.ticketId);
    setDraftStatus(ticket.status);
    setDraftResponse(ticket.staffResponse || '');
    setMobileDetailOpen(true);
  };

  // Sync draft when the selected ticket changes externally or on first load
  React.useEffect(() => {
    if (selectedTicket) {
      setDraftStatus(selectedTicket.status);
      setDraftResponse(selectedTicket.staffResponse || '');
    }
  }, [selectedTicket?.ticketId, selectedTicket?.status, selectedTicket?.staffResponse]);

  if (!canReadTickets) {
    return (
      <div className="rounded-xl border border-[#451417] bg-[#19090A] p-8 text-center space-y-2">
        <ShieldAlert className="h-7 w-7 text-[#EF4444] mx-auto" strokeWidth={1.75} />
        <h3 className="text-[15px] font-semibold tracking-tight text-white">
          Support Inbox Restricted
        </h3>
        <p className="text-xs text-[#FCA5A5] max-w-md mx-auto">
          Your current role and permissions do not allow access to member support tickets.
        </p>
      </div>
    );
  }

  const counts = {
    all: supportTickets.length,
    Open: supportTickets.filter((t) => t.status === 'Open').length,
    'In Progress': supportTickets.filter((t) => t.status === 'In Progress').length,
    Resolved: supportTickets.filter((t) => t.status === 'Resolved').length,
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !canUpdateTickets) return;
    setSaving(true);
    try {
      await onUpdateTicket(selectedTicket, draftStatus, draftResponse.trim().slice(0, 2000));
    } finally {
      setSaving(false);
    }
  };

  const linkedMember = selectedTicket ? memberByUid.get(selectedTicket.uid) : undefined;
  const hasChanges =
    Boolean(selectedTicket) &&
    (draftStatus !== selectedTicket?.status ||
      draftResponse.trim() !== (selectedTicket?.staffResponse || '').trim());

  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Support Inbox</span>
          </h2>
          <p className="text-xs text-[#A3A3A3]">
            Review member support tickets, update ticket status, and send a direct staff response.
          </p>
        </div>
        {!canUpdateTickets && (
          <span className="inline-flex items-center rounded-lg border border-[#262626] bg-[#121212] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3]">
            Read-Only Access
          </span>
        )}
      </div>

      {/* Filters & Search */}
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Ticket status filter"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#262626] bg-[#101010] p-1"
        >
          {(['all', ...TICKET_STATUS_OPTIONS] as const).map((status) => {
            const active = statusFilter === status;
            const label = status === 'all' ? 'All' : status;
            return (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(status)}
                className={`relative rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/70 ${
                  active ? 'text-white' : 'text-[#A3A3A3] hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="support-inbox-status-pill"
                    className="absolute inset-0 bg-[#DC2626]"
                    style={{ borderRadius: 6 }}
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }
                    }
                  />
                )}
                <span className="relative z-10">
                  {label} ({counts[status]})
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#737373]" strokeWidth={1.75} />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search subject or member..."
            className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] pl-8 pr-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
          />
        </div>
      </div>

      {/* Two-panel desktop layout / List-to-detail mobile layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Ticket List */}
        <div
          className={`lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] overflow-hidden ${
            mobileDetailOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="border-b border-[#303030] px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3]">
              Tickets ({filteredTickets.length})
            </span>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Inbox className="h-7 w-7 text-[#525252] mx-auto" />
              <p className="text-xs font-semibold text-white">No tickets match this filter</p>
              <p className="text-[11px] text-[#A3A3A3]">
                {supportTickets.length === 0
                  ? 'Member support requests will appear here automatically.'
                  : 'Try switching status filters or clearing your search.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#262626] max-h-[600px] overflow-y-auto">
              {filteredTickets.map((ticket) => {
                const isSelected = selectedTicket?.ticketId === ticket.ticketId;
                return (
                  <button
                    key={ticket.ticketId}
                    type="button"
                    onClick={() => selectTicket(ticket)}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#221212] border-l-2 border-l-[#DC2626]' : 'hover:bg-[#202020]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white line-clamp-1">
                        {ticket.subject}
                      </p>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${getStatusBadgeClass(
                          ticket.status
                        )}`}
                      >
                        {ticket.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#A3A3A3]">
                      <span className="font-medium text-[#D4D4D4]">{ticket.memberName}</span>
                      <span>&middot;</span>
                      <span>{ticket.category}</span>
                      <span>&middot;</span>
                      <span className="tabular-nums">{formatTicketDate(ticket.createdAtIso)}</span>
                    </div>
                    <p className="text-xs text-[#8C8C8C] line-clamp-2">{ticket.description}</p>
                    {ticket.staffResponse && (
                      <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#34D399]">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Response saved</span>
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Ticket Detail & Single Response Panel */}
        <div
          className={`lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-5 ${
            mobileDetailOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {!selectedTicket ? (
            <div className="py-12 text-center space-y-2">
              <LifeBuoy className="h-8 w-8 text-[#525252] mx-auto" />
              <p className="text-sm font-semibold text-white">Select a ticket to inspect</p>
              <p className="text-xs text-[#A3A3A3]">
                Choose a member request from the list to view details and reply.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                className="lg:hidden inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#A3A3A3] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Tickets</span>
              </button>

              <div className="space-y-2 border-b border-[#303030] pb-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <span className="inline-block rounded border border-[#303030] bg-[#101010] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#D4D4D4]">
                      {selectedTicket.category}
                    </span>
                    <h3 className="text-[15px] font-semibold tracking-tight text-white">
                      {selectedTicket.subject}
                    </h3>
                  </div>
                  <span
                    className={`rounded border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${getStatusBadgeClass(
                      selectedTicket.status
                    )}`}
                  >
                    {selectedTicket.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A3A3A3]">
                  <span>
                    Member:{' '}
                    <strong className="text-white">{selectedTicket.memberName}</strong>
                  </span>
                  {linkedMember?.email && <span>{linkedMember.email}</span>}
                  {linkedMember?.phone && <span>{linkedMember.phone}</span>}
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    {formatTicketDate(selectedTicket.createdAtIso)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Member Message
                </p>
                <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 text-xs text-[#E5E5E5] leading-relaxed whitespace-pre-line">
                  {selectedTicket.description}
                </div>
              </div>

              {selectedTicket.staffResponse && !canUpdateTickets && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#34D399]">
                    Saved Staff Response
                  </p>
                  <div className="rounded-lg border border-[#065F46] bg-[#064E3B]/20 p-4 text-xs text-[#E5E5E5] leading-relaxed whitespace-pre-line">
                    {selectedTicket.staffResponse}
                  </div>
                </div>
              )}

              {canUpdateTickets && (
                <form onSubmit={handleSave} className="space-y-4 border-t border-[#303030] pt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="support-ticket-status"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5"
                      >
                        Ticket Status
                      </label>
                      <CustomSelect
                        id="support-ticket-status"
                        value={draftStatus}
                        onChange={(val) =>
                          setDraftStatus(val as SharedSupportTicketRecord['status'])
                        }
                        ariaLabel="Ticket status"
                        options={TICKET_STATUS_OPTIONS.map((opt) => ({
                          value: opt,
                          label: opt,
                        }))}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="support-ticket-response"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8]"
                      >
                        Staff Response
                      </label>
                      <span className="text-[10px] font-mono text-[#737373] tabular-nums">
                        {draftResponse.length}/2000
                      </span>
                    </div>
                    <textarea
                      id="support-ticket-response"
                      rows={5}
                      maxLength={2000}
                      value={draftResponse}
                      onChange={(e) => setDraftResponse(e.target.value)}
                      placeholder="Write a clear response for this member..."
                      className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-xs text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#737373]">
                      Updates status and single response directly in supportTickets.
                    </span>
                    <button
                      type="submit"
                      disabled={saving || !hasChanges}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{saving ? 'Saving...' : 'Save Response'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
