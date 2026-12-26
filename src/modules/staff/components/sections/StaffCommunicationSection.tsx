/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
  const shouldReduceMotion = useReducedMotion();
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

  const canSend = staffPermissions.sendAnnouncements;

  return (
    <div className="space-y-6">
      {/* Compact 2-Line Composer (Flat, No Boxy Layout) */}
      {canSend && (
        <form onSubmit={handleSubmit} className="space-y-3 border-b border-[#242424] pb-6 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 min-w-0">
              <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Title <span className="text-[#EF4444]">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sunday Steam Maintenance Schedule"
                className="w-full h-9 rounded-lg border border-[#262626] bg-[#141414] px-3 text-xs text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2 min-w-0">
              <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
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

            <div className="md:col-span-2 min-w-0">
              <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Priority
              </label>
              <CustomSelect
                value={priority}
                onChange={(val) => setPriority(val as AnnouncementRecord['priority'])}
                ariaLabel="Announcement priority"
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'important', label: 'Important' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
              />
            </div>

            <div className="md:col-span-3 min-w-0">
              <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Effective Date
              </label>
              <CustomDatePicker
                value={publishDateIso}
                onChange={setPublishDateIso}
                placeholder="Select date"
                ariaLabel="Effective date"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A3A3A3] mb-1.5">
                Message <span className="text-[#EF4444]">*</span>
              </label>
              <textarea
                rows={2}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a concise, clear club announcement..."
                className="w-full resize-none rounded-lg border border-[#262626] bg-[#141414] px-3 py-2 text-xs leading-relaxed text-white placeholder:text-[#666666] focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto h-9 shrink-0 inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{busy ? 'Publishing...' : 'Publish Announcement'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Full-Width Published Announcements Feed (Flat Hairline List) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold tracking-tight text-white flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>Published Announcements</span>
          </h3>
          <span className="text-[11px] font-medium text-[#737373] tabular-nums">
            {announcements.length} Published
          </span>
        </div>

        {announcements.length === 0 ? (
          <div className="border-t border-b border-[#242424] py-10 text-center">
            <Megaphone className="h-6 w-6 text-[#404040] mx-auto mb-2" strokeWidth={1.75} />
            <p className="text-xs font-medium text-[#A3A3A3]">No announcements published yet.</p>
            <p className="text-[11px] text-[#737373] mt-0.5">
              Messages you publish will appear here in chronological order.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#242424] border-t border-b border-[#242424]">
              <AnimatePresence initial={false}>
                {announcements.map((ann) => {
                  const priorityColor =
                    ann.priority === 'urgent'
                      ? 'text-[#FCA5A5]'
                      : ann.priority === 'important'
                      ? 'text-amber-300'
                      : 'text-[#8A8A8A]';
                  const dotColor =
                    ann.priority === 'urgent'
                      ? 'bg-[#EF4444]'
                      : ann.priority === 'important'
                      ? 'bg-amber-400'
                      : 'bg-[#525252]';

                  return (
                    <motion.article
                      key={ann.announcementId}
                      layout
                      initial={
                        shouldReduceMotion
                          ? { opacity: 1 }
                          : { opacity: 0, y: -6 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={
                        shouldReduceMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: -6 }
                      }
                      transition={{
                        duration: shouldReduceMotion ? 0 : 0.2,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="group py-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h4 className="text-[14px] font-semibold tracking-tight text-white truncate">
                            {ann.title}
                          </h4>
                          <span className={`inline-flex items-center gap-1 rounded border border-[#262626] bg-[#141414] px-1.5 py-0.5 text-[10px] font-medium capitalize ${priorityColor}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                            {ann.priority}
                          </span>
                          <span className="rounded border border-[#262626] bg-[#141414] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[#A3A3A3]">
                            {ann.audience.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] text-[#737373] tabular-nums">
                            {ann.publishDateIso} &middot; {ann.authorName}
                          </span>
                          {canSend && (
                            <button
                              type="button"
                              onClick={() => void onDeleteAnnouncement(ann.announcementId)}
                              className="p-1 rounded-md text-[#737373] hover:text-[#FCA5A5] hover:bg-[#222222] transition-colors cursor-pointer"
                              title="Delete announcement"
                              aria-label={`Delete ${ann.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-[#C4C4C4] leading-relaxed whitespace-pre-line">
                        {ann.message}
                      </p>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>
    </div>
  );
};
