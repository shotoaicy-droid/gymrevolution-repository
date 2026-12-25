/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Archive,
  Bell,
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  Megaphone,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import {
  acknowledgeAnnouncementClient,
  formatOpsDate,
  formatOpsDateTime,
  isAnnouncementActive,
  isAnnouncementVisibleToUser,
  saveAnnouncementClient,
  updateAnnouncementStatusClient,
  uploadOperationalAttachmentClient,
} from '../../../../lib/operationsHubService';
import {
  AnnouncementAcknowledgementRecord,
  AnnouncementAudience,
  AnnouncementRecord,
  OperationalAttachmentRef,
  StaffPortalRole,
} from '../../../../types/platform';
import { OperationalAttachmentBar } from '../../../../components/shared/OperationalAttachmentBar';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffAnnouncementsSectionProps extends StaffPortalSharedProps {
  onCreateAnnouncement: (ann: AnnouncementRecord) => void;
  onUpdateAnnouncement?: (ann: AnnouncementRecord) => void;
  onRemoveAnnouncement?: (announcementId: string) => void;
  onAddAnnouncementAck?: (ack: AnnouncementAcknowledgementRecord) => void;
}

const AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  all_staff: 'All Staff',
  staff_roles: 'Specific Staff Roles',
  selected_staff: 'Selected Staff Members',
  all_members: 'All Members',
  active_members: 'Active Members',
  member_groups: 'Selected Membership Plans',
  staff_only: 'All Staff (Legacy)',
  trainers_only: 'Trainers Only',
};

const ROLE_OPTIONS: StaffPortalRole[] = ['manager', 'receptionist', 'trainer', 'owner'];

export const StaffAnnouncementsSection: React.FC<StaffAnnouncementsSectionProps> = ({
  staffRole,
  staffPermissions,
  currentStaffUid,
  currentStaffName,
  isDemoPreview,
  announcements,
  announcementAcknowledgements = [],
  staffRoles,
  managedPlans,
  onUploadOperationalAttachment,
  onCreateAnnouncement,
  onUpdateAnnouncement,
  onRemoveAnnouncement,
  onAddAnnouncementAck,
  onSetStatus,
  onSetError,
}) => {
  const { user } = useAuth();
  const canManage = staffRole === 'owner' || staffPermissions.sendAnnouncements;

  const [filterTab, setFilterTab] = useState<'active' | 'pinned' | 'urgent' | 'unread' | 'archived'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);

  // Composer fields
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>('all_staff');
  const [targetRoles, setTargetRoles] = useState<StaffPortalRole[]>(['trainer', 'receptionist']);
  const [targetUserIds, setTargetUserIds] = useState<string[]>([]);
  const [targetPlanIds, setTargetPlanIds] = useState<string[]>([]);
  const [priority, setPriority] = useState<AnnouncementRecord['priority']>('normal');
  const [pinned, setPinned] = useState(false);
  const [requiresAcknowledgement, setRequiresAcknowledgement] = useState(true);
  const [publishDateIso, setPublishDateIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDateIso, setExpiryDateIso] = useState('');
  const [attachments, setAttachments] = useState<OperationalAttachmentRef[]>([]);

  const acksByAnnouncement = useMemo(() => {
    const map = new Map<string, AnnouncementAcknowledgementRecord[]>();
    for (const ack of announcementAcknowledgements) {
      const list = map.get(ack.announcementId) || [];
      list.push(ack);
      map.set(ack.announcementId, list);
    }
    return map;
  }, [announcementAcknowledgements]);

  const myAckedIds = useMemo(() => {
    const set = new Set<string>();
    for (const ack of announcementAcknowledgements) {
      if (ack.uid === currentStaffUid) {
        set.add(ack.announcementId);
      }
    }
    return set;
  }, [announcementAcknowledgements, currentStaffUid]);

  const visibleBase = useMemo(() => {
    return [...announcements]
      .filter((ann) =>
        isAnnouncementVisibleToUser(ann, {
          viewerType: 'staff',
          uid: currentStaffUid,
          staffRole,
          canManageAnnouncements: canManage,
        })
      )
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime();
      });
  }, [announcements, currentStaffUid, staffRole, canManage]);

  const filteredAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleBase.filter((ann) => {
      const life = isAnnouncementActive(ann);
      if (filterTab === 'active' && !life.isActive) return false;
      if (filterTab === 'pinned' && (!life.isActive || !ann.pinned)) return false;
      if (filterTab === 'urgent' && (!life.isActive || ann.priority !== 'urgent')) return false;
      if (filterTab === 'unread' && (!life.isActive || myAckedIds.has(ann.announcementId))) return false;
      if (filterTab === 'archived' && !life.isArchived && !life.isExpired && !life.isScheduled) return false;
      if (!q) return true;
      return (
        ann.title.toLowerCase().includes(q) ||
        ann.message.toLowerCase().includes(q) ||
        ann.authorName.toLowerCase().includes(q)
      );
    });
  }, [visibleBase, filterTab, searchQuery, myAckedIds]);

  const selectedAnnouncement = useMemo(() => {
    if (selectedId) {
      const exact = visibleBase.find((a) => a.announcementId === selectedId);
      if (exact) return exact;
    }
    return filteredAnnouncements[0] || visibleBase[0] || null;
  }, [selectedId, visibleBase, filteredAnnouncements]);

  const unreadActiveCount = useMemo(
    () => visibleBase.filter((a) => isAnnouncementActive(a).isActive && !myAckedIds.has(a.announcementId)).length,
    [visibleBase, myAckedIds]
  );

  const resetComposer = () => {
    setEditingId(null);
    setTitle('');
    setMessage('');
    setAudience('all_staff');
    setTargetRoles(['trainer', 'receptionist']);
    setTargetUserIds([]);
    setTargetPlanIds([]);
    setPriority('normal');
    setPinned(false);
    setRequiresAcknowledgement(true);
    setPublishDateIso(new Date().toISOString().slice(0, 10));
    setExpiryDateIso('');
    setAttachments([]);
  };

  const openEditComposer = (ann: AnnouncementRecord) => {
    setEditingId(ann.announcementId);
    setTitle(ann.title);
    setMessage(ann.message);
    setAudience(ann.audience);
    setTargetRoles(ann.targetRoles || ['trainer', 'receptionist']);
    setTargetUserIds(ann.targetUserIds || []);
    setTargetPlanIds(ann.targetPlanIds || []);
    setPriority(ann.priority || 'normal');
    setPinned(Boolean(ann.pinned));
    setRequiresAcknowledgement(ann.requiresAcknowledgement !== false);
    setPublishDateIso((ann.publishDateIso || new Date().toISOString()).slice(0, 10));
    setExpiryDateIso(ann.expiryDateIso ? ann.expiryDateIso.slice(0, 10) : '');
    setAttachments(ann.attachments || []);
    setComposerOpen(true);
  };

  const handleUploadAttachment = async (file: File) => {
    if (onUploadOperationalAttachment) {
      return onUploadOperationalAttachment(file);
    }
    return uploadOperationalAttachmentClient({ user, file });
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    if (!title.trim() || !message.trim()) {
      onSetError('Announcement title and description are required.');
      return;
    }
    if (audience === 'staff_roles' && targetRoles.length === 0) {
      onSetError('Select at least one staff role.');
      return;
    }
    if (audience === 'selected_staff' && targetUserIds.length === 0) {
      onSetError('Select at least one staff member.');
      return;
    }
    if (audience === 'member_groups' && targetPlanIds.length === 0) {
      onSetError('Select at least one membership plan group.');
      return;
    }

    setSaving(true);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const nextStatus: AnnouncementRecord['status'] =
        publishDateIso > todayIso ? 'scheduled' : 'published';

      if (user && !isDemoPreview) {
        const res = await saveAnnouncementClient({
          user,
          actorName: currentStaffName,
          announcementId: editingId || undefined,
          title: title.trim(),
          message: message.trim(),
          audience,
          targetRoles: audience === 'staff_roles' ? targetRoles : [],
          targetUserIds: audience === 'selected_staff' ? targetUserIds : [],
          targetPlanIds: audience === 'member_groups' ? targetPlanIds : [],
          priority,
          pinned,
          requiresAcknowledgement,
          attachments,
          publishDateIso,
          expiryDateIso: expiryDateIso || undefined,
          status: nextStatus,
        });
        if (!res.success || !res.announcement) {
          onSetError(res.error || 'Could not publish announcement.');
          return;
        }
        if (editingId && onUpdateAnnouncement) {
          onUpdateAnnouncement(res.announcement);
        } else {
          onCreateAnnouncement(res.announcement);
        }
        setSelectedId(res.announcement.announcementId);
      } else {
        const nowIso = new Date().toISOString();
        const existing = editingId
          ? announcements.find((a) => a.announcementId === editingId)
          : undefined;
        const record: AnnouncementRecord = {
          announcementId: editingId || `ann_${Date.now().toString(36)}`,
          title: title.trim(),
          message: message.trim(),
          audience,
          targetRoles: audience === 'staff_roles' ? targetRoles : [],
          targetUserIds: audience === 'selected_staff' ? targetUserIds : [],
          targetPlanIds: audience === 'member_groups' ? targetPlanIds : [],
          priority,
          pinned,
          requiresAcknowledgement,
          attachments,
          authorId: existing?.authorId || currentStaffUid,
          authorName: existing?.authorName || currentStaffName,
          publishDateIso,
          expiryDateIso: expiryDateIso || undefined,
          status: nextStatus,
          createdAtIso: existing?.createdAtIso || nowIso,
          updatedAtIso: nowIso,
        };
        if (editingId && onUpdateAnnouncement) {
          onUpdateAnnouncement(record);
        } else {
          onCreateAnnouncement(record);
        }
        setSelectedId(record.announcementId);
      }
      onSetStatus(editingId ? 'Announcement updated.' : 'Announcement published.');
      resetComposer();
      setComposerOpen(false);
    } catch (err: any) {
      onSetError(err?.message || 'Failed to save announcement.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusAction = async (ann: AnnouncementRecord, mode: 'archive' | 'unarchive' | 'delete') => {
    if (!canManage) return;
    try {
      if (user && !isDemoPreview) {
        const res = await updateAnnouncementStatusClient({
          user,
          announcementId: ann.announcementId,
          mode,
        });
        if (!res.success) {
          onSetError(res.error || 'Action failed.');
          return;
        }
      }
      if (mode === 'delete') {
        onRemoveAnnouncement?.(ann.announcementId);
        onSetStatus('Announcement deleted.');
      } else {
        const nextStatus = mode === 'archive' ? 'archived' : 'published';
        onUpdateAnnouncement?.({
          ...ann,
          status: nextStatus,
          updatedAtIso: new Date().toISOString(),
          ...(mode === 'archive' ? { archivedAtIso: new Date().toISOString() } : {}),
        });
        onSetStatus(mode === 'archive' ? 'Announcement archived.' : 'Announcement restored.');
      }
    } catch (err: any) {
      onSetError(err?.message || 'Unable to update announcement.');
    }
  };

  const handleAcknowledge = async (ann: AnnouncementRecord) => {
    setAckBusyId(ann.announcementId);
    try {
      if (user && !isDemoPreview) {
        const res = await acknowledgeAnnouncementClient({
          user,
          actorName: currentStaffName,
          announcementId: ann.announcementId,
        });
        if (!res.success || !res.acknowledgement) {
          onSetError(res.error || 'Could not record acknowledgement.');
          return;
        }
        onAddAnnouncementAck?.(res.acknowledgement);
      } else {
        onAddAnnouncementAck?.({
          ackId: `${ann.announcementId}_${currentStaffUid}`,
          announcementId: ann.announcementId,
          uid: currentStaffUid,
          userName: currentStaffName,
          userRole: staffRole,
          acknowledgedAtIso: new Date().toISOString(),
        });
      }
      onSetStatus('Announcement marked as read & acknowledged.');
    } catch (err: any) {
      onSetError(err?.message || 'Acknowledgement failed.');
    } finally {
      setAckBusyId(null);
    }
  };

  const selectedAcks = selectedAnnouncement
    ? acksByAnnouncement.get(selectedAnnouncement.announcementId) || []
    : [];
  const selectedIsAcked = selectedAnnouncement
    ? myAckedIds.has(selectedAnnouncement.announcementId)
    : false;
  const selectedLifecycle = selectedAnnouncement
    ? isAnnouncementActive(selectedAnnouncement)
    : null;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-[#EF4444]" />
            <span>Official Announcements</span>
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-0.5">
            Targeted club-wide, role-specific, and member notices with read acknowledgements and attachments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {unreadActiveCount > 0 && (
            <span className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/15 px-3 py-1.5 text-xs font-bold text-[#FCA5A5] tabular-nums">
              {unreadActiveCount} Unread
            </span>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => {
                if (composerOpen) {
                  resetComposer();
                  setComposerOpen(false);
                } else {
                  resetComposer();
                  setComposerOpen(true);
                }
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DC2626] px-4 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer"
            >
              {composerOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{composerOpen ? 'Close Composer' : 'New Announcement'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Owner/Manager Composer */}
      {canManage && composerOpen && (
        <form
          onSubmit={handleSaveAnnouncement}
          className="rounded-xl border border-[#DC2626]/40 bg-[#181818] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#303030] pb-3">
            <h3 className="font-display text-base font-bold uppercase text-white">
              {editingId ? 'Edit Announcement' : 'Create & Publish Announcement'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetComposer();
                setComposerOpen(false);
              }}
              className="text-xs text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Announcement Title *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend Maintenance Schedule & Studio Floor Timings"
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Target Audience
              </label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              >
                <option value="all_staff">All Staff</option>
                <option value="staff_roles">Specific Staff Roles</option>
                <option value="selected_staff">Selected Staff Members</option>
                <option value="all_members">All Members</option>
                <option value="active_members">Active Members Only</option>
                <option value="member_groups">Selected Membership Plan Groups</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Urgency & Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as AnnouncementRecord['priority'])}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              >
                <option value="normal">Normal Notice</option>
                <option value="important">Important Notice</option>
                <option value="urgent">Urgent Alert</option>
              </select>
            </div>

            {audience === 'staff_roles' && (
              <div className="md:col-span-2 rounded-lg border border-[#303030] bg-[#101010] p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Select Staff Roles
                </p>
                <div className="flex flex-wrap gap-2">
                  {ROLE_OPTIONS.map((roleOpt) => {
                    const checked = targetRoles.includes(roleOpt);
                    return (
                      <label
                        key={roleOpt}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${
                          checked
                            ? 'border-[#DC2626] bg-[#221212] text-white'
                            : 'border-[#303030] bg-[#181818] text-[#A3A3A3]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTargetRoles((prev) =>
                              prev.includes(roleOpt)
                                ? prev.filter((r) => r !== roleOpt)
                                : [...prev, roleOpt]
                            )
                          }
                        />
                        <span className="capitalize">{roleOpt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {audience === 'selected_staff' && (
              <div className="md:col-span-2 rounded-lg border border-[#303030] bg-[#101010] p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Select Staff Recipients ({targetUserIds.length} selected)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                  {staffRoles
                    .filter((s) => s.active !== false)
                    .map((s) => {
                      const checked = targetUserIds.includes(s.uid);
                      return (
                        <label
                          key={s.uid}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer ${
                            checked
                              ? 'border-[#DC2626] bg-[#221212] text-white'
                              : 'border-[#303030] bg-[#181818] text-[#A3A3A3]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setTargetUserIds((prev) =>
                                prev.includes(s.uid)
                                  ? prev.filter((u) => u !== s.uid)
                                  : [...prev, s.uid]
                              )
                            }
                          />
                          <span className="truncate">{s.displayName}</span>
                          <span className="ml-auto text-[10px] uppercase text-[#737373]">{s.role}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            )}

            {audience === 'member_groups' && (
              <div className="md:col-span-2 rounded-lg border border-[#303030] bg-[#101010] p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Select Membership Plan Groups
                </p>
                <div className="flex flex-wrap gap-2">
                  {managedPlans.map((plan) => {
                    const checked = targetPlanIds.includes(plan.planId);
                    return (
                      <label
                        key={plan.planId}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${
                          checked
                            ? 'border-[#DC2626] bg-[#221212] text-white'
                            : 'border-[#303030] bg-[#181818] text-[#A3A3A3]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTargetPlanIds((prev) =>
                              prev.includes(plan.planId)
                                ? prev.filter((id) => id !== plan.planId)
                                : [...prev, plan.planId]
                            )
                          }
                        />
                        <span>{plan.tierName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Publish Date
              </label>
              <input
                type="date"
                value={publishDateIso}
                onChange={(e) => setPublishDateIso(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={expiryDateIso}
                min={publishDateIso}
                onChange={(e) => setExpiryDateIso(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2 flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-[#E5E5E5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                />
                <span>Pin important announcement to top</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-[#E5E5E5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={requiresAcknowledgement}
                  onChange={(e) => setRequiresAcknowledgement(e.target.checked)}
                />
                <span>Track read &amp; acknowledgement confirmation</span>
              </label>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B8B8B8] mb-1.5">
                Announcement Description *
              </label>
              <textarea
                rows={4}
                required
                maxLength={4000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write clear instructions, timings, policy updates, or operational guidance..."
                className="w-full rounded-lg border border-[#303030] bg-[#101010] p-3 text-xs text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <OperationalAttachmentBar
                attachments={attachments}
                editable
                label="Images or Documents"
                onUploadFile={handleUploadAttachment}
                onChangeAttachments={setAttachments}
                onError={onSetError}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#303030]">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#DC2626] px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Announcement'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs & Search */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'active', label: 'Active' },
              { id: 'pinned', label: 'Pinned' },
              { id: 'urgent', label: 'Urgent' },
              { id: 'unread', label: `Unread (${unreadActiveCount})` },
              { id: 'archived', label: 'Archived / Past' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                filterTab === tab.id
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-[#303030] bg-[#101010] text-[#A3A3A3] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#A3A3A3]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search announcements..."
            className="w-full h-9 rounded-lg border border-[#303030] bg-[#101010] pl-9 pr-3 text-xs text-white placeholder:text-[#737373] focus:border-[#DC2626] focus:outline-none"
          />
        </div>
      </div>

      {/* Two-panel Master/Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] overflow-hidden">
          <div className="border-b border-[#303030] px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3]">
              Notices ({filteredAnnouncements.length})
            </span>
          </div>
          {filteredAnnouncements.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Bell className="h-7 w-7 text-[#525252] mx-auto" />
              <p className="text-xs font-semibold text-white">No announcements in this view</p>
            </div>
          ) : (
            <div className="divide-y divide-[#262626] max-h-[620px] overflow-y-auto">
              {filteredAnnouncements.map((ann) => {
                const isSelected = selectedAnnouncement?.announcementId === ann.announcementId;
                const isAcked = myAckedIds.has(ann.announcementId);
                const ackCount = (acksByAnnouncement.get(ann.announcementId) || []).length;
                return (
                  <button
                    key={ann.announcementId}
                    type="button"
                    onClick={() => setSelectedId(ann.announcementId)}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#221212] border-l-2 border-l-[#DC2626]' : 'hover:bg-[#202020]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {ann.pinned && <Pin className="h-3.5 w-3.5 text-[#FBBF24] shrink-0" />}
                        <p className="text-sm font-semibold text-white truncate">{ann.title}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          ann.priority === 'urgent'
                            ? 'border-[#DC2626] bg-[#DC2626]/20 text-[#FCA5A5]'
                            : ann.priority === 'important'
                            ? 'border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]'
                            : 'border-[#303030] bg-[#101010] text-[#A3A3A3]'
                        }`}
                      >
                        {ann.priority}
                      </span>
                    </div>
                    <p className="text-xs text-[#A3A3A3] line-clamp-2">{ann.message}</p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[#8C8C8C]">
                      <span>{AUDIENCE_LABELS[ann.audience] || ann.audience}</span>
                      <span>&middot;</span>
                      <span className="tabular-nums">{formatOpsDate(ann.publishDateIso || ann.createdAtIso)}</span>
                      {isAcked ? (
                        <span className="ml-auto text-[#34D399] font-semibold uppercase">Acknowledged</span>
                      ) : (
                        <span className="ml-auto text-[#FCA5A5] font-semibold uppercase">Unread</span>
                      )}
                      {canManage && ackCount > 0 && (
                        <span className="text-[#A3A3A3] tabular-nums">({ackCount} reads)</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Announcement Detail */}
        <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-5">
          {!selectedAnnouncement ? (
            <div className="py-12 text-center space-y-2">
              <Megaphone className="h-8 w-8 text-[#525252] mx-auto" />
              <p className="text-sm font-semibold text-white">Select an announcement to view details</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="border-b border-[#303030] pb-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        selectedAnnouncement.priority === 'urgent'
                          ? 'border-[#DC2626] bg-[#DC2626]/20 text-[#FCA5A5]'
                          : selectedAnnouncement.priority === 'important'
                          ? 'border-[#78350F] bg-[#451A03]/50 text-[#FBBF24]'
                          : 'border-[#303030] bg-[#101010] text-[#D4D4D4]'
                      }`}
                    >
                      {selectedAnnouncement.priority}
                    </span>
                    {selectedAnnouncement.pinned && (
                      <span className="inline-flex items-center gap-1 rounded border border-[#78350F] bg-[#451A03]/40 px-2 py-0.5 text-[10px] font-bold uppercase text-[#FBBF24]">
                        <Pin className="h-3 w-3" /> Pinned
                      </span>
                    )}
                    {selectedLifecycle?.isArchived && (
                      <span className="rounded border border-[#303030] bg-[#101010] px-2 py-0.5 text-[10px] font-bold uppercase text-[#A3A3A3]">
                        Archived
                      </span>
                    )}
                    {selectedLifecycle?.isExpired && (
                      <span className="rounded border border-[#5C1A20] bg-[#210B0D] px-2 py-0.5 text-[10px] font-bold uppercase text-[#FCA5A5]">
                        Expired
                      </span>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditComposer(selectedAnnouncement)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-[11px] font-semibold text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleStatusAction(
                            selectedAnnouncement,
                            selectedAnnouncement.status === 'archived' ? 'unarchive' : 'archive'
                          )
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#303030] bg-[#101010] px-2.5 text-[11px] font-semibold text-[#D4D4D4] hover:border-[#DC2626] hover:text-white cursor-pointer"
                      >
                        {selectedAnnouncement.status === 'archived' ? (
                          <>
                            <RotateCcw className="h-3 w-3" /> Restore
                          </>
                        ) : (
                          <>
                            <Archive className="h-3 w-3" /> Archive
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusAction(selectedAnnouncement, 'delete')}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#451417] bg-[#19090A] px-2.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#DC2626] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  )}
                </div>

                <h3 className="font-display text-xl font-bold uppercase text-white">
                  {selectedAnnouncement.title}
                </h3>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A3A3A3]">
                  <span>
                    Audience:{' '}
                    <strong className="text-white">
                      {AUDIENCE_LABELS[selectedAnnouncement.audience] || selectedAnnouncement.audience}
                    </strong>
                  </span>
                  <span>
                    By: <strong className="text-[#D4D4D4]">{selectedAnnouncement.authorName}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3.5 w-3.5" />
                    Publish: {formatOpsDate(selectedAnnouncement.publishDateIso || selectedAnnouncement.createdAtIso)}
                  </span>
                  {selectedAnnouncement.expiryDateIso && (
                    <span className="tabular-nums text-[#FBBF24]">
                      Expires: {formatOpsDate(selectedAnnouncement.expiryDateIso)}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-[#303030] bg-[#101010] p-4 text-xs text-[#E5E5E5] leading-relaxed whitespace-pre-line">
                {selectedAnnouncement.message}
              </div>

              <OperationalAttachmentBar
                attachments={selectedAnnouncement.attachments || []}
                editable={false}
                label="Attached Media & Documents"
                onError={onSetError}
              />

              {/* Acknowledgement Action */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#303030] bg-[#121212] p-3.5">
                <div className="text-xs">
                  {selectedIsAcked ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#34D399]">
                      <CheckCircle2 className="h-4 w-4" /> You have read and acknowledged this announcement.
                    </span>
                  ) : (
                    <span className="text-[#D4D4D4]">
                      Confirm once you have read this official announcement.
                    </span>
                  )}
                </div>
                {!selectedIsAcked && (
                  <button
                    type="button"
                    disabled={ackBusyId === selectedAnnouncement.announcementId}
                    onClick={() => handleAcknowledge(selectedAnnouncement)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {ackBusyId === selectedAnnouncement.announcementId
                        ? 'Recording...'
                        : 'Mark as Read & Acknowledge'}
                    </span>
                  </button>
                )}
              </div>

              {/* Management Acknowledgement Tracking */}
              {canManage && (
                <div className="space-y-2 border-t border-[#303030] pt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3] flex items-center gap-1.5">
                      <Eye className="h-3.5 w-3.5 text-[#EF4444]" />
                      <span>Read &amp; Acknowledgement Tracker ({selectedAcks.length})</span>
                    </h4>
                    <Users className="h-3.5 w-3.5 text-[#737373]" />
                  </div>
                  {selectedAcks.length === 0 ? (
                    <p className="text-xs text-[#737373]">No staff or member acknowledgements recorded yet.</p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto rounded-lg border border-[#303030] divide-y divide-[#262626]">
                      {selectedAcks.map((ack) => (
                        <div
                          key={ack.ackId}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-[#101010]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-white truncate">{ack.userName}</span>
                            <span className="rounded border border-[#303030] px-1.5 py-0.5 text-[10px] uppercase text-[#A3A3A3]">
                              {ack.userRole}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#8C8C8C] tabular-nums shrink-0">
                            {formatOpsDateTime(ack.acknowledgedAtIso)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
