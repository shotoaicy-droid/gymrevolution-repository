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
    <div className="space-y-6">
      {/* Coaching Workspace Quick Actions Strip (main banner provided by StaffPortalLayout) */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EF4444]">
            COACHING &amp; ATHLETIC PERFORMANCE
          </p>
          <p className="text-xs text-[#A3A3A3] mt-0.5">
            Manage assigned athletes, training plans, exercise demos, and coaching schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateSection('trainers')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer whitespace-nowrap transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Workout Studio</span>
          </button>
          {assignedClasses.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateSection('classes')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#DC2626] cursor-pointer whitespace-nowrap transition-colors"
            >
              <Calendar className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>My Classes</span>
            </button>
          )}
        </div>
      </div>

      {/* Fitness-Only Architectural KPI Strip */}
      <div className="overflow-hidden rounded-xl border border-[#303030] bg-[#181818]">
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 divide-y min-[420px]:divide-y-0 min-[420px]:[&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+3)]:border-t-0 divide-[#303030] min-[420px]:[&>*:nth-child(even)]:border-l lg:[&>*:not(:first-child)]:border-l border-[#303030]">
          <div className="relative p-5 space-y-1 bg-gradient-to-b from-[#222222]/55 to-transparent border-[#303030]">
            <div className="absolute top-0 inset-x-0 h-[2px] bg-[#DC2626]" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-wider truncate">Assigned Athletes</span>
              <Users className="h-4 w-4 text-[#EF4444] shrink-0" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">
              {assignedMembers.length}
            </p>
            <p className="text-[11px] text-[#A3A3A3]">Athletes assigned to your coaching</p>
          </div>

          <div className="p-5 space-y-1 border-[#303030]">
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-wider truncate">Workout Plans</span>
              <Dumbbell className="h-4 w-4 text-[#EF4444] shrink-0" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">
              {trainerWorkouts.length}
            </p>
            <p className="text-[11px] text-[#A3A3A3]">
              {inProgressCount} active · {completedCount} completed
            </p>
          </div>

          <div className="p-5 space-y-1 border-[#303030]">
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-wider truncate">Assigned Classes</span>
              <ClipboardCheck className="h-4 w-4 text-[#10B981] shrink-0" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{assignedClasses.length}</p>
            <p className="text-[11px] text-[#A3A3A3]">Sessions led by you</p>
          </div>

          <div className="p-5 space-y-1 border-[#303030]">
            <div className="flex items-center justify-between gap-2 text-[#A3A3A3]">
              <span className="text-[11px] font-semibold uppercase tracking-wider truncate">Exercise Library</span>
              <BookOpen className="h-4 w-4 text-[#EF4444] shrink-0" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">
              {exerciseAssets.length}
            </p>
            <p className="text-[11px] text-[#A3A3A3]">Exercises &amp; workout demos</p>
          </div>
        </div>
      </div>

      {/* Secondary Staff Shift & Attendance Quick Bar */}
      <StaffAttendanceDashboardCard {...props} />

      {/* Main Trainer Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7">
        {/* Assigned Members & Pending Workout Assignments */}
        <div className="lg:col-span-6 rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold uppercase text-white">
              My Assigned Members
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('members')}
              className="text-xs font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
            >
              Open Assigned Roster
            </button>
          </div>

          {membersNeedingWorkout.length > 0 && (
            <div className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]">
              {membersNeedingWorkout.length} assigned member(s) pending individualized workout assignment.
            </div>
          )}

          {effectiveAthletes.length === 0 ? (
            <p className="text-xs text-[#A3A3A3]">
              No members are currently assigned to you. Once reception or management assigns an athlete, they will appear here.
            </p>
          ) : (
            <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010]">
              {effectiveAthletes.slice(0, 6).map((client) => (
                <div key={client.uid} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{client.displayName}</p>
                    <p className="text-[11px] text-[#A3A3A3] truncate">
                      Goal: {client.preferredGoal || 'General Strength & Conditioning'}
                    </p>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase shrink-0 ${getMembershipStatusBadgeClass(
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
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                <span>Workout Programs ({trainerWorkouts.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('trainers')}
                className="text-xs font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
              >
                Workout Studio
              </button>
            </div>
            <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010]">
              {trainerWorkouts.slice(0, 4).map((wp) => (
                <div key={wp.planId} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{wp.title}</p>
                    <p className="text-[11px] text-[#A3A3A3]">
                      {wp.category} &middot; {wp.exercises.length} exercises
                    </p>
                  </div>
                  <span className="rounded border border-[#303030] bg-[#222222] px-2 py-0.5 text-[10px] font-bold uppercase text-[#EF4444] shrink-0">
                    {wp.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
              {trainerWorkouts.length === 0 && (
                <p className="p-3.5 text-xs text-[#A3A3A3]">No workout plans published yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#EF4444]" />
                <span>My Assigned Classes ({assignedClasses.length})</span>
              </h3>
              {assignedClasses.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('classes')}
                  className="text-xs font-semibold uppercase text-[#EF4444] hover:underline cursor-pointer"
                >
                  View Schedule
                </button>
              )}
            </div>
            <div className="divide-y divide-[#303030]/70 rounded-lg border border-[#303030] bg-[#101010]">
              {assignedClasses.slice(0, 4).map((slot) => (
                <div key={slot.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-white truncate pr-2">{slot.className}</span>
                  <span className="text-[11px] text-[#A3A3A3] shrink-0">
                    {slot.day} &middot; {slot.slotLabel}
                  </span>
                </div>
              ))}
              {assignedClasses.length === 0 && (
                <p className="p-3.5 text-xs text-[#A3A3A3]">No group classes assigned under your coach name.</p>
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
