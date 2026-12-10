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

export const TrainerDashboardView: React.FC<StaffPortalSharedProps> = ({
  currentStaffUid,
  members,
  attendanceRecords,
  classBookings,
  scheduleSessions,
  workoutPlans,
  gymContent,
  onNavigateSection,
}) => {
  // Trainers see ONLY fitness, workout, attendance, class, and assigned athlete information.
  // Zero financial, revenue, or payment order metrics are rendered here.
  const assignedMembers = members.filter((m) => m.assignedTrainerId === currentStaffUid);
  const effectiveAthletes = assignedMembers.length > 0 ? assignedMembers : members.slice(0, 8);

  const trainerWorkouts = workoutPlans.filter(
    (p) => !currentStaffUid || p.trainerId === currentStaffUid || p.assignmentType === 'all'
  );
  const completedCount = trainerWorkouts.filter((p) => p.status === 'completed').length;
  const inProgressCount = trainerWorkouts.filter((p) => p.status === 'in_progress').length;
  const todaySessions = attendanceRecords.filter(
    (a) => isTodayIso(a.createdAtIso) && (a.checkInMethod === 'trainer_session' || assignedMembers.some((m) => m.uid === a.uid))
  ).length;

  const membersNeedingWorkout = assignedMembers.filter(
    (m) =>
      !workoutPlans.some(
        (p) =>
          p.assignmentType === 'all' ||
          (p.assignedMemberIds && p.assignedMemberIds.includes(m.uid))
      )
  );

  return (
    <div className="space-y-6">
      {/* Coaching Workspace Header + Quick Create Actions */}
      <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#EF3340]">
            COACHING &amp; ATHLETIC PERFORMANCE · TRAINER PORTAL
          </p>
          <h2 className="font-display text-2xl font-bold uppercase text-white mt-0.5">
            Training Plans, Athletes &amp; Content
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateSection('trainers')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#DC2626] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Quick Create Workout</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('content')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#EF3340]" />
            <span>Quick Upload Content</span>
          </button>
        </div>
      </div>

      {/* Fitness-Only KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Assigned Athletes</span>
            <Users className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {assignedMembers.length}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">{members.length} club members visible</p>
        </div>

        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Workout Plans</span>
            <Dumbbell className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {trainerWorkouts.length}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">
            {inProgressCount} active &middot; {completedCount} completed
          </p>
        </div>

        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Today&apos;s Sessions</span>
            <ClipboardCheck className="h-4 w-4 text-[#10B981]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">{todaySessions}</p>
          <p className="text-[11px] text-[#7A7A7A]">Coaching logs recorded</p>
        </div>

        <div className="rounded-xl border border-[#242424] bg-[#111111] p-4 space-y-1">
          <div className="flex items-center justify-between text-[#8E8E8E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Published Library</span>
            <BookOpen className="h-4 w-4 text-[#EF3340]" />
          </div>
          <p className="font-display text-3xl font-bold text-white tabular-nums">
            {gymContent.length}
          </p>
          <p className="text-[11px] text-[#7A7A7A]">Guides, notes &amp; video demos</p>
        </div>
      </div>

      {/* Main Trainer Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Assigned Members & Pending Workout Assignments */}
        <div className="lg:col-span-6 rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold uppercase text-white">
              {assignedMembers.length > 0 ? 'My Assigned Members' : 'Club Athletes Roster'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('members')}
              className="text-xs font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
            >
              Open Directory
            </button>
          </div>

          {membersNeedingWorkout.length > 0 && (
            <div className="rounded-lg border border-[#451417] bg-[#19090A] px-3.5 py-2.5 text-xs text-[#FCA5A5]">
              {membersNeedingWorkout.length} assigned member(s) pending individualized workout assignment.
            </div>
          )}

          {effectiveAthletes.length === 0 ? (
            <p className="text-xs text-[#8E8E8E]">No athletes registered yet.</p>
          ) : (
            <div className="divide-y divide-[#1E1E1E] rounded-lg border border-[#202020] bg-[#0B0B0B]">
              {effectiveAthletes.slice(0, 6).map((client) => (
                <div key={client.uid} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{client.displayName}</p>
                    <p className="text-[11px] text-[#8E8E8E] truncate">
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

        {/* Assigned Workouts + Upcoming Group Classes + Recent Athlete Activity */}
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                <span>Assigned Workout Programs ({trainerWorkouts.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('trainers')}
                className="text-xs font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
              >
                Workout Studio
              </button>
            </div>
            <div className="divide-y divide-[#1E1E1E] rounded-lg border border-[#202020] bg-[#0B0B0B]">
              {trainerWorkouts.slice(0, 4).map((wp) => (
                <div key={wp.planId} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{wp.title}</p>
                    <p className="text-[11px] text-[#8E8E8E]">
                      {wp.category} &middot; {wp.exercises.length} exercises
                    </p>
                  </div>
                  <span className="rounded border border-[#2C2C2C] bg-[#161616] px-2 py-0.5 text-[10px] font-bold uppercase text-[#EF3340] shrink-0">
                    {wp.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
              {trainerWorkouts.length === 0 && (
                <p className="p-3.5 text-xs text-[#8E8E8E]">No workout plans published yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#242424] bg-[#111111] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold uppercase text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#EF3340]" />
                <span>Today&apos;s Training Schedule &amp; Classes</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('classes')}
                className="text-xs font-semibold uppercase text-[#EF3340] hover:underline cursor-pointer"
              >
                Bookings ({classBookings.filter((b) => b.status === 'booked').length})
              </button>
            </div>
            <div className="divide-y divide-[#1E1E1E] rounded-lg border border-[#202020] bg-[#0B0B0B]">
              {(scheduleSessions.length > 0 ? scheduleSessions : getStoredScheduleSessions())
                .slice(0, 4)
                .map((slot) => (
                  <div key={slot.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-white truncate pr-2">{slot.className}</span>
                    <span className="text-[11px] text-[#8E8E8E] shrink-0">
                      {slot.day} &middot; {slot.slotLabel}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
