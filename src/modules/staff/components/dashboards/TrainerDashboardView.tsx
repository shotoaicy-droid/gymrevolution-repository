/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  Plus,
  Users,
} from 'lucide-react';
import { getStoredScheduleSessions } from '../../../../data/scheduleData';
import {
  formatMembershipStatusLabel,
  getMembershipStatusBadgeClass,
} from '../../../../lib/membershipLifecycleService';
import { isTodayIso, StaffPortalSharedProps } from '../../types/staffPortal';
import { StaffAttendanceDashboardCard } from '../attendance/StaffAttendanceDashboardCard';
import {
  AnnouncementSummaryWidget,
  TasksOverviewWidget,
} from '../widgets/OperationalOverviewWidgets';

export const TrainerDashboardView: React.FC<StaffPortalSharedProps> = (props) => {
  const {
    currentStaffUid,
    currentStaffName,
    staffPermissions,
    members,
    scheduleSessions,
    workoutPlans,
    gymContent,
    announcements = [],
    announcementAcknowledgements = [],
    staffTasks = [],
    onNavigateSection,
  } = props;
  // Trainers see ONLY assigned athletes, workout programming, exercise assets, and assigned classes.
  const assignedMembers = members.filter((m) => m.assignedTrainerId === currentStaffUid);
  const effectiveAthletes = assignedMembers;

  const trainerWorkouts = workoutPlans.filter(
    (p) => !currentStaffUid || p.trainerId === currentStaffUid || p.assignmentType === 'all'
  );
  const completedCount = trainerWorkouts.filter((p) => p.status === 'completed').length;
  const inProgressCount = trainerWorkouts.filter((p) => p.status === 'in_progress').length;

  const exerciseAssets = gymContent.filter(
    (c) => c.type === 'exercise' || c.type === 'video' || c.type === 'guide'
  );

  const normalizedTrainerName = (currentStaffName || '').trim().toLowerCase();
  const allSchedule = scheduleSessions.length > 0 ? scheduleSessions : getStoredScheduleSessions();
  const assignedClasses = allSchedule.filter((slot) => {
    const label = (slot.trainerLabel || '').trim().toLowerCase();
    if (!normalizedTrainerName) return false;
    return label.includes(normalizedTrainerName) || normalizedTrainerName.includes(label);
  });

  const membersNeedingWorkout = assignedMembers.filter(
    (m) =>
      !workoutPlans.some(
        (p) =>
          p.assignmentType === 'all' ||
          p.memberId === m.uid ||
          (p.assignedMemberIds && p.assignedMemberIds.includes(m.uid))
      )
  );

  return (
    <div
      className="font-sans space-y-6"
      style={{ '--font-display': 'var(--font-sans)' } as React.CSSProperties}
    >
      {/* Coaching Workspace Quick Actions Row */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <button
          type="button"
          onClick={() => onNavigateSection('trainers')}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#EF4444] cursor-pointer whitespace-nowrap transition-colors"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Workout Studio</span>
        </button>
        {assignedClasses.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigateSection('classes')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#121212] px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:border-[#444444] cursor-pointer whitespace-nowrap transition-colors"
          >
            <Calendar className="h-3.5 w-3.5 text-[#A3A3A3]" strokeWidth={1.75} />
            <span>My Classes</span>
          </button>
        )}
      </div>

      {/* Unified Hairline KPI Strip */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#262626] bg-[#262626]">
        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Assigned Athletes
            </span>
            <Users className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {assignedMembers.length}
          </p>
          <p className="text-xs text-[#737373]">Athletes assigned to your coaching</p>
        </div>

        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Workout Plans
            </span>
            <Dumbbell className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {trainerWorkouts.length}
          </p>
          <p className="text-xs text-[#737373]">
            {inProgressCount} active · {completedCount} completed
          </p>
        </div>

        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Assigned Classes
            </span>
            <ClipboardCheck className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {assignedClasses.length}
          </p>
          <p className="text-xs text-[#737373]">Sessions led by you</p>
        </div>

        <div className="bg-[#121212] p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] truncate">
              Exercise Library
            </span>
            <BookOpen className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
          </div>
          <p className="text-[24px] leading-tight font-semibold text-white tabular-nums">
            {exerciseAssets.length}
          </p>
          <p className="text-xs text-[#737373]">Exercises &amp; workout demos</p>
        </div>
      </div>

      {/* Secondary Staff Shift & Attendance Quick Bar */}
      <StaffAttendanceDashboardCard {...props} />

      {/* Main Trainer Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Assigned Members & Pending Workout Assignments */}
        <div className="lg:col-span-6 rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>My Assigned Members</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('members')}
              className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
            >
              Open Assigned Roster
            </button>
          </div>

          {membersNeedingWorkout.length > 0 && (
            <div className="rounded-lg border border-[#262626] bg-[#121212] px-3.5 py-2.5 text-xs text-[#D4D4D4]">
              {membersNeedingWorkout.length} assigned member(s) pending individualized workout assignment.
            </div>
          )}

          {effectiveAthletes.length === 0 ? (
            <p className="text-xs text-[#737373] py-4">
              No members are currently assigned to you. Once reception or management assigns an athlete, they will appear here.
            </p>
          ) : (
            <div className="divide-y divide-[#242424] rounded-lg border border-[#262626] bg-[#121212]">
              {effectiveAthletes.slice(0, 6).map((client) => (
                <div
                  key={client.uid}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{client.displayName}</p>
                    <p className="text-[11px] text-[#737373] truncate">
                      Goal: {client.preferredGoal || 'General Strength & Conditioning'}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] shrink-0 ${getMembershipStatusBadgeClass(
                      client.membershipStatus
                    )}`}
                  >
                    {formatMembershipStatusLabel(client.membershipStatus)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Assigned Workouts + Upcoming Assigned Group Classes */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>Workout Programs ({trainerWorkouts.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('trainers')}
                className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
              >
                Workout Studio
              </button>
            </div>
            <div className="divide-y divide-[#242424] border-t border-[#242424]">
              {trainerWorkouts.slice(0, 4).map((wp) => (
                <div
                  key={wp.planId}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{wp.title}</p>
                    <p className="text-[11px] text-[#737373]">
                      {wp.category} · {wp.exercises.length} exercises
                    </p>
                  </div>
                  <span className="rounded-md border border-[#2E2E2E] bg-[#181818] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4] shrink-0">
                    {wp.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
              {trainerWorkouts.length === 0 && (
                <p className="pt-3 text-xs text-[#737373]">No workout plans published yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#161616] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>My Assigned Classes ({assignedClasses.length})</span>
              </h3>
              {assignedClasses.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('classes')}
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
                >
                  View Schedule
                </button>
              )}
            </div>
            <div className="divide-y divide-[#242424] border-t border-[#242424]">
              {assignedClasses.slice(0, 4).map((slot) => (
                <div
                  key={slot.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-white truncate">{slot.className}</span>
                  <span className="text-[11px] text-[#737373] shrink-0">
                    {slot.day} · {slot.slotLabel}
                  </span>
                </div>
              ))}
              {assignedClasses.length === 0 && (
                <p className="pt-3 text-xs text-[#737373]">
                  No group classes assigned under your coach name.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Announcements & Assigned Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AnnouncementSummaryWidget
          announcements={announcements}
          acknowledgements={announcementAcknowledgements}
          currentUid={currentStaffUid}
          staffRole="trainer"
          viewerType="staff"
          onOpenAnnouncements={() => onNavigateSection('announcements')}
        />
        <TasksOverviewWidget
          staffTasks={staffTasks}
          staffRole="trainer"
          staffPermissions={staffPermissions}
          currentStaffUid={currentStaffUid}
          onNavigateSection={onNavigateSection}
        />
      </div>
    </div>
  );
};
