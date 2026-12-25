/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Megaphone, Send, Trash2 } from 'lucide-react';
import { CustomDatePicker } from '../../../../components/ui/CustomDatePicker';
import { CustomSelect } from '../../../../components/ui/CustomSelect';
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
    <div className="space-y-5">
      <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-1">
        <h2 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
          <span>Club Communication &amp; Announcements</span>
        </h2>
        <p className="text-xs text-[#A3A3A3]">
          Broadcast operational updates, timetable notices, or team alerts to targeted audiences.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Compose Announcement */}
        {staffPermissions.sendAnnouncements && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4 h-fit text-xs"
          >
            <h3 className="text-[15px] font-semibold tracking-tight text-white">
              Compose Announcement
            </h3>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Title <span className="text-[#EF4444]">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sunday Steam Maintenance Schedule"
                className="w-full h-9 rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                  Audience
                </label>
                <CustomSelect
                  value={audience}
                  onChange={(val) => setAudience(val as AnnouncementRecord['audience'])}
                  ariaLabel="Announcement audience"
                  options={[
                    { value: 'all_members', label: 'All Members' },
                    { value: 'active_members', label: 'Active Members' },
                    { value: 'staff_only', label: 'Staff Only' },
                    { value: 'trainers_only', label: 'Trainers Only' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                  Priority
                </label>
                <CustomSelect
                  value={priority}
                  onChange={(val) => setPriority(val as AnnouncementRecord['priority'])}
                  ariaLabel="Announcement priority"
                  align="right"
                  options={[
                    { value: 'normal', label: 'Normal' },
                    { value: 'important', label: 'Important' },
                    { value: 'urgent', label: 'Urgent' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Effective Date
              </label>
              <CustomDatePicker
                value={publishDateIso}
                onChange={setPublishDateIso}
                placeholder="Select date"
                ariaLabel="Effective date"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Message <span className="text-[#EF4444]">*</span>
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a concise, clear club announcement..."
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#101010] px-3 py-2 text-xs text-white placeholder:text-[#6B6B6B] focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{busy ? 'Publishing...' : 'Publish Announcement'}</span>
            </button>
          </form>
        )}

        {/* History Feed */}
        <div
          className={`${
            staffPermissions.sendAnnouncements ? 'lg:col-span-7' : 'lg:col-span-12'
          } rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4`}
        >
          <h3 className="text-[15px] font-semibold tracking-tight text-white">
            Published Announcements ({announcements.length})
          </h3>

          {announcements.length === 0 ? (
            <p className="text-xs text-[#737373]">No announcements broadcast yet.</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((ann) => (
                <div
                  key={ann.announcementId}
                  className="rounded-lg border border-[#262626] bg-[#121212] p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                          ann.priority === 'urgent'
                            ? 'border-[#5C1A20] bg-[#1C0A0C] text-[#FCA5A5]'
                            : ann.priority === 'important'
                            ? 'border-[#4B3714] bg-[#1B1306] text-[#FCD34D]'
                            : 'border-[#262626] bg-[#181818] text-[#D4D4D4]'
                        }`}
                      >
                        {ann.priority}
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#737373]">
                        {ann.audience.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[#A3A3A3] tabular-nums">
                        {ann.publishDateIso}
                      </span>
                      {staffPermissions.sendAnnouncements && (
                        <button
                          type="button"
                          onClick={() => void onDeleteAnnouncement(ann.announcementId)}
                          className="text-[#A3A3A3] hover:text-[#FCA5A5] cursor-pointer"
                          title="Delete announcement"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  </div>
                  <h4 className="text-[15px] font-semibold tracking-tight text-white">{ann.title}</h4>
                  <p className="text-[#C4C4C4] leading-relaxed whitespace-pre-line">{ann.message}</p>
                  <p className="text-xs text-[#737373]">Posted by {ann.authorName}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
