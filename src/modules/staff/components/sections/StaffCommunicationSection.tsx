/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Megaphone, Plus, Send, Trash2 } from 'lucide-react';
import { AnnouncementRecord } from '../../../../types/platform';
import { StaffPortalSharedProps } from '../../types/staffPortal';

interface StaffCommunicationSectionProps extends StaffPortalSharedProps {
  onCreateAnnouncement: (ann: Omit<AnnouncementRecord, 'announcementId'>) => Promise<void>;
  onDeleteAnnouncement: (announcementId: string) => Promise<void>;
}

export const StaffCommunicationSection: React.FC<StaffCommunicationSectionProps> = ({
  currentStaffUid,
  currentStaffName,
  staffPermissions,
  announcements,
  onCreateAnnouncement,
  onDeleteAnnouncement,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<AnnouncementRecord['audience']>('all_members');
  const [priority, setPriority] = useState<AnnouncementRecord['priority']>('normal');
  const [publishDateIso, setPublishDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setBusy(true);
    try {
      await onCreateAnnouncement({
        title: title.trim().slice(0, 140),
        message: message.trim().slice(0, 2000),
        audience,
        priority,
        authorId: currentStaffUid || 'staff_preview',
        authorName: currentStaffName.slice(0, 80),
        publishDateIso,
        status: 'published',
        createdAtIso: new Date().toISOString(),
      });
      setTitle('');
      setMessage('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5">
        <h2 className="font-display text-xl font-bold uppercase text-white flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-[#EF3340]" />
          <span>Club Communication &amp; Announcements</span>
        </h2>
        <p className="text-xs text-[#8E8E8E] mt-0.5">
          Broadcast operational updates, timetable notices, or team alerts to targeted audiences.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Compose Announcement */}
        {staffPermissions.sendAnnouncements && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4 h-fit text-xs"
          >
            <h3 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#EF3340]" />
              <span>Compose Announcement</span>
            </h3>

            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sunday Steam Maintenance Schedule"
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Audience</label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as AnnouncementRecord['audience'])}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                >
                  <option value="all_members">All Members</option>
                  <option value="active_members">Active Members</option>
                  <option value="staff_only">Staff Only</option>
                  <option value="trainers_only">Trainers Only</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as AnnouncementRecord['priority'])}
                  className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
                >
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Effective Date</label>
              <input
                type="date"
                value={publishDateIso}
                onChange={(e) => setPublishDateIso(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-white"
              />
            </div>

            <div>
              <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a concise, clear club announcement..."
                className="w-full rounded-lg border border-[#262626] bg-[#0B0B0B] p-3 text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#E11D2E] font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busy ? 'Publishing...' : 'Publish Announcement'}</span>
            </button>
          </form>
        )}

        {/* History Feed */}
        <div
          className={`${
            staffPermissions.sendAnnouncements ? 'lg:col-span-7' : 'lg:col-span-12'
          } rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4`}
        >
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Published Announcements ({announcements.length})
          </h3>

          {announcements.length === 0 ? (
            <p className="text-xs text-[#8E8E8E]">No announcements broadcast yet.</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((ann) => (
                <div
                  key={ann.announcementId}
                  className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          ann.priority === 'urgent'
                            ? 'border-[#5C1A20] bg-[#210B0D] text-[#FCA5A5]'
                            : ann.priority === 'important'
                            ? 'border-[#593D10] bg-[#211808] text-[#FCD34D]'
                            : 'border-[#2C2C2C] bg-[#161616] text-[#D4D4D4]'
                        }`}
                      >
                        {ann.priority}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
                        {ann.audience.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[11px] text-[#7A7A7A] tabular-nums">
                        {ann.publishDateIso}
                      </span>
                      {staffPermissions.sendAnnouncements && (
                        <button
                          type="button"
                          onClick={() => void onDeleteAnnouncement(ann.announcementId)}
                          className="text-[#8E8E8E] hover:text-[#EF3340] cursor-pointer"
                          title="Delete announcement"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <h4 className="font-display text-base font-bold uppercase text-white">{ann.title}</h4>
                  <p className="text-[#C4C4C4] leading-relaxed whitespace-pre-line">{ann.message}</p>
                  <p className="text-[11px] text-[#7A7A7A]">Posted by {ann.authorName}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
