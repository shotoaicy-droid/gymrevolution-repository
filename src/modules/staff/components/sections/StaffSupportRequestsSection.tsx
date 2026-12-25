/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  History,
  Inbox,
  LifeBuoy,
  Lock,
  MessageSquarePlus,
  Plus,
  Save,
  Search,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import { SharedSupportTicketRecord } from '../../../../lib/notifications';
import {
  canStaffViewRequest,
  formatOpsDate,
  formatOpsDateTime,
  getAllowedRequestStatuses,
  MEMBER_REQUEST_CATEGORIES,
  STAFF_REQUEST_CATEGORIES,
  submitOperationalRequestClient,
  updateOperationalRequestClient,
  uploadOperationalAttachmentClient,
} from '../../../../lib/operationsHubService';
import {
  OperationalAttachmentRef,
  SupportRequestHistoryRecord,
  SupportRequestStatus,
} from '../../../../types/platform';
import { OperationalAttachmentBar } from '../../../../components/shared/OperationalAttachmentBar';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffSupportRequestsSectionProps extends StaffPortalSharedProps {
  onUpsertSupportTicket?: (
    ticket: SharedSupportTicketRecord,
    history?: SupportRequestHistoryRecord
  ) => void;
}

const STATUS_BADGE: Record<string, string> = {
  Submitted: 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]',
  Open: 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]',
  'Pending Review': 'border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]',
  'Under Review': 'border-[#1E3A8A] bg-[#172554]/50 text-[#93C5FD]',
  'In Progress': 'border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]',
  Approved: 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399]',
  Resolved: 'border-[#065F46] bg-[#064E3B]/50 text-[#34D399]',
  Closed: 'border-[#303030] bg-[#101010] text-[#A3A3A3]',
  Rejected: 'border-[#DC2626] bg-[#DC2626]/20 text-[#FCA5A5]',
};

export const StaffSupportRequestsSection: React.FC<StaffSupportRequestsSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  isDemoPreview,
  staffRoles,
  members = [],
  supportTickets = [],
  supportRequestHistory = [],
  onUploadOperationalAttachment,
  onUpsertSupportTicket,
  onSetStatus,
  onSetError,
}) => {
  const { user } = useAuth();
  const isOwnerOrRequestManager =
    staffRole === 'owner' || staffPermissions.manageSupportRequests;
  const canViewMemberTickets =
    isOwnerOrRequestManager || staffRole === 'receptionist' || staffPermissions.viewMembers;

  const [scopeTab, setScopeTab] = useState<'all' | 'mine' | 'assigned' | 'staff' | 'member'>(
    isOwnerOrRequestManager ? 'all' : canViewMemberTickets ? 'all' : 'mine'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | SupportRequestStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  // Staff New Request Composer
  const [composerOpen, setComposerOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newCategory, setNewCategory] = useState<string>(STAFF_REQUEST_CATEGORIES[0]);
  const [newDescription, setNewDescription] = useState('');
  const [newAttachments, setNewAttachments] = useState<OperationalAttachmentRef[]>([]);
  const [submittingNew, setSubmittingNew] = useState(false);

  // Management Action Draft
  const [draftStatus, setDraftStatus] = useState<SupportRequestStatus>('Submitted');
  const [draftResponse, setDraftResponse] = useState('');
  const [draftInternalNotes, setDraftInternalNotes] = useState('');
  const [draftDecisionReason, setDraftDecisionReason] = useState('');
  const [draftAssigneeUid, setDraftAssigneeUid] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  // Requester Clarification Follow-up Draft
  const [followUpText, setFollowUpText] = useState('');
  const [followUpAttachments, setFollowUpAttachments] = useState<OperationalAttachmentRef[]>([]);

  const visibleRequests = useMemo(() => {
    return supportTickets
      .filter((t) =>
        canStaffViewRequest(t, {
          uid: currentStaffUid,
          staffRole,
          staffPermissions,
        })
      )
      .sort((a, b) => new Date(b.updatedAtIso || b.createdAtIso).getTime() - new Date(a.updatedAtIso || a.createdAtIso).getTime());
  }, [supportTickets, currentStaffUid, staffRole, staffPermissions]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleRequests.filter((t) => {
      const reqType = t.requesterType === 'staff' ? 'staff' : 'member';
      if (scopeTab === 'mine' && t.uid !== currentStaffUid) return false;
      if (scopeTab === 'assigned' && t.assignedToUid !== currentStaffUid) return false;
      if (scopeTab === 'staff' && reqType !== 'staff') return false;
      if (scopeTab === 'member' && reqType !== 'member') return false;

      if (statusFilter === 'active') {
        if (['Resolved', 'Closed', 'Approved', 'Rejected'].includes(t.status)) return false;
      } else if (statusFilter !== 'all' && t.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;

      if (!q) return true;
      return (
        t.ticketId.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.memberName.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [visibleRequests, scopeTab, currentStaffUid, statusFilter, categoryFilter, searchQuery]);

  const selectedRequest = useMemo(() => {
    if (selectedTicketId) {
      const exact = visibleRequests.find((t) => t.ticketId === selectedTicketId);
      if (exact) return exact;
    }
    return filteredRequests[0] || null;
  }, [selectedTicketId, visibleRequests, filteredRequests]);

  React.useEffect(() => {
    if (selectedRequest) {
      setDraftStatus(selectedRequest.status);
      setDraftResponse(selectedRequest.staffResponse || '');
      setDraftInternalNotes(selectedRequest.internalNotes || '');
      setDraftDecisionReason(selectedRequest.decisionReason || '');
      setDraftAssigneeUid(selectedRequest.assignedToUid || '');
      setFollowUpText('');
      setFollowUpAttachments(selectedRequest.attachments || []);
    }
  }, [selectedRequest?.ticketId, selectedRequest?.status, selectedRequest?.staffResponse, selectedRequest?.assignedToUid]);

  const memberByUid = useMemo(() => {
    const map = new Map<string, (typeof members)[number]>();
    members.forEach((m) => map.set(m.uid, m));
    return map;
  }, [members]);

  const activeStaff = useMemo(() => staffRoles.filter((s) => s.active !== false), [staffRoles]);

  const selectedHistory = useMemo(() => {
    if (!selectedRequest) return [];
    return supportRequestHistory
      .filter((h) => h.requestId === selectedRequest.ticketId)
      .sort((a, b) => new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime());
  }, [selectedRequest, supportRequestHistory]);

  const handleUploadAttachment = async (file: File) => {
    if (onUploadOperationalAttachment) return onUploadOperationalAttachment(file);
    return uploadOperationalAttachmentClient({ user, file });
  };

  const handleSubmitNewRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newDescription.trim()) {
      onSetError('Request title and description are required.');
      return;
    }
    setSubmittingNew(true);
    try {
      if (user && !isDemoPreview) {
        const res = await submitOperationalRequestClient({
          user,
          requesterName: currentStaffName,
          subject: newSubject.trim(),
          category: newCategory,
          description: newDescription.trim(),
          attachments: newAttachments,
        });
        if (!res.success || !res.ticket) {
          onSetError(res.error || 'Could not submit request.');
          return;
        }
        onUpsertSupportTicket?.(res.ticket, res.history);
        setSelectedTicketId(res.ticket.ticketId);
      } else {
        const nowIso = new Date().toISOString();
        const ticketId = `req_${Date.now().toString(36)}`;
        const ticket: SharedSupportTicketRecord = {
          ticketId,
          uid: currentStaffUid,
          memberName: currentStaffName,
          requesterType: 'staff',
          requesterRole: staffRole,
          subject: newSubject.trim(),
          category: newCategory as SharedSupportTicketRecord['category'],
          description: newDescription.trim(),
          status: 'Submitted',
          attachments: newAttachments,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };
        const history: SupportRequestHistoryRecord = {
          historyId: `rhist_${Date.now().toString(36)}`,
          requestId: ticketId,
          requesterUid: currentStaffUid,
          requesterType: 'staff',
          action: 'submitted',
          actorUid: currentStaffUid,
          actorName: currentStaffName,
          actorRole: staffRole,
          nextStatus: 'Submitted',
          note: `${newCategory} submitted`,
          timestampIso: nowIso,
        };
        onUpsertSupportTicket?.(ticket, history);
        setSelectedTicketId(ticketId);
      }
      setNewSubject('');
      setNewDescription('');
      setNewAttachments([]);
      setComposerOpen(false);
      onSetStatus('Formal request submitted and management notified.');
    } catch (err: any) {
      onSetError(err?.message || 'Submission failed.');
    } finally {
      setSubmittingNew(false);
    }
  };

  const selectedReqType: 'member' | 'staff' =
    selectedRequest?.requesterType === 'staff' ? 'staff' : 'member';
  const canManageSelected =
    Boolean(selectedRequest) &&
    (isOwnerOrRequestManager ||
      selectedRequest?.assignedToUid === currentStaffUid ||
      (staffRole === 'receptionist' && selectedReqType === 'member'));
  const isSelectedRequesterOnly =
    Boolean(selectedRequest) && !canManageSelected && selectedRequest?.uid === currentStaffUid;

  const handleSaveManagementUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !canManageSelected) return;
    if (draftStatus === 'Rejected' && !draftDecisionReason.trim()) {
      onSetError('Please provide a clear reason when rejecting a request.');
      return;
    }

    const assignedStaff = activeStaff.find((s) => s.uid === draftAssigneeUid);
    setSavingUpdate(true);
    try {
      if (user && !isDemoPreview) {
        const res = await updateOperationalRequestClient({
          user,
          actorName: currentStaffName,
          ticketId: selectedRequest.ticketId,
          status: draftStatus,
          staffResponse: draftResponse.trim(),
          internalNotes: isOwnerOrRequestManager ? draftInternalNotes.trim() : undefined,
          decisionReason: draftDecisionReason.trim(),
          assignedToUid: isOwnerOrRequestManager ? draftAssigneeUid : undefined,
          assignedToName: isOwnerOrRequestManager ? assignedStaff?.displayName || '' : undefined,
        });
        if (!res.success || !res.ticket) {
          onSetError(res.error || 'Failed to update request.');
          return;
        }
        onUpsertSupportTicket?.(res.ticket, res.history);
      } else {
        const nowIso = new Date().toISOString();
        const updated: SharedSupportTicketRecord = {
          ...selectedRequest,
          status: draftStatus,
          staffResponse: draftResponse.trim(),
          ...(isOwnerOrRequestManager ? { internalNotes: draftInternalNotes.trim() } : {}),
          decisionReason: draftDecisionReason.trim() || selectedRequest.decisionReason,
          ...(isOwnerOrRequestManager
            ? {
                assignedToUid: draftAssigneeUid || undefined,
                assignedToName: assignedStaff?.displayName || undefined,
              }
            : {}),
          updatedAtIso: nowIso,
        };
        const history: SupportRequestHistoryRecord = {
          historyId: `rhist_${Date.now().toString(36)}`,
          requestId: selectedRequest.ticketId,
          requesterUid: selectedRequest.uid,
          requesterType: selectedReqType,
          assignedToUid: updated.assignedToUid,
          action:
            draftStatus === 'Approved'
              ? 'approved'
              : draftStatus === 'Rejected'
              ? 'rejected'
              : draftStatus === 'Resolved'
              ? 'resolved'
              : 'status_updated',
          actorUid: currentStaffUid,
          actorName: currentStaffName,
          actorRole: staffRole,
          previousStatus: selectedRequest.status,
          nextStatus: draftStatus,
          note: draftDecisionReason.trim() || `Status updated to ${draftStatus}`,
          timestampIso: nowIso,
        };
        onUpsertSupportTicket?.(updated, history);
      }
      onSetStatus('Request updated and history logged.');
    } catch (err: any) {
      onSetError(err?.message || 'Update failed.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleRequesterClarification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !isSelectedRequesterOnly) return;
    if (!followUpText.trim() && followUpAttachments.length === (selectedRequest.attachments || []).length) {
      onSetError('Add a clarification message or upload a new file.');
      return;
    }
    setSavingUpdate(true);
    try {
      if (user && !isDemoPreview) {
        const res = await updateOperationalRequestClient({
          user,
          actorName: currentStaffName,
          ticketId: selectedRequest.ticketId,
          additionalNote: followUpText.trim(),
          attachments: followUpAttachments,
        });
        if (!res.success || !res.ticket) {
          onSetError(res.error || 'Could not add follow-up.');
          return;
        }
        onUpsertSupportTicket?.(res.ticket, res.history);
      } else {
        const nowIso = new Date().toISOString();
        const combinedNote = selectedRequest.additionalNote
          ? `${selectedRequest.additionalNote}\n[${nowIso.slice(0, 10)}] ${followUpText.trim()}`
          : followUpText.trim();
        onUpsertSupportTicket?.(
          {
            ...selectedRequest,
            additionalNote: combinedNote,
            attachments: followUpAttachments,
            updatedAtIso: nowIso,
          },
          {
            historyId: `rhist_${Date.now().toString(36)}`,
            requestId: selectedRequest.ticketId,
            requesterUid: selectedRequest.uid,
            requesterType: selectedReqType,
            action: 'clarification_added',
            actorUid: currentStaffUid,
            actorName: currentStaffName,
            actorRole: staffRole,
            previousStatus: selectedRequest.status,
            nextStatus: selectedRequest.status,
            note: followUpText.trim() || 'Added supporting attachments.',
            timestampIso: nowIso,
          }
        );
      }
      setFollowUpText('');
      onSetStatus('Clarification added to request.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const openNeedsAttentionCount = useMemo(
    () =>
      visibleRequests.filter(
        (t) => !['Resolved', 'Closed', 'Approved', 'Rejected'].includes(t.status)
      ).length,
    [visibleRequests]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-[#EF4444]" />
            <span>Support and Requests</span>
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-0.5">
            Structured formal workflow for staff operational/HR requests and member support tickets with approvals, assignments, and audit trails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {openNeedsAttentionCount > 0 && (
            <span className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/15 px-3 py-1.5 text-xs font-bold text-[#FCA5A5] tabular-nums">
              {openNeedsAttentionCount} Active
            </span>
          )}
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DC2626] px-4 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
          >
            {composerOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{composerOpen ? 'Close Form' : 'Submit Staff Request'}</span>
          </button>
        </div>
      </div>

      {/* Staff Formal Request Composer */}
      {composerOpen && (
        <form
          onSubmit={handleSubmitNewRequest}
          className="rounded-xl border border-[#DC2626]/40 bg-[#181818] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#303030] pb-3">
            <h3 className="font-display text-base font-bold uppercase text-white">
              Submit Formal Staff Request
            </h3>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="text-xs text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Request Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="e.g. Casual Leave Request (Saturday) / Cable Machine Pin Repair"
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Request Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              >
                {STAFF_REQUEST_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Details &amp; Justification *
              </label>
              <textarea
                rows={4}
                required
                maxLength={3000}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Include dates, affected equipment/shift, or full context required for approval or repair..."
                className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <OperationalAttachmentBar
                attachments={newAttachments}
                editable
                label="Supporting Photos or Documents"
                onUploadFile={handleUploadAttachment}
                onChangeAttachments={setNewAttachments}
                onError={onSetError}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[#303030]">
            <button
              type="submit"
              disabled={submittingNew}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submittingNew ? 'Submitting...' : 'Submit Request'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filters & Search */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All Visible (${visibleRequests.length})` },
                { id: 'mine', label: 'My Requests' },
                { id: 'assigned', label: 'Assigned to Me' },
                ...(isOwnerOrRequestManager ? [{ id: 'staff', label: 'Staff Requests' } as const] : []),
                ...(canViewMemberTickets ? [{ id: 'member', label: 'Member Support' } as const] : []),
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScopeTab(tab.id)}
                className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                  scopeTab === tab.id
                    ? 'bg-[#DC2626] text-white'
                    : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-xs text-white focus:border-[#DC2626] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Needs Attention / Active</option>
              <option value="Submitted">Submitted</option>
              <option value="Pending Review">Pending Review</option>
              <option value="Under Review">Under Review</option>
              <option value="In Progress">In Progress</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Resolved">Resolved</option>
              <option value="Closed">Closed</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-xs text-white focus:border-[#DC2626] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {STAFF_REQUEST_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  Staff: {c}
                </option>
              ))}
              {MEMBER_REQUEST_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  Member: {c}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-52">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#A3A3A3]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, subject, name..."
                className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] pl-9 pr-3 text-xs text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Master-Detail View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] overflow-hidden">
          <div className="border-b border-[#303030] px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3]">
              Requests ({filteredRequests.length})
            </span>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Inbox className="h-7 w-7 text-[#525252] mx-auto" />
              <p className="text-xs font-semibold text-white">No requests match this filter</p>
            </div>
          ) : (
            <div className="divide-y divide-[#262626] max-h-[640px] overflow-y-auto">
              {filteredRequests.map((ticket) => {
                const isSelected = selectedRequest?.ticketId === ticket.ticketId;
                const reqType = ticket.requesterType === 'staff' ? 'Staff' : 'Member';
                return (
                  <button
                    key={ticket.ticketId}
                    type="button"
                    onClick={() => setSelectedTicketId(ticket.ticketId)}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#221212] border-l-2 border-l-[#DC2626]' : 'hover:bg-[#202020]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white line-clamp-1">{ticket.subject}</p>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          STATUS_BADGE[ticket.status] || STATUS_BADGE.Submitted
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#A3A3A3]">
                      <span className="font-mono text-[#737373]">#{ticket.ticketId.slice(-6)}</span>
                      <span className="rounded border border-[#303030] bg-[#101010] px-1.5 py-0.5 uppercase font-semibold text-[#D4D4D4]">
                        {reqType}
                      </span>
                      <span className="font-medium text-white">{ticket.memberName}</span>
                      <span>&middot;</span>
                      <span>{ticket.category}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#8C8C8C]">
                      <span className="truncate">
                        {ticket.assignedToName ? `Assigned: ${ticket.assignedToName}` : 'Unassigned'}
                      </span>
                      <span className="tabular-nums shrink-0">{formatOpsDate(ticket.createdAtIso)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Detail Panel */}
        <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-5">
          {!selectedRequest ? (
            <div className="py-12 text-center space-y-2">
              <LifeBuoy className="h-8 w-8 text-[#525252] mx-auto" />
              <p className="text-sm font-semibold text-white">Select a request to inspect</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-2 border-b border-[#303030] pb-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono rounded border border-[#303030] bg-[#101010] px-2 py-0.5 text-[10px] text-[#A3A3A3]">
                      ID: {selectedRequest.ticketId}
                    </span>
                    <span className="rounded border border-[#303030] bg-[#101010] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#D4D4D4]">
                      {selectedRequest.category}
                    </span>
                    <span className="rounded border border-[#303030] bg-[#101010] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#93C5FD]">
                      {selectedReqType === 'staff'
                        ? `Staff${selectedRequest.requesterRole ? ` (${selectedRequest.requesterRole})` : ''}`
                        : 'Member'}
                    </span>
                  </div>
                  <span
                    className={`rounded border px-2.5 py-1 text-[11px] font-bold uppercase ${
                      STATUS_BADGE[selectedRequest.status] || STATUS_BADGE.Submitted
                    }`}
                  >
                    {selectedRequest.status}
                  </span>
                </div>

                <h3 className="font-display text-xl font-bold uppercase text-white">
                  {selectedRequest.subject}
                </h3>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A3A3A3]">
                  <span>
                    Requester: <strong className="text-white">{selectedRequest.memberName}</strong>
                  </span>
                  {selectedReqType === 'member' && memberByUid.get(selectedRequest.uid)?.phone && (
                    <span>{memberByUid.get(selectedRequest.uid)?.phone}</span>
                  )}
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    Submitted {formatOpsDateTime(selectedRequest.createdAtIso)}
                  </span>
                  {selectedRequest.assignedToName && (
                    <span className="text-[#34D399]">
                      Handler: <strong>{selectedRequest.assignedToName}</strong>
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Request Description
                </p>
                <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 text-xs text-[#E5E5E5] leading-relaxed whitespace-pre-line">
                  {selectedRequest.description}
                </div>
              </div>

              {selectedRequest.additionalNote && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#93C5FD]">
                    Requester Follow-Up Clarifications
                  </p>
                  <div className="rounded-lg border border-[#1E3A8A]/50 bg-[#172554]/20 p-3 text-xs text-[#E5E5E5] whitespace-pre-line">
                    {selectedRequest.additionalNote}
                  </div>
                </div>
              )}

              <OperationalAttachmentBar
                attachments={selectedRequest.attachments || []}
                editable={false}
                label="Submitted Files"
                onError={onSetError}
              />

              {selectedRequest.decisionReason && (
                <div className="rounded-lg border border-[#303030] bg-[#121212] p-3 text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#FBBF24] mb-1">
                    Official Decision Reason
                  </p>
                  <p className="text-[#E5E5E5]">{selectedRequest.decisionReason}</p>
                </div>
              )}

              {!canManageSelected && selectedRequest.staffResponse && (
                <div className="rounded-lg border border-[#065F46] bg-[#064E3B]/20 p-4 text-xs text-[#E5E5E5] whitespace-pre-line">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#34D399] mb-1 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Official Response
                  </p>
                  {selectedRequest.staffResponse}
                </div>
              )}

              {/* Requester Follow-up Action when viewing own open request */}
              {isSelectedRequesterOnly &&
                !['Resolved', 'Closed', 'Rejected', 'Approved'].includes(selectedRequest.status) && (
                  <form
                    onSubmit={handleRequesterClarification}
                    className="space-y-3 border-t border-[#303030] pt-4"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                      <MessageSquarePlus className="h-3.5 w-3.5 text-[#EF4444]" />
                      <span>Add Follow-Up Clarification</span>
                    </p>
                    <textarea
                      rows={2}
                      maxLength={1500}
                      value={followUpText}
                      onChange={(e) => setFollowUpText(e.target.value)}
                      placeholder="Add extra dates, clarifying details, or proof..."
                      className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                    />
                    <OperationalAttachmentBar
                      attachments={followUpAttachments}
                      editable
                      label="Attach Supporting Evidence"
                      onUploadFile={handleUploadAttachment}
                      onChangeAttachments={setFollowUpAttachments}
                      onError={onSetError}
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingUpdate}
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#DC2626] px-4 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{savingUpdate ? 'Sending...' : 'Send Update'}</span>
                      </button>
                    </div>
                  </form>
                )}

              {/* Management Action Form */}
              {canManageSelected && (
                <form
                  onSubmit={handleSaveManagementUpdate}
                  className="space-y-4 border-t border-[#303030] pt-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                        Update Status
                      </label>
                      <select
                        value={draftStatus}
                        onChange={(e) => setDraftStatus(e.target.value as SupportRequestStatus)}
                        className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                      >
                        {getAllowedRequestStatuses(selectedRequest.category, selectedReqType).map(
                          (opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    {isOwnerOrRequestManager && (
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                          Assign Handler
                        </label>
                        <select
                          value={draftAssigneeUid}
                          onChange={(e) => setDraftAssigneeUid(e.target.value)}
                          className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                        >
                          <option value="">Unassigned</option>
                          {activeStaff.map((s) => (
                            <option key={s.uid} value={s.uid}>
                              {s.displayName} ({s.role})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {(draftStatus === 'Approved' ||
                    draftStatus === 'Rejected' ||
                    selectedRequest.decisionReason) && (
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                        Decision Reason {draftStatus === 'Rejected' ? '*' : '(Optional)'}
                      </label>
                      <input
                        type="text"
                        required={draftStatus === 'Rejected'}
                        maxLength={1000}
                        value={draftDecisionReason}
                        onChange={(e) => setDraftDecisionReason(e.target.value)}
                        placeholder={
                          draftStatus === 'Rejected'
                            ? 'Required explanation for rejection...'
                            : 'Optional approval note...'
                        }
                        className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                      Response to Requester
                    </label>
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={draftResponse}
                      onChange={(e) => setDraftResponse(e.target.value)}
                      placeholder="Write a formal update visible to the requester..."
                      className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  {isOwnerOrRequestManager && (
                    <div>
                      <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FBBF24] mb-1.5">
                        <Lock className="h-3 w-3" />
                        <span>Internal Management Notes (Hidden from Requester)</span>
                      </label>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={draftInternalNotes}
                        onChange={(e) => setDraftInternalNotes(e.target.value)}
                        placeholder="Private management coordination or HR audit notes..."
                        className="w-full rounded-lg border border-[#78350F]/60 bg-[#101010] p-3 text-xs text-white focus:border-[#FBBF24] focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingUpdate}
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{savingUpdate ? 'Saving...' : 'Save Decision & Response'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Chronological History Log */}
              <div className="space-y-2 border-t border-[#303030] pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3] flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-[#EF4444]" />
                  <span>Request Audit Trail ({selectedHistory.length})</span>
                </h4>
                {selectedHistory.length === 0 ? (
                  <p className="text-xs text-[#737373]">No audit events recorded yet.</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {selectedHistory.map((h) => (
                      <div
                        key={h.historyId}
                        className="rounded-lg border border-[#262626] bg-[#101010] px-3 py-2 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            {h.actorName}{' '}
                            <span className="text-[10px] font-normal uppercase text-[#8C8C8C]">
                              ({h.action.replace('_', ' ')})
                            </span>
                          </span>
                          <span className="text-[10px] text-[#737373] tabular-nums">
                            {formatOpsDateTime(h.timestampIso)}
                          </span>
                        </div>
                        {h.note && <p className="text-[11px] text-[#A3A3A3]">{h.note}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
