/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { AlertTriangle, ArrowRight, ClipboardList, Megaphone, Pin } from 'lucide-react';
import {
  computeTaskDeadlineState,
  formatOpsDate,
  isAnnouncementActive,
  isAnnouncementVisibleToUser,
} from '../../../../lib/operationsHubService';
import {
  AnnouncementAcknowledgementRecord,
  AnnouncementRecord,
  StaffPermissionSet,
  StaffPortalRole,
  StaffPortalSection,
  StaffTaskRecord,
} from '../../../../types/platform';

interface AnnouncementSummaryWidgetProps {
  announcements: AnnouncementRecord[];
  acknowledgements?: AnnouncementAcknowledgementRecord[];
  currentUid: string;
  staffRole?: StaffPortalRole;
  viewerType: 'staff' | 'member';
  memberStatus?: string;
  memberPlanId?: string;
  canManageAnnouncements?: boolean;
  onOpenAnnouncements: () => void;
}

export const AnnouncementSummaryWidget: React.FC<AnnouncementSummaryWidgetProps> = ({
  announcements,
  acknowledgements = [],
  currentUid,
  staffRole,
  viewerType,
  memberStatus,
  memberPlanId,
  canManageAnnouncements = false,
  onOpenAnnouncements,
}) => {
  const { unreadCount, highlighted } = useMemo(() => {
    const ackedIds = new Set(
      acknowledgements.filter((a) => a.uid === currentUid).map((a) => a.announcementId)
    );
    const activeVisible = announcements
      .filter((ann) => {
        if (!isAnnouncementActive(ann).isActive) return false;
        return isAnnouncementVisibleToUser(ann, {
          viewerType,
          uid: currentUid,
          staffRole,
          memberStatus,
          memberPlanId,
          canManageAnnouncements: false,
        });
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        if (a.priority === 'urgent' && b.priority !== 'urgent') return -1;
        if (b.priority === 'urgent' && a.priority !== 'urgent') return 1;
        return new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime();
      });

    return {
      unreadCount: activeVisible.filter((a) => !ackedIds.has(a.announcementId)).length,
      highlighted: activeVisible.slice(0, 3),
    };
  }, [
    announcements,
    acknowledgements,
    currentUid,
    viewerType,
    staffRole,
    memberStatus,
    memberPlanId,
    canManageAnnouncements,
  ]);

  return (
    <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Megaphone className="h-4 w-4 text-[#EF4444] shrink-0" />
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white truncate">
            Announcements
          </h3>
          {unreadCount > 0 && (
            <span className="rounded border border-[#DC2626]/40 bg-[#DC2626]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FCA5A5] tabular-nums shrink-0">
              {unreadCount} unread
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onOpenAnnouncements}
          className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#EF4444] hover:text-white cursor-pointer shrink-0"
        >
          <span>View All</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      {highlighted.length === 0 ? (
        <p className="text-xs text-[#8C8C8C]">No active pinned or urgent announcements right now.</p>
      ) : (
        <div className="space-y-2">
          {highlighted.map((ann) => (
            <button
              key={ann.announcementId}
              type="button"
              onClick={onOpenAnnouncements}
              className="w-full text-left rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 hover:border-[#DC2626]/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {ann.pinned && <Pin className="h-3 w-3 text-[#FBBF24] shrink-0" />}
                  <span className="text-xs font-semibold text-white truncate">{ann.title}</span>
                </div>
                {ann.priority !== 'normal' && (
                  <span
                    className={`text-[10px] font-bold uppercase shrink-0 ${
                      ann.priority === 'urgent' ? 'text-[#FCA5A5]' : 'text-[#FBBF24]'
                    }`}
                  >
                    {ann.priority}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#A3A3A3] line-clamp-1 mt-0.5">{ann.message}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface TasksOverviewWidgetProps {
  staffTasks: StaffTaskRecord[];
  staffRole: StaffPortalRole;
  staffPermissions: StaffPermissionSet;
  currentStaffUid: string;
  onNavigateSection: (section: StaffPortalSection) => void;
}

export const TasksOverviewWidget: React.FC<TasksOverviewWidgetProps> = ({
  staffTasks,
  staffRole,
  staffPermissions,
  currentStaffUid,
  onNavigateSection,
}) => {
  const isManagement = staffRole === 'owner' || staffPermissions.manageTasks;

  const stats = useMemo(() => {
    const relevant = isManagement
      ? staffTasks
      : staffTasks.filter((t) => t.assigneeUids.includes(currentStaffUid));

    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    let overdue = 0;
    const priorityList: StaffTaskRecord[] = [];

    for (const t of relevant) {
      if (t.status === 'cancelled') continue;
      if (t.status === 'not_started') pending += 1;
      if (t.status === 'in_progress') inProgress += 1;
      if (t.status === 'completed') completed += 1;
      if (computeTaskDeadlineState(t).isOverdue) overdue += 1;
      if (t.status !== 'completed') priorityList.push(t);
    }

    priorityList.sort((a, b) => {
      const aOver = computeTaskDeadlineState(a).isOverdue ? 1 : 0;
      const bOver = computeTaskDeadlineState(b).isOverdue ? 1 : 0;
      if (aOver !== bOver) return bOver - aOver;
      return a.dueDateIso.localeCompare(b.dueDateIso);
    });

    return {
      totalAssigned: relevant.filter((t) => t.status !== 'cancelled').length,
      pending,
      inProgress,
      completed,
      overdue,
      upcoming: priorityList.slice(0, 3),
    };
  }, [staffTasks, isManagement, currentStaffUid]);

  return (
    <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ClipboardList className="h-4 w-4 text-[#EF4444] shrink-0" />
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white truncate">
            {isManagement ? 'Tasks & Instructions Overview' : 'My Assigned Tasks'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onNavigateSection('tasks')}
          className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#EF4444] hover:text-white cursor-pointer shrink-0"
        >
          <span>Open Tasks</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {[
          { label: 'Total', value: stats.totalAssigned, tone: 'text-white' },
          { label: 'Pending', value: stats.pending, tone: 'text-[#D4D4D4]' },
          { label: 'Active', value: stats.inProgress, tone: 'text-[#FBBF24]' },
          { label: 'Done', value: stats.completed, tone: 'text-[#34D399]' },
          { label: 'Overdue', value: stats.overdue, tone: 'text-[#EF4444]' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-[#262626] bg-[#121212] px-2.5 py-2 text-center"
          >
            <p className="text-[10px] uppercase tracking-wider text-[#8C8C8C]">{item.label}</p>
            <p className={`font-display text-lg font-bold tabular-nums ${item.tone}`}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {stats.upcoming.length > 0 && (
        <div className="space-y-1.5">
          {stats.upcoming.map((task) => {
            const isOverdue = computeTaskDeadlineState(task).isOverdue;
            return (
              <button
                key={task.taskId}
                type="button"
                onClick={() => onNavigateSection('tasks')}
                className="w-full text-left flex items-center justify-between gap-2 rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs hover:border-[#DC2626]/60 cursor-pointer"
              >
                <span className="font-medium text-white truncate">{task.title}</span>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tabular-nums shrink-0 ${
                    isOverdue ? 'text-[#EF4444]' : 'text-[#A3A3A3]'
                  }`}
                >
                  {isOverdue && <AlertTriangle className="h-3 w-3" />}
                  {isOverdue ? 'Overdue' : `Due ${formatOpsDate(task.dueDateIso)}`}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
